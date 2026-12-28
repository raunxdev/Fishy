import { useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  Check,
  CheckCircle2,
  ArrowUpCircle,
  ExternalLink,
  Cpu,
  SlidersHorizontal,
  User,
  Search,
  Palette,
  Volume2,
  Trash2,
  Image as ImageIcon,
  Upload,
  Sparkles,
  Languages,
} from 'lucide-react';
import {
  PIECE_SETS,
  BOARD_THEMES,
  BACKGROUND_THEMES,
  ACCENT_COLORS,
  getBoardTheme,
  getPieceExt,
} from '../themes.js';
import { playMoveSound } from '../sounds.js';
import { getCachedReviewCount, clearCachedReviews } from '../reviewCache.js';
import { LANGUAGES, t } from '../i18n.js';
import { tPiece, tBoard, tBg } from '../themeI18n.js';
import RangeSlider from './RangeSlider.jsx';

const DEPTH_PRESETS = [
  { d: 10, label: 'Fast', desc: '~5–10s per game' },
  { d: 12, label: 'Balanced', desc: '~15–25s per game' },
  { d: 15, label: 'Deep', desc: 'Strongest analysis' },
];

const PREVIEW_ROWS = [
  ['bR', null, 'bB', 'bK'],
  ['bP', 'bP', null, 'bP'],
  [null, 'wN', null, null],
  ['wP', null, 'wQ', 'wP'],
];

