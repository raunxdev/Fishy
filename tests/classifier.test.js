import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { classifyMove, cpToWinPct, formatEval, parsePgnClocks, formatClockSeconds, estimateSquareSEE } from '../server/classifier.js';
import { findOpeningName, isExactOpeningMove } from '../src/openings.js';

test('formatEval formats centipawns and mates cleanly', () => {
  assert.equal(formatEval(0, null), '0.0');
  assert.equal(formatEval(150, null), '+1.5');
  assert.equal(formatEval(-230, null), '-2.3');
  assert.equal(formatEval(10000, 3), 'M3');
  assert.equal(formatEval(-10000, -2), '-M2');
  assert.equal(formatEval(10000, 0), '1-0');
  assert.equal(formatEval(-10000, -0), '0-1');
});

test('non-sacrifice check is not classified as brilliant', () => {
  const before = new Chess('4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1');
  const after = new Chess('4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1');
  after.move('Qe6+');
  assert.equal(after.isCheck(), true);
  const res = classifyMove({
    moveIndex: 20,
    moveHistorySan: [],
    color: 'w',
    uci: 'e2e6',
    san: 'Qe6+',
    before: { cp: 400, mate: null, bestMove: 'e2e6', pv: ['e2e6'], lines: [{ cp: 400 }, { cp: 100 }] },
    after: { cp: 400, mate: null, bestMove: 'e8d8', pv: [], lines: [] },
    chessBefore: before,
    chessAfter: after,
  });
  assert.notEqual(res.classification, 'brilliant');
});

test('cpToWinPct is symmetric around 50%', () => {
  assert.equal(cpToWinPct(0), 50);
  const pos = cpToWinPct(300);
  const neg = cpToWinPct(-300);
  assert.ok(Math.abs(pos + neg - 100) < 0.001);
  assert.ok(pos > 70 && pos < 95);
});

test('classifyMove detects forced move when only 1 legal move exists', () => {
  // Black K h8, pinned R g7, White B f6, White R h1 covers h-file -> only Kg8 is legal!
  const bCheckFen = '7k/6r1/5B2/8/8/8/8/4K2R b - - 0 1';
  const chessBefore = new Chess(bCheckFen);
  const moves = chessBefore.moves({ verbose: true });
  assert.equal(moves.length, 1, `Expected 1 legal move, got ${moves.map((m) => m.san).join(', ')}`);
  const vm = moves[0];
  const chessAfter = new Chess(bCheckFen);
  chessAfter.move(vm);

  const res = classifyMove({
    moveIndex: 20,
    moveHistorySan: [],
    color: vm.color,
    uci: `${vm.from}${vm.to}`,
    san: vm.san,
    before: { cp: -900, mate: null, bestMove: `${vm.from}${vm.to}`, pv: [], lines: [] },
    after: { cp: -900, mate: null, bestMove: null, pv: [], lines: [] },
    chessBefore,
    chessAfter,
  });
  assert.equal(res.classification, 'forced');
  assert.equal(res.accuracy, 100);
});

test('classifyMove detects book move and blunder accurately', () => {
  const start = new Chess();
  const afterE4 = new Chess();
  afterE4.move('e4');
  const book = classifyMove({
    moveIndex: 0,
    moveHistorySan: ['e4'],
    color: 'w',
    uci: 'e2e4',
    san: 'e4',
    before: { cp: 30, mate: null, bestMove: 'e2e4', pv: ['e2e4'], lines: [] },
    after: { cp: 30, mate: null, bestMove: 'e7e5', pv: [], lines: [] },
    chessBefore: start,
    chessAfter: afterE4,
  });
  assert.equal(book.classification, 'book');

  const blunder = classifyMove({
    moveIndex: 24,
    moveHistorySan: [],
    color: 'w',
    uci: 'e2e4',
    san: 'e4',
    before: { cp: 200, mate: null, bestMove: 'd2d4', pv: ['d2d4'], lines: [] },
    after: { cp: -500, mate: null, bestMove: 'd7d5', pv: [], lines: [] },
    chessBefore: start,
    chessAfter: afterE4,
  });
  assert.equal(blunder.classification, 'blunder');
});

test('classifyMove detects missed mate cleanly for Black', () => {
  const before = new Chess('6k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1');
  const after = new Chess('6k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1');
  after.move('h6');
  const res = classifyMove({
    moveIndex: 30,
    moveHistorySan: [],
    color: 'b',
    uci: 'h7h6',
    san: 'h6',
    before: { cp: -9970, mate: -3, bestMove: 'g7g6', pv: [], lines: [] },
    after: { cp: -100, mate: null, bestMove: 'h2h3', pv: [], lines: [] },
    chessBefore: before,
    chessAfter: after,
  });
  assert.equal(res.classification, 'miss');
});

