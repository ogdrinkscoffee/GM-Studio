import React, { useId } from 'react';
import { SignatureBoardSkinConfig, SignatureCornerKind } from '../theme/signatureSkins';
import '../theme/boardVariantPresets';

interface SignatureChassisProps {
  skin: SignatureBoardSkinConfig;
  cols: number;
  rows: number;
  rankLabels?: string[];
  fileLabels?: string[];
  hoveredRank?: string | null;
  hoveredFile?: string | null;
  selectedRank?: string | null;
  selectedFile?: string | null;
  showBezelCoords?: boolean;
  surge?: boolean;
  still?: boolean;
  compact?: boolean;
  aspectRatio?: string;
  children: React.ReactNode;
}

function renderCornerGlyph(
  kind: SignatureCornerKind,
  colors: { primary: string; secondary: string; accent: string },
  uid: string
): React.ReactNode {
  const { primary: p, secondary: s, accent: a } = colors;
  switch (kind) {
    case 'node':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
          <path d="M3 19V8L8 3h11" fill="none" stroke={p} strokeWidth="2.1" strokeLinecap="round" />
          <path d="M7.5 19v-8l3.5-3.5H19" fill="none" stroke={a} strokeWidth="1.2" opacity="0.9" />
          <rect x="4" y="4" width="6" height="6" rx="1.2" fill={s} stroke={p} strokeWidth="1.2" />
          <circle cx="7" cy="7" r="1.4" fill={a} />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
          <path
            d="M12 2.5Q13.6 10.4 21.5 12Q13.6 13.6 12 21.5Q10.4 13.6 2.5 12Q10.4 10.4 12 2.5Z"
            fill={p}
          />
          <circle cx="12" cy="12" r="2.2" fill={a} stroke={s} strokeWidth="0.9" />
        </svg>
      );
    case 'dish':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-pl`} cx="0.35" cy="0.32" r="0.72">
              <stop offset="0" stopColor="#f8fafc" />
              <stop offset="0.55" stopColor={a} />
              <stop offset="1" stopColor={s} />
            </radialGradient>
          </defs>
          <ellipse cx="12" cy="12" rx="9" ry="2.8" transform="rotate(-24 12 12)" fill="none" stroke={p} strokeWidth="1.15" opacity="0.78" />
          <circle cx="12" cy="12" r="4.6" fill={`url(#${uid}-pl)`} stroke={s} strokeWidth="0.9" />
        </svg>
      );
    case 'fleur':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
          <g transform="rotate(-45 12 12)" fill={p} stroke={s} strokeWidth="0.95" strokeLinejoin="round">
            <path d="M12 2.5c2.2 3.2 2.8 6.2 0 10.2-2.8-4-2.2-7 0-10.2z" />
            <path d="M11 13c-3.4 0-6.2-2.2-6.2-5 0-2 2.2-2.6 3.3-1-1.5.6-1.4 2.8.6 3.4 1.2.4 2 1.4 2.3 2.6z" />
            <path d="M13 13c3.4 0 6.2-2.2 6.2-5 0-2-2.2-2.6-3.3-1 1.5.6 1.4 2.8-.6 3.4-1.2.4-2 1.4-2.3 2.6z" />
            <rect x="7.5" y="13" width="9" height="2.4" rx="1" />
            <path d="M10.2 15.4L12 21l1.8-5.6z" />
          </g>
          <circle cx="12" cy="12" r="1.6" fill={a} stroke={s} strokeWidth="0.6" />
        </svg>
      );
    case 'rose':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="1.8" fill={s} stroke={p} strokeWidth="1.2" />
          <circle cx="12" cy="7.5" r="2.8" fill={s} stroke={p} strokeWidth="0.95" />
          <circle cx="12" cy="16.5" r="2.8" fill={s} stroke={p} strokeWidth="0.95" />
          <circle cx="7.5" cy="12" r="2.8" fill={s} stroke={p} strokeWidth="0.95" />
          <circle cx="16.5" cy="12" r="2.8" fill={s} stroke={p} strokeWidth="0.95" />
          <circle cx="12" cy="12" r="2.8" fill={a} />
        </svg>
      );
    case 'ruby':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
          <polygon points="8,2.5 16,2.5 21.5,8 21.5,16 16,21.5 8,21.5 2.5,16 2.5,8" fill={s} stroke={a} strokeWidth="1.35" />
          <polygon points="9.2,5.6 14.8,5.6 18.4,9.2 18.4,14.8 14.8,18.4 9.2,18.4 5.6,14.8 5.6,9.2" fill={p} />
          <polygon points="10.2,9.2 13.8,9.2 15,12 12,14 9,12" fill="#ffe4e8" opacity="0.65" />
        </svg>
      );
    case 'cloud':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
          <path
            d="M12 4.5c3.4 0 5.3 2.3 4.2 5 2.8-.5 4.4 2.4 2.3 4.5-1.5 1.5-3.6.5-4.1-.8L12 19l-2.4-5.8c-.5 1.3-2.6 2.3-4.1.8-2.1-2.1-.5-5 2.3-4.5-1.1-2.7.8-5 4.2-5z"
            transform="rotate(-45 12 12)"
            fill={s}
            stroke="#593f0e"
            strokeWidth="0.9"
          />
          <circle cx="12" cy="12" r="2.2" fill={p} stroke={a} strokeWidth="0.8" />
        </svg>
      );
    case 'prism':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
          <polygon points="12,2.5 21,12 12,21.5 3,12" fill={s} fillOpacity="0.62" stroke={a} strokeWidth="1.05" />
          <polygon points="12,2.5 15.6,12 12,21.5 8.4,12" fill={p} fillOpacity="0.82" />
          <line x1="3" y1="12" x2="21" y2="12" stroke={a} strokeWidth="0.85" />
        </svg>
      );
    case 'bracket':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
          <path d="M4 20V8a4 4 0 0 1 4-4h12" fill="none" stroke={s} strokeWidth="4" strokeLinecap="round" />
          <path d="M4 20V8a4 4 0 0 1 4-4h12" fill="none" stroke={p} strokeWidth="1.8" strokeLinecap="round" />
          <rect x="2.8" y="2.8" width="5" height="5" rx="1" fill={a} stroke={s} strokeWidth="0.9" />
        </svg>
      );
    case 'bolt':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
          <polygon points="12,2.5 20.5,7.2 20.5,16.8 12,21.5 3.5,16.8 3.5,7.2" fill={p} stroke={s} strokeWidth="1.4" />
          <circle cx="12" cy="12" r="4.2" fill="none" stroke={s} strokeWidth="1.1" opacity="0.65" />
          <path d="M9 12h6M12 9v6" stroke={s} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="12" cy="12" r="1.2" fill={a} />
        </svg>
      );
    case 'vial':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
          <polygon points="12,2.5 21,12 12,21.5 3,12" fill={s} stroke={p} strokeWidth="1.4" />
          <polygon points="12,6.4 17.6,12 12,17.6 6.4,12" fill={p} opacity="0.92" />
          <polygon points="12,9.2 14.8,12 12,14.8 9.2,12" fill={a} />
        </svg>
      );
    case 'pixel':
      return (
        <svg viewBox="0 0 8 8" className="w-full h-full" shapeRendering="crispEdges" aria-hidden="true">
          <rect x="1" y="1" width="2" height="2" fill={s} />
          <rect x="5" y="1" width="2" height="2" fill={s} />
          <rect x="0" y="2" width="8" height="2" fill={s} />
          <rect x="1" y="4" width="6" height="1" fill={s} />
          <rect x="2" y="5" width="4" height="1" fill={s} />
          <rect x="3" y="6" width="2" height="1" fill={s} />
          <rect x="2" y="2" width="1" height="1" fill={a} />
          <rect x="3" y="3" width="2" height="1" fill={p} opacity="0.6" />
        </svg>
      );
    case 'clamp':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
          <path d="M3 3h16v4.2H7.2V19H3z" fill={p} stroke={s} strokeWidth="1.15" strokeLinejoin="round" />
          <circle cx="5.2" cy="5.2" r="1" fill={s} />
          <circle cx="15.8" cy="5.1" r="0.85" fill={s} />
          <circle cx="5.1" cy="15.8" r="0.85" fill={s} />
        </svg>
      );
    case 'cluster':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
          <polygon points="3,10 8,3 17,3 20,9 13,17 5,17" fill={s} stroke="#16171a" strokeWidth="1" />
          <polygon points="7,11 4,4 12,7" fill={a} stroke="#3b0764" strokeWidth="0.7" />
          <polygon points="10,10 7,3 16,6" fill={p} stroke="#172554" strokeWidth="0.7" />
          <polygon points="13,13 15,5 20,10" fill="#10b981" stroke="#064e3b" strokeWidth="0.7" />
        </svg>
      );
    case 'pin':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
          <path d="M12 4v16M4 12h16" stroke={p} strokeWidth="1.1" opacity="0.45" />
          <circle cx="12" cy="12" r="3" fill={p} />
        </svg>
      );
    default:
      return null;
  }
}

