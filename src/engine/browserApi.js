import { Chess } from 'chess.js';
import { classifyMove, formatEval, parsePgnClocks, pvToSan } from '../../server/classifier.js';

function extractOpeningFromPgn(pgn) {
  const ecoUrl = pgn?.match(/\[ECOUrl\s+"([^"]+)"\]/);
  if (ecoUrl) {
    const raw = ecoUrl[1].split('/').pop() || '';
    return raw.replace(/-/g, ' ').replace(/\s+\d.*$/, '').trim();
  }
  const opening = pgn?.match(/\[Opening\s+"([^"]+)"\]/);
  if (opening) return opening[1];
  return 'Unknown Opening';
}

function getGameResult(game, username) {
  const lower = username.toLowerCase();
  const isWhite = game.white?.username?.toLowerCase() === lower;
  const side = isWhite ? game.white : game.black;
  const opp = isWhite ? game.black : game.white;
  if (side?.result === 'win') return 'win';
  if (opp?.result === 'win') return 'loss';
  return 'draw';
}

class BrowserStockfishWorker {
  constructor() {
    this.worker = null;
    this.listeners = [];
    this.rejectors = new Set();
    this.ready = false;
    this.engineName = 'Stockfish 19 (WASM)';
    this.multiPV = 2;
    this.lock = Promise.resolve();
    this.fenEvalCache = new Map();
    this.fenLinesCache = new Map();
  }

  _rejectAll(err) {
    for (const reject of [...this.rejectors]) {
      reject(err);
    }
    this.rejectors.clear();
    this.listeners = [];
  }

  async start(attempt = 1) {
    if (this.worker && this.ready) return;
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }

    const base = import.meta.env.BASE_URL || '/';
    const workerUrl = `${base}stockfish/stockfish-19-lite-single.js`;
    this.worker = new Worker(workerUrl);

    let workerInitReject = null;
    this.worker.onerror = (err) => {
      const msg = err?.message || 'Failed to load Stockfish WASM worker';
      this.ready = false;
      this.worker?.terminate();
      this.worker = null;
      if (workerInitReject) {
        workerInitReject(new Error(msg));
        workerInitReject = null;
      }
      this._rejectAll(new Error(msg));
    };

