import React from 'react';
import { KingFinialStyle, PieceColor, PieceSetId, PieceType } from '../../types/chess';
import { crescentPath, star5Path } from './pieceTypes';

export interface BespokePieceArgs {
  type: PieceType;
  color: PieceColor;
  kingFinial: KingFinialStyle;
  uid: string;
  className: string;
}

function renderGroundedFinial(
  kingFinial: KingFinialStyle,
  gold: string,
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
          <path d={star5Path(22.5, 9.6, 5.5, 2.35)} fill={gold} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="22.5" cy="9.9" r="1.15" fill={trim} />
        </g>
      ) : kingFinial === 'crescent_star' ? (
        <g>
          <path d={crescentPath(22.5, 11.2, 5.15, 0.85)} fill={gold} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d={star5Path(22.5, 9.1, 2.75, 1.2)} fill={starCore} stroke={stroke} strokeWidth="1.05" strokeLinejoin="round" />
        </g>
      ) : (
        <path d={crescentPath(22.5, 10.6, 5.1, 0.84)} fill={gold} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
      )}
    </>
  );
}

/* =====================================================================
   CYBER — Angular chamfered PCB armor, cyan chrome vs. carbon magenta
   ===================================================================== */
function renderCyber({ type, color, kingFinial, uid, className }: BespokePieceArgs): React.ReactNode {
  const isWhite = color === 'w';
  const gId = `cyb_${uid}`;
  const fill = `url(#${gId})`;
  const stroke = isWhite ? '#082f49' : '#22d3ee';
  const trim = isWhite ? '#0ea5e9' : '#f43f5e';
  const accent = isWhite ? '#38bdf8' : '#fb7185';
  const core = isWhite ? '#ffffff' : '#67e8f9';
  const sw = isWhite ? 1.5 : 1.4;

  return (
    <svg viewBox="0 0 45 45" className={`chess-piece-svg sig-piece-svg sig-piece-cyber ${isWhite ? 'sig-white' : 'sig-black'} ${className} select-none`} style={{ overflow: 'visible' }} aria-hidden="true">
      <defs>
        <linearGradient id={gId} x1="10%" y1="6%" x2="90%" y2="94%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#f0f9ff" />
              <stop offset="52%" stopColor="#bae6fd" />
              <stop offset="100%" stopColor="#38bdf8" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#312e81" />
              <stop offset="50%" stopColor="#171235" />
              <stop offset="100%" stopColor="#09071a" />
            </>
          )}
        </linearGradient>
      </defs>

      {type === 'p' && (
        <>
          <polygon points="22.5,8.2 27.6,11.6 27.6,16.4 22.5,19.4 17.4,16.4 17.4,11.6" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M17.2 20.6 H27.8 L26.2 24 L31.2 33.8 H13.8 L18.8 24 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="22.5" y1="22" x2="22.5" y2="30.8" stroke={trim} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="22.5" cy="13.8" r="1.4" fill={accent} />
          <polygon points="11,34 34,34 35.6,36.8 33.6,38.8 11.4,38.8 9.4,36.8" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="14.5" y1="32" x2="30.5" y2="32" stroke={accent} strokeWidth="1.4" />
        </>
      )}

      {type === 'r' && (
        <>
          <path d="M11 10.5 H16 V14.2 H19.5 V10.5 H25.5 V14.2 H29 V10.5 H34 V17.5 L30.8 20.8 V33.8 H14.2 V20.8 L11 17.5 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M15.5 23 H29.5 M18 26.5 H27 M22.5 20.8 V33.8" stroke={trim} strokeWidth="1.25" opacity="0.9" />
          <rect x="20.4" y="23.8" width="4.2" height="5.2" rx="0.8" fill={accent} stroke={stroke} strokeWidth="0.95" />
          <polygon points="10,34 35,34 36.2,37 34.4,39 10.6,39 8.8,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'n' && (
        <>
          <path d="M13 33.8 L16.4 23.2 L10.2 24.4 L8.4 21 L12.2 16 L16.4 13.6 L15 9.6 L19.6 10.8 L21.4 7.6 L24.6 10.6 C30.4 11.8 34.2 16.8 34.4 23.8 L32.2 33.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="16.9" cy="15.8" r="1.4" fill={accent} />
          <circle cx="11.4" cy="21.0" r="0.9" fill={stroke} />
          <path d="M24.8 13 L30.6 17.4 L31.2 27.6 L28.4 31.6" fill="none" stroke={accent} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="16.5" y1="27.2" x2="26.5" y2="27.2" stroke={trim} strokeWidth="1.2" opacity="0.8" />
          <polygon points="10,34 35,34 36.2,37 34.4,39 10.6,39 8.8,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'b' && (
        <>
          <polygon points="22.5,5.2 25.4,8.4 22.5,11.6 19.6,8.4" fill={accent} stroke={stroke} strokeWidth="1.25" />
          <path d="M22.5 11.6 L30.4 19.8 L29.2 28.4 L31.2 33.8 H13.8 L15.8 28.4 L14.6 19.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M19.2 22.8 L25.8 16.2" stroke={trim} strokeWidth="2" strokeLinecap="round" />
          <path d="M17.5 28 H27.5" stroke={accent} strokeWidth="1.35" />
          <polygon points="10.2,34 34.8,34 36,37 34.2,39 10.8,39 9,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'q' && (
        <>
          <path d="M8.6 15.2 L14.2 24.4 L16.2 12 L22.5 22.8 L28.8 12 L30.8 24.4 L36.4 15.2 L32.6 33.8 H12.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          {[[8.6, 12.6], [16.2, 9.8], [22.5, 8.2], [28.8, 9.8], [36.4, 12.6]].map(([x, y]) => (
            <polygon key={`${x}-${y}`} points={`${x},${y - 2.3} ${x + 2.2},${y} ${x},${y + 2.3} ${x - 2.2},${y}`} fill={accent} stroke={stroke} strokeWidth="1.05" />
          ))}
          <path d="M14.8 28.4 H30.2 M22.5 22.8 V31.2" stroke={trim} strokeWidth="1.45" />
          <polygon points="10,34 35,34 36.2,37 34.4,39 10.6,39 8.8,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'k' && (
        <>
          {renderGroundedFinial(kingFinial, accent, trim, stroke, core, 14.4, 18.6, 1.25)}
          <path d="M12.4 33.8 L9.6 21.8 L13.8 15.6 L18.6 15.8 L22.5 18.6 L26.4 15.8 L31.2 15.6 L35.4 21.8 L32.6 33.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M14.4 24.2 H30.6 M15.6 28.8 H29.4" stroke={trim} strokeWidth="1.5" />
          <polygon points="22.5,21.6 25.2,24.2 22.5,26.8 19.8,24.2" fill={accent} stroke={stroke} strokeWidth="0.9" />
          <polygon points="10,34 35,34 36.2,37 34.4,39 10.6,39 8.8,37" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}

