import { useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Trophy,
  Flame,
  Swords,
  Puzzle,
  BookOpen,
  Crosshair,
  Crown,
  BarChart2,
  Calendar,
} from 'lucide-react';
import { formatOpeningName } from '../constants.js';
import RatingChart from './RatingChart.jsx';
import Dropdown from './Dropdown.jsx';
import { t } from '../i18n.js';

const TIME_RANGES = [
  { id: '7d', label: '7 days', days: 7 },
  { id: '30d', label: '30 days', days: 30 },
  { id: '90d', label: '90 days', days: 90 },
  { id: '365d', label: '1 year', days: 365 },
  { id: 'all', label: 'All time', days: null },
];

const CATEGORIES = [
  { id: 'all', label: 'All Games' },
  { id: 'rapid', label: 'Rapid' },
  { id: 'blitz', label: 'Blitz' },
  { id: 'bullet', label: 'Bullet' },
];

const COLORS = [
  { id: 'all', label: 'All Games' },
  { id: 'w', label: 'White' },
  { id: 'b', label: 'Black' },
];

function formatDateShort(epochSec) {
  if (!epochSec) return '';
  return new Date(epochSec * 1000).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function StatsTab({ games = [], player, reviewSummaries = {}, lang = 'en' }) {
  const [range, setRange] = useState('90d');
  const [category, setCategory] = useState('rapid');
  const [colorFilter, setColorFilter] = useState('all');

  const computed = useMemo(() => {
    const nowSec = Math.floor(Date.now() / 1000);
    const rangeObj = TIME_RANGES.find((r) => r.id === range);
    const cutoff = rangeObj?.days ? nowSec - rangeObj.days * 86400 : 0;

    // Base games filtered by time range & category (oldest first for rating curve & streaks)
    const scoped = games
      .filter((g) => (g.endTime || 0) >= cutoff)
      .filter((g) => (category === 'all' ? true : g.timeClass === category))
      .sort((a, b) => (a.endTime || 0) - (b.endTime || 0));

    // Rating timeline
    const ratingPoints = [];
    for (const g of scoped) {
      const me = g.playerColor === 'w' ? g.white : g.black;
      const opp = g.playerColor === 'w' ? g.black : g.white;
      if (me?.rating) {
        ratingPoints.push({
          rating: me.rating,
          endTime: g.endTime,
          dateLabel: formatDateShort(g.endTime),
          opponent: opp?.username,
          result: g.result,
        });
      }
    }

    const startRating = ratingPoints[0]?.rating ?? null;
    const endRating = ratingPoints[ratingPoints.length - 1]?.rating ?? null;
    const ratingDelta =
      startRating !== null && endRating !== null ? endRating - startRating : 0;

    // Highest rating + date
    let highestRating = null;
    let highestDate = null;
    for (const pt of ratingPoints) {
      if (highestRating === null || pt.rating > highestRating) {
        highestRating = pt.rating;
        highestDate = pt.dateLabel;
      }
    }

    // Best win & best win streak
    let bestWin = null;
    let bestStreak = 0;
    let curStreak = 0;
    for (const g of scoped) {
      if (g.result === 'win') {
        curStreak += 1;
        if (curStreak > bestStreak) bestStreak = curStreak;
        const opp = g.playerColor === 'w' ? g.black : g.white;
        if (opp?.rating && (!bestWin || opp.rating > bestWin.rating)) {
          bestWin = { rating: opp.rating, username: opp.username, date: formatDateShort(g.endTime) };
        }
      } else {
        curStreak = 0;
      }
    }

    // Average opponent rating (All / Win / Draw / Loss)
    const avgOpp = (list) => {
      const ratings = list
        .map((g) => (g.playerColor === 'w' ? g.black?.rating : g.white?.rating))
        .filter((n) => Number.isFinite(n));
      if (!ratings.length) return null;
      return Math.round(ratings.reduce((a, b) => a + b, 0) / ratings.length);
    };

    const avgOpponents = {
      all: avgOpp(scoped),
      win: avgOpp(scoped.filter((g) => g.result === 'win')),
      draw: avgOpp(scoped.filter((g) => g.result === 'draw')),
      loss: avgOpp(scoped.filter((g) => g.result === 'loss')),
    };

    // Color-filtered W/D/L + Openings
    const byColor = scoped.filter((g) =>
      colorFilter === 'all' ? true : g.playerColor === colorFilter
    );
    const total = byColor.length;
    const wins = byColor.filter((g) => g.result === 'win').length;
    const losses = byColor.filter((g) => g.result === 'loss').length;
    const draws = total - wins - losses;
    const winPct = total ? ((wins / total) * 100).toFixed(1) : '0.0';
    const drawPct = total ? ((draws / total) * 100).toFixed(1) : '0.0';
    const lossPct = total ? ((losses / total) * 100).toFixed(1) : '0.0';

    const openMap = new Map();
    for (const g of byColor) {
      const name = formatOpeningName(g.opening);
      const entry = openMap.get(name) || { name, total: 0, wins: 0, draws: 0, losses: 0 };
      entry.total += 1;
      if (g.result === 'win') entry.wins += 1;
      else if (g.result === 'loss') entry.losses += 1;
      else entry.draws += 1;
      openMap.set(name, entry);
    }
    const topOpenings = [...openMap.values()].sort((a, b) => b.total - a.total).slice(0, 8);

    // Aggregate unlocked Advanced Stats from locally reviewed games
    const phaseSums = { opening: [], tactics: [], endgame: [] };
    for (const g of games) {
      const sum = reviewSummaries[g.id];
      if (!sum?.phaseStats) continue;
      const side = g.playerColor || 'w';
      for (const k of ['opening', 'tactics', 'endgame']) {
        const s = sum.phaseStats[k]?.[side]?.score;
        if (Number.isFinite(s)) phaseSums[k].push(s);
      }
    }
    const meanOrNull = (arr) =>
      arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null;

    const advanced = {
      count: Object.keys(reviewSummaries).length,
      opening: meanOrNull(phaseSums.opening),
      tactics: meanOrNull(phaseSums.tactics),
      endgame: meanOrNull(phaseSums.endgame),
    };

    return {
      scopedCount: scoped.length,
      ratingPoints,
      endRating,
      ratingDelta,
      highestRating,
      highestDate,
      bestWin,
      bestStreak,
      avgOpponents,
      total,
      wins,
      draws,
      losses,
      winPct,
      drawPct,
      lossPct,
      topOpenings,
      advanced,
    };
  }, [games, range, category, colorFilter, reviewSummaries]);

  return (
    <div className="space-y-4">
      {/* Filter Controls: custom sleek Chess.com icon dropdowns (All Stats ▼ | 90 days ▼) */}
      <div className="flex flex-wrap items-center gap-3">
        <Dropdown
          value={category}
          onChange={setCategory}
          icon={BarChart2}
          iconClassName="text-[#3b9be8]"
          variant="glass"
          minMenuWidth={165}
          options={[
            { value: 'all', label: 'All Stats' },
            { value: 'rapid', label: 'Rapid' },
            { value: 'blitz', label: 'Blitz' },
            { value: 'bullet', label: 'Bullet' },
          ]}
        />

        <Dropdown
          value={range}
          onChange={setRange}
          icon={Calendar}
          iconClassName="text-accent"
          variant="glass"
          minMenuWidth={155}
          options={TIME_RANGES.map((r) => ({ value: r.id, label: r.label }))}
        />
      </div>

      {/* Rating Over Time Chart */}
      <div className="glass-panel p-5 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9e9b93]">
              {category === 'all' ? 'Combined Rating History' : `${category.toUpperCase()} Rating`}
            </div>
            <div className="flex items-baseline gap-2.5 mt-0.5">
              <span className="font-heading text-3xl font-extrabold text-white tabular-nums">
                {computed.endRating ?? '—'}
              </span>
              {computed.ratingPoints.length > 1 && (
                <span
                  className={`inline-flex items-center gap-1 text-sm font-bold tabular-nums ${
                    computed.ratingDelta >= 0 ? 'text-accent-light' : 'text-[#f06e6b]'
                  }`}
                >
                  {computed.ratingDelta >= 0 ? (
                    <TrendingUp className="w-4 h-4" />
                  ) : (
                    <TrendingDown className="w-4 h-4" />
                  )}
                  {computed.ratingDelta >= 0 ? `+${computed.ratingDelta}` : computed.ratingDelta}
                </span>
              )}
            </div>
          </div>
          <span className="text-xs text-[#9e9b93] tabular-nums">
            {computed.scopedCount} {t(lang, 'stats_games_in_period')}
          </span>
        </div>

        <RatingChart data={computed.ratingPoints} height={190} />
      </div>

      {/* Highlights + Avg Opponent Rating + Puzzles */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Highlights */}
        <div className="glass-panel p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center gap-2 font-heading text-sm font-extrabold text-white whitespace-nowrap truncate">
            <Trophy className="w-4 h-4 text-[#f7c631] shrink-0" />
            {t(lang, 'stats_highlights')}
          </div>
          <div className="space-y-2.5 text-xs flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[#9e9b93]">{t(lang, 'stats_highest_rating')}</span>
              <div className="text-right">
                <div className="font-heading font-extrabold text-white tabular-nums">
                  {computed.highestRating ?? '—'}
                </div>
                {computed.highestDate && (
                  <div className="text-[11px] text-[#9e9b93]">{computed.highestDate}</div>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#9e9b93]">{t(lang, 'stats_best_win')}</span>
              <div className="text-right">
                <div className="font-heading font-extrabold text-accent-light tabular-nums">
                  {computed.bestWin ? computed.bestWin.rating : '—'}
                </div>
                {computed.bestWin && (
                  <div className="text-[11px] text-[#9e9b93]">vs {computed.bestWin.username}</div>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#9e9b93] inline-flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-[#e6912c]" />
                {t(lang, 'stats_best_streak')}
              </span>
              <span className="font-heading font-extrabold text-white tabular-nums">
                {computed.bestStreak}
              </span>
            </div>
          </div>
        </div>

        {/* Avg Opponent Rating */}
        <div className="glass-panel p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center gap-2 font-heading text-sm font-extrabold text-white whitespace-nowrap truncate">
            <Swords className="w-4 h-4 text-[#5b8bb4] shrink-0" />
            {t(lang, 'stats_avg_opponent')}
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-[5px] bg-black/20 p-2.5 text-center">
              <div className="text-[#b8b5ad] text-[11px] uppercase font-semibold">{t(lang, 'stats_all')}</div>
              <div className="font-heading text-lg font-extrabold text-white tabular-nums mt-0.5">
                {computed.avgOpponents.all ?? '—'}
              </div>
            </div>
            <div className="rounded-[5px] bg-black/20 p-2.5 text-center">
              <div className="text-accent-light text-[11px] uppercase font-semibold">{t(lang, 'stats_on_win')}</div>
              <div className="font-heading text-lg font-extrabold text-accent-light tabular-nums mt-0.5">
                {computed.avgOpponents.win ?? '—'}
              </div>
            </div>
            <div className="rounded-[5px] bg-black/20 p-2.5 text-center">
              <div className="text-[#b8b5ad] text-[11px] uppercase font-semibold">{t(lang, 'stats_on_draw')}</div>
              <div className="font-heading text-lg font-extrabold text-[#e6e4de] tabular-nums mt-0.5">
                {computed.avgOpponents.draw ?? '—'}
              </div>
            </div>
            <div className="rounded-[5px] bg-black/20 p-2.5 text-center">
              <div className="text-[#f06e6b] text-[11px] uppercase font-semibold">{t(lang, 'stats_on_loss')}</div>
              <div className="font-heading text-lg font-extrabold text-[#f06e6b] tabular-nums mt-0.5">
                {computed.avgOpponents.loss ?? '—'}
              </div>
            </div>
          </div>
        </div>

        {/* Puzzles + Unlocked Advanced Stats */}
        <div className="glass-panel p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center gap-2 font-heading text-sm font-extrabold text-white whitespace-nowrap truncate">
            <Puzzle className="w-4 h-4 text-[#e6912c] shrink-0" />
            {t(lang, 'stats_puzzles_phases')}
          </div>
          <div className="space-y-2 text-xs flex-1 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[#9e9b93]">{t(lang, 'stats_highest_puzzle')}</span>
                <span className="font-heading font-extrabold text-white tabular-nums">
                  {player?.puzzles?.highest ?? '—'}
                </span>
              </div>
              {player?.puzzles?.rushBest !== null && player?.puzzles?.rushBest !== undefined && (
                <div className="flex items-center justify-between">
                  <span className="text-[#9e9b93]">{t(lang, 'stats_rush_best')}</span>
                  <span className="font-heading font-extrabold text-[#f7c631] tabular-nums">
                    {player.puzzles.rushBest}
                  </span>
                </div>
              )}
            </div>
            <div className="pt-2.5 border-t border-white/8 space-y-1.5">
              <div className="text-[11px] uppercase font-bold text-[#9e9b93]">
                {t(lang, 'stats_reviewed_avg')} ({computed.advanced.count})
              </div>
              {computed.advanced.count === 0 ? (
                <p className="text-[11px] text-[#8c8982] leading-snug">
                  {t(lang, 'stats_review_hint')}
                </p>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[#c9c6be] inline-flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-[#a88865]" /> {t(lang, 'lbl_opening')}
                    </span>
                    <span className="font-heading font-bold text-white tabular-nums">
                      {computed.advanced.opening !== null ? `${computed.advanced.opening}%` : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#c9c6be] inline-flex items-center gap-1.5">
                      <Crosshair className="w-3.5 h-3.5 text-[#5b8bb4]" /> {t(lang, 'lbl_tactics')}
                    </span>
                    <span className="font-heading font-bold text-white tabular-nums">
                      {computed.advanced.tactics !== null ? `${computed.advanced.tactics}%` : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#c9c6be] inline-flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-[#f7c631]" /> {t(lang, 'lbl_endgame')}
                    </span>
                    <span className="font-heading font-bold text-white tabular-nums">
                      {computed.advanced.endgame !== null ? `${computed.advanced.endgame}%` : '—'}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* W / D / L Breakdown by Color (All Games / White / Black) */}
      <div className="glass-panel p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <h2 className="font-heading text-sm font-extrabold text-white">{t(lang, 'stats_results_breakdown')}</h2>
            <span className="text-[11px] font-bold text-[#9e9b93] bg-white/[0.06] px-2 py-0.5 rounded-full tabular-nums">
              {computed.total} {computed.total === 1 ? t(lang, 'stats_game') : t(lang, 'stats_games')}
            </span>
          </div>
          <div className="flex items-center gap-0.5 bg-black/30 border border-white/8 p-1 rounded-[7px]">
            {COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setColorFilter(c.id)}
                className={`px-3 py-1 rounded-[5px] text-xs font-bold transition-all cursor-pointer ${
                  colorFilter === c.id
                    ? 'bg-white/[0.14] text-white shadow-sm'
                    : 'text-[#9e9b93] hover:text-white'
                }`}
              >
                {c.id === 'all' ? t(lang, 'stats_all_games') : c.id === 'w' ? t(lang, 'stats_white') : t(lang, 'stats_black')}
              </button>
            ))}
          </div>
        </div>

        {/* Modern segmented rounded pill bar — always mounted so ALL filter switches animate smoothly */}
        <div className="h-3 w-full flex items-center rounded-full overflow-hidden">
          {computed.total === 0 ? (
            <div className="h-full w-full rounded-full bg-white/[0.08]" />
          ) : (
            <>
              <div
                className="h-full rounded-full shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-[width,margin,opacity,filter] duration-500 ease-out hover:brightness-110"
                style={{
                  width: computed.wins > 0 ? `${computed.winPct}%` : '0%',
                  opacity: computed.wins > 0 ? 1 : 0,
                  background: 'linear-gradient(90deg, var(--accent-dark), var(--accent-light))',
                }}
                title={`Wins: ${computed.wins} (${computed.winPct}%)`}
              />
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#6b7280] to-[#9ca3af] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] transition-[width,margin,opacity,filter] duration-500 ease-out hover:brightness-110"
                style={{
                  width: computed.draws > 0 ? `${computed.drawPct}%` : '0%',
                  marginLeft: computed.draws > 0 && computed.wins > 0 ? '6px' : '0px',
                  opacity: computed.draws > 0 ? 1 : 0,
                }}
                title={`Draws: ${computed.draws} (${computed.drawPct}%)`}
              />
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#b92f2c] to-[#ef635f] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] transition-[width,margin,opacity,filter] duration-500 ease-out hover:brightness-110"
                style={{
                  width: computed.losses > 0 ? `${computed.lossPct}%` : '0%',
                  marginLeft: computed.losses > 0 && (computed.wins > 0 || computed.draws > 0) ? '6px' : '0px',
                  opacity: computed.losses > 0 ? 1 : 0,
                }}
                title={`Losses: ${computed.losses} (${computed.lossPct}%)`}
              />
            </>
          )}
        </div>

        {/* Crisp 3-card stat breakdown row */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-[8px] bg-black/20 border border-white/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#9e9b93]">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: 'var(--accent)',
                    boxShadow: '0 0 8px color-mix(in srgb, var(--accent) 70%, transparent)',
                  }}
                />
                {computed.wins === 1 ? t(lang, 'stats_win') : t(lang, 'stats_wins')}
              </div>
              <div className="font-heading text-[18px] font-extrabold text-accent-light tabular-nums leading-tight mt-0.5">
                {computed.winPct}%
              </div>
            </div>
            <span className="text-[12px] font-bold text-[#c9c6be] tabular-nums">
              {computed.wins}
            </span>
          </div>

          <div className="rounded-[8px] bg-black/20 border border-white/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#9e9b93]">
                <span className="w-2 h-2 rounded-full bg-[#9ca3af] shrink-0" />
                {computed.draws === 1 ? t(lang, 'stats_draw') : t(lang, 'stats_draws')}
              </div>
              <div className="font-heading text-[18px] font-extrabold text-[#e6e4de] tabular-nums leading-tight mt-0.5">
                {computed.drawPct}%
              </div>
            </div>
            <span className="text-[12px] font-bold text-[#c9c6be] tabular-nums">
              {computed.draws}
            </span>
          </div>

          <div className="rounded-[8px] bg-black/20 border border-white/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#9e9b93]">
                <span className="w-2 h-2 rounded-full bg-[#e04f4c] shadow-[0_0_8px_rgba(224,79,76,0.65)] shrink-0" />
                {computed.losses === 1 ? t(lang, 'stats_loss') : t(lang, 'stats_losses')}
              </div>
              <div className="font-heading text-[18px] font-extrabold text-[#f06e6b] tabular-nums leading-tight mt-0.5">
                {computed.lossPct}%
              </div>
            </div>
            <span className="text-[12px] font-bold text-[#c9c6be] tabular-nums">
              {computed.losses}
            </span>
          </div>
        </div>
      </div>

      {/* Most Played Openings */}
      <div className="glass-panel overflow-hidden">
        <div className="px-4 py-3 glass-sub border-b border-white/8 flex items-center justify-between">
          <h2 className="font-heading text-sm font-extrabold text-white">{t(lang, 'stats_top_openings')}</h2>
          <span className="text-xs text-[#9e9b93]">
            {colorFilter === 'all' ? t(lang, 'stats_all_games') : colorFilter === 'w' ? t(lang, 'stats_white') : t(lang, 'stats_black')}
          </span>
        </div>
        {computed.topOpenings.length > 0 ? (
          <div className="divide-y divide-white/[0.06]">
            {computed.topOpenings.map((op) => {
              const pct = op.total ? Math.round((op.wins / op.total) * 100) : 0;
              return (
                <div
                  key={op.name}
                  className="px-4 py-3 flex items-center justify-between gap-4 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#f0efe9] text-[13.5px] truncate">{op.name}</div>
                    <div className="text-[11px] text-[#9e9b93] tabular-nums mt-0.5">
                      {op.total} game{op.total > 1 ? 's' : ''} • {op.wins}W / {op.draws}D /{' '}
                      {op.losses}L
                    </div>
                  </div>
                  <span
                    className={`font-heading font-extrabold text-sm tabular-nums shrink-0 ${
                      pct >= 55
                        ? 'text-accent-light'
                        : pct >= 40
                          ? 'text-[#e6e4de]'
                          : 'text-[#f06e6b]'
                    }`}
                  >
                    {pct}%
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-[#9e9b93]">
            No openings in this filter yet.
          </div>
        )}
      </div>
    </div>
  );
}
