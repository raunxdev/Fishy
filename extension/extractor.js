// Shared Chess.com game extractor (runs locally in your Chess.com tab — zero passwords/servers)
(function () {
  if (window.__fishyExtractGame) return;
  const TCN_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?{~}(^)[_]@#$,./&-*++=';
  const FILES = 'abcdefgh';
  const PROMOS = 'qnrbkp';

  function decodeTCN(tcn) {
    if (!tcn || typeof tcn !== 'string') return [];
    const moves = [];
    for (let i = 0; i + 1 < tcn.length; i += 2) {
      const fromIdx = TCN_CHARS.indexOf(tcn[i]);
      const toIdx = TCN_CHARS.indexOf(tcn[i + 1]);
      if (fromIdx < 0 || toIdx < 0) break;

      const from = FILES[fromIdx % 8] + (Math.floor(fromIdx / 8) + 1);
      if (toIdx > 63) {
        // Promotion encoding
        const promoIdx = Math.floor((toIdx - 64) / 3);
        const dir = (toIdx - 64) % 3; // 0 = left, 1 = straight, 2 = right
        const fromFile = fromIdx % 8;
        const fromRank = Math.floor(fromIdx / 8) + 1;
        const toRank = fromRank === 7 ? 8 : 1;
        const toFile = fromFile + (dir - 1);
        if (toFile >= 0 && toFile < 8) {
          moves.push({
            from,
            to: FILES[toFile] + toRank,
            promotion: PROMOS[promoIdx] || 'q',
          });
        }
      } else {
        const to = FILES[toIdx % 8] + (Math.floor(toIdx / 8) + 1);
        moves.push({ from, to });
      }
    }
    return moves;
  }

  function parseGameFromUrl(urlStr = window.location.href) {
    try {
      const u = new URL(urlStr);
      const m = u.pathname.match(/\/(?:analysis\/)?game\/(?:(live|daily)\/)?(\d+)/i);
      if (!m) return null;
      return { type: (m[1] || 'live').toLowerCase(), id: m[2], hasExplicitType: Boolean(m[1]) };
    } catch {
      return null;
    }
  }

  function formatPgnFromCallback(data, fallbackUrl) {
    const game = data?.game || {};
    const players = data?.players || {};
    const headers = game.pgnHeaders || {};
    const white = headers.White || players.bottom?.username || 'White';
    const black = headers.Black || players.top?.username || 'Black';
    const whiteElo = headers.WhiteElo || players.bottom?.rating || '';
    const blackElo = headers.BlackElo || players.top?.rating || '';
    const result = headers.Result || '*';
    const timeControl = headers.TimeControl || '';
    const date = headers.Date || new Date().toISOString().slice(0, 10).replace(/-/g, '.');
    const url = headers.Link || fallbackUrl;

    const headerLines = [
      `[Event "Live Chess"]`,
      `[Site "Chess.com"]`,
      `[Date "${date}"]`,
      `[White "${white}"]`,
      `[Black "${black}"]`,
      `[Result "${result}"]`,
      whiteElo ? `[WhiteElo "${whiteElo}"]` : '',
      blackElo ? `[BlackElo "${blackElo}"]` : '',
      timeControl ? `[TimeControl "${timeControl}"]` : '',
      url ? `[Link "${url}"]` : '',
    ].filter(Boolean);

    if (typeof game.pgn === 'string' && game.pgn.trim().length > 20) {
      return game.pgn.trim();
    }

    return {
      headersText: headerLines.join('\n'),
      headers: {
        White: white,
        Black: black,
        WhiteElo: whiteElo ? Number(whiteElo) : null,
        BlackElo: blackElo ? Number(blackElo) : null,
        Result: result,
        TimeControl: timeControl,
        Date: date,
        Link: url,
      },
      uciMoves: decodeTCN(game.moveList || '').map((m) => `${m.from}${m.to}${m.promotion || ''}`),
      endTime: game.endTime || Math.floor(Date.now() / 1000),
    };
  }

  function findDomPgn() {
    const textareas = document.querySelectorAll('textarea');
    for (const ta of textareas) {
      const val = (ta.value || '').trim();
      if (val.includes('[Event') && val.includes('1.')) return val;
    }
    const pre = document.querySelector('[data-pgn]');
    if (pre?.dataset?.pgn?.includes('1.')) return pre.dataset.pgn.trim();
    return null;
  }

  async function extractCurrentGame() {
    const domPgn = findDomPgn();
    if (domPgn) {
      return { ok: true, kind: 'pgn', pgn: domPgn };
    }

    const info = parseGameFromUrl();
    if (!info) {
      return { ok: false, error: 'Open a Chess.com game page first.' };
    }

    const typesToTry = info.hasExplicitType
      ? [info.type]
      : ['live', 'daily'];

    let res = null;
    let lastStatus = 0;
    for (const gameType of typesToTry) {
      const attempt = await fetch(`https://www.chess.com/callback/${gameType}/game/${info.id}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (attempt.ok) {
        res = attempt;
        break;
      }
      lastStatus = attempt.status;
    }
    if (!res) {
      return { ok: false, error: `Could not read game #${info.id} (HTTP ${lastStatus}).` };
    }
    const data = await res.json();
    const result = formatPgnFromCallback(data, window.location.href);
    if (typeof result === 'string') {
      return { ok: true, kind: 'pgn', pgn: result, gameId: info.id };
    }
    if (!result.uciMoves || result.uciMoves.length === 0) {
      return { ok: false, error: 'No moves found yet. Finish or play a move first.' };
    }
    return { ok: true, kind: 'tcn', payload: result, gameId: info.id };
  }

  function encodeBase64Url(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  window.__fishyExtractGame = extractCurrentGame;
  window.__fishyEncodePayload = (extracted) => {
    if (extracted.kind === 'pgn') {
      return `pgn=${encodeBase64Url(extracted.pgn)}`;
    }
    return `tcn=${encodeBase64Url(JSON.stringify(extracted.payload))}`;
  };
  window.__fishyParseGameUrl = parseGameFromUrl;
})();
