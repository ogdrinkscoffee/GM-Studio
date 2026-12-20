import React from 'react';
import { PieceSetId, KingFinialStyle } from '../../types/chess';

export interface PieceRenderProps {
  uid: string;
  set: PieceSetId;
  fillRef: string;
  stroke: string;
  inner: string;
  sheen: string;
  sw: number;
  join: 'round' | 'miter' | 'bevel';
  cap: 'round' | 'square' | 'butt';
  isWhite: boolean;
  kingFinial: KingFinialStyle;
  /** Reduced stroke width for small interior details (collars, lancets, arches, visors) */
  cutoutSw: number;
}

export function neoTokens(isWhite: boolean) {
  return {
    celShadow: isWhite ? '#d7d7d5' : '#323238',
    celHighlight: isWhite ? '#ffffff' : '#6c6d75'
  };
}

export function tournamentTokens(isWhite: boolean) {
  return {
    shadowSide: isWhite ? 'rgba(176, 154, 118, 0.48)' : 'rgba(10, 10, 14, 0.52)',
    deepShadow: isWhite ? 'rgba(148, 124, 88, 0.58)' : 'rgba(8, 8, 12, 0.66)',
    highGleam: isWhite ? 'rgba(255, 253, 247, 0.78)' : 'rgba(240, 228, 204, 0.22)',
    subtleGleam: isWhite ? 'rgba(255, 253, 247, 0.52)' : 'rgba(240, 228, 204, 0.16)',
    carvedLine: isWhite ? '#231B15' : '#EADDC4',
    mortarLine: isWhite ? 'rgba(128, 104, 72, 0.50)' : 'rgba(234, 221, 196, 0.24)'
  };
}

/**
 * Always returns the crisp dark outer border stroke so every piece has razor-sharp silhouette separation
 * on both light and dark squares.
 */
export function themedStroke(p: PieceRenderProps): string {
  return p.stroke;
}

/**
 * Clips fill, micro-texture, right-flank shadows, and all interior details strictly inside `clipD` (or `d`),
 * then paints a single clean uniform outer border stroke on `strokeD` (or `d`) on top.
 */
export const ClippedShape: React.FC<{
  uid: string;
  part: string;
  d: string;
  clipD?: string;
  strokeD?: string;
  fill: string;
  stroke: string;
  sw: number;
  join?: 'round' | 'miter' | 'bevel';
  cap?: 'round' | 'square' | 'butt';
  shapeRendering?: 'auto' | 'crispEdges';
  children?: React.ReactNode;
}> = ({
  uid,
  part,
  d,
  clipD,
  strokeD,
  fill,
  stroke,
  sw,
  join = 'round',
  cap = 'round',
  shapeRendering,
  children
}) => {
  const clipId = `clip_${uid}_${part}`;
  return (
    <g shapeRendering={shapeRendering}>
      <defs>
        <clipPath id={clipId}>
          <path d={clipD ?? d} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <path d={d} fill={fill} />
        {children}
      </g>
      <path
        d={strokeD ?? d}
        fill="none"
        stroke={stroke}
        strokeWidth={sw}
        strokeLinejoin={join}
        strokeLinecap={cap}
      />
    </g>
  );
};

export const ClippedCircle: React.FC<{
  uid: string;
  part: string;
  cx: number;
  cy: number;
  r: number;
  fill: string;
  stroke: string;
  sw: number;
  join?: 'round' | 'miter' | 'bevel';
  cap?: 'round' | 'square' | 'butt';
  children?: React.ReactNode;
}> = ({ uid, part, cx, cy, r, fill, stroke, sw, join = 'round', cap = 'round', children }) => {
  const clipId = `clip_${uid}_${part}`;
  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <circle cx={cx} cy={cy} r={r} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <circle cx={cx} cy={cy} r={r} fill={fill} />
        {children}
      </g>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke={stroke}
        strokeWidth={sw}
        strokeLinejoin={join}
        strokeLinecap={cap}
      />
    </g>
  );
};

export const ClippedEllipse: React.FC<{
  uid: string;
  part: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  fill: string;
  stroke: string;
  sw: number;
  join?: 'round' | 'miter' | 'bevel';
  cap?: 'round' | 'square' | 'butt';
  children?: React.ReactNode;
}> = ({ uid, part, cx, cy, rx, ry, fill, stroke, sw, join = 'round', cap = 'round', children }) => {
  const clipId = `clip_${uid}_${part}`;
  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <ellipse cx={cx} cy={cy} rx={rx} ry={ry} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} />
        {children}
      </g>
      <ellipse
        cx={cx}
        cy={cy}
        rx={rx}
        ry={ry}
        fill="none"
        stroke={stroke}
        strokeWidth={sw}
        strokeLinejoin={join}
        strokeLinecap={cap}
      />
    </g>
  );
};

