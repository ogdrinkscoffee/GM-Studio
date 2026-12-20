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
  sw = 1.2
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
   CITADEL (gothic) — Bone-marble vs. blackened obsidian & blood-red steel
   ===================================================================== */
function renderGothic({ type, color, kingFinial, uid, className }: BespokePieceArgs): React.ReactNode {
  const isWhite = color === 'w';
  const gId = `gth_${uid}`;
  const fill = `url(#${gId})`;
  const stroke = isWhite ? '#1e293b' : '#a1a1aa';
  const crimson = isWhite ? '#be123c' : '#e11d48';
  const trim = isWhite ? '#64748b' : '#fda4af';
  const core = isWhite ? '#fff1f2' : '#fb7185';
  const sw = isWhite ? 1.5 : 1.4;

  return (
    <svg viewBox="0 0 45 45" className={`chess-piece-svg sig-piece-svg sig-piece-gothic ${isWhite ? 'sig-white' : 'sig-black'} ${className} select-none`} style={{ overflow: 'visible' }} aria-hidden="true">
      <defs>
        <linearGradient id={gId} x1="12%" y1="6%" x2="88%" y2="94%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="56%" stopColor="#e2e8f0" />
              <stop offset="100%" stopColor="#94a3b8" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#3f3f46" />
              <stop offset="52%" stopColor="#1e1e24" />
              <stop offset="100%" stopColor="#0b0b0e" />
            </>
          )}
        </linearGradient>
      </defs>

      {type === 'p' && (
        <>
          <polygon points="22.5,7.4 27.2,13 22.5,18.8 17.8,13" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M16.8 19.6 H28.2 L26.6 22.4 L31.2 34 H13.8 L18.4 22.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M22.5 22 L24 27.6 L22.5 31 L21 27.6 Z" fill={crimson} />
          <path d="M10.4 34 H34.6 L33.2 38.8 H11.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'r' && (
        <>
          <path d="M10.6 9.6 L13.4 7.4 L16 9.6 V13.8 H19.8 V9.6 L22.5 7.4 L25.2 9.6 V13.8 H29 V9.6 L31.6 7.4 L34.4 9.6 V17.2 L30.8 20.6 V34 H14.2 V20.6 L10.6 17.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M20.2 34 V26.2 Q22.5 21.8 24.8 26.2 V34" fill={isWhite ? '#1e293b' : '#09090b'} stroke={crimson} strokeWidth="1.2" />
          <line x1="14.2" y1="19.6" x2="30.8" y2="19.6" stroke={crimson} strokeWidth="1.4" />
          <path d="M9.8 34 H35.2 L33.8 38.8 H11.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'n' && (
        <>
          <path d="M13 34 L16.2 24.4 L10.4 24.2 L8.2 21.2 L12.2 15.8 L16.2 13 L14.4 8.2 L18.6 10.2 L21 6.8 L24 10.4 C29.8 11.4 33.8 16.4 34 24 L31.8 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="16.9" cy="15.8" r="1.4" fill={crimson} />
          <circle cx="11.4" cy="21.0" r="0.9" fill={stroke} />
          <path d="M24.6 13 L30.2 17.6 L30.8 27.6 L28.4 31.8" fill="none" stroke={crimson} strokeWidth="1.65" strokeLinecap="round" />
          <path d="M9.8 34 H35.2 L33.8 38.8 H11.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'b' && (
        <>
          <polygon points="22.5,5.2 25.2,9.2 22.5,11.6 19.8,9.2" fill={crimson} stroke={stroke} strokeWidth="1.15" />
          <path d="M22.5 11.4 C15.2 16.8 13.6 23.2 15.6 29.4 L13.8 34 H31.2 L29.4 29.4 C31.4 23.2 29.8 16.8 22.5 11.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="19.0" y1="23.4" x2="25.4" y2="17.0" stroke={crimson} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M9.8 34 H35.2 L33.8 38.8 H11.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'q' && (
        <>
          <path d="M7.8 13.2 L13.6 25 L16 10.6 L22.5 23 L29 10.6 L31.4 25 L37.2 13.2 L32.8 34 H12.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          {[[7.8, 11.4], [16, 8.8], [22.5, 7], [29, 8.8], [37.2, 11.4]].map(([x, y]) => (
            <polygon key={`${x}-${y}`} points={`${x},${y - 2.6} ${x + 1.8},${y} ${x},${y + 2} ${x - 1.8},${y}`} fill={crimson} stroke={stroke} strokeWidth="0.95" />
          ))}
          <path d="M14.2 30.6 H30.8" stroke={trim} strokeWidth="1.45" />
          <path d="M9.8 34 H35.2 L33.8 38.8 H11.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'k' && (
        <>
          {renderGroundedFinial(kingFinial, crimson, trim, stroke, core, 14.2, 18.6, 1.2)}
          <path d="M12.2 34 L9.6 21.8 L13.6 14.6 L18.4 15.6 L22.5 18.6 L26.6 15.6 L31.4 14.6 L35.4 21.8 L32.8 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M19.8 34 V26.8 Q22.5 22.8 25.2 26.8 V34" fill={isWhite ? '#1e293b' : '#09090b'} stroke={crimson} strokeWidth="1.25" />
          <line x1="14.2" y1="21.4" x2="30.8" y2="21.4" stroke={trim} strokeWidth="1.3" opacity="0.85" />
          <path d="M9.8 34 H35.2 L33.8 38.8 H11.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}