test('findOpeningName resolves deepest ECO opening match', () => {
  assert.equal(findOpeningName(['e4']), "King's Pawn Opening");
  assert.equal(findOpeningName(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']), 'Italian Game');
  assert.equal(
    findOpeningName(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3']),
    'Italian Game: Giuoco Piano Main Line'
  );
  assert.equal(findOpeningName([]), null);
});

test('classifyMove explains why a good move works and why a blunder fails', () => {
  // Knight fork: Nc7+ forks Black king on e8 and Black rook on a8
  const forkBefore = new Chess('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1');
  const forkAfter = new Chess('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1');
  forkAfter.move('Nc7+');
  const forkRes = classifyMove({
    moveIndex: 20,
    moveHistorySan: [],
    color: 'w',
    uci: 'd5c7',
    san: 'Nc7+',
    before: { cp: 500, mate: null, bestMove: 'd5c7', pv: ['d5c7', 'e8d8', 'c7a8'], lines: [{ cp: 500 }, { cp: 50 }] },
    after: { cp: 500, mate: null, bestMove: 'e8d8', pv: ['e8d8', 'c7a8'], lines: [] },
    chessBefore: forkBefore,
    chessAfter: forkAfter,
  });
  assert.match(forkRes.comment, /fork|rook/i);

  // Blunder leaving White queen hanging to Black rook
  const hangBefore = new Chess('3r4/4k3/8/8/8/3Q4/8/4K3 w - - 0 1');
  const hangAfterWrong = new Chess('3r4/4k3/8/8/8/3Q4/8/4K3 w - - 0 1');
  hangAfterWrong.move('Qd6+');
  const blunderRes = classifyMove({
    moveIndex: 24,
    moveHistorySan: [],
    color: 'w',
    uci: 'd3d6',
    san: 'Qd6+',
    before: { cp: 400, mate: null, bestMove: 'd3e4', pv: ['d3e4'], lines: [] },
    after: { cp: -500, mate: null, bestMove: 'd8d6', pv: ['d8d6'], lines: [] },
    chessBefore: hangBefore,
    chessAfter: hangAfterWrong,
  });
  assert.equal(blunderRes.classification, 'blunder');
  assert.match(blunderRes.comment, /Rxd6|vulnerable/i);
  assert.match(blunderRes.comment, /moving your queen to e4/i);
});

test('isExactOpeningMove matches exact ECO lines only', () => {
  assert.equal(isExactOpeningMove(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']), true);
  assert.equal(isExactOpeningMove(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'h6']), false);
});

test('parsePgnClocks extracts remaining and spent time accurately', () => {
  const pgn = '[TimeControl "600+5"]\n\n1. e4 {[%clk 0:09:58]} 1... e5 {[%clk 0:09:55]} 2. Nf3 {[%clk 0:09:56]}';
  const clocks = parsePgnClocks(pgn);
  assert.equal(clocks.length, 3);
  assert.equal(clocks[0].timeSpentSec, 2);
  assert.equal(clocks[1].timeSpentSec, 5);
  assert.equal(clocks[2].timeSpentSec, 7); // 598 + 5s inc - 596 = 7s
  assert.equal(formatClockSeconds(4.2), '4.2s');
  assert.equal(formatClockSeconds(75), '1:15');
});

test('parsePgnClocks stays aligned when a move is missing clock comment', () => {
  const pgn = '[TimeControl "600+0"]\n\n1. e4 {[%clk 0:09:55]} 1... e5 2. Nf3 {[%clk 0:09:50]} 2... Nc6 {[%clk 0:09:40]}';
  const clocks = parsePgnClocks(pgn);
  assert.equal(clocks.length, 4);
  assert.equal(clocks[0].timeSpentSec, 5);
  assert.equal(clocks[1].clockSec, null); // missing Black clock does NOT shift Nf3!
  assert.equal(clocks[2].clockSec, 590);
  assert.equal(clocks[2].timeSpentSec, 5);
  assert.equal(clocks[3].clockSec, 580);
  assert.equal(clocks[3].timeSpentSec, 20);
});

test('estimateSquareSEE uses standard swap back-propagation', () => {
  // Black bishop on g4 attacks White queen on d1 defended by White rook on a1 -> gain = 9 - 3 = 6 (NOT 9!)
  const seeBoard = new Chess('4k3/8/8/8/6b1/8/8/R2QK3 b - - 0 1');
  assert.equal(estimateSquareSEE(seeBoard, 'd1', 'b'), 6);

  // Knight (f4 -> d5) captures knight defended by pawn -> gain = 0 (3 - 3 = 0)
  const eqBoard = new Chess('4k3/8/8/3n4/5N2/8/8/4K3 w - - 0 1');
  assert.equal(estimateSquareSEE(eqBoard, 'd5', 'w'), 3); // undefended
  const defBoard = new Chess('4k3/8/4p3/3n4/5N2/8/8/4K3 w - - 0 1');
  assert.equal(estimateSquareSEE(defBoard, 'd5', 'w'), 0); // pawn recaptures knight: 3 - 3 = 0
  // Pawn (1) captures knight (3) defended by pawn (1) -> gain = 2
  const pawnWinBoard = new Chess('4k3/8/4p3/3n4/4P3/8/8/4K3 w - - 0 1');
  assert.equal(estimateSquareSEE(pawnWinBoard, 'd5', 'w'), 2);
  // Pawn + knight vs pawn defender -> White wins the full knight (3)
  const fullWinBoard = new Chess('4k3/8/4p3/3n4/4PN2/8/8/4K3 w - - 0 1');
  assert.equal(estimateSquareSEE(fullWinBoard, 'd5', 'w'), 3);
});

test('classifyMove detects genuine brilliant sacrifice via SEE', () => {
  // White plays Nd5 where Black pawn on e6 can capture it (gain = 3 - 1 = 2), yet engine loves it
  const before = new Chess('6k1/5ppp/4p3/8/8/2N5/4QPPP/6K1 w - - 0 1');
  const after = new Chess('6k1/5ppp/4p3/8/8/2N5/4QPPP/6K1 w - - 0 1');
  after.move('Nd5');
  const res = classifyMove({
    moveIndex: 20,
    moveHistorySan: [],
    color: 'w',
    uci: 'c3d5',
    san: 'Nd5',
    before: { cp: 450, mate: null, bestMove: 'c3d5', pv: ['c3d5', 'e6d5', 'e2e8'], lines: [{ cp: 450 }, { cp: 0 }] },
    after: { cp: 450, mate: null, bestMove: 'e6d5', pv: ['e6d5', 'e2e8'], lines: [] },
    chessBefore: before,
    chessAfter: after,
  });
  assert.equal(res.classification, 'brilliant');
  assert.equal(res.accuracy, 100);
});
