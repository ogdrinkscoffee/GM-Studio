import React from 'react';
import { KingFinialStyle, PieceSetId } from '../../types/chess';
import { crescentPath, star5Path } from './pieceTypes';
import type { BespokePieceArgs } from './bespokeBatch1';

function renderGroundedFinial(
  kingFinial: KingFinialStyle,
  primary: string,
  trim: string,
  stroke: string,
  starCore: string,
  collarTopY = 14.2,
  collarBaseY = 18.6,
  sw = 1.25
): React.ReactNode {
  return (
    <>
      <path
        d={`M21.0 ${kingFinial === 'star' ? collarTopY - 1.2 : collarTopY} H24.0 L23.7 ${collarBaseY} H21.3 Z`}
        fill={trim}
        stroke={stroke}
        strokeWidth={sw}
        strokeLinejoin="round"
      />
      {kingFinial === 'star' ? (
        <g>
          <path d={star5Path(22.5, 9.6, 5.5, 2.35)} fill={primary} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="22.5" cy="9.9" r="1.15" fill={trim} />
        </g>
      ) : kingFinial === 'crescent_star' ? (
        <g>
          <path d={crescentPath(22.5, 11.2, 5.15, 0.85)} fill={primary} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d={star5Path(22.5, 9.1, 2.75, 1.2)} fill={starCore} stroke={stroke} strokeWidth="1.05" strokeLinejoin="round" />
        </g>
      ) : (
        <path d={crescentPath(22.5, 10.6, 5.1, 0.84)} fill={primary} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
      )}
    </>
  );
}

/* =====================================================================
   CARVED (wood) — Turned boxwood & brass vs. hand-stained rosewood/ebony
   ===================================================================== */