export default function SettingsView({
  depth,
  onDepthChange,
  pieceSet,
  onPieceSetChange,
  boardTheme,
  onBoardThemeChange,
  bgTheme = 'slate',
  onBgThemeChange,
  customBgUrl,
  onCustomBgUpload,
  glassOpacity = 25,
  onGlassOpacityChange,
  accentColor = 'green',
  onAccentChange,
  language = 'en',
  onLanguageChange,
  reviewPrefs = {},
  onUpdateReviewPrefs,
  status,
  username,
  onUsernameChange,
  onLoadGames,
  loadingGames,
  gamesError,
  player,
}) {
  const [checking, setChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState(null);
  const [checkError, setCheckError] = useState('');
  const [cacheCleared, setCacheCleared] = useState(false);
  const [idbCount, setIdbCount] = useState(0);

  useEffect(() => {
    getCachedReviewCount().then(setIdbCount);
  }, [cacheCleared]);

  const activeTheme = useMemo(() => getBoardTheme(boardTheme), [boardTheme]);
  const activeExt = useMemo(() => getPieceExt(pieceSet), [pieceSet]);

  const savedCounts = useMemo(() => {
    try {
      const reviews = Object.keys(JSON.parse(localStorage.getItem('fishy_review_summaries') || '{}')).length;
      const favs = JSON.parse(localStorage.getItem('fishy_favorites') || '[]').length;
      return { reviews, favs };
    } catch {
      return { reviews: 0, favs: 0 };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheCleared]);

  const handleProfileSubmit = (e) => {
    e.preventDefault();
    if (username.trim()) onLoadGames(username.trim());
  };

  const handleCheckUpdate = async () => {
    setChecking(true);
    setCheckError('');
    try {
      let data = null;
      if (status?.mode !== 'wasm') {
        try {
          const res = await fetch('/api/stockfish/check-update');
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            const parsed = await res.json();
            if (!res.ok) throw new Error(parsed.error || 'Could not check for updates.');
            data = parsed;
          }
        } catch {
          // Fall back to querying GitHub directly below
        }
      }

      if (!data) {
        const localName = status?.engineName || 'Stockfish 19';
        const localMatch = localName.match(/(\d+(?:\.\d+)?)/);
        const localVersion = localMatch ? localMatch[1] : null;
        const ghRes = await fetch('https://api.github.com/repos/official-stockfish/Stockfish/releases/latest', {
          headers: { Accept: 'application/vnd.github+json' },
        });
        if (!ghRes.ok) throw new Error('Could not reach GitHub releases.');
        const release = await ghRes.json();
        const tag = release.tag_name || '';
        const latestMatch = tag.match(/(\d+(?:\.\d+)?)/);
        const latestVersion = latestMatch ? latestMatch[1] : tag;
        data = {
          localName,
          localVersion,
          latestTag: tag,
          latestVersion,
          releaseUrl: release.html_url,
          publishedAt: release.published_at,
          upToDate: localVersion && latestVersion ? Number(localVersion) >= Number(latestVersion) : false,
        };
      }

      setUpdateInfo(data);
    } catch (err) {
      setCheckError(err.message);
    } finally {
      setChecking(false);
    }
  };

  const handleClearCache = async () => {
    localStorage.removeItem('fishy_review_summaries');
    await clearCachedReviews();
    setIdbCount(0);
    setCacheCleared((v) => !v);
  };

  const handleBgFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onCustomBgUpload?.(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-7 py-5">
      {/* Main Balanced 2-Column Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
        {/* LEFT COLUMN: Pieces & Board + Local Data */}
        <div className="flex flex-col gap-5">
          <section className="glass-panel p-5 space-y-5 flex-1">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <Palette className="w-4 h-4 text-accent" />
              <h2 className="font-heading text-sm font-extrabold text-white">
                {t(language, 'settings_pieces_board')}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => playMoveSound('move', true)}
              className="cc-btn-secondary px-3.5 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-accent" />
              {t(language, 'settings_test_sound')}
            </button>
          </div>

          {/* Live 4x4 Board & Piece Preview */}
          <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-[8px] bg-black/20 border border-white/8">
            <div className="w-[144px] h-[144px] rounded-[5px] overflow-hidden grid grid-cols-4 grid-rows-4 shrink-0 border border-black/35 shadow-lg">
              {PREVIEW_ROWS.flatMap((row, r) =>
                row.map((code, c) => {
                  const isLight = (r + c) % 2 === 0;
                  return (
                    <div
                      key={`${r}-${c}`}
                      className="relative flex items-center justify-center"
                      style={{ backgroundColor: isLight ? activeTheme.light : activeTheme.dark }}
                    >
                      {code && (
                        <img
                          src={`/pieces/${pieceSet}/${code}.${activeExt}`}
                          alt={code}
                          draggable={false}
                          className="w-[90%] h-[90%] object-contain"
                        />
                      )}
                      {c === 0 && (
                        <span
                          className="absolute top-[1px] left-[2px] text-[8px] font-bold leading-none"
                          style={{ color: isLight ? activeTheme.dark : activeTheme.light }}
                        >
                          {8 - r}
                        </span>
                      )}
                      {r === 3 && (
                        <span
                          className="absolute bottom-[1px] right-[2px] text-[8px] font-bold leading-none"
                          style={{ color: isLight ? activeTheme.dark : activeTheme.light }}
                        >
                          {'abcd'[c]}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="space-y-1.5 text-center sm:text-left">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9e9b93]">
                {t(language, 'settings_live_preview')}
              </div>
              <div className="font-heading text-lg font-extrabold text-white leading-tight">
                {tPiece(language, pieceSet, pieceSet)} · {tBoard(language, boardTheme, activeTheme.label)}
              </div>
              <p className="text-xs text-[#9e9b93] max-w-[260px]">
                {t(language, 'settings_live_preview_desc')}
              </p>
            </div>
          </div>

          {/* Piece Set Picker */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9e9b93]">
              {t(language, 'settings_piece_set')}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {PIECE_SETS.map((set) => {
                const active = pieceSet === set.id;
                const ext = set.ext || 'svg';
                return (
                  <button
                    key={set.id}
                    type="button"
                    onClick={() => onPieceSetChange(set.id)}
                    className={`p-3 text-left transition-all cursor-pointer flex items-center gap-3 ${
                      active
                        ? 'rounded-[6px] bg-accent-soft border border-accent-soft border-b-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] text-white'
                        : 'cc-btn-secondary text-[#d6d3cb] hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-center shrink-0">
                      <img
                        src={`/pieces/${set.id}/wN.${ext}`}
                        alt={`${set.label} knight`}
                        className="w-8 h-8 object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{tPiece(language, set.id, set.label)}</div>
                      <div className="text-[10px] text-[#8c8982] truncate">{set.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          </section>

          {/* Language Picker Card (Indigenous & Regional Scripts) */}
          <section className="glass-panel p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2.5">
                <Languages className="w-4 h-4 text-accent" />
                <div>
                  <h2 className="font-heading text-sm font-extrabold text-white">
                    {t(language, 'settings_language')}
                  </h2>
                  <p className="text-[11px] text-[#9e9b93] mt-0.5">
                    {t(language, 'settings_language_desc')}
                  </p>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {LANGUAGES.map((l) => {
                const active = language === l.id;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => onLanguageChange?.(l.id)}
                    className={`p-2.5 text-left transition-all cursor-pointer ${
                      active
                        ? 'rounded-[6px] bg-accent-soft border border-accent-soft border-b-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] text-white'
                        : 'cc-btn-secondary text-[#d6d3cb] hover:text-white'
                    }`}
                  >
                    <div className="text-[13px] font-bold truncate">{l.native}</div>
                    <div className="text-[10px] text-[#9e9b93] truncate">{l.label}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Review & Board Preferences Card */}
          <section className="glass-panel p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-accent" />
              <h2 className="font-heading text-sm font-extrabold text-white">
                {t(language, 'settings_review_board')}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                { key: 'showLegalMoves', label: t(language, 'settings_opt_legal_moves'), desc: t(language, 'settings_opt_legal_moves_desc') },
                { key: 'autoPromoteQueen', label: t(language, 'settings_opt_auto_promote'), desc: t(language, 'settings_opt_auto_promote_desc') },
                { key: 'soundEnabled', label: t(language, 'settings_opt_sounds'), desc: t(language, 'settings_opt_sounds_desc') },
                { key: 'showBestArrowDefault', label: t(language, 'settings_opt_best_arrow'), desc: t(language, 'settings_opt_best_arrow_desc') },
                { key: 'showLinesDefault', label: t(language, 'settings_opt_auto_lines'), desc: t(language, 'settings_opt_auto_lines_desc') },
                { key: 'showOpeningName', label: t(language, 'settings_opt_opening'), desc: t(language, 'settings_opt_opening_desc') },
                { key: 'showCapturedPieces', label: t(language, 'settings_opt_captured'), desc: t(language, 'settings_opt_captured_desc'), wide: true },
              ].map((item) => {
                const enabled = Boolean(reviewPrefs[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onUpdateReviewPrefs?.({ [item.key]: !enabled })}
                    className={`p-3 flex items-center justify-between gap-2 text-left transition-all cursor-pointer ${
                      item.wide ? 'sm:col-span-2 ' : ''
                    }${
                      enabled
                        ? 'rounded-[6px] bg-accent-soft border border-accent-soft border-b-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] text-white'
                        : 'cc-btn-secondary text-[#d6d3cb] hover:text-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{item.label}</div>
                      <div className="text-[10px] text-[#9e9b93] truncate">{item.desc}</div>
                    </div>
                    <span
                      className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-[4px] shrink-0 ${
                        enabled ? 'bg-white/20 text-white' : 'bg-black/30 text-[#8c8982]'
                      }`}
                    >
                      {enabled ? t(language, 'settings_on') : t(language, 'settings_off')}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-white/8 flex items-center justify-between gap-3 flex-wrap">
              <div className="text-xs">
                <div className="font-bold text-white">{t(language, 'settings_engine_lines')}</div>
                <div className="text-[10.5px] text-[#9e9b93]">{t(language, 'settings_engine_lines_desc')}</div>
              </div>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 5].map((n) => {
                  const active = (reviewPrefs.multiPvCount || 3) === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onUpdateReviewPrefs?.({ multiPvCount: n })}
                      className={`w-9 h-8 text-xs font-heading font-extrabold transition-all cursor-pointer ${
                        active
                          ? 'rounded-[6px] bg-accent-soft border border-accent-soft border-b-[3px] text-white'
                          : 'cc-btn-secondary text-[#d6d3cb] hover:text-white'
                      }`}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Local Data / Cache Card (keeps left column ending flush with right) */}
          <section className="glass-panel p-5 flex items-center justify-between gap-3 flex-wrap">
            <div className="text-xs">
              <div className="font-heading text-sm font-extrabold text-white">
                {t(language, 'settings_local_data')}
              </div>
              <div className="text-[#9e9b93] mt-0.5 tabular-nums">
                {savedCounts.reviews} {t(language, 'data_summary')} · {idbCount} {t(language, 'data_cached_reviews')} ·{' '}
                {savedCounts.favs} {t(language, 'data_favorites')}
              </div>
            </div>
            <button
              type="button"
              onClick={handleClearCache}
              disabled={savedCounts.reviews === 0 && idbCount === 0}
              className="cc-btn-secondary px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5 text-[#f06e6b]" />
              {t(language, 'settings_clear_cache')}
            </button>
          </section>
        </div>

        {/* RIGHT COLUMN: Profile, Engine Depth, Updates & Background */}
        <div className="flex flex-col gap-5">
          {/* Chess.com Profile Card */}
          <section className="glass-panel p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <User className="w-4 h-4 text-accent" />
              <h2 className="font-heading text-sm font-extrabold text-white">
                {t(language, 'settings_profile')}
              </h2>
            </div>

            <form onSubmit={handleProfileSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#9e9b93] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => onUsernameChange(e.target.value)}
                  placeholder={t(language, 'settings_profile_placeholder')}
                  className="cc-btn-secondary w-full h-10 pl-9 pr-3 text-sm font-medium text-white placeholder:text-[#7f7c75] focus:outline-none focus-accent cursor-text"
                />
              </div>

              <button
                type="submit"
                disabled={loadingGames}
                className="h-10 px-4 cc-btn-green text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingGames ? 'animate-spin' : ''}`} />
                {loadingGames ? t(language, 'welcome_loading') : t(language, 'settings_switch_sync')}
              </button>
            </form>

            {player && (
              <div className="flex items-center gap-2.5 text-xs text-[#9e9b93]">
                {player.avatar && (
                  <img
                    src={player.avatar}
                    alt={player.username}
                    className="w-6 h-6 rounded-[3px] object-cover"
                  />
                )}
                <span>
                  {t(language, 'settings_active_profile')} <strong className="text-white">{player.username}</strong>
                </span>
              </div>
            )}

            {gamesError && (
              <div className="rounded-[6px] bg-[#ca3431]/15 border border-[#ca3431]/40 px-3.5 py-2.5 text-xs text-[#ff9996]">
                {gamesError}
              </div>
            )}
          </section>

          {/* Engine Depth Card */}
          <section className="glass-panel p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <SlidersHorizontal className="w-4 h-4 text-accent" />
                <h2 className="font-heading text-sm font-extrabold text-white">
                  {t(language, 'settings_analysis_depth')}
                </h2>
              </div>
              <span className="px-2.5 py-1 rounded-[5px] bg-accent-soft text-accent-light font-heading font-extrabold text-xs tabular-nums">
                {t(language, 'lbl_depth')} {depth}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { d: 10, label: t(language, 'settings_depth_fast'), desc: t(language, 'settings_depth_fast_desc') },
                { d: 12, label: t(language, 'settings_depth_balanced'), desc: t(language, 'settings_depth_balanced_desc') },
                { d: 15, label: t(language, 'settings_depth_deep'), desc: t(language, 'settings_depth_deep_desc') },
              ].map((opt) => {
                const active = depth === opt.d;
                return (
                  <button
                    key={opt.d}
                    type="button"
                    onClick={() => onDepthChange(opt.d)}
                    className={`text-left p-3 transition-all cursor-pointer ${
                      active
                        ? 'rounded-[6px] bg-accent-soft border border-accent-soft border-b-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] text-white'
                        : 'cc-btn-secondary text-[#d6d3cb] hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">{opt.label}</span>
                      <span className="text-xs font-heading font-extrabold tabular-nums text-accent-light">
                        {opt.d}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-[#9e9b93] mt-1">{opt.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="pt-1 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#9e9b93]">
                <span>{t(language, 'settings_custom_depth')}</span>
                <span className="tabular-nums font-extrabold text-accent-light bg-accent-subtle px-2 py-0.5 rounded-full">
                  {depth}
                </span>
              </div>
              <RangeSlider
                min={8}
                max={18}
                step={1}
                value={depth}
                onChange={onDepthChange}
                ariaLabel="Custom Stockfish analysis depth"
                showTicks
              />
            </div>
          </section>

          {/* Stockfish Engine & Updates Card */}
          <section className="glass-panel p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <Cpu className="w-4 h-4 text-accent" />
                <div>
                  <h2 className="font-heading text-sm font-extrabold text-white">
                    {t(language, 'settings_stockfish_engine')}
                  </h2>
                  <p className="text-xs text-[#9e9b93] mt-0.5">
                    {t(language, 'settings_installed')}{' '}
                    <strong className="text-[#e6e4de]">
                      {updateInfo?.localName || status?.engineName || 'Stockfish'}
                    </strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCheckUpdate}
                disabled={checking}
                className="cc-btn-secondary px-3.5 py-2 font-bold text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                {checking ? t(language, 'settings_checking') : t(language, 'settings_check_updates')}
              </button>
            </div>

            {checkError && (
              <div className="rounded-[6px] bg-[#ca3431]/15 border border-[#ca3431]/40 px-3.5 py-2.5 text-xs text-[#ff9996]">
                {checkError}
              </div>
            )}

            {updateInfo && (
              <div
                className={`rounded-[8px] border px-4 py-3 flex items-center justify-between gap-3 flex-wrap ${
                  updateInfo.upToDate
                    ? 'bg-accent-subtle border-accent-subtle'
                    : 'bg-[#f7c631]/12 border-[#f7c631]/40'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {updateInfo.upToDate ? (
                    <CheckCircle2 className="w-5 h-5 text-accent-light shrink-0" />
                  ) : (
                    <ArrowUpCircle className="w-5 h-5 text-[#f7c631] shrink-0" />
                  )}
                  <div className="text-xs">
                    <div className="font-bold text-white">
                      {updateInfo.upToDate
                        ? t(language, 'upd_up_to_date')
                        : `${t(language, 'upd_new_version')} ${updateInfo.latestTag}`}
                    </div>
                    <div className="text-[#9e9b93] mt-0.5">
                      {t(language, 'upd_latest_github')}{' '}
                      <strong className="text-[#e6e4de]">{updateInfo.latestTag}</strong>
                    </div>
                  </div>
                </div>

                {updateInfo.releaseUrl && (
                  <a
                    href={updateInfo.releaseUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-light hover:underline"
                  >
                    {t(language, 'upd_view_release')}
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}
          </section>

          {/* Board Theme Card (moved to right column to balance both sides) */}
          <section className="glass-panel p-5 space-y-3.5">
            <div className="flex items-center gap-2 font-heading text-sm font-extrabold text-white">
              <Palette className="w-4 h-4 text-accent" />
              {t(language, 'settings_board_theme')}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {BOARD_THEMES.map((theme) => {
                const active = boardTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onBoardThemeChange(theme.id)}
                    className={`p-2.5 flex items-center gap-2.5 transition-all cursor-pointer ${
                      active
                        ? 'rounded-[6px] bg-accent-soft border border-accent-soft border-b-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] text-white'
                        : 'cc-btn-secondary text-[#d6d3cb] hover:text-white'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-[4px] overflow-hidden grid grid-cols-2 grid-rows-2 shrink-0 border border-black/30">
                      <div style={{ backgroundColor: theme.light }} />
                      <div style={{ backgroundColor: theme.dark }} />
                      <div style={{ backgroundColor: theme.dark }} />
                      <div style={{ backgroundColor: theme.light }} />
                    </div>
                    <span className="text-xs font-bold truncate">{tBoard(language, theme.id, theme.label)}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Background Wallpaper Picker Card (keeps right column ending flush with left) */}
          <section className="glass-panel p-5 space-y-3.5 mt-auto">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-heading text-sm font-extrabold text-white">
                <ImageIcon className="w-4 h-4 text-accent" />
                {t(language, 'settings_background')}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {BACKGROUND_THEMES.map((bg) => {
                const active = bgTheme === bg.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => onBgThemeChange?.(bg.id)}
                    className={`p-2 flex items-center gap-2.5 text-left transition-all cursor-pointer ${
                      active
                        ? 'rounded-[6px] bg-accent-soft border border-accent-soft border-b-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] text-white'
                        : 'cc-btn-secondary text-[#d6d3cb] hover:text-white'
                    }`}
                  >
                    <div
                      className="w-8 h-8 rounded-[4px] bg-cover bg-center border border-white/15 shrink-0"
                      style={{ backgroundImage: bg.preview }}
                    />
                    <span className="text-xs font-bold truncate">{tBg(language, bg.id, bg.label)}</span>
                  </button>
                );
              })}

              {/* Dedicated Custom Image Tile (opens upload picker if empty, or selects uploaded image) */}
              {customBgUrl ? (
                <button
                  type="button"
                  onClick={() => onBgThemeChange?.('custom')}
                  className={`p-2 flex items-center gap-2.5 text-left transition-all cursor-pointer ${
                    bgTheme === 'custom'
                      ? 'rounded-[6px] bg-accent-soft border border-accent-soft border-b-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] text-white'
                      : 'cc-btn-secondary text-[#d6d3cb] hover:text-white'
                  }`}
                >
                  <div
                    className="w-8 h-8 rounded-[4px] bg-cover bg-center border border-white/15 shrink-0"
                    style={{ backgroundImage: `url('${customBgUrl}')` }}
                  />
                  <span className="text-xs font-bold truncate">{t(language, 'settings_custom_image')}</span>
                </button>
              ) : (
                <label className="p-2 flex items-center gap-2.5 text-left rounded-[6px] border border-dashed border-white/20 bg-black/15 hover:bg-white/[0.06] hover:border-white/35 text-[#b8b5ad] hover:text-white transition-all cursor-pointer">
                  <div className="w-8 h-8 rounded-[4px] bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
                    <Upload className="w-3.5 h-3.5 text-accent" />
                  </div>
                  <span className="text-xs font-bold truncate">{t(language, 'settings_custom_image')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleBgFile}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {bgTheme === 'custom' && customBgUrl && (
              <div className="text-[11px] text-accent-light">
                {t(language, 'settings_using_custom_bg')}
              </div>
            )}

            <div className="pt-2 border-t border-white/8 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#9e9b93]">
                <span>{t(language, 'settings_panel_transparency')}</span>
                <span className="tabular-nums font-extrabold text-[#e6e4de] bg-white/[0.08] px-2 py-0.5 rounded-full">
                  {glassOpacity}%
                </span>
              </div>
              <RangeSlider
                min={0}
                max={65}
                step={1}
                value={glassOpacity}
                onChange={(v) => onGlassOpacityChange?.(v)}
                ariaLabel="Panel glass transparency"
              />
            </div>

            <div className="pt-2 border-t border-white/8 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-[#9e9b93]">
                <span>{t(language, 'settings_accent_color')}</span>
                <span className="font-bold text-white capitalize">{accentColor}</span>
              </div>
              {/* Pure flat color bar — 6 clean tiles, checkmark on active */}
              <div className="grid grid-cols-6 gap-2">
                {ACCENT_COLORS.map((c) => {
                  const active = accentColor === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onAccentChange?.(c.id)}
                      title={c.label}
                      aria-label={`Accent color ${c.label}`}
                      className={`h-9 rounded-[7px] flex items-center justify-center border-b-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_5px_rgba(0,0,0,0.3)] transition-all cursor-pointer active:translate-y-[1px] ${
                        active
                          ? 'ring-2 ring-white/85 ring-offset-2 ring-offset-[#1b222c] brightness-105'
                          : 'opacity-90 hover:opacity-100 hover:brightness-105'
                      }`}
                      style={{
                        background: `linear-gradient(180deg, ${c.light} 0%, ${c.main} 60%, ${c.dark} 100%)`,
                        borderBottomColor: c.border,
                      }}
                    >
                      {active && <Check className="w-4 h-4 text-white stroke-[3.2]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Subtle Credits Footer */}
      <footer className="mt-5 pt-4 border-t border-white/8 flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-[#9e9b93]">
        <div className="flex items-center gap-2">
          <img
            src="/logo.png"
            alt="Fishy"
            className="w-4 h-4 object-contain opacity-90 transition-[filter] duration-200"
            style={{ filter: 'var(--logo-filter)' }}
          />
          <span>
            <strong className="text-[#f0efe9] font-bold">Fishy</strong> — {t(language, 'settings_built_by')}
          </span>
        </div>
        <span className="text-[11px] text-[#7f8691]">
          {t(language, 'settings_footer_sub')}
        </span>
      </footer>
    </div>
  );
}
