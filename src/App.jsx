import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Star, Settings } from 'lucide-react';

function GamesIcon({ className = 'w-5 h-5' }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} aria-hidden="true">
      <rect x="2.5" y="2.5" width="19" height="19" rx="3.5" fill="#2c3329" stroke="var(--accent)" strokeWidth="1.6" />
      <rect x="4.5" y="4.5" width="7.5" height="7.5" rx="1.2" fill="#ebecd0" />
      <rect x="12" y="4.5" width="7.5" height="7.5" rx="1.2" fill="var(--accent)" />
      <rect x="4.5" y="12" width="7.5" height="7.5" rx="1.2" fill="var(--accent)" />
      <rect x="12" y="12" width="7.5" height="7.5" rx="1.2" fill="#ebecd0" />
    </svg>
  );
}
import GamesView from './components/GamesView.jsx';
const ReviewView = lazy(() => import('./components/ReviewView.jsx'));
const SettingsView = lazy(() => import('./components/SettingsView.jsx'));
import { getBackgroundStyle, getAccentColor, PIECE_SETS } from './themes.js';
import { getCachedReview, saveCachedReview } from './reviewCache.js';
import { fetchChessComGamesBrowser, refreshLatestGamesBrowser, reviewGameBrowser } from './engine/browserApi.js';
import { t } from './i18n.js';

const DEFAULT_USERNAME = '';
const DEFAULT_REVIEW_PREFS = {
  showLegalMoves: true,
  autoPromoteQueen: false,
  soundEnabled: true,
  showBestArrowDefault: true,
  showLinesDefault: false,
  multiPvCount: 3,
  showOpeningName: true,
  showCapturedPieces: true,
};

function readReviewPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem('fishy_review_prefs') || '{}');
    return { ...DEFAULT_REVIEW_PREFS, ...raw };
  } catch {
    return DEFAULT_REVIEW_PREFS;
  }
}

