import { useEffect, useState } from 'react';

function buildSmoothPath(pts) {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export default function RatingChart({
  data = [],
  height = 180,
  color = 'var(--accent)',
  interactive = true,
  showGrid = true,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const [resolvedColor, setResolvedColor] = useState('#81b64c');

  useEffect(() => {
    const read = () => {
      if (color && color.startsWith('var(')) {
        const varName = color.slice(4, -1).trim();
        const val = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
        setResolvedColor(val || '#81b64c');
      } else {
        setResolvedColor(color || '#81b64c');
      }
    };
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    return () => obs.disconnect();
  }, [color]);

  if (!data || data.length === 0) {
    return (
      <div
        className="w-full flex items-center justify-center text-xs text-[#8c8982] bg-black/15 rounded-[6px]"
        style={{ height }}
      >
        Not enough games in this range
      </div>
    );
  }

  const width = 560;
  const padTop = interactive ? 14 : 6;
  const padBottom = interactive ? 10 : 6;
  const innerH = Math.max(10, height - padTop - padBottom);

  const ratings = data.map((d) => d.rating);
  const rawMin = Math.min(...ratings);
  const rawMax = Math.max(...ratings);
  const span = Math.max(20, rawMax - rawMin);
  const minR = Math.floor((rawMin - span * 0.14) / 10) * 10;
  const maxR = Math.ceil((rawMax + span * 0.14) / 10) * 10;
  const midR = Math.round((minR + maxR) / 2);
  const rangeR = Math.max(10, maxR - minR);

  const maxIdx = Math.max(1, data.length - 1);
  const coords = data.map((d, i) => ({
    ...d,
    xPct: data.length === 1 ? 50 : (i / maxIdx) * 100,
    yPct: ((padTop + innerH - ((d.rating - minR) / rangeR) * innerH) / height) * 100,
    x: data.length === 1 ? width / 2 : (i / maxIdx) * width,
    y: padTop + innerH - ((d.rating - minR) / rangeR) * innerH,
  }));

  const linePath = buildSmoothPath(coords);
  const areaPath =
    data.length > 1
      ? `${linePath} L ${width} ${height - padBottom} L 0 ${height - padBottom} Z`
      : '';

  const hovered = hoverIdx !== null ? coords[hoverIdx] : null;
  const gradId = `rating-grad-${resolvedColor.replace(/[^a-zA-Z0-9]/g, '')}-${height}`;

  const firstDate = data[0]?.dateLabel;
  const midDate = data.length >= 3 ? data[Math.floor(data.length / 2)]?.dateLabel : null;
  const lastDate = data.length >= 2 ? data[data.length - 1]?.dateLabel : null;

  const handleMove = (e) => {
    if (!interactive || data.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverIdx(Math.round(ratio * maxIdx));
  };

  return (
    <div className="w-full select-none">
      <div className="flex items-stretch gap-2">
        {/* Dedicated Y-Axis Gutter (never overlaps the curve!) */}
        {showGrid && (
          <div
            className="w-8 shrink-0 flex flex-col justify-between text-right text-[11px] font-semibold text-[#9e9b93] tabular-nums py-[6px]"
            style={{ height }}
          >
            <span>{maxR}</span>
            <span>{midR}</span>
            <span>{minR}</span>
          </div>
        )}

        {/* Plot Area (transparent directly over glass card) */}
        <div
          className="relative flex-1 min-w-0 rounded-[4px]"
          style={{ height }}
          onMouseMove={handleMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <svg
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            className="w-full h-full block rounded-[4px]"
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={resolvedColor} stopOpacity="0.34" />
                <stop offset="100%" stopColor={resolvedColor} stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {showGrid &&
              [0, 0.5, 1].map((t) => {
                const y = padTop + innerH * t;
                return (
                  <line
                    key={t}
                    x1="0"
                    y1={y}
                    x2={width}
                    y2={y}
                    stroke="rgba(255,255,255,0.1)"
                    strokeWidth="1"
                  />
                );
              })}

            {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
            <path
              d={linePath}
              fill="none"
              stroke={resolvedColor}
              strokeWidth={interactive ? '2.4' : '2'}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {/* Hover marker & tooltip */}
          {interactive && hovered && (
            <>
              <div
                className="absolute top-0 bottom-0 w-px bg-white/25 pointer-events-none"
                style={{ left: `${hovered.xPct}%` }}
              />
              <div
                className="absolute w-2.5 h-2.5 rounded-full pointer-events-none"
                style={{
                  left: `${hovered.xPct}%`,
                  top: `${hovered.yPct}%`,
                  transform: 'translate(-50%, -50%)',
                  backgroundColor: color,
                  boxShadow: '0 0 0 2px #ffffff',
                }}
              />
              <div
                className="absolute z-20 pointer-events-none"
                style={{
                  left: `${Math.min(86, Math.max(14, hovered.xPct))}%`,
                  top:
                    hovered.yPct > 55
                      ? `${Math.max(10, hovered.yPct - 24)}%`
                      : `${Math.min(88, hovered.yPct + 18)}%`,
                  transform: 'translate(-50%, -50%)',
                }}
              >
                <div className="bg-[#181715] border border-white/15 rounded-[5px] px-2.5 py-1 text-[11px] shadow-xl whitespace-nowrap">
                  <span className="font-heading font-extrabold text-white tabular-nums">
                    {hovered.rating}
                  </span>
                  {hovered.opponent && (
                    <span className="text-[#9e9b93] ml-1.5">vs {hovered.opponent}</span>
                  )}
                  {hovered.dateLabel && (
                    <div className="text-[11px] text-[#9e9b93]">{hovered.dateLabel}</div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* X-Axis Date Ticks */}
      {showGrid && (firstDate || lastDate) && (
        <div className="flex items-center justify-between text-[11px] text-[#9e9b93] tabular-nums pl-10 pt-1.5">
          <span>{firstDate || ''}</span>
          {midDate && <span>{midDate}</span>}
          <span>{lastDate || ''}</span>
        </div>
      )}
    </div>
  );
}