    this.worker.onmessage = (e) => {
      const text = typeof e.data === 'string' ? e.data : String(e.data || '');
      for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) continue;
        for (const fn of [...this.listeners]) {
          fn(line);
        }
      }
    };

    try {
      await Promise.race([
        this.sendAndWait(
          'uci',
          (line) => {
            if (line.startsWith('id name ')) {
              this.engineName = `${line.slice(8).trim()} (WASM)`;
            }
            return line === 'uciok';
          },
          60000
        ),
        new Promise((_, reject) => {
          workerInitReject = reject;
        }),
      ]);
      workerInitReject = null;

      this.send('setoption name MultiPV value 2');
      await this.sendAndWait('isready', (line) => line === 'readyok', 30000);
      this.ready = true;
      this.multiPV = 2;
    } catch (err) {
      workerInitReject = null;
      if (this.worker) {
        this.worker.terminate();
        this.worker = null;
      }
      this.ready = false;
      if (attempt < 2) {
        return this.start(attempt + 1);
      }
      throw new Error(
        `Could not initialize Stockfish WASM (${err?.message || 'timeout'}). Please check your internet connection or disable VPN temporarily, then retry.`
      );
    }
  }

  send(cmd) {
    this.worker?.postMessage(cmd);
  }

  sendAndWait(cmd, predicate, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.listeners = this.listeners.filter((l) => l !== onLine);
        reject(new Error(`Stockfish WASM timeout: ${cmd}`));
      }, timeoutMs);

      const onLine = (line) => {
        if (predicate(line)) {
          clearTimeout(timer);
          this.listeners = this.listeners.filter((l) => l !== onLine);
          resolve(line);
        }
      };

      this.listeners.push(onLine);
      this.send(cmd);
    });
  }

  async newGame() {
    this.send('ucinewgame');
    await this.sendAndWait('isready', (line) => line === 'readyok');
  }

  runSerialized(fn) {
    const p = this.lock.then(fn, fn);
    this.lock = p.catch(() => {});
    return p;
  }

  async analyzeFen(fen, depth = 12, multipv = 2) {
    await this.start();
    const posChess = new Chess(fen);
    if (posChess.isCheckmate()) {
      const whiteMated = posChess.turn() === 'w';
      return {
        cp: whiteMated ? -10000 : 10000,
        mate: whiteMated ? -0 : 0,
        bestMove: null,
        pv: [],
        lines: [],
      };
    }
    if (posChess.isDraw()) {
      return { cp: 0, mate: null, bestMove: null, pv: [], lines: [] };
    }

    const targetMultiPV = Math.max(1, Math.min(5, Number(multipv) || 2));
    if (this.multiPV !== targetMultiPV) {
      this.send(`setoption name MultiPV value ${targetMultiPV}`);
      await this.sendAndWait('isready', (line) => line === 'readyok');
      this.multiPV = targetMultiPV;
    }

    const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    const sign = turn === 'w' ? 1 : -1;
    const pvs = new Map();

    this.send(`position fen ${fen}`);

    let bestMove = null;
    let timedOut = false;
    await new Promise((resolve, reject) => {
      let drainTimer = null;

      const cleanup = () => {
        clearTimeout(timer);
        clearTimeout(drainTimer);
        this.listeners = this.listeners.filter((l) => l !== onLine);
        this.rejectors.delete(onFail);
      };

      const onFail = (err) => {
        cleanup();
        reject(err);
      };

      const finish = () => {
        cleanup();
        if (timedOut && pvs.size === 0 && !bestMove) {
          reject(new Error(`Stockfish WASM timed out at depth ${depth}.`));
        } else {
          resolve();
        }
      };

      const timer = setTimeout(() => {
        timedOut = true;
        this.send('stop');
        // Wait briefly for `bestmove` so stale output never leaks into the next position
        drainTimer = setTimeout(() => {
          this.worker?.terminate();
          this.worker = null;
          this.ready = false;
          finish();
        }, 2000);
      }, 20000);

      const onLine = (line) => {
        if (line.startsWith('info ') && line.includes(' pv ') && line.includes(' score ')) {
          const mpvMatch = line.match(/\bmultipv (\d+)/);
          const mpv = mpvMatch ? Number(mpvMatch[1]) : 1;
          const cpMatch = line.match(/\bscore cp (-?\d+)/);
          const mateMatch = line.match(/\bscore mate (-?\d+)/);
          const depthMatch = line.match(/\bdepth (\d+)/);
          const pvMatch = line.match(/\bpv (.+)$/);

          let cp = null;
          let mate = null;
          if (mateMatch) {
            mate = Number(mateMatch[1]) * sign;
            cp = mate > 0 ? 10000 - mate * 10 : -10000 - mate * 10;
          } else if (cpMatch) {
            cp = Number(cpMatch[1]) * sign;
          }

          if (pvMatch && (cp !== null || mate !== null)) {
            const moves = pvMatch[1].trim().split(/\s+/);
            pvs.set(mpv, {
              multipv: mpv,
              depth: depthMatch ? Number(depthMatch[1]) : depth,
              cp,
              mate,
              bestMove: moves[0],
              pv: moves.slice(0, 6),
            });
          }
        } else if (line.startsWith('bestmove ')) {
          const parts = line.split(/\s+/);
          bestMove = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
          finish();
        }
      };

      this.rejectors.add(onFail);
      this.listeners.push(onLine);
      this.send(`go depth ${depth}`);
    });

    const lines = [...pvs.values()].sort((a, b) => a.multipv - b.multipv);
    if (!lines.length && !bestMove) {
      throw new Error(
        timedOut
          ? `Stockfish WASM timed out at depth ${depth}.`
          : 'Stockfish WASM returned no evaluation for this position.'
      );
    }
    const primary = lines[0] || { cp: 0, mate: null, bestMove, pv: bestMove ? [bestMove] : [], depth };

    return {
      cp: primary.cp,
      mate: primary.mate,
      bestMove: bestMove || primary.bestMove,
      pv: primary.pv,
      lines,
      depth: primary.depth ?? depth,
      timedOut,
      incomplete: timedOut,
    };
  }

  async evalFenCached(fen, depth) {
    const key = `${depth}:${fen}`;
    if (this.fenEvalCache.has(key)) return this.fenEvalCache.get(key);
    const ev = await this.analyzeFen(fen, depth, 2);
    if (!ev.incomplete) {
      this.fenEvalCache.set(key, ev);
      if (this.fenEvalCache.size > 300) {
        this.fenEvalCache.delete(this.fenEvalCache.keys().next().value);
      }
    }
    return ev;
  }
}

export const browserEngine = new BrowserStockfishWorker();

