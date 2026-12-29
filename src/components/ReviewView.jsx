import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Play,
  Pause,
  RotateCcw,
  Star,
  Volume2,
  VolumeX,
  Loader2,
  CheckCircle2,
  HelpCircle,
  AlertCircle,
  Clock,
  BookOpen,
  Crosshair,
  Crown,
  Heart,
  Copy,
  Check,
  Download,
  ListTree,
  Undo2,
} from 'lucide-react';
import EvalBar from './EvalBar.jsx';
import EvalGraph from './EvalGraph.jsx';
import CoachAvatar from './CoachAvatar.jsx';
import ClassBadge from './ClassBadge.jsx';
import BoardArrowOverlay from './BoardArrowOverlay.jsx';
import UserDrawOverlay from './UserDrawOverlay.jsx';
import CapturedPieces from './CapturedPieces.jsx';
import { CLASSIFICATIONS, CLASSIFICATION_ORDER } from '../constants.js';
import { getBoardTheme, getPieceExt } from '../themes.js';
import { getMoveSoundType, playMoveSound, preloadSounds } from '../sounds.js';
import { findOpeningName } from '../openings.js';
import { formatClockSeconds, parsePgnClocks } from '../../server/classifier.js';
import { analyzeMoveBrowser, analyzeLinesBrowser } from '../engine/browserApi.js';
import { t, tClass, formatCoachMoveTitle, localizeCoachComment, getSummaryCoachLineLocalized } from '../i18n.js';

function CoachScrollBox({ children, resetKey }) {
  const ref = useRef(null);
  const [canScrollMore, setCanScrollMore] = useState(false);

  const checkOverflow = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setCanScrollMore(el.scrollHeight - el.scrollTop - el.clientHeight > 2);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollTop = 0;
    const raf = requestAnimationFrame(checkOverflow);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(checkOverflow) : null;
    if (ro) ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
    };
  }, [resetKey, checkOverflow]);

  return (
    <>
      <div
        ref={ref}
        onScroll={checkOverflow}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-1"
      >
        {children}
      </div>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-7 rounded-b-[12px] bg-gradient-to-t from-white via-white/85 to-transparent transition-opacity duration-150 ${
          canScrollMore ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </>
  );
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const PIECE_CODES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];

function buildPieceRenderers(pieceSet) {
  const ext = getPieceExt(pieceSet);
  return Object.fromEntries(
    PIECE_CODES.map((code) => [
      code,
      ({ svgStyle }) => (
        <img
          src={`/pieces/${pieceSet}/${code}.${ext}`}
          alt={code}
          draggable={false}
          onError={(e) => {
            const img = e.currentTarget;
            if (!img.dataset.retried) {
              img.dataset.retried = '1';
              setTimeout(() => {
                img.src = `/pieces/${pieceSet}/${code}.${ext}?r=1`;
              }, 400);
            }
          }}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            userSelect: 'none',
            pointerEvents: 'none',
            ...svgStyle,
          }}
        />
      ),
    ])
  );
}

function getSummaryCoachLine(review, playerColor = 'w') {
  if (!review) return '';
  const myAcc = playerColor === 'w' ? review.accuracy.w : review.accuracy.b;
  const oppAcc = playerColor === 'w' ? review.accuracy.b : review.accuracy.w;
  const myBlunders = playerColor === 'w' ? review.counts.w.blunder : review.counts.b.blunder;
  const myBrilliants = playerColor === 'w' ? review.counts.w.brilliant : review.counts.b.brilliant;

  if (myBrilliants > 0) {
    return `You found ${myBrilliants} brilliant move${myBrilliants > 1 ? 's' : ''}! Let's review your best moments and key turning points.`;
  }
  if (myAcc >= 85) {
    return `Strong game! You played with ${myAcc.toFixed(1)}% accuracy. Let's check the few moves that could make it even sharper.`;
  }
  if (oppAcc - myAcc >= 8) {
    return `Your opponent might have been more prepared this game. Let's review the key moments and improve!`;
  }
  if (myBlunders >= 2) {
    return `A few big tactical swings decided this one. Let's walk through the blunders so you spot them next time!`;
  }
  return `Solid battle! You played at ${myAcc.toFixed(1)}% accuracy. Hit Start Review to step through every key moment.`;
}

function PhaseIcon({ stat }) {
  if (!stat) return <span className="text-[11px] text-[#78756e]">—</span>;
  const pctLabel = `${stat.score.toFixed(0)}%`;
  const badgeType =
    stat.status === 'good' ? 'good' : stat.status === 'ok' ? 'mistake' : 'miss';
  return (
    <span className="inline-flex items-center justify-center" title={`${pctLabel} accuracy`}>
      <ClassBadge type={badgeType} size={23} />
    </span>
  );
}

function SpeechBubbleTail() {
  return (
    <svg
      width="11"
      height="18"
      viewBox="0 0 11 18"
      className="absolute -left-[9px] top-1/2 -translate-y-1/2 pointer-events-none"
      aria-hidden="true"
    >
      <path
        d="M11 0 C8 6, 4 8, 0 9 C4 10, 8 12, 11 18 Z"
        fill="#ffffff"
      />
    </svg>
  );
}

function getCoachMood(classification) {
  if (!classification) return 'neutral';
  if (['brilliant', 'great', 'best', 'excellent'].includes(classification)) return 'happy';
  if (classification === 'inaccuracy') return 'thinking';
  if (['mistake', 'miss', 'blunder'].includes(classification)) return 'concerned';
  return 'neutral';
}

function findKingSquare(fen, color) {
  if (!fen || typeof fen !== 'string') return null;
  const target = color === 'w' ? 'K' : 'k';
  const placement = fen.split(' ')[0] || '';
  const ranks = placement.split('/');
  const files = 'abcdefgh';
  for (let r = 0; r < ranks.length && r < 8; r++) {
    let col = 0;
    for (let i = 0; i < ranks[r].length; i++) {
      const ch = ranks[r][i];
      if (ch === target) return `${files[col]}${8 - r}`;
      const num = Number(ch);
      col += Number.isNaN(num) ? 1 : num;
    }
  }
  return null;
}

function getSquareCornerPos(square, flipped) {
  if (!square) return null;
  const files = 'abcdefgh';
  const fileIdx = files.indexOf(square[0]);
  const rankIdx = Number(square[1]) - 1;
  if (fileIdx < 0 || rankIdx < 0 || rankIdx > 7) return null;
  const col = flipped ? 7 - fileIdx : fileIdx;
  const row = flipped ? rankIdx : 7 - rankIdx;
  return {
    left: `${(col + 1) * 12.5}%`,
    top: `${row * 12.5}%`,
  };
}

function findCheckedKingSquare(fen) {
  try {
    const ch = new Chess(fen);
    if (!ch.isCheck()) return null;
    const turn = ch.turn();
    const board = ch.board();
    const files = 'abcdefgh';
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece && piece.type === 'k' && piece.color === turn) {
          return `${files[c]}${8 - r}`;
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

function GameReviewIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 28 28" className="shrink-0" aria-hidden="true">
      {/* Handle */}
      <line x1="19.5" y1="19.5" x2="25" y2="25" stroke="#8a8f96" strokeWidth="3.2" strokeLinecap="round" />
      {/* Outer ring */}
      <circle cx="12.5" cy="12.5" r="9.2" fill="var(--accent)" stroke="#e4e6e9" strokeWidth="2.4" />
      {/* Inner white star */}
      <path
        d="M12.5 7.4l1.48 3 3.31.48-2.4 2.34.57 3.3-2.96-1.56-2.96 1.56.57-3.3-2.4-2.34 3.31-.48 1.48-3z"
        fill="#ffffff"
      />
    </svg>
  );
}

