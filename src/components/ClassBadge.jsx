import { CLASSIFICATIONS } from '../constants.js';

const EXTRA_COLORS = {
  tricky: { label: 'Interesting', color: '#7b61ff' },
  forced: { label: 'Forced', color: '#8ca87d' },
};

const CUSTOM_PNG = new Set([
  'brilliant',
  'great',
  'tricky',
  'forced',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
]);

/**
 * Custom original circular move classification badges (public/badges-fishy/*.png)
 * with clean vector fallbacks for Forced and Interesting.
 */
export default function ClassBadge({ type, size = 22, className = '' }) {
  const meta = CLASSIFICATIONS[type] || EXTRA_COLORS[type];
  if (!meta) return null;

  const isOffsetBadge = type === 'great' || type === 'brilliant';

  if (CUSTOM_PNG.has(type)) {
    return (
      <div
        className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
        style={{ width: size, height: size }}
        title={meta.label}
        aria-label={meta.label}
      >
        {isOffsetBadge && (
          <div
            className="absolute inset-0 rounded-full"
            style={{
              backgroundColor: 'rgba(120, 120, 120, 0.5)',
              transform: 'translate(2%, 5%)',
            }}
          />
        )}
        <img
          src={`/badges-fishy/${type}.png`}
          alt={meta.label}
          draggable={false}
          className="relative w-full h-full object-contain block"
        />
      </div>
    );
  }

  // Vector fallback for Forced / Interesting
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      className={`shrink-0 select-none block ${className}`}
      aria-label={meta.label}
    >
      <circle cx="18" cy="18" r="16" fill={meta.color} />
      {type === 'forced' && (
        <path
          d="M11.6 18h12.2m-4.8-5.4l5.6 5.4-5.6 5.4"
          fill="none"
          stroke="#ffffff"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {type === 'tricky' && (
        <g fill="#ffffff">
          <rect x="10.2" y="8.4" width="4.2" height="11.9" rx="2.1" />
          <circle cx="12.3" cy="24.2" r="2.3" />
          <path d="M18.1 12.7c0-2.55 2-4.25 4.65-4.25 2.55 0 4.5 1.55 4.5 4 0 2.1-1.2 3.2-2.65 4-1 .55-1.35 1.12-1.35 2.1v.75h-3.45v-1c0-1.9.78-3.1 2.3-3.9 1-.55 1.45-1.12 1.45-1.98 0-.88-.65-1.45-1.55-1.45-1 0-1.65.65-1.65 1.68H18.1z" />
          <circle cx="21.55" cy="24.2" r="2.3" />
        </g>
      )}
    </svg>
  );
}