function mapChessComGame(g, username) {
  const isWhite = g.white?.username?.toLowerCase() === username;
  return {
    id: g.uuid || g.url || `${g.end_time}-${g.white?.username}-${g.black?.username}`,
    url: g.url,
    endTime: g.end_time,
    timeClass: g.time_class || 'rapid',
    timeControl: g.time_control || '',
    rated: Boolean(g.rated),
    playerColor: isWhite ? 'w' : 'b',
    result: getGameResult(g, username),
    resultDetail: isWhite ? g.white?.result : g.black?.result,
    white: {
      username: g.white?.username || 'White',
      rating: g.white?.rating || null,
      result: g.white?.result || '',
    },
    black: {
      username: g.black?.username || 'Black',
      rating: g.black?.rating || null,
      result: g.black?.result || '',
    },
    opening: extractOpeningFromPgn(g.pgn),
    pgn: g.pgn,
  };
}

function getRecentMonthUrls(username, monthsBack = 2) {
  const urls = [];
  const now = new Date();
  for (let i = 0; i < monthsBack; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    urls.push(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/${y}/${m}`);
  }
  return urls;
}

export function mergeAndSortGames(existingGames, newGames) {
  const map = new Map();
  for (const g of existingGames || []) {
    if (g?.id) map.set(g.id, g);
  }
  for (const g of newGames || []) {
    if (g?.id) map.set(g.id, g);
  }
  return [...map.values()].sort((a, b) => (b.endTime || 0) - (a.endTime || 0));
}

export async function refreshLatestGamesBrowser(rawUsername, existingGames = []) {
  const username = (rawUsername || '').trim().toLowerCase();
  if (!username) throw new Error('Username is required.');
  const ts = Date.now();
  const fetchOpts = { cache: 'no-store' };
  const recentUrls = getRecentMonthUrls(username, 2);

  const [profileRes, statsRes, ...monthResponses] = await Promise.all([
    fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}?_=${ts}`, fetchOpts),
    fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/stats?_=${ts}`, fetchOpts),
    ...recentUrls.map((url) =>
      fetch(`${url}?_=${ts}`, fetchOpts)
        .then((r) => (r.ok ? r.json() : { games: [] }))
        .catch(() => ({ games: [] }))
    ),
  ]);

  if (!profileRes.ok) {
    throw new Error(
      profileRes.status === 404
        ? `Player "${rawUsername}" not found on Chess.com.`
        : 'Chess.com API error.'
    );
  }

  const profile = await profileRes.json();
  const stats = statsRes.ok ? await statsRes.json() : {};

  const freshGames = [];
  for (const arch of monthResponses) {
    for (const g of arch.games || []) {
      if (!g.pgn || g.rules !== 'chess') continue;
      freshGames.push(mapChessComGame(g, username));
    }
  }

  return {
    player: {
      username: profile.username || rawUsername,
      avatar: profile.avatar || null,
      title: profile.title || null,
      ratings: {
        rapid: stats?.chess_rapid?.last?.rating || null,
        blitz: stats?.chess_blitz?.last?.rating || null,
        bullet: stats?.chess_bullet?.last?.rating || null,
      },
      puzzles: {
        highest: stats?.tactics?.highest?.rating || null,
        highestDate: stats?.tactics?.highest?.date || null,
        lowest: stats?.tactics?.lowest?.rating || null,
        rushBest: stats?.puzzle_rush?.best?.score || null,
      },
    },
    games: mergeAndSortGames(existingGames, freshGames),
  };
}

export async function fetchChessComGamesBrowser(rawUsername) {
  const username = (rawUsername || '').trim().toLowerCase();
  if (!username) throw new Error('Username is required.');
  const ts = Date.now();
  const fetchOpts = { cache: 'no-store' };

  const [profileRes, statsRes, archivesRes] = await Promise.all([
    fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}?_=${ts}`, fetchOpts),
    fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/stats?_=${ts}`, fetchOpts),
    fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/archives?_=${ts}`, fetchOpts),
  ]);

  if (!profileRes.ok) {
    throw new Error(
      profileRes.status === 404
        ? `Player "${rawUsername}" not found on Chess.com.`
        : 'Chess.com API error.'
    );
  }

  const profile = await profileRes.json();
  const stats = statsRes.ok ? await statsRes.json() : {};
  const archivesData = archivesRes.ok ? await archivesRes.json() : { archives: [] };

  // Always include current & previous UTC month even if archives index lags behind
  const urlSet = new Set([...getRecentMonthUrls(username, 2), ...(archivesData.archives || []).reverse()]);
  const allArchives = [...urlSet].sort().reverse();
  const archiveResponses = [];
  const batchSize = 6;
  for (let i = 0; i < allArchives.length; i += batchSize) {
    const batch = allArchives.slice(i, i + batchSize);
    const resBatch = await Promise.all(
      batch.map((url, idx) => {
        const isRecent = i === 0 && idx < 2;
        const reqUrl = isRecent ? `${url}?_=${ts}` : url;
        return fetch(reqUrl, isRecent ? fetchOpts : undefined)
          .then((r) => (r.ok ? r.json() : { games: [] }))
          .catch(() => ({ games: [] }));
      })
    );
    archiveResponses.push(...resBatch);
  }

  const rawGames = [];
  for (const arch of archiveResponses) {
    for (const g of arch.games || []) {
      if (!g.pgn || g.rules !== 'chess') continue;
      rawGames.push(mapChessComGame(g, username));
    }
  }
  const games = mergeAndSortGames([], rawGames);

  return {
    player: {
      username: profile.username || rawUsername,
      avatar: profile.avatar || null,
      title: profile.title || null,
      ratings: {
        rapid: stats?.chess_rapid?.last?.rating || null,
        blitz: stats?.chess_blitz?.last?.rating || null,
        bullet: stats?.chess_bullet?.last?.rating || null,
      },
      puzzles: {
        highest: stats?.tactics?.highest?.rating || null,
        highestDate: stats?.tactics?.highest?.date || null,
        lowest: stats?.tactics?.lowest?.rating || null,
        rushBest: stats?.puzzle_rush?.best?.score || null,
      },
    },
    games,
  };
}

