/**
 * Modern custom range slider inspired by Linear / 21st.dev —
 * sleek dark track, smooth emerald fill, tactile hover/active thumb, zero OS chrome.
 */
export default function RangeSlider({
  min = 0,
  max = 100,
  step = 1,
  value,
  onChange,
  ariaLabel,
  showTicks = false,
}) {
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;

  return (
    <div className="relative flex items-center h-7 select-none group">
      {/* Track background */}
      <div className="relative w-full h-[6px] rounded-full bg-white/[0.1] overflow-hidden shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)]">
        {/* Active filled track */}
        <div
          className="h-full rounded-full transition-[width] duration-75"
          style={{
            width: `${pct}%`,
            background: 'linear-gradient(90deg, var(--accent-dark), var(--accent), var(--accent-light))',
          }}
        />
      </div>

      {/* Subtle optional tick dots */}
      {showTicks && max - min <= 12 && (
        <div className="absolute inset-x-[2px] flex justify-between pointer-events-none">
          {Array.from({ length: Math.floor((max - min) / step) + 1 }).map((_, idx) => {
            const v = min + idx * step;
            return (
              <span
                key={v}
                className={`w-[3px] h-[3px] rounded-full ${
                  v <= value ? 'bg-black/25' : 'bg-white/15'
                }`}
              />
            );
          })}
        </div>
      )}

      {/* Tactile custom thumb */}
      <div
        className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[18px] h-[18px] rounded-full bg-white border-[2.5px] shadow-[0_2px_6px_rgba(0,0,0,0.45)] transition-[transform,box-shadow] duration-150 ease-out group-hover:scale-110 group-active:scale-95"
        style={{ left: `${pct}%`, borderColor: 'var(--accent)' }}
      />

      {/* Native accessible input overlay (invisible) */}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={ariaLabel}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
      />
    </div>
  );
}
