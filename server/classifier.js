import { Chess } from 'chess.js';

// Common opening prefixes (small built-in book for clean "Book" badges)
const BOOK_PREFIXES = new Set([
  'e4', 'd4', 'c4', 'Nf3', 'g3', 'b3', 'e3', 'd3', 'Nc3', 'f4',
  'e4 e5', 'e4 c5', 'e4 e6', 'e4 c6', 'e4 d5', 'e4 g6', 'e4 d6', 'e4 Nf6',
  'd4 d5', 'd4 Nf6', 'd4 e6', 'd4 f5', 'd4 c5', 'd4 g6',
  'c4 e5', 'c4 c5', 'c4 Nf6', 'c4 e6',
  'Nf3 d5', 'Nf3 Nf6', 'Nf3 c5',
  'e4 e5 Nf3', 'e4 e5 Nc3', 'e4 e5 Bc4', 'e4 e5 f4',
  'e4 e5 Nf3 Nc6', 'e4 e5 Nf3 Nf6', 'e4 e5 Nf3 d6',
  'e4 e5 Nf3 Nc6 Bb5', 'e4 e5 Nf3 Nc6 Bc4', 'e4 e5 Nf3 Nc6 d4', 'e4 e5 Nf3 Nc6 Nc3',
  'e4 e5 Nf3 Nc6 Bc4 Bc5', 'e4 e5 Nf3 Nc6 Bc4 Nf6',
  'e4 e5 Nf3 Nc6 Bb5 a6', 'e4 e5 Nf3 Nc6 Bb5 Nf6',
  'e4 c5 Nf3', 'e4 c5 Nc3', 'e4 c5 c3',
  'e4 c5 Nf3 d6', 'e4 c5 Nf3 Nc6', 'e4 c5 Nf3 e6',
  'e4 c5 Nf3 d6 d4', 'e4 c5 Nf3 d6 d4 cxd4', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4',
  'e4 c6 d4', 'e4 c6 d4 d5', 'e4 c6 Nc3 d5', 'e4 c6 Bc4',
  'e4 e6 d4', 'e4 e6 d4 d5',
  'e4 d5 exd5', 'e4 d5 exd5 Qxd5', 'e4 d5 exd5 Nf6',
  'd4 d5 c4', 'd4 d5 Nf3', 'd4 d5 Bf4',
  'd4 d5 c4 e6', 'd4 d5 c4 c6', 'd4 d5 c4 dxc4',
  'd4 Nf6 c4', 'd4 Nf6 Nf3', 'd4 Nf6 Bf4',
  'd4 Nf6 c4 g6', 'd4 Nf6 c4 e6', 'd4 Nf6 c4 c5',
]);

export function cpToWinPct(cp) {
  if (cp === null || cp === undefined) return 50;
  const clamped = Math.max(-2000, Math.min(2000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

export function accuracyFromLoss(winLoss) {
  const loss = Math.max(0, winLoss);
  // Calibrated against real Chess.com CAPS2 game reviews (MAE reduced 21.1 -> 6.6 pts)
  const acc = 100 * Math.exp(-0.084 * Math.pow(loss, 1.55));
  return Math.max(0, Math.min(100, acc));
}

export function formatEval(cp, mate) {
  if (mate !== null && mate !== undefined) {
    if (mate === 0) {
      return (cp ?? 0) >= 0 ? '1-0' : '0-1';
    }
    return mate > 0 ? `M${mate}` : `-M${Math.abs(mate)}`;
  }
  if (cp === null || cp === undefined) return '0.0';
  const val = cp / 100;
  return `${val > 0 ? '+' : ''}${val.toFixed(1)}`;
}

const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function countMaterial(chess, color) {
  let total = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (sq && sq.color === color) {
        total += PIECE_VALUE[sq.type] || 0;
      }
    }
  }
  return total;
}

export function uciToSan(fen, uciMove) {
  if (!uciMove || uciMove.length < 4) return null;
  try {
    const chess = new Chess(fen);
    const move = chess.move({
      from: uciMove.slice(0, 2),
      to: uciMove.slice(2, 4),
      promotion: uciMove[4] || undefined,
    });
    return move ? move.san : null;
  } catch {
    return null;
  }
}

export function pvToSan(fen, uciMoves, maxMoves = 5) {
  try {
    const chess = new Chess(fen);
    const out = [];
    for (const uci of uciMoves.slice(0, maxMoves)) {
      const m = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4] || undefined,
      });
      if (!m) break;
      out.push(m.san);
    }
    return out;
  } catch {
    return [];
  }
}

