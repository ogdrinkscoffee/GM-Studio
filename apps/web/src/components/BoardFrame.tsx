import React, { useId } from 'react';
import { BoardFrameConfig, BoardOrnamentKind } from '../theme/themes';

/**
 * Decorative mitered frame drawn around a board. Each signature board picks
 * a restrained inlay set: corner inlays (rotated per corner), top/bottom/side
 * medallions and optional quarter studs, all sized to sit cleanly inside the bezel.
 */

interface OrnamentColors {
  p: string; // primary
  s: string; // secondary
  a: string; // accent
  uid: string;
}

type Draw = (c: OrnamentColors) => React.ReactNode;

interface OrnamentSet {
  corner?: Draw;
  cornerScale?: number;
  top?: Draw;
  bottom?: Draw;
  edgeScale?: number;
  side?: Draw;
  sideScale?: number;
  quarter?: Draw;
  quarterScale?: number;
  /** Extra inset line inside the band (filigree / hairline). */
  bandLine?: (f: BoardFrameConfig) => { color: string; style?: 'solid' | 'dashed' | 'dotted'; width?: number };
  /** Keep corner art upright instead of rotating it into each corner. */
  uprightCorners?: boolean;
  /** Which pieces get the ornament motion class. */
  animated?: Array<'corner' | 'edge' | 'side' | 'quarter'>;
}

/* Pixel-art helper: rows of characters mapped to palette colours. */
const pixelArt = (rows: string[], palette: Record<string, string>, size = 40) => {
  const cols = Math.max(...rows.map(r => r.length));
  const cell = Math.floor(size / Math.max(cols, rows.length));
  const ox = (size - cols * cell) / 2;
  const oy = (size - rows.length * cell) / 2;
  const rects: React.ReactNode[] = [];
  rows.forEach((row, y) =>
    row.split('').forEach((ch, x) => {
      const fill = palette[ch];
      if (fill) rects.push(<rect key={`${x}-${y}`} x={ox + x * cell} y={oy + y * cell} width={cell} height={cell} fill={fill} />);
    })
  );
  return <g shapeRendering="crispEdges">{rects}</g>;
};

const star4 = (cx: number, cy: number, r: number, inner = 0.28) => {
  const i = r * inner;
  return `M${cx} ${cy - r} Q${cx + i} ${cy - i} ${cx + r} ${cy} Q${cx + i} ${cy + i} ${cx} ${cy + r} Q${cx - i} ${cy + i} ${cx - r} ${cy} Q${cx - i} ${cy - i} ${cx} ${cy - r}Z`;
};

const hexPoints = (cx: number, cy: number, r: number) =>
  Array.from({ length: 6 }, (_, k) => {
    const ang = (Math.PI / 3) * k - Math.PI / 2;
    return `${(cx + r * Math.cos(ang)).toFixed(2)},${(cy + r * Math.sin(ang)).toFixed(2)}`;
  }).join(' ');

const goldGrad = (id: string, light: string, dark: string) => (
  <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stopColor={light} />
    <stop offset="0.45" stopColor={dark} />
    <stop offset="0.7" stopColor={light} />
    <stop offset="1" stopColor={dark} />
  </linearGradient>
);

