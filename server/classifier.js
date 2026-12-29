import { Chess } from 'chess.js';
import { isExactOpeningMove } from '../src/openings.js';

export function parsePgnClocks(pgn) {
  if (!pgn || typeof pgn !== 'string') return [];
  const tcMatch = pgn.match(/\[TimeControl\s+"(\d+)(?:\+(\d+))?"\]/);
  const baseSec = tcMatch ? Number(tcMatch[1]) : null;
  const incSec = tcMatch && tcMatch[2] ? Number(tcMatch[2]) : 0;

  // Strip PGN header tag lines and line comments (preserving `[%clk ...]` inside `{...}`)
  const movetext = pgn
    .replace(/^\s*\[[A-Za-z0-9_]+\s+"[^"]*"\]\s*$/gm, ' ')
    .replace(/;[^\r\n]*/g, ' ');

  const tokenRegex = /\{([^}]*)\}|\((?:[^()]+)\)|\$\d+|\d+\.+|1-0|0-1|1\/2-1\/2|\*|([a-hNBRQKO][a-h1-8x=+#\-O]*)/g;
  const clocks = [];
  const prevByColor = { w: baseSec, b: baseSec };
  let ply = 0;
  let match;

  while ((match = tokenRegex.exec(movetext)) !== null) {
    if (match[2]) {
      // Actual SAN move token
      clocks.push({ ply: ply + 1, clockSec: null, timeSpentSec: null });
      ply++;
    } else if (match[1] !== undefined && clocks.length > 0) {
      // Comment attached to the most recent move
      const clk = match[1].match(/\[%clk\s+(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)\]/);
      if (clk) {
        const hrs = clk[1] ? Number(clk[1]) : 0;
        const mins = Number(clk[2]);
        const secs = Number(clk[3]);
        const remaining = hrs * 3600 + mins * 60 + secs;
        const idx = clocks.length - 1;
        const color = idx % 2 === 0 ? 'w' : 'b';
        const prev = prevByColor[color];
        let spent = null;
        if (prev !== null && prev !== undefined) {
          spent = Math.max(0, Number((prev + (idx >= 2 ? incSec : 0) - remaining).toFixed(1)));
        }
        prevByColor[color] = remaining;
        clocks[idx] = {
          ply: idx + 1,
          clockSec: Number(remaining.toFixed(1)),
          timeSpentSec: spent,
        };
      }
    }
  }
  return clocks;
}

export function formatClockSeconds(sec) {
  if (sec === null || sec === undefined || Number.isNaN(sec)) return null;
  const total = Math.max(0, sec);
  if (total < 10) return `${total.toFixed(1)}s`;
  if (total < 60) return `${Math.round(total)}s`;
  const m = Math.floor(total / 60);
  const s = Math.round(total % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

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

const CENTER_SQUARES = new Set(['d4', 'd5', 'e4', 'e5']);

export function estimateSquareSEE(chess, targetSq, attackerColor) {
  const target = chess.get(targetSq);
  if (!target || target.type === 'k') return 0;

  const findLeastAttacker = (ch, color) => {
    const atkSquares = ch.attackers(targetSq, color);
    if (!atkSquares.length) return null;
    let best = null;
    let bestVal = Infinity;
    for (const sq of atkSquares) {
      const p = ch.get(sq);
      if (!p) continue;
      const val = p.type === 'k' ? 100 : PIECE_VALUE[p.type] || 1;
      if (val < bestVal) {
        bestVal = val;
        best = { from: sq, type: p.type, value: val };
      }
    }
    return best;
  };

  // Clone position and force side-to-move to attackerColor for swap simulation
  const parts = chess.fen().split(' ');
  parts[1] = attackerColor;
  parts[3] = '-';
  let sim;
  try {
    sim = new Chess(parts.join(' '));
  } catch {
    return 0;
  }

  const gains = [];
  let side = attackerColor;
  let occupantVal = PIECE_VALUE[target.type] || 1;
  let depth = 0;

  while (depth < 8) {
    const atk = findLeastAttacker(sim, side);
    if (!atk) break;

    gains.push(depth === 0 ? occupantVal : occupantVal - gains[depth - 1]);
    // Don't simulate capturing with the king if the opponent still has attackers
    const opp = side === 'w' ? 'b' : 'w';
    if (atk.type === 'k' && sim.attackers(targetSq, opp).length > 0) {
      gains.pop();
      break;
    }

    // Remove the attacking piece and place it on targetSq
    sim.remove(atk.from);
    sim.remove(targetSq);
    sim.put({ type: atk.type, color: side }, targetSq);

    occupantVal = atk.value;
    side = opp;
    depth++;
  }

  if (!gains.length) return 0;
  for (let i = gains.length - 2; i >= 0; i--) {
    gains[i] = -Math.max(-gains[i], gains[i + 1]);
  }
  return Math.max(0, gains[0]);
}

function isPieceHanging(chess, sq, pieceColor) {
  const piece = chess.get(sq);
  if (!piece || piece.color !== pieceColor || piece.type === 'k') return false;
  const oppColor = pieceColor === 'w' ? 'b' : 'w';
  return estimateSquareSEE(chess, sq, oppColor) > 0;
}

function getFileHasOwnPawn(chess, fileChar, color) {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (sq && sq.type === 'p' && sq.color === color && sq.square[0] === fileChar) {
        return true;
      }
    }
  }
  return false;
}

function getForkOrAttackTargets(chessAfter, move, color) {
  const oppColor = color === 'w' ? 'b' : 'w';
  const moverVal = PIECE_VALUE[move.promotion || move.piece] || 1;
  const targets = [];

  for (const row of chessAfter.board()) {
    for (const sq of row) {
      if (!sq || sq.color !== oppColor) continue;
      const attackers = chessAfter.attackers(sq.square, color);
      if (!attackers.includes(move.to)) continue;
      if (sq.type === 'k') {
        targets.push({ square: sq.square, type: 'k', value: 100, undefended: false });
        continue;
      }
      const val = PIECE_VALUE[sq.type] || 1;
      const undefended = chessAfter.attackers(sq.square, oppColor).length === 0;
      if (val >= 3 && (undefended || val > moverVal || val >= 5)) {
        targets.push({ square: sq.square, type: sq.type, value: val, undefended });
      }
    }
  }
  return targets.sort((a, b) => b.value - a.value);
}

function getMoveReasonClause(chessBefore, uciMove, evalObj, color, moveIndex = 0) {
  if (!uciMove || uciMove.length < 4) return null;
  try {
    const ch = new Chess(chessBefore.fen());
    const move = ch.move({
      from: uciMove.slice(0, 2),
      to: uciMove.slice(2, 4),
      promotion: uciMove[4] || undefined,
    });
    if (!move) return null;

    const oppColor = color === 'w' ? 'b' : 'w';
    const sign = color === 'w' ? 1 : -1;
    const parts = [];

    if (ch.isCheckmate()) {
      return 'it delivers checkmate immediately';
    }

    if (evalObj?.mate !== null && evalObj?.mate !== undefined && evalObj.mate * sign > 0) {
      const m = Math.abs(evalObj.mate);
      parts.push(`it sets up a forced checkmate in ${m}`);
    }

    const targets = getForkOrAttackTargets(ch, move, color);
    const valuableNonKing = targets.filter((t) => t.type !== 'k');
    const checksKing = ch.isCheck();

    // Fork / double attack
    if (checksKing && valuableNonKing.some((t) => t.undefended || t.value >= 5)) {
      const top = valuableNonKing[0];
      parts.push(`it forks their king and ${PIECE_NAME[top.type]} on ${top.square}`);
    } else if (valuableNonKing.length >= 2) {
      const [t1, t2] = valuableNonKing;
      parts.push(`it attacks both their ${PIECE_NAME[t1.type]} on ${t1.square} and ${PIECE_NAME[t2.type]} on ${t2.square}`);
    }

    // Castling
    if (move.san === 'O-O' || move.san === 'O-O-O') {
      parts.push('it gets your king to safety and brings your rook into the game');
    }

    // Promotion
    if (move.promotion) {
      parts.push(`it promotes your pawn into a ${PIECE_NAME[move.promotion] || 'queen'}`);
    }

    // Capture reasoning
    if (move.captured && parts.length < 2) {
      const capVal = PIECE_VALUE[move.captured] || 1;
      const moverVal = PIECE_VALUE[move.piece] || 1;
      const wasUndefended = chessBefore.attackers(move.to, oppColor).length === 0;
      const capName = PIECE_NAME[move.captured] || 'piece';

      if (capVal > moverVal && capVal >= 5) {
        parts.push(`it wins the exchange by taking their ${capName}`);
      } else if (capVal > moverVal) {
        parts.push(`it wins material by capturing their ${capName}`);
      } else if (wasUndefended && capVal >= 3) {
        parts.push(`it captures their undefended ${capName} on ${move.to}`);
      } else if (wasUndefended && capVal === 1) {
        parts.push(`it picks up a free pawn on ${move.to}`);
      }
    }

    // Saving a hanging piece
    if (parts.length < 2 && move.piece !== 'p' && move.piece !== 'k') {
      const wasHanging = isPieceHanging(chessBefore, move.from, color);
      const nowSafe = !isPieceHanging(ch, move.to, color);
      if (wasHanging && nowSafe) {
        parts.push(`it saves your ${PIECE_NAME[move.piece]} from being captured`);
      }
    }

    // Attacking a major or undefended piece
    if (parts.length === 0 && valuableNonKing.length === 1) {
      const t = valuableNonKing[0];
      const tName = PIECE_NAME[t.type];
      if (t.undefended) {
        parts.push(`it threatens their undefended ${tName} on ${t.square}`);
      } else {
        parts.push(`it puts pressure on their ${tName} on ${t.square}`);
      }
    }

    // Check with tempo
    if (parts.length === 0 && checksKing) {
      parts.push('it puts the enemy king in check and forces a response');
    }

    // Rook on open file
    if (parts.length === 0 && move.piece === 'r') {
      const fileChar = move.to[0];
      if (!getFileHasOwnPawn(ch, fileChar, color)) {
        const oppHasPawn = getFileHasOwnPawn(ch, fileChar, oppColor);
        parts.push(
          oppHasPawn
            ? `it puts your rook on the semi-open ${fileChar}-file to pressure their position`
            : `it controls the open ${fileChar}-file with your rook`
        );
      }
    }

    // Opening / early middlegame development
    if (parts.length === 0 && moveIndex < 24 && (move.piece === 'n' || move.piece === 'b')) {
      const startRank = color === 'w' ? '1' : '8';
      if (move.from[1] === startRank) {
        parts.push(`it develops your ${PIECE_NAME[move.piece]} to an active square`);
      }
    }

    // Center control
    if (parts.length === 0 && CENTER_SQUARES.has(move.to)) {
      parts.push(`it claims important control over the center on ${move.to}`);
    }

    // Passed / advanced pawn push
    if (parts.length === 0 && move.piece === 'p') {
      const rank = Number(move.to[1]);
      if ((color === 'w' && rank >= 6) || (color === 'b' && rank <= 3)) {
        parts.push(`it advances your pawn closer to promotion`);
      }
    }

    if (parts.length === 0 && move.captured) {
      parts.push(`it trades off their ${PIECE_NAME[move.captured]} to simplify the position`);
    }

    if (!parts.length) return null;
    return parts.slice(0, 2).join(' and ');
  } catch {
    return null;
  }
}

function getConsequenceClause(chessAfter, afterEval, color) {
  const oppColor = color === 'w' ? 'b' : 'w';
  const sign = color === 'w' ? 1 : -1;

  if (afterEval?.mate !== null && afterEval?.mate !== undefined && afterEval.mate * sign < 0) {
    const m = Math.abs(afterEval.mate);
    return `allows your opponent to force checkmate in ${m}`;
  }

  const replyUci = afterEval?.bestMove || afterEval?.pv?.[0];
  if (!replyUci || replyUci.length < 4) return null;

  try {
    const ch = new Chess(chessAfter.fen());
    const reply = ch.move({
      from: replyUci.slice(0, 2),
      to: replyUci.slice(2, 4),
      promotion: replyUci[4] || undefined,
    });
    if (!reply) return null;

    if (ch.isCheckmate()) {
      return `allows immediate checkmate with ${reply.san}`;
    }

    const targets = getForkOrAttackTargets(ch, reply, oppColor);
    const nonKing = targets.filter((t) => t.type !== 'k');
    if (ch.isCheck() && nonKing.some((t) => t.undefended || t.value >= 5)) {
      return `walks into a fork with ${reply.san}, hitting your king and ${PIECE_NAME[nonKing[0].type]}`;
    }
    if (nonKing.length >= 2) {
      return `allows a double attack with ${reply.san} against your ${PIECE_NAME[nonKing[0].type]} and ${PIECE_NAME[nonKing[1].type]}`;
    }

    if (reply.captured) {
      const capVal = PIECE_VALUE[reply.captured] || 1;
      const capName = PIECE_NAME[reply.captured] || 'piece';
      const replyVal = PIECE_VALUE[reply.piece] || 1;
      const wasHanging = isPieceHanging(chessAfter, reply.to, color);
      if (capVal >= 3 && (wasHanging || capVal > replyVal)) {
        return `leaves your ${capName} on ${reply.to} vulnerable to ${reply.san}`;
      }
      if (capVal === 1 && wasHanging) {
        return `drops a pawn to ${reply.san}`;
      }
    }

    if (reply.promotion) {
      return `lets your opponent promote with ${reply.san}`;
    }

    if (ch.isCheck()) {
      return `exposes your king to ${reply.san} with tempo`;
    }

    return null;
  } catch {
    return null;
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
  const playedReason = getMoveReasonClause(chessBefore, uci, after, color, moveIndex);
  const bestReason = getMoveReasonClause(chessBefore, before.bestMove, before, color, moveIndex);
  const consequence = getConsequenceClause(chessAfter, after, color);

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

  // Check for Book move using the full ECO opening database in src/openings.js
  if (moveIndex < 16 && isExactOpeningMove(moveHistorySan.slice(0, moveIndex + 1)) && winLoss < 8) {
    const why = playedReason ? ` ${playedReason[0].toUpperCase() + playedReason.slice(1)}.` : '';
    return {
      classification: 'book',
      winLoss,
      accuracy: 100,
      comment: `Nice opening! ${playedPlain[0].toUpperCase() + playedPlain.slice(1)} is a classic theory move.${why}`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Real material sacrifice check: after the move, is the moved piece (or a newly offered valuable piece)
  // losing >= 2 points of material according to SEE? (Fixes old impossible matDelta <= -1 check.)
  const oppColor = isWhite ? 'b' : 'w';
  const toSq = uci.slice(2, 4);
  const movedPieceAfter = chessAfter.get(toSq);
  let offeredSacrifice = false;
  if (movedPieceAfter && movedPieceAfter.color === color && movedPieceAfter.type !== 'k') {
    if (estimateSquareSEE(chessAfter, toSq, oppColor) >= 2) {
      offeredSacrifice = true;
    }
  }
  if (!offeredSacrifice) {
    for (const row of chessAfter.board()) {
      for (const sq of row) {
        if (!sq || sq.color !== color || sq.type === 'k' || sq.type === 'p' || sq.square === toSq) continue;
        const seeAfter = estimateSquareSEE(chessAfter, sq.square, oppColor);
        if (seeAfter >= 2 && estimateSquareSEE(chessBefore, sq.square, oppColor) < seeAfter) {
          offeredSacrifice = true;
          break;
        }
      }
      if (offeredSacrifice) break;
    }
  }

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
    const m = Math.abs(mateBefore);
    return {
      classification: 'miss',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `You had a forced checkmate in ${m} here! Instead, ${bestPlain} would have finished the game because ${bestReason || 'it leads directly to mate'}.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Brilliant: top or near-top move, genuine material sacrifice, keeps good eval, not already crushing
  const movingEvalBefore = evalBefore * sign;
  const movingEvalAfter = evalAfter * sign;
  const isSacrifice = offeredSacrifice;
  const looksBrilliant =
    (isTopMove || winLoss < 1.5) &&
    isSacrifice &&
    moveIndex >= 6 &&
    movingEvalBefore < 600 &&
    movingEvalAfter >= -50 &&
    gapToSecond >= 8;

  if (looksBrilliant) {
    const why = playedReason ? ` because ${playedReason}` : '';
    return {
      classification: 'brilliant',
      winLoss: 0,
      accuracy: 100,
      comment: `Brilliant sacrifice! ${playedPlain[0].toUpperCase() + playedPlain.slice(1)} gives up material, but it works${why} and leaves you with a strong attack.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Great: only strong move in the position
  if ((isTopMove || winLoss <= 1.2) && gapToSecond >= 12 && moveIndex >= 6) {
    const why = playedReason ? ` because ${playedReason}` : '';
    return {
      classification: 'great',
      winLoss: Math.min(winLoss, 1.2),
      accuracy: 100,
      comment: `Great find! ${playedPlain[0].toUpperCase() + playedPlain.slice(1)} was the only move that keeps everything under control${why}.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Best move
  if (isTopMove || winLoss <= 1.5) {
    const why = playedReason ? ` because ${playedReason}` : ' — it keeps maximum pressure and improves your position';
    return {
      classification: 'best',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `Best move! ${playedPlain[0].toUpperCase() + playedPlain.slice(1)} is the strongest choice here${why}.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Tricky / Interesting (!?): sharp playable move posing tactical problems
  const afterTargets = (() => {
    try {
      const mInfo = new Chess(chessBefore.fen()).move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4] || undefined,
      });
      return mInfo ? getForkOrAttackTargets(chessAfter, mInfo, color) : [];
    } catch {
      return [];
    }
  })();
  const posesSharpThreat =
    afterTargets.some((t) => t.type !== 'k' && (t.undefended || t.value >= 5)) ||
    afterTargets.filter((t) => t.type !== 'k').length >= 2 ||
    (isSacrifice && movingEvalAfter >= -120);

  if (
    moveIndex >= 8 &&
    winLoss > 1.5 &&
    winLoss <= 9 &&
    posesSharpThreat &&
    (chessAfter.isCheck() || isSacrifice || afterTargets.filter((t) => t.type !== 'k').length >= 2)
  ) {
    const why = playedReason ? ` because ${playedReason}` : '';
    return {
      classification: 'tricky',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `Interesting try! ${playedPlain[0].toUpperCase() + playedPlain.slice(1)} creates sharp tactical problems${why}, even though ${bestPlain} was objectively cleaner.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Standard win%-loss thresholds
  if (winLoss <= 4) {
    const whyPlayed = playedReason ? ` because ${playedReason}` : '';
    const whyBest = bestReason ? ` (${bestReason})` : '';
    return {
      classification: 'excellent',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `Very solid move${whyPlayed}! You could also consider ${bestPlain}${whyBest} for a tiny bit more pressure.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  if (winLoss <= 8) {
    const whyPlayed = playedReason ? ` — ${playedReason}` : '';
    const whyBest = bestReason ? ` because ${bestReason}` : '';
    return {
      classification: 'good',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `A playable move${whyPlayed}. Still, ${bestPlain} was slightly stronger${whyBest}.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  if (winLoss <= 15) {
    const issue = consequence ? `This ${consequence}. ` : 'This gives your opponent a little more breathing room. ';
    const whyBest = bestReason ? ` because ${bestReason}` : ' to keep things tighter';
    return {
      classification: 'inaccuracy',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `Small slip — ${issue}Instead, ${bestPlain} was better${whyBest}.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  if (winLoss <= 25) {
    const issue = consequence ? `This ${consequence}. ` : 'That lets your opponent take the initiative. ';
    const whyBest = bestReason ? ` because ${bestReason}` : '';
    return {
      classification: 'mistake',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `Mistake — ${issue}You should have tried ${bestPlain}${whyBest}.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Huge swing into forced mate or big drop
  if (mateAfter !== null && mateAfter * sign < 0) {
    const m = Math.abs(mateAfter);
    const whyBest = bestReason ? ` because ${bestReason}` : ' to defend the mate threat';
    return {
      classification: 'blunder',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `Watch out — this allows forced checkmate in ${m}! ${bestPlain[0].toUpperCase() + bestPlain.slice(1)} was needed${whyBest}.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  // Distinguish "Miss" (opponent had given you a big edge and you let it slip back to roughly equal)
  if (movingEvalBefore >= 200 && Math.abs(movingEvalAfter) <= 120) {
    const issue = consequence ? `This ${consequence}. ` : 'You let a winning advantage slip. ';
    const whyBest = bestReason ? ` because ${bestReason}` : ' to keep the pressure on';
    return {
      classification: 'miss',
      winLoss,
      accuracy: accuracyFromLoss(winLoss),
      comment: `Missed chance! ${issue}${bestPlain[0].toUpperCase() + bestPlain.slice(1)} would have kept your advantage${whyBest}.`,
      bestMove: before.bestMove,
      bestSan,
      pvSan,
    };
  }

  const issue = consequence ? `This ${consequence}. ` : 'This hurts your position badly. ';
  const whyBest = bestReason ? ` because ${bestReason}` : ' to stay safe';
  return {
    classification: 'blunder',
    winLoss,
    accuracy: accuracyFromLoss(winLoss),
    comment: `Blunder — ${issue}${bestPlain[0].toUpperCase() + bestPlain.slice(1)} was the best way to play${whyBest}.`,
    bestMove: before.bestMove,
    bestSan,
    pvSan,
  };
}