/* =====================================================================
   RUBY — Faceted rose-pearl crystal vs. deep garnet cut-gemstone
   ===================================================================== */
function renderRuby({ type, color, kingFinial, uid, className }: BespokePieceArgs): React.ReactNode {
  const isWhite = color === 'w';
  const gId = `rby_${uid}`;
  const fill = `url(#${gId})`;
  const stroke = isWhite ? '#4c0519' : '#f0c265';
  const gold = isWhite ? '#d97706' : '#f5d07a';
  const facet = isWhite ? 'rgba(255,255,255,0.68)' : 'rgba(253,164,175,0.42)';
  const gem = isWhite ? '#be123c' : '#fb7185';
  const core = isWhite ? '#fff1f2' : '#ffe4e6';
  const sw = isWhite ? 1.45 : 1.38;

  return (
    <svg viewBox="0 0 45 45" className={`chess-piece-svg sig-piece-svg sig-piece-ruby ${isWhite ? 'sig-white' : 'sig-black'} ${className} select-none`} style={{ overflow: 'visible' }} aria-hidden="true">
      <defs>
        <linearGradient id={gId} x1="12%" y1="6%" x2="88%" y2="94%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#fffafa" />
              <stop offset="56%" stopColor="#fce7f3" />
              <stop offset="100%" stopColor="#fda4af" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#9f1239" />
              <stop offset="50%" stopColor="#5c0a21" />
              <stop offset="100%" stopColor="#28030e" />
            </>
          )}
        </linearGradient>
      </defs>

      {type === 'p' && (
        <>
          <polygon points="22.5,7.8 27.6,11.6 26.2,17.2 18.8,17.2 17.4,11.6" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <polygon points="22.5,9.6 25.4,12.2 22.5,15 19.6,12.2" fill={facet} />
          <path d="M16.8 18.8 H28.2 L26.2 22.2 L31.4 33.8 H13.6 L18.8 22.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="22.5" y1="20" x2="22.5" y2="33.4" stroke={facet} strokeWidth="1.2" />
          <polygon points="11,34 34,34 35.4,37 33.4,38.8 11.6,38.8 9.6,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'r' && (
        <>
          <path d="M11 10.4 H15.8 V14.2 H20 V10.4 H25 V14.2 H29.2 V10.4 H34 V17.4 L30.6 20.6 V33.8 H14.4 V20.6 L11 17.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <polygon points="22.5,21.6 26.4,26.8 22.5,31.4 18.6,26.8" fill={gem} stroke={gold} strokeWidth="1.05" />
          <path d="M15 20.6 L22.5 23 L30 20.6" fill="none" stroke={facet} strokeWidth="1.1" />
          <polygon points="10.2,34 34.8,34 36.2,37 34.2,38.8 10.8,38.8 8.8,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'n' && (
        <>
          <path d="M13.2 33.8 L16.8 23.6 L10.2 24 L8.6 21.2 L12.4 16 L16.4 13.6 L15 9.4 L19.2 11 L21 7.6 L24.2 10.6 C30 11.6 33.8 16.4 34 23.8 L31.8 33.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <polygon points="19.8,14.2 22.8,13.6 24.4,19.4 20.0,21.0" fill={facet} opacity="0.52" />
          <path d="M24.8 13 L30.4 17.6 L30.8 28.4" fill="none" stroke={gold} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="16.9" cy="15.8" r="1.4" fill={gem} />
          <circle cx="11.5" cy="21.1" r="0.9" fill={stroke} />
          <polygon points="10.2,34 34.8,34 36.2,37 34.2,38.8 10.8,38.8 8.8,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'b' && (
        <>
          <polygon points="22.5,5.4 25.4,8.6 22.5,11.6 19.6,8.6" fill={gem} stroke={gold} strokeWidth="1.1" />
          <path d="M22.5 11.6 L30.4 19.8 L29.2 29 L31.2 33.8 H13.8 L15.8 29 L14.6 19.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M22.5 12 L22.5 33.4 M15.2 20.4 L29.8 20.4" stroke={facet} strokeWidth="1.15" />
          <line x1="18.8" y1="22.8" x2="25.8" y2="15.8" stroke={gold} strokeWidth="1.8" strokeLinecap="round" />
          <polygon points="10.2,34 34.8,34 36.2,37 34.2,38.8 10.8,38.8 8.8,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'q' && (
        <>
          <path d="M8.2 14.8 L14 25.4 L16.2 11.8 L22.5 23.4 L28.8 11.8 L31 25.4 L36.8 14.8 L32.6 33.8 H12.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          {[[8.2, 12.2], [16.2, 9.6], [22.5, 8], [28.8, 9.6], [36.8, 12.2]].map(([x, y]) => (
            <polygon key={`${x}-${y}`} points={`${x},${y - 2.3} ${x + 2.1},${y} ${x},${y + 2.3} ${x - 2.1},${y}`} fill={gem} stroke={gold} strokeWidth="1" />
          ))}
          <path d="M14.4 29.8 L22.5 26.8 L30.6 29.8" fill="none" stroke={facet} strokeWidth="1.35" />
          <polygon points="10,34 35,34 36.2,37 34.4,38.8 10.6,38.8 8.8,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'k' && (
        <>
          {renderGroundedFinial(kingFinial, gold, gem, stroke, core, 14.2, 18.6, 1.2)}
          <path d="M12.2 33.8 L9.6 21.8 L14.2 15.2 L18.6 15.6 L22.5 18.6 L26.4 15.6 L30.8 15.2 L35.4 21.8 L32.8 33.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <polygon points="22.5,20.8 26.4,25.2 22.5,29.6 18.6,25.2" fill={gem} stroke={gold} strokeWidth="1.15" />
          <path d="M14.4 30.8 H30.6" stroke={gold} strokeWidth="1.5" />
          <polygon points="10,34 35,34 36.2,37 34.4,38.8 10.6,38.8 8.8,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}