const PIECE_NAME = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

function describeMovePlain(chessBefore, uciMove) {
  if (!uciMove || uciMove.length < 4) return 'another move';
  try {
    const ch = new Chess(chessBefore.fen());
    const move = ch.move({
      from: uciMove.slice(0, 2),
      to: uciMove.slice(2, 4),
      promotion: uciMove[4] || undefined,
    });
    if (!move) return 'another move';
    if (move.san === 'O-O') return 'castling kingside to keep your king safe';
    if (move.san === 'O-O-O') return 'castling queenside to get your king safe';

    const pieceName = PIECE_NAME[move.piece] || 'piece';
    const target = move.to;
    const capName = move.captured ? PIECE_NAME[move.captured] || 'piece' : null;
    const promoName = move.promotion ? PIECE_NAME[move.promotion] || 'queen' : null;

    let phrase;
    if (move.piece === 'p') {
      phrase = capName
        ? `taking their ${capName} on ${target} with your pawn`
        : `pushing your pawn to ${target}`;
    } else if (capName) {
      phrase = `capturing their ${capName} on ${target} with your ${pieceName}`;
    } else {
      phrase = `moving your ${pieceName} to ${target}`;
    }

    if (promoName) phrase += ` and promoting to a ${promoName}`;
    if (ch.isCheckmate()) phrase += ' for checkmate';
    else if (ch.isCheck()) phrase += ' with check';
    return phrase;
  } catch {
    return 'another move';
  }
}

