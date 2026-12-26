import { cpToBarPercent } from '../constants.js';

export default function EvalBar({ cp, mate, evalLabel, flipped = false }) {
  const whitePct = cpToBarPercent(cp, mate);
  const whiteAdvantage = mate !== null && mate !== undefined ? mate >= 0 : (cp ?? 0) >= 0;

  return (
    <div
      className="relative w-[30px] shrink-0 overflow-hidden rounded-[4px] bg-[#2f2d2a] border border-white/10 select-none shadow-[inset_0_1px_4px_rgba(0,0,0,0.45)]"
      title={`Evaluation: ${evalLabel}`}
      aria-label={`Engine evaluation ${evalLabel}`}
    >
      {/* White portion */}
      <div
        className="absolute left-0 right-0 bg-[#f6f6f4] transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={
          flipped
            ? { top: 0, height: `${whitePct}%` }
            : { bottom: 0, height: `${whitePct}%` }
        }
      />

      {/* Subtle quartile & midpoint tick marks */}
      <div className="absolute left-0 right-0 top-1/4 h-px bg-black/10 pointer-events-none" />
      <div className="absolute left-0 right-0 top-1/2 h-px bg-black/25 pointer-events-none" />
      <div className="absolute left-0 right-0 top-3/4 h-px bg-black/10 pointer-events-none" />

      {/* Score label */}
      <span
        className={`absolute left-0 right-0 text-center text-[9.5px] font-extrabold tracking-tight leading-none tabular-nums drop-shadow-none ${
          whiteAdvantage
            ? flipped
              ? 'top-1.5 text-[#262421]'
              : 'bottom-1.5 text-[#262421]'
            : flipped
              ? 'bottom-1.5 text-[#f6f6f4]'
              : 'top-1.5 text-[#f6f6f4]'
        }`}
      >
        {evalLabel}
      </span>
    </div>
  );
}