function renderCarved({ type, color, kingFinial, uid, className }: BespokePieceArgs): React.ReactNode {
  const isWhite = color === 'w';
  const gId = `crv_${uid}`;
  const fill = `url(#${gId})`;
  const stroke = isWhite
    ? 'var(--carved-piece-stroke-w, #2c1406)'
    : 'var(--carved-piece-stroke-b, #120702)';
  const brass = isWhite
    ? 'var(--carved-piece-brass-w, #b45309)'
    : 'var(--carved-piece-brass-b, #e6c280)';
  const grain = isWhite
    ? 'var(--carved-piece-grain-w, rgba(138,88,58,0.28))'
    : 'var(--carved-piece-grain-b, rgba(230,194,128,0.28))';
  const core = isWhite
    ? 'var(--carved-piece-core-w, #fef3c7)'
    : 'var(--carved-piece-core-b, #fde68a)';
  const sw = isWhite ? 1.5 : 1.45;

  return (
    <svg viewBox="0 0 45 45" className={`chess-piece-svg sig-piece-svg sig-piece-carved ${isWhite ? 'sig-white' : 'sig-black'} ${className} select-none`} style={{ overflow: 'visible' }} aria-hidden="true">
      <defs>
        <linearGradient id={gId} x1="12%" y1="6%" x2="88%" y2="94%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="var(--carved-piece-grad-w-1, #fffef5)" />
              <stop offset="56%" stopColor="var(--carved-piece-grad-w-2, #f3e1bd)" />
              <stop offset="100%" stopColor="var(--carved-piece-grad-w-3, #d4b078)" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="var(--carved-piece-grad-b-1, #6b3818)" />
              <stop offset="50%" stopColor="var(--carved-piece-grad-b-2, #42200c)" />
              <stop offset="100%" stopColor="var(--carved-piece-grad-b-3, #210e04)" />
            </>
          )}
        </linearGradient>
      </defs>

      {type === 'p' && (
        <>
          <circle cx="22.5" cy="12.8" r="5.3" fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M16.2 19.6 C17 17.6 28 17.6 28.8 19.6 L26.6 22.8 C29.8 25.8 31.4 29.8 32 34 H13 C13.6 29.8 15.2 25.8 18.4 22.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M17.2 26.8 Q22.5 25.4 27.8 26.8 M15.6 30.8 Q22.5 29.6 29.4 30.8" fill="none" stroke={grain} strokeWidth="1.25" strokeLinecap="round" />
          <line x1="14.2" y1="33.8" x2="30.8" y2="33.8" stroke={brass} strokeWidth="1.4" />
          <rect x="10.4" y="34" width="24.2" height="4.8" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'r' && (
        <>
          <path d="M11 10.2 H15.8 V14 H19.8 V10.2 H25.2 V14 H29.2 V10.2 H34 V17.4 L30.6 20.6 V34 H14.4 V20.6 L11 17.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="14.6" y1="20.6" x2="30.4" y2="20.6" stroke={brass} strokeWidth="1.5" />
          <path d="M16.4 25.6 Q22.5 24.4 28.6 25.6 M16 30.2 Q22.5 29 29 30.2" fill="none" stroke={grain} strokeWidth="1.2" />
          <rect x="9.8" y="34" width="25.4" height="4.8" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'n' && (
        <>
          <path d="M13.4 34 C14.2 28.2 16.8 24.4 19.6 21.8 C16.8 22.2 14.2 23.2 12 24 C10.2 24.6 8.8 23.6 8.8 22 C8.8 20.2 10 18.6 11.8 17.2 L15.8 13.8 L14.4 10 C14.2 9.2 15 8.8 15.8 9.2 L18.8 10.8 L20.2 7.6 C20.6 7 21.4 7 22 7.8 L24 10.4 C29.8 11.6 33.8 16.4 34 23.8 C34.2 28 33 31.2 32 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M24 13 C28.4 14.6 31 18.6 30.8 25 C30.6 28 29.6 30 28.6 32" fill="none" stroke={brass} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="16.9" cy="15.8" r="1.4" fill={brass} />
          <circle cx="11.5" cy="21.3" r="0.9" fill={stroke} />
          <rect x="9.8" y="34" width="25.4" height="4.8" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'b' && (
        <>
          <circle cx="22.5" cy="8.2" r="2.6" fill={brass} stroke={stroke} strokeWidth="1.2" />
          <path d="M22.5 11.2 C15.2 16 13.4 22.4 15.6 29.2 L13.8 34 H31.2 L29.4 29.2 C31.6 22.4 29.8 16 22.5 11.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="19.2" y1="22.6" x2="26" y2="16" stroke={brass} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M16 30.4 Q22.5 29 29 30.4" fill="none" stroke={grain} strokeWidth="1.25" />
          <rect x="9.8" y="34" width="25.4" height="4.8" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'q' && (
        <>
          <path d="M8.2 14.8 L14 25.4 L16 11.8 L22.5 23.6 L29 11.8 L31 25.4 L36.8 14.8 L32.6 34 H12.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          {[[8.2, 12.6], [16, 9.8], [22.5, 8.2], [29, 9.8], [36.8, 12.6]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="2.1" fill={brass} stroke={stroke} strokeWidth="1.05" />
          ))}
          <path d="M14.2 30.6 Q22.5 28.8 30.8 30.6" fill="none" stroke={brass} strokeWidth="1.5" strokeLinecap="round" />
          <rect x="9.8" y="34" width="25.4" height="4.8" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'k' && (
        <>
          {renderGroundedFinial(kingFinial, brass, brass, stroke, core, 14.2, 18.6, 1.25)}
          <path d="M12.2 34 L9.8 21.8 C9.2 17.4 12.6 14.6 17 15.4 C19.8 16 21.4 17.2 22.5 18.6 C23.6 17.2 25.2 16 28 15.4 C32.4 14.6 35.8 17.4 35.2 21.8 L32.8 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M14.8 27 Q22.5 25 30.2 27" fill="none" stroke={brass} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M14.4 31 H30.6" stroke={grain} strokeWidth="1.3" />
          <rect x="9.8" y="34" width="25.4" height="4.8" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}
    </svg>
  );
}

/* =====================================================================
   GEODE (classic) — Travertine limestone vs. basalt & crystal cabochons
   ===================================================================== */
function renderGeode({ type, color, kingFinial, uid, className }: BespokePieceArgs): React.ReactNode {
  const isWhite = color === 'w';
  const gId = `geo_${uid}`;
  const fill = `url(#${gId})`;
  const stroke = isWhite ? '#292524' : '#93c5fd';
  const gem = isWhite ? '#2563eb' : '#60a5fa';
  const gem2 = isWhite ? '#0d9488' : '#c084fc';
  const core = isWhite ? '#eff6ff' : '#e9d5ff';
  const sw = isWhite ? 1.48 : 1.4;

  return (
    <svg viewBox="0 0 45 45" className={`chess-piece-svg sig-piece-svg sig-piece-geode ${isWhite ? 'sig-white' : 'sig-black'} ${className} select-none`} style={{ overflow: 'visible' }} aria-hidden="true">
      <defs>
        <linearGradient id={gId} x1="12%" y1="6%" x2="88%" y2="94%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#fcfaf4" />
              <stop offset="56%" stopColor="#e7dfd0" />
              <stop offset="100%" stopColor="#b8b0a2" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#525761" />
              <stop offset="52%" stopColor="#32363e" />
              <stop offset="100%" stopColor="#181a1f" />
            </>
          )}
        </linearGradient>
      </defs>

      {type === 'p' && (
        <>
          <polygon points="22.5,7.8 27.6,11.6 26.8,17.4 18.2,17.4 17.4,11.6" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M16.8 19 H28.2 L26.4 22.6 L31.2 33.8 H13.8 L18.6 22.6 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <polygon points="22.5,24.2 24.8,26.8 22.5,29.4 20.2,26.8" fill={gem} stroke={stroke} strokeWidth="0.85" />
          <polygon points="10.8,34 34.2,34 35.6,37 33.6,38.8 11.4,38.8 9.4,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'r' && (
        <>
          <path d="M11 10.2 H15.8 V14 H19.8 V10.2 H25.2 V14 H29.2 V10.2 H34 V17.4 L30.6 20.6 V33.8 H14.4 V20.6 L11 17.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <polygon points="22.5,22 25.8,26.6 22.5,31 19.2,26.6" fill={gem2} stroke={stroke} strokeWidth="0.9" />
          <polygon points="10,34 35,34 36.2,37 34.2,38.8 10.8,38.8 8.8,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'n' && (
        <>
          <path d="M13.2 33.8 L16.8 23.6 L10.2 24 L8.6 21.2 L12.4 16 L16.4 13.6 L15 9.6 L19.2 11 L21 7.6 L24.2 10.6 C30 11.6 33.8 16.4 34 23.8 L31.8 33.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="16.9" cy="15.8" r="1.4" fill={gem} />
          <circle cx="11.5" cy="21.1" r="0.9" fill={stroke} />
          <path d="M24.6 13 L30.2 17.8 L30.6 28.4" fill="none" stroke={gem2} strokeWidth="1.5" strokeLinecap="round" />
          <polygon points="10,34 35,34 36.2,37 34.2,38.8 10.8,38.8 8.8,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'b' && (
        <>
          <polygon points="22.5,5.4 25.4,8.6 22.5,11.6 19.6,8.6" fill={gem2} stroke={stroke} strokeWidth="1.1" />
          <path d="M22.5 11.4 L30.4 19.8 L29.2 29 L31.2 33.8 H13.8 L15.8 29 L14.6 19.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <polygon points="22.5,19.4 25.2,23.2 22.5,27 19.8,23.2" fill={gem} stroke={stroke} strokeWidth="0.9" />
          <polygon points="10,34 35,34 36.2,37 34.2,38.8 10.8,38.8 8.8,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'q' && (
        <>
          <path d="M8.2 14.8 L14 25.4 L16.2 11.8 L22.5 23.4 L28.8 11.8 L31 25.4 L36.8 14.8 L32.6 33.8 H12.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          {[[8.2, 12.2], [16.2, 9.6], [22.5, 8], [28.8, 9.6], [36.8, 12.2]].map(([x, y], i) => (
            <polygon key={`${x}-${y}`} points={`${x},${y - 2.3} ${x + 2.1},${y} ${x},${y + 2.3} ${x - 2.1},${y}`} fill={i % 2 === 0 ? gem : gem2} stroke={stroke} strokeWidth="1" />
          ))}
          <polygon points="10,34 35,34 36.2,37 34.2,38.8 10.8,38.8 8.8,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'k' && (
        <>
          {renderGroundedFinial(kingFinial, gem, gem2, stroke, core, 14.2, 18.6, 1.2)}
          <path d="M12.2 33.8 L9.6 21.8 L14 15.2 L18.6 15.6 L22.5 18.6 L26.4 15.6 L31 15.2 L35.4 21.8 L32.8 33.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <polygon points="22.5,21.2 26,25.6 22.5,30 19,25.6" fill={gem} stroke={stroke} strokeWidth="1.05" />
          <polygon points="10,34 35,34 36.2,37 34.2,38.8 10.8,38.8 8.8,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}

/* =====================================================================
   HAIRLINE (minimal) — Bauhaus architectural alabaster vs. matte graphite
   ===================================================================== */
function renderHairline({ type, color, kingFinial, uid, className }: BespokePieceArgs): React.ReactNode {
  const isWhite = color === 'w';
  const gId = `hrl_${uid}`;
  const fill = `url(#${gId})`;
  const stroke = isWhite
    ? 'var(--hairline-stroke-w, #1e293b)'
    : 'var(--hairline-stroke-b, #0f172a)';
  const cut = isWhite
    ? 'var(--hairline-cut-w, #64748b)'
    : 'var(--hairline-cut-b, #e2e8f0)';
  const core = isWhite
    ? 'var(--hairline-core-w, #f8fafc)'
    : 'var(--hairline-core-b, #cbd5e1)';
  const sw = 1.22;

  return (
    <svg viewBox="0 0 45 45" className={`chess-piece-svg sig-piece-svg sig-piece-hairline ${isWhite ? 'sig-white' : 'sig-black'} ${className} select-none`} style={{ overflow: 'visible' }} aria-hidden="true">
      <defs>
        <linearGradient id={gId} x1="0%" y1="0%" x2="0%" y2="100%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#f1f1ee" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#1e293b" />
            </>
          )}
        </linearGradient>
      </defs>

      {type === 'p' && (
        <>
          <circle cx="22.5" cy="13" r="4.8" fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M16 34.4 L20 20 H25 L29 34.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="12" y1="36.8" x2="33" y2="36.8" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {type === 'r' && (
        <>
          <path d="M12.5 11 H16.5 V14.6 H20.5 V11 H24.5 V14.6 H28.5 V11 H32.5 V17.2 H29.5 V34.4 H15.5 V17.2 H12.5 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="15.5" y1="20.2" x2="29.5" y2="20.2" stroke={cut} strokeWidth="1" />
          <line x1="11.5" y1="36.8" x2="33.5" y2="36.8" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {type === 'n' && (
        <>
          <path d="M14.2 34.4 L18.2 22.8 L11.4 23.6 C9.8 23.8 9.2 22.4 9.8 21 L14.4 14.8 L16.2 9.4 L19.4 11.2 L21.4 8 L24 11 C29.2 12.2 32.8 16.8 33 24 L31.2 34.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="17.2" cy="15.6" r="1.35" fill={isWhite ? stroke : cut} />
          <circle cx="11.8" cy="21.0" r="0.85" fill={isWhite ? stroke : cut} />
          <line x1="11.5" y1="36.8" x2="33.5" y2="36.8" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {type === 'b' && (
        <>
          <circle cx="22.5" cy="8.4" r="2.2" fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M22.5 11.2 C16 16.4 14.2 23 15.8 29.8 L14.6 34.4 H30.4 L29.2 29.8 C30.8 23 29 16.4 22.5 11.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="19.8" y1="22.4" x2="25.8" y2="16.4" stroke={cut} strokeWidth="1.25" strokeLinecap="round" />
          <line x1="11.5" y1="36.8" x2="33.5" y2="36.8" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {type === 'q' && (
        <>
          <path d="M9.6 14.8 L14.6 25.8 L16.8 12.2 L22.5 23.8 L28.2 12.2 L30.4 25.8 L35.4 14.8 L31.8 34.4 H13.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          {[[9.6, 12.6], [16.8, 10], [22.5, 8.6], [28.2, 10], [35.4, 12.6]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="1.9" fill={fill} stroke={stroke} strokeWidth={sw} />
          ))}
          <line x1="11.5" y1="36.8" x2="33.5" y2="36.8" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {type === 'k' && (
        <>
          {renderGroundedFinial(kingFinial, fill, cut, stroke, core, 14.2, 18.6, 1.15)}
          <path d="M13.2 34.4 L10.6 22 C10 17.6 13.4 15 17.4 15.6 C19.8 16 21.4 17.2 22.5 18.6 C23.6 17.2 25.2 16 27.6 15.6 C31.6 15 35 17.6 34.4 22 L31.8 34.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="15.2" y1="28.2" x2="29.8" y2="28.2" stroke={cut} strokeWidth="1.1" />
          <line x1="11.5" y1="36.8" x2="33.5" y2="36.8" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export function renderBespokeBatch4(
  set: PieceSetId,
  args: BespokePieceArgs
): React.ReactNode | null {
  switch (set) {
    case 'wood':
      return renderCarved(args);
    case 'classic':
      return renderGeode(args);
    case 'minimal':
      return renderHairline(args);
    default:
      return null;
  }
}