/* =====================================================================
   CELESTIAL — Graceful moon-gold alabaster vs. cosmic starlight indigo
   ===================================================================== */
function renderCelestial({ type, color, kingFinial, uid, className }: BespokePieceArgs): React.ReactNode {
  const isWhite = color === 'w';
  const gId = `cel_${uid}`;
  const fill = `url(#${gId})`;
  const stroke = isWhite ? '#451a03' : '#fde68a';
  const gold = isWhite ? '#f59e0b' : '#fde68a';
  const trim = isWhite ? '#d97706' : '#c4b5fd';
  const starCore = isWhite ? '#fffbeb' : '#ffffff';
  const sw = isWhite ? 1.45 : 1.38;

  return (
    <svg viewBox="0 0 45 45" className={`chess-piece-svg sig-piece-svg sig-piece-celestial ${isWhite ? 'sig-white' : 'sig-black'} ${className} select-none`} style={{ overflow: 'visible' }} aria-hidden="true">
      <defs>
        <linearGradient id={gId} x1="14%" y1="6%" x2="86%" y2="94%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#fffdf5" />
              <stop offset="56%" stopColor="#fef3c7" />
              <stop offset="100%" stopColor="#f59e0b" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#5b4bd6" />
              <stop offset="52%" stopColor="#2e2070" />
              <stop offset="100%" stopColor="#120c36" />
            </>
          )}
        </linearGradient>
      </defs>

      {type === 'p' && (
        <>
          <circle cx="22.5" cy="12.4" r="5.1" fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M22.5 9.2 L23.5 11.4 L25.7 12.4 L23.5 13.4 L22.5 15.6 L21.5 13.4 L19.3 12.4 L21.5 11.4 Z" fill={gold} opacity="0.88" />
          <path d="M16.4 19.6 C18 17.6 27 17.6 28.6 19.6 C27.2 22 29.8 27.8 31.8 34 H13.2 C15.2 27.8 17.8 22 16.4 19.6 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M15 31.6 Q22.5 29.2 30 31.6" fill="none" stroke={trim} strokeWidth="1.5" strokeLinecap="round" />
          <rect x="11" y="34" width="23" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'r' && (
        <>
          <path d="M11.6 10.6 H16 V14 H19.8 V10.6 H25.2 V14 H29 V10.6 H33.4 V17.2 C31.4 19.2 30.2 20.6 30.2 22.8 L31.2 34 H13.8 L14.8 22.8 C14.8 20.6 13.6 19.2 11.6 17.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M19.8 34 V26.8 Q22.5 22.6 25.2 26.8 V34" fill={isWhite ? '#78350f' : '#120c36'} stroke={gold} strokeWidth="1.15" />
          <circle cx="22.5" cy="20.4" r="1.8" fill={gold} />
          <line x1="14.2" y1="18.2" x2="30.8" y2="18.2" stroke={trim} strokeWidth="1.4" />
          <rect x="10.2" y="34" width="24.6" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'n' && (
        <>
          <path d="M13.6 34 C14.4 27.6 17 24.4 19.8 21.8 C16.6 22.4 13.6 23.6 11.8 24 C9.6 24.4 8.6 23 8.8 21.4 C9.1 19.6 10.8 18 12.8 16.4 L16 13.6 L14.8 9.8 C15 9 16 8.8 16.8 9.4 L19.4 11 L20.8 7.6 C21.2 7 22.2 7.2 22.6 8 L24.2 10.8 C30 11.8 34 16.4 34 23.6 C34 28 32.8 31.2 31.8 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M24.2 13 C28.6 14.8 31.2 19 30.8 25 C30.6 27.8 29.6 30.2 28.4 32" fill="none" stroke={gold} strokeWidth="1.65" strokeLinecap="round" />
          <circle cx="16.9" cy="15.8" r="1.4" fill={gold} />
          <circle cx="11.4" cy="21.3" r="0.9" fill={stroke} />
          <rect x="10.2" y="34" width="24.6" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'b' && (
        <>
          <path d="M22.5 5.6 L23.9 8.2 L26.5 9.6 L23.9 11 L22.5 13.6 L21.1 11 L18.5 9.6 L21.1 8.2 Z" fill={gold} stroke={stroke} strokeWidth="1.05" strokeLinejoin="round" />
          <path d="M22.5 12.6 C15.2 17.4 13.6 23.6 15.8 29.4 L14 34 H31 L29.2 29.4 C31.4 23.6 29.8 17.4 22.5 12.6 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d={crescentPath(22.5, 22.4, 3.6, 0.78)} fill={gold} stroke={stroke} strokeWidth="0.9" />
          <path d="M15.8 30.4 Q22.5 28.2 29.2 30.4" fill="none" stroke={trim} strokeWidth="1.4" />
          <rect x="10.2" y="34" width="24.6" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'q' && (
        <>
          <path d="M8 15.6 C11 21 12.5 23.8 14 25.8 L16 11.8 L22.5 23.6 L29 11.8 L31 25.8 C32.5 23.8 34 21 37 15.6 L32.6 34 H12.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          {[[8, 12.8, 2.3], [16, 9.6, 2.4], [22.5, 8.2, 2.8], [29, 9.6, 2.4], [37, 12.8, 2.3]].map(([x, y, r]) => (
            <path key={`${x}-${y}`} d={star5Path(x, y, r, r * 0.45)} fill={gold} stroke={stroke} strokeWidth="0.95" strokeLinejoin="round" />
          ))}
          <path d="M14.2 30.4 Q22.5 27.6 30.8 30.4" fill="none" stroke={trim} strokeWidth="1.5" strokeLinecap="round" />
          <rect x="10" y="34" width="25" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'k' && (
        <>
          {renderGroundedFinial(kingFinial, gold, trim, stroke, starCore, 14.4, 18.6, 1.2)}
          <path d="M12.4 34 L9.8 22.2 C9.2 17.6 12.6 14.8 17 15.4 C19.8 15.8 21.4 17 22.5 18.6 C23.6 17 25.2 15.8 28 15.4 C32.4 14.8 35.8 17.6 35.2 22.2 L32.6 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M14.4 26.8 Q22.5 23.6 30.6 26.8" fill="none" stroke={gold} strokeWidth="1.65" strokeLinecap="round" />
          <path d="M14.2 30.8 H30.8" stroke={trim} strokeWidth="1.35" strokeLinecap="round" />
          <circle cx="22.5" cy="21.2" r="1.7" fill={starCore} stroke={stroke} strokeWidth="0.85" />
          <rect x="10" y="34" width="25" height="4.6" rx="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}
    </svg>
  );
}

/* =====================================================================
   ORBITAL — Sleek aerospace spacecraft ceramic vs. void titanium
   ===================================================================== */
function renderOrbital({ type, color, kingFinial, uid, className }: BespokePieceArgs): React.ReactNode {
  const isWhite = color === 'w';
  const gId = `orb_${uid}`;
  const fill = `url(#${gId})`;
  const stroke = isWhite ? '#0f172a' : '#7dd3fc';
  const accent = isWhite ? '#0284c7' : '#38bdf8';
  const rim = isWhite ? '#38bdf8' : '#a78bfa';
  const core = isWhite ? '#ffffff' : '#e0f2fe';
  const sw = isWhite ? 1.48 : 1.38;

  return (
    <svg viewBox="0 0 45 45" className={`chess-piece-svg sig-piece-svg sig-piece-orbital ${isWhite ? 'sig-white' : 'sig-black'} ${className} select-none`} style={{ overflow: 'visible' }} aria-hidden="true">
      <defs>
        <linearGradient id={gId} x1="15%" y1="5%" x2="85%" y2="95%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="56%" stopColor="#dbeafe" />
              <stop offset="100%" stopColor="#94a3b8" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#4338ca" />
              <stop offset="50%" stopColor="#1e1b4b" />
              <stop offset="100%" stopColor="#090c1e" />
            </>
          )}
        </linearGradient>
      </defs>

      {type === 'p' && (
        <>
          <circle cx="22.5" cy="13.2" r="5" fill={fill} stroke={stroke} strokeWidth={sw} />
          <ellipse cx="22.5" cy="13.2" rx="3.2" ry="1.8" fill={accent} opacity="0.72" />
          <path d="M17.2 20.4 C18 18.2 27 18.2 27.8 20.4 L30.8 33.8 H14.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M15.4 29.6 Q22.5 27.8 29.6 29.6" fill="none" stroke={rim} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M10.4 34 H34.6 L33.2 38.6 H11.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'r' && (
        <>
          {/* Rocket-tower Rook with side booster fins */}
          <path d="M11.5 11 H16 V14.6 H20 V11 H25 V14.6 H29 V11 H33.5 V18 L30.4 20.4 V28 L34.4 33.8 H10.6 L14.6 28 V20.4 L11.5 18 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <rect x="19.6" y="21.8" width="5.8" height="3.2" rx="1.4" fill={accent} stroke={stroke} strokeWidth="0.9" />
          <line x1="15.2" y1="28.4" x2="29.8" y2="28.4" stroke={rim} strokeWidth="1.4" />
          <path d="M10 34 H35 L33.6 38.8 H11.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'n' && (
        <>
          {/* Aerodynamic visor-pod Knight */}
          <path d="M13.2 33.8 C14 27 16.4 24 19.6 21.8 L11.6 23.6 C9.4 24 8.6 22.4 9.2 20.6 L13.8 14.8 L16 10.6 L19.4 11.4 L21.2 7.6 L24.6 10.6 C30.4 12 34.2 16.8 34.2 24.4 L32 33.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="16.9" cy="15.8" r="1.4" fill={accent} />
          <circle cx="11.5" cy="21.0" r="0.9" fill={stroke} />
          <path d="M25.2 13.4 C29.4 15.6 31.6 20.2 31 26.8" fill="none" stroke={rim} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M10 34 H35 L33.6 38.8 H11.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'b' && (
        <>
          {/* Nosecone telemetry Bishop */}
          <circle cx="22.5" cy="7.6" r="2.2" fill={accent} stroke={stroke} strokeWidth="1.2" />
          <path d="M22.5 10 C17 15 14 21.6 15.2 28.4 L13.6 33.8 H31.4 L29.8 28.4 C31 21.6 28 15 22.5 10 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <ellipse cx="22.5" cy="23.2" rx="9.2" ry="2.2" fill="none" stroke={rim} strokeWidth="1.5" />
          <circle cx="22.5" cy="18.2" r="2.1" fill={accent} />
          <path d="M10 34 H35 L33.6 38.8 H11.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'q' && (
        <>
          <path d="M8.6 14.8 L14 25.2 L16.2 11.8 L22.5 23 L28.8 11.8 L31 25.2 L36.4 14.8 L32.6 33.8 H12.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <ellipse cx="22.5" cy="27.2" rx="11.2" ry="2.4" fill="none" stroke={rim} strokeWidth="1.5" />
          {[[8.6, 12.6], [16.2, 9.8], [22.5, 8.2], [28.8, 9.8], [36.4, 12.6]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="2.1" fill={accent} stroke={stroke} strokeWidth="1.05" />
          ))}
          <path d="M10 34 H35 L33.6 38.8 H11.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}

      {type === 'k' && (
        <>
          {renderGroundedFinial(kingFinial, accent, rim, stroke, core, 14.2, 18.6, 1.2)}
          <path d="M12.4 33.8 L9.8 22 C9.2 17.6 12.6 15 17 15.6 C19.6 16 21.4 17.2 22.5 18.6 C23.6 17.2 25.4 16 28 15.6 C32.4 15 35.8 17.6 35.2 22 L32.6 33.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <ellipse cx="22.5" cy="24.2" rx="11.8" ry="2.5" fill="none" stroke={rim} strokeWidth="1.6" />
          <circle cx="22.5" cy="21" r="1.9" fill={accent} stroke={stroke} strokeWidth="0.9" />
          <path d="M10 34 H35 L33.6 38.8 H11.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}

/* =====================================================================
   THRONE (gold) — Royal porcelain & 24k gold vs. obsidian-crimson gold
   ===================================================================== */
function renderGold({ type, color, kingFinial, uid, className }: BespokePieceArgs): React.ReactNode {
  const isWhite = color === 'w';
  const gId = `gld_${uid}`;
  const fill = `url(#${gId})`;
  const stroke = isWhite ? '#4a2c04' : '#facc15';
  const gold = isWhite ? '#eab308' : '#fde047';
  const jewel = isWhite ? '#be123c' : '#fb7185';
  const core = isWhite ? '#fffbeb' : '#fde047';
  const sw = isWhite ? 1.5 : 1.4;

  return (
    <svg viewBox="0 0 45 45" className={`chess-piece-svg sig-piece-svg sig-piece-gold ${isWhite ? 'sig-white' : 'sig-black'} ${className} select-none`} style={{ overflow: 'visible' }} aria-hidden="true">
      <defs>
        <linearGradient id={gId} x1="12%" y1="6%" x2="88%" y2="94%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#fffef7" />
              <stop offset="48%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#d97706" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#475569" />
              <stop offset="50%" stopColor="#1e222e" />
              <stop offset="100%" stopColor="#0c0e14" />
            </>
          )}
        </linearGradient>
      </defs>

      {type === 'p' && (
        <>
          <circle cx="22.5" cy="12.6" r="5.3" fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M16.2 19.6 C16.6 17.6 28.4 17.6 28.8 19.6 L26.8 22.8 C29.8 26 31.4 29.8 32 34 H13 C13.6 29.8 15.2 26 18.2 22.8 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="14.4" y1="31.2" x2="30.6" y2="31.2" stroke={gold} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="22.5" cy="25.2" r="1.4" fill={jewel} />
          <rect x="10.4" y="34" width="24.2" height="4.8" rx="2.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'r' && (
        <>
          <path d="M10.8 10 H15.8 V14 H19.8 V10 H25.2 V14 H29.2 V10 H34.2 V17.4 L30.6 20.6 V34 H14.4 V20.6 L10.8 17.4 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M14.4 20.6 H30.6 M14.4 31 H30.6" stroke={gold} strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="22.5" cy="25.8" r="2" fill={jewel} stroke={stroke} strokeWidth="0.9" />
          <rect x="9.8" y="34" width="25.4" height="4.8" rx="2.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'n' && (
        <>
          <path d="M13.4 34 C14.2 28.2 16.8 24.4 19.6 21.8 C16.8 22.2 14.2 23.2 12 24 C10.2 24.6 8.8 23.6 8.8 22 C8.8 20.2 10 18.6 11.8 17.2 L15.8 13.8 L14.4 10 C14.2 9.2 15 8.8 15.8 9.2 L18.8 10.8 L20.2 7.6 C20.6 7 21.4 7 22 7.8 L24 10.4 C29.8 11.6 33.8 16.4 34 23.8 C34.2 28 33 31.2 32 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M24 12.6 C28.6 14.4 31.2 18.6 30.8 25 C30.6 28 29.6 30.2 28.6 32" fill="none" stroke={gold} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="16.9" cy="15.8" r="1.4" fill={jewel} />
          <circle cx="11.5" cy="21.3" r="0.9" fill={stroke} />
          <rect x="9.8" y="34" width="25.4" height="4.8" rx="2.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'b' && (
        <>
          <circle cx="22.5" cy="8" r="2.7" fill={jewel} stroke={stroke} strokeWidth="1.2" />
          <path d="M22.5 11 C15.2 16 13.4 22.4 15.6 29.2 L13.8 34 H31.2 L29.4 29.2 C31.6 22.4 29.8 16 22.5 11 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M19.2 22.8 L26 16" stroke={gold} strokeWidth="1.95" strokeLinecap="round" />
          <circle cx="22.5" cy="27.2" r="1.8" fill={jewel} stroke={stroke} strokeWidth="0.85" />
          <line x1="14.2" y1="31.4" x2="30.8" y2="31.4" stroke={gold} strokeWidth="1.5" />
          <rect x="9.8" y="34" width="25.4" height="4.8" rx="2.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'q' && (
        <>
          <path d="M8 14.4 L14 25.4 L16 11.4 L22.5 23.6 L29 11.4 L31 25.4 L37 14.4 L32.8 34 H12.2 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          {[[8, 12.2], [16, 9.6], [22.5, 8.2], [29, 9.6], [37, 12.2]].map(([x, y], i) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={i === 2 ? 2.5 : 2.1} fill={i % 2 === 0 ? jewel : gold} stroke={stroke} strokeWidth="1.1" />
          ))}
          <path d="M13.6 30.8 H31.4" stroke={gold} strokeWidth="1.7" />
          <rect x="9.8" y="34" width="25.4" height="4.8" rx="2.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}

      {type === 'k' && (
        <>
          {renderGroundedFinial(kingFinial, gold, jewel, stroke, core, 14.2, 18.6, 1.25)}
          <path d="M12.2 34 L9.6 21.6 C9 17.2 12.6 14.4 17 15.2 C19.8 15.8 21.4 17 22.5 18.6 C23.6 17 25.2 15.8 28 15.2 C32.4 14.4 36 17.2 35.4 21.6 L32.8 34 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="22.5" cy="23.4" r="2.2" fill={jewel} stroke={stroke} strokeWidth="0.95" />
          <circle cx="15.8" cy="24.2" r="1.35" fill={gold} stroke={stroke} strokeWidth="0.7" />
          <circle cx="29.2" cy="24.2" r="1.35" fill={gold} stroke={stroke} strokeWidth="0.7" />
          <line x1="13.8" y1="30.6" x2="31.2" y2="30.6" stroke={gold} strokeWidth="1.75" strokeLinecap="round" />
          <rect x="9.8" y="34" width="25.4" height="4.8" rx="2.2" fill={fill} stroke={stroke} strokeWidth={sw} />
        </>
      )}
    </svg>
  );
}

export function renderBespokeBatch1(
  set: PieceSetId,
  args: BespokePieceArgs
): React.ReactNode | null {
  switch (set) {
    case 'cyber':
      return renderCyber(args);
    case 'celestial':
      return renderCelestial(args);
    case 'orbital_horizon':
      return renderOrbital(args);
    case 'gold':
      return renderGold(args);
    default:
      return null;
  }
}
