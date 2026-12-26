export const PIECE_SETS = [
  // Classic & Professional Tournament Sets
  { id: 'fishy', label: 'Fishy', desc: 'Original bold shaded set', ext: 'png' },
  { id: 'minimal', label: 'Minimal', desc: 'Clean geometric bold', ext: 'png' },
  { id: 'neo', label: 'Neo', desc: 'Crisp flat modern compact', ext: 'png' },
  { id: 'compact', label: 'Compact', desc: 'Bold shaded everyday pro', ext: 'png' },
  { id: 'vintage', label: 'Vintage', desc: 'Warm cream & espresso', ext: 'png' },
  { id: 'bold', label: 'Classic Pro', desc: 'Smooth ivory & charcoal', ext: 'png' },
  { id: 'ivory', label: 'Ivory', desc: 'Crisp warm cream outlined', ext: 'png' },
  { id: 'matte', label: 'Tournament', desc: 'Matte Staunton gold rim', ext: 'png' },
  { id: 'artisan', label: 'Artisan', desc: 'Carved alabaster & onyx 3D', ext: 'png' },
  { id: 'sovereign', label: 'Sovereign', desc: 'Sculpted ivory & gold 3D', ext: 'png' },
  { id: 'oak', label: 'Oak 3D', desc: 'Carved maple & walnut', ext: 'png' },
  { id: 'wood', label: 'Wood', desc: 'Illustrated warm oak', ext: 'png' },
  { id: 'marble', label: 'Marble', desc: 'Veined ivory & slate gold', ext: 'png' },
  { id: 'angular', label: 'Angular', desc: 'Geometric 3D', ext: 'png' },
  // Stylized & Fun Sets
  { id: 'royal', label: 'Royal', desc: 'Gold-trimmed luxury', ext: 'png' },
  { id: 'metal', label: 'Metal', desc: 'Brushed steel & gold 3D', ext: 'png' },
  { id: 'crystal', label: 'Crystal', desc: 'Faceted translucent ice', ext: 'png' },
  { id: 'gothic', label: 'Gothic', desc: 'Sculpted stone & ruby', ext: 'png' },
  { id: 'moss', label: 'Forest', desc: 'Mossy stone & vines', ext: 'png' },
  { id: 'cyber', label: 'Cyber', desc: 'Futuristic cyan neon', ext: 'png' },
  { id: 'pixel', label: 'Pixel', desc: 'Crisp 8-bit gold retro', ext: 'png' },
];

export function getPieceExt(setId) {
  return PIECE_SETS.find((s) => s.id === setId)?.ext || 'svg';
}

export const BOARD_THEMES = [
  {
    id: 'green',
    label: 'Green',
    light: '#ebecd0',
    dark: '#739552',
    highlightFrom: 'rgba(246, 246, 105, 0.48)',
    highlightTo: 'rgba(246, 246, 105, 0.65)',
  },
  {
    id: 'slate',
    label: 'Slate',
    light: '#dee3e6',
    dark: '#6b7e8c',
    highlightFrom: 'rgba(130, 195, 230, 0.42)',
    highlightTo: 'rgba(130, 195, 230, 0.58)',
  },
  {
    id: 'wood',
    label: 'Wood',
    light: '#f0d9b5',
    dark: '#b58863',
    highlightFrom: 'rgba(247, 214, 96, 0.46)',
    highlightTo: 'rgba(247, 214, 96, 0.64)',
  },
  {
    id: 'ice',
    label: 'Ice',
    light: '#e8edf2',
    dark: '#4b7399',
    highlightFrom: 'rgba(120, 200, 245, 0.42)',
    highlightTo: 'rgba(120, 200, 245, 0.58)',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    light: '#e6efe8',
    dark: '#2e6f5e',
    highlightFrom: 'rgba(120, 230, 185, 0.42)',
    highlightTo: 'rgba(120, 230, 185, 0.58)',
  },
  {
    id: 'walnut',
    label: 'Walnut',
    light: '#ead9c0',
    dark: '#6e472b',
    highlightFrom: 'rgba(247, 205, 96, 0.44)',
    highlightTo: 'rgba(247, 205, 96, 0.62)',
  },
  {
    id: 'amethyst',
    label: 'Amethyst',
    light: '#ebe6f2',
    dark: '#6a528a',
    highlightFrom: 'rgba(190, 155, 250, 0.42)',
    highlightTo: 'rgba(190, 155, 250, 0.58)',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    light: '#c9cfd6',
    dark: '#424a54',
    highlightFrom: 'rgba(110, 190, 255, 0.4)',
    highlightTo: 'rgba(110, 190, 255, 0.55)',
  },
  {
    id: 'tournament',
    label: 'Tournament',
    light: '#f0f1ee',
    dark: '#5d7b56',
    highlightFrom: 'rgba(246, 246, 105, 0.44)',
    highlightTo: 'rgba(246, 246, 105, 0.6)',
  },
  {
    id: 'coral',
    label: 'Coral',
    light: '#f3e0c9',
    dark: '#b55e43',
    highlightFrom: 'rgba(255, 220, 130, 0.45)',
    highlightTo: 'rgba(255, 220, 130, 0.62)',
  },
  {
    id: 'sand',
    label: 'Sand',
    light: '#f5ecd8',
    dark: '#c2a679',
    highlightFrom: 'rgba(247, 214, 96, 0.44)',
    highlightTo: 'rgba(247, 214, 96, 0.62)',
  },
  {
    id: 'rose',
    label: 'Rose',
    light: '#f4e0e5',
    dark: '#b56e80',
    highlightFrom: 'rgba(255, 195, 210, 0.45)',
    highlightTo: 'rgba(255, 195, 210, 0.62)',
  },
];