export const SignatureChassis: React.FC<SignatureChassisProps> = React.memo(({
  skin,
  cols,
  rows,
  rankLabels = [],
  fileLabels = [],
  hoveredRank = null,
  hoveredFile = null,
  selectedRank = null,
  selectedFile = null,
  showBezelCoords = true,
  surge = false,
  still = false,
  compact = false,
  aspectRatio = '1 / 1',
  children
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const effectiveCornerColors =
    skin.skinKey === 'arena'
      ? {
          primary: skin.cornerColors.primary,
          secondary: 'var(--arena-secondary, #14261b)',
          accent: 'var(--arena-accent, #4ade80)'
        }
      : skin.skinKey === 'carved'
      ? {
          primary: 'var(--carved-accent, #e6c280)',
          secondary: 'var(--carved-secondary, #321908)',
          accent: 'var(--carved-corner-accent, #c89b54)'
        }
      : skin.skinKey === 'hairline'
      ? {
          primary: 'var(--hairline-inner, #334155)',
          secondary: 'var(--hairline-secondary, #94a3b8)',
          accent: 'var(--hairline-accent, #0f172a)'
        }
      : skin.cornerColors;

  const isElectric = skin.skinKey === 'electric';
  const padNum = parseFloat(skin.bezelPad) || 4.6;
  const gutterNum = Number((padNum / (1 - (2 * padNum) / 100)).toFixed(4));

  // Electric keeps its exact verbatim DOM classes & markup so zero existing styles/selectors drift
  if (isElectric) {
    return (
      <div
        className="chassis-scene electric-board w-full"
        style={{ padding: compact ? '1px' : '2px' }}
        data-electric-board="true"
        data-sig-skin="electric"
        data-sig-still={still ? 'true' : undefined}
      >
        <div
          className={`board-chassis${surge && !still ? ' pylon-surge-active' : ''}`}
          style={
            {
              '--electric-cols': cols,
              '--electric-rows': rows,
              '--bezel-pad': skin.bezelPad,
              '--bezel-gutter-num': gutterNum,
              borderRadius: compact ? `${Math.max(skin.radius - 3, 2)}px` : `${skin.radius}px`
            } as React.CSSProperties
          }
        >
          <div className="conduit-rail conduit-top" aria-hidden="true" />
          <div className="conduit-rail conduit-bottom" aria-hidden="true" />
          <div className="conduit-rail conduit-left" aria-hidden="true" />
          <div className="conduit-rail conduit-right" aria-hidden="true" />
          <div className={`pylon pylon-tl${surge && !still ? ' pylon-surge' : ''}`} aria-hidden="true" />
          <div className={`pylon pylon-tr${surge && !still ? ' pylon-surge' : ''}`} aria-hidden="true" />
          <div className={`pylon pylon-bl${surge && !still ? ' pylon-surge' : ''}`} aria-hidden="true" />
          <div className={`pylon pylon-br${surge && !still ? ' pylon-surge' : ''}`} aria-hidden="true" />
          <div className="relative w-full">
            {!compact && showBezelCoords && rankLabels.length > 0 && fileLabels.length > 0 && (
              <>
                <div className="coord-strip coord-ranks-left" aria-hidden="true">
                  {rankLabels.map(rankStr => {
                    const isLit = hoveredRank === rankStr || selectedRank === rankStr;
                    return (
                      <span key={rankStr} className={`bezel-coord${isLit ? ' lit' : ''}`}>
                        {rankStr}
                      </span>
                    );
                  })}
                </div>
                <div className="coord-strip coord-files-bottom" aria-hidden="true">
                  {fileLabels.map(fileStr => {
                    const isLit = hoveredFile === fileStr || selectedFile === fileStr;
                    return (
                      <span key={fileStr} className={`bezel-coord${isLit ? ' lit' : ''}`}>
                        {fileStr}
                      </span>
                    );
                  })}
                </div>
              </>
            )}
            <div
              onContextMenu={e => e.preventDefault()}
              className="board-well select-none touch-none"
              style={{ aspectRatio }}
            >
              {children}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const cornerRotations: Array<{ pos: string; rot: number }> = [
    { pos: 'sig-corner-tl', rot: skin.cornerKind === 'pixel' || skin.cornerKind === 'dish' ? 0 : 0 },
    { pos: 'sig-corner-tr', rot: skin.cornerKind === 'pixel' || skin.cornerKind === 'dish' ? 0 : 90 },
    { pos: 'sig-corner-br', rot: skin.cornerKind === 'pixel' || skin.cornerKind === 'dish' ? 0 : 180 },
    { pos: 'sig-corner-bl', rot: skin.cornerKind === 'pixel' || skin.cornerKind === 'dish' ? 0 : 270 }
  ];

  const coordFontClass =
    skin.coordFont === 'serif'
      ? 'sig-coord-serif'
      : skin.coordFont === 'sans'
      ? 'sig-coord-sans'
      : 'sig-coord-mono';

  return (
    <div
      className={`sig-scene sig-board sig-skin-${skin.skinKey} w-full`}
      style={{ padding: compact ? '1px' : '2px' }}
      data-sig-skin={skin.skinKey}
      data-sig-still={still ? 'true' : undefined}
    >
      <div
        className={`sig-chassis${surge && !still ? ' sig-chassis-surge' : ''}${skin.frosted ? ' sig-chassis-frosted' : ''}`}
        style={
          {
            '--sig-cols': cols,
            '--sig-rows': rows,
            '--sig-bezel-pad': skin.bezelPad,
            '--sig-bezel-gutter-num': gutterNum,
            '--sig-radius': compact ? `${Math.max(skin.radius - 3, 2)}px` : `${skin.radius}px`
          } as React.CSSProperties
        }
      >
        <div className="sig-rail sig-rail-top" data-rail={skin.railKind} aria-hidden="true" />
        <div className="sig-rail sig-rail-bottom" data-rail={skin.railKind} aria-hidden="true" />
        <div className="sig-rail sig-rail-left" data-rail={skin.railKind} aria-hidden="true" />
        <div className="sig-rail sig-rail-right" data-rail={skin.railKind} aria-hidden="true" />

        {cornerRotations.map(({ pos, rot }, idx) => (
          <div
            key={pos}
            className={`sig-corner ${pos}${surge && !still ? ' sig-corner-surge' : ''}`}
            data-corner={skin.cornerKind}
            aria-hidden="true"
          >
            <div className="w-full h-full" style={rot ? { transform: `rotate(${rot}deg)` } : undefined}>
              {renderCornerGlyph(skin.cornerKind, effectiveCornerColors, `${uid}_${idx}`)}
            </div>
          </div>
        ))}

        <div className="relative w-full">
          {!compact && showBezelCoords && rankLabels.length > 0 && fileLabels.length > 0 && (
            <>
              <div className="sig-coord-strip sig-coord-ranks-left" aria-hidden="true">
                {rankLabels.map(rankStr => {
                  const isLit = hoveredRank === rankStr || selectedRank === rankStr;
                  return (
                    <span key={rankStr} className={`sig-bezel-coord ${coordFontClass}${isLit ? ' lit' : ''}`}>
                      {rankStr}
                    </span>
                  );
                })}
              </div>
              <div className="sig-coord-strip sig-coord-files-bottom" aria-hidden="true">
                {fileLabels.map(fileStr => {
                  const isLit = hoveredFile === fileStr || selectedFile === fileStr;
                  return (
                    <span key={fileStr} className={`sig-bezel-coord ${coordFontClass}${isLit ? ' lit' : ''}`}>
                      {fileStr}
                    </span>
                  );
                })}
              </div>
            </>
          )}

          <div
            onContextMenu={e => e.preventDefault()}
            className="sig-board-well select-none touch-none"
            style={{
              aspectRatio,
              borderRadius: compact ? `${Math.max(skin.radius - 6, 1)}px` : `${Math.max(skin.radius - 5, 2)}px`
            }}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
});

SignatureChassis.displayName = 'SignatureChassis';
