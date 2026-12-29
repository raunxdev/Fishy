import { useEffect, useMemo } from 'react';
import {
  X,
  Search,
  Clock,
  Zap,
  Flame,
  Check,
  Heart,
  LayoutGrid,
} from 'lucide-react';
import { formatOpeningName } from '../constants.js';
import { t } from '../i18n.js';
import Dropdown from './Dropdown.jsx';

export const DEFAULT_ADVANCED_FILTERS = {
  timeClasses: [], // empty = All
  result: 'any', // 'any' | 'win' | 'loss' | 'draw'
  opponent: '',
  selectedOpponent: 'any',
  opening: 'any',
  color: 'any', // 'any' | 'w' | 'b'
  matchType: 'any', // 'any' | 'checkmate' | 'resigned' | 'timeout' | 'draw'
  rated: 'any', // 'any' | 'rated' | 'unrated'
  startDate: '',
  endDate: '',
  minRating: '',
  maxRating: '',
  favoritesOnly: false,
};

export default function SearchGamesDrawer({
  open,
  lang = 'en',
  onClose,
  draft,
  onChange,
  sortBy,
  onSortChange,
  games,
  onApply,
  onReset,
}) {
  const openings = useMemo(() => {
    const set = new Set();
    for (const g of games) {
      const name = formatOpeningName(g.opening);
      if (name) set.add(name);
    }
    return [...set].sort();
  }, [games]);

  const allOpponents = useMemo(() => {
    const set = new Set();
    for (const g of games) {
      const opp = g.playerColor === 'w' ? g.black?.username : g.white?.username;
      if (opp) set.add(opp);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [games]);

  if (!open) return null;

  const isAll = draft.timeClasses.length === 0;
  const toggleTimeClass = (tc) => {
    if (tc === 'all') {
      onChange({ ...draft, timeClasses: [] });
      return;
    }
    const exists = draft.timeClasses.includes(tc);
    const next = exists
      ? draft.timeClasses.filter((x) => x !== tc)
      : [...draft.timeClasses, tc];
    onChange({ ...draft, timeClasses: next });
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'search_games')}
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[1px]"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <aside className="relative z-10 w-full max-w-[360px] h-full bg-[#161a22]/88 backdrop-blur-md border-l border-white/10 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between shrink-0">
          <h2 className="font-heading text-lg font-extrabold text-white">{t(lang, 'search_games')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-white/10 text-[#b8b5ad] hover:text-white cursor-pointer"
            aria-label={t(lang, 'search_close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Filters Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5 text-sm">
          {/* Time Class Checkboxes */}
          <div className="space-y-1">
            {[
              { id: 'all', label: 'All', icon: LayoutGrid, iconClass: 'text-[#e6e4de]' },
              { id: 'bullet', label: 'Bullet', icon: Flame, iconClass: 'text-[#e6912c]' },
              { id: 'blitz', label: 'Blitz', icon: Zap, iconClass: 'text-[#f7c631]' },
              { id: 'rapid', label: 'Rapid', icon: Clock, iconClass: 'text-accent' },
            ].map(({ id, label, icon: Icon, iconClass }) => {
              const checked = id === 'all' ? isAll : draft.timeClasses.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => toggleTimeClass(id)}
                  className="w-full px-2.5 py-2 rounded-[5px] hover:bg-white/[0.06] flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 font-semibold text-[#f0efe9]">
                    <Icon className={`w-4 h-4 ${iconClass}`} />
                    {label}
                  </span>
                  <span
                    className={`w-[18px] h-[18px] rounded-[3px] border flex items-center justify-center transition-colors ${
                      checked
                        ? 'bg-accent border-accent text-[#161512]'
                        : 'border-white/35 bg-transparent'
                    }`}
                  >
                    {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="border-t border-white/8 pt-3 space-y-3">
            {/* Result */}
            <SelectField
              value={draft.result}
              onChange={(v) => onChange({ ...draft, result: v })}
              options={[
                { value: 'any', label: t(lang, 'search_any_result') },
                { value: 'win', label: 'Won' },
                { value: 'loss', label: 'Lost' },
                { value: 'draw', label: 'Draw' },
              ]}
            />

            {/* Opponent input */}
            <div className="relative">
              <Search className="w-4 h-4 text-[#8c8982] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={draft.opponent}
                onChange={(e) => onChange({ ...draft, opponent: e.target.value })}
                placeholder="Opponent"
                className="w-full h-10 pl-9 pr-3 rounded-[6px] bg-black/30 border border-white/10 text-sm text-white placeholder:text-[#7f7c75] focus:outline-none focus:border-[#81b64c]/70"
              />
            </div>

            {/* Openings */}
            <SelectField
              value={draft.opening}
              onChange={(v) => onChange({ ...draft, opening: v })}
              options={[
                { value: 'any', label: t(lang, 'search_all_openings') },
                ...openings.map((op) => ({ value: op, label: op })),
              ]}
            />

            {/* Color */}
            <SelectField
              value={draft.color}
              onChange={(v) => onChange({ ...draft, color: v })}
              options={[
                { value: 'any', label: 'Any Color' },
                { value: 'w', label: 'White' },
                { value: 'b', label: 'Black' },
              ]}
            />

            {/* Match Type */}
            <SelectField
              value={draft.matchType || 'any'}
              onChange={(v) => onChange({ ...draft, matchType: v })}
              options={[
                { value: 'any', label: 'Any Match Type' },
                { value: 'checkmate', label: 'Checkmate' },
                { value: 'resigned', label: 'Resignation' },
                { value: 'timeout', label: 'Timeout' },
                { value: 'draw', label: 'Draw / Stalemate' },
              ]}
            />

            {/* Sort */}
            <SelectField
              value={sortBy}
              onChange={onSortChange}
              options={[
                { value: 'latest', label: 'Newest' },
                { value: 'oldest', label: 'Oldest' },
                { value: 'highest_opp', label: 'Highest Rated Opp' },
                { value: 'most_moves', label: 'Most Moves' },
              ]}
            />

            {/* Rated / Unrated */}
            <SelectField
              value={draft.rated}
              onChange={(v) => onChange({ ...draft, rated: v })}
              options={[
                { value: 'any', label: 'Rated + Unrated' },
                { value: 'rated', label: 'Rated Only' },
                { value: 'unrated', label: 'Unrated Only' },
              ]}
            />

            {/* All Opponents */}
            <SelectField
              value={draft.selectedOpponent || 'any'}
              onChange={(v) => onChange({ ...draft, selectedOpponent: v })}
              options={[
                { value: 'any', label: 'All Opponents' },
                ...allOpponents.map((name) => ({ value: name, label: name })),
              ]}
            />

            {/* Date Range */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] text-[#9e9b93] font-semibold">Start Date</label>
                <input
                  type="date"
                  value={draft.startDate}
                  onChange={(e) => onChange({ ...draft, startDate: e.target.value })}
                  className="w-full h-10 px-2.5 rounded-[6px] bg-black/30 border border-white/10 text-xs text-white focus:outline-none focus:border-[#81b64c]/70 [color-scheme:dark]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[#9e9b93] font-semibold">End Date</label>
                <input
                  type="date"
                  value={draft.endDate}
                  onChange={(e) => onChange({ ...draft, endDate: e.target.value })}
                  className="w-full h-10 px-2.5 rounded-[6px] bg-black/30 border border-white/10 text-xs text-white focus:outline-none focus:border-[#81b64c]/70 [color-scheme:dark]"
                />
              </div>
            </div>

            {/* Rating Range */}
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={draft.minRating}
                onChange={(e) => onChange({ ...draft, minRating: e.target.value })}
                placeholder="Min Rating"
                className="w-full h-10 px-3 rounded-[6px] bg-black/30 border border-white/10 text-xs text-white placeholder:text-[#7f7c75] focus:outline-none focus:border-[#81b64c]/70 tabular-nums"
              />
              <input
                type="number"
                value={draft.maxRating}
                onChange={(e) => onChange({ ...draft, maxRating: e.target.value })}
                placeholder="Max Rating"
                className="w-full h-10 px-3 rounded-[6px] bg-black/30 border border-white/10 text-xs text-white placeholder:text-[#7f7c75] focus:outline-none focus:border-[#81b64c]/70 tabular-nums"
              />
            </div>

            {/* Favorite Games Toggle */}
            <button
              type="button"
              onClick={() => onChange({ ...draft, favoritesOnly: !draft.favoritesOnly })}
              className="w-full py-2 flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2.5 text-sm font-semibold text-[#e6e4de]">
                <Heart
                  className={`w-4 h-4 ${
                    draft.favoritesOnly ? 'fill-[#ca3431] text-[#ca3431]' : 'text-[#b8b5ad]'
                  }`}
                />
                {t(lang, 'search_fav_only')}
              </span>
              <span
                className={`w-10 h-5 rounded-full relative transition-colors ${
                  draft.favoritesOnly ? 'bg-accent' : 'bg-white/25'
                }`}
              >
                <span
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                    draft.favoritesOnly ? 'left-[22px]' : 'left-0.5'
                  }`}
                />
              </span>
            </button>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-3.5 border-t border-white/10 grid grid-cols-2 gap-2.5 shrink-0 bg-black/25">
          <button
            type="button"
            onClick={onReset}
            className="cc-btn-secondary py-2.5 text-sm font-bold cursor-pointer"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={onApply}
            className="cc-btn-green py-2.5 text-sm font-extrabold text-white cursor-pointer"
          >
            Search
          </button>
        </div>
      </aside>
    </div>
  );
}

function SelectField({ value, onChange, options }) {
  return <Dropdown value={value} onChange={onChange} options={options} variant="field" />;
}
