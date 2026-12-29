import { useMemo, useState } from 'react';
import { cpToBarPercent, CLASSIFICATIONS } from '../constants.js';

/**
 * Generates a smooth SVG path using monotone-ish Catmull-Rom -> cubic bezier segments.
 */
function buildSmoothPath(pts) {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;

  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

const DOT_TYPES = new Set(['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder']);

export default function EvalGraph({ review, currentPly, onSelectPly, height = 74 }) {
  const [hoverPly, setHoverPly] = useState(null);
  const width = 400;

  const { coords, smoothLine, whiteAreaPath } = useMemo(() => {
    if (!review) return { coords: [], smoothLine: '', whiteAreaPath: '' };
    const points = [
      {
        ply: 0,
        cp: review.startEvalCp ?? 0,
        mate: null,
        label: review.startEvalLabel || '0.0',
        san: 'Start',
        classification: null,
      },
      ...review.moves.map((m) => ({
        ply: m.ply,
        cp: m.evalAfterCp ?? 0,
        mate: m.mateAfter,
        label: m.evalLabel,
        san: m.san,
        classification: m.classification,
      })),
    ];

    const maxPly = Math.max(1, points.length - 1);
    const mapped = points.map((pt) => {
      const pct = cpToBarPercent(pt.cp, pt.mate);
      return {
        ...pt,
        xPct: (pt.ply / maxPly) * 100,
        yPct: 100 - pct,
        x: (pt.ply / maxPly) * width,
        y: height - (pct / 100) * height,
      };
    });

    const line = buildSmoothPath(mapped);
    return {
      coords: mapped,
      smoothLine: line,
      whiteAreaPath: `${line} L ${width} ${height} L 0 ${height} Z`,
    };
  }, [review, height]);

  if (!review) return null;

  const currentPt = coords[currentPly] || coords[0];
  const cursorColor =
    (currentPt.classification && CLASSIFICATIONS[currentPt.classification]?.color) || '#a88865';

  const hoveredPt = hoverPly !== null ? coords[hoverPly] : null;

  const getPlyFromEvent = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    return Math.round(ratio * maxPly);
  };

  return (
    <div
      className="relative w-full rounded-[5px] bg-[#3f3c38] cursor-pointer select-none shadow-inner"
      style={{ height }}
      onClick={(e) => onSelectPly(getPlyFromEvent(e))}
      onMouseMove={(e) => setHoverPly(getPlyFromEvent(e))}
      onMouseLeave={() => setHoverPly(null)}
    >
      {/* Clipped smooth curve layer */}
      <div className="absolute inset-0 rounded-[5px] overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="w-full h-full block"
        >
          {/* Smooth white advantage area */}
          <path d={whiteAreaPath} fill="#ffffff" />
          {/* Subtle zero midline */}
          <line
            x1="0"
            y1={height / 2}
            x2={width}
            y2={height / 2}
            stroke="rgba(0, 0, 0, 0.18)"
            strokeWidth="1"
          />
        </svg>

        {/* Active move vertical cursor */}
        <div
          className="absolute top-0 bottom-0 w-[2px] pointer-events-none transition-all duration-150"
          style={{
            left: `${currentPt.xPct}%`,
            transform: 'translateX(-50%)',
            backgroundColor: cursorColor,
            opacity: 0.85,
          }}
        />

        {/* Hover vertical guide */}
        {hoveredPt && (
          <div
            className="absolute top-0 bottom-0 w-px bg-black/25 pointer-events-none"
            style={{ left: `${hoveredPt.xPct}%` }}
          />
        )}
      </div>

      {/* Perfectly round HTML dots (never stretched by SVG aspect ratio!) */}
      {coords.map((pt) => {
        if (!DOT_TYPES.has(pt.classification)) return null;
        const color = CLASSIFICATIONS[pt.classification]?.color || '#f7c631';
        const isCurrent = pt.ply === currentPly;
        return (
          <div
            key={pt.ply}
            className="absolute rounded-full pointer-events-none transition-transform duration-150"
            style={{
              left: `${pt.xPct}%`,
              top: `${Math.min(93, Math.max(7, pt.yPct))}%`,
              width: isCurrent ? 9 : 6.5,
              height: isCurrent ? 9 : 6.5,
              transform: 'translate(-50%, -50%)',
              backgroundColor: color,
              boxShadow: isCurrent
                ? `0 0 0 2px #ffffff, 0 1px 3px rgba(0,0,0,0.45)`
                : '0 0 0 1px rgba(255,255,255,0.65)',
            }}
          />
        );
      })}

      {/* Active point marker */}
      <div
        className="absolute rounded-full pointer-events-none transition-all duration-150"
        style={{
          left: `${currentPt.xPct}%`,
          top: `${Math.min(93, Math.max(7, currentPt.yPct))}%`,
          width: 8,
          height: 8,
          transform: 'translate(-50%, -50%)',
          backgroundColor: cursorColor,
          boxShadow: '0 0 0 1.5px rgba(255,255,255,0.9)',
        }}
      />

      {/* Crisp interactive hover tooltip (matches Chess.com +10.0 bubble) */}
      {hoveredPt && (
        <div
          className="absolute z-30 pointer-events-none"
          style={{
            left: `${Math.min(90, Math.max(10, hoveredPt.xPct))}%`,
            top: hoveredPt.yPct > 55 ? `${Math.max(4, hoveredPt.yPct - 36)}%` : `${Math.min(96, hoveredPt.yPct + 14)}%`,
            transform: 'translate(-50%, -50%)',
          }}
        >
          <div className="bg-white text-[#262421] border border-black/15 rounded-[4px] px-2 py-0.5 text-[11px] font-heading font-extrabold tabular-nums shadow-lg whitespace-nowrap flex items-center gap-1.5">
            {hoveredPt.label}
            {hoveredPt.ply > 0 && (
              <span className="font-sans font-semibold text-[#6b675e] text-[10px]">
                {hoveredPt.san}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
