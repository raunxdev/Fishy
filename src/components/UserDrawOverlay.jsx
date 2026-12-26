import BoardArrowOverlay from './BoardArrowOverlay.jsx';

const COLOR_MAP = {
  green: '#81b64c',
  red: '#eb6150',
  blue: '#48a0eb',
  orange: '#f5a623',
};

export default function UserDrawOverlay({ arrows = [], flipped = false }) {
  if (!arrows.length) return null;
  return (
    <div className="absolute inset-0 w-full h-full pointer-events-none z-15" aria-hidden="true">
      {arrows.map((ar, idx) => (
        <BoardArrowOverlay
          key={`${ar.from}-${ar.to}-${idx}`}
          move={`${ar.from}${ar.to}`}
          flipped={flipped}
          color={COLOR_MAP[ar.color] || COLOR_MAP.green}
          opacity={0.82}
        />
      ))}
    </div>
  );
}