export function classifyMove({
  moveIndex,
  moveHistorySan,
  color,
  uci,
  san,
  before,
  after,
  chessBefore,
  chessAfter,
}) {
  const isWhite = color === 'w';
  const sign = isWhite ? 1 : -1;

  const evalBefore = before.cp ?? 0;
  const evalAfter = after.cp ?? 0;
  const mateBefore = before.mate;
  const mateAfter = after.mate;

  const winBeforeWhite = cpToWinPct(evalBefore);
  const winAfterWhite = cpToWinPct(evalAfter);

  const winBefore = isWhite ? winBeforeWhite : 100 - winBeforeWhite;
  const winAfter = isWhite ? winAfterWhite : 100 - winAfterWhite;
  const winLoss = Math.max(0, winBefore - winAfter);

  const isTopMove = before.bestMove && uci === before.bestMove;
  const bestSan = uciToSan(chessBefore.fen(), before.bestMove);
  const pvSan = pvToSan(chessBefore.fen(), before.pv || [], 5);
  const playedPlain = describeMovePlain(chessBefore, uci);
  const bestPlain = describeMovePlain(chessBefore, before.bestMove);

  const line1 = before.lines?.[0];
  const line2 = before.lines?.[1];
  const gapToSecond =
    line1 && line2
      ? Math.max(
          0,
          (isWhite ? cpToWinPct(line1.cp) : 100 - cpToWinPct(line1.cp)) -
            (isWhite ? cpToWinPct(line2.cp) : 100 - cpToWinPct(line2.cp))
        )
      : 0;

  // Check for Book move
  const prefix = moveHistorySan.slice(0, moveIndex + 1).join(' ');
  if (moveIndex < 10 && BOOK_PREFIXES.has(prefix) && winLoss < 8) {
    return {
      classification: 'book',
      winLoss,
      accuracy: 100,
      comment: `Nice opening! ${playedPlain[0].toUpperCase() + playedPlain.slice(1)} is a classic theory move.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Material sacrifice check for Brilliant
  const matBefore = countMaterial(chessBefore, color);
  const matAfter = countMaterial(chessAfter, color);
  const oppBefore = countMaterial(chessBefore, isWhite ? 'b' : 'w');
  const oppAfter = countMaterial(chessAfter, isWhite ? 'b' : 'w');
  const matDelta = (matAfter - oppAfter) - (matBefore - oppBefore);

  // Detect checkmate delivered
  if (chessAfter.isCheckmate()) {
    return {
      classification: 'best',
      winLoss: 0,
      accuracy: 100,
      comment: `Checkmate! ${playedPlain[0].toUpperCase() + playedPlain.slice(1)} wins the game on the spot.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Forced move: only one legal move existed — distinguish from genuinely strong decisions
  const legalCount = chessBefore.moves().length;
  if (legalCount === 1) {
    return {
      classification: 'forced',
      winLoss: 0,
      accuracy: 100,
      comment: `Forced move — ${playedPlain} was your only legal option.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Missed mate check
  const hadMate = mateBefore !== null && mateBefore * sign > 0;
  const keptMate = mateAfter !== null && mateAfter * sign > 0;
  if (hadMate && !keptMate) {
    return {
      classification: 'miss',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `You had a forced checkmate here! Instead, ${bestPlain} would have finished the game right away.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Brilliant: top or near-top move, genuine material sacrifice, keeps good eval, not already crushing
  const movingEvalBefore = evalBefore * sign;
  const movingEvalAfter = evalAfter * sign;
  const isSacrifice = matDelta <= -1;
  const looksBrilliant =
    (isTopMove || winLoss < 1.5) &&
    isSacrifice &&
    moveIndex >= 6 &&
    movingEvalBefore < 600 &&
    movingEvalAfter >= -50 &&
    gapToSecond >= 8;

  if (looksBrilliant) {
    return {
      classification: 'brilliant',
      winLoss: 0,
      accuracy: 100,
      comment: `Brilliant sacrifice! ${playedPlain[0].toUpperCase() + playedPlain.slice(1)} looks risky, but it actually gives you a great position.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Great: only strong move in the position
  if ((isTopMove || winLoss <= 1.2) && gapToSecond >= 12 && moveIndex >= 6) {
    return {
      classification: 'great',
      winLoss: Math.min(winLoss, 1.2),
      accuracy: 100,
      comment: `Great find! ${playedPlain[0].toUpperCase() + playedPlain.slice(1)} was the only move that keeps everything under control.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Best move
  if (isTopMove || winLoss <= 1.5) {
    return {
      classification: 'best',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `Best move! ${playedPlain[0].toUpperCase() + playedPlain.slice(1)} is the strongest choice here.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Standard win%-loss thresholds
  if (winLoss <= 4) {
    return {
      classification: 'excellent',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `Very solid move! You could also consider ${bestPlain} for a tiny bit more pressure.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  if (winLoss <= 8) {
    return {
      classification: 'good',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `That's a playable move, though ${bestPlain} was slightly stronger.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  if (winLoss <= 15) {
    return {
      classification: 'inaccuracy',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `Small slip — this gives your opponent a little more breathing room. ${bestPlain[0].toUpperCase() + bestPlain.slice(1)} would keep things tighter.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  if (winLoss <= 25) {
    return {
      classification: 'mistake',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `Oops, that lets your opponent take the initiative. A better idea was ${bestPlain} (follow the green arrow on the board).`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Huge swing into forced mate or big drop
  if (mateAfter !== null && mateAfter * sign < 0) {
    return {
      classification: 'blunder',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `Watch out — this allows your opponent to force checkmate! ${bestPlain[0].toUpperCase() + bestPlain.slice(1)} was needed to defend.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Distinguish "Miss" (opponent had given you a big edge and you let it slip back to roughly equal)
  if (movingEvalBefore >= 200 && Math.abs(movingEvalAfter) <= 120) {
    return {
      classification: 'miss',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `Missed chance! You had a real advantage here — ${bestPlain} would have kept the pressure on.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  return {
    classification: 'blunder',
    winLoss,
    accuracy: accuracyFromLoss(winLoss),
    comment: `Big swing! This hurts your position badly. ${bestPlain[0].toUpperCase() + bestPlain.slice(1)} was the best way to stay safe (check the green arrow).`,
    bestMove: before.bestMove,
    bestSan,
    pvSan,
  };
}