export default function ReviewView({
  game,
  review,
  progress,
  error,
  pieceSet = 'staunty',
  boardTheme = 'green',
  depth = 12,
  engineMode = 'local',
  lang = 'en',
  reviewPrefs = {},
  onUpdateReviewPrefs,
  onBack,
}) {
  const showLegalMoves = reviewPrefs.showLegalMoves !== false;
  const autoPromoteQueen = Boolean(reviewPrefs.autoPromoteQueen);
  const showOpeningName = reviewPrefs.showOpeningName !== false;
  const showCapturedPieces = reviewPrefs.showCapturedPieces !== false;
  const multiPvCount = Math.max(1, Math.min(5, Number(reviewPrefs.multiPvCount) || 3));

  const theme = useMemo(() => getBoardTheme(boardTheme), [boardTheme]);
  const customPieces = useMemo(() => buildPieceRenderers(pieceSet), [pieceSet]);
  const [currentPly, setCurrentPly] = useState(0);
  const [flipped, setFlipped] = useState(game?.playerColor === 'b');
  const [isPlaying, setIsPlaying] = useState(false);
  const [showBestArrow, setShowBestArrow] = useState(
    reviewPrefs.showBestArrowDefault !== false
  );
  const [showLineState, setShowLineState] = useState(null); // { fens, sans, idx } | null
  const [retryState, setRetryState] = useState(null); // { status: 'playing' | 'wrong' | 'correct', fen, triedSan } | null
  const [exploreHistory, setExploreHistory] = useState([]); // [{ fen, fenBefore, uci, lastMove: { from, to, san }, analysis }]
  const [exploreLoading, setExploreLoading] = useState(false);
  const exploreReqIdRef = useRef(0);
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [pendingPromotion, setPendingPromotion] = useState(null); // { sourceSquare, targetSquare, color }
  const [userArrows, setUserArrows] = useState([]); // [{ from, to, color }]
  const [userHighlights, setUserHighlights] = useState({}); // { sq: color }
  const rightDragStartRef = useRef(null);
  const boardWrapRef = useRef(null);
  const [showEngineLines, setShowEngineLines] = useState(Boolean(reviewPrefs.showLinesDefault));
  const [engineLines, setEngineLines] = useState([]);
  const [engineLinesLoading, setEngineLinesLoading] = useState(false);
  const linesReqIdRef = useRef(0);
  const [copiedFen, setCopiedFen] = useState(false);
  const [mode, setMode] = useState('summary'); // 'summary' | 'highlights' | 'review'

  const exploreEntry = exploreHistory.length ? exploreHistory[exploreHistory.length - 1] : null;
  const exploreFen = exploreEntry?.fen || null;
  const exploreAnalysis = exploreEntry?.analysis || null;
  const exploreLastMove = exploreEntry?.lastMove || null;
  const [soundOn, setSoundOn] = useState(reviewPrefs.soundEnabled !== false);
  const [isFav, setIsFav] = useState(() => {
    try {
      const list = JSON.parse(localStorage.getItem('fishy_favorites') || '[]');
      return game?.id ? list.includes(game.id) : false;
    } catch {
      return false;
    }
  });
  const moveListRef = useRef(null);

  const toggleFavorite = () => {
    if (!game?.id) return;
    setIsFav((prev) => {
      const next = !prev;
      try {
        const list = new Set(JSON.parse(localStorage.getItem('fishy_favorites') || '[]'));
        if (next) list.add(game.id);
        else list.delete(game.id);
        localStorage.setItem('fishy_favorites', JSON.stringify([...list]));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const totalPlies = review?.moves?.length || 0;
  const activeMove = currentPly > 0 && review ? review.moves[currentPly - 1] : null;
  const activeMeta = activeMove ? CLASSIFICATIONS[activeMove.classification] : null;

  // Reset when switching games
  useEffect(() => {
    setCurrentPly(0);
    setIsPlaying(false);
    setMode('summary');
    setFlipped(game?.playerColor === 'b');
  }, [review, game?.playerColor]);

  // Preload real chess audio files once
  useEffect(() => {
    preloadSounds();
  }, []);

  // Move sound effect (real move / capture / check / castle / promote / game-end)
  const goToPly = useCallback(
    (nextPly) => {
      const clamped = Math.max(0, Math.min(totalPlies, nextPly));
      if (clamped !== currentPly && clamped > 0 && review) {
        const m = review.moves[clamped - 1];
        playMoveSound(getMoveSoundType(m?.san || ''), soundOn);
      }
      setCurrentPly(clamped);
    },
    [currentPly, totalPlies, review, soundOn]
  );

  // Auto-play timer
  useEffect(() => {
    if (!isPlaying || !review) return;
    if (currentPly >= totalPlies) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      goToPly(currentPly + 1);
    }, 950);
    return () => clearTimeout(timer);
  }, [isPlaying, currentPly, totalPlies, review, goToPly]);

  // Auto-scroll active move into view (also re-scroll when Multi-PV Lines panel changes move list height)
  useEffect(() => {
    if (mode !== 'review' || !moveListRef.current) return;
    const el = moveListRef.current.querySelector(`[data-ply="${currentPly}"]`);
    if (el) {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [currentPly, mode, showEngineLines]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (!review || mode !== 'review') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        goToPly(currentPly + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        goToPly(currentPly - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setIsPlaying(false);
        goToPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setIsPlaying(false);
        goToPly(totalPlies);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [review, mode, totalPlies, currentPly, goToPly]);

  const currentFen = useMemo(() => {
    if (!review) return START_FEN;
    if (currentPly === 0) return review.startFen || START_FEN;
    return review.moves[currentPly - 1]?.fenAfter || review.startFen || START_FEN;
  }, [review, currentPly]);

  const clearExplore = useCallback(() => {
    exploreReqIdRef.current += 1;
    setExploreHistory([]);
    setExploreLoading(false);
    setPendingPromotion(null);
  }, []);

  const undoExploreMove = useCallback(() => {
    exploreReqIdRef.current += 1;
    setExploreLoading(false);
    setSelectedSquare(null);
    setPendingPromotion(null);
    setExploreHistory((prev) => prev.slice(0, -1));
  }, []);

  // Cancel any active "Show", "Retry", drawings, or custom "Explore" branch when the user moves or switches mode
  useEffect(() => {
    setShowLineState(null);
    setRetryState(null);
    clearExplore();
    setSelectedSquare(null);
    setUserArrows([]);
    setUserHighlights({});
  }, [currentPly, mode, clearExplore]);

  // Animate Stockfish's best continuation line step-by-step when "Show" is active
  useEffect(() => {
    if (!showLineState) return;
    const isLast = showLineState.idx >= showLineState.fens.length - 1;
    const timer = setTimeout(() => {
      if (isLast) {
        setShowLineState(null);
      } else {
        const nextIdx = showLineState.idx + 1;
        if (soundOn && showLineState.sans[nextIdx]) {
          playMoveSound(showLineState.sans[nextIdx].includes('x') ? 'capture' : 'move');
        }
        setShowLineState((prev) => (prev ? { ...prev, idx: nextIdx } : null));
      }
    }, isLast ? 1100 : 750);
    return () => clearTimeout(timer);
  }, [showLineState, soundOn]);

  const handleToggleShow = useCallback(() => {
    if (showLineState) {
      setShowLineState(null);
      return;
    }
    const sourceMove = exploreEntry?.analysis
      ? { fenBefore: exploreEntry.fenBefore, pvSan: exploreEntry.analysis.pvSan, bestMove: exploreEntry.analysis.bestMove }
      : activeMove;
    if (!sourceMove?.fenBefore) return;
    const rawLine = Array.isArray(sourceMove.pvSan) && sourceMove.pvSan.length
      ? sourceMove.pvSan
      : sourceMove.bestMove
        ? [sourceMove.bestMove]
        : [];
    if (!rawLine.length) return;

    try {
      const ch = new Chess(sourceMove.fenBefore);
      const fens = [];
      const sans = [];
      for (const token of rawLine.slice(0, 6)) {
        let mv = null;
        try {
          mv = ch.move(token);
        } catch {
          if (typeof token === 'string' && token.length >= 4) {
            try {
              mv = ch.move({
                from: token.slice(0, 2),
                to: token.slice(2, 4),
                promotion: token.slice(4, 5) || undefined,
              });
            } catch {
              break;
            }
          }
        }
        if (!mv) break;
        fens.push(ch.fen());
        sans.push(mv.san);
      }
      if (!fens.length) return;
      setIsPlaying(false);
      if (soundOn) playMoveSound(sans[0].includes('x') ? 'capture' : 'move');
      setShowLineState({ fens, sans, idx: 0 });
    } catch {
      // ignore invalid fen/line
    }
  }, [showLineState, exploreEntry, activeMove, soundOn]);

  const KEY_CLASSES = useMemo(
    () => new Set(['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder']),
    []
  );
  const keyPlies = useMemo(
    () => (review ? review.moves.filter((m) => KEY_CLASSES.has(m.classification)).map((m) => m.ply) : []),
    [review, KEY_CLASSES]
  );

  const canRetry = Boolean(
    activeMove && ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(activeMove.classification) && activeMove.bestMove && activeMove.fenBefore
  );

  const handleToggleRetry = useCallback(() => {
    if (retryState) {
      setRetryState(null);
      setSelectedSquare(null);
      return;
    }
    if (!canRetry || !activeMove) return;
    setIsPlaying(false);
    setShowLineState(null);
    clearExplore();
    setSelectedSquare(null);
    setRetryState({ status: 'playing', fen: activeMove.fenBefore, triedSan: null });
  }, [retryState, canRetry, activeMove, clearExplore]);

  const handleJumpKeyMoment = useCallback(() => {
    if (!keyPlies.length) return;
    setIsPlaying(false);
    setMode('review');
    const next = keyPlies.find((p) => p > currentPly) ?? keyPlies[0];
    goToPly(next);
  }, [keyPlies, currentPly, goToPly]);

  const isInteractive = Boolean(
    review &&
      mode === 'review' &&
      !showLineState &&
      !(retryState && retryState.status === 'correct')
  );

  const executeMove = useCallback(
    (sourceSquare, targetSquare, promotion) => {
      setSelectedSquare(null);
      setPendingPromotion(null);
      if (!targetSquare || sourceSquare === targetSquare) return false;

      // Interactive Retry mode: check against Stockfish's bestMove
      if (retryState && retryState.status !== 'correct' && activeMove?.bestMove) {
        try {
          const ch = new Chess(activeMove.fenBefore);
          const mv = ch.move({
            from: sourceSquare,
            to: targetSquare,
            promotion: promotion || undefined,
          });
          if (!mv) return false;
          const playedUci = `${sourceSquare}${targetSquare}${promotion || ''}`;
          const bestUci = activeMove.bestMove.length === 5
            ? activeMove.bestMove
            : activeMove.bestMove.slice(0, 4);
          if (playedUci === bestUci) {
            if (soundOn) playMoveSound(ch.isCheck() ? 'check' : mv.flags.includes('c') ? 'capture' : 'move');
            setRetryState({ status: 'correct', fen: ch.fen(), triedSan: mv.san });
            return true;
          }
          if (soundOn) playMoveSound('move');
          setRetryState({ status: 'wrong', fen: activeMove.fenBefore, triedSan: mv.san });
          return false;
        } catch {
          return false;
        }
      }

      // Always-on Free Explore during review: allow any legal move and run live Stockfish analysis
      if (mode === 'review' && !showLineState) {
        try {
          const fenBefore = exploreFen || currentFen;
          const ch = new Chess(fenBefore);
          const mv = ch.move({
            from: sourceSquare,
            to: targetSquare,
            promotion: promotion || undefined,
          });
          if (!mv) return false;
          if (soundOn) playMoveSound(getMoveSoundType(mv.san));
          const uci = `${mv.from}${mv.to}${mv.promotion || ''}`;
          const newEntry = {
            fen: ch.fen(),
            fenBefore,
            uci,
            lastMove: { from: mv.from, to: mv.to, san: mv.san },
            analysis: null,
          };
          setExploreHistory((prev) => [...prev, newEntry]);
          setExploreLoading(true);
          const reqId = ++exploreReqIdRef.current;
          const analyzePromise =
            engineMode === 'wasm'
              ? analyzeMoveBrowser(fenBefore, uci, Math.min(12, depth))
              : fetch('/api/analyze-move', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ fenBefore, uci, depth: Math.min(12, depth) }),
                }).then((r) => (r.ok ? r.json() : null));
          analyzePromise
            .then((data) => {
              if (exploreReqIdRef.current !== reqId) return;
              setExploreLoading(false);
              if (data && !data.error) {
                setExploreHistory((prev) =>
                  prev.map((item, idx) =>
                    idx === prev.length - 1 && item.uci === uci && item.fenBefore === fenBefore
                      ? { ...item, analysis: data }
                      : item
                  )
                );
              }
            })
            .catch(() => {
              if (exploreReqIdRef.current !== reqId) return;
              setExploreLoading(false);
            });
          return true;
        } catch {
          return false;
        }
      }

      return false;
    },
    [retryState, activeMove, mode, showLineState, exploreFen, currentFen, soundOn, depth, engineMode]
  );

  const handlePieceDrop = useCallback(
    ({ sourceSquare, targetSquare }) => {
      setSelectedSquare(null);
      if (!targetSquare || sourceSquare === targetSquare) return false;
      const fenBase = retryState ? activeMove?.fenBefore : exploreFen || currentFen;
      if (fenBase) {
        try {
          const ch = new Chess(fenBase);
          const piece = ch.get(sourceSquare);
          const isPromo =
            piece &&
            piece.type === 'p' &&
            ((piece.color === 'w' && targetSquare[1] === '8') ||
              (piece.color === 'b' && targetSquare[1] === '1'));
          if (isPromo) {
            const legal = ch.moves({ square: sourceSquare, verbose: true });
            if (legal.some((m) => m.to === targetSquare && m.promotion)) {
              if (autoPromoteQueen) {
                return executeMove(sourceSquare, targetSquare, 'q');
              }
              setPendingPromotion({ sourceSquare, targetSquare, color: piece.color });
              return false;
            }
          }
        } catch {
          // ignore
        }
      }
      return executeMove(sourceSquare, targetSquare);
    },
    [retryState, activeMove, exploreFen, currentFen, executeMove, autoPromoteQueen]
  );

  const displayFen = showLineState
    ? showLineState.fens[showLineState.idx]
    : retryState
      ? retryState.fen
      : exploreFen || currentFen;

  // Live Opening Name (ECO) tracking both game moves and Free Exploration deviations
  const liveOpening = useMemo(() => {
    if (!review) return null;
    const gameSans = review.moves.slice(0, currentPly).map((m) => m.san);
    const expSans = exploreHistory.map((h) => h.lastMove?.san).filter(Boolean);
    return findOpeningName([...gameSans, ...expSans]) || (currentPly > 0 ? review.opening : null);
  }, [review, currentPly, exploreHistory]);

  // Multi-PV Top Engine Lines fetch when "Lines" panel is open
  useEffect(() => {
    if (!showEngineLines || !review || mode !== 'review' || showLineState) return;
    const reqId = ++linesReqIdRef.current;
    const controller = new AbortController();
    setEngineLines([]);
    setEngineLinesLoading(true);
    const timer = setTimeout(() => {
      const linesPromise =
        engineMode === 'wasm'
          ? analyzeLinesBrowser(displayFen, Math.min(12, depth), multiPvCount)
          : fetch('/api/analyze-lines', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ fen: displayFen, depth: Math.min(14, depth), multipv: multiPvCount }),
              signal: controller.signal,
            }).then((r) => (r.ok ? r.json() : null));
      linesPromise
        .then((data) => {
          if (linesReqIdRef.current !== reqId) return;
          setEngineLinesLoading(false);
          if (data && Array.isArray(data.lines)) setEngineLines(data.lines);
        })
        .catch(() => {
          if (linesReqIdRef.current !== reqId) return;
          setEngineLinesLoading(false);
        });
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [showEngineLines, review, mode, showLineState, displayFen, depth, multiPvCount, engineMode]);

  const getSquareFromPointer = useCallback(
    (e) => {
      const el = boardWrapRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      if (x < 0 || x >= 1 || y < 0 || y >= 1) return null;
      const col = Math.floor(x * 8);
      const row = Math.floor(y * 8);
      const files = 'abcdefgh';
      const fileIdx = flipped ? 7 - col : col;
      const rankIdx = flipped ? row + 1 : 8 - row;
      return `${files[fileIdx]}${rankIdx}`;
    },
    [flipped]
  );

  const getDrawColor = (e) => {
    if (e.shiftKey) return 'red';
    if (e.altKey) return 'blue';
    if (e.ctrlKey || e.metaKey) return 'orange';
    return 'green';
  };

  const handleBoardMouseDown = useCallback(
    (e) => {
      if (e.button === 2) {
        rightDragStartRef.current = getSquareFromPointer(e);
      } else if (e.button === 0 && (userArrows.length || Object.keys(userHighlights).length)) {
        setUserArrows([]);
        setUserHighlights({});
      }
    },
    [getSquareFromPointer, userArrows.length, userHighlights]
  );

  const handleBoardMouseUp = useCallback(
    (e) => {
      if (e.button !== 2) return;
      const startSq = rightDragStartRef.current;
      rightDragStartRef.current = null;
      const endSq = getSquareFromPointer(e);
      if (!startSq || !endSq) return;
      const color = getDrawColor(e);
      if (startSq === endSq) {
        setUserHighlights((prev) => {
          const next = { ...prev };
          if (next[endSq] === color) delete next[endSq];
          else next[endSq] = color;
          return next;
        });
      } else {
        setUserArrows((prev) => {
          const idx = prev.findIndex((a) => a.from === startSq && a.to === endSq);
          if (idx >= 0) {
            if (prev[idx].color === color) return prev.filter((_, i) => i !== idx);
            return prev.map((a, i) => (i === idx ? { from: startSq, to: endSq, color } : a));
          }
          return [...prev, { from: startSq, to: endSq, color }];
        });
      }
    },
    [getSquareFromPointer]
  );

  const handleCopyFen = useCallback(() => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(displayFen).then(() => {
      setCopiedFen(true);
      setTimeout(() => setCopiedFen(false), 1600);
    }).catch(() => {});
  }, [displayFen]);

  const handleDownloadPgn = useCallback(() => {
    const pgn = game?.pgn;
    if (!pgn) return;
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(game?.white?.username || 'white')}-vs-${(game?.black?.username || 'black')}.pgn`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [game]);

  const handlePieceDrag = useCallback(
    ({ isSparePiece, square }) => {
      if (isSparePiece || !isInteractive || !square) return;
      try {
        const ch = new Chess(displayFen);
        const p = ch.get(square);
        if (p && p.color === ch.turn()) {
          setSelectedSquare(square);
        }
      } catch {
        // ignore invalid fen
      }
    },
    [isInteractive, displayFen]
  );

  const handleSquareClick = useCallback(
    ({ square }) => {
      if (!isInteractive || !square) return;
      try {
        const ch = new Chess(displayFen);
        if (selectedSquare === square) {
          setSelectedSquare(null);
          return;
        }
        if (selectedSquare) {
          const moves = ch.moves({ square: selectedSquare, verbose: true });
          if (moves.some((m) => m.to === square)) {
            handlePieceDrop({ sourceSquare: selectedSquare, targetSquare: square });
            return;
          }
        }
        const piece = ch.get(square);
        if (piece && piece.color === ch.turn()) {
          setSelectedSquare(square);
        } else {
          setSelectedSquare(null);
        }
      } catch {
        setSelectedSquare(null);
      }
    },
    [isInteractive, displayFen, selectedSquare, handlePieceDrop]
  );

  const currentEval = useMemo(() => {
    if (exploreAnalysis) {
      return {
        cp: exploreAnalysis.evalAfterCp,
        mate: exploreAnalysis.mateAfter,
        label: exploreAnalysis.evalLabel,
      };
    }
    if (!review) return { cp: 0, mate: null, label: '0.0' };
    if (currentPly === 0) {
      return { cp: review.startEvalCp ?? 0, mate: null, label: review.startEvalLabel || '0.0' };
    }
    const m = review.moves[currentPly - 1];
    return { cp: m.evalAfterCp, mate: m.mateAfter, label: m.evalLabel };
  }, [exploreAnalysis, review, currentPly]);

  // Last-move highlight matching Chess.com stat-colored destination tile + red glow on checked King + legal move dots/rings
  const squareStyles = useMemo(() => {
    const styles = {};
    const tintMap = {
      blunder: ['rgba(235, 97, 80, 0.55)', 'rgba(235, 97, 80, 0.78)'],
      miss: ['rgba(255, 119, 105, 0.45)', 'rgba(255, 119, 105, 0.68)'],
      mistake: ['rgba(230, 145, 44, 0.45)', 'rgba(230, 145, 44, 0.68)'],
      inaccuracy: ['rgba(247, 198, 49, 0.42)', 'rgba(247, 198, 49, 0.64)'],
      great: ['rgba(91, 139, 180, 0.45)', 'rgba(91, 139, 180, 0.7)'],
      brilliant: ['rgba(38, 194, 163, 0.45)', 'rgba(38, 194, 163, 0.7)'],
      book: ['rgba(168, 136, 101, 0.42)', 'rgba(168, 136, 101, 0.62)'],
      best: ['rgba(155, 199, 0, 0.4)', 'rgba(155, 199, 0, 0.6)'],
    };
    const highlightMove = exploreFen && exploreLastMove
      ? { from: exploreLastMove.from, to: exploreLastMove.to, classification: exploreAnalysis?.classification }
      : activeMove && !retryState
        ? activeMove
        : null;
    if (highlightMove) {
      const pair = tintMap[highlightMove.classification];
      if (pair) {
        styles[highlightMove.from] = { backgroundColor: pair[0] };
        styles[highlightMove.to] = { backgroundColor: pair[1] };
      } else {
        styles[highlightMove.from] = { backgroundColor: theme.highlightFrom };
        styles[highlightMove.to] = { backgroundColor: theme.highlightTo };
      }
    }
    const checkedSq = findCheckedKingSquare(displayFen);
    if (checkedSq) {
      styles[checkedSq] = {
        ...styles[checkedSq],
        backgroundImage:
          'radial-gradient(circle, rgba(255, 56, 56, 0.92) 0%, rgba(202, 52, 49, 0.6) 52%, rgba(202, 52, 49, 0) 80%)',
      };
    }
    const drawTint = {
      green: 'rgba(129, 182, 76, 0.5)',
      red: 'rgba(235, 97, 80, 0.55)',
      blue: 'rgba(72, 160, 235, 0.52)',
      orange: 'rgba(245, 166, 35, 0.52)',
    };
    for (const [sq, col] of Object.entries(userHighlights)) {
      styles[sq] = {
        ...styles[sq],
        backgroundColor: drawTint[col] || drawTint.green,
      };
    }
    if (showLegalMoves && isInteractive && selectedSquare) {
      styles[selectedSquare] = {
        ...styles[selectedSquare],
        backgroundColor: 'rgba(255, 255, 51, 0.36)',
      };
      try {
        const ch = new Chess(displayFen);
        const legalMoves = ch.moves({ square: selectedSquare, verbose: true });
        for (const m of legalMoves) {
          const isCapture = Boolean(m.captured || m.flags.includes('e'));
          styles[m.to] = {
            ...styles[m.to],
            backgroundImage: isCapture
              ? 'radial-gradient(circle, transparent 62%, rgba(0, 0, 0, 0.22) 63%, rgba(0, 0, 0, 0.22) 76%, transparent 77%)'
              : 'radial-gradient(circle, rgba(0, 0, 0, 0.2) 18%, transparent 19%)',
          };
        }
      } catch {
        // ignore invalid fen
      }
    }
    return styles;
  }, [activeMove, exploreFen, exploreLastMove, exploreAnalysis, retryState, theme, displayFen, isInteractive, selectedSquare, userHighlights, showLegalMoves]);

  // Best move UCI for crisp L-shaped SVG arrow overlay
  const bestArrowMove = useMemo(() => {
    if (retryState && retryState.status !== 'correct') return null;
    if (!showBestArrow) return null;
    if (exploreFen) {
      if (!exploreAnalysis?.bestMove) return null;
      const cls = exploreAnalysis.classification;
      if (cls === 'best' || cls === 'brilliant' || cls === 'great' || cls === 'book') return null;
      return exploreAnalysis.bestMove;
    }
    if (!activeMove || !activeMove.bestMove) return null;
    const cls = activeMove.classification;
    if (cls === 'best' || cls === 'brilliant' || cls === 'great' || cls === 'book') return null;
    return activeMove.bestMove;
  }, [retryState, exploreFen, exploreAnalysis, showBestArrow, activeMove]);

  const badgeMove = exploreFen && exploreAnalysis ? exploreAnalysis : !exploreFen && !retryState ? activeMove : null;
  const badgeMeta = badgeMove ? CLASSIFICATIONS[badgeMove.classification] : null;

  // Destination-square badge coordinates (dead-center on top-right corner intersection like Chess.com)
  const badgeOverlayPos = useMemo(() => {
    if (!badgeMove || !badgeMeta) return null;
    const files = 'abcdefgh';
    const fileIdx = files.indexOf(badgeMove.to[0]);
    const rankIdx = Number(badgeMove.to[1]) - 1;
    if (fileIdx < 0 || rankIdx < 0 || rankIdx > 7) return null;
    const col = flipped ? 7 - fileIdx : fileIdx;
    const row = flipped ? rankIdx : 7 - rankIdx;
    return {
      left: `${(col + 1) * 12.5}%`,
      top: `${row * 12.5}%`,
    };
  }, [badgeMove, badgeMeta, flipped]);

  // Pair moves into rows
  const moveRows = useMemo(() => {
    if (!review) return [];
    const rows = [];
    for (let i = 0; i < review.moves.length; i += 2) {
      rows.push({
        num: Math.floor(i / 2) + 1,
        white: review.moves[i],
        black: review.moves[i + 1] || null,
      });
    }
    return rows;
  }, [review]);

  const whiteName = game?.white?.username || review?.headers?.White || 'White';
  const blackName = game?.black?.username || review?.headers?.Black || 'Black';
  const whiteRating = game?.white?.rating || review?.headers?.WhiteElo || null;
  const blackRating = game?.black?.rating || review?.headers?.BlackElo || null;

  const whiteAvatarLetter = whiteName.slice(0, 1).toUpperCase();
  const blackAvatarLetter = blackName.slice(0, 1).toUpperCase();

  const topPlayer = flipped
    ? { name: whiteName, rating: whiteRating, color: 'w', letter: whiteAvatarLetter }
    : { name: blackName, rating: blackRating, color: 'b', letter: blackAvatarLetter };
  const bottomPlayer = flipped
    ? { name: blackName, rating: blackRating, color: 'b', letter: blackAvatarLetter }
    : { name: whiteName, rating: whiteRating, color: 'w', letter: whiteAvatarLetter };

  const handleStartReview = () => {
    setMode('review');
    if (currentPly === 0 && totalPlies > 0) {
      goToPly(1);
    }
  };

  const handleNextKeyOrMove = () => {
    setIsPlaying(false);
    setMode('review');
    if (currentPly < totalPlies) {
      goToPly(currentPly + 1);
    }
  };

  const timeLabel = game?.timeControl
    ? `${Math.round(Number(String(game.timeControl).split('+')[0]) / 60) || 1}:00`
    : '10:00';

  const fallbackClocks = useMemo(() => parsePgnClocks(game?.pgn), [game?.pgn]);

  const formatPlayerClock = (sec) => {
    if (sec === null || sec === undefined || Number.isNaN(sec)) return timeLabel;
    const clamped = Math.max(0, sec);
    if (clamped < 10) {
      return `0:0${clamped.toFixed(1)}`;
    }
    const hrs = Math.floor(clamped / 3600);
    const mins = Math.floor((clamped % 3600) / 60);
    const secs = Math.floor(clamped % 60);
    if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    return `${mins}:${String(secs).padStart(2, '0')}`;
  };

  const getClockAtPly = (color) => {
    const upto = Math.min(currentPly, review?.moves?.length ?? fallbackClocks.length);
    for (let i = upto - 1; i >= 0; i--) {
      const moveColor = i % 2 === 0 ? 'w' : 'b';
      if (moveColor !== color) continue;
      const moveSec = review?.moves?.[i]?.clockSec;
      if (moveSec !== null && moveSec !== undefined) return moveSec;
      const fbSec = fallbackClocks[i]?.clockSec;
      if (fbSec !== null && fbSec !== undefined) return fbSec;
    }
    return null;
  };

  const topClockSec = getClockAtPly(topPlayer.color);
  const bottomClockSec = getClockAtPly(bottomPlayer.color);
  const topClockLabel = formatPlayerClock(topClockSec);
  const bottomClockLabel = formatPlayerClock(bottomClockSec);

  const isFinalMove = review && currentPly === totalPlies && totalPlies > 0;
  const endGlyph =
    isFinalMove && activeMove?.san?.includes('#')
      ? { kind: 'crown', bg: '#81b64c', label: 'Checkmate' }
      : isFinalMove && game?.resultDetail === 'resigned'
        ? { kind: 'flag', bg: '#6b675e', label: 'Resignation' }
        : null;

  return (
    <div className="min-h-screen w-full flex flex-col xl:flex-row items-center justify-center px-4 py-[16px] overflow-x-hidden">
      {/* Center pair: exact Chess.com measured ratio (board col + 500px sidebar, both height calc(100vh - 32px), pulled ~48px off right edge) */}
      <div className="w-full max-w-[1260px] flex flex-col xl:flex-row items-center xl:items-stretch justify-center gap-0 xl:pr-[24px]">
        {/* Left: Player Bar (40px) + 10px + Eval (30px) + 10px + Board + 10px + Player Bar (40px) */}
        <div
          className="w-full max-w-[560px] xl:max-w-[min(calc(100vh-92px),calc(100vw-766px),740px)] shrink-0 flex flex-col justify-center xl:mr-[32px]"
        >
          {/* Top Player Bar (exact 40px height, 10px gap to board, Chess.com clock box) */}
          <div className="h-[40px] flex items-center justify-between gap-2 mb-[10px] pl-[34px] sm:pl-[40px]">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <div className="w-[34px] h-[34px] sm:w-[40px] sm:h-[40px] rounded-[3px] bg-[#525d64] text-[#f0efe9] font-heading font-extrabold text-base sm:text-lg flex items-center justify-center shrink-0">
                {topPlayer.letter}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-[13px] sm:text-[14px] text-[#f0efe9] truncate">
                    {topPlayer.name}
                  </span>
                  {topPlayer.rating && (
                    <span className="text-[12px] sm:text-[13px] text-[#b8b5ad] tabular-nums shrink-0">
                      ({topPlayer.rating})
                    </span>
                  )}
                </div>
                {showCapturedPieces && (
                  <CapturedPieces fen={displayFen} color={topPlayer.color} pieceSet={pieceSet} />
                )}
              </div>
            </div>
            <div
              className={`h-[34px] sm:h-[40px] min-w-[82px] sm:min-w-[104px] px-2.5 sm:px-3.5 rounded-[4px] font-heading font-bold text-[15px] sm:text-[20px] leading-none tabular-nums flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 ${
                topClockSec !== null && topClockSec <= 15
                  ? 'bg-[#ca3431]/90 text-white'
                  : topPlayer.color === 'w'
                    ? 'bg-white text-[#262421]'
                    : 'bg-[#262421]/85 text-[#a7a6a2]'
              }`}
            >
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 opacity-70" />
              {topClockLabel}
            </div>
          </div>

          {/* Eval Bar + Board */}
          <div className="flex items-stretch gap-2.5">
            <EvalBar
              cp={currentEval.cp}
              mate={currentEval.mate}
              evalLabel={currentEval.label}
              flipped={flipped}
            />

            <div
              ref={boardWrapRef}
              onContextMenu={(e) => e.preventDefault()}
              onMouseDown={handleBoardMouseDown}
              onMouseUp={handleBoardMouseUp}
              className="relative flex-1 aspect-square"
            >
              <div className="w-full h-full rounded-[4px] overflow-hidden shadow-2xl">
                <Chessboard
                  options={{
                    position: displayFen,
                    boardOrientation: flipped ? 'black' : 'white',
                    pieces: customPieces,
                    allowDragging: isInteractive,
                    onPieceDrop: handlePieceDrop,
                    onPieceDrag: handlePieceDrag,
                    onSquareClick: handleSquareClick,
                    animationDurationInMs: 160,
                    darkSquareStyle: { backgroundColor: theme.dark },
                    lightSquareStyle: { backgroundColor: theme.light },
                    darkSquareNotationStyle: { color: theme.light },
                    lightSquareNotationStyle: { color: theme.dark },
                    alphaNotationStyle: {
                      fontSize: '11px',
                      fontWeight: 700,
                      bottom: '2px',
                      right: '3px',
                      lineHeight: 1,
                    },
                    numericNotationStyle: {
                      fontSize: '11px',
                      fontWeight: 700,
                      top: '2px',
                      left: '3px',
                      lineHeight: 1,
                    },
                    squareStyles,
                  }}
                />
              </div>
              <BoardArrowOverlay move={bestArrowMove} flipped={flipped} />
              <UserDrawOverlay arrows={userArrows} flipped={flipped} />
              {pendingPromotion && (
                <div
                  className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 backdrop-blur-[2px] rounded-[4px]"
                  onClick={() => setPendingPromotion(null)}
                >
                  <div
                    className="flex items-center gap-2 p-2.5 rounded-[10px] bg-[#1f242d]/95 border border-white/15 shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {['q', 'r', 'b', 'n'].map((p) => {
                      const code = `${pendingPromotion.color}${p.toUpperCase()}`;
                      const ext = getPieceExt(pieceSet);
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() =>
                            executeMove(pendingPromotion.sourceSquare, pendingPromotion.targetSquare, p)
                          }
                          title={`Promote to ${p.toUpperCase()}`}
                          className="w-12 h-12 sm:w-14 sm:h-14 rounded-[8px] bg-white/10 hover:bg-accent-soft border border-white/10 hover:border-accent flex items-center justify-center transition-all cursor-pointer"
                        >
                          <img
                            src={`/pieces/${pieceSet}/${code}.${ext}`}
                            alt={code}
                            className="w-10 h-10 sm:w-11 sm:h-11 object-contain"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {(() => {
                if (!isFinalMove || exploreFen || retryState) return null;
                const isCheckmateEnd = Boolean(activeMove?.san?.includes('#'));
                const isDrawEnd =
                  !isCheckmateEnd &&
                  (review?.headers?.Result === '1/2-1/2' || game?.result === 'draw');

                if (isDrawEnd) {
                  const wSq = findKingSquare(displayFen, 'w');
                  const bSq = findKingSquare(displayFen, 'b');
                  const wPos = getSquareCornerPos(wSq, flipped);
                  const bPos = getSquareCornerPos(bSq, flipped);
                  return (
                    <>
                      {wPos && (
                        <div
                          className="absolute z-20 pointer-events-none"
                          style={{
                            left: wPos.left,
                            top: wPos.top,
                            width: '6.6%',
                            height: '6.6%',
                            transform: 'translate(-56%, -44%)',
                          }}
                        >
                          <img
                            key={`draw-w-${wSq}`}
                            src="/badges-fishy/draw.png"
                            alt="Draw"
                            title="Draw"
                            draggable={false}
                            className="w-full h-full object-contain badge-fly"
                          />
                        </div>
                      )}
                      {bPos && (
                        <div
                          className="absolute z-20 pointer-events-none"
                          style={{
                            left: bPos.left,
                            top: bPos.top,
                            width: '6.6%',
                            height: '6.6%',
                            transform: 'translate(-56%, -44%)',
                          }}
                        >
                          <img
                            key={`draw-b-${bSq}`}
                            src="/badges-fishy/draw.png"
                            alt="Draw"
                            title="Draw"
                            draggable={false}
                            className="w-full h-full object-contain badge-fly"
                          />
                        </div>
                      )}
                    </>
                  );
                }

                let winner = null;
                if (isCheckmateEnd) {
                  winner = activeMove.color;
                } else if (review?.headers?.Result === '1-0') {
                  winner = 'w';
                } else if (review?.headers?.Result === '0-1') {
                  winner = 'b';
                } else if (game?.result === 'win') {
                  winner = game.playerColor || 'w';
                } else if (game?.result === 'loss') {
                  winner = game.playerColor === 'w' ? 'b' : 'w';
                }
                if (!winner) return null;
                const loser = winner === 'w' ? 'b' : 'w';
                const winSq =
                  isCheckmateEnd && activeMove?.to
                    ? activeMove.to
                    : findKingSquare(displayFen, winner);
                const loseSq = findKingSquare(displayFen, loser);
                const winPos = getSquareCornerPos(winSq, flipped);
                const losePos = getSquareCornerPos(loseSq, flipped);
                const loseBadge = isCheckmateEnd ? '/badges-fishy/checkmate.png' : '/badges-fishy/resigned.png';
                const loseLabel = isCheckmateEnd ? 'Checkmated' : game?.resultDetail === 'resigned' ? 'Resigned' : 'Lost';
                return (
                  <>
                    {winPos && (
                      <div
                        className="absolute z-20 pointer-events-none"
                        style={{
                          left: winPos.left,
                          top: winPos.top,
                          width: '6.6%',
                          height: '6.6%',
                          transform: 'translate(-56%, -44%)',
                        }}
                      >
                        <img
                          key={`win-${winSq}`}
                          src="/badges-fishy/win.png"
                          alt="Win"
                          title="Winner"
                          draggable={false}
                          className="w-full h-full object-contain badge-fly"
                        />
                      </div>
                    )}
                    {losePos && (
                      <div
                        className="absolute z-20 pointer-events-none"
                        style={{
                          left: losePos.left,
                          top: losePos.top,
                          width: '6.6%',
                          height: '6.6%',
                          transform: 'translate(-56%, -44%)',
                        }}
                      >
                        <img
                          key={`lose-${loseSq}`}
                          src={loseBadge}
                          alt={loseLabel}
                          title={loseLabel}
                          draggable={false}
                          className="w-full h-full object-contain badge-fly"
                        />
                      </div>
                    )}
                  </>
                );
              })()}
              {badgeOverlayPos && badgeMove && !(!exploreFen && !retryState && isFinalMove && (review?.headers?.Result === '1-0' || review?.headers?.Result === '0-1' || activeMove?.san?.includes('#') || game?.result === 'win' || game?.result === 'loss')) && (
                <div
                  className="absolute z-20 pointer-events-none"
                  style={{
                    left: badgeOverlayPos.left,
                    top: badgeOverlayPos.top,
                    width: '6.2%',
                    height: '6.2%',
                    transform: 'translate(-56%, -44%)',
                  }}
                >
                  <div
                    key={`${exploreFen ? `exp-${badgeMove.uci}` : badgeMove.ply}-${badgeMove.classification}`}
                    className={`w-full h-full ${
                      ['great', 'brilliant'].includes(badgeMove.classification)
                        ? 'badge-fly'
                        : 'badge-pop'
                    }`}
                  >
                    <ClassBadge type={badgeMove.classification} size="100%" />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Player Bar (exact 40px height, 10px gap to board, Chess.com clock box) */}
          <div className="h-[40px] flex items-center justify-between gap-2 mt-[10px] pl-[34px] sm:pl-[40px]">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <div className="w-[34px] h-[34px] sm:w-[40px] sm:h-[40px] rounded-[3px] bg-[#1a1916] border border-white/15 text-[#f0efe9] font-heading font-extrabold text-base sm:text-lg flex items-center justify-center shrink-0">
                {bottomPlayer.letter}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-[13px] sm:text-[14px] text-[#f0efe9] truncate">
                    {bottomPlayer.name}
                  </span>
                  {bottomPlayer.rating && (
                    <span className="text-[12px] sm:text-[13px] text-[#b8b5ad] tabular-nums shrink-0">
                      ({bottomPlayer.rating})
                    </span>
                  )}
                </div>
                {showCapturedPieces && (
                  <CapturedPieces fen={displayFen} color={bottomPlayer.color} pieceSet={pieceSet} />
                )}
              </div>
            </div>
            <div
              className={`h-[34px] sm:h-[40px] min-w-[82px] sm:min-w-[104px] px-2.5 sm:px-3.5 rounded-[4px] font-heading font-bold text-[15px] sm:text-[20px] leading-none tabular-nums flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 ${
                bottomClockSec !== null && bottomClockSec <= 15
                  ? 'bg-[#ca3431]/90 text-white'
                  : bottomPlayer.color === 'w'
                    ? 'bg-white text-[#262421]'
                    : 'bg-[#262421]/85 text-[#a7a6a2]'
              }`}
            >
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 opacity-70" />
              {bottomClockLabel}
            </div>
          </div>
        </div>

      {/* Right Sidebar — Exact Chess.com measured width (500px), height (100vh - 32px), inner padding (24px) */}
      <aside className="w-full xl:w-[480px] 2xl:w-[500px] shrink-0 glass-panel flex flex-col overflow-hidden xl:h-[calc(100vh-32px)] mt-4 xl:mt-0">
        {/* Panel Header (exact 48px height) */}
        <div className="h-[48px] px-2 glass-sub border-b border-white/8 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-0.5">
            {mode !== 'summary' && (
              <button
                type="button"
                onClick={() => setMode(mode === 'review' ? 'summary' : 'summary')}
                className="p-1.5 rounded hover:bg-white/10 text-[#b8b5ad] hover:text-white cursor-pointer"
                title={t(lang, 'tip_back_summary')}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleFavorite}
              className="p-1.5 rounded hover:bg-white/10 text-[#d6d3cb] hover:text-white cursor-pointer"
              title={isFav ? t(lang, 'tip_fav_rem') : t(lang, 'tip_fav_add')}
              aria-label={t(lang, 'tip_fav_add')}
            >
              <Heart className={`w-4 h-4 ${isFav ? 'fill-[#ca3431] text-[#ca3431]' : ''}`} />
            </button>
          </div>

          <div className="flex items-center gap-2 font-heading font-extrabold text-[17px] text-white tracking-tight">
            <GameReviewIcon />
            {t(lang, 'review_title')}
          </div>

          <div className="flex items-center gap-0.5">
            {review && (
              <>
                <button
                  type="button"
                  onClick={handleCopyFen}
                  className="p-1.5 rounded hover:bg-white/10 text-[#b8b5ad] hover:text-white cursor-pointer"
                  title={copiedFen ? t(lang, 'tip_fen_copied') : t(lang, 'tip_copy_fen')}
                >
                  {copiedFen ? <Check className="w-4 h-4 text-accent" /> : <Copy className="w-4 h-4" />}
                </button>
                {game?.pgn && (
                  <button
                    type="button"
                    onClick={handleDownloadPgn}
                    className="p-1.5 rounded hover:bg-white/10 text-[#b8b5ad] hover:text-white cursor-pointer"
                    title={t(lang, 'tip_download_pgn')}
                  >
                    <Download className="w-4 h-4" />
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setSoundOn((v) => {
                  const next = !v;
                  onUpdateReviewPrefs?.({ soundEnabled: next });
                  return next;
                });
              }}
              className="p-1.5 rounded hover:bg-white/10 text-[#b8b5ad] hover:text-white cursor-pointer"
              title={soundOn ? t(lang, 'tip_mute') : t(lang, 'tip_unmute')}
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setFlipped((v) => !v)}
              className="p-1.5 rounded hover:bg-white/10 text-[#b8b5ad] hover:text-white cursor-pointer"
              title={t(lang, 'tip_flip')}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center gap-4">
            <div className="w-full max-w-[300px] rounded-[12px] bg-[#ca3431]/12 border border-[#ca3431]/35 p-5 flex flex-col items-center gap-2.5">
              <div className="text-[14px] font-extrabold text-[#ff9996]">{t(lang, 'lbl_review_failed')}</div>
              <p className="text-[12px] leading-relaxed text-[#d6d3cb]">{error}</p>
            </div>
            <button
              type="button"
              onClick={onBack}
              className="cc-btn-secondary px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              {t(lang, 'btn_back_to_games')}
            </button>
          </div>
        )}

        {/* Loading / Live Analysis Progress */}
        {!review && !error && (() => {
          const pct = progress?.total
            ? Math.min(100, Math.round((progress.current / progress.total) * 100))
            : 0;
          const evalStr = progress?.evalLabel || '0.0';
          const isNegEval = evalStr.startsWith('-');
          return (
            <div className="flex-1 p-5 flex flex-col items-center justify-center">
              <div className="w-full max-w-[360px] rounded-[14px] bg-black/30 backdrop-blur-md border border-white/10 shadow-2xl p-5 flex flex-col gap-5">
                {/* Coach + Speech Bubble with Live Eval Pill */}
                <div className="flex items-center gap-3">
                  <CoachAvatar size={80} />
                  <div className="relative flex-1 bg-white text-[#262421] rounded-[12px] px-3.5 py-3 text-left shadow-lg min-w-0">
                    <SpeechBubbleTail />
                    {progress ? (
                      <div className="space-y-1">
                        <div className="font-heading text-[13.5px] font-extrabold text-[#262421] leading-tight">
                          Analyzing move {progress.current} of {progress.total}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5c5954]">
                          <span>{t(lang, 'lbl_current_eval')}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-[4px] font-heading font-extrabold tabular-nums text-[10.5px] leading-none ${
                              isNegEval ? 'bg-[#2b2926] text-white' : 'bg-[#e8e6de] text-[#262421]'
                            }`}
                          >
                            {evalStr}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-0.5">
                        <div className="font-heading text-[13.5px] font-extrabold text-[#262421]">
                          {t(lang, 'lbl_warming_up')}
                        </div>
                        <div className="text-[11px] font-medium text-[#5c5954]">
                          {t(lang, 'lbl_preparing_tree')}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Squareish Accent-Synced Progress Bar */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="inline-flex items-center gap-2 text-[#d6d3cb]">
                      {engineMode === 'wasm' ? 'Stockfish 19 (WASM)' : 'Local Stockfish 19'}
                      <span className="px-1.5 py-[1px] rounded-[4px] bg-white/10 text-[10px] font-extrabold text-[#e6e4de] tabular-nums">
                        {t(lang, 'lbl_depth')} {depth}
                      </span>
                    </span>
                    <span className="font-heading font-extrabold text-accent-light tabular-nums text-[12px]">
                      {progress?.total ? `${pct}%` : '…'}
                    </span>
                  </div>

                  <div className="w-full h-3.5 rounded-[5px] bg-white/[0.08] p-[2px] overflow-hidden">
                    <div
                      className="h-full rounded-[3px] transition-[width] duration-200 ease-out"
                      style={{
                        width: progress?.total ? `${Math.max(4, pct)}%` : '8%',
                        background:
                          'linear-gradient(180deg, var(--accent-light) 0%, var(--accent) 55%, var(--accent-dark) 100%)',
                        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.28), 0 0 10px var(--accent)',
                      }}
                    />
                  </div>
                </div>

                {/* Cancel Action */}
                <button
                  type="button"
                  onClick={onBack}
                  className="cc-btn-secondary w-full py-2 text-[11.5px] font-bold text-[#c9c6be] hover:text-white cursor-pointer"
                >
                  {t(lang, 'btn_cancel_back')}
                </button>
              </div>
            </div>
          );
        })()}

        {/* READY: SUMMARY VIEW (Screenshots 1 & 2) */}
        {review && mode === 'summary' && (
          <>
            <div className="flex-1 overflow-y-auto px-[24px] pt-[24px] pb-[16px] space-y-4">
              {/* Coach + White Auto-Height Speech Bubble */}
              <div className="flex items-center gap-3">
                <CoachAvatar size={88} />
                <div className="relative flex-1 bg-white text-[#262421] rounded-[12px] px-4 py-3 text-[14px] font-medium leading-[1.4] shadow-md min-h-[72px] flex items-center">
                  <SpeechBubbleTail />
                  <span>{getSummaryCoachLineLocalized(review, game?.playerColor || 'w', lang)}</span>
                </div>
              </div>

              {/* Eval Graph */}
              <EvalGraph
                review={review}
                currentPly={currentPly}
                onSelectPly={(ply) => {
                  setMode('review');
                  goToPly(ply);
                }}
                height={68}
              />

              {/* Players & Accuracy */}
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-[1fr_96px_96px] items-center gap-2 text-center">
                  <div />
                  <span className="text-[13px] font-bold text-[#e6e4de] truncate">{whiteName}</span>
                  <span className="text-[13px] font-bold text-[#e6e4de] truncate">{blackName}</span>
                </div>

                {/* Players Avatars Row */}
                <div className="grid grid-cols-[1fr_96px_96px] items-center gap-2">
                  <span className="text-[14px] font-semibold text-[#c9c6be]">{t(lang, 'lbl_players')}</span>
                  <div className="flex justify-center">
                    <div
                      className={`w-[52px] h-[52px] rounded-[6px] bg-[#525d64] text-white font-bold text-2xl flex items-center justify-center shadow ${
                        review.accuracy.w >= review.accuracy.b
                          ? 'ring-2 ring-accent'
                          : 'ring-1 ring-white/20'
                      }`}
                    >
                      {whiteAvatarLetter}
                    </div>
                  </div>
                  <div className="flex justify-center">
                    <div
                      className={`w-[52px] h-[52px] rounded-[6px] bg-[#1a1916] text-white font-bold text-2xl flex items-center justify-center shadow ${
                        review.accuracy.b > review.accuracy.w
                          ? 'ring-2 ring-accent'
                          : 'ring-1 ring-white/20'
                      }`}
                    >
                      {blackAvatarLetter}
                    </div>
                  </div>
                </div>

                {/* Accuracy Row */}
                <div className="grid grid-cols-[1fr_96px_96px] items-center gap-2">
                  <span className="text-[14px] font-semibold text-[#c9c6be]">{t(lang, 'lbl_accuracy')}</span>
                  <div className="flex justify-center">
                    <span className="min-w-[78px] text-center py-1.5 rounded-[4px] bg-white text-[#262421] font-heading font-extrabold text-[16px] tabular-nums shadow">
                      {review.accuracy.w.toFixed(1)}
                    </span>
                  </div>
                  <div className="flex justify-center">
                    <span className="min-w-[78px] text-center py-1.5 rounded-[4px] bg-[#1b1a17]/90 text-white border border-white/10 font-heading font-extrabold text-[16px] tabular-nums">
                      {review.accuracy.b.toFixed(1)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Classification Breakdown — Centered Colored Icon */}
              <div className="pt-2 border-t border-white/8 space-y-1.5">
                {CLASSIFICATION_ORDER.map((key) => {
                  const meta = CLASSIFICATIONS[key];
                  const wc = review.counts.w[key] || 0;
                  const bc = review.counts.b[key] || 0;
                  if (wc === 0 && bc === 0 && ['brilliant', 'great'].includes(key)) {
                    return null;
                  }
                  return (
                    <div
                      key={key}
                      className="grid grid-cols-[1fr_56px_42px_56px] items-center px-1 py-0.5 text-[14px]"
                    >
                      <span className="text-[14px] font-semibold text-[#e0ded6]">{tClass(lang, key)}</span>
                      <span
                        className="text-center font-heading text-[15px] font-extrabold tabular-nums"
                        style={{ color: wc ? meta.text : '#5e5b55' }}
                      >
                        {wc}
                      </span>
                      <div className="flex justify-center">
                        <ClassBadge type={key} size={23} />
                      </div>
                      <span
                        className="text-center font-heading text-[15px] font-extrabold tabular-nums"
                        style={{ color: bc ? meta.text : '#5e5b55' }}
                      >
                        {bc}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Game Rating Row (Estimated Elo) */}
              {review.gameRating && (
                <div className="pt-3 border-t border-white/8 grid grid-cols-[1fr_96px_96px] items-center gap-2">
                  <span className="text-[14px] font-semibold text-[#c9c6be]">{t(lang, 'lbl_game_rating')}</span>
                  <div className="flex justify-center">
                    <span className="min-w-[78px] text-center py-1.5 rounded-[4px] bg-white text-[#262421] font-heading font-extrabold text-[16px] tabular-nums shadow">
                      {review.gameRating.w}
                    </span>
                  </div>
                  <div className="flex justify-center">
                    <span className="min-w-[78px] text-center py-1.5 rounded-[4px] bg-[#1b1a17]/90 text-white border border-white/10 font-heading font-extrabold text-[16px] tabular-nums">
                      {review.gameRating.b}
                    </span>
                  </div>
                </div>
              )}

              {/* Advanced Stats — ALL UNLOCKED (no padlocks!) */}
              {review.phaseStats && (
                <div className="pt-3 border-t border-white/8 space-y-2.5 pb-2">
                  <h3 className="font-heading text-[14px] font-extrabold text-center text-[#f0efe9] tracking-wide">
                    {t(lang, 'lbl_advanced_stats')}
                  </h3>

                  {[
                    { key: 'opening', label: t(lang, 'lbl_opening'), icon: BookOpen },
                    { key: 'tactics', label: t(lang, 'lbl_tactics'), icon: Crosshair },
                    { key: 'endgame', label: t(lang, 'lbl_endgame'), icon: Crown },
                  ].map(({ key, label, icon: Icon }) => {
                    const row = review.phaseStats[key];
                    return (
                      <div
                        key={key}
                        className="grid grid-cols-[1fr_80px_80px] items-center gap-2 px-1"
                      >
                        <span className="text-[13.5px] font-semibold text-[#e0ded6] inline-flex items-center gap-2">
                          <Icon className="w-4 h-4 text-[#9e9b93]" />
                          {label}
                        </span>
                        <div className="flex justify-center">
                          <PhaseIcon stat={row?.w} />
                        </div>
                        <div className="flex justify-center">
                          <PhaseIcon stat={row?.b} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bottom Beveled Green Start Review Button */}
            <div className="p-3 glass-sub border-t border-white/8 shrink-0">
              <button
                type="button"
                onClick={handleStartReview}
                className="w-full py-3.5 cc-btn-green font-heading text-white font-extrabold text-[19px] tracking-tight cursor-pointer"
              >
                {t(lang, 'btn_start_review')}
              </button>
            </div>
          </>
        )}

        {/* READY: HIGHLIGHTS VIEW (Openings / Tactics / Strategy) */}
        {review && mode === 'highlights' && (
          <>
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {/* Coach Intro */}
              <div className="flex items-center gap-3">
                <CoachAvatar size={84} />
                <div className="relative flex-1 bg-white text-[#262421] rounded-[12px] px-4 py-3 text-[13px] font-medium leading-snug shadow-md min-h-[58px] flex items-center">
                  <SpeechBubbleTail />
                  <span>
                    {t(lang, 'lbl_highlights_intro')}
                  </span>
                </div>
              </div>

              {/* Action Pair: Summary + Next */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('summary')}
                  className="cc-btn-secondary py-2.5 text-[13px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  {t(lang, 'btn_summary')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('review');
                    if (currentPly === 0 && totalPlies > 0) goToPly(1);
                  }}
                  className="cc-btn-green py-2.5 text-[13px] font-extrabold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4 stroke-[3]" />
                  {t(lang, 'btn_next')}
                </button>
              </div>

              {/* Openings / Tactics / Strategy Stacked Cards */}
              <div className="space-y-2 pt-1">
                {[
                  {
                    label: t(lang, 'lbl_opening'),
                    emoji: '📚',
                    desc: t(lang, 'lbl_openings_desc'),
                    targetPly: Math.min(totalPlies, 1),
                    stat: review.phaseStats?.opening,
                  },
                  {
                    label: t(lang, 'lbl_tactics'),
                    emoji: '🎯',
                    desc: t(lang, 'lbl_tactics_desc'),
                    targetPly:
                      review.moves.find(
                        (m) =>
                          m.ply >= 9 &&
                          ['blunder', 'mistake', 'miss', 'brilliant', 'great'].includes(
                            m.classification
                          )
                      )?.ply || Math.min(totalPlies, 17),
                    stat: review.phaseStats?.tactics,
                  },
                  {
                    label: t(lang, 'lbl_strategy'),
                    emoji: '♞',
                    desc: t(lang, 'lbl_strategy_desc'),
                    targetPly:
                      review.moves.find((m) => m.ply >= 49)?.ply ||
                      Math.min(totalPlies, Math.max(1, totalPlies - 4)),
                    stat: review.phaseStats?.endgame,
                  },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      setMode('review');
                      goToPly(item.targetPly);
                    }}
                    className="w-full px-4 py-3.5 rounded-[8px] bg-white/[0.06] hover:bg-white/[0.11] border border-white/8 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xl leading-none shrink-0" aria-hidden="true">
                        {item.emoji}
                      </span>
                      <div className="min-w-0">
                        <div className="font-heading text-[14px] font-bold text-white">
                          {item.label}
                        </div>
                        <div className="text-[11px] text-[#9e9b93]">{item.desc}</div>
                      </div>
                    </div>
                    <PhaseIcon
                      stat={
                        (game?.playerColor === 'b' ? item.stat?.b : item.stat?.w) ||
                        item.stat?.w
                      }
                    />
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* READY: MOVE-BY-MOVE REVIEW VIEW (Screenshot 3) */}
        {review && mode === 'review' && (
          <>
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden px-[24px] pt-[20px] pb-[12px] gap-[10px]">
              {/* Coach Avatar + Fixed-Height White Speech Bubble (top-aligned text, portrait nudged down) */}
              <div className="flex items-end gap-3 shrink-0">
                <div className="translate-y-[4px] shrink-0">
                  <CoachAvatar size={88} />
                </div>
                <div className="relative flex-1 bg-white text-[#262421] rounded-[12px] px-3.5 py-2.5 shadow-md min-w-0 h-[96px] flex flex-col justify-start">
                  <SpeechBubbleTail />
                  <CoachScrollBox
                    resetKey={`${activeMove?.ply ?? 'start'}|${exploreFen ?? ''}|${exploreAnalysis?.san ?? ''}|${retryState?.status ?? ''}`}
                  >
                  {retryState ? (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-heading text-[13.5px] font-extrabold text-[#262421]">
                          {retryState.status === 'correct'
                            ? `${retryState.triedSan} — ${t(lang, 'lbl_solved')}!`
                            : retryState.status === 'wrong'
                              ? `${retryState.triedSan} — ${t(lang, 'btn_retry')}`
                              : t(lang, 'lbl_find_better')}
                        </span>
                        <span
                          className={`text-[10.5px] font-extrabold px-1.5 py-0.5 rounded-[4px] ${
                            retryState.status === 'correct'
                              ? 'bg-[#81b64c]/20 text-[#4f7a2c]'
                              : retryState.status === 'wrong'
                                ? 'bg-[#ca3431]/15 text-[#a32a28]'
                                : 'bg-[#e8e6de] text-[#262421]'
                          }`}
                        >
                          {retryState.status === 'correct'
                            ? t(lang, 'lbl_solved')
                            : retryState.status === 'wrong'
                              ? t(lang, 'btn_retry')
                              : t(lang, 'lbl_your_turn')}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-[#3a3733] leading-[1.32]">
                        {retryState.status === 'correct'
                          ? t(lang, 'lbl_retry_solved_desc')
                          : retryState.status === 'wrong'
                            ? t(lang, 'lbl_retry_wrong_desc')
                            : t(lang, 'lbl_retry_prompt')}
                      </p>
                    </div>
                  ) : exploreFen ? (
                    <div className="space-y-1">
                      {exploreLoading ? (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-heading text-[13.5px] font-extrabold text-[#262421]">
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4f7a2c]" />
                              {t(lang, 'lbl_analyzing')} {exploreLastMove?.san || ''}...
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={undoExploreMove}
                                className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-[#5c5954] hover:text-[#262421] cursor-pointer"
                                title={t(lang, 'btn_undo')}
                              >
                                <Undo2 className="w-3 h-3" />
                                {t(lang, 'btn_undo')}
                              </button>
                              <button
                                type="button"
                                onClick={clearExplore}
                                className="text-[11px] font-extrabold text-[#4f7a2c] hover:underline cursor-pointer"
                              >
                                {t(lang, 'btn_reset')}
                              </button>
                            </div>
                          </div>
                          <p className="text-[12.5px] text-[#3a3733] leading-[1.32]">
                            {t(lang, 'lbl_analyzing_desc')}
                          </p>
                        </>
                      ) : exploreAnalysis && CLASSIFICATIONS[exploreAnalysis.classification] ? (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <ClassBadge type={exploreAnalysis.classification} size={20} />
                              <span className="font-heading text-[13.5px] font-extrabold text-[#262421] truncate">
                                {formatCoachMoveTitle(exploreAnalysis.san, exploreAnalysis.classification, lang)}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`text-[11px] font-heading font-extrabold px-1.5 py-0.5 rounded-[4px] tabular-nums ${
                                  (exploreAnalysis.evalAfterCp ?? 0) < 0 ||
                                  (exploreAnalysis.mateAfter !== null && exploreAnalysis.mateAfter < 0)
                                    ? 'bg-[#2b2926] text-white'
                                    : 'bg-[#e8e6de] text-[#262421]'
                                }`}
                              >
                                {exploreAnalysis.evalLabel}
                              </span>
                              <button
                                type="button"
                                onClick={undoExploreMove}
                                className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-[#5c5954] hover:text-[#262421] cursor-pointer"
                                title={t(lang, 'btn_undo')}
                              >
                                <Undo2 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={clearExplore}
                                className="text-[11px] font-extrabold text-[#4f7a2c] hover:underline cursor-pointer"
                              >
                                {t(lang, 'btn_reset')}
                              </button>
                            </div>
                          </div>
                          <p className="text-[12.5px] text-[#3a3733] leading-[1.32]">
                            {localizeCoachComment(exploreAnalysis, lang)}
                          </p>
                        </>
                      ) : (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-heading text-[13.5px] font-extrabold text-[#262421]">
                              {t(lang, 'lbl_free_explore')}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={undoExploreMove}
                                className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-[#5c5954] hover:text-[#262421] cursor-pointer"
                              >
                                <Undo2 className="w-3 h-3" />
                                {t(lang, 'btn_undo')}
                              </button>
                              <button
                                type="button"
                                onClick={clearExplore}
                                className="text-[11px] font-extrabold text-[#4f7a2c] hover:underline cursor-pointer"
                              >
                                {t(lang, 'btn_reset')}
                              </button>
                            </div>
                          </div>
                          <p className="text-[12.5px] text-[#3a3733] leading-[1.32]">
                            {t(lang, 'lbl_free_explore_desc')}
                          </p>
                        </>
                      )}
                      {exploreHistory.length > 0 && (
                        <div className="text-[10.5px] font-semibold text-[#6b675e] truncate pt-0.5">
                          {t(lang, 'lbl_line')}: {exploreHistory.map((h) => h.lastMove?.san).filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </div>
                  ) : activeMove && activeMeta ? (
                    <>
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <ClassBadge type={activeMove.classification} size={20} />
                          <span className="font-heading text-[13.5px] font-extrabold text-[#262421] truncate">
                            {formatCoachMoveTitle(activeMove.san, activeMove.classification, lang)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {activeMove.timeSpentSec !== null && activeMove.timeSpentSec !== undefined && (
                            <span
                              className={`inline-flex items-center gap-0.5 text-[10.5px] font-bold px-1.5 py-0.5 rounded-[4px] tabular-nums ${
                                ['mistake', 'blunder', 'miss'].includes(activeMove.classification) &&
                                ((activeMove.clockSec !== null && activeMove.clockSec <= 15) ||
                                  activeMove.timeSpentSec <= 1.5)
                                  ? 'bg-[#f7c631]/25 text-[#7a5200]'
                                  : 'bg-[#f0eee8] text-[#5c5954]'
                              }`}
                              title={
                                activeMove.clockSec !== null && activeMove.clockSec !== undefined
                                  ? `Clock left: ${formatClockSeconds(activeMove.clockSec)}`
                                  : 'Time spent'
                              }
                            >
                              <Clock className="w-2.5 h-2.5" />
                              {formatClockSeconds(activeMove.timeSpentSec)}
                            </span>
                          )}
                          <span
                            className={`text-[11px] font-heading font-extrabold px-1.5 py-0.5 rounded-[4px] tabular-nums shrink-0 ${
                              (activeMove.evalAfterCp ?? 0) < 0 ||
                              (activeMove.mateAfter !== null && activeMove.mateAfter < 0)
                                ? 'bg-[#2b2926] text-white'
                                : 'bg-[#e8e6de] text-[#262421]'
                            }`}
                          >
                            {activeMove.evalLabel}
                          </span>
                        </div>
                      </div>
                      <p className="text-[12.5px] text-[#3a3733] leading-[1.32]">
                        {localizeCoachComment(activeMove, lang)}
                      </p>
                    </>
                  ) : (
                    <p className="text-[12.5px] font-medium text-[#262421]">
                      {t(lang, 'lbl_starting_pos')}
                    </p>
                  )}
                  </CoachScrollBox>
                </div>
              </div>

              {/* Action Buttons: Highlights + Best + Next */}
              <div className="grid grid-cols-3 gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setMode('highlights')}
                  className="cc-btn-secondary py-2.5 px-2 text-[12px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer truncate"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t(lang, 'btn_highlights')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowBestArrow((v) => !v)}
                  className={`cc-btn-secondary py-2.5 px-2 text-[12px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
                    showBestArrow ? 'ring-1 ring-accent-soft' : 'opacity-85'
                  }`}
                >
                  <Star
                    className="w-3.5 h-3.5 shrink-0"
                    style={
                      showBestArrow
                        ? { fill: 'var(--accent)', color: 'var(--accent)' }
                        : { fill: 'rgba(255,255,255,0.8)', color: 'rgba(255,255,255,0.8)' }
                    }
                  />
                  {t(lang, 'btn_best')}
                </button>
                <button
                  type="button"
                  onClick={handleToggleShow}
                  disabled={
                    !(exploreEntry?.analysis?.pvSan?.length || exploreEntry?.analysis?.bestMove) &&
                    !(activeMove?.pvSan?.length || activeMove?.bestMove)
                  }
                  title="Play Stockfish's best continuation line on the board"
                  className="cc-btn-green py-2.5 px-2 text-[12px] font-extrabold text-white inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {showLineState ? (
                    <>
                      <Pause className="w-3.5 h-3.5 shrink-0" />
                      {t(lang, 'btn_stop')} ({showLineState.idx + 1}/{showLineState.fens.length})
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-white shrink-0" />
                      {t(lang, 'btn_show')}
                    </>
                  )}
                </button>
              </div>

              {/* Diamond Tools Row: Retry + Key Moment + Multi-PV Lines */}
              <div className="grid grid-cols-3 gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleRetry}
                  disabled={!canRetry && !retryState}
                  title={
                    canRetry
                      ? 'Try finding the better move yourself'
                      : 'Available on Inaccuracy, Mistake, Miss, and Blunder moves'
                  }
                  className={`py-1.5 px-2 text-[11.5px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-all ${
                    retryState
                      ? 'rounded-[5px] bg-accent-soft border border-accent-soft text-white'
                      : 'cc-btn-secondary text-[#d6d3cb] hover:text-white'
                  }`}
                >
                  <RotateCcw className="w-3 h-3 shrink-0" />
                  {retryState ? t(lang, 'btn_exit_retry') : t(lang, 'btn_retry')}
                </button>
                <button
                  type="button"
                  onClick={handleJumpKeyMoment}
                  disabled={!keyPlies.length}
                  title={`Jump to next key moment (${keyPlies.length} in this game)`}
                  className="cc-btn-secondary py-1.5 px-2 text-[11.5px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed text-[#d6d3cb] hover:text-white"
                >
                  <Crosshair className="w-3 h-3 shrink-0 text-accent" />
                  {t(lang, 'btn_key')} ({keyPlies.length})
                </button>
                <button
                  type="button"
                  onClick={() => setShowEngineLines((v) => !v)}
                  title={`Toggle Stockfish top ${multiPvCount} candidate lines (Multi-PV)`}
                  className={`py-1.5 px-2 text-[11.5px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-all ${
                    showEngineLines
                      ? 'rounded-[5px] bg-accent-soft border border-accent-soft text-white'
                      : 'cc-btn-secondary text-[#d6d3cb] hover:text-white'
                  }`}
                >
                  <ListTree className="w-3 h-3 shrink-0" />
                  {t(lang, 'btn_lines')}
                </button>
              </div>

              {/* Multi-PV Top Engine Lines Strip */}
              {showEngineLines && (
                <div className="rounded-[6px] glass-sub border border-white/8 p-1.5 space-y-1 shrink-0 max-h-[124px] overflow-y-auto">
                  {engineLinesLoading && engineLines.length === 0 ? (
                    <div className="flex items-center justify-center gap-1.5 py-2 text-[11px] font-semibold text-[#b8b5ad]">
                      <Loader2 className="w-3 h-3 animate-spin text-accent" />
                      Calculating top {multiPvCount} line{multiPvCount === 1 ? '' : 's'}...
                    </div>
                  ) : engineLines.length === 0 ? (
                    <div className="py-1.5 text-center text-[11px] text-[#8c8982]">
                      Game over — no further lines.
                    </div>
                  ) : (
                    engineLines.map((line) => (
                      <button
                        key={line.multipv}
                        type="button"
                        onClick={() => {
                          if (line.bestMove && line.bestMove.length >= 4 && !retryState) {
                            executeMove(
                              line.bestMove.slice(0, 2),
                              line.bestMove.slice(2, 4),
                              line.bestMove[4] || undefined
                            );
                          }
                        }}
                        className="w-full flex items-center gap-2 px-2 py-1 rounded-[4px] hover:bg-white/10 text-left transition-colors cursor-pointer"
                        title="Click to play the first move of this line"
                      >
                        <span
                          className={`min-w-[44px] text-center text-[10.5px] font-heading font-extrabold px-1.5 py-0.5 rounded-[3px] tabular-nums shrink-0 ${
                            (line.cp ?? 0) < 0 || (line.mate !== null && line.mate < 0)
                              ? 'bg-[#2b2926] text-white'
                              : 'bg-white text-[#262421]'
                          }`}
                        >
                          {line.evalLabel}
                        </span>
                        <span className="text-[11.5px] font-medium text-[#e0ded6] truncate">
                          {(line.pvSan || []).join(' ')}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}

              {/* Live Opening Name Strip (ECO) */}
              {showOpeningName && liveOpening && (
                <div className="cc-btn-secondary flex items-center gap-2 px-3 py-1.5 text-[11.5px] text-[#e0ded6] shrink-0">
                  <BookOpen className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="font-bold truncate">{liveOpening}</span>
                </div>
              )}

              {/* Scrollable Move List */}
              <div
                ref={moveListRef}
                className="flex-1 overflow-y-auto rounded-[5px] glass-sub p-1.5 space-y-0.5 min-h-0"
              >
                {moveRows.map((row) => (
                  <div
                    key={row.num}
                    className={`grid grid-cols-[32px_1fr_1fr] gap-1 items-center text-[13px] rounded px-1 ${
                      row.num % 2 === 0 ? 'bg-white/[0.02]' : ''
                    }`}
                  >
                    <span className="text-[#8c8982] tabular-nums text-[12px] font-semibold">
                      {row.num}.
                    </span>
                    <CompactMoveCell
                      move={row.white}
                      active={currentPly === row.white.ply}
                      onClick={() => {
                        setIsPlaying(false);
                        goToPly(row.white.ply);
                      }}
                    />
                    {row.black ? (
                      <CompactMoveCell
                        move={row.black}
                        active={currentPly === row.black.ply}
                        onClick={() => {
                          setIsPlaying(false);
                          goToPly(row.black.ply);
                        }}
                      />
                    ) : (
                      <div />
                    )}
                  </div>
                ))}
              </div>

              {/* Eval Graph Strip (exact 80px height) */}
              <div className="shrink-0">
                <EvalGraph
                  review={review}
                  currentPly={currentPly}
                  onSelectPly={(ply) => {
                    setIsPlaying(false);
                    goToPly(ply);
                  }}
                  height={72}
                />
              </div>
            </div>

            {/* Bottom 5 Chunky Beveled Chess.com Playback Buttons (exact 48px height, 8px gap, 16px y-padding) */}
            <div className="relative z-10 px-[8px] py-[16px] glass-sub border-t border-white/8 grid grid-cols-5 gap-[8px] shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  goToPly(0);
                }}
                disabled={currentPly === 0}
                className="cc-ctrl-btn h-[48px] flex items-center justify-center cursor-pointer"
                title={t(lang, 'tip_first_move')}
              >
                <ChevronsLeft className="w-5 h-5 stroke-[2.6]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  goToPly(currentPly - 1);
                }}
                disabled={currentPly === 0}
                className="cc-ctrl-btn h-[48px] flex items-center justify-center cursor-pointer"
                title={t(lang, 'tip_prev_move')}
              >
                <ChevronLeft className="w-6 h-6 stroke-[2.8]" />
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((v) => !v)}
                className="cc-ctrl-btn h-[48px] flex items-center justify-center cursor-pointer"
                title={t(lang, 'tip_play_pause')}
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  goToPly(currentPly + 1);
                }}
                disabled={currentPly >= totalPlies}
                className="cc-ctrl-btn h-[48px] flex items-center justify-center cursor-pointer"
                title={t(lang, 'tip_next_move')}
              >
                <ChevronRight className="w-6 h-6 stroke-[2.8]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  goToPly(totalPlies);
                }}
                disabled={currentPly >= totalPlies}
                className="cc-ctrl-btn h-[48px] flex items-center justify-center cursor-pointer"
                title={t(lang, 'tip_last_move')}
              >
                <ChevronsRight className="w-5 h-5 stroke-[2.6]" />
              </button>
            </div>
          </>
        )}
      </aside>
      </div>
    </div>
  );
}

function CompactMoveCell({ move, active, onClick }) {
  const meta = CLASSIFICATIONS[move.classification];
  const showDot = ['brilliant', 'great', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'].includes(
    move.classification
  );
  return (
    <button
      type="button"
      data-ply={move.ply}
      onClick={onClick}
      className={`flex items-center gap-1.5 px-2 py-1 rounded-[4px] text-left transition-colors cursor-pointer ${
        active
          ? 'bg-[#45423d] text-white font-bold'
          : 'hover:bg-white/8 text-[#d6d3cb] font-medium'
      }`}
    >
      {showDot && meta ? (
        <ClassBadge type={move.classification} size={19} />
      ) : (
        <span className="w-[19px] h-[19px] shrink-0" />
      )}
      <span className="truncate">{move.san}</span>
    </button>
  );
}
