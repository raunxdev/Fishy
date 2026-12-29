import { useEffect, useMemo, useState } from 'react';
import {
  ClipboardPaste,
  Clock,
  Zap,
  Flame,
  X,
  Heart,
  RefreshCw,
  Search,
  LayoutGrid,
  List,
  TrendingUp,
  TrendingDown,
  ChevronLeft,
  ChevronRight,
  Palette,
  Puzzle,
} from 'lucide-react';
import { formatTimeControl, formatOpeningName } from '../constants.js';
import { getBoardTheme, getPieceExt, BACKGROUND_THEMES } from '../themes.js';
import { t } from '../i18n.js';
import { tPiece, tBoard, tBg } from '../themeI18n.js';
import RatingChart from './RatingChart.jsx';
import MiniBoard from './MiniBoard.jsx';
import StatsTab from './StatsTab.jsx';
import SearchGamesDrawer, { DEFAULT_ADVANCED_FILTERS } from './SearchGamesDrawer.jsx';
import Dropdown from './Dropdown.jsx';

const PROFILE_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'games', label: 'Games' },
  { id: 'stats', label: 'Stats' },
];

const GAME_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'rapid', label: 'Rapid' },
  { id: 'blitz', label: 'Blitz' },
  { id: 'bullet', label: 'Bullet' },
  { id: 'win', label: 'Wins' },
  { id: 'loss', label: 'Losses' },
];

const PAGE_SIZE = 25;

function TimeIcon({ timeClass }) {
  if (timeClass === 'blitz') return <Zap className="w-4 h-4 text-[#f7c631]" />;
  if (timeClass === 'bullet') return <Flame className="w-4 h-4 text-[#e6912c]" />;
  return <Clock className="w-4 h-4 text-accent" />;
}

