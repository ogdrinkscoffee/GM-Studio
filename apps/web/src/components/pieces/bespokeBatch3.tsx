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
   ARENA (neo) — Crisp FIDE tournament satin ivory vs. obsidian emerald
   ===================================================================== */
function renderArena({ type, color, kingFinial, uid, className }: BespokePieceArgs): React.ReactNode {
  const isWhite = color === 'w';
  const gId = `arn_${uid}`;
  const fill = `url(#${gId})`;
  const stroke = isWhite ? 'var(--arena-stroke-w, #1e2920)' : 'var(--arena-stroke-b, #0b130e)';
  const trim = isWhite ? 'var(--arena-trim-w, #316b47)' : 'var(--arena-trim-b, #4ade80)';
  const sheen = isWhite ? '#ffffff' : 'rgba(226,232,240,0.34)';
  const core = isWhite ? 'var(--arena-core-w, #f0fdf4)' : 'var(--arena-core-b, #bbf7d0)';
  const sw = isWhite ? 1.5 : 1.45;

  return (
    <svg viewBox="0 0 45 45" className={`chess-piece-svg sig-piece-svg sig-piece-arena ${isWhite ? 'sig-white' : 'sig-black'} ${className} select-none`} style={{ overflow: 'visible' }} aria-hidden="true">
      <defs>
        <linearGradient id={gId} x1="12%" y1="6%" x2="88%" y2="94%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#fffdf7" />
              <stop offset="56%" stopColor="#f3ede0" />
              <stop offset="100%" stopColor="#d9ccb3" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#3c4240" />
              <stop offset="52%" stopColor="#222624" />
              <stop offset="100%" stopColor="#101311" />
            </>
          )}
        </linearGradient>
      </defs>

      {type === 'p' && (
        <>
          <circle cx="22.5" cy="13" r="5.2" fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M16.2 19.8 C16.8 17.8 28.2 17.8 28.8 19.8 L26.6 22.8 C29.8 25.8 31.4 29.8 32 34 H13 C13.6 29.8 15.2 25.8 18.4 22.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="14.6" y1="31.4" x2="30.4" y2="31.4" stroke={trim} strokeWidth="1.5" strokeLinecap="round" />
          <rect x="10.8" y="34" width="23.4" height="4.6" rx="2.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'r' && (
        <>
          <path d="M11 10 H15.8 V13.8 H19.8 V10 H25.2 V13.8 H29.2 V10 H34 V17.2 L30.6 20.2 V34 H14.4 V20.2 L11 17.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="14.4" y1="20.2" x2="30.6" y2="20.2" stroke={trim} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="14.4" y1="31.2" x2="30.6" y2="31.2" stroke={trim} strokeWidth="1.5" strokeLinecap="round" />
          <rect x="10" y="34" width="25" height="4.6" rx="2.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'n' && (
        <>
          <path d="M13.4 34 C14.2 28.4 16.8 24.6 19.6 22 C16.8 22.4 14.2 23.4 12 24.2 C10.2 24.8 8.8 23.8 8.8 22.2 C8.8 20.4 10 18.8 11.8 17.4 L15.8 14 L14.4 10.2 C14.2 9.4 15 9 15.8 9.4 L18.8 11 L20.2 7.8 C20.6 7.2 21.4 7.2 22 8 L24 10.6 C29.6 11.8 33.8 16.6 34 23.8 C34.2 28 33 31.2 32 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M24 13 C28.4 14.6 31 18.6 30.8 24.8" fill="none" stroke={sheen} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="16.9" cy="15.8" r="1.4" fill={trim} />
          <circle cx="11.5" cy="21.4" r="0.9" fill={stroke} />
          <line x1="14" y1="31.6" x2="31" y2="31.6" stroke={trim} strokeWidth="1.5" strokeLinecap="round" />
          <rect x="10" y="34" width="25" height="4.6" rx="2.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'b' && (
        <>
          <circle cx="22.5" cy="8.2" r="2.6" fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M22.5 11.2 C15.4 16 13.6 22.4 15.6 29.2 L13.8 34 H31.2 L29.4 29.2 C31.4 22.4 29.6 16 22.5 11.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="19.2" y1="22.6" x2="26.2" y2="16.2" stroke={trim} strokeWidth="1.9" strokeLinecap="round" />
          <line x1="14.4" y1="31.2" x2="30.6" y2="31.2" stroke={trim} strokeWidth="1.5" strokeLinecap="round" />
          <rect x="10" y="34" width="25" height="4.6" rx="2.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'q' && (
        <>
          <path d="M8.2 14.8 L14 25.8 L16.2 12 L22.5 24 L28.8 12 L31 25.8 L36.8 14.8 L32.6 34 H12.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          {[[8.2, 12.6], [16.2, 9.8], [22.5, 8.4], [28.8, 9.8], [36.8, 12.6]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" fill={trim} stroke={stroke} strokeWidth="1.15" />
          ))}
          <line x1="13.8" y1="31" x2="31.2" y2="31" stroke={trim} strokeWidth="1.55" strokeLinecap="round" />
          <rect x="9.8" y="34" width="25.4" height="4.6" rx="2.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'k' && (
        <>
          {renderGroundedFinial(kingFinial, fill, trim, stroke, core, 14.2, 18.6, 1.3)}
          <path d="M12.4 34 L9.8 21.8 C9.2 17.6 12.6 14.8 17 15.6 C19.6 16 21.4 17.2 22.5 18.6 C23.6 17.2 25.4 16 28 15.6 C32.4 14.8 35.8 17.6 35.2 21.8 L32.6 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="14.6" y1="27.4" x2="30.4" y2="27.4" stroke={trim} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="13.6" y1="31.2" x2="31.4" y2="31.2" stroke={sheen} strokeWidth="1.25" strokeLinecap="round" />
          <rect x="9.8" y="34" width="25.4" height="4.6" rx="2.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}
    </svg>
  );
}