export const ClippedRect: React.FC<{
  uid: string;
  part: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rx?: number;
  fill: string;
  stroke: string;
  sw: number;
  join?: 'round' | 'miter' | 'bevel';
  cap?: 'round' | 'square' | 'butt';
  shapeRendering?: 'auto' | 'crispEdges';
  children?: React.ReactNode;
}> = ({
  uid,
  part,
  x,
  y,
  width,
  height,
  rx,
  fill,
  stroke,
  sw,
  join = 'round',
  cap = 'round',
  shapeRendering,
  children
}) => {
  const clipId = `clip_${uid}_${part}`;
  return (
    <g shapeRendering={shapeRendering}>
      <defs>
        <clipPath id={clipId}>
          <rect x={x} y={y} width={width} height={height} rx={rx} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect x={x} y={y} width={width} height={height} rx={rx} fill={fill} />
        {children}
      </g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={rx}
        fill="none"
        stroke={stroke}
        strokeWidth={sw}
        strokeLinejoin={join}
        strokeLinecap={cap}
      />
    </g>
  );
};

/**
 * Subtle right-flank sculptural shading inside double-tiered plinths (zero pale rim bleed).
 */
export function plinthRightShade(
  p: PieceRenderProps,
  tier: { x: number; y: number; w: number; h: number }
): React.ReactNode {
  const shadowColor = p.isWhite ? themedFacetShadow(true, p.set) : 'rgba(8, 9, 14, 0.34)';
  return (
    <rect
      x={tier.x + tier.w * 0.74}
      y={tier.y}
      width={tier.w * 0.26}
      height={tier.h}
      fill={shadowColor}
    />
  );
}

/**
 * Helper for right-flank sculptural cel shadow tint across themed pieces.
 */
export function themedFacetShadow(isWhite: boolean, set: PieceSetId): string {
  if (isWhite) {
    switch (set) {
      case 'modern':
        return 'rgba(202, 138, 4, 0.22)';
      case 'wood':
        return 'rgba(146, 86, 28, 0.20)';
      case 'minimal':
        return 'rgba(71, 85, 105, 0.16)';
      case 'cyber':
        return 'rgba(3, 105, 161, 0.24)';
      case 'glass':
        return 'rgba(14, 116, 144, 0.20)';
      case 'gothic':
        return 'rgba(63, 63, 70, 0.20)';
      case 'metal':
        return 'rgba(51, 65, 85, 0.22)';
      case 'ruby':
        return 'rgba(159, 18, 57, 0.18)';
      case 'emerald_gem':
        return 'rgba(5, 150, 105, 0.20)';
      case 'classic':
        return 'rgba(87, 83, 78, 0.20)';
      case 'gold':
        return 'rgba(161, 98, 7, 0.22)';
      case 'monochrome_bold':
        return 'rgba(63, 98, 18, 0.22)';
      case 'celestial':
        return 'rgba(180, 83, 9, 0.20)';
      case 'orbital_horizon':
        return 'rgba(30, 58, 138, 0.18)';
      default:
        return 'rgba(15, 23, 42, 0.16)';
    }
  }
  return 'rgba(8, 10, 16, 0.34)';
}

/**
 * Generates an upright symmetric 5-point star SVG path (zero cross resemblance).
 */
export function star5Path(cx: number, cy: number, rOuter: number, rInner: number = rOuter * 0.43): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? rOuter : rInner;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return `${pts.join('')}Z`;
}

/**
 * Generates a crisp upturned crescent path (horns pointing up) centered around (cx, cy).
 */
export function crescentPath(cx: number, cy: number, r: number = 4.9, cutRatio: number = 0.85, dy: number = 0): string {
  const lx = (cx - r * 0.86).toFixed(2);
  const rx = (cx + r * 0.86).toFixed(2);
  const hy = (cy - r * 0.5 + dy).toFixed(2);
  const rOut = r.toFixed(2);
  const rIn = (r * cutRatio).toFixed(2);
  return `M${lx} ${hy}A${rOut} ${rOut} 0 1 0 ${rx} ${hy}A${rIn} ${rIn} 0 1 1 ${lx} ${hy}Z`;
}