function formatGameDate(epochSec) {
  if (!epochSec) return '';
  return new Date(epochSec * 1000).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatResultDetail(detail) {
  if (!detail) return '';
  const map = {
    win: 'Checkmate',
    checkmated: 'Checkmate',
    timeout: 'Timeout',
    resigned: 'Resignation',
    abandoned: 'Abandoned',
    agreed: 'Draw',
    repetition: 'Repetition',
    stalemate: 'Stalemate',
    insufficient: 'Insufficient Material',
    timevsinsufficient: 'Draw',
  };
  return map[detail] || detail;
}

function countMovesFromPgn(pgn) {
  if (!pgn) return null;
  const matches = pgn.match(/\b(\d+)\.\s/g);
  if (!matches?.length) return null;
  return parseInt(matches[matches.length - 1], 10) || null;
}

export default function GamesView({
  username,
  player,
  games,
  loading,
  error,
  pieceSet = 'fishy',
  boardTheme = 'green',
  bgTheme = 'glass-king',
  lang = 'en',
  reviewSummaries = {},
  onOpenSettings,
  onRefresh,
  onConnectUser,
  onReviewGame,
  onReviewPgn,
}) {
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'games' | 'stats'
  const [setupInput, setSetupInput] = useState('');
  const [filter, setFilter] = useState('all');
  const [sortBy, setSortBy] = useState('latest'); // 'latest' | 'oldest' | 'highest_opp' | 'most_moves'
  const [viewMode, setViewMode] = useState('compact'); // 'compact' | 'full'
  const [page, setPage] = useState(1);
  const [showSearchDrawer, setShowSearchDrawer] = useState(false);
  const [appliedFilters, setAppliedFilters] = useState(DEFAULT_ADVANCED_FILTERS);
  const [draftFilters, setDraftFilters] = useState(DEFAULT_ADVANCED_FILTERS);
  const [showPgnModal, setShowPgnModal] = useState(false);
  const [pgnInput, setPgnInput] = useState('');

  useEffect(() => {
    if (!showPgnModal) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setShowPgnModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showPgnModal]);
  const [favorites, setFavorites] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem('fishy_favorites') || '[]'));
    } catch {
      return new Set();
    }
  });

  const themeObj = getBoardTheme(boardTheme);
  const pieceExt = getPieceExt(pieceSet);

  // Filtered + drawer-filtered + sorted games
  const filteredGames = useMemo(() => {
    const f = appliedFilters;
    const oppQ = f.opponent.trim().toLowerCase();
    const startSec = f.startDate ? Math.floor(new Date(`${f.startDate}T00:00:00`).getTime() / 1000) : null;
    const endSec = f.endDate ? Math.floor(new Date(`${f.endDate}T23:59:59`).getTime() / 1000) : null;
    const minR = f.minRating !== '' ? Number(f.minRating) : null;
    const maxR = f.maxRating !== '' ? Number(f.maxRating) : null;

    const list = games.filter((g) => {
      if (filter === 'favorites' && !favorites.has(g.id)) return false;
      if ((filter === 'win' || filter === 'loss') && g.result !== filter) return false;
      if (['rapid', 'blitz', 'bullet'].includes(filter) && g.timeClass !== filter) return false;

      if (f.timeClasses.length > 0 && !f.timeClasses.includes(g.timeClass)) return false;
      if (f.result !== 'any' && g.result !== f.result) return false;
      if (f.color !== 'any' && g.playerColor !== f.color) return false;
      if (f.rated === 'rated' && !g.rated) return false;
      if (f.rated === 'unrated' && g.rated) return false;
      if (f.favoritesOnly && !favorites.has(g.id)) return false;
      if (f.opening !== 'any' && formatOpeningName(g.opening) !== f.opening) return false;
      if (f.matchType && f.matchType !== 'any') {
        const d = (g.resultDetail || '').toLowerCase();
        if (f.matchType === 'checkmate' && d !== 'win' && d !== 'checkmated') return false;
        if (f.matchType === 'resigned' && d !== 'resigned') return false;
        if (f.matchType === 'timeout' && d !== 'timeout') return false;
        if (f.matchType === 'draw' && !['agreed', 'stalemate', 'repetition', 'insufficient', 'timevsinsufficient'].includes(d)) return false;
      }
      if (f.selectedOpponent && f.selectedOpponent !== 'any') {
        const opp = g.playerColor === 'w' ? g.black?.username : g.white?.username;
        if (opp !== f.selectedOpponent) return false;
      }
      if (oppQ) {
        const opp = g.playerColor === 'w' ? g.black?.username : g.white?.username;
        const hay = `${opp || ''} ${g.white.username} ${g.black.username}`.toLowerCase();
        if (!hay.includes(oppQ)) return false;
      }
      if (startSec !== null && (g.endTime || 0) < startSec) return false;
      if (endSec !== null && (g.endTime || 0) > endSec) return false;
      const oppRating = g.playerColor === 'w' ? g.black?.rating : g.white?.rating;
      if (minR !== null && Number.isFinite(minR) && (oppRating ?? 0) < minR) return false;
      if (maxR !== null && Number.isFinite(maxR) && (oppRating ?? 9999) > maxR) return false;
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'oldest') sorted.sort((a, b) => (a.endTime || 0) - (b.endTime || 0));
    else if (sortBy === 'highest_opp') {
      sorted.sort((a, b) => {
        const oa = (a.playerColor === 'w' ? a.black?.rating : a.white?.rating) || 0;
        const ob = (b.playerColor === 'w' ? b.black?.rating : b.white?.rating) || 0;
        return ob - oa;
      });
    } else if (sortBy === 'most_moves') {
      sorted.sort((a, b) => (countMovesFromPgn(b.pgn) || 0) - (countMovesFromPgn(a.pgn) || 0));
    } else {
      sorted.sort((a, b) => (b.endTime || 0) - (a.endTime || 0));
    }
    return sorted;
  }, [games, filter, favorites, appliedFilters, sortBy]);

  const hasActiveDrawerFilters = useMemo(() => {
    const f = appliedFilters;
    return (
      f.timeClasses.length > 0 ||
      f.result !== 'any' ||
      f.opponent.trim() !== '' ||
      f.opening !== 'any' ||
      f.color !== 'any' ||
      (f.matchType && f.matchType !== 'any') ||
      (f.selectedOpponent && f.selectedOpponent !== 'any') ||
      f.rated !== 'any' ||
      f.startDate !== '' ||
      f.endDate !== '' ||
      f.minRating !== '' ||
      f.maxRating !== '' ||
      f.favoritesOnly
    );
  }, [appliedFilters]);

  const totalPages = Math.max(1, Math.ceil(filteredGames.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedGames = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredGames.slice(start, start + PAGE_SIZE);
  }, [filteredGames, safePage]);

  // Overview sparklines (last 90d Rapid rating points)
  const overviewData = useMemo(() => {
    const total = games.length;
    const wins = games.filter((g) => g.result === 'win').length;
    const losses = games.filter((g) => g.result === 'loss').length;
    const winPct = total ? ((wins / total) * 100).toFixed(1) : '0.0';

    const rapidAsc = games
      .filter((g) => g.timeClass === 'rapid')
      .sort((a, b) => (a.endTime || 0) - (b.endTime || 0));
    const cutoff = Math.floor(Date.now() / 1000) - 90 * 86400;
    const rapid90 = rapidAsc.filter((g) => (g.endTime || 0) >= cutoff);
    const sparkSource = rapid90.length >= 2 ? rapid90 : rapidAsc.slice(-15);
    const sparkData = sparkSource
      .map((g) => {
        const me = g.playerColor === 'w' ? g.white : g.black;
        return me?.rating ? { rating: me.rating } : null;
      })
      .filter(Boolean);
    const rapidDelta =
      sparkData.length >= 2
        ? sparkData[sparkData.length - 1].rating - sparkData[0].rating
        : 0;

    return { total, wins, losses, winPct, sparkData, rapidDelta };
  }, [games]);

  const handlePgnSubmit = (e) => {
    e.preventDefault();
    if (!pgnInput.trim()) return;
    setShowPgnModal(false);
    onReviewPgn(pgnInput.trim());
    setPgnInput('');
  };

  const toggleFav = (e, id) => {
    e.stopPropagation();
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem('fishy_favorites', JSON.stringify([...next]));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const renderGameRow = (game, showMiniBoard = false) => {
    const isWin = game.result === 'win';
    const isLoss = game.result === 'loss';
    const whiteScore = isWin
      ? game.playerColor === 'w' ? '1' : '0'
      : isLoss
        ? game.playerColor === 'w' ? '0' : '1'
        : '½';
    const blackScore = isWin
      ? game.playerColor === 'b' ? '1' : '0'
      : isLoss
        ? game.playerColor === 'b' ? '0' : '1'
        : '½';
    const moveCount = countMovesFromPgn(game.pgn);
    const fav = favorites.has(game.id);
    const savedAcc = reviewSummaries[game.id];

    return (
      <div
        key={game.id}
        role="button"
        tabIndex={0}
        onClick={() => onReviewGame(game)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onReviewGame(game);
          }
        }}
        className={`grid ${
          showMiniBoard
            ? 'grid-cols-[54px_1fr_68px_90px] md:grid-cols-[62px_66px_minmax(0,1.25fr)_74px_92px_minmax(0,1.2fr)_102px_34px]'
            : 'grid-cols-[54px_1fr_68px_90px] md:grid-cols-[68px_minmax(0,1.25fr)_76px_94px_minmax(0,1.3fr)_104px_34px]'
        } items-center px-3 sm:px-4 py-3 hover:bg-white/[0.06] transition-colors cursor-pointer group gap-x-2`}
      >
        {/* Optional Mini Board Thumbnail (Full View — matches md: grid template) */}
        {showMiniBoard && (
          <div className="hidden md:flex items-center justify-center pr-2">
            <MiniBoard
              pgn={game.pgn}
              pieceSet={pieceSet}
              boardTheme={boardTheme}
              size={54}
              flipped={game.playerColor === 'b'}
            />
          </div>
        )}

        {/* Time Control */}
        <div className="flex flex-col items-center justify-center gap-1 text-[12px] font-semibold text-[#c9c6be] tabular-nums">
          <TimeIcon timeClass={game.timeClass} />
          <span>{formatTimeControl(game.timeControl)}</span>
        </div>

        {/* Players Stacked */}
        <div className="min-w-0 pr-3 space-y-1 text-[14.5px]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-3 h-3 rounded-[2px] bg-[#eeece6] shrink-0" />
            <span className="font-semibold text-[#f0efe9] truncate">{game.white.username}</span>
            {game.white.rating && (
              <span className="hidden lg:inline text-[13px] text-[#9e9b93] tabular-nums shrink-0">
                ({game.white.rating})
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-3 h-3 rounded-[2px] bg-[#1c1b19] border border-white/25 shrink-0" />
            <span className="font-semibold text-[#f0efe9] truncate">{game.black.username}</span>
            {game.black.rating && (
              <span className="hidden lg:inline text-[13px] text-[#9e9b93] tabular-nums shrink-0">
                ({game.black.rating})
              </span>
            )}
          </div>
        </div>

        {/* Result */}
        <div className="flex items-center justify-center gap-2.5 tabular-nums text-[13px] font-bold">
          <div className="flex flex-col items-center leading-tight text-[#e6e4de]">
            <span>{whiteScore}</span>
            <span>{blackScore}</span>
          </div>
          <span
            className={`w-[18px] h-[18px] rounded-[3px] text-[11px] font-extrabold text-white flex items-center justify-center ${
              isWin ? 'bg-[#81b64c]' : isLoss ? 'bg-[#ca3431]' : 'bg-[#6b675e]'
            }`}
          >
            {isWin ? '+' : isLoss ? '−' : '='}
          </span>
        </div>

        {/* Accuracy (if already reviewed!) or Review CTA */}
        <div className="flex flex-col items-center justify-center gap-0.5">
          {savedAcc ? (
            <div className="text-center leading-tight tabular-nums">
              <div className="text-[12.5px] font-heading font-extrabold text-white">
                {savedAcc.w.toFixed(1)}
              </div>
              <div className="text-[12.5px] font-heading font-extrabold text-[#b8b5ad]">
                {savedAcc.b.toFixed(1)}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onReviewGame(game);
              }}
              className="cc-btn-secondary px-4 py-1.5 text-[13px] font-bold cursor-pointer"
            >
              {t(lang, 'btn_review')}
            </button>
          )}
        </div>

        {/* Opening */}
        <div className="hidden md:block min-w-0 pr-2">
          <div className="text-[13px] font-semibold text-[#e6e4de] truncate">
            {formatOpeningName(game.opening)}
          </div>
          <div className="text-[11.5px] text-[#9e9b93] truncate mt-0.5">
            {moveCount ? `${moveCount} moves • ` : ''}
            {formatResultDetail(game.resultDetail)}
          </div>
        </div>

        {/* Date */}
        <div className="hidden md:block text-right text-[12px] text-[#b8b5ad] tabular-nums whitespace-nowrap">
          {formatGameDate(game.endTime)}
        </div>

        {/* Favorite */}
        <div className="hidden md:flex justify-center">
          <button
            type="button"
            onClick={(e) => toggleFav(e, game.id)}
            className="p-1.5 rounded hover:bg-white/10 text-[#8c8982] hover:text-white cursor-pointer"
            title={fav ? 'Remove from Favorites' : 'Add to Favorites'}
          >
            <Heart className={`w-4 h-4 ${fav ? 'fill-[#ca3431] text-[#ca3431]' : ''}`} />
          </button>
        </div>
      </div>
    );
  };

  if (!username && !games.length && !loading) {
    return (
      <div className="min-h-[calc(100vh-32px)] w-full flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md glass-panel border border-white/10 rounded-[14px] p-7 sm:p-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
          <img
            src="/logo-lockup.webp"
            alt="Fishy"
            draggable={false}
            className="h-[52px] w-auto mx-auto object-contain mb-4"
          />
          <h1 className="font-heading text-[22px] font-extrabold text-white tracking-tight">
            {t(lang, 'welcome_title')}
          </h1>
          <p className="text-[13px] text-[#b8b5ad] mt-1.5 leading-relaxed">
            {t(lang, 'welcome_desc')}
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (setupInput.trim() && onConnectUser) onConnectUser(setupInput.trim());
            }}
            className="mt-6 space-y-3 text-left"
          >
            <input
              type="text"
              value={setupInput}
              onChange={(e) => setSetupInput(e.target.value)}
              placeholder={t(lang, 'welcome_placeholder')}
              autoFocus
              className="cc-btn-secondary w-full h-11 px-4 text-[14px] font-semibold text-white placeholder:text-[#78808b] focus:outline-none focus-accent cursor-text transition-all"
            />
            {error && (
              <p className="text-xs font-semibold text-[#ff9996] px-1">{error}</p>
            )}
            <button
              type="submit"
              disabled={!setupInput.trim() || loading}
              className="w-full h-11 cc-btn-green text-[14px] font-extrabold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {loading ? t(lang, 'welcome_loading') : t(lang, 'welcome_cta')}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-white/8 flex items-center justify-center">
            <button
              type="button"
              onClick={() => setShowPgnModal(true)}
              className="cc-btn-secondary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              {t(lang, 'welcome_or_pgn')}
            </button>
          </div>
        </div>

        {/* Paste PGN Modal */}
        {showPgnModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={() => setShowPgnModal(false)}
          >
            <div
              className="w-full max-w-lg rounded-[12px] bg-[#1e2631]/95 backdrop-blur-md border border-white/12 shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-black/15">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-[8px] bg-accent-soft border border-accent-subtle flex items-center justify-center">
                    <ClipboardPaste className="w-4 h-4 text-accent-light" />
                  </div>
                  <div className="text-left">
                    <h2 className="font-heading text-[15px] font-extrabold text-white leading-tight">
                      {t(lang, 'pgn_modal_title')}
                    </h2>
                    <p className="text-[11px] text-[#9e9b93] leading-tight mt-0.5">
                      Import any Chess.com or Lichess game for local Stockfish review
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPgnModal(false)}
                  className="p-1.5 rounded-[6px] hover:bg-white/10 text-[#9e9b93] hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handlePgnSubmit} className="p-5 space-y-4">
                <textarea
                  rows={8}
                  value={pgnInput}
                  onChange={(e) => setPgnInput(e.target.value)}
                  placeholder={`[Event "Live Chess"]\n[White "Player 1"]\n[Black "Player 2"]\n\n1. e4 e5 2. Nf3 Nc6 ...`}
                  className="w-full rounded-[8px] bg-black/30 border border-white/10 p-3.5 text-[12px] leading-relaxed font-mono text-[#f0efe9] placeholder:text-[#6f7782] focus:outline-none focus:border-[#81b64c]/70 focus:ring-2 focus:ring-[#81b64c]/20 resize-none transition-all"
                  autoFocus
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPgnModal(false)}
                    className="cc-btn-secondary px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    {t(lang, 'btn_cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={!pgnInput.trim()}
                    className="cc-btn-green px-4 py-2 text-xs font-extrabold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {t(lang, 'btn_review_game')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-7 py-5">
      {/* Profile Header Banner + Tabs (Overview / Games / Stats) */}
      <div className="glass-panel overflow-hidden mb-5">
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-5 min-w-0">
            {player?.avatar ? (
              <img
                src={player.avatar}
                alt={player.username}
                className="w-20 h-20 rounded-[6px] object-cover bg-[#1a1916] border border-white/15 shrink-0"
              />
            ) : (
              <div className="w-20 h-20 rounded-[6px] bg-[#1a1916] border border-white/15 text-white font-heading font-extrabold text-3xl flex items-center justify-center shrink-0">
                {(player?.username || username || 'P').slice(0, 1).toUpperCase()}
              </div>
            )}

            <div className="min-w-0">
              <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-white tracking-tight truncate">
                {player?.username || username}
              </h1>

              <div className="flex items-center gap-4 mt-2 text-sm text-[#c9c6be] flex-wrap">
                {player?.ratings?.rapid && (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Clock className="w-4 h-4 text-accent" />
                    Rapid <strong className="text-white">{player.ratings.rapid}</strong>
                  </span>
                )}
                {player?.ratings?.blitz && (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Zap className="w-4 h-4 text-[#f7c631]" />
                    Blitz <strong className="text-white">{player.ratings.blitz}</strong>
                  </span>
                )}
                {player?.ratings?.bullet && (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Flame className="w-4 h-4 text-[#e6912c]" />
                    Bullet <strong className="text-white">{player.ratings.bullet}</strong>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="cc-btn-secondary h-9 px-3.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Refresh games"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {t(lang, 'btn_refresh')}
            </button>
            <button
              type="button"
              onClick={() => setShowPgnModal(true)}
              className="cc-btn-secondary h-9 px-3.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              title={t(lang, 'btn_paste_pgn')}
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              {t(lang, 'btn_paste_pgn')}
            </button>
          </div>
        </div>

        {/* Exact 3-Tab Profile Header Strip: Overview | Games | Stats */}
        <div className="flex items-center px-4 glass-sub border-t border-white/8">
          {PROFILE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-5 py-3.5 text-[14px] font-bold border-b-[3px] transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'border-accent text-white'
                  : 'border-transparent text-[#b8b5ad] hover:text-white'
              }`}
            >
              {t(lang, `tab_${tab.id}`, tab.label)}
            </button>
          ))}
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mb-4 rounded-[5px] bg-[#ca3431]/20 border border-[#ca3431]/40 px-4 py-2.5 text-xs text-[#ff9996]">
          {error}
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {/* Top Rating Sparkline Cards + Theme Preview */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Rapid Sparkline Card */}
            <button
              type="button"
              onClick={() => setActiveTab('stats')}
              className="glass-panel p-4 text-left hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#c9c6be]">
                  <Clock className="w-4 h-4 text-accent" /> {t(lang, 'card_rapid')}
                </span>
                {overviewData.sparkData.length >= 2 && (
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold tabular-nums ${
                      overviewData.rapidDelta >= 0 ? 'text-accent-light' : 'text-[#f06e6b]'
                    }`}
                  >
                    {overviewData.rapidDelta >= 0 ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" />
                    )}
                    {overviewData.rapidDelta >= 0
                      ? `+${overviewData.rapidDelta}`
                      : overviewData.rapidDelta}
                  </span>
                )}
              </div>
              <div className="font-heading text-2xl font-extrabold text-white tabular-nums mb-2">
                {player?.ratings?.rapid ?? '—'}
              </div>
              <RatingChart
                data={overviewData.sparkData}
                height={52}
                interactive={false}
                showGrid={false}
              />
            </button>

            {/* Puzzles Card */}
            <button
              type="button"
              onClick={() => setActiveTab('stats')}
              className="glass-panel p-4 text-left hover:bg-white/[0.06] transition-colors cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#c9c6be]">
                <Puzzle className="w-4 h-4 text-[#e6912c]" /> {t(lang, 'card_puzzles')}
              </div>
              <div className="mt-2">
                <div className="font-heading text-2xl font-extrabold text-white tabular-nums">
                  {player?.puzzles?.highest ?? '—'}
                </div>
                <div className="text-[11px] text-[#9e9b93] mt-0.5">
                  Highest rated puzzle score
                  {player?.puzzles?.rushBest ? ` • Rush best ${player.puzzles.rushBest}` : ''}
                </div>
              </div>
              <div className="mt-3 text-xs font-bold text-accent-light">{t(lang, 'view_full_stats')}</div>
            </button>

            {/* Your Theme Card */}
            <button
              type="button"
              onClick={onOpenSettings}
              className="glass-panel p-4 text-left hover:bg-white/[0.06] transition-colors cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#c9c6be]">
                <Palette className="w-4 h-4 text-[#5b8bb4]" /> {t(lang, 'card_your_theme')}
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-heading text-lg font-extrabold text-white leading-tight">
                    {tPiece(lang, pieceSet, pieceSet)} • {tBoard(lang, boardTheme, themeObj.label)}
                  </div>
                  <div className="text-[11.5px] font-semibold text-[#9e9b93] mt-0.5 truncate">
                    {bgTheme === 'custom'
                      ? t(lang, 'custom_label')
                      : tBg(lang, bgTheme, BACKGROUND_THEMES.find((b) => b.id === bgTheme)?.label || bgTheme)}
                  </div>
                </div>
                <div className="w-14 h-14 rounded-[5px] overflow-hidden grid grid-cols-2 grid-rows-2 border border-black/30 shrink-0">
                  <div style={{ backgroundColor: themeObj.light }} className="flex items-center justify-center">
                    <img src={`/pieces/${pieceSet}/wN.${pieceExt}`} alt="" className="w-6 h-6 object-contain" />
                  </div>
                  <div style={{ backgroundColor: themeObj.dark }} />
                  <div style={{ backgroundColor: themeObj.dark }} />
                  <div style={{ backgroundColor: themeObj.light }} className="flex items-center justify-center">
                    <img src={`/pieces/${pieceSet}/bP.${pieceExt}`} alt="" className="w-5 h-5 object-contain" />
                  </div>
                </div>
              </div>
              <div className="mt-3 text-xs font-bold text-accent-light">
                {t(lang, 'customize_in_settings')}
              </div>
            </button>
          </div>

          {/* 4-Card Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="glass-panel p-4">
              <div className="text-[11px] font-semibold text-[#9e9b93] uppercase tracking-wider">
                {t(lang, 'card_games_loaded')}
              </div>
              <div className="font-heading text-2xl font-extrabold text-white tabular-nums mt-1">
                {overviewData.total}
              </div>
            </div>
            <div className="glass-panel p-4">
              <div className="text-[11px] font-semibold text-[#9e9b93] uppercase tracking-wider">
                {t(lang, 'card_win_rate')}
              </div>
              <div className="font-heading text-2xl font-extrabold text-accent-light tabular-nums mt-1">
                {overviewData.winPct}%
              </div>
            </div>
            <div className="glass-panel p-4">
              <div className="text-[11px] font-semibold text-[#9e9b93] uppercase tracking-wider">
                {t(lang, 'card_wins_losses')}
              </div>
              <div className="font-heading text-2xl font-extrabold text-white tabular-nums mt-1">
                <span className="text-accent-light">{overviewData.wins}</span>
                <span className="text-[#78756e] mx-1">/</span>
                <span className="text-[#f06e6b]">{overviewData.losses}</span>
              </div>
            </div>
            <div className="glass-panel p-4">
              <div className="text-[11px] font-semibold text-[#9e9b93] uppercase tracking-wider">
                {t(lang, 'card_favorites')}
              </div>
              <div className="font-heading text-2xl font-extrabold text-white tabular-nums mt-1">
                {favorites.size}
              </div>
            </div>
          </div>

          {/* Latest 5 Games */}
          <div className="glass-panel overflow-hidden">
            <div className="px-5 py-3.5 glass-sub border-b border-white/8 flex items-center justify-between">
              <h2 className="font-heading text-sm font-extrabold text-white">{t(lang, 'recent_games')}</h2>
              <button
                type="button"
                onClick={() => setActiveTab('games')}
                className="text-xs font-bold text-accent-light hover:underline cursor-pointer"
              >
                See all →
              </button>
            </div>
            {games.length > 0 ? (
              <div className="divide-y divide-white/[0.06]">
                {[...games].sort((a, b) => (b.endTime || 0) - (a.endTime || 0)).slice(0, 5).map((g) => renderGameRow(g, false))}
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-[#9e9b93]">{t(lang, 'no_games_loaded')}</div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: GAMES */}
      {activeTab === 'games' && (
        <div className="glass-panel overflow-hidden">
          {/* Exact Chess.com Games Tab Header: Strip 1 (Filters + crisp grey bottom border) */}
          <div className="glass-sub border-b border-white/12 px-3">
            <div className="flex items-center overflow-x-auto">
              {GAME_FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setFilter(item.id);
                    setPage(1);
                  }}
                  className={`px-4 py-3 text-[13px] font-bold whitespace-nowrap border-b-[3px] transition-colors cursor-pointer ${
                    filter === item.id
                      ? 'border-accent text-white'
                      : 'border-transparent text-[#b8b5ad] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Strip 2 (Count + Flat Sort Selector LEFT, Grid/List + Divider + Search Icon RIGHT) */}
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-white/10 bg-black/10">
            {/* Left: "73 Games" + flat "Date: Latest First v" dropdown */}
            <div className="flex items-center gap-4 min-w-0">
              <span className="text-[12.5px] font-semibold text-[#b8b5ad] whitespace-nowrap tabular-nums">
                {filteredGames.length} {t(lang, 'stats_games')}{totalPages > 1 ? ` · ${t(lang, 'page_label')} ${safePage}/${totalPages}` : ''}
              </span>

              <Dropdown
                value={sortBy}
                onChange={(val) => {
                  setSortBy(val);
                  setPage(1);
                }}
                variant="flat"
                minMenuWidth={185}
                options={[
                  { value: 'latest', label: 'Date: Latest First' },
                  { value: 'oldest', label: 'Date: Oldest First' },
                  { value: 'highest_opp', label: 'Highest Rated Opp' },
                  { value: 'most_moves', label: 'Most Moves' },
                ]}
              />
            </div>

            {/* Right: Full/Compact icons + thin vertical divider + Search icon */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('full')}
                className={`p-1.5 rounded-[4px] flex items-center justify-center cursor-pointer transition-colors ${
                  viewMode === 'full' ? 'text-white bg-white/10' : 'text-[#8c8982] hover:text-white'
                }`}
                title="Full View (with board thumbnail)"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('compact')}
                className={`p-1.5 rounded-[4px] flex items-center justify-center cursor-pointer transition-colors ${
                  viewMode === 'compact' ? 'text-white bg-white/10' : 'text-[#8c8982] hover:text-white'
                }`}
                title="Compact View"
              >
                <List className="w-4 h-4" />
              </button>

              <span className="h-4 w-px bg-white/15 mx-1.5" aria-hidden="true" />

              <button
                type="button"
                onClick={() => {
                  setDraftFilters(appliedFilters);
                  setShowSearchDrawer(true);
                }}
                className={`p-1.5 rounded-[4px] flex items-center justify-center cursor-pointer transition-colors relative ${
                  hasActiveDrawerFilters
                    ? 'text-accent-light bg-accent-soft'
                    : 'text-[#b8b5ad] hover:text-white hover:bg-white/10'
                }`}
                title="Search Games"
                aria-label="Search Games"
              >
                <Search className="w-4 h-4" />
                {hasActiveDrawerFilters && (
                  <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-accent" />
                )}
              </button>
            </div>
          </div>

          {/* Horizontally scrollable safe table wrapper */}
          <div className="overflow-x-auto">
            <div className="md:min-w-[680px]">
              {/* Column Header */}
              {pagedGames.length > 0 && (
                <div
                  className={`hidden md:grid ${
                    viewMode === 'full'
                      ? 'grid-cols-[62px_66px_minmax(0,1.25fr)_74px_92px_minmax(0,1.2fr)_102px_34px]'
                      : 'grid-cols-[68px_minmax(0,1.25fr)_76px_94px_minmax(0,1.3fr)_104px_34px]'
                  } items-center px-3 sm:px-4 py-2.5 text-[12px] font-semibold text-[#9e9b93] border-b border-white/6 bg-black/15 gap-x-2`}
                >
                  {viewMode === 'full' && <span className="text-center">Board</span>}
                  <span className="text-center">Time</span>
                  <span>Players</span>
                  <span className="text-center">Result</span>
                  <span className="text-center">{t(lang, 'btn_review')}</span>
                  <span>Opening</span>
                  <span className="text-right">Date</span>
                  <span />
                </div>
              )}

              {/* Rows */}
              {pagedGames.length > 0 ? (
                <div className="divide-y divide-white/[0.06]">
                  {pagedGames.map((g) => renderGameRow(g, viewMode === 'full'))}
                </div>
              ) : (
                !loading && (
                  <div className="py-14 px-6 text-center text-sm font-bold text-[#f0efe9]">
                    {games.length ? t(lang, 'no_games_match') : t(lang, 'no_games_loaded')}
                  </div>
                )
              )}
            </div>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-4 py-3 glass-sub border-t border-white/8 flex items-center justify-between text-xs">
              <span className="text-[#9e9b93] tabular-nums">
                {t(lang, 'page_label')} {safePage} / {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage === 1}
                  className="cc-btn-secondary px-2.5 py-1 inline-flex items-center gap-1 font-bold disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage === totalPages}
                  className="cc-btn-secondary px-2.5 py-1 inline-flex items-center gap-1 font-bold disabled:opacity-40 cursor-pointer"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STATS */}
      {activeTab === 'stats' && (
        <StatsTab games={games} player={player} reviewSummaries={reviewSummaries} lang={lang} />
      )}

      {/* Slide-Over Search Games Drawer */}
      <SearchGamesDrawer
        open={showSearchDrawer}
        lang={lang}
        onClose={() => setShowSearchDrawer(false)}
        draft={draftFilters}
        onChange={setDraftFilters}
        sortBy={sortBy}
        onSortChange={(next) => {
          setSortBy(next);
          setPage(1);
        }}
        games={games}
        onApply={() => {
          setAppliedFilters(draftFilters);
          setPage(1);
          setShowSearchDrawer(false);
        }}
        onReset={() => {
          setDraftFilters(DEFAULT_ADVANCED_FILTERS);
          setAppliedFilters(DEFAULT_ADVANCED_FILTERS);
          setSortBy('latest');
          setPage(1);
        }}
      />

      {/* Paste PGN Modal */}
      {showPgnModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setShowPgnModal(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setShowPgnModal(false);
          }}
        >
          <div
            className="w-full max-w-lg rounded-[12px] bg-[#1e2631]/95 backdrop-blur-md border border-white/12 shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-black/15">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-[8px] bg-accent-soft border border-accent-subtle flex items-center justify-center">
                  <ClipboardPaste className="w-4 h-4 text-accent-light" />
                </div>
                <div>
                  <h2 className="font-heading text-[15px] font-extrabold text-white leading-tight">
                    Paste PGN
                  </h2>
                  <p className="text-[11px] text-[#9e9b93] leading-tight mt-0.5">
                    Import any Chess.com or Lichess game for local Stockfish review
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPgnModal(false)}
                className="p-1.5 rounded-[6px] hover:bg-white/10 text-[#9e9b93] hover:text-white transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePgnSubmit} className="p-5 space-y-4">
              <textarea
                rows={8}
                value={pgnInput}
                onChange={(e) => setPgnInput(e.target.value)}
                placeholder={`[Event "Live Chess"]\n[White "Player 1"]\n[Black "Player 2"]\n\n1. e4 e5 2. Nf3 Nc6 ...`}
                className="w-full rounded-[8px] bg-black/30 border border-white/10 p-3.5 text-[12px] leading-relaxed font-mono text-[#f0efe9] placeholder:text-[#6f7782] focus:outline-none focus:border-[#81b64c]/70 focus:ring-2 focus:ring-[#81b64c]/20 resize-none transition-all"
                autoFocus
              />
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[#858c96]">
                  {pgnInput.trim() ? 'Ready to analyze locally' : 'Paste a PGN to continue'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPgnModal(false)}
                    className="cc-btn-secondary px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    {t(lang, 'btn_cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={!pgnInput.trim()}
                    className="cc-btn-green px-4 py-2 text-xs font-extrabold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {t(lang, 'btn_review_game')}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