/* =====================================================================
   BULKHEAD (metal) — Machined titanium vs. gunmetal hazard plate
   ===================================================================== */
function renderBulkhead({ type, color, kingFinial, uid, className }: BespokePieceArgs): React.ReactNode {
  const isWhite = color === 'w';
  const gId = `blk_${uid}`;
  const fill = `url(#${gId})`;
  const stroke = isWhite ? '#1e293b' : '#cbd5e1';
  const hazard = '#facc15';
  const rivet = isWhite ? '#475569' : '#94a3b8';
  const core = isWhite ? '#f8fafc' : '#fde047';
  const sw = isWhite ? 1.55 : 1.4;

  return (
    <svg viewBox="0 0 45 45" className={`chess-piece-svg sig-piece-svg sig-piece-bulkhead ${isWhite ? 'sig-white' : 'sig-black'} ${className} select-none`} style={{ overflow: 'visible' }} aria-hidden="true">
      <defs>
        <linearGradient id={gId} x1="10%" y1="6%" x2="90%" y2="94%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="52%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#94a3b8" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#475569" />
              <stop offset="52%" stopColor="#262d38" />
              <stop offset="100%" stopColor="#11151b" />
            </>
          )}
        </linearGradient>
      </defs>

      {type === 'p' && (
        <>
          <polygon points="18.2,8.4 26.8,8.4 28.4,13.6 26.2,17.8 18.8,17.8 16.6,13.6" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M16.4 19.2 H28.6 L27 22.8 L31.2 33.8 H13.8 L18 22.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="15.8" y1="30.8" x2="29.2" y2="30.8" stroke={hazard} strokeWidth="2.1" />
          <circle cx="22.5" cy="13.2" r="1.4" fill={rivet} />
          <rect x="10.2" y="34" width="24.6" height="4.8" rx="1.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'r' && (
        <>
          <path d="M10.4 10 H15.6 V14 H19.6 V10 H25.4 V14 H29.4 V10 H34.6 V17.6 L30.8 20.6 V33.8 H14.2 V20.6 L10.4 17.6 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <rect x="15.6" y="23.2" width="13.8" height="3.2" fill={hazard} stroke={stroke} strokeWidth="0.95" />
          <circle cx="16.6" cy="17.2" r="1" fill={rivet} />
          <circle cx="28.4" cy="17.2" r="1" fill={rivet} />
          <rect x="9.6" y="34" width="25.8" height="4.8" rx="1.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'n' && (
        <>
          <path d="M13 33.8 L16.2 23.6 L10 24.4 L8.4 20.8 L12.4 15.6 L16.4 13 L15 9 L19.6 10.6 L21.4 7.6 L24.4 10.6 C30.2 11.8 34 16.6 34.2 24 L32 33.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="16.9" cy="15.8" r="1.4" fill={hazard} />
          <circle cx="11.4" cy="20.9" r="0.9" fill={stroke} />
          <circle cx="26" cy="16.8" r="1.2" fill={rivet} />
          <circle cx="27.4" cy="24.2" r="1.2" fill={rivet} />
          <rect x="9.6" y="34" width="25.8" height="4.8" rx="1.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'b' && (
        <>
          <polygon points="19.6,5.8 25.4,5.8 25.4,11 19.6,11" fill={hazard} stroke={stroke} strokeWidth="1.2" />
          <path d="M22.5 11.4 L30.6 19.8 L29.2 28.8 L31.2 33.8 H13.8 L15.8 28.8 L14.4 19.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="18.8" y1="22.8" x2="26.2" y2="15.8" stroke={hazard} strokeWidth="2.1" />
          <circle cx="17.8" cy="29.6" r="1.1" fill={rivet} />
          <circle cx="27.2" cy="29.6" r="1.1" fill={rivet} />
          <rect x="9.6" y="34" width="25.8" height="4.8" rx="1.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'q' && (
        <>
          <path d="M8.4 14.8 L14 25 L16.2 11.8 L22.5 23 L28.8 11.8 L31 25 L36.6 14.8 L32.6 33.8 H12.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          {[[8.4, 12.6], [16.2, 9.8], [22.5, 8.2], [28.8, 9.8], [36.6, 12.6]].map(([x, y]) => (
            <rect key={`${x}-${y}`} x={x - 2} y={y - 2} width="4" height="4" rx="0.6" fill={hazard} stroke={stroke} strokeWidth="1.05" />
          ))}
          <line x1="14.2" y1="30.2" x2="30.8" y2="30.2" stroke={hazard} strokeWidth="2.1" />
          <rect x="9.6" y="34" width="25.8" height="4.8" rx="1.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'k' && (
        <>
          {renderGroundedFinial(kingFinial, hazard, rivet, stroke, core, 14.2, 18.6, 1.25)}
          <path d="M12.2 33.8 L9.6 21.8 L13.8 15.4 L18.6 15.8 L22.5 18.6 L26.4 15.8 L31.2 15.4 L35.4 21.8 L32.8 33.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <rect x="14.4" y="26.4" width="16.2" height="3.2" fill={hazard} stroke={stroke} strokeWidth="0.95" />
          <circle cx="15.8" cy="21" r="1.15" fill={rivet} />
          <circle cx="29.2" cy="21" r="1.15" fill={rivet} />
          <rect x="9.6" y="34" width="25.8" height="4.8" rx="1.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}
    </svg>
  );
}

