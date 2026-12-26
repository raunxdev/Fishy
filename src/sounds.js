const SOUND_FILES = {
  move: '/sounds/move.mp3',
  capture: '/sounds/capture.mp3',
  check: '/sounds/check.mp3',
  castle: '/sounds/castle.mp3',
  promote: '/sounds/promote.mp3',
  end: '/sounds/game-end.mp3',
};

const cache = {};

function getAudio(type) {
  if (typeof window === 'undefined') return null;
  const src = SOUND_FILES[type] || SOUND_FILES.move;
  if (!cache[type]) {
    const a = new Audio(src);
    a.preload = 'auto';
    cache[type] = a;
  }
  return cache[type];
}

export function preloadSounds() {
  Object.keys(SOUND_FILES).forEach((k) => {
    try {
      getAudio(k);
    } catch {
      // ignore
    }
  });
}

export function getMoveSoundType(san = '') {
  if (san.includes('#')) return 'end';
  if (san.includes('+')) return 'check';
  if (san.includes('=')) return 'promote';
  if (san.startsWith('O-O')) return 'castle';
  if (san.includes('x')) return 'capture';
  return 'move';
}

export function playMoveSound(type = 'move', enabled = true) {
  if (!enabled) return;
  try {
    const base = getAudio(type);
    if (!base) return;
    // Clone so rapid arrow-key stepping never cuts off the previous tap
    const clone = base.cloneNode();
    clone.volume = type === 'end' ? 0.65 : 0.75;
    clone.play().catch(() => {});
  } catch {
    // ignore audio autoplay errors
  }
}
