import { useMemo } from 'react';
import { Chess } from 'chess.js';
import { getBoardTheme, getPieceExt } from '../themes.js';

export default function MiniBoard({ pgn, pieceSet = 'fishy', boardTheme = 'green', size = 56, flipped = false }) {
  const theme = getBoardTheme(boardTheme);
  const ext = getPieceExt(pieceSet);

  const squares = useMemo(() => {
    try {
      const ch = new Chess();
      ch.loadPgn(pgn, { strict: false });
      const b = ch.board();
      const out = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const br = flipped ? 7 - r : r;
          const bc = flipped ? 7 - c : c;
          const piece = b[br][bc];
          const isLight = (br + bc) % 2 === 0;
          out.push({
            key: `${r}-${c}`,
            isLight,
            code: piece ? `${piece.color}${piece.type.toUpperCase()}` : null,
          });
        }
      }
      return out;
    } catch {
      return null;
    }
  }, [pgn, flipped]);

  if (!squares) return null;

  return (
    <div
      className="grid grid-cols-8 grid-rows-8 rounded-[3px] overflow-hidden shrink-0 border border-black/30"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {squares.map((sq) => (
        <div
          key={sq.key}
          className="flex items-center justify-center"
          style={{ backgroundColor: sq.isLight ? theme.light : theme.dark }}
        >
          {sq.code && (
            <img
              src={`/pieces/${pieceSet}/${sq.code}.${ext}`}
              alt=""
              loading="lazy"
              draggable={false}
              className="w-[92%] h-[92%] object-contain"
            />
          )}
        </div>
      ))}
    </div>
  );
}
