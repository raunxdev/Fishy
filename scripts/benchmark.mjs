import fs from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';
import { StockfishEngine, findStockfishPath } from '../server/stockfish.js';
import { classifyMove, formatEval } from '../server/classifier.js';

const DATASET_PATH = path.resolve(process.argv[2] || 'benchmark/sample_dataset.json');
const DEPTH = Number(process.argv[3] || 12);

if (!fs.existsSync(DATASET_PATH)) {
  console.error(`Dataset not found: ${DATASET_PATH}`);
  process.exit(1);
}

const stockfishPath = findStockfishPath();
if (!stockfishPath) {
  console.error('Stockfish binary not found. Place bin/stockfish.exe or set STOCKFISH_PATH.');
  process.exit(1);
}

const dataset = JSON.parse(fs.readFileSync(DATASET_PATH, 'utf8'));
const games = Array.isArray(dataset.games) ? dataset.games : [];
if (!games.length) {
  console.error('Dataset contains no games.');
  process.exit(1);
}

const engine = new StockfishEngine(stockfishPath);

function avg(arr) {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

try {
  await engine.start();
  console.log(`\nFishy Calibration Benchmark`);
  console.log(`Engine : ${engine.engineName} (Full native)`);
  console.log(`Depth  : ${DEPTH} (MultiPV 2)`);
  console.log(`Dataset: ${DATASET_PATH} (${games.length} game${games.length === 1 ? '' : 's'})\n`);

  const accDiffsW = [];
  const accDiffsB = [];
  let labelTotal = 0;
  let labelMatch = 0;
  const disagreements = [];
  const countSummary = { fishy: {}, ref: {} };

  for (const g of games) {
    const chess = new Chess();
    chess.loadPgn(g.pgn, { strict: false });
    const verboseMoves = chess.history({ verbose: true });
    const sanMoves = verboseMoves.map((m) => m.san);

    const replay = new Chess();
    const fens = [replay.fen()];
    for (const m of verboseMoves) {
      replay.move(m);
      fens.push(replay.fen());
    }

    await engine.newGame();
    const evals = [];
    for (let i = 0; i < fens.length; i++) {
      const pos = new Chess(fens[i]);
      if (pos.isCheckmate()) {
        const whiteMated = pos.turn() === 'w';
        evals.push({ cp: whiteMated ? -10000 : 10000, mate: whiteMated ? -0 : 0, bestMove: null, pv: [], lines: [] });
      } else if (pos.isDraw()) {
        evals.push({ cp: 0, mate: null, bestMove: null, pv: [], lines: [] });
      } else {
        evals.push(await engine.analyzeFen(fens[i], DEPTH, 2));
      }
    }

    const acc = { w: [], b: [] };
    const refLabels = g.chesscom?.moves || {};

    for (let i = 0; i < verboseMoves.length; i++) {
      const vm = verboseMoves[i];
      const uci = `${vm.from}${vm.to}${vm.promotion || ''}`;
      const res = classifyMove({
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

      acc[vm.color].push(res.accuracy);
      countSummary.fishy[res.classification] = (countSummary.fishy[res.classification] || 0) + 1;

      const plyKey = String(i + 1);
      const refClass = refLabels[plyKey] || null;
      if (refClass) {
        labelTotal += 1;
        countSummary.ref[refClass] = (countSummary.ref[refClass] || 0) + 1;
        if (refClass === res.classification) {
          labelMatch += 1;
        } else {
          disagreements.push({
            game: g.id || g.name || 'game',
            move: `${Math.floor(i / 2) + 1}${vm.color === 'w' ? '.' : '...'} ${vm.san}`,
            fishy: res.classification,
            chesscom: refClass,
            eval: formatEval(evals[i + 1].cp, evals[i + 1].mate),
            winLoss: Number(res.winLoss.toFixed(1)),
          });
        }
      }
    }

    const fishyW = Number(avg(acc.w).toFixed(1));
    const fishyB = Number(avg(acc.b).toFixed(1));
    const refW = g.chesscom?.accuracy?.w ?? null;
    const refB = g.chesscom?.accuracy?.b ?? null;

    if (refW !== null) accDiffsW.push(fishyW - refW);
    if (refB !== null) accDiffsB.push(fishyB - refB);

    console.log(`• ${g.name || g.id} (${verboseMoves.length} plies)`);
    console.log(`  White accuracy: Fishy ${fishyW}%${refW !== null ? `  vs  Chess.com ${refW}%  (Δ ${(fishyW - refW >= 0 ? '+' : '') + (fishyW - refW).toFixed(1)})` : ''}`);
    console.log(`  Black accuracy: Fishy ${fishyB}%${refB !== null ? `  vs  Chess.com ${refB}%  (Δ ${(fishyB - refB >= 0 ? '+' : '') + (fishyB - refB).toFixed(1)})` : ''}`);
  }

  console.log('\n--- Fishy Label Distribution ---');
  for (const [k, v] of Object.entries(countSummary.fishy).sort((a, b) => b[1] - a[1])) {
    const ref = countSummary.ref[k] !== undefined ? ` (Chess.com ref: ${countSummary.ref[k]})` : '';
    console.log(`  ${k.padEnd(11)} ${String(v).padStart(3)}${ref}`);
  }

  const allDiffs = [...accDiffsW, ...accDiffsB];
  if (allDiffs.length) {
    const mae = avg(allDiffs.map(Math.abs));
    const bias = avg(allDiffs);
    console.log(`\nAccuracy MAE  : ${mae.toFixed(2)} pts`);
    console.log(`Accuracy Bias : ${bias >= 0 ? '+' : ''}${bias.toFixed(2)} pts (Fishy − Chess.com)`);
  }

  if (labelTotal > 0) {
    console.log(`Label Match   : ${labelMatch}/${labelTotal} (${((labelMatch / labelTotal) * 100).toFixed(1)}%)`);
    if (disagreements.length) {
      console.log('\nDisagreements:');
      for (const d of disagreements) {
        console.log(`  [${d.game}] ${d.move.padEnd(12)} Fishy=${d.fishy.padEnd(10)} Chess.com=${d.chesscom.padEnd(10)} eval=${d.eval.padEnd(6)} loss=${d.winLoss}%`);
      }
    }
  } else {
    console.log('\nTip: Add chesscom.accuracy and chesscom.moves (ply -> label) to benchmark/sample_dataset.json to compute exact MAE and label agreement.');
  }
  console.log('');
} finally {
  engine.quit();
}
