export const CLASSIFICATIONS = {
  brilliant: {
    key: 'brilliant',
    label: 'Brilliant',
    symbol: '!!',
    color: '#26c2a3',
    bg: 'rgba(38, 194, 163, 0.16)',
    border: 'rgba(38, 194, 163, 0.45)',
    text: '#26c2a3',
  },
  great: {
    key: 'great',
    label: 'Great',
    symbol: '!',
    color: '#5b8bb4',
    bg: 'rgba(91, 139, 180, 0.18)',
    border: 'rgba(91, 139, 180, 0.45)',
    text: '#7eb2e0',
  },
  tricky: {
    key: 'tricky',
    label: 'Interesting',
    symbol: '!?',
    color: '#7b61ff',
    bg: 'rgba(123, 97, 255, 0.16)',
    border: 'rgba(123, 97, 255, 0.45)',
    text: '#a795ff',
  },
  best: {
    key: 'best',
    label: 'Best',
    symbol: '★',
    color: '#81b64c',
    bg: 'rgba(129, 182, 76, 0.18)',
    border: 'rgba(129, 182, 76, 0.45)',
    text: '#9ad064',
  },
  excellent: {
    key: 'excellent',
    label: 'Excellent',
    symbol: '✓',
    color: '#81b64c',
    bg: 'rgba(129, 182, 76, 0.14)',
    border: 'rgba(129, 182, 76, 0.35)',
    text: '#a4ce78',
  },
  good: {
    key: 'good',
    label: 'Good',
    symbol: '•',
    color: '#95b776',
    bg: 'rgba(149, 183, 118, 0.12)',
    border: 'rgba(149, 183, 118, 0.3)',
    text: '#b3cb9d',
  },
  forced: {
    key: 'forced',
    label: 'Forced',
    symbol: '→',
    color: '#8ca87d',
    bg: 'rgba(140, 168, 125, 0.14)',
    border: 'rgba(140, 168, 125, 0.38)',
    text: '#a9c19c',
  },
  book: {
    key: 'book',
    label: 'Book',
    symbol: 'B',
    color: '#a88865',
    bg: 'rgba(168, 136, 101, 0.16)',
    border: 'rgba(168, 136, 101, 0.4)',
    text: '#d1b392',
  },
  inaccuracy: {
    key: 'inaccuracy',
    label: 'Inaccuracy',
    symbol: '?!',
    color: '#f7c631',
    bg: 'rgba(247, 198, 49, 0.15)',
    border: 'rgba(247, 198, 49, 0.45)',
    text: '#f7c631',
  },
  mistake: {
    key: 'mistake',
    label: 'Mistake',
    symbol: '?',
    color: '#dd7c2c',
    bg: 'rgba(221, 124, 44, 0.16)',
    border: 'rgba(221, 124, 44, 0.45)',
    text: '#f29d57',
  },
  miss: {
    key: 'miss',
    label: 'Miss',
    symbol: '×',
    color: '#ff7769',
    bg: 'rgba(255, 119, 105, 0.16)',
    border: 'rgba(255, 119, 105, 0.45)',
    text: '#ff968b',
  },
  blunder: {
    key: 'blunder',
    label: 'Blunder',
    symbol: '??',
    color: '#ca3431',
    bg: 'rgba(202, 52, 49, 0.2)',
    border: 'rgba(202, 52, 49, 0.5)',
    text: '#f05a57',
  },
};

export const CLASSIFICATION_ORDER = [
  'brilliant',
  'great',
  'tricky',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

export function cpToBarPercent(cp, mate) {
  if (mate !== null && mate !== undefined) {
    return mate >= 0 ? 100 : 0;
  }
  if (cp === null || cp === undefined) return 50;
  // Smooth sigmoid centered at 0, clamped nicely between 4% and 96%
  const win = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1);
  return Math.max(4, Math.min(96, win));
}

export function formatTimeControl(tc) {
  if (!tc) return '';
  const parts = String(tc).split('+');
  const base = Number(parts[0]);
  const inc = Number(parts[1] || 0);
  if (Number.isNaN(base)) return tc;
  if (base >= 60) {
    const mins = Math.round(base / 60);
    return inc ? `${mins}+${inc}` : `${mins} min`;
  }
  return inc ? `${base}s+${inc}` : `${base}s`;
}

export function formatOpeningName(raw) {
  if (!raw || raw.toLowerCase() === 'undefined' || raw.toLowerCase() === 'unknown opening') {
    return 'Standard Opening';
  }
  return raw
    .replace(/\bKings\b/g, "King's")
    .replace(/\bQueens\b/g, "Queen's")
    .replace(/\bBishops\b/g, "Bishop's")
    .replace(/\bKnights\b/g, "Knight's")
    .replace(/\bPetrovs\b/g, "Petrov's")
    .replace(/\bAlekhines\b/g, "Alekhine's")
    .replace(/\bCaro Kann\b/g, 'Caro-Kann')
    .replace(/\bVan t Kruijs\b/g, "Van 't Kruijs")
    .replace(/\bPonzianis\b/g, "Ponziani's")
    .trim();
}

export function formatRelativeDate(epochSec) {
  if (!epochSec) return '';
  const d = new Date(epochSec * 1000);
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