export function getBoardTheme(id) {
  return BOARD_THEMES.find((t) => t.id === id) || BOARD_THEMES[0];
}

export const BACKGROUND_THEMES = [
  {
    id: 'glass-king',
    label: 'Smoked Glass',
    desc: 'Dark glass king & knight',
    style: {
      backgroundColor: '#0e1319',
      backgroundImage:
        "linear-gradient(rgba(10, 14, 20, 0.22), rgba(10, 14, 20, 0.30)), url('/backgrounds/glass-king.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/glass-king.jpg')",
  },
  {
    id: 'walnut-study',
    label: 'Walnut Study',
    desc: 'Warm lamplight wooden board',
    style: {
      backgroundColor: '#120f0d',
      backgroundImage:
        "linear-gradient(rgba(12, 9, 7, 0.22), rgba(12, 9, 7, 0.30)), url('/backgrounds/walnut-study.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/walnut-study.jpg')",
  },
  {
    id: 'emerald-fog',
    label: 'Emerald Fog',
    desc: 'Abstract dark glass & emerald glow',
    style: {
      backgroundColor: '#0b1412',
      backgroundImage:
        "linear-gradient(rgba(8, 14, 12, 0.2), rgba(8, 14, 12, 0.28)), url('/backgrounds/emerald-fog.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/emerald-fog.jpg')",
  },
  {
    id: 'marble-hall',
    label: 'Marble Hall',
    desc: 'Moonlit veined marble floor',
    style: {
      backgroundColor: '#0d1218',
      backgroundImage:
        "linear-gradient(rgba(8, 12, 16, 0.22), rgba(8, 12, 16, 0.30)), url('/backgrounds/marble-hall.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/marble-hall.jpg')",
  },
  {
    id: 'dark-forest',
    label: 'Dark Forest',
    desc: 'Misty emerald twilight pines',
    style: {
      backgroundColor: '#0c1411',
      backgroundImage:
        "linear-gradient(rgba(8, 14, 12, 0.22), rgba(8, 14, 12, 0.30)), url('/backgrounds/dark-forest.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/dark-forest.jpg')",
  },
  {
    id: 'night-sky',
    label: 'Night Sky',
    desc: 'Indigo stars & distant peaks',
    style: {
      backgroundColor: '#090b16',
      backgroundImage:
        "linear-gradient(rgba(6, 8, 18, 0.18), rgba(6, 8, 18, 0.26)), url('/backgrounds/night-sky.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/night-sky.jpg')",
  },
  {
    id: 'rainy-window',
    label: 'Rainy Window',
    desc: 'Cozy night rain & bokeh',
    style: {
      backgroundColor: '#0c1218',
      backgroundImage:
        "linear-gradient(rgba(8, 12, 18, 0.22), rgba(8, 12, 18, 0.30)), url('/backgrounds/rainy-window.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/rainy-window.jpg')",
  },
  {
    id: 'noir-desk',
    label: 'Noir Desk',
    desc: 'Vintage notation & dramatic light',
    style: {
      backgroundColor: '#12100e',
      backgroundImage:
        "linear-gradient(rgba(10, 9, 8, 0.22), rgba(10, 9, 8, 0.30)), url('/backgrounds/noir-desk.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/noir-desk.jpg')",
  },
  {
    id: 'golden-endgame',
    label: 'Golden Endgame',
    desc: 'Fallen king & brushed-gold pawn',
    style: {
      backgroundColor: '#110d0a',
      backgroundImage:
        "linear-gradient(rgba(10, 8, 6, 0.20), rgba(10, 8, 6, 0.28)), url('/backgrounds/golden-endgame.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/golden-endgame.jpg')",
  },
  {
    id: 'obsidian-topo',
    label: 'Topographic',
    desc: 'Minimal dark contour lines',
    style: {
      backgroundColor: '#0e1114',
      backgroundImage:
        "linear-gradient(rgba(8, 10, 14, 0.18), rgba(8, 10, 14, 0.26)), url('/backgrounds/obsidian-topo.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/obsidian-topo.jpg')",
  },
  {
    id: 'cyber-horizon',
    label: 'Cyber Horizon',
    desc: 'Glowing cyan perspective grid',
    style: {
      backgroundColor: '#071115',
      backgroundImage:
        "linear-gradient(rgba(5, 12, 16, 0.20), rgba(5, 12, 16, 0.28)), url('/backgrounds/cyber-horizon.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/cyber-horizon.jpg')",
  },
  {
    id: 'crimson-velvet',
    label: 'Crimson Velvet',
    desc: 'Luxury dark wine drapery',
    style: {
      backgroundColor: '#140b0d',
      backgroundImage:
        "linear-gradient(rgba(12, 6, 8, 0.22), rgba(12, 6, 8, 0.30)), url('/backgrounds/crimson-velvet.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/crimson-velvet.jpg')",
  },
  {
    id: 'grand-library',
    label: 'Grand Library',
    desc: 'Warm amber lamp & dark books',
    style: {
      backgroundColor: '#120e0a',
      backgroundImage:
        "linear-gradient(rgba(10, 8, 6, 0.22), rgba(10, 8, 6, 0.30)), url('/backgrounds/grand-library.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/grand-library.jpg')",
  },
  {
    id: 'candlelight-rook',
    label: 'Candlelight Rook',
    desc: 'Stone rook & warm candle',
    style: {
      backgroundColor: '#0e0b09',
      backgroundImage:
        "linear-gradient(rgba(8, 6, 5, 0.18), rgba(8, 6, 5, 0.26)), url('/backgrounds/candlelight-rook.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/candlelight-rook.jpg')",
  },
  {
    id: 'arctic-aurora',
    label: 'Arctic Aurora',
    desc: 'Teal & violet northern lights',
    style: {
      backgroundColor: '#081114',
      backgroundImage:
        "linear-gradient(rgba(6, 10, 14, 0.20), rgba(6, 10, 14, 0.28)), url('/backgrounds/arctic-aurora.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/arctic-aurora.jpg')",
  },
  {
    id: 'bamboo-night',
    label: 'Bamboo Night',
    desc: 'Moonlit jade mist & stalks',
    style: {
      backgroundColor: '#0b1411',
      backgroundImage:
        "linear-gradient(rgba(8, 12, 10, 0.20), rgba(8, 12, 10, 0.28)), url('/backgrounds/bamboo-night.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/bamboo-night.jpg')",
  },
  {
    id: 'ocean-abyss',
    label: 'Ocean Abyss',
    desc: 'Midnight teal sunbeams',
    style: {
      backgroundColor: '#050e14',
      backgroundImage:
        "linear-gradient(rgba(4, 10, 14, 0.18), rgba(4, 10, 14, 0.26)), url('/backgrounds/ocean-abyss.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/ocean-abyss.jpg')",
  },
  {
    id: 'brushed-slate',
    label: 'Brushed Slate',
    desc: 'Dark gunmetal metal sheen',
    style: {
      backgroundColor: '#101316',
      backgroundImage:
        "linear-gradient(rgba(10, 12, 16, 0.18), rgba(10, 12, 16, 0.26)), url('/backgrounds/brushed-slate.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/brushed-slate.jpg')",
  },
  {
    id: 'amethyst-mist',
    label: 'Amethyst Mist',
    desc: 'Smoked purple crystal facets',
    style: {
      backgroundColor: '#0e0914',
      backgroundImage:
        "linear-gradient(rgba(10, 6, 14, 0.20), rgba(10, 6, 14, 0.28)), url('/backgrounds/amethyst-mist.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/amethyst-mist.jpg')",
  },
  {
    id: 'coral-ember',
    label: 'Coral Ember',
    desc: 'Muted sunset glow over water',
    style: {
      backgroundColor: '#110d0f',
      backgroundImage:
        "linear-gradient(rgba(10, 8, 10, 0.18), rgba(10, 8, 10, 0.26)), url('/backgrounds/coral-ember.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    },
    preview: "url('/backgrounds/coral-ember.jpg')",
  },
];

export const ACCENT_COLORS = [
  {
    id: 'green',
    label: 'Green',
    main: '#81b64c',
    light: '#9ad064',
    dark: '#6da33b',
    border: '#4f7a2c',
    logoFilter: 'none',
  },
  {
    id: 'blue',
    label: 'Blue',
    main: '#4b88d6',
    light: '#6ea8f0',
    dark: '#396db3',
    border: '#284f84',
    logoFilter: 'hue-rotate(120deg) saturate(1.05)',
  },
  {
    id: 'purple',
    label: 'Purple',
    main: '#8b6be6',
    light: '#ab92f5',
    dark: '#6e50c4',
    border: '#4d3691',
    logoFilter: 'hue-rotate(168deg) saturate(1.05)',
  },
  {
    id: 'teal',
    label: 'Teal',
    main: '#26b2a6',
    light: '#4ad0c4',
    dark: '#1b8f85',
    border: '#13665f',
    logoFilter: 'hue-rotate(78deg) saturate(1.0)',
  },
  {
    id: 'amber',
    label: 'Amber',
    main: '#e69a28',
    light: '#f7b955',
    dark: '#c47e18',
    border: '#8f5b0f',
    logoFilter: 'hue-rotate(-52deg) saturate(1.15)',
  },
  {
    id: 'rose',
    label: 'Rose',
    main: '#e0586e',
    light: '#f27c8f',
    dark: '#be3f54',
    border: '#8a2b3b',
    logoFilter: 'hue-rotate(245deg) saturate(1.1)',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    main: '#5c6ce0',
    light: '#818ff0',
    dark: '#4452b8',
    border: '#2e3885',
    logoFilter: 'hue-rotate(146deg) saturate(1.05)',
  },
  {
    id: 'sky',
    label: 'Sky',
    main: '#38a3e8',
    light: '#64bcf5',
    dark: '#2582bf',
    border: '#195b87',
    logoFilter: 'hue-rotate(106deg) saturate(1.1)',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    main: '#2cb573',
    light: '#52d496',
    dark: '#1f8f59',
    border: '#14633e',
    logoFilter: 'hue-rotate(50deg) saturate(1.05)',
  },
  {
    id: 'lime',
    label: 'Lime',
    main: '#9dc92e',
    light: '#b9e051',
    dark: '#7da31d',
    border: '#577312',
    logoFilter: 'hue-rotate(-14deg) saturate(1.15)',
  },
  {
    id: 'coral',
    label: 'Coral',
    main: '#e86f51',
    light: '#f59178',
    dark: '#c45437',
    border: '#8c3923',
    logoFilter: 'hue-rotate(-78deg) saturate(1.15)',
  },
  {
    id: 'slate',
    label: 'Slate',
    main: '#8b9cb3',
    light: '#adbbd0',
    dark: '#697a91',
    border: '#495668',
    logoFilter: 'grayscale(0.9) brightness(1.08)',
  },
];

export function getAccentColor(id) {
  return ACCENT_COLORS.find((a) => a.id === id) || ACCENT_COLORS[0];
}

export function getBackgroundStyle(bgId, customDataUrl = null) {
  if (bgId === 'custom' && customDataUrl) {
    return {
      backgroundColor: '#1f2734',
      backgroundImage: `linear-gradient(rgba(18, 24, 34, 0.34), rgba(14, 19, 28, 0.44)), url('${customDataUrl}')`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    };
  }
  return (BACKGROUND_THEMES.find((b) => b.id === bgId) || BACKGROUND_THEMES[0]).style;
}
