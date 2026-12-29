import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';
import { StockfishEngine, findStockfishPath } from './stockfish.js';
import { classifyMove, formatEval, parsePgnClocks, pvToSan } from './classifier.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

const PORT = Number(process.env.PORT) || 3001;
const stockfishPath = findStockfishPath();
const engine = stockfishPath ? new StockfishEngine(stockfishPath) : null;

// Simple in-memory review cache keyed by PGN hash + depth
const reviewCache = new Map();
const fenEvalCache = new Map();
const fenLinesCache = new Map();
let activeAnalysisLock = Promise.resolve();

async function evalFenCached(fen, depth) {
  const key = `${depth}:${fen}`;
  if (fenEvalCache.has(key)) return fenEvalCache.get(key);
  const posChess = new Chess(fen);
  let ev;
  if (posChess.isCheckmate()) {
    const whiteMated = posChess.turn() === 'w';
    ev = { cp: whiteMated ? -10000 : 10000, mate: whiteMated ? -0 : 0, bestMove: null, pv: [], lines: [] };
  } else if (posChess.isDraw()) {
    ev = { cp: 0, mate: null, bestMove: null, pv: [], lines: [] };
  } else {
    ev = await engine.analyzeFen(fen, depth);
  }
  if (!ev.incomplete) {
    fenEvalCache.set(key, ev);
    if (fenEvalCache.size > 300) {
      const firstKey = fenEvalCache.keys().next().value;
      fenEvalCache.delete(firstKey);
    }
  }
  return ev;
}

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

// Health / engine status
app.get('/api/status', async (_req, res) => {
  res.json({
    ok: true,
    engineAvailable: Boolean(stockfishPath),
    enginePath: stockfishPath,
    engineName: engine?.engineName || (stockfishPath ? 'Stockfish' : null),
  });
});