export async function reviewGameBrowser(pgn, rawDepth, onEvent) {
  let chess;
  try {
    chess = new Chess();
    chess.loadPgn(pgn, { strict: false });
  } catch {
    throw new Error('Could not parse PGN.');
  }

  const headers = chess.header();
  const verboseMoves = chess.history({ verbose: true });
  const sanMoves = verboseMoves.map((m) => m.san);
  const clocks = parsePgnClocks(pgn);
  if (verboseMoves.length === 0) {
    throw new Error('This PGN has no moves to analyze.');
  }

  const depth = Math.max(8, Math.min(16, Number(rawDepth) || 12));

  return browserEngine.runSerialized(async () => {
    await browserEngine.start();
    await browserEngine.newGame();

    const fens = [];
    const replay = new Chess();
    fens.push(replay.fen());
    for (const m of verboseMoves) {
      replay.move(m);
      fens.push(replay.fen());
    }

    onEvent?.({ type: 'start', total: verboseMoves.length, engineName: browserEngine.engineName, depth });

    const evals = [];
    for (let i = 0; i < fens.length; i++) {
      const ev = await browserEngine.evalFenCached(fens[i], depth);
      evals.push(ev);
      if (i > 0) {
        onEvent?.({
          type: 'progress',
          current: i,
          total: verboseMoves.length,
          evalLabel: formatEval(ev.cp, ev.mate),
        });
      }
    }

    const moves = [];
    const counts = {
      w: { brilliant: 0, great: 0, tricky: 0, best: 0, excellent: 0, good: 0, forced: 0, book: 0, inaccuracy: 0, mistake: 0, miss: 0, blunder: 0 },
      b: { brilliant: 0, great: 0, tricky: 0, best: 0, excellent: 0, good: 0, forced: 0, book: 0, inaccuracy: 0, mistake: 0, miss: 0, blunder: 0 },
    };
    const accList = { w: [], b: [] };

    for (let i = 0; i < verboseMoves.length; i++) {
      const vm = verboseMoves[i];
      const uci = `${vm.from}${vm.to}${vm.promotion || ''}`;
      const result = classifyMove({
        moveIndex: i,
        moveHistorySan: sanMoves,
        color: vm.color,
        uci,
        san: vm.san,
        before: evals[i],
        after: evals[i + 1],
        chessBefore: new Chess(fens[i]),
        chessAfter: new Chess(fens[i + 1]),
      });

      counts[vm.color][result.classification] = (counts[vm.color][result.classification] || 0) + 1;
      accList[vm.color].push(result.accuracy);

      moves.push({
        index: i,
        ply: i + 1,
        moveNumber: Math.floor(i / 2) + 1,
        color: vm.color,
        san: vm.san,
        uci,
        from: vm.from,
        to: vm.to,
        fenBefore: fens[i],
        fenAfter: fens[i + 1],
        evalBeforeCp: evals[i].cp,
        evalAfterCp: evals[i + 1].cp,
        mateAfter: evals[i + 1].mate,
        evalLabel: formatEval(evals[i + 1].cp, evals[i + 1].mate),
        classification: result.classification,
        winLoss: Number(result.winLoss.toFixed(1)),
        accuracy: Number(result.accuracy.toFixed(1)),
        comment: result.comment,
        bestMove: result.bestMove,
        bestSan: result.bestSan,
        clockSec: clocks[i]?.clockSec ?? null,
        timeSpentSec: clocks[i]?.timeSpentSec ?? null,
        pvSan: result.pvSan,
      });
    }

    const avg = (arr) => (arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : 0);
    const whiteAcc = avg(accList.w);
    const blackAcc = avg(accList.b);

    const phaseAcc = (color, startPly, endPly) => {
      const subset = moves.filter((m) => m.color === color && m.ply >= startPly && m.ply <= endPly);
      if (subset.length === 0) return null;
      const a = avg(subset.map((m) => m.accuracy));
      if (a >= 82) return { score: a, status: 'good' };
      if (a >= 65) return { score: a, status: 'ok' };
      return { score: a, status: 'weak' };
    };

    const baseW = Number(headers?.WhiteElo) || 800;
    const baseB = Number(headers?.BlackElo) || 800;
    const estimateGameRating = (base, acc) =>
      Math.max(100, Math.min(3000, Math.round((base + (acc - 75) * 14) / 50) * 50));

    return {
      engineName: browserEngine.engineName,
      depth,
      opening: extractOpeningFromPgn(pgn),
      headers,
      startFen: fens[0],
      startEvalCp: evals[0].cp,
      startEvalLabel: formatEval(evals[0].cp, evals[0].mate),
      accuracy: { w: whiteAcc, b: blackAcc },
      gameRating: { w: estimateGameRating(baseW, whiteAcc), b: estimateGameRating(baseB, blackAcc) },
      phaseStats: {
        opening: { w: phaseAcc('w', 1, 16), b: phaseAcc('b', 1, 16) },
        tactics: { w: phaseAcc('w', 17, 48), b: phaseAcc('b', 17, 48) },
        endgame: { w: phaseAcc('w', 49, 999), b: phaseAcc('b', 49, 999) },
      },
      counts,
      moves,
    };
  });
}

