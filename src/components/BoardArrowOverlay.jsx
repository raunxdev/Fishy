const FILES = 'abcdefgh';

function squareCenter(square, flipped) {
  const file = FILES.indexOf(square[0]); // 0..7
  const rank = Number(square[1]) - 1; // 0..7
  if (file < 0 || rank < 0 || rank > 7) return null;

  const col = flipped ? 7 - file : file;
  const row = flipped ? rank : 7 - rank;

  return {
    x: (col + 0.5) * 100,
    y: (row + 0.5) * 100,
  };
}

function buildStraightPath(start, end, shaftHalf, headHalf, headLen, startPad, endPad) {
  const vx = end.x - start.x;
  const vy = end.y - start.y;
  const dist = Math.hypot(vx, vy) || 1;
  const ux = vx / dist;
  const uy = vy / dist;
  const px = -uy;
  const py = ux;

  const sx = start.x + ux * startPad;
  const sy = start.y + uy * startPad;
  const tipX = end.x - ux * endPad;
  const tipY = end.y - uy * endPad;
  const bx = tipX - ux * headLen;
  const by = tipY - uy * headLen;

  const pts = [
    [sx + px * shaftHalf, sy + py * shaftHalf],
    [bx + px * shaftHalf, by + py * shaftHalf],
    [bx + px * headHalf, by + py * headHalf],
    [tipX, tipY],
    [bx - px * headHalf, by - py * headHalf],
    [bx - px * shaftHalf, by - py * shaftHalf],
    [sx - px * shaftHalf, sy - py * shaftHalf],
  ];
  return `M ${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L ')} Z`;
}

function buildKnightPath(start, end, shaftHalf, headHalf, headLen, startPad, endPad) {
  // Move along the longer axis first (matches Chess.com knight arrows!)
  const horizFirst = Math.abs(end.x - start.x) > Math.abs(end.y - start.y);
  const elbow = horizFirst ? { x: end.x, y: start.y } : { x: start.x, y: end.y };

  // Unit vectors for leg 1 (start -> elbow) and leg 2 (elbow -> end)
  const v1x = elbow.x - start.x;
  const v1y = elbow.y - start.y;
  const l1 = Math.hypot(v1x, v1y) || 1;
  const u1x = v1x / l1;
  const u1y = v1y / l1;
  const n1x = -u1y;
  const n1y = u1x;

  const v2x = end.x - elbow.x;
  const v2y = end.y - elbow.y;
  const l2 = Math.hypot(v2x, v2y) || 1;
  const u2x = v2x / l2;
  const u2y = v2y / l2;
  const n2x = -u2y;
  const n2y = u2x;

  const sx = start.x + u1x * startPad;
  const sy = start.y + u1y * startPad;
  const tipX = end.x - u2x * endPad;
  const tipY = end.y - u2y * endPad;
  const bx = tipX - u2x * headLen;
  const by = tipY - u2y * headLen;

  // Cross product decides which side of the elbow is outer vs inner
  const cross = u1x * u2y - u1y * u2x;
  const sign = cross > 0 ? 1 : -1; // +1: right turn in screen coords

  // Exact miter corner points (zero overlap, seamless single polygon!)
  const leftCorner = {
    x: elbow.x + n1x * shaftHalf * -sign + n2x * shaftHalf * -sign,
    y: elbow.y + n1y * shaftHalf * -sign + n2y * shaftHalf * -sign,
  };
  const rightCorner = {
    x: elbow.x + n1x * shaftHalf * sign + n2x * shaftHalf * sign,
    y: elbow.y + n1y * shaftHalf * sign + n2y * shaftHalf * sign,
  };

  // Start points ordered: left side, then right side
  const sL = [sx - n1x * shaftHalf * sign, sy - n1y * shaftHalf * sign];
  const sR = [sx + n1x * shaftHalf * sign, sy + n1y * shaftHalf * sign];

  const bL = [bx - n2x * shaftHalf * sign, by - n2y * shaftHalf * sign];
  const bR = [bx + n2x * shaftHalf * sign, by + n2y * shaftHalf * sign];
  const hL = [bx - n2x * headHalf * sign, by - n2y * headHalf * sign];
  const hR = [bx + n2x * headHalf * sign, by + n2y * headHalf * sign];

  const pts = [
    sL,
    [leftCorner.x, leftCorner.y],
    bL,
    hL,
    [tipX, tipY],
    hR,
    bR,
    [rightCorner.x, rightCorner.y],
    sR,
  ];
  return `M ${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L ')} Z`;
}

/**
 * Chess.com-style unified single-polygon arrow overlay (zero double-opacity seam).
 */
export default function BoardArrowOverlay({ move, flipped = false, color = '#81b64c', opacity = 0.82 }) {
  if (!move || move.length < 4) return null;
  const fromSq = move.slice(0, 2);
  const toSq = move.slice(2, 4);
  const start = squareCenter(fromSq, flipped);
  const end = squareCenter(toSq, flipped);
  if (!start || !end) return null;

  const df = Math.abs(FILES.indexOf(toSq[0]) - FILES.indexOf(fromSq[0]));
  const dr = Math.abs(Number(toSq[1]) - Number(fromSq[1]));
  const isKnight = (df === 1 && dr === 2) || (df === 2 && dr === 1);

  const shaftHalf = 10.5;
  const headHalf = 24.5;
  const headLen = 35;
  const startPad = 24;
  const endPad = 12;

  const d = isKnight
    ? buildKnightPath(start, end, shaftHalf, headHalf, headLen, startPad, endPad)
    : buildStraightPath(start, end, shaftHalf, headHalf, headLen, startPad, endPad);

  return (
    <svg
      viewBox="0 0 800 800"
      className="absolute inset-0 w-full h-full pointer-events-none z-10"
      aria-hidden="true"
    >
      <g opacity={opacity}>
        <path d={d} fill={color} />
      </g>
    </svg>
  );
}