/* =====================================================================
   VENOM (monochrome_bold) — Bone-lime vs. abyssal plum-violet toxic cuts
   ===================================================================== */
function renderVenom({ type, color, kingFinial, uid, className }: BespokePieceArgs): React.ReactNode {
  const isWhite = color === 'w';
  const gId = `vnm_${uid}`;
  const fill = `url(#${gId})`;
  const stroke = isWhite ? '#1a0b2e' : '#a3e635';
  const acid = isWhite ? '#65a30d' : '#bef264';
  const mag = isWhite ? '#a21caf' : '#e879f9';
  const core = isWhite ? '#f7fee7' : '#d9f99d';
  const sw = isWhite ? 1.5 : 1.4;

  return (
    <svg viewBox="0 0 45 45" className={`chess-piece-svg sig-piece-svg sig-piece-venom ${isWhite ? 'sig-white' : 'sig-black'} ${className} select-none`} style={{ overflow: 'visible' }} aria-hidden="true">
      <defs>
        <linearGradient id={gId} x1="12%" y1="6%" x2="88%" y2="94%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#f7fee7" />
              <stop offset="56%" stopColor="#d9f99d" />
              <stop offset="100%" stopColor="#84cc16" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#581c87" />
              <stop offset="50%" stopColor="#2e1065" />
              <stop offset="100%" stopColor="#120524" />
            </>
          )}
        </linearGradient>
      </defs>

      {type === 'p' && (
        <>
          <polygon points="22.5,7.4 27.6,12.8 25.4,18.2 19.6,18.2 17.4,12.8" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M16.2 19.6 H28.8 L26.2 22.8 L31.6 34 H13.4 L18.8 22.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <polygon points="22.5,22.2 24.4,26.8 22.5,31.2 20.6,26.8" fill={mag} />
          <polygon points="10.4,34 34.6,34 36,37.2 33.8,38.8 11.2,38.8 9,37.2" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'r' && (
        <>
          <path d="M10.4 8.6 L14.8 12.2 V14.2 H19.2 V8.6 L22.5 11.6 L25.8 8.6 V14.2 H30.2 V12.2 L34.6 8.6 V17.4 L30.8 20.8 L31.6 34 H13.4 L14.2 20.8 L10.4 17.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <polygon points="22.5,21.4 25.8,26.8 22.5,31.6 19.2,26.8" fill={mag} stroke={stroke} strokeWidth="0.95" />
          <polygon points="9.8,34 35.2,34 36.4,37.2 34.2,38.8 10.8,38.8 8.6,37.2" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'n' && (
        <>
          <path d="M12.8 34 L16.4 23.4 L9.6 24.2 L8.2 20.6 L12.4 15.2 L16.6 12.6 L14.2 7.8 L19.2 10.2 L21.4 6.6 L24.6 10.4 C30.4 11.8 34 16.6 34.2 24 L32 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="16.9" cy="15.8" r="1.4" fill={mag} />
          <circle cx="11.4" cy="20.9" r="0.9" fill={stroke} />
          <path d="M24.6 13 L30.4 17.6 L30.8 28.4" fill="none" stroke={acid} strokeWidth="1.65" strokeLinecap="round" />
          <polygon points="9.8,34 35.2,34 36.4,37.2 34.2,38.8 10.8,38.8 8.6,37.2" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'b' && (
        <>
          <polygon points="22.5,5 25.8,8.6 22.5,11.6 19.2,8.6" fill={mag} stroke={stroke} strokeWidth="1.15" />
          <path d="M22.5 11.4 L30.8 19.8 L29 29 L31.6 34 H13.4 L16 29 L14.2 19.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M18.6 22.8 L26.2 15.8" stroke={mag} strokeWidth="2" strokeLinecap="round" />
          <line x1="15.8" y1="29.6" x2="29.2" y2="29.6" stroke={acid} strokeWidth="1.5" />
          <polygon points="9.8,34 35.2,34 36.4,37.2 34.2,38.8 10.8,38.8 8.6,37.2" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'q' && (
        <>
          <path d="M7.6 12.6 L13.8 24.8 L15.8 10.2 L22.5 22.8 L29.2 10.2 L31.2 24.8 L37.4 12.6 L32.8 34 H12.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          {[[7.6, 10.8], [15.8, 8.2], [22.5, 6.8], [29.2, 8.2], [37.4, 10.8]].map(([x, y], i) => (
            <polygon key={`${x}-${y}`} points={`${x},${y - 2.6} ${x + 2},${y} ${x},${y + 2} ${x - 2},${y}`} fill={i % 2 === 0 ? mag : acid} stroke={stroke} strokeWidth="1" />
          ))}
          <polygon points="9.8,34 35.2,34 36.4,37.2 34.2,38.8 10.8,38.8 8.6,37.2" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'k' && (
        <>
          {renderGroundedFinial(kingFinial, acid, mag, stroke, core, 14.2, 18.6, 1.25)}
          <path d="M12.2 34 L9.4 21.8 L13.6 14.6 L18.4 15.8 L22.5 18.6 L26.6 15.8 L31.4 14.6 L35.6 21.8 L32.8 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <polygon points="22.5,21.2 26,25.6 22.5,30 19,25.6" fill={mag} stroke={stroke} strokeWidth="1" />
          <polygon points="9.8,34 35.2,34 36.4,37.2 34.2,38.8 10.8,38.8 8.6,37.2" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}

/* =====================================================================
   ARCADE (retro) — Crisp 8-bit pixel sprites (crispEdges grid)
   ===================================================================== */
const PIXEL_SPRITES: Record<'p' | 'r' | 'n' | 'b' | 'q' | 'k', string[]> = {
  p: [
    '                ',
    '                ',
    '      OOOO      ',
    '     OFHFHO     ',
    '     OFFFFO     ',
    '     OFSFFO     ',
    '      OOOO      ',
    '     OFFFSO     ',
    '      OSSO      ',
    '     OFFFFO     ',
    '    OFFFFFSO    ',
    '    OAAFFSAO    ',
    '   OFFFFFFFSO   ',
    '   OSSSSSSSSO   ',
    '   OOOOOOOOOO   ',
    '                '
  ],
  r: [
    '                ',
    '  OO  OOOO  OO  ',
    '  OFO OFFO OFO  ',
    '  OFOOFFFFOOFO  ',
    '  OFFFFHFFFFSO  ',
    '   OAAAAAAAAO   ',
    '   OFFFFFFFSO   ',
    '    OFFAAFFO    ',
    '    OFFAAFFO    ',
    '    OFFFFFSO    ',
    '    OFFFFFSO    ',
    '   OAAAAAAAAO   ',
    '  OFFFFFFFFFSO  ',
    '  OSSSSSSSSSSO  ',
    '  OOOOOOOOOOOO  ',
    '                '
  ],
  n: [
    '                ',
    '      OOO OO    ',
    '     OFOOOFO    ',
    '    OFHFFFFO    ',
    '   OFFAFFFFSO   ',
    '  OFFFFFFFFSO   ',
    '  OFSFOOFFFSO   ',
    '   OOO OFFFSO   ',
    '      OFFFFSO   ',
    '     OFFFFFSO   ',
    '    OFFFFFFSO   ',
    '   OAAAAAAAAO   ',
    '  OFFFFFFFFFSO  ',
    '  OSSSSSSSSSSO  ',
    '  OOOOOOOOOOOO  ',
    '                '
  ],
  b: [
    '                ',
    '       OO       ',
    '      OAAO      ',
    '       OO       ',
    '     OOFFOO     ',
    '    OFHFFSAO    ',
    '    OFFFAFFO    ',
    '    OFFAFFSO    ',
    '     OFFFFO     ',
    '     OAAFFO     ',
    '    OFFFFFSO    ',
    '   OAAAAAAAAO   ',
    '  OFFFFFFFFFSO  ',
    '  OSSSSSSSSSSO  ',
    '  OOOOOOOOOOOO  ',
    '                '
  ],
  q: [
    '                ',
    '  O   O  O   O  ',
    ' OAO OAO AO OAO ',
    ' OAO OFO OF OAO ',
    ' OFOOFFOOFFOOFO ',
    ' OFFFFHFFFFFFSO ',
    '  OFFFFFFFFFFO  ',
    '  OFSFFFFFFSFO  ',
    '   OFFFFFFFFO   ',
    '   OAAAAAAAAO   ',
    '   OFFFFFFFSO   ',
    '   OAAAAAAAAO   ',
    '  OFFFFFFFFFSO  ',
    '  OSSSSSSSSSSO  ',
    '  OOOOOOOOOOOO  ',
    '                '
  ],
  k: [
    '                ',
    '      O  O      ',
    '     OAAAAO     ',
    '       AA       ',
    '   OOO AA OOO   ',
    '  OFHFOOOOFHFO  ',
    '  OFFFFAAFFFSO  ',
    '  OFFSFFFFSFFO  ',
    '   OFFFFFFFFO   ',
    '   OAAAAAAAAO   ',
    '   OFFFFFFFSO   ',
    '   OAAAAAAAAO   ',
    '  OFFFFFFFFFSO  ',
    '  OSSSSSSSSSSO  ',
    '  OOOOOOOOOOOO  ',
    '                '
  ]
};

function renderArcade({ type, color, kingFinial, className }: BespokePieceArgs): React.ReactNode {
  const isWhite = color === 'w';
  const rows =
    type === 'p' || type === 'r' || type === 'n' || type === 'b' || type === 'q' || type === 'k'
      ? PIXEL_SPRITES[type]
      : null;
  if (!rows) return null;

  const palette: Record<string, string> = isWhite
    ? {
        O: '#1a0c38',
        F: '#fde047',
        H: '#fef9c3',
        S: '#ca8a04',
        A: '#ef4444'
      }
    : {
        O: '#facc15',
        F: '#6d28d9',
        H: '#a78bfa',
        S: '#3b0764',
        A: '#38bdf8'
      };

  // Honor King emblem choice on the top crown rows for Arcade pixel King
  const effectiveRows =
    type === 'k'
      ? kingFinial === 'star'
        ? [
            '       AA       ',
            '      AAAA      ',
            '    AAAAAAAA    ',
            '      AAAA      ',
            ...rows.slice(4)
          ]
        : kingFinial === 'crescent_star'
        ? [
            '       HH       ',
            '     O AA O     ',
            '     OAAAAO     ',
            '       OO       ',
            ...rows.slice(4)
          ]
        : rows
      : rows;

  const rects: React.ReactNode[] = [];
  const scale = 2.6;
  const ox = (45 - 16 * scale) / 2;
  const oy = (45 - 16 * scale) / 2;

  effectiveRows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      const fill = palette[ch];
      if (fill) {
        rects.push(
          <rect
            key={`${x}-${y}`}
            x={(ox + x * scale).toFixed(2)}
            y={(oy + y * scale).toFixed(2)}
            width={scale.toFixed(2)}
            height={scale.toFixed(2)}
            fill={fill}
          />
        );
      }
    }
  });

  return (
    <svg
      viewBox="0 0 45 45"
      shapeRendering="crispEdges"
      className={`chess-piece-svg sig-piece-svg sig-piece-arcade ${isWhite ? 'sig-white' : 'sig-black'} ${className} select-none`}
      style={{ overflow: 'visible' }}
      aria-hidden="true"
    >
      {rects}
    </svg>
  );
}

export function renderBespokeBatch3(
  set: PieceSetId,
  args: BespokePieceArgs
): React.ReactNode | null {
  switch (set) {
    case 'neo':
      return renderArena(args);
    case 'metal':
      return renderBulkhead(args);
    case 'monochrome_bold':
      return renderVenom(args);
    case 'retro':
      return renderArcade(args);
    default:
      return null;
  }
}