// Check latest official Stockfish release on GitHub
app.get('/api/stockfish/check-update', async (_req, res) => {
  try {
    if (engine && !engine.ready) {
      await engine.start().catch(() => {});
    }
    const localName = engine?.engineName || (stockfishPath ? 'Stockfish' : 'Not installed');
    const localMatch = localName.match(/(\d+(?:\.\d+)?)/);
    const localVersion = localMatch ? localMatch[1] : null;

    const ghRes = await fetch(
      'https://api.github.com/repos/official-stockfish/Stockfish/releases/latest',
      {
        headers: {
          'User-Agent': 'FishyReview/1.0',
          Accept: 'application/vnd.github+json',
        },
      }
    );

    if (!ghRes.ok) {
      return res.status(502).json({ error: 'Could not reach GitHub releases.' });
    }

    const release = await ghRes.json();
    const tag = release.tag_name || '';
    const latestMatch = tag.match(/(\d+(?:\.\d+)?)/);
    const latestVersion = latestMatch ? latestMatch[1] : tag;

    const upToDate =
      localVersion && latestVersion
        ? Number(localVersion) >= Number(latestVersion)
        : false;

    res.json({
      localName,
      localVersion,
      latestTag: tag,
      latestVersion,
      releaseUrl: release.html_url,
      publishedAt: release.published_at,
      upToDate,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to check for updates.' });
  }
});

// Fetch player profile + recent games from Chess.com public API
app.get('/api/chesscom/games/:username', async (req, res) => {
  const username = req.params.username.trim().toLowerCase();
  if (!username) {
    return res.status(400).json({ error: 'Username is required.' });
  }

  const headers = {
    'User-Agent': 'FishyReview/1.0 (local personal chess review app)',
    'Cache-Control': 'no-cache',
  };
  const ts = Date.now();

  try {
    const [profileRes, statsRes, archivesRes] = await Promise.all([
      fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}?_=${ts}`, { headers }),
      fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/stats?_=${ts}`, { headers }),
      fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/archives?_=${ts}`, { headers }),
    ]);

    if (!profileRes.ok) {
      return res.status(profileRes.status === 404 ? 404 : 502).json({
        error: profileRes.status === 404 ? `Player "${req.params.username}" not found on Chess.com.` : 'Chess.com API error.',
      });
    }

    const profile = await profileRes.json();
    const stats = statsRes.ok ? await statsRes.json() : {};
    const archivesData = archivesRes.ok ? await archivesRes.json() : { archives: [] };

    // Always include current & previous UTC month even if archives index lags behind
    const nowUtc = new Date();
    const recentMonthUrls = [0, 1].map((i) => {
      const d = new Date(Date.UTC(nowUtc.getUTCFullYear(), nowUtc.getUTCMonth() - i, 1));
      const y = d.getUTCFullYear();
      const m = String(d.getUTCMonth() + 1).padStart(2, '0');
      return `https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/${y}/${m}`;
    });
    const allArchives = [...new Set([...recentMonthUrls, ...(archivesData.archives || [])])].sort().reverse();
    const archiveResponses = [];
    const batchSize = 6;
    for (let i = 0; i < allArchives.length; i += batchSize) {
      const batch = allArchives.slice(i, i + batchSize);
      const resBatch = await Promise.all(
        batch.map((url, idx) => {
          const isRecent = i === 0 && idx < 2;
          const reqUrl = isRecent ? `${url}?_=${ts}` : url;
          return fetch(reqUrl, { headers })
            .then((r) => (r.ok ? r.json() : { games: [] }))
            .catch(() => ({ games: [] }));
        })
      );
      archiveResponses.push(...resBatch);
    }

    const gameMap = new Map();
    for (const arch of archiveResponses) {
      for (const g of arch.games || []) {
        if (!g.pgn || g.rules !== 'chess') continue;
        const isWhite = g.white?.username?.toLowerCase() === username;
        const id = g.uuid || g.url || `${g.end_time}-${g.white?.username}-${g.black?.username}`;
        gameMap.set(id, {
          id,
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
        });
      }
    }
    const games = [...gameMap.values()].sort((a, b) => (b.endTime || 0) - (a.endTime || 0));

    res.json({
      player: {
        username: profile.username || req.params.username,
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
    });
  } catch (err) {
    console.error('Error fetching Chess.com games:', err);
    res.status(500).json({ error: 'Failed to connect to Chess.com.' });
  }
});

// Streamed Game Review endpoint (NDJSON)
app.post('/api/review', async (req, res) => {
  const { pgn, depth: rawDepth } = req.body || {};
  if (!pgn || typeof pgn !== 'string') {
    return res.status(400).json({ error: 'PGN is required.' });
  }
  if (!engine) {
    return res.status(500).json({
      error: 'Stockfish engine binary not found. Set STOCKFISH_PATH or install Stockfish via En Croissant.',
    });
  }

  const depth = Math.max(8, Math.min(18, Number(rawDepth) || 12));
  const cacheKey = crypto.createHash('sha1').update(`${depth}:${pgn.trim()}`).digest('hex');

  // Set up NDJSON streaming
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (payload) => {
    if (!res.writableEnded) {
      res.write(`${JSON.stringify(payload)}\n`);
    }
  };

  if (reviewCache.has(cacheKey)) {
    sendEvent({ type: 'complete', cached: true, review: reviewCache.get(cacheKey) });
    return res.end();
  }

  let chess;
  try {
    chess = new Chess();
    chess.loadPgn(pgn, { strict: false });
  } catch (err) {
    sendEvent({ type: 'error', error: 'Could not parse PGN.' });
    return res.end();
  }

  const headers = chess.header();
  const verboseMoves = chess.history({ verbose: true });
  const sanMoves = verboseMoves.map((m) => m.san);
  const clocks = parsePgnClocks(pgn);

  if (verboseMoves.length === 0) {
    sendEvent({ type: 'error', error: 'This PGN has no moves to analyze.' });
    return res.end();
  }

  let aborted = false;
  res.on('close', () => {
    if (!res.writableEnded) aborted = true;
  });

  // Serialize analysis jobs on the single Stockfish process
  const runJob = async () => {
    try {
      await engine.start();
      await engine.newGame();

      const totalPositions = verboseMoves.length + 1;
      const evals = [];
      const fens = [];

      const replay = new Chess();
      fens.push(replay.fen());
      for (const m of verboseMoves) {
        replay.move(m);
        fens.push(replay.fen());
      }

      sendEvent({
        type: 'start',
        total: verboseMoves.length,
        engineName: engine.engineName,
        depth,
      });

      // Evaluate starting position + every position after a move
      for (let i = 0; i < totalPositions; i++) {
        if (aborted) return;

        const posChess = new Chess(fens[i]);
        let ev;
        if (posChess.isCheckmate()) {
          // Side to move is checkmated
          const whiteMated = posChess.turn() === 'w';
          ev = {
            cp: whiteMated ? -10000 : 10000,
            mate: whiteMated ? -0 : 0,
            bestMove: null,
            pv: [],
            lines: [],
          };
        } else if (posChess.isDraw()) {
          ev = { cp: 0, mate: null, bestMove: null, pv: [], lines: [] };
        } else {
          ev = await engine.analyzeFen(fens[i], depth);
        }

        evals.push(ev);

        if (i > 0) {
          sendEvent({
            type: 'progress',
            current: i,
            total: verboseMoves.length,
            evalLabel: formatEval(ev.cp, ev.mate),
          });
        }
      }

      // Build detailed move-by-move review
      const moves = [];
      const counts = {
        w: { brilliant: 0, great: 0, tricky: 0, best: 0, excellent: 0, good: 0, forced: 0, book: 0, inaccuracy: 0, mistake: 0, miss: 0, blunder: 0 },
        b: { brilliant: 0, great: 0, tricky: 0, best: 0, excellent: 0, good: 0, forced: 0, book: 0, inaccuracy: 0, mistake: 0, miss: 0, blunder: 0 },
      };
      const accList = { w: [], b: [] };

      for (let i = 0; i < verboseMoves.length; i++) {
        const vm = verboseMoves[i];
        const chessBefore = new Chess(fens[i]);
        const chessAfter = new Chess(fens[i + 1]);
        const uci = `${vm.from}${vm.to}${vm.promotion || ''}`;

        const result = classifyMove({
          moveIndex: i,
          moveHistorySan: sanMoves,
          color: vm.color,
          uci,
          san: vm.san,
          before: evals[i],
          after: evals[i + 1],
          chessBefore,
          chessAfter,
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
          pvSan: result.pvSan,
          clockSec: clocks[i]?.clockSec ?? null,
          timeSpentSec: clocks[i]?.timeSpentSec ?? null,
        });
      }

      const avg = (arr) => (arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : 0);

      const whiteAcc = avg(accList.w);
      const blackAcc = avg(accList.b);

      // Compute phase ratings (Opening / Tactics / Endgame)
      const phaseAcc = (color, startPly, endPly) => {
        const subset = moves.filter(
          (m) => m.color === color && m.ply >= startPly && m.ply <= endPly
        );
        if (subset.length === 0) return null;
        const a = avg(subset.map((m) => m.accuracy));
        if (a >= 82) return { score: a, status: 'good' };
        if (a >= 65) return { score: a, status: 'ok' };
        return { score: a, status: 'weak' };
      };

      const phaseStats = {
        opening: { w: phaseAcc('w', 1, 16), b: phaseAcc('b', 1, 16) },
        tactics: { w: phaseAcc('w', 17, 48), b: phaseAcc('b', 17, 48) },
        endgame: { w: phaseAcc('w', 49, 999), b: phaseAcc('b', 49, 999) },
      };

      // Estimated Game Rating (mirrors Chess.com feel, clamped 100..3000)
      const baseW = Number(headers?.WhiteElo) || 800;
      const baseB = Number(headers?.BlackElo) || 800;
      const estimateGameRating = (base, acc) => {
        const delta = (acc - 75) * 14;
        const rounded = Math.round((base + delta) / 50) * 50;
        return Math.max(100, Math.min(3000, rounded));
      };

      const gameRating = {
        w: estimateGameRating(baseW, whiteAcc),
        b: estimateGameRating(baseB, blackAcc),
      };

      const review = {
        engineName: engine.engineName,
        depth,
        opening: extractOpeningFromPgn(pgn),
        headers,
        startFen: fens[0],
        startEvalCp: evals[0].cp,
        startEvalLabel: formatEval(evals[0].cp, evals[0].mate),
        accuracy: {
          w: whiteAcc,
          b: blackAcc,
        },
        gameRating,
        phaseStats,
        counts,
        moves,
      };

      reviewCache.set(cacheKey, review);
      if (reviewCache.size > 30) {
        const firstKey = reviewCache.keys().next().value;
        reviewCache.delete(firstKey);
      }

      sendEvent({ type: 'complete', cached: false, review });
      res.end();
    } catch (err) {
      console.error('Review error:', err);
      sendEvent({ type: 'error', error: err.message || 'Stockfish analysis failed.' });
      res.end();
    }
  };

  activeAnalysisLock = activeAnalysisLock.then(runJob, runJob);
});

// Single-move live Stockfish analysis for Free Exploration
app.post('/api/analyze-move', async (req, res) => {
  const { fenBefore, uci, depth: rawDepth } = req.body || {};
  if (!fenBefore || !uci || typeof fenBefore !== 'string' || typeof uci !== 'string') {
    return res.status(400).json({ error: 'fenBefore and uci are required.' });
  }
  if (!engine) {
    return res.status(500).json({ error: 'Stockfish engine binary not found.' });
  }

  let chessBefore;
  let chessAfter;
  let vm;
  try {
    chessBefore = new Chess(fenBefore);
    vm = chessBefore.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4] || undefined,
    });
    if (!vm) return res.status(400).json({ error: 'Illegal move.' });
    chessAfter = new Chess(chessBefore.fen());
  } catch {
    return res.status(400).json({ error: 'Invalid FEN or move.' });
  }

  const fenAfter = chessAfter.fen();
  const depth = Math.max(8, Math.min(16, Number(rawDepth) || 12));
  const normalizedUci = `${vm.from}${vm.to}${vm.promotion || ''}`;

  const runJob = async () => {
    try {
      await engine.start();
      const before = await evalFenCached(fenBefore, depth);
      const after = await evalFenCached(fenAfter, depth);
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

      res.json({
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
      });
    } catch (err) {
      console.error('Analyze move error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: err.message || 'Stockfish analysis failed.' });
      }
    }
  };

  activeAnalysisLock = activeAnalysisLock.then(runJob, runJob);
});

// Multi-PV top 3 engine lines endpoint
app.post('/api/analyze-lines', async (req, res) => {
  const { fen, depth: rawDepth, multipv: rawMultiPV } = req.body || {};
  if (!fen || typeof fen !== 'string') {
    return res.status(400).json({ error: 'fen is required.' });
  }
  if (!engine) {
    return res.status(500).json({ error: 'Stockfish engine binary not found.' });
  }

  let chess;
  try {
    chess = new Chess(fen);
  } catch {
    return res.status(400).json({ error: 'Invalid FEN.' });
  }

  if (chess.isCheckmate() || chess.isDraw()) {
    return res.json({ lines: [], depth: 0 });
  }

  const depth = Math.max(8, Math.min(18, Number(rawDepth) || 12));
  const multipv = Math.max(1, Math.min(5, Number(rawMultiPV) || 3));
  const key = `${depth}:${multipv}:${fen}`;
  if (fenLinesCache.has(key)) {
    return res.json({ lines: fenLinesCache.get(key), depth, cached: true });
  }

  const runJob = async () => {
    try {
      await engine.start();
      const result = await engine.analyzeFen(fen, depth, multipv);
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
      fenLinesCache.set(key, formatted);
      if (fenLinesCache.size > 250) {
        const firstKey = fenLinesCache.keys().next().value;
        fenLinesCache.delete(firstKey);
      }
      res.json({ lines: formatted, depth, cached: false });
    } catch (err) {
      console.error('Analyze lines error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: err.message || 'Stockfish analysis failed.' });
      }
    }
  };

  activeAnalysisLock = activeAnalysisLock.then(runJob, runJob);
});

// Serve built production frontend if present
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Fishy Review API running at http://localhost:${PORT}`);
  if (stockfishPath) {
    console.log(`Using Stockfish: ${stockfishPath}`);
  } else {
    console.warn('WARNING: Stockfish binary not found.');
  }
});

process.on('SIGINT', () => {
  engine?.quit();
  process.exit(0);
});