/* =====================================================================
   JADE (emerald_gem) — Luminous cream nephrite vs. deep imperial emerald
   ===================================================================== */
function renderJade({ type, color, kingFinial, uid, className }: BespokePieceArgs): React.ReactNode {
  const isWhite = color === 'w';
  const gId = `jad_${uid}`;
  const fill = `url(#${gId})`;
  const stroke = isWhite ? '#064e3b' : '#dfbc65';
  const gold = isWhite ? '#ca8a04' : '#f3d78a';
  const gem = isWhite ? '#10b981' : '#34d399';
  const core = isWhite ? '#ecfdf5' : '#d1fae5';
  const sw = isWhite ? 1.45 : 1.38;

  return (
    <svg viewBox="0 0 45 45" className={`chess-piece-svg sig-piece-svg sig-piece-jade ${isWhite ? 'sig-white' : 'sig-black'} ${className} select-none`} style={{ overflow: 'visible' }} aria-hidden="true">
      <defs>
        <linearGradient id={gId} x1="14%" y1="6%" x2="86%" y2="94%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#f8fffc" />
              <stop offset="56%" stopColor="#d1fae5" />
              <stop offset="100%" stopColor="#6ee7b7" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#0f766e" />
              <stop offset="50%" stopColor="#065f46" />
              <stop offset="100%" stopColor="#022c22" />
            </>
          )}
        </linearGradient>
      </defs>

      {type === 'p' && (
        <>
          <circle cx="22.5" cy="12.8" r="5.3" fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M16.4 19.6 C18 17.6 27 17.6 28.6 19.6 C27.2 22.8 30.2 28.2 31.6 34 H13.4 C14.8 28.2 17.8 22.8 16.4 19.6 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="22.5" cy="25.2" r="2.2" fill={gem} stroke={gold} strokeWidth="0.95" />
          <rect x="10.8" y="34" width="23.4" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'r' && (
        <>
          <path d="M10.4 11.4 Q22.5 8.2 34.6 11.4 L32.8 15.8 H12.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M14.4 15.8 H30.6 V34 H14.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="22.5" cy="24.4" r="3.4" fill="none" stroke={gold} strokeWidth="1.5" />
          <circle cx="22.5" cy="24.4" r="1.4" fill={gem} />
          <rect x="10" y="34" width="25" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'n' && (
        <>
          <path d="M13.4 34 C14.2 28 16.8 24.4 19.6 21.8 C16.4 22.4 13.6 23.4 11.6 24 C9.6 24.6 8.6 23.4 8.8 21.6 C9.2 19.6 11 17.8 13.4 16 L16.2 13.6 L14.8 9.8 C15 9 16 8.8 16.8 9.4 L19.2 11 L20.8 7.6 C21.2 7 22.2 7.2 22.6 8 L24.2 10.6 C30 11.8 34 16.4 34 23.8 C34 28 32.8 31.2 31.8 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M24 13 C28.2 14.8 30.8 18.8 30.6 25 C30.4 27.6 29.4 30 28.4 31.8" fill="none" stroke={gold} strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="16.9" cy="15.8" r="1.4" fill={gold} />
          <circle cx="11.5" cy="21.3" r="0.9" fill={stroke} />
          <rect x="10" y="34" width="25" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'b' && (
        <>
          <circle cx="22.5" cy="8.2" r="2.7" fill={gold} stroke={stroke} strokeWidth="1.2" />
          <path d="M22.5 11.2 C15.2 16 13.4 22.4 15.6 29.2 L13.8 34 H31.2 L29.4 29.2 C31.6 22.4 29.8 16 22.5 11.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="22.5" cy="22.4" r="3.2" fill="none" stroke={gold} strokeWidth="1.4" />
          <circle cx="22.5" cy="22.4" r="1.3" fill={gem} />
          <rect x="10" y="34" width="25" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'q' && (
        <>
          <path d="M8.4 15.6 C11 21 12.6 24 14.2 25.8 L16.2 11.8 L22.5 23.6 L28.8 11.8 L30.8 25.8 C32.4 24 34 21 36.6 15.6 L32.6 34 H12.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          {[[8.4, 13.2], [16.2, 9.8], [22.5, 8.2], [28.8, 9.8], [36.6, 13.2]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" fill={gold} stroke={stroke} strokeWidth="1.1" />
          ))}
          <path d="M14.4 30.4 Q22.5 27.6 30.6 30.4" fill="none" stroke={gold} strokeWidth="1.6" strokeLinecap="round" />
          <rect x="10" y="34" width="25" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'k' && (
        <>
          {renderGroundedFinial(kingFinial, gold, gem, stroke, core, 14.2, 18.6, 1.2)}
          <path d="M12.4 34 L9.8 22 C9.2 17.4 12.6 14.6 17 15.4 C19.8 16 21.4 17.2 22.5 18.6 C23.6 17.2 25.2 16 28 15.4 C32.4 14.6 35.8 17.4 35.2 22 L32.6 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="22.5" cy="24.2" r="3.4" fill="none" stroke={gold} strokeWidth="1.5" />
          <circle cx="22.5" cy="24.2" r="1.4" fill={gem} />
          <rect x="10" y="34" width="25" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}
    </svg>
  );
}

/* =====================================================================
   PRISM (glass) — Frosted quartz optical glass vs. smoked sapphire crystal
   ===================================================================== */
function renderPrism({ type, color, kingFinial, uid, className }: BespokePieceArgs): React.ReactNode {
  const isWhite = color === 'w';
  const gId = `prs_${uid}`;
  const fill = `url(#${gId})`;
  const stroke = isWhite ? '#0c4a6e' : '#bae6fd';
  const ice = isWhite ? '#38bdf8' : '#7dd3fc';
  const spec = isWhite ? 'rgba(255,255,255,0.88)' : 'rgba(224,242,254,0.48)';
  const core = isWhite ? '#ffffff' : '#e0f2fe';
  const sw = isWhite ? 1.42 : 1.35;

  return (
    <svg viewBox="0 0 45 45" className={`chess-piece-svg sig-piece-svg sig-piece-prism ${isWhite ? 'sig-white' : 'sig-black'} ${className} select-none`} style={{ overflow: 'visible' }} aria-hidden="true">
      <defs>
        <linearGradient id={gId} x1="12%" y1="6%" x2="88%" y2="94%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
              <stop offset="52%" stopColor="#e0f2fe" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.82" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#475569" stopOpacity="0.94" />
              <stop offset="50%" stopColor="#1e293b" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0.96" />
            </>
          )}
        </linearGradient>
      </defs>

      {type === 'p' && (
        <>
          <circle cx="22.5" cy="12.8" r="5.2" fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M19.8 10.2 A3.6 3.6 0 0 1 24.4 9.6" fill="none" stroke={spec} strokeWidth="1.35" strokeLinecap="round" />
          <path d="M16.6 19.8 C17.8 17.8 27.2 17.8 28.4 19.8 L31.2 34 H13.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M18.6 22.8 L16.2 31.4" stroke={spec} strokeWidth="1.35" strokeLinecap="round" />
          <rect x="10.8" y="34" width="23.4" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'r' && (
        <>
          <path d="M11 10.2 H15.8 V14 H20 V10.2 H25 V14 H29.2 V10.2 H34 V17.4 L30.6 20.4 V34 H14.4 V20.4 L11 17.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M17.2 21.6 V32 M14.4 20.4 H30.6" stroke={spec} strokeWidth="1.3" strokeLinecap="round" />
          <rect x="10" y="34" width="25" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'n' && (
        <>
          <path d="M13.4 34 C14.2 28.2 16.8 24.4 19.6 21.8 C16.6 22.4 13.8 23.4 11.8 24 C9.8 24.6 8.8 23.4 9 21.8 C9.2 19.8 10.8 18 13 16.2 L16.2 13.6 L14.8 9.8 C15 9 16 8.8 16.8 9.4 L19.2 11 L20.8 7.6 C21.2 7 22.2 7.2 22.6 8 L24.2 10.6 C30 11.8 33.8 16.4 34 23.8 C34.2 28 33 31.2 32 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M23.8 13.2 C28.2 14.8 30.8 19 30.6 25" fill="none" stroke={spec} strokeWidth="1.65" strokeLinecap="round" />
          <circle cx="16.9" cy="15.8" r="1.4" fill={ice} />
          <circle cx="11.5" cy="21.3" r="0.9" fill={stroke} />
          <rect x="10" y="34" width="25" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'b' && (
        <>
          <polygon points="22.5,5.4 25.4,8.6 22.5,11.6 19.6,8.6" fill={ice} stroke={stroke} strokeWidth="1.15" />
          <path d="M22.5 11.4 C15.2 16.2 13.4 22.6 15.6 29.2 L13.8 34 H31.2 L29.4 29.2 C31.6 22.6 29.8 16.2 22.5 11.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M18.6 25.2 L22.5 14.4 L20.4 31" fill="none" stroke={spec} strokeWidth="1.3" strokeLinecap="round" />
          <line x1="19.2" y1="22.4" x2="26" y2="15.8" stroke={ice} strokeWidth="1.8" strokeLinecap="round" />
          <rect x="10" y="34" width="25" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'q' && (
        <>
          <path d="M8.2 14.8 L14 25.4 L16.2 11.8 L22.5 23.6 L28.8 11.8 L31 25.4 L36.8 14.8 L32.6 34 H12.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          {[[8.2, 12.2], [16.2, 9.6], [22.5, 8], [28.8, 9.6], [36.8, 12.2]].map(([x, y]) => (
            <polygon key={`${x}-${y}`} points={`${x},${y - 2.3} ${x + 2.1},${y} ${x},${y + 2.3} ${x - 2.1},${y}`} fill={core} stroke={stroke} strokeWidth="1" />
          ))}
          <path d="M14.4 30.6 H30.6" stroke={spec} strokeWidth="1.5" strokeLinecap="round" />
          <rect x="10" y="34" width="25" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'k' && (
        <>
          {renderGroundedFinial(kingFinial, core, ice, stroke, ice, 14.2, 18.6, 1.2)}
          <path d="M12.2 34 L9.6 21.8 C9 17.4 12.6 14.6 17 15.4 C19.8 16 21.4 17.2 22.5 18.6 C23.6 17.2 25.2 16 28 15.4 C32.4 14.6 36 17.4 35.4 21.8 L32.8 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M15.4 20.6 L14 29.8" stroke={spec} strokeWidth="1.4" strokeLinecap="round" />
          <line x1="14.2" y1="27.8" x2="30.8" y2="27.8" stroke={ice} strokeWidth="1.5" strokeLinecap="round" />
          <rect x="10" y="34" width="25" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}
    </svg>
  );
}

export function renderBespokeBatch2(
  set: PieceSetId,
  args: BespokePieceArgs
): React.ReactNode | null {
  switch (set) {
    case 'gothic':
      return renderGothic(args);
    case 'ruby':
      return renderRuby(args);
    case 'emerald_gem':
      return renderJade(args);
    case 'glass':
      return renderPrism(args);
    default:
      return null;
  }
}