function readGamesCache(user) {
  if (!user) return null;
  try {
    const raw = localStorage.getItem(`fishy_games_cache_${user.toLowerCase()}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [username, setUsername] = useState(() => {
    return localStorage.getItem('fishy_username') || DEFAULT_USERNAME;
  });
  const [status, setStatus] = useState(null);
  const [player, setPlayer] = useState(() => readGamesCache(localStorage.getItem('fishy_username') || DEFAULT_USERNAME)?.player || null);
  const [games, setGames] = useState(() => readGamesCache(localStorage.getItem('fishy_username') || DEFAULT_USERNAME)?.games || []);
  const [loadingGames, setLoadingGames] = useState(false);
  const [gamesError, setGamesError] = useState('');
  const [depth, setDepth] = useState(() => {
    const saved = Number(localStorage.getItem('fishy_depth'));
    return Number.isFinite(saved) && saved >= 8 && saved <= 18 ? saved : 12;
  });
  const [pieceSet, setPieceSet] = useState(() => {
    const saved = localStorage.getItem('fishy_piece_set');
    return PIECE_SETS.some((s) => s.id === saved) ? saved : 'fishy';
  });
  const [boardTheme, setBoardTheme] = useState(() => {
    return localStorage.getItem('fishy_board_theme') || 'green';
  });
  const [bgTheme, setBgTheme] = useState(() => {
    const saved = localStorage.getItem('fishy_bg_theme');
    return saved && saved !== 'pawns' ? saved : 'glass-king';
  });
  const [customBgUrl, setCustomBgUrl] = useState(() => {
    return localStorage.getItem('fishy_custom_bg') || null;
  });
  const [glassOpacity, setGlassOpacity] = useState(() => {
    const raw = localStorage.getItem('fishy_glass_opacity');
    if (raw === null) return 25;
    const saved = Number(raw);
    return Number.isFinite(saved) && saved >= 0 && saved <= 65 ? saved : 25;
  });
  const [accentColor, setAccentColor] = useState(() => {
    return localStorage.getItem('fishy_accent') || 'green';
  });
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('fishy_language');
    return ['en', 'hi', 'sa', 'sat'].includes(saved) ? saved : 'en';
  });
  const [reviewPrefs, setReviewPrefs] = useState(readReviewPrefs);
  const [reviewSummaries, setReviewSummaries] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('fishy_review_summaries') || '{}');
    } catch {
      return {};
    }
  });

  // Active review state
  const [activeGame, setActiveGame] = useState(null);
  const [review, setReview] = useState(null);
  const [progress, setProgress] = useState(null);
  const [reviewError, setReviewError] = useState('');
  const [view, setView] = useState('games'); // 'games' | 'review' | 'settings'

  const safeSetItem = (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // ignore storage quota or private-mode errors
    }
  };

  // Refs for cancelling/ignoring stale async requests
  const reviewReqIdRef = useRef(0);
  const reviewAbortRef = useRef(null);
  const gamesReqIdRef = useRef(0);
  const gamesAbortRef = useRef(null);
  const latestGamesRef = useRef(games);
  const latestPlayerRef = useRef(player);
  const latestStatusRef = useRef(status);

  useEffect(() => {
    latestGamesRef.current = games;
    latestPlayerRef.current = player;
    latestStatusRef.current = status;
  }, [games, player, status]);

  const handleDepthChange = (nextDepth) => {
    setDepth(nextDepth);
    safeSetItem('fishy_depth', String(nextDepth));
  };

  const handlePieceSetChange = (nextSet) => {
    setPieceSet(nextSet);
    safeSetItem('fishy_piece_set', nextSet);
  };

  const handleBoardThemeChange = (nextTheme) => {
    setBoardTheme(nextTheme);
    safeSetItem('fishy_board_theme', nextTheme);
  };

  const handleBgThemeChange = (nextBg) => {
    setBgTheme(nextBg);
    safeSetItem('fishy_bg_theme', nextBg);
  };

  const handleCustomBgUpload = (dataUrl) => {
    setCustomBgUrl(dataUrl);
    setBgTheme('custom');
    safeSetItem('fishy_bg_theme', 'custom');
    safeSetItem('fishy_custom_bg', dataUrl);
  };

  const handleGlassOpacityChange = (val) => {
    setGlassOpacity(val);
    safeSetItem('fishy_glass_opacity', String(val));
  };

  const handleAccentChange = (nextAccent) => {
    setAccentColor(nextAccent);
    safeSetItem('fishy_accent', nextAccent);
  };

  const handleLanguageChange = (nextLang) => {
    setLanguage(nextLang);
    safeSetItem('fishy_language', nextLang);
    document.documentElement.lang = nextLang;
  };

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const handleUpdateReviewPrefs = (patch) => {
    setReviewPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem('fishy_review_prefs', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const c = getAccentColor(accentColor);
    document.documentElement.style.setProperty('--accent', c.main);
    document.documentElement.style.setProperty('--accent-light', c.light);
    document.documentElement.style.setProperty('--accent-dark', c.dark);
    document.documentElement.style.setProperty('--accent-border', c.border);
    document.documentElement.style.setProperty('--logo-filter', c.logoFilter || 'none');
  }, [accentColor]);

  useEffect(() => {
    const base = glassOpacity / 100;
    const main = base.toFixed(3);
    const strong = (base * (16 / 18)).toFixed(3);
    const sub = (base * (12 / 18)).toFixed(3);
    document.documentElement.style.setProperty('--glass-bg', `rgba(0, 0, 0, ${main})`);
    document.documentElement.style.setProperty('--glass-strong-bg', `rgba(0, 0, 0, ${strong})`);
    document.documentElement.style.setProperty('--glass-sub-bg', `rgba(0, 0, 0, ${sub})`);
  }, [glassOpacity]);

  const backdropStyle = useMemo(
    () => getBackgroundStyle(bgTheme, customBgUrl),
    [bgTheme, customBgUrl]
  );

  useEffect(() => {
    fetch('/api/status')
      .then(async (r) => {
        const ct = r.headers.get('content-type') || '';
        if (!r.ok || !ct.includes('application/json')) throw new Error('no-backend');
        const data = await r.json();
        setStatus({ ...data, mode: 'local' });
      })
      .catch(() => {
        // Static hosting (Vercel / Netlify) — run Stockfish 19 Lite WASM directly in the browser!
        setStatus({
          ok: true,
          engineAvailable: true,
          mode: 'wasm',
          engineName: 'Stockfish 19 (Browser WASM)',
        });
      });
  }, []);

  const loadGames = async (user, { silent = false, fast = false } = {}) => {
    const trimmed = (user || '').trim();
    if (!trimmed) return;
    const reqId = ++gamesReqIdRef.current;
    gamesAbortRef.current?.abort();
    const controller = new AbortController();
    gamesAbortRef.current = controller;

    if (!silent) setLoadingGames(true);
    setGamesError('');
    safeSetItem('fishy_username', trimmed);
    try {
      let data;
      const curGames = latestGamesRef.current;
      const curPlayer = latestPlayerRef.current;
      const curStatus = latestStatusRef.current;
      const canFastRefresh =
        fast && curGames.length > 0 && trimmed.toLowerCase() === (curPlayer?.username || username).toLowerCase();
      if (canFastRefresh) {
        data = await refreshLatestGamesBrowser(trimmed, curGames);
      } else if (curStatus?.mode === 'wasm') {
        data = await fetchChessComGamesBrowser(trimmed);
      } else {
        try {
          const res = await fetch(`/api/chesscom/games/${encodeURIComponent(trimmed)}?_=${Date.now()}`, {
            cache: 'no-store',
            signal: controller.signal,
          });
          const ct = res.headers.get('content-type') || '';
          if (!ct.includes('application/json')) throw new Error('no-backend');
          data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Could not load games.');
        } catch (localErr) {
          if (localErr?.name === 'AbortError') return;
          if (localErr?.message === 'no-backend' || localErr?.name === 'TypeError') {
            data = await fetchChessComGamesBrowser(trimmed);
          } else {
            throw localErr;
          }
        }
      }
      if (reqId !== gamesReqIdRef.current) return;
      setPlayer(data.player);
      setGames(data.games || []);
      safeSetItem(
        `fishy_games_cache_${trimmed.toLowerCase()}`,
        JSON.stringify({ player: data.player, games: data.games || [], fetchedAt: Date.now() })
      );
    } catch (err) {
      if (err?.name === 'AbortError' || reqId !== gamesReqIdRef.current) return;
      if (!silent) setGamesError(err.message);
    } finally {
      if (reqId === gamesReqIdRef.current && !silent) setLoadingGames(false);
    }
  };

  // Auto-refresh latest month when switching back to Fishy from Chess.com
  useEffect(() => {
    let lastCheck = 0;
    const onFocusOrVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const trimmed = (localStorage.getItem('fishy_username') || '').trim();
      if (!trimmed) return;
      const now = Date.now();
      if (now - lastCheck < 4000) return;
      lastCheck = now;
      loadGames(trimmed, { silent: true, fast: true });
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const trimmed = username.trim();
    if (!trimmed) return;
    const cached = readGamesCache(trimmed);
    // If cached, render immediately and refresh silently in the background!
    loadGames(trimmed, { silent: Boolean(cached?.games?.length) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-import instant game passed from the Fishy Browser Extension via #pgn= or #tcn= URL hash
  const pendingExtImportRef = useRef(null);
  useEffect(() => {
    const hash = window.location.hash || '';
    if (!hash.startsWith('#pgn=') && !hash.startsWith('#tcn=')) return;
    const decodeB64Url = (b64) => {
      const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
      const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
      const bin = atob(padded);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    };

    window.history.replaceState(null, '', window.location.pathname + window.location.search);

    (async () => {
      try {
        if (hash.startsWith('#pgn=')) {
          const pgn = decodeB64Url(hash.slice(5)).trim();
          if (!pgn) return;
          pendingExtImportRef.current = {
            id: `ext-${Date.now()}`,
            pgn,
            playerColor: 'w',
            opening: 'Chess.com Game',
          };
        } else {
          const payload = JSON.parse(decodeB64Url(hash.slice(5)));
          const { Chess } = await import('chess.js');
          const ch = new Chess();
          const h = payload.headers || {};
          ch.setHeader('Event', 'Live Chess');
          ch.setHeader('Site', 'Chess.com');
          if (h.Date) ch.setHeader('Date', String(h.Date));
          if (h.White) ch.setHeader('White', String(h.White));
          if (h.Black) ch.setHeader('Black', String(h.Black));
          if (h.WhiteElo) ch.setHeader('WhiteElo', String(h.WhiteElo));
          if (h.BlackElo) ch.setHeader('BlackElo', String(h.BlackElo));
          if (h.Result) ch.setHeader('Result', String(h.Result));
          if (h.TimeControl) ch.setHeader('TimeControl', String(h.TimeControl));
          if (h.Link) ch.setHeader('Link', String(h.Link));
          for (const uci of payload.uciMoves || []) {
            if (!uci || uci.length < 4) continue;
            ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
          }
          const myUser = (localStorage.getItem('fishy_username') || '').trim().toLowerCase();
          const isBlack = myUser && String(h.Black || '').toLowerCase() === myUser;
          pendingExtImportRef.current = {
            id: h.Link || `ext-${payload.endTime || Date.now()}`,
            pgn: ch.pgn(),
            endTime: payload.endTime || Math.floor(Date.now() / 1000),
            timeControl: h.TimeControl || '',
            playerColor: isBlack ? 'b' : 'w',
            white: { username: h.White || 'White', rating: h.WhiteElo || null },
            black: { username: h.Black || 'Black', rating: h.BlackElo || null },
            opening: 'Chess.com Game',
          };
        }
        if (latestStatusRef.current) {
          const g = pendingExtImportRef.current;
          pendingExtImportRef.current = null;
          if (g) startReview(g);
        }
      } catch {
        pendingExtImportRef.current = null;
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!status || !pendingExtImportRef.current) return;
    const g = pendingExtImportRef.current;
    pendingExtImportRef.current = null;
    startReview(g);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const startReview = async (gameObj) => {
    const reqId = ++reviewReqIdRef.current;
    reviewAbortRef.current?.abort();
    const controller = new AbortController();
    reviewAbortRef.current = controller;

    setActiveGame(gameObj);
    setView('review');
    setReview(null);
    setProgress(null);
    setReviewError('');

    // Check persistent IndexedDB cache first for instant load across restarts
    const cached = await getCachedReview(gameObj, depth);
    if (reqId !== reviewReqIdRef.current) return;
    if (cached) {
      setReview(cached);
      return;
    }

    try {
      if (latestStatusRef.current?.mode === 'wasm') {
        const result = await reviewGameBrowser(gameObj.pgn, depth, (evt) => {
          if (reqId !== reviewReqIdRef.current) return;
          if (evt.type === 'start') {
            setProgress({ current: 0, total: evt.total, evalLabel: '0.0' });
          } else if (evt.type === 'progress') {
            setProgress({ current: evt.current, total: evt.total, evalLabel: evt.evalLabel });
          }
        });
        if (reqId !== reviewReqIdRef.current) return;
        setReview(result);
        setProgress(null);
        saveCachedReview(gameObj, depth, result);
        if (gameObj?.id && result?.accuracy) {
          setReviewSummaries((prev) => {
            const next = {
              ...prev,
              [gameObj.id]: {
                w: result.accuracy.w,
                b: result.accuracy.b,
                phaseStats: result.phaseStats || null,
              },
            };
            safeSetItem('fishy_review_summaries', JSON.stringify(next));
            return next;
          });
        }
        return;
      }

      const res = await fetch('/api/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pgn: gameObj.pgn, depth }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Review request failed.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done || reqId !== reviewReqIdRef.current) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.trim()) continue;
          let evt;
          try {
            evt = JSON.parse(line);
          } catch {
            continue;
          }
          if (reqId !== reviewReqIdRef.current) break;
          if (evt.type === 'start') {
            setProgress({ current: 0, total: evt.total, evalLabel: '0.0' });
          } else if (evt.type === 'progress') {
            setProgress({
              current: evt.current,
              total: evt.total,
              evalLabel: evt.evalLabel,
            });
          } else if (evt.type === 'complete') {
            setReview(evt.review);
            setProgress(null);
            saveCachedReview(gameObj, depth, evt.review);
            if (gameObj?.id && evt.review?.accuracy) {
              setReviewSummaries((prev) => {
                const next = {
                  ...prev,
                  [gameObj.id]: {
                    w: evt.review.accuracy.w,
                    b: evt.review.accuracy.b,
                    phaseStats: evt.review.phaseStats || null,
                  },
                };
                safeSetItem('fishy_review_summaries', JSON.stringify(next));
                return next;
              });
            }
          } else if (evt.type === 'error') {
            setReviewError(evt.error || 'Analysis failed.');
          }
        }
      }
    } catch (err) {
      setReviewError(err.message || 'Could not analyze game.');
    }
  };

  const handleReviewPgn = (pgn) => {
    startReview({
      id: `pgn-${Date.now()}`,
      pgn,
      playerColor: 'w',
      opening: 'Pasted PGN',
    });
  };

  return (
    <div className="min-h-screen text-[#f0efe9] flex flex-col md:flex-row relative">
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 pointer-events-none"
        style={backdropStyle}
      />
      {/* Mobile / Narrow-Screen Top Navigation Bar */}
      <header className="md:hidden sticky top-0 z-30 min-h-[52px] pt-[env(safe-area-inset-top)] px-3 bg-[#1b222c]/95 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setView('games')}
            className="flex items-center min-h-[44px] cursor-pointer shrink-0"
            aria-label="Fishy"
          >
            <img
              src="/logo-lockup.webp"
              alt="Fishy"
              draggable={false}
              className="h-[28px] w-auto object-contain transition-[filter] duration-200"
              style={{ filter: 'var(--logo-filter)' }}
            />
          </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setView('games')}
            className={`min-h-[40px] px-2.5 py-1.5 rounded-[6px] text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              view === 'games' ? 'bg-white/12 text-white' : 'text-[#b8b5ad]'
            }`}
          >
            <GamesIcon className="w-4 h-4" />
            {t(language, 'nav_games')}
          </button>
          <button
            type="button"
            onClick={() => activeGame && setView('review')}
            disabled={!activeGame}
            className={`min-h-[40px] px-2.5 py-1.5 rounded-[6px] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-35 ${
              view === 'review' ? 'bg-white/12 text-white' : 'text-[#b8b5ad]'
            }`}
          >
            <Star className="w-3.5 h-3.5 text-[#f7c631] fill-[#f7c631]" />
            {t(language, 'nav_review')}
          </button>
          <button
            type="button"
            onClick={() => setView('settings')}
            className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-[6px] cursor-pointer ${
              view === 'settings' ? 'bg-white/12 text-white' : 'text-[#b8b5ad]'
            }`}
            aria-label={t(language, 'nav_settings')}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Slim Chess.com-style Left Sidebar (fixed so pfp never shifts while scrolling) */}
      <nav className="hidden md:flex fixed top-0 left-0 z-30 w-[170px] shrink-0 glass-panel-strong border-r flex-col justify-between h-screen select-none">
        <div>
          {/* Logo: custom Fishy 3D lockup */}
          <button
            type="button"
            onClick={() => setView('games')}
            className="w-full px-3 py-3.5 flex items-center justify-center cursor-pointer"
            aria-label="Fishy"
          >
            <img
              src="/logo-lockup.webp"
              alt="Fishy"
              draggable={false}
              className="h-[42px] w-auto object-contain -translate-x-[2px] transition-[filter] duration-200"
              style={{ filter: 'var(--logo-filter)' }}
            />
          </button>

          {/* Nav items with crisp green left accent bar on active item */}
          <div className="mt-1 space-y-0.5 px-2">
            <button
              type="button"
              onClick={() => setView('games')}
              className={`relative w-full px-3 py-2.5 rounded-[6px] text-[15px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                view === 'games'
                  ? 'bg-white/[0.11] text-white shadow-inner'
                  : 'text-[#e8e8e6] hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              {view === 'games' && (
                <span
                  className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
              <GamesIcon className="w-5 h-5" />
              {t(language, 'nav_games')}
            </button>

            <button
              type="button"
              onClick={() => activeGame && setView('review')}
              disabled={!activeGame}
              className={`relative w-full px-3 py-2.5 rounded-[6px] text-[15px] font-bold flex items-center gap-3 transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                view === 'review'
                  ? 'bg-white/[0.11] text-white shadow-inner'
                  : 'text-[#e8e8e6] hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              {view === 'review' && (
                <span
                  className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
              <Star className="w-5 h-5 text-[#f7c631] fill-[#f7c631] shrink-0" />
              {t(language, 'nav_review')}
            </button>

            <button
              type="button"
              onClick={() => setView('settings')}
              className={`relative w-full px-3 py-2.5 rounded-[6px] text-[15px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                view === 'settings'
                  ? 'bg-white/[0.11] text-white shadow-inner'
                  : 'text-[#e8e8e6] hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              {view === 'settings' && (
                <span
                  className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
              <Settings className="w-5 h-5 text-[#a7a6a2] shrink-0" />
              {t(language, 'nav_settings')}
            </button>
          </div>
        </div>

        {/* Bottom Player — aligned flush to bottom */}
        {username ? (
          <div className="px-3 pb-3 pt-2">
            <div className="flex items-center gap-2.5 px-1">
              {player?.avatar ? (
                <img
                  src={player.avatar}
                  alt={player.username}
                  className="w-6 h-6 rounded-[3px] object-cover bg-[#363430]"
                />
              ) : (
                <div className="w-6 h-6 rounded-[3px] bg-[#1a1916] text-white font-bold text-[11px] flex items-center justify-center border border-white/15">
                  {username.slice(0, 1).toUpperCase()}
                </div>
              )}
              <span className="text-[13px] font-bold text-[#e6e4de] truncate">
                {player?.username || username}
              </span>
            </div>
          </div>
        ) : (
          <div className="px-3 pb-3 pt-2">
            <button
              type="button"
              onClick={() => setView('games')}
              className="w-full px-1 text-left text-[12px] font-semibold text-[#9e9b93] hover:text-white transition-colors cursor-pointer"
            >
              Connect profile
            </button>
          </div>
        )}
      </nav>

      {/* Main Content */}
      <main className="flex-1 min-w-0 bg-transparent md:ml-[170px]">
        {status && status.engineAvailable === false && (
          <div className="mx-4 sm:mx-6 mt-4 rounded-[10px] bg-[#f7c631]/12 border border-[#f7c631]/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="text-[#f3ead2] leading-snug">
              <strong className="text-[#f7c631]">{t(language, 'sf_missing_title')}</strong>{' '}
              {t(language, 'sf_missing_desc')}
            </div>
            <a
              href="https://github.com/official-stockfish/Stockfish/releases"
              target="_blank"
              rel="noreferrer"
              className="cc-btn-secondary px-3 py-1.5 font-bold text-[#f7c631] hover:text-white whitespace-nowrap self-start sm:self-auto"
            >
              {t(language, 'sf_download')}
            </a>
          </div>
        )}
        {view === 'review' && activeGame ? (
          <Suspense fallback={<div className="glass-panel p-6 text-sm text-[#c8c5bc]">Loading review…</div>}>
            <ReviewView
              game={activeGame}
              review={review}
              progress={progress}
              error={reviewError}
              pieceSet={pieceSet}
              boardTheme={boardTheme}
              depth={depth}
              engineMode={status?.mode || 'local'}
              lang={language}
              reviewPrefs={reviewPrefs}
              onUpdateReviewPrefs={handleUpdateReviewPrefs}
              onBack={() => {
                reviewReqIdRef.current++;
                reviewAbortRef.current?.abort();
                setView('games');
              }}
            />
          </Suspense>
        ) : view === 'settings' ? (
          <Suspense fallback={<div className="glass-panel p-6 text-sm text-[#c8c5bc]">Loading settings…</div>}>
            <SettingsView
              depth={depth}
              onDepthChange={handleDepthChange}
              pieceSet={pieceSet}
              onPieceSetChange={handlePieceSetChange}
              boardTheme={boardTheme}
              onBoardThemeChange={handleBoardThemeChange}
              bgTheme={bgTheme}
              onBgThemeChange={handleBgThemeChange}
              customBgUrl={customBgUrl}
              onCustomBgUpload={handleCustomBgUpload}
              glassOpacity={glassOpacity}
              onGlassOpacityChange={handleGlassOpacityChange}
              accentColor={accentColor}
              onAccentChange={handleAccentChange}
              language={language}
              onLanguageChange={handleLanguageChange}
              reviewPrefs={reviewPrefs}
              onUpdateReviewPrefs={handleUpdateReviewPrefs}
              status={status}
              username={username}
              onUsernameChange={setUsername}
              onLoadGames={loadGames}
              loadingGames={loadingGames}
              gamesError={gamesError}
              player={player}
            />
          </Suspense>
        ) : (
          <GamesView
            username={username}
            player={player}
            games={games}
            loading={loadingGames}
            error={gamesError}
            pieceSet={pieceSet}
            boardTheme={boardTheme}
            bgTheme={bgTheme}
            lang={language}
            reviewSummaries={reviewSummaries}
            onOpenSettings={() => setView('settings')}
            onRefresh={() => loadGames(username, { fast: true })}
            onConnectUser={(u) => {
              const trimmed = u.trim();
              if (!trimmed) return;
              setUsername(trimmed);
              loadGames(trimmed);
            }}
            onReviewGame={startReview}
            onReviewPgn={handleReviewPgn}
          />
        )}
      </main>
    </div>
  );
}
