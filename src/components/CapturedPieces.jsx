import { useMemo } from 'react';
import { getPieceExt } from '../themes.js';

const START_COUNTS = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const ORDER = ['q', 'r', 'b', 'n', 'p'];

function parseMaterial(fen) {
  const counts = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
  };
  if (!fen) return counts;
  const placement = fen.split(' ')[0] || '';
  for (const ch of placement) {
    const lower = ch.toLowerCase();
    if (!(lower in START_COUNTS)) continue;
    if (ch === lower) counts.b[lower] += 1;
    else counts.w[lower] += 1;
  }
  return counts;
}

export function getMaterialSummary(fen) {
  const counts = parseMaterial(fen);
  let whiteScore = 0;
  let blackScore = 0;
  const capturedByWhite = []; // black pieces missing
  const capturedByBlack = []; // white pieces missing

  for (const p of ORDER) {
    whiteScore += counts.w[p] * PIECE_VALUES[p];
    blackScore += counts.b[p] * PIECE_VALUES[p];
    const missingBlack = Math.max(0, START_COUNTS[p] - counts.b[p]);
    const missingWhite = Math.max(0, START_COUNTS[p] - counts.w[p]);
    for (let i = 0; i < missingBlack; i++) capturedByWhite.push(p);
    for (let i = 0; i < missingWhite; i++) capturedByBlack.push(p);
  }

  return {
    w: { captured: capturedByWhite, lead: Math.max(0, whiteScore - blackScore) },
    b: { captured: capturedByBlack, lead: Math.max(0, blackScore - whiteScore) },
  };
}

export default function CapturedPieces({ fen, color, pieceSet = 'fishy' }) {
  const summary = useMemo(() => getMaterialSummary(fen), [fen]);
  const data = summary[color];
  if (!data || (data.captured.length === 0 && data.lead === 0)) return null;

  const oppColor = color === 'w' ? 'b' : 'w';
  const ext = getPieceExt(pieceSet);

  return (
    <div className="inline-flex items-center gap-0.5 min-w-0 overflow-hidden mt-[1px] px-1 py-[1px] rounded-[4px] bg-white/[0.14] border border-white/[0.08]">
      <div className="flex items-center -space-x-[5px]">
        {data.captured.slice(0, 15).map((p, idx) => {
          const code = `${oppColor}${p.toUpperCase()}`;
          return (
            <img
              key={`${code}-${idx}`}
              src={`/pieces/${pieceSet}/${code}.${ext}`}
              alt={code}
              draggable={false}
              className={`w-[14px] h-[14px] sm:w-[16px] sm:h-[16px] object-contain opacity-100 ${
                oppColor === 'b'
                  ? 'drop-shadow-[0_0_2px_rgba(255,255,255,0.75)]'
                  : 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.7)]'
              }`}
            />
          );
        })}
      </div>
      {data.lead > 0 && (
        <span className="ml-1 text-[10.5px] sm:text-[11px] font-bold text-[#f0efe9] tabular-nums leading-none">
          +{data.lead}
        </span>
      )}
    </div>
  );
}