export async function analyzeMoveBrowser(fenBefore, uci, rawDepth = 12) {
  const chessBefore = new Chess(fenBefore);
  const vm = chessBefore.move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci[4] || undefined,
  });
  if (!vm) throw new Error('Illegal move.');
  const fenAfter = chessBefore.fen();
  const depth = Math.max(8, Math.min(14, Number(rawDepth) || 12));
  const normalizedUci = `${vm.from}${vm.to}${vm.promotion || ''}`;

  return browserEngine.runSerialized(async () => {
    const before = await browserEngine.evalFenCached(fenBefore, depth);
    const after = await browserEngine.evalFenCached(fenAfter, depth);
    const result = classifyMove({
      moveIndex: 12,
      moveHistorySan: [],
      color: vm.color,
      uci: normalizedUci,
      san: vm.san,
      before,
      after,
      chessBefore: new Chess(fenBefore),
      chessAfter: new Chess(fenAfter),
    });

    return {
      san: vm.san,
      uci: normalizedUci,
      from: vm.from,
      to: vm.to,
      color: vm.color,
      fenBefore,
      fenAfter,
      evalBeforeCp: before.cp,
      evalAfterCp: after.cp,
      mateAfter: after.mate,
      evalLabel: formatEval(after.cp, after.mate),
      classification: result.classification,
      winLoss: Number(result.winLoss.toFixed(1)),
      accuracy: Number(result.accuracy.toFixed(1)),
      comment: result.comment,
      bestMove: result.bestMove,
      bestSan: result.bestSan,
      pvSan: result.pvSan,
    };
  });
}

export async function analyzeLinesBrowser(fen, rawDepth = 12, rawMultiPV = 3) {
  const depth = Math.max(8, Math.min(14, Number(rawDepth) || 12));
  const multipv = Math.max(1, Math.min(5, Number(rawMultiPV) || 3));
  const key = `${depth}:${multipv}:${fen}`;
  if (browserEngine.fenLinesCache.has(key)) {
    return { lines: browserEngine.fenLinesCache.get(key), depth, cached: true };
  }

  return browserEngine.runSerialized(async () => {
    const result = await browserEngine.analyzeFen(fen, depth, multipv);
    const formatted = (result.lines || []).slice(0, multipv).map((l) => ({
      multipv: l.multipv,
      depth: l.depth,
      cp: l.cp,
      mate: l.mate,
      evalLabel: formatEval(l.cp, l.mate),
      bestMove: l.bestMove,
      pvUci: l.pv || [],
      pvSan: pvToSan(fen, l.pv || [], 6),
    }));
    browserEngine.fenLinesCache.set(key, formatted);
    if (browserEngine.fenLinesCache.size > 200) {
      browserEngine.fenLinesCache.delete(browserEngine.fenLinesCache.keys().next().value);
    }
    return { lines: formatted, depth, cached: false };
  });
}