const ORNAMENTS: Record<BoardOrnamentKind, OrnamentSet> = {
  /* Tournament — carbon bezel, crisp corner brackets, trophy crest and slim nameplate */
  tournament: {
    cornerScale: 0.86,
    corner: ({ p, s, a }) => (
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7 33V13a6 6 0 0 1 6-6h20" stroke={s} strokeWidth="5.2" />
        <path d="M7 33V13a6 6 0 0 1 6-6h20" stroke={p} strokeWidth="2.4" />
        <path d="M12.5 31V15.5a3 3 0 0 1 3-3H31" stroke={a} strokeWidth="1.3" />
        <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" fill={a} stroke={p} strokeWidth="1" />
      </g>
    ),
    edgeScale: 0.82,
    top: ({ s, a, uid }) => (
      <g strokeLinejoin="round">
        <defs>
          <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff4c2" />
            <stop offset="0.45" stopColor="#f5c542" />
            <stop offset="1" stopColor="#a8740c" />
          </linearGradient>
        </defs>
        <path d="M12.5 9H8.5c0 4.8 2.4 7.6 5.6 8.2M27.5 9h4c0 4.8-2.4 7.6-5.6 8.2" fill="none" stroke="#c99a1e" strokeWidth="1.7" />
        <path d="M12.5 6.5h15v6c0 5.6-3.3 9.4-7.5 9.4s-7.5-3.8-7.5-9.4z" fill={`url(#${uid}-gold)`} stroke="#7a5408" strokeWidth="1" />
        <path d="M18 21.8h4v4.4h-4z" fill={`url(#${uid}-gold)`} stroke="#7a5408" strokeWidth="0.8" />
        <path d="M14 26.2h12l.8 3H13.2z" fill={`url(#${uid}-gold)`} stroke="#7a5408" strokeWidth="0.8" />
        <rect x="11" y="29.5" width="18" height="4.2" rx="1" fill={s} stroke={a} strokeWidth="0.9" />
      </g>
    ),
    bottom: ({ p, s, a, uid }) => (
      <g>
        <defs>
          <linearGradient id={`${uid}-plate`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f8fafc" />
            <stop offset="1" stopColor="#94a3b8" />
          </linearGradient>
        </defs>
        <rect x="8.5" y="13.5" width="23" height="13" rx="2.2" fill={`url(#${uid}-plate)`} stroke={s} strokeWidth="1.2" />
        <path d="M13 18.2h14M15.5 21.8h9" stroke={s} strokeWidth="1.3" strokeLinecap="round" />
        <circle cx="11.2" cy="16" r="0.9" fill={a} />
        <circle cx="28.8" cy="16" r="0.9" fill={a} />
        <circle cx="20" cy="20" r="1.2" fill={p} opacity="0.25" />
      </g>
    ),
    side: ({ p, s, a }) => (
      <g>
        <rect x="14" y="6" width="12" height="28" rx="3" fill={s} stroke={p} strokeWidth="1.3" />
        {[11, 18.5, 26].map((y, i) => (
          <rect key={y} x="16.8" y={y} width="6.4" height="3" rx="1" fill={a} opacity={i === 2 ? 0.45 : 0.95} />
        ))}
      </g>
    ),
    sideScale: 0.76,
    quarter: ({ p, a }) => (
      <g>
        <circle cx="20" cy="20" r="7" fill={a} stroke={p} strokeWidth="1.8" />
        <circle cx="18" cy="18" r="1.8" fill="#fff" opacity="0.7" />
      </g>
    ),
    quarterScale: 0.44,
    bandLine: f => ({ color: f.accent, width: 1 })
  },

  /* Electric — anodized cobalt chevrons and diamond power-core inlays */
  electric: {
    cornerScale: 0.86,
    corner: ({ p, s, a }) => (
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7 33V12a5 5 0 0 1 5-5h21" stroke={p} strokeWidth="2.2" />
        <path d="M12.5 30V15.5a3 3 0 0 1 3-3H30" stroke={a} strokeWidth="1.2" opacity="0.9" />
        <polygon points="10,4 16,10 10,16 4,10" fill={a} stroke={s} strokeWidth="1.1" />
        <circle cx="10" cy="10" r="1.7" fill={s} />
      </g>
    ),
    edgeScale: 0.8,
    top: ({ p, s, a }) => (
      <g strokeLinejoin="round">
        <circle cx="20" cy="20" r="13.5" fill={s} stroke={p} strokeWidth="1.5" />
        <circle cx="20" cy="20" r="9.8" fill="none" stroke={a} strokeWidth="0.9" strokeDasharray="2 2.2" />
        <polygon points="20,10.5 27,20 20,29.5 13,20" fill={a} stroke={s} strokeWidth="0.9" />
        <circle cx="20" cy="20" r="2.1" fill={s} />
      </g>
    ),
    bottom: ({ p, s, a }) => (
      <g strokeLinejoin="round">
        <polygon points="6,20 14,13 26,13 34,20 26,27 14,27" fill={s} stroke={p} strokeWidth="1.4" />
        <polygon points="20,14 25.5,20 20,26 14.5,20" fill={a} />
        <circle cx="20" cy="20" r="1.8" fill={s} />
      </g>
    ),
    side: ({ p, s, a }) => (
      <g strokeLinejoin="round">
        <polygon points="20,7 26,14 26,26 20,33 14,26 14,14" fill={s} stroke={p} strokeWidth="1.4" />
        <polygon points="20,12 23.5,20 20,28 16.5,20" fill={a} />
      </g>
    ),
    sideScale: 0.74,
    quarter: ({ a }) => <path d={star4(20, 20, 10, 0.24)} fill={a} />,
    quarterScale: 0.44,
    bandLine: f => ({ color: f.accent, style: 'dashed', width: 1 })
  },

  /* Venom — restrained alchemical faceted diamond & chevron inlays */
  venom: {
    cornerScale: 0.86,
    corner: ({ p, s, a }) => (
      <g strokeLinejoin="round" strokeLinecap="round">
        <path d="M6 31V11a5 5 0 0 1 5-5h20" fill="none" stroke={p} strokeWidth="2" />
        <polygon points="11,5 17,11 11,17 5,11" fill={s} stroke={p} strokeWidth="1.2" />
        <polygon points="11,7.8 14.2,11 11,14.2 7.8,11" fill={a} />
      </g>
    ),
    edgeScale: 0.8,
    top: ({ p, s, a }) => (
      <g strokeLinejoin="round">
        <polygon points="20,5 32,20 20,35 8,20" fill={s} stroke={p} strokeWidth="1.4" />
        <polygon points="20,10 27,20 20,30 13,20" fill={a} fillOpacity="0.88" stroke={p} strokeWidth="0.9" />
        <circle cx="20" cy="20" r="2.2" fill={p} />
      </g>
    ),
    bottom: ({ p, s, a }) => (
      <g strokeLinejoin="round">
        <polygon points="7,20 15,12 25,12 33,20 25,28 15,28" fill={s} stroke={p} strokeWidth="1.3" />
        <polygon points="20,14 25,20 20,26 15,20" fill={p} />
        <circle cx="20" cy="20" r="1.8" fill={a} />
      </g>
    ),
    side: ({ p, s, a }) => (
      <g strokeLinejoin="round">
        <path d="M20 7l7.5 13L20 33 12.5 20z" fill={s} stroke={p} strokeWidth="1.3" />
        <path d="M20 12.5L24 20l-4 7.5L16 20z" fill={a} />
      </g>
    ),
    sideScale: 0.74,
    quarter: ({ p, a }) => (
      <g>
        <polygon points="20,11 29,20 20,29 11,20" fill={p} />
        <circle cx="20" cy="20" r="2.4" fill={a} />
      </g>
    ),
    quarterScale: 0.44,
    bandLine: f => ({ color: f.primary, style: 'dotted', width: 1.2 })
  },

  /* Geode — faceted granite clusters, brilliant sapphire and emerald cabochons */
  geode: {
    cornerScale: 0.86,
    corner: ({ p, s, a }) => (
      <g strokeLinejoin="round">
        <polygon points="5,15 11,5 23,5 26,13 17,22 7,22" fill={s} stroke="#16171a" strokeWidth="1" />
        <polygon points="10,16 6,6 16,10" fill={a} stroke="#3b0764" strokeWidth="0.8" />
        <polygon points="14,14 10,4 22,8" fill={p} stroke="#172554" strokeWidth="0.8" />
        <polygon points="17,18 20,6 26,14" fill="#10b981" stroke="#064e3b" strokeWidth="0.8" />
      </g>
    ),
    edgeScale: 0.8,
    top: ({ p, s, uid }) => (
      <g strokeLinejoin="round">
        <defs>
          <radialGradient id={`${uid}-sap`} cx="0.38" cy="0.32" r="0.8">
            <stop offset="0" stopColor="#bfdbfe" />
            <stop offset="0.45" stopColor={p} />
            <stop offset="1" stopColor="#172554" />
          </radialGradient>
        </defs>
        <circle cx="20" cy="20" r="14" fill={s} stroke="#16171a" strokeWidth="1.2" />
        <polygon points="15,9 25,9 31,15 31,25 25,31 15,31 9,25 9,15" fill={`url(#${uid}-sap)`} stroke="#0b1a3d" strokeWidth="0.9" />
        <polygon points="16.5,13.5 23.5,13.5 26.5,16.5 26.5,23.5 23.5,26.5 16.5,26.5 13.5,23.5 13.5,16.5" fill="none" stroke="#dbeafe" strokeWidth="0.6" opacity="0.7" />
        <path d="M15 14.5l3.5 0-2.5 3.5z" fill="#fff" opacity="0.6" />
      </g>
    ),
    bottom: ({ s, uid }) => (
      <g strokeLinejoin="round">
        <defs>
          <linearGradient id={`${uid}-em`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#6ee7b7" />
            <stop offset="0.5" stopColor="#059669" />
            <stop offset="1" stopColor="#022c22" />
          </linearGradient>
        </defs>
        <rect x="6" y="10" width="28" height="20" rx="3.5" fill={s} stroke="#16171a" strokeWidth="1.1" />
        <polygon points="11.5,13 28.5,13 31,15.5 31,24.5 28.5,27 11.5,27 9,24.5 9,15.5" fill={`url(#${uid}-em)`} stroke="#022c22" strokeWidth="0.9" />
        <polygon points="14.5,16 25.5,16 27.5,18 27.5,22 25.5,24 14.5,24 12.5,22 12.5,18" fill="none" stroke="#d1fae5" strokeWidth="0.6" opacity="0.7" />
      </g>
    ),
    side: ({ s, a }) => (
      <g strokeLinejoin="round">
        <path d="M20 5c7 0 11.5 6 11.5 15S27 35 20 35 8.5 29 8.5 20 13 5 20 5z" fill={s} stroke="#16171a" strokeWidth="1.1" />
        <path d="M20 8.5c5 0 8.5 5 8.5 11.5S25 31.5 20 31.5 11.5 26.5 11.5 20 15 8.5 20 8.5z" fill="#d8b4fe" />
        <path d="M20 12c3.2 0 5.2 3.5 5.2 8s-2 8-5.2 8-5.2-3.5-5.2-8 2-8 5.2-8z" fill={a} />
      </g>
    ),
    sideScale: 0.76,
    quarter: ({ a }) => (
      <g>
        <circle cx="20" cy="20" r="7.5" fill="#d1d5db" stroke="#16171a" strokeWidth="1.1" />
        <circle cx="20" cy="20" r="4.8" fill={a} />
      </g>
    ),
    quarterScale: 0.44,
    bandLine: f => ({ color: f.innerLine, width: 1 })
  },

  /* Staunton — mahogany with brass miter brackets and medallions */
  staunton: {
    cornerScale: 0.86,
    corner: ({ p, s, a, uid }) => (
      <g>
        <defs>{goldGrad(`${uid}-brass`, a, p)}</defs>
        <path d="M5 5h26v6.5H11.5V31H5z" fill={`url(#${uid}-brass)`} stroke={s} strokeWidth="1.1" strokeLinejoin="round" />
        <circle cx="8.2" cy="8.2" r="1.4" fill={s} />
        <circle cx="26" cy="8.2" r="1.1" fill={s} />
        <circle cx="8.2" cy="26" r="1.1" fill={s} />
      </g>
    ),
    edgeScale: 0.8,
    top: ({ p, s, a, uid }) => (
      <g>
        <defs>{goldGrad(`${uid}-medal`, a, p)}</defs>
        <ellipse cx="20" cy="20" rx="14" ry="10.2" fill={`url(#${uid}-medal)`} stroke={s} strokeWidth="1.3" />
        <ellipse cx="20" cy="20" rx="10" ry="6.6" fill="none" stroke={s} strokeWidth="0.9" opacity="0.65" />
        <path d="M17 25.5h7.5l-.8-2.2c1.7-1.5 2.2-3.8 1.3-6.2-.9-2.4-3.4-3.7-6-3.3l-1.1-1.3-.6 1.8c-1.5.9-2.4 2.4-2.6 3.9l2.2.5 1.5-1.1c.4 1.3-.4 2.8-1.5 4.1z" fill={s} />
      </g>
    ),
    side: ({ p, s, a, uid }) => (
      <g>
        <defs>{goldGrad(`${uid}-dia`, a, p)}</defs>
        <path d="M20 7l9 13-9 13-9-13z" fill={`url(#${uid}-dia)`} stroke={s} strokeWidth="1.1" />
        <circle cx="20" cy="20" r="2.6" fill={s} />
      </g>
    ),
    sideScale: 0.74,
    bandLine: f => ({ color: f.primary, width: 1 })
  },

  /* Geometric — chevrons and hex nodes */
  geometric: {
    cornerScale: 0.86,
    corner: ({ p, s, a }) => (
      <g>
        <path d="M5 5h25L5 30z" fill={s} stroke={p} strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M10 10h11L10 21z" fill={p} />
        <path d="M6 34L34 6" stroke={a} strokeWidth="0.9" opacity="0.7" />
      </g>
    ),
    edgeScale: 0.8,
    top: ({ p, s, a }) => (
      <g>
        <polygon points={hexPoints(20, 20, 13.5)} fill={s} stroke={p} strokeWidth="1.6" />
        <polygon points={hexPoints(20, 20, 6.5)} fill={a} />
        <polygon points={hexPoints(20, 20, 2.8)} fill={p} />
      </g>
    ),
    side: ({ p, s, a }) => (
      <g>
        <polygon points={hexPoints(20, 20, 11)} fill={s} stroke={p} strokeWidth="1.6" />
        <polygon points={hexPoints(20, 20, 4.2)} fill={a} />
      </g>
    ),
    sideScale: 0.72,
    bandLine: f => ({ color: f.primary, style: 'dashed', width: 1 })
  },

  /* Hardwood — mitered European walnut & boxwood cabinet marquetry inlays */
  hardwood: {
    cornerScale: 0.86,
    corner: ({ p, s, a }) => (
      <g fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path d="M7 33V10a3 3 0 0 1 3-3h23" stroke={s} strokeWidth="3.6" />
        <path d="M7 33V10a3 3 0 0 1 3-3h23" stroke={p} strokeWidth="1.5" />
        <path d="M12.5 31V14.5a2 2 0 0 1 2-2H31" stroke={a} strokeWidth="0.9" opacity="0.85" />
        <polygon points="10,4.8 14.8,9.6 10,14.4 5.2,9.6" fill={p} stroke={s} strokeWidth="0.9" />
      </g>
    ),
    edgeScale: 0.8,
    top: ({ p, s, a }) => (
      <g strokeLinejoin="round">
        <polygon points="5,20 20,11 35,20 20,29" fill={s} stroke={p} strokeWidth="1.3" />
        <polygon points="10.5,20 20,14.2 29.5,20 20,25.8" fill={a} fillOpacity="0.9" stroke={s} strokeWidth="0.8" />
        <polygon points="16.5,20 20,17.5 23.5,20 20,22.5" fill={p} />
      </g>
    ),
    side: ({ p, s, a }) => (
      <g strokeLinejoin="round">
        <rect x="16.5" y="7" width="7" height="26" rx="1.6" fill={s} stroke={p} strokeWidth="1.2" />
        <polygon points="20,13 23,20 20,27 17,20" fill={a} />
      </g>
    ),
    sideScale: 0.72,
    bandLine: _f => ({ color: 'rgba(230, 194, 128, 0.35)', width: 1 })
  },

  /* Minimal — crisp pin dots and hairline ticks */
  hairline: {
    cornerScale: 0.78,
    corner: ({ p }) => <circle cx="20" cy="20" r="3.6" fill={p} />,
    edgeScale: 0.78,
    top: ({ p }) => <path d="M10 20h20" stroke={p} strokeWidth="1.6" strokeLinecap="round" />,
    side: ({ p }) => <path d="M20 10v20" stroke={p} strokeWidth="1.6" strokeLinecap="round" />,
    sideScale: 0.76
  },

  /* Cyberpunk — crisp circuit traces, nodes and data chips */
  circuit: {
    cornerScale: 0.88,
    corner: ({ p, s, a }) => (
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 34V14L14 6h20" stroke={p} strokeWidth="1.9" />
        <path d="M12 34V18l6-6h16" stroke={s} strokeWidth="1.2" />
        <circle cx="14" cy="6" r="2.2" fill={a} stroke={p} strokeWidth="0.9" />
        <circle cx="6" cy="14" r="1.9" fill={p} />
        <circle cx="18" cy="12" r="1.5" fill={s} />
      </g>
    ),
    edgeScale: 0.8,
    top: ({ p, s, a }) => (
      <g>
        {[14, 18, 22, 26].map(x => (
          <path key={x} d={`M${x} 9v3.5M${x} 27.5V31`} stroke={p} strokeWidth="1.4" strokeLinecap="round" />
        ))}
        <rect x="9.5" y="12.5" width="21" height="15" rx="2" fill="#0a0820" stroke={p} strokeWidth="1.4" />
        <rect x="14.5" y="16.5" width="11" height="7" rx="1" fill={s} />
        <circle cx="12" cy="15.2" r="0.9" fill={a} />
      </g>
    ),
    side: ({ p, s }) => (
      <g>
        {[14, 18, 22, 26].map(y => (
          <path key={y} d={`M9 ${y}h3.5M27.5 ${y}H31`} stroke={p} strokeWidth="1.4" strokeLinecap="round" />
        ))}
        <rect x="12.5" y="9.5" width="15" height="21" rx="2" fill="#0a0820" stroke={p} strokeWidth="1.4" />
        <rect x="16.5" y="14.5" width="7" height="11" rx="1" fill={s} />
      </g>
    ),
    sideScale: 0.76,
    quarter: ({ p, a }) => <circle cx="20" cy="20" r="4.5" fill={a} stroke={p} strokeWidth="1.6" />,
    quarterScale: 0.44,
    bandLine: f => ({ color: f.secondary, style: 'dashed', width: 1 })
  },

  /* Glass — faceted crystal bevel inlays */
  crystal: {
    cornerScale: 0.86,
    corner: ({ p, s, a }) => (
      <g stroke={a} strokeWidth="0.85" strokeLinejoin="round">
        <path d="M5 5l13 4 5 9-9 5-9-5z" fill={s} fillOpacity="0.68" />
        <path d="M5 5l13 4-4 14z" fill={a} fillOpacity="0.72" />
        <path d="M18 9l12-2-3 12-4-2z" fill={p} fillOpacity="0.78" />
      </g>
    ),
    edgeScale: 0.78,
    top: ({ p, s, a }) => (
      <g stroke={a} strokeWidth="0.9" strokeLinejoin="round">
        <path d="M20 6l12 14-12 14L8 20z" fill={s} fillOpacity="0.65" />
        <path d="M20 6l5 14-5 14-5-14z" fill={p} fillOpacity="0.85" />
        <path d="M8 20h24" />
      </g>
    ),
    side: ({ p, s, a }) => (
      <g stroke={a} strokeWidth="0.9" strokeLinejoin="round">
        <path d="M20 7l8 13-8 13-8-13z" fill={s} fillOpacity="0.65" />
        <path d="M20 7l3.5 13L20 33l-3.5-13z" fill={p} fillOpacity="0.85" />
      </g>
    ),
    sideScale: 0.74,
    bandLine: () => ({ color: 'rgba(255,255,255,0.6)', width: 1 })
  },

  /* Royal — refined fleur-de-lis, streamlined crown and ruby cabochons */
  royal: {
    cornerScale: 0.88,
    corner: ({ p, s, a, uid }) => (
      <g>
        <defs>{goldGrad(`${uid}-fl`, '#fff1b8', p)}</defs>
        <g transform="rotate(-45 20 20)" fill={`url(#${uid}-fl)`} stroke={s} strokeWidth="1" strokeLinejoin="round">
          <path d="M20 5c3.8 5.2 4.8 10 0 16.5-4.8-6.5-3.8-11.3 0-16.5z" />
          <path d="M18.2 21.5c-5.6 0-10.8-3.5-10.8-8.6 0-3.6 4-4.5 5.9-1.8-2.8.9-2.6 4.7 1 5.6 2 .7 3.5 2.5 3.9 4.8z" />
          <path d="M21.8 21.5c5.6 0 10.8-3.5 10.8-8.6 0-3.6-4-4.5-5.9-1.8 2.8.9 2.6 4.7-1 5.6-2 .7-3.5 2.5-3.9 4.8z" />
          <rect x="12" y="21" width="16" height="4" rx="1.4" />
          <path d="M17 25L20 34.5 23 25z" />
        </g>
        <circle cx="20" cy="20" r="2.1" fill={a} stroke={s} strokeWidth="0.7" />
      </g>
    ),
    edgeScale: 0.82,
    top: ({ p, s, a, uid }) => (
      <g>
        <defs>{goldGrad(`${uid}-cr`, '#fff1b8', p)}</defs>
        <g fill={`url(#${uid}-cr)`} stroke={s} strokeWidth="1" strokeLinejoin="round">
          <path d="M8 29L6.5 13l7.5 7 6-11.5 6 11.5 7.5-7L32 29z" />
          <rect x="7.5" y="28" width="25" height="5" rx="1.2" />
          <circle cx="6.5" cy="12" r="1.8" />
          <circle cx="20" cy="7.5" r="2" />
          <circle cx="33.5" cy="12" r="1.8" />
        </g>
        <circle cx="20" cy="23" r="2.4" fill={a} stroke={s} strokeWidth="0.7" />
        <circle cx="13.5" cy="25" r="1.3" fill="#2563eb" stroke={s} strokeWidth="0.5" />
        <circle cx="26.5" cy="25" r="1.3" fill="#2563eb" stroke={s} strokeWidth="0.5" />
      </g>
    ),
    side: ({ p, s, a, uid }) => (
      <g>
        <defs>
          {goldGrad(`${uid}-bz`, '#fff1b8', p)}
          <radialGradient id={`${uid}-rb`} cx="0.35" cy="0.3" r="0.8">
            <stop offset="0" stopColor="#ff8aa0" />
            <stop offset="0.45" stopColor={a} />
            <stop offset="1" stopColor="#4c0519" />
          </radialGradient>
        </defs>
        <ellipse cx="20" cy="20" rx="9" ry="12.5" fill={`url(#${uid}-bz)`} stroke={s} strokeWidth="1" />
        <ellipse cx="20" cy="20" rx="5.8" ry="8.8" fill={`url(#${uid}-rb)`} stroke={s} strokeWidth="0.7" />
        <ellipse cx="18.2" cy="16" rx="1.5" ry="2.5" fill="#fff" opacity="0.55" />
      </g>
    ),
    sideScale: 0.76,
    quarter: ({ p, s, a }) => (
      <g>
        <circle cx="20" cy="20" r="7.5" fill={p} stroke={s} strokeWidth="1.2" />
        <circle cx="20" cy="20" r="3.4" fill={a} />
      </g>
    ),
    quarterScale: 0.46,
    bandLine: f => ({ color: f.secondary, width: 1 })
  },

  /* 8-bit arcade — crisp pixel hearts, coins and stars */
  pixel: {
    cornerScale: 0.84,
    uprightCorners: true,
    corner: ({ s, a }) =>
      pixelArt([' XX XX ', 'XWXXXXX', 'XXXXXXX', ' XXXXX ', '  XXX  ', '   X   '], { X: s, W: a }),
    edgeScale: 0.78,
    top: ({ p }) =>
      pixelArt(['  YYYY  ', ' YWYYYO ', ' YWYYYO ', ' YWYYYO ', ' YWYYYO ', ' YYYYYO ', '  OOOO  '], { Y: p, W: '#fff7ae', O: '#b45309' }),
    side: ({ p }) =>
      pixelArt(['   X   ', '   X   ', 'XXXXXXX', ' XXXXX ', '  XXX  ', ' XX XX ', 'X     X'], { X: p }),
    sideScale: 0.74,
    quarter: ({ a }) => pixelArt(['X'], { X: a }, 12),
    quarterScale: 0.42,
    bandLine: f => ({ color: f.primary, style: 'dotted', width: 1.5 })
  },

  /* Shadow Realm — carved stone rosettes, lancet arches and oculus windows */
  gothic: {
    cornerScale: 0.86,
    corner: ({ p, s, a }) => (
      <g stroke={p} strokeWidth="1.2">
        <rect x="6" y="6" width="28" height="28" rx="2" fill={s} />
        <g fill={s}>
          <circle cx="20" cy="13.5" r="5" />
          <circle cx="20" cy="26.5" r="5" />
          <circle cx="13.5" cy="20" r="5" />
          <circle cx="26.5" cy="20" r="5" />
        </g>
        <circle cx="20" cy="20" r="4.2" fill={a} stroke="none" />
        <path d="M20 6v5M20 29v5M6 20h5M29 20h5" />
      </g>
    ),
    edgeScale: 0.82,
    top: ({ p, s, a }) => (
      <g strokeLinejoin="round">
        <path d="M12 35V21Q12 12 20 5q8 7 8 16v14z" fill={s} stroke={p} strokeWidth="1.3" />
        <path d="M15.5 33V22q0-5.5 4.5-10 4.5 4.5 4.5 10v11z" fill={a} />
        <path d="M20 13V33" stroke={s} strokeWidth="1.1" />
        <circle cx="20" cy="18.5" r="2" fill={p} />
      </g>
    ),
    side: ({ p, s, a }) => (
      <g>
        <circle cx="20" cy="20" r="11.5" fill={s} stroke={p} strokeWidth="1.3" />
        <circle cx="20" cy="20" r="8.2" fill={a} />
        {Array.from({ length: 8 }, (_, k) => {
          const ang = (Math.PI / 4) * k;
          return <path key={k} d={`M20 20L${20 + 8.2 * Math.cos(ang)} ${20 + 8.2 * Math.sin(ang)}`} stroke={s} strokeWidth="1.1" />;
        })}
        <circle cx="20" cy="20" r="2.6" fill={p} />
      </g>
    ),
    sideScale: 0.76,
    bandLine: f => ({ color: f.innerLine, width: 1 })
  },

  /* Gunmetal — recessed hex bolts and clean hazard plate */
  industrial: {
    cornerScale: 0.82,
    corner: ({ p, s, uid }) => (
      <g>
        <defs>
          <linearGradient id={`${uid}-bolt`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f1f5f9" />
            <stop offset="0.5" stopColor={p} />
            <stop offset="1" stopColor="#475569" />
          </linearGradient>
        </defs>
        <polygon points={hexPoints(20, 20, 12.5)} fill={`url(#${uid}-bolt)`} stroke={s} strokeWidth="1.4" />
        <circle cx="20" cy="20" r="6" fill="none" stroke={s} strokeWidth="1.1" opacity="0.6" />
        <path d="M15.5 20h9M20 15.5v9" stroke={s} strokeWidth="2" strokeLinecap="round" />
      </g>
    ),
    edgeScale: 0.78,
    top: ({ s, a, uid }) => (
      <g>
        <defs>
          <pattern id={`${uid}-haz`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="3" height="6" fill={a} />
            <rect x="3" width="3" height="6" fill={s} />
          </pattern>
        </defs>
        <rect x="4" y="13" width="32" height="14" rx="2" fill={`url(#${uid}-haz)`} stroke={s} strokeWidth="1.4" />
      </g>
    ),
    side: ({ p, s, uid }) => (
      <g>
        <defs>
          <linearGradient id={`${uid}-sb`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f1f5f9" />
            <stop offset="1" stopColor="#475569" />
          </linearGradient>
        </defs>
        <polygon points={hexPoints(20, 20, 10)} fill={`url(#${uid}-sb)`} stroke={s} strokeWidth="1.4" />
        <path d="M16.5 20h7" stroke={s} strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="20" cy="20" r="0.9" fill={p} />
      </g>
    ),
    sideScale: 0.72,
    quarter: ({ s }) => (
      <g>
        <circle cx="20" cy="20" r="7" fill="#94a3b8" stroke={s} strokeWidth="1.6" />
        <circle cx="18.2" cy="18.2" r="2" fill="#f1f5f9" opacity="0.7" />
      </g>
    ),
    quarterScale: 0.42,
    bandLine: () => ({ color: 'rgba(0,0,0,0.42)', width: 1 })
  },

  /* Ruby — octagon-cut corners, marquise gems and gold prongs */
  ruby: {
    cornerScale: 0.86,
    corner: ({ p, s, a }) => (
      <g strokeLinejoin="round">
        <polygon points="14,5 26,5 35,14 35,26 26,35 14,35 5,26 5,14" fill={s} stroke={a} strokeWidth="1.5" />
        <polygon points="15.5,9.5 24.5,9.5 30.5,15.5 30.5,24.5 24.5,30.5 15.5,30.5 9.5,24.5 9.5,15.5" fill={p} />
        <path d="M15.5 9.5l4.5 10.5 4.5-10.5M30.5 15.5l-10.5 4.5 10.5 4.5M24.5 30.5l-4.5-10.5-4.5 10.5M9.5 24.5l10.5-4.5-10.5-4.5" stroke="#ffd1da" strokeWidth="0.65" fill="none" opacity="0.75" />
        <polygon points="17.2,15.5 22.8,15.5 24.5,20 20,22.8 15.5,20" fill="#ffd1da" opacity="0.5" />
      </g>
    ),
    edgeScale: 0.8,
    top: ({ p, s, a }) => (
      <g strokeLinejoin="round">
        <path d="M5 20Q20 6 35 20 20 34 5 20z" fill={a} />
        <path d="M8.5 20Q20 9.5 31.5 20 20 30.5 8.5 20z" fill={p} stroke={s} strokeWidth="0.9" />
        <path d="M8.5 20h23M20 11.5v17" stroke="#ffd1da" strokeWidth="0.6" opacity="0.75" />
      </g>
    ),
    side: ({ p, s, a }) => (
      <g strokeLinejoin="round">
        <path d="M20 6Q32 20 20 34 8 20 20 6z" fill={a} />
        <path d="M20 9.5Q29 20 20 30.5 11 20 20 9.5z" fill={p} stroke={s} strokeWidth="0.9" />
        <path d="M20 9.5v21M13.5 20h13" stroke="#ffd1da" strokeWidth="0.6" opacity="0.75" />
      </g>
    ),
    sideScale: 0.76,
    quarter: ({ s, a }) => (
      <g>
        <circle cx="20" cy="20" r="7" fill={a} stroke={s} strokeWidth="1.3" />
        <circle cx="18.2" cy="18.2" r="2.2" fill="#fff" opacity="0.6" />
      </g>
    ),
    quarterScale: 0.44,
    bandLine: f => ({ color: f.accent, width: 1 })
  },

  /* Imperial Jade — ruyi cloud scrolls, bi discs and pearls */
  jade: {
    cornerScale: 0.86,
    corner: ({ p, s }) => (
      <g>
        <g transform="rotate(-45 20 20)">
          <path
            d="M20 7.5c5.8 0 9 4 7.2 8.4 4.8-.9 7.5 4 4 7.5-2.6 2.6-6.2.9-7.1-1.3L20 31.5l-4.1-9.4c-.9 2.2-4.5 3.9-7.1 1.3-3.5-3.5-.8-8.4 4-7.5-1.8-4.4 1.4-8.4 7.2-8.4z"
            fill={s}
            stroke="#6b4e12"
            strokeWidth="0.95"
            strokeLinejoin="round"
          />
          <path d="M14.8 15.5c1.8-2.6 8.6-2.6 10.4 0" fill="none" stroke="#6b4e12" strokeWidth="0.95" />
        </g>
        <circle cx="20" cy="20" r="3" fill={p} stroke="#6b4e12" strokeWidth="0.6" />
      </g>
    ),
    edgeScale: 0.8,
    top: ({ p, s, a, uid }) => (
      <g>
        <defs>
          <radialGradient id={`${uid}-bi`} cx="0.35" cy="0.3" r="0.9">
            <stop offset="0" stopColor="#d1fae5" />
            <stop offset="0.5" stopColor={a} />
            <stop offset="1" stopColor="#047857" />
          </radialGradient>
        </defs>
        <circle cx="20" cy="20" r="12.5" fill={`url(#${uid}-bi)`} stroke={s} strokeWidth="1.5" />
        <circle cx="20" cy="20" r="4.5" fill="#08442f" stroke={s} strokeWidth="1.2" />
        <circle cx="5.5" cy="20" r="2" fill={p} />
        <circle cx="34.5" cy="20" r="2" fill={p} />
      </g>
    ),
    side: ({ p, s }) => (
      <g>
        {[10, 20, 30].map(y => (
          <g key={y}>
            <circle cx="20" cy={y} r="4.2" fill={p} stroke={s} strokeWidth="0.75" />
            <circle cx="18.8" cy={y - 1.3} r="1.2" fill="#fff" opacity="0.8" />
          </g>
        ))}
      </g>
    ),
    sideScale: 0.76,
    quarter: ({ p, s }) => (
      <g>
        <circle cx="20" cy="20" r="7.5" fill={p} stroke={s} strokeWidth="1.1" />
        <circle cx="17.6" cy="17.6" r="2.4" fill="#fff" opacity="0.8" />
      </g>
    ),
    quarterScale: 0.44,
    bandLine: f => ({ color: f.secondary, width: 1 })
  },

  /* Noir Deco — sunburst fans, ziggurats and tick rails */
  noir: {
    cornerScale: 0.86,
    corner: ({ p }) => (
      <g fill="none" stroke={p}>
        {Array.from({ length: 5 }, (_, k) => {
          const ang = Math.PI + (Math.PI / 2) * (k / 4);
          return <path key={k} d={`M33 33L${33 + 27 * Math.cos(ang)} ${33 + 27 * Math.sin(ang)}`} strokeWidth="1.4" />;
        })}
        <path d="M33 22a11 11 0 0 0-11 11" strokeWidth="1.8" />
        <path d="M33 13a20 20 0 0 0-20 20" strokeWidth="1.1" />
        <rect x="4" y="4" width="7" height="7" fill={p} stroke="none" />
      </g>
    ),
    edgeScale: 0.78,
    top: ({ p }) => (
      <g fill={p}>
        <rect x="7" y="25" width="26" height="3.5" />
        <rect x="11.5" y="18.5" width="17" height="3.5" />
        <rect x="16" y="12" width="8" height="3.5" />
        <rect x="19" y="6" width="2" height="4.5" />
      </g>
    ),
    side: ({ p }) => (
      <g fill={p}>
        <rect x="12" y="9" width="2.8" height="22" />
        <rect x="18.6" y="5" width="2.8" height="30" />
        <rect x="25.2" y="9" width="2.8" height="22" />
      </g>
    ),
    sideScale: 0.72,
    quarter: ({ p }) => <rect x="17.5" y="9" width="5" height="22" fill={p} />,
    quarterScale: 0.44,
    bandLine: () => ({ color: '#ffffff', width: 1 })
  },

  /* Celestial — subtle sun, crescent moon and compass stars */
  celestial: {
    cornerScale: 0.84,
    corner: ({ p, a }) => (
      <g>
        <path d={star4(20, 20, 13)} fill={p} />
        <path d={star4(20, 20, 5)} fill={a} />
      </g>
    ),
    edgeScale: 0.8,
    top: ({ p, uid }) => (
      <g>
        <defs>
          <radialGradient id={`${uid}-sun`} cx="0.4" cy="0.4" r="0.7">
            <stop offset="0" stopColor="#fffbeb" />
            <stop offset="0.6" stopColor={p} />
            <stop offset="1" stopColor="#f59e0b" />
          </radialGradient>
        </defs>
        {Array.from({ length: 12 }, (_, k) => {
          const ang = (Math.PI / 6) * k;
          const tip = k % 2 === 0 ? 15.5 : 12.2;
          const w = 0.2;
          const x1 = 20 + 8.2 * Math.cos(ang - w);
          const y1 = 20 + 8.2 * Math.sin(ang - w);
          const x2 = 20 + 8.2 * Math.cos(ang + w);
          const y2 = 20 + 8.2 * Math.sin(ang + w);
          return <polygon key={k} points={`${x1},${y1} ${20 + tip * Math.cos(ang)},${20 + tip * Math.sin(ang)} ${x2},${y2}`} fill={p} />;
        })}
        <circle cx="20" cy="20" r="7.5" fill={`url(#${uid}-sun)`} />
      </g>
    ),
    bottom: ({ p, s }) => (
      <g>
        <path d="M23.5 7a13 13 0 1 0 9.5 21 10.5 10.5 0 1 1-9.5-21z" fill={p} />
        <path d={star4(29, 12, 3.6)} fill={s} />
      </g>
    ),
    side: ({ p, s }) => (
      <g>
        <path d={star4(20, 20, 11.5)} fill={s} />
        <circle cx="20" cy="20" r="2.1" fill={p} />
      </g>
    ),
    sideScale: 0.74,
    quarter: ({ p }) => <path d={star4(20, 20, 10)} fill={p} />,
    quarterScale: 0.44,
    bandLine: f => ({ color: f.primary, style: 'dotted', width: 1 })
  },

  /* Orbital Horizon — ringed exoplanets, satellite and ice-tail comet */
  orbital: {
    cornerScale: 0.88,
    uprightCorners: true,
    corner: ({ p, s, a, uid }) => (
      <g>
        <defs>
          <radialGradient id={`${uid}-planet`} cx="0.35" cy="0.32" r="0.72">
            <stop offset="0" stopColor="#f8fafc" />
            <stop offset="0.5" stopColor={a} />
            <stop offset="1" stopColor={s} />
          </radialGradient>
        </defs>
        <path
          d="M6.5 20a13.5 4 0 0 1 27 0"
          fill="none"
          stroke={p}
          strokeWidth="1.4"
          opacity="0.65"
          transform="rotate(-24 20 20)"
        />
        <circle cx="20" cy="20" r="7.5" fill={`url(#${uid}-planet)`} stroke={s} strokeWidth="0.9" />
        <path d="M13.5 18.6c4 1.3 9 1.3 13 0" fill="none" stroke="#e0f2fe" strokeWidth="0.8" opacity="0.6" />
        <path
          d="M6.5 20a13.5 4 0 0 0 27 0"
          fill="none"
          stroke="#e0f2fe"
          strokeWidth="1.6"
          strokeLinecap="round"
          transform="rotate(-24 20 20)"
        />
      </g>
    ),
    edgeScale: 0.82,
    top: ({ p, s, a }) => (
      <g strokeLinejoin="round" strokeLinecap="round">
        <rect x="4" y="15" width="10" height="8" rx="1" fill={s} stroke={a} strokeWidth="1" />
        <rect x="26" y="15" width="10" height="8" rx="1" fill={s} stroke={a} strokeWidth="1" />
        <path d="M7.5 15v8M10.5 15v8M29.5 15v8M32.5 15v8M4 19h10M26 19h10" stroke={a} strokeWidth="0.65" opacity="0.7" />
        <line x1="14" y1="19" x2="26" y2="19" stroke={p} strokeWidth="1.6" />
        <rect x="16.5" y="12.5" width="7" height="13" rx="1.4" fill={p} stroke={s} strokeWidth="1" />
        <circle cx="20" cy="17.5" r="1.5" fill={a} />
      </g>
    ),
    bottom: ({ p, a, uid }) => (
      <g strokeLinecap="round">
        <defs>
          <linearGradient id={`${uid}-tail`} x1="0" y1="0.5" x2="1" y2="0.5">
            <stop offset="0" stopColor={a} stopOpacity="0" />
            <stop offset="0.55" stopColor={a} stopOpacity="0.65" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0.95" />
          </linearGradient>
        </defs>
        <path d="M6 15l20 4.5-20 1.5 16 4" fill="none" stroke={`url(#${uid}-tail)`} strokeWidth="1.9" />
        <path d="M9 18.8l17 1.2" stroke={p} strokeWidth="1" opacity="0.85" />
        <circle cx="28.5" cy="20" r="3.8" fill={a} opacity="0.45" />
        <circle cx="28.5" cy="20" r="2.2" fill="#f8fafc" />
      </g>
    ),
    side: ({ p, s, a }) => (
      <g fill="none" strokeLinecap="round">
        <path d="M22 7c-6 8-6 18 0 26" stroke={a} strokeWidth="1.2" strokeDasharray="2 2" />
        <circle cx="20" cy="20" r="3.2" fill={s} stroke={a} strokeWidth="1.3" />
        <circle cx="20" cy="20" r="1.2" fill={p} />
      </g>
    ),
    sideScale: 0.74,
    quarter: ({ p, a }) => (
      <g>
        <path d={star4(20, 20, 10, 0.24)} fill={a} />
        <circle cx="20" cy="20" r="2" fill={p} />
      </g>
    ),
    quarterScale: 0.44,
    bandLine: f => ({ color: f.accent, style: 'dashed', width: 1 })
  }
};

interface BoardFrameProps {
  frame?: BoardFrameConfig;
  /** Disable ornament motion (battery saver). */
  still?: boolean;
  children: React.ReactNode;
}

export const BoardFrame: React.FC<BoardFrameProps> = React.memo(({ frame, still, children }) => {
  const uid = useId().replace(/:/g, '');
  if (!frame) return <>{children}</>;

  const baseSet: OrnamentSet = frame.ornament === 'none' ? {} : ORNAMENTS[frame.ornament];
  const parts = frame.parts || {};
  const set: OrnamentSet = {
    ...baseSet,
    corner: parts.corners === false ? undefined : baseSet.corner,
    top: parts.edges === false ? undefined : baseSet.top,
    bottom: parts.edges === false ? undefined : baseSet.bottom,
    side: parts.sides === false ? undefined : baseSet.side,
    quarter: parts.studs === false ? undefined : baseSet.quarter,
    bandLine:
      frame.bandLine === false
        ? undefined
        : baseSet.bandLine || (frame.ornament === 'none' ? f => ({ color: f.innerLine, width: 1 }) : undefined)
  };
  const t = frame.thickness ?? 4.5;
  const colors: OrnamentColors = { p: frame.primary, s: frame.secondary, a: frame.accent, uid };
  const motionClass = !still && frame.motion ? `board-orn-${frame.motion === 'shimmer' ? 'pulse' : frame.motion}` : '';
  const animated = new Set<'corner' | 'edge' | 'side' | 'quarter'>(
    frame.animateAll ? ['corner', 'edge', 'side', 'quarter'] : set.animated || []
  );

  // Strictly contain all corner/edge/side inlays inside the bezel band so nothing protrudes.
  const offsetFor = (size: number) => Math.max(t * 0.04, (t - size) / 2);

  const sizes = [
    set.corner ? t * Math.min(set.cornerScale ?? 0.86, 0.9) : 0,
    set.top || set.bottom ? t * Math.min(set.edgeScale ?? 0.78, 0.82) : 0,
    set.side ? t * Math.min(set.sideScale ?? 0.74, 0.78) : 0,
    set.quarter ? t * Math.min(set.quarterScale ?? 0.44, 0.5) : 0
  ];

  const svg = (draw: Draw, key: string, animate: boolean) => (
    <svg
      viewBox="0 0 40 40"
      width="100%"
      height="100%"
      aria-hidden="true"
      className={animate ? motionClass : undefined}
      style={animate && motionClass ? { animationDelay: `${(key.length * 0.37 + key.charCodeAt(key.length - 1) * 0.11) % 2.4}s` } : undefined}
    >
      {draw({ ...colors, uid: `${uid}-${key}` })}
    </svg>
  );

  const ornamentBox = (
    key: string,
    draw: Draw,
    size: number,
    place: React.CSSProperties,
    rotate = 0,
    kind: 'corner' | 'edge' | 'side' | 'quarter'
  ) => (
    <div
      key={key}
      className="absolute pointer-events-none"
      style={{
        width: `${size}%`,
        aspectRatio: '1 / 1',
        zIndex: 3,
        filter: frame.glow ? `drop-shadow(0 0 2px ${frame.glow})` : 'drop-shadow(0 1px 1px rgba(0,0,0,0.4))',
        ...place
      }}
    >
      <div className="w-full h-full" style={{ transform: rotate ? `rotate(${rotate}deg)` : undefined }}>
        {svg(draw, key, animated.has(kind))}
      </div>
    </div>
  );

  const ornaments: React.ReactNode[] = [];

  if (set.corner) {
    const sz = sizes[0];
    const m = `${offsetFor(sz)}%`;
    const rot = (deg: number) => (set.uprightCorners ? 0 : deg);
    ornaments.push(
      ornamentBox('c-tl', set.corner, sz, { top: 0, left: 0, marginTop: m, marginLeft: m }, rot(0), 'corner'),
      ornamentBox('c-tr', set.corner, sz, { top: 0, right: 0, marginTop: m, marginRight: m }, rot(90), 'corner'),
      ornamentBox('c-br', set.corner, sz, { bottom: 0, right: 0, marginBottom: m, marginRight: m }, rot(180), 'corner'),
      ornamentBox('c-bl', set.corner, sz, { bottom: 0, left: 0, marginBottom: m, marginLeft: m }, rot(270), 'corner')
    );
  }

  if (set.top || set.bottom) {
    const sz = sizes[1];
    const m = `${offsetFor(sz)}%`;
    const top = set.top || set.bottom!;
    const bottom = set.bottom || set.top!;
    ornaments.push(
      ornamentBox('e-t', top, sz, { top: 0, left: `${50 - sz / 2}%`, marginTop: m }, 0, 'edge'),
      ornamentBox('e-b', bottom, sz, { bottom: 0, left: `${50 - sz / 2}%`, marginBottom: m }, 0, 'edge')
    );
  }

  if (set.side) {
    const sz = sizes[2];
    const m = `${offsetFor(sz)}%`;
    ornaments.push(
      ornamentBox('s-l', set.side, sz, { left: 0, top: '50%', marginLeft: m, transform: 'translateY(-50%)' }, 0, 'side'),
      ornamentBox('s-r', set.side, sz, { right: 0, top: '50%', marginRight: m, transform: 'translateY(-50%)' }, 0, 'side')
    );
  }

  if (set.quarter) {
    const sz = sizes[3];
    const m = `${offsetFor(sz)}%`;
    const along = [25, 75];
    along.forEach(pct => {
      ornaments.push(
        ornamentBox(`q-t${pct}`, set.quarter!, sz, { top: 0, left: `calc(${pct}% - ${sz / 2}%)`, marginTop: m }, 0, 'quarter'),
        ornamentBox(`q-b${pct}`, set.quarter!, sz, { bottom: 0, left: `calc(${pct}% - ${sz / 2}%)`, marginBottom: m }, 0, 'quarter'),
        ornamentBox(`q-l${pct}`, set.quarter!, sz, { left: 0, top: `${pct}%`, marginLeft: m, transform: 'translateY(-50%)' }, 0, 'quarter'),
        ornamentBox(`q-r${pct}`, set.quarter!, sz, { right: 0, top: `${pct}%`, marginRight: m, transform: 'translateY(-50%)' }, 0, 'quarter')
      );
    });
  }

  const radius = frame.radius ?? 10;
  const line = set.bandLine?.(frame);
  const miterGroove = frame.frosted ? 'rgba(15, 23, 42, 0.14)' : 'rgba(0, 0, 0, 0.36)';
  const miterHi = frame.frosted ? 'rgba(255, 255, 255, 0.36)' : 'rgba(255, 255, 255, 0.11)';

  const miterCorner = (key: string, place: React.CSSProperties, flipX: boolean) => (
    <div
      key={key}
      className="absolute pointer-events-none"
      style={{ width: `${t}%`, aspectRatio: '1 / 1', zIndex: 2, ...place }}
    >
      <svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden="true">
        <line
          x1={flipX ? 40 : 0}
          y1={0}
          x2={flipX ? 0 : 40}
          y2={40}
          stroke={miterGroove}
          strokeWidth="1.2"
        />
        <line
          x1={flipX ? 41.2 : 1.2}
          y1={0}
          x2={flipX ? 1.2 : 41.2}
          y2={40}
          stroke={miterHi}
          strokeWidth="0.9"
        />
      </svg>
    </div>
  );

  const shadows = [
    `0 0 0 1px ${frame.rim}`,
    'inset 0 1px 0 rgba(255,255,255,0.22)',
    'inset 0 -1px 0 rgba(0,0,0,0.32)',
    frame.glow ? `0 0 22px 1px ${frame.glow}` : '',
    '0 20px 40px -16px rgba(0,0,0,0.55)'
  ].filter(Boolean);

  return (
    <div className="w-full" style={{ padding: '2px' }}>
      <div
        className="relative w-full overflow-hidden"
        data-board-frame={frame.ornament}
        style={{
          padding: `${t}%`,
          background: frame.plating,
          borderRadius: radius,
          boxShadow: shadows.join(', '),
          backdropFilter: frame.frosted ? 'blur(14px) saturate(1.4)' : undefined,
          WebkitBackdropFilter: frame.frosted ? 'blur(14px) saturate(1.4)' : undefined
        }}
      >
        {/* 45-degree mitered corner seams */}
        {miterCorner('m-tl', { top: 0, left: 0 }, false)}
        {miterCorner('m-tr', { top: 0, right: 0 }, true)}
        {miterCorner('m-br', { bottom: 0, right: 0 }, false)}
        {miterCorner('m-bl', { bottom: 0, left: 0 }, true)}

        {/* Inset filigree / hairline running around the bezel */}
        {line && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              margin: `${t * 0.28}%`,
              border: `${line.width ?? 1}px ${line.style ?? 'solid'} ${line.color}`,
              borderRadius: Math.max(radius - 3, 0),
              opacity: 0.68
            }}
          />
        )}

        {/* Moving sheen across metallic / crystal bands */}
        {frame.motion === 'shimmer' && !still && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden" style={{ borderRadius: radius }}>
            <div className="board-frame-sheen absolute inset-0" />
          </div>
        )}

        <div
          className="relative"
          style={{
            zIndex: 1,
            borderRadius: Math.max(radius - 5, 2),
            boxShadow: `0 0 0 1px ${frame.innerLine}, 0 0 0 2px rgba(0,0,0,0.28), inset 0 1px 2px rgba(0,0,0,0.18)`
          }}
        >
          {children}
        </div>

        {ornaments}
      </div>
    </div>
  );
});

BoardFrame.displayName = 'BoardFrame';
