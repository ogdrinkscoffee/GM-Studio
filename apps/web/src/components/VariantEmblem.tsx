import React from 'react';
import { VariantId } from '../types/chess';

interface VariantEmblemProps {
  variantId: VariantId;
  sizePx?: number;
  className?: string;
}

interface EmblemConfig {
  bgGradient: string;
  borderColor: string;
  icon: (color: string) => React.ReactNode;
}

/** Exact symmetric 5-point star path so stars never twist or skew. */
function emblemStar5(cx: number, cy: number, outerR: number, innerR: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (-Math.PI / 2) + (i * Math.PI) / 5;
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`);
  }
  return `M${pts.join(' L')} Z`;
}

/** Smooth non-self-intersecting crescent path (tips facing right, plump classic curve). */
function emblemCrescent(cx: number, cy: number, outerR: number, innerOffset: number): string {
  const tipX = cx + outerR * 0.5;
  const dy = outerR * Math.sqrt(1 - 0.5 * 0.5);
  const topY = cy - dy;
  const botY = cy + dy;
  const cX = cx - outerR * innerOffset;
  return [
    `M${tipX.toFixed(2)} ${topY.toFixed(2)}`,
    `A${outerR.toFixed(2)} ${outerR.toFixed(2)} 0 1 0 ${tipX.toFixed(2)} ${botY.toFixed(2)}`,
    `C${cX.toFixed(2)} ${(cy + dy * 0.72).toFixed(2)} ${cX.toFixed(2)} ${(cy - dy * 0.72).toFixed(2)} ${tipX.toFixed(2)} ${topY.toFixed(2)}`,
    'Z'
  ].join(' ');
}

/** Reusable aspect-accurate mini chess grid + unobstructed label beneath. */
function MiniBoardBadge({
  x,
  y,
  w,
  h,
  cols,
  rows,
  frameFill,
  frameStroke,
  tileColor,
  label,
  labelColor,
  fontSize = 6.2
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  cols: number;
  rows: number;
  frameFill: string;
  frameStroke: string;
  tileColor: string;
  label?: string;
  labelColor?: string;
  fontSize?: number;
}) {
  const pad = 1.6;
  const cw = (w - pad * 2) / cols;
  const ch = (h - pad * 2) / rows;
  const tiles: React.ReactNode[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r + c) % 2 === 0) {
        tiles.push(
          <rect
            key={`${r}-${c}`}
            x={x + pad + c * cw}
            y={y + pad + r * ch}
            width={cw}
            height={ch}
            fill={tileColor}
            rx={0.25}
          />
        );
      }
    }
  }
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={2.2} fill={frameFill} stroke={frameStroke} strokeWidth="1.4" />
      {tiles}
      {label && (
        <text
          x="16"
          y="27.2"
          fill={labelColor || '#f8fafc'}
          fontSize={fontSize}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fontWeight="800"
          textAnchor="middle"
          letterSpacing="-0.2"
        >
          {label}
        </text>
      )}
    </g>
  );
}

/** Shared sculpted left-facing knight bust silhouette (clean eye + subtle nostril). */
const KNIGHT_HEAD_D =
  'M11 26 C11.6 22.4 13.2 19.6 15.1 17.8 C13.2 18.2 11.4 18.8 9.8 19.2 C8.6 19.5 7.6 18.8 7.7 17.6 C7.8 16.4 8.6 15.3 9.9 14.3 L12.7 12.1 L11.7 9.4 C11.6 8.8 12.2 8.5 12.8 8.8 L14.9 9.9 L15.9 7.8 C16.2 7.3 16.8 7.4 17.2 8 L18.5 9.8 C22.5 10.7 25.1 14 25.2 19.1 C25.3 22 24.6 24.2 23.8 26 Z';

const EMBLEM_CONFIGS: Record<VariantId, EmblemConfig> = {
  standard: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(245, 158, 11, 0.24), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(245, 158, 11, 0.38)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M7.5 23h17v2.4a1.2 1.2 0 0 1-1.2 1.2H8.7a1.2 1.2 0 0 1-1.2-1.2V23z" fill="#f59e0b" />
        <path d="M8.5 21.2L6.2 11.8l5.5 4.2L16 8l4.3 8 5.5-4.2-2.3 9.4H8.5z" fill="#fef3c7" stroke="#d97706" strokeWidth="1.25" strokeLinejoin="round" />
        <circle cx="6.1" cy="10.4" r="1.45" fill="#fbbf24" />
        <circle cx="16" cy="6.6" r="1.65" fill="#fde68a" />
        <circle cx="25.9" cy="10.4" r="1.45" fill="#fbbf24" />
        <circle cx="16" cy="17.8" r="1.4" fill="#d97706" />
      </svg>
    )
  },

  chaturanga: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(217, 119, 6, 0.26), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(217, 119, 6, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Royal Howdah Dome */}
        <path d="M13 11.2c0-2.8 2-4.6 4.8-4.6s4.8 1.8 4.8 4.6H13z" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1" strokeLinejoin="round" />
        <circle cx="17.8" cy="5.5" r="1.2" fill="#fde68a" />
        {/* Sculpted Indian War Elephant (Gaja) */}
        <path d="M9.5 14.5C11.2 11.4 14.2 10.6 18 10.6c4.2 0 7.4 2.6 7.4 7v7.2a1.2 1.2 0 0 1-1.2 1.2h-2.4v-4.2h-4.6V26h-2.6a1.2 1.2 0 0 1-1.2-1.2v-3.6c-1.8 1.6-4.4 2-6.1.6-1.4-1.2-1.4-3.3-.2-4.2.8-.6 1.8-.3 1.9.5.1.7.9.9 1.6.1.6-.7.5-2.1-.6-2.5-.6-.2-.8-.7-.5-1.2z" fill="#fbbf24" stroke="#b45309" strokeWidth="1.05" strokeLinejoin="round" />
        {/* Ear & Tusk */}
        <path d="M16.2 13.8c2-.9 4.5.3 4.8 2.6.2 1.8-1.1 3.3-2.9 3.3-1.4 0-2.4-.9-2.6-2.2" fill="#f59e0b" stroke="#92400e" strokeWidth="0.95" strokeLinecap="round" />
        <path d="M11.6 19.6c-1.3 1.2-2.7 1.4-4 1" stroke="#fef3c7" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="12.6" cy="14.9" r="1.05" fill="#1e293b" />
      </svg>
    )
  },

  chess960: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(99, 102, 241, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(99, 102, 241, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <rect x="6" y="6" width="20" height="20" rx="4.5" fill="#4f46e5" fillOpacity="0.35" stroke="#a5b4fc" strokeWidth="1.5" />
        <circle cx="11.2" cy="11.2" r="1.8" fill="#e0e7ff" />
        <circle cx="20.8" cy="11.2" r="1.8" fill="#e0e7ff" />
        <circle cx="16" cy="16" r="1.95" fill="#fde68a" />
        <circle cx="11.2" cy="20.8" r="1.8" fill="#e0e7ff" />
        <circle cx="20.8" cy="20.8" r="1.8" fill="#e0e7ff" />
      </svg>
    )
  },

  king_of_the_hill: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(234, 179, 8, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(234, 179, 8, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M4.5 26.2L12.2 17h7.6l7.7 9.2H4.5z" fill="#854d0e" fillOpacity="0.55" />
        <path d="M7.5 26.2L13.5 18l2.5-3 2.5 3 6 8.2H7.5z" fill="#ca8a04" />
        <path d="M12.2 18.4L16 13.6l3.8 4.8h-7.6z" fill="#fde047" />
        <path d="M11.6 12.6L10.4 8.2l3.4 2.1L16 6.8l2.2 3.5 3.4-2.1-1.2 4.4h-8.8z" fill="#fef9c3" stroke="#ca8a04" strokeWidth="1.05" strokeLinejoin="round" />
        <circle cx="16" cy="5.6" r="1.2" fill="#fef08a" />
      </svg>
    )
  },

  three_check: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(249, 115, 22, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(249, 115, 22, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Three clean spaced lightning bolts */}
        <path d="M8.8 5.2L5.5 12.4h2.8L7 18.5l4.6-7.6H8.8l1.6-5.7H8.8z" fill="#fb923c" />
        <path d="M16.2 4.2l-3.4 7.8h3l-1.3 6.8 5-8.4h-3l1.7-6.2h-2z" fill="#fef08a" />
        <path d="M23.6 5.2l-3.3 7.2h2.8l-1.3 6.1 4.6-7.6h-2.8l1.6-5.7h-1.6z" fill="#fdba74" />
        {/* King collar pedestal */}
        <path d="M9.5 23.2l1.2-3.2h10.6l1.2 3.2H9.5z" fill="#fed7aa" stroke="#ea580c" strokeWidth="1" strokeLinejoin="round" />
        <rect x="7" y="23.2" width="18" height="3.2" rx="1.4" fill="#ea580c" />
      </svg>
    )
  },

  atomic: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(239, 68, 68, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(239, 68, 68, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <ellipse cx="16" cy="16" rx="11.2" ry="4.6" transform="rotate(30 16 16)" stroke="#fca5a5" strokeWidth="1.35" />
        <ellipse cx="16" cy="16" rx="11.2" ry="4.6" transform="rotate(-30 16 16)" stroke="#fca5a5" strokeWidth="1.35" />
        <ellipse cx="16" cy="16" rx="11.2" ry="4.6" transform="rotate(90 16 16)" stroke="#f87171" strokeWidth="1.25" strokeOpacity="0.85" />
        <circle cx="16" cy="16" r="3.4" fill="#ef4444" stroke="#fef2f2" strokeWidth="1.1" />
        {/* Diagonal orbital electrons instead of '+' ticks */}
        <circle cx="24.5" cy="11.2" r="1.4" fill="#fecaca" />
        <circle cx="7.5" cy="20.8" r="1.4" fill="#fecaca" />
        <circle cx="16" cy="4.8" r="1.4" fill="#fde68a" />
      </svg>
    )
  },

  horde: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(34, 197, 94, 0.26), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(34, 197, 94, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <circle cx="8.6" cy="12" r="2.2" fill="#86efac" />
        <path d="M5.8 20.6c.2-3 1.4-4.8 2.8-4.8s2.6 1.8 2.8 4.8H5.8z" fill="#4ade80" />
        <circle cx="23.4" cy="12" r="2.2" fill="#86efac" />
        <path d="M20.6 20.6c.2-3 1.4-4.8 2.8-4.8s2.6 1.8 2.8 4.8h-5.6z" fill="#4ade80" />
        <circle cx="16" cy="8.4" r="2.7" fill="#dcfce7" stroke="#16a34a" strokeWidth="0.9" />
        <path d="M12.2 20.6c.2-4.2 1.8-6.8 3.8-6.8s3.6 2.6 3.8 6.8h-7.6z" fill="#22c55e" stroke="#bbf7d0" strokeWidth="0.8" />
        <rect x="4.5" y="21.4" width="23" height="4.4" rx="2" fill="#15803d" stroke="#86efac" strokeWidth="0.9" />
        <path d="M8 23.6h16" stroke="#dcfce7" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    )
  },

  antichess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(168, 85, 247, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(168, 85, 247, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Clean curved flip arc hugging below inverted crown */}
        <path d="M5.2 14.2A11 11 0 0 1 25.8 11.4" stroke="#f472b6" strokeWidth="1.75" strokeLinecap="round" />
        <path d="M26.5 9.2l.4 3.6-3.4-1.2" fill="#f472b6" />
        {/* Crisp centered inverted crown (zero overlap) */}
        <g transform="translate(16 17.5) rotate(180) scale(0.76) translate(-16 -16)">
          <path d="M7 22h18v2.6H7z" fill="#a855f7" />
          <path d="M8 20.4l-2-8.4 5.5 3.6L16 8.2l4.5 7.4L26 12l-2 8.4H8z" fill="#f3e8ff" stroke="#9333ea" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="6" cy="11" r="1.5" fill="#c084fc" />
          <circle cx="16" cy="7" r="1.8" fill="#c084fc" />
          <circle cx="26" cy="11" r="1.5" fill="#c084fc" />
        </g>
      </svg>
    )
  },

  racing_kings: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(56, 189, 248, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(56, 189, 248, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Crisp checkered flag tucked cleanly behind upper-left */}
        <path d="M6.2 25.2V6.8" stroke="#e2e8f0" strokeWidth="1.8" strokeLinecap="round" />
        <g>
          <rect x="7.5" y="6.8" width="3.5" height="3.2" fill="#e0f2fe" />
          <rect x="11" y="6.8" width="3.5" height="3.2" fill="#0f172a" />
          <rect x="14.5" y="6.8" width="3.5" height="3.2" fill="#e0f2fe" />
          <rect x="7.5" y="10" width="3.5" height="3.2" fill="#0f172a" />
          <rect x="11" y="10" width="3.5" height="3.2" fill="#38bdf8" />
          <rect x="14.5" y="10" width="3.5" height="3.2" fill="#0f172a" />
          <rect x="7.5" y="13.2" width="3.5" height="3.2" fill="#e0f2fe" />
          <rect x="11" y="13.2" width="3.5" height="3.2" fill="#0f172a" />
          <rect x="14.5" y="13.2" width="3.5" height="3.2" fill="#38bdf8" />
        </g>
        <rect x="7.5" y="6.8" width="10.5" height="9.6" rx="0.8" stroke="#7dd3fc" strokeWidth="0.9" />
        {/* Clean sculpted racing knight positioned bottom-right with zero overlap */}
        <g transform="translate(8.5 7.2) scale(0.74)">
          <path d={KNIGHT_HEAD_D} fill="#f0f9ff" stroke="#0284c7" strokeWidth="1.65" strokeLinejoin="round" />
          <circle cx="13.1" cy="13.3" r="1.0" fill="#0284c7" />
          <circle cx="9.6" cy="17.1" r="0.65" fill="#0369a1" />
        </g>
      </svg>
    )
  },

  crazyhouse: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(236, 72, 153, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(236, 72, 153, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Smooth circular reserve drop-loop arrow (zero '+' cross on piece!) */}
        <path d="M16 5.6A10.4 10.4 0 1 1 6.4 20" stroke="#f472b6" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M5.2 17.6l1.3 3.6 3.5-1.5" stroke="#f472b6" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        {/* Sculpted dropping pawn */}
        <circle cx="16" cy="12.5" r="2.9" fill="#fbcfe8" stroke="#db2777" strokeWidth="1.15" />
        <path d="M12.2 21.8c.3-3.4 1.6-5.5 3.8-5.5s3.5 2.1 3.8 5.5h-7.6z" fill="#ec4899" stroke="#fbcfe8" strokeWidth="0.95" strokeLinejoin="round" />
        <rect x="11" y="21.6" width="10" height="2.4" rx="1.1" fill="#be185d" />
      </svg>
    )
  },

  fog_of_war: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(148, 163, 184, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(148, 163, 184, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M9.5 14.5l1.6-5 4.9 3.2L20.9 9.5l1.6 5H9.5z" fill="#cbd5e1" fillOpacity="0.45" stroke="#e2e8f0" strokeOpacity="0.4" strokeWidth="1" strokeLinejoin="round" />
        <circle cx="16" cy="8.2" r="1.4" fill="#f8fafc" fillOpacity="0.6" />
        <path d="M5 17.2c3-2 6 2 9 0s6-2 9 0 3.2-1 4 0" stroke="#94a3b8" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M4 21.6c3.8-2 6.6 2 10.2 0s6.6-2 10.2 0 2.8-1 3.6 0" stroke="#cbd5e1" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M6.8 25.8c3-1.4 5.8 1.4 9.2 0s6.2-1.4 9.2 0" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />
      </svg>
    )
  },

  duck_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(245, 158, 11, 0.34), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(245, 158, 11, 0.5)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Clean sculpted golden duck */}
        <path d="M8.8 19.2c0 3.9 3.4 6.6 8.8 6.6 5.2 0 8.6-2.5 8.8-6.4.1-2-1.3-3.4-2.8-3.5l-1.8-.1c-.8 0-1.4-.5-1.3-1.3.4-3.2-1.3-6.4-4.8-6.4-3.1 0-4.9 2.3-4.6 5.1.1 1.1-.4 2-1.2 2.7-.8.7-1.1 1.9-1.1 3.3z" fill="#facc15" stroke="#d97706" strokeWidth="1.25" strokeLinejoin="round" />
        <path d="M16.2 19.2c2.4 0 4.6 1 5.4 2.5" stroke="#ca8a04" strokeWidth="1.25" strokeLinecap="round" />
        <path d="M11.6 12.2c-2.6-.2-5.1.7-5.2 1.8-.1 1 2.2 1.6 5.2 1.1z" fill="#f97316" stroke="#c2410c" strokeWidth="0.95" strokeLinejoin="round" />
        <circle cx="14.2" cy="11.2" r="1.15" fill="#0f172a" />
        <circle cx="13.8" cy="10.8" r="0.38" fill="#ffffff" />
      </svg>
    )
  },

  absorption: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(16, 185, 129, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(16, 185, 129, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M16 6a10 10 0 0 1 9.5 6.9" stroke="#6ee7b7" strokeWidth="2" strokeLinecap="round" />
        <path d="M16 26a10 10 0 0 1-9.5-6.9" stroke="#6ee7b7" strokeWidth="2" strokeLinecap="round" />
        <path d="M22 16a6 6 0 0 1-6 6" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M10 16a6 6 0 0 1 6-6" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="16" cy="16" r="3.6" fill="#34d399" stroke="#ecfdf5" strokeWidth="1" />
        <circle cx="25.6" cy="16" r="1.5" fill="#a7f3d0" />
        <circle cx="6.4" cy="16" r="1.5" fill="#a7f3d0" />
      </svg>
    )
  },

  knightmare: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(139, 92, 246, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(139, 92, 246, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Swept Pegasus Wing behind knight */}
        <path d="M16 16.5c3.4-3.8 7.4-5.4 11.4-5.4-1.2 2.8-3.4 5-6.4 6.2 2.4-.2 4.4-.1 5.8.6-1.8 2-4.6 3-7.8 2.8l-3-4.2z" fill="#a78bfa" stroke="#ede9fe" strokeWidth="0.95" strokeLinejoin="round" />
        {/* Sculpted Knight */}
        <g transform="translate(-0.8 1) scale(0.95)">
          <path d={KNIGHT_HEAD_D} fill="#ddd6fe" stroke="#7c3aed" strokeWidth="1.35" strokeLinejoin="round" />
          <circle cx="13.1" cy="13.3" r="1.0" fill="#5b21b6" />
          <circle cx="9.6" cy="17.1" r="0.6" fill="#5b21b6" />
        </g>
        {/* Tiny golden crown */}
        <path d="M10.5 7.4L9.7 4.6l2.4 1.6L13.8 4l1.7 2.2 2.4-1.6-.8 2.8h-6.6z" fill="#fbbf24" stroke="#b45309" strokeWidth="0.7" strokeLinejoin="round" />
      </svg>
    )
  },

  pawns_only: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(202, 138, 4, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(202, 138, 4, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Crisp symmetric promotion star cleanly above pawn */}
        <path d={emblemStar5(16, 8.2, 4.4, 1.9)} fill="#fef08a" stroke="#ca8a04" strokeWidth="0.95" strokeLinejoin="round" />
        {/* Clean sculpted pawn */}
        <circle cx="16" cy="16.2" r="2.9" fill="#fde047" stroke="#ca8a04" strokeWidth="1.1" />
        <path d="M12.2 24.4c.4-3 1.7-5 3.8-5s3.4 2 3.8 5h-7.6z" fill="#eab308" stroke="#a16207" strokeWidth="0.9" strokeLinejoin="round" />
        <rect x="10.4" y="24.2" width="11.2" height="2.6" rx="1.2" fill="#ca8a04" />
      </svg>
    )
  },

  queens_mayhem: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(244, 63, 94, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(244, 63, 94, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M6 23h20v2.5a1.2 1.2 0 0 1-1.2 1.2H7.2A1.2 1.2 0 0 1 6 25.5V23z" fill="#e11d48" />
        <path d="M6.8 21.4L5.2 10.6l5 4.8L16 6.8l5.8 8.6 5-4.8-1.6 10.8H6.8z" fill="#ffe4e6" stroke="#f43f5e" strokeWidth="1.35" strokeLinejoin="round" />
        <circle cx="5.2" cy="9.6" r="1.4" fill="#fb7185" />
        <circle cx="16" cy="5.8" r="1.6" fill="#fda4af" />
        <circle cx="26.8" cy="9.6" r="1.4" fill="#fb7185" />
        <circle cx="16" cy="18.2" r="1.5" fill="#e11d48" />
      </svg>
    )
  },

  peasant_revolt: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(180, 83, 9, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(180, 83, 9, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Scythe shaft + curved blade */}
        <path d="M8.5 25.5L22.5 8.2" stroke="#fde68a" strokeWidth="2" strokeLinecap="round" />
        <path d="M22.5 8.2c-2.6-1.8-6.4-2.2-9.5-1.2 2.4.8 4.4 2 6 3.8z" fill="#f59e0b" stroke="#b45309" strokeWidth="0.9" strokeLinejoin="round" />
        {/* Proper 3-prong pitchfork */}
        <path d="M23.5 25.5L12.5 11.8" stroke="#fde68a" strokeWidth="2" strokeLinecap="round" />
        <g transform="translate(10.8 9.8) rotate(-39)">
          <path d="M-3.5 1.8V-3.2M0 1.8V-4.2M3.5 1.8V-3.2M-3.5 1.6c0 1.8 7 1.8 7 0" stroke="#fbbf24" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>
    )
  },

  almost_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(14, 165, 233, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(14, 165, 233, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Knight crest rising seamlessly out of Rook battlement */}
        <g transform="translate(2.2 -1) scale(0.84)">
          <path d={KNIGHT_HEAD_D} fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.45" strokeLinejoin="round" />
          <circle cx="13.1" cy="13.3" r="1.05" fill="#0284c7" />
          <circle cx="9.6" cy="17.1" r="0.65" fill="#0369a1" />
        </g>
        {/* Solid Rook Battlement Base */}
        <path d="M7.5 19.8h3.4v2h3.2v-2h3.8v2h3.2v-2h3.4v3.4l-1.5 1.4H9l-1.5-1.4v-3.4z" fill="#38bdf8" stroke="#0369a1" strokeWidth="1" strokeLinejoin="round" />
        <rect x="8.5" y="24.2" width="15" height="2.8" rx="1.2" fill="#0284c7" />
      </svg>
    )
  },

  grand_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(132, 204, 22, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(132, 204, 22, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <polygon points="16,4.5 26.2,9.8 5.8,9.8" fill="#84cc16" stroke="#d9f99d" strokeWidth="1.15" strokeLinejoin="round" />
        <rect x="6.5" y="9.8" width="19" height="2.4" rx="0.8" fill="#65a30d" />
        <rect x="8.8" y="12.2" width="3" height="11.4" rx="0.6" fill="#bef264" />
        <rect x="14.5" y="12.2" width="3" height="11.4" rx="0.6" fill="#bef264" />
        <rect x="20.2" y="12.2" width="3" height="11.4" rx="0.6" fill="#bef264" />
        <rect x="6" y="23.6" width="20" height="3" rx="1" fill="#4d7c0f" stroke="#a3e635" strokeWidth="0.8" />
      </svg>
    )
  },

  upside_down: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(244, 114, 182, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(244, 114, 182, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M10.5 24.5V7.5m0 0l-4 4.2m4-4.2l4 4.2" stroke="#f9a8d4" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M21.5 7.5v17m0 0l4-4.2m-4 4.2l-4-4.2" stroke="#ec4899" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  },

  endgame_lucena: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(2, 132, 199, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(2, 132, 199, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Arch bridge protecting advancing pawn */}
        <path d="M5 24.5h22" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M6.5 24.5c2.2-8.2 16.8-8.2 19 0" stroke="#7dd3fc" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="16" cy="10.2" r="2.7" fill="#fef08a" stroke="#ca8a04" strokeWidth="1" />
        <path d="M13.6 19.6l.8-5.4h3.2l.8 5.4h-4.8z" fill="#e0f2fe" stroke="#0284c7" strokeWidth="0.9" strokeLinejoin="round" />
      </svg>
    )
  },

  checkless: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(225, 29, 72, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(225, 29, 72, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Crown behind prohibition barrier */}
        <path d="M10.5 20.5l-1-6.5 3.6 2.8L16 11.2l2.9 5.6 3.6-2.8-1 6.5h-11z" fill="#fecdd3" fillOpacity="0.55" />
        <circle cx="16" cy="16" r="10" stroke="#f43f5e" strokeWidth="2.3" />
        <path d="M9.2 9.2l13.6 13.6" stroke="#f43f5e" strokeWidth="2.3" strokeLinecap="round" />
      </svg>
    )
  },

  anti_queen: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(217, 70, 239, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(217, 70, 239, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Corner targeting brackets (no '+' crosshair!) */}
        <path d="M6.5 11.5V8a1.5 1.5 0 0 1 1.5-1.5h3.5M20.5 6.5H24a1.5 1.5 0 0 1 1.5 1.5v3.5M25.5 20.5V24a1.5 1.5 0 0 1-1.5 1.5h-3.5M11.5 25.5H8a1.5 1.5 0 0 1-1.5-1.5v-3.5" stroke="#f0abfc" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        {/* Centered Queen Crown */}
        <path d="M10.4 20.5l-1-6.2 3.4 2.6L16 11.4l3.2 5.5 3.4-2.6-1 6.2H10.4z" fill="#e879f9" stroke="#fae8ff" strokeWidth="1" strokeLinejoin="round" />
        <rect x="10.2" y="21.4" width="11.6" height="2.2" rx="1" fill="#c026d3" />
      </svg>
    )
  },

  extinction: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(234, 88, 12, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(234, 88, 12, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M24.8 7.2L11.2 20.8" stroke="#fb923c" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M20.5 6.8l-5 5M25.2 11.8l-4.5 4.5" stroke="#fed7aa" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="10.4" cy="21.6" r="4.6" fill="#ea580c" stroke="#fed7aa" strokeWidth="1.15" />
        <circle cx="9.2" cy="20.4" r="1.4" fill="#fde68a" fillOpacity="0.85" />
      </svg>
    )
  },

  giveaway: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(244, 63, 94, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(244, 63, 94, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Diagonal-ribbon gift parcel (zero '+' cross!) */}
        <path d="M16 11.6c-2.2-3.4-5.6-3.8-5.6-1 0 2 3.2 2.4 5.6 1zm0 0c2.2-3.4 5.6-3.8 5.6-1 0 2-3.2 2.4-5.6 1z" fill="#fda4af" stroke="#ffe4e6" strokeWidth="0.9" strokeLinejoin="round" />
        <rect x="7" y="12.6" width="18" height="12.6" rx="2.5" fill="#e11d48" stroke="#fda4af" strokeWidth="1.1" />
        <path d="M7.6 22.8L18.6 12.6h4.2L9.4 25.2z" fill="#ffe4e6" fillOpacity="0.9" />
        <path d="M13 12.6h6" stroke="#fda4af" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    )
  },

  gladiator: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(234, 179, 8, 0.32), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(234, 179, 8, 0.5)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Gladiator scutum shield with diagonal brass chevron & diamond boss (zero cross!) */}
        <path d="M16 4.8l8.6 3.6v7.8c0 5.6-3.8 9.2-8.6 11-4.8-1.8-8.6-5.4-8.6-11V8.4L16 4.8z" fill="#b45309" stroke="#fde047" strokeWidth="1.45" strokeLinejoin="round" />
        <path d="M10.4 13.8l5.6 4.2 5.6-4.2M10.4 18.4l5.6 4.2 5.6-4.2" stroke="#fef08a" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <polygon points="16,9.2 18.8,12 16,14.8 13.2,12" fill="#fde047" stroke="#78350f" strokeWidth="0.9" />
      </svg>
    )
  },

  blindfold: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(99, 102, 241, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(99, 102, 241, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M5.2 17.4c2.4-4 6.6-5.8 10.8-5.8s8.4 1.8 10.8 5.8c-2.4 4-6.6 5.8-10.8 5.8s-8.4-1.8-10.8-5.8z" fill="#4338ca" stroke="#a5b4fc" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M10.8 17.4h10.4" stroke="#e0e7ff" strokeWidth="2.1" strokeLinecap="round" />
        <circle cx="16" cy="8.4" r="2.2" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="0.9" />
        <path d="M11.6 6.4l1.4 1.2M20.4 6.4L19 7.6" stroke="#7dd3fc" strokeWidth="1.25" strokeLinecap="round" />
      </svg>
    )
  },

  los_alamos: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(20, 184, 166, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(20, 184, 166, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <MiniBoardBadge x={7.5} y={4.8} w={17} h={17} cols={6} rows={6} frameFill="#0f766e" frameStroke="#5eead4" tileColor="rgba(153,246,228,0.34)" label="6×6" labelColor="#ccfbf1" fontSize={6.2} />
      </svg>
    )
  },

  minichess_5x5: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(245, 158, 11, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(245, 158, 11, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <MiniBoardBadge x={7.5} y={4.8} w={17} h={17} cols={5} rows={5} frameFill="#92400e" frameStroke="#fbbf24" tileColor="rgba(254,240,138,0.36)" label="5×5" labelColor="#fef3c7" fontSize={6.2} />
      </svg>
    )
  },

  shatranj: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(16, 185, 129, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(16, 185, 129, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d={emblemCrescent(15.2, 16, 9.6, 0.56)} fill="#34d399" stroke="#a7f3d0" strokeWidth="0.9" strokeLinejoin="round" />
        <path d={emblemStar5(21.8, 13.8, 3.6, 1.55)} fill="#fde047" stroke="#ca8a04" strokeWidth="0.7" strokeLinejoin="round" />
      </svg>
    )
  },

  capablanca_10x8: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(59, 130, 246, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(59, 130, 246, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <MiniBoardBadge x={5.5} y={6.2} w={21} h={15.2} cols={5} rows={4} frameFill="#1e3a8a" frameStroke="#60a5fa" tileColor="rgba(147,197,253,0.42)" label="10×8" labelColor="#dbeafe" fontSize={6.1} />
      </svg>
    )
  },

  cannon_siege: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(220, 38, 38, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(220, 38, 38, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M11.6 18.8l9.2-5.4" stroke="#fca5a5" strokeWidth="4.2" strokeLinecap="round" />
        <circle cx="11.2" cy="20.4" r="5" fill="#991b1b" stroke="#f87171" strokeWidth="1.5" />
        <circle cx="11.2" cy="20.4" r="2" fill="#fca5a5" />
        <circle cx="24" cy="9.4" r="2.6" fill="#fde047" stroke="#f97316" strokeWidth="0.9" />
      </svg>
    )
  },

  amazon_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(168, 85, 247, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(168, 85, 247, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M6.8 11.4C4.2 8.4 5.2 4.8 8.6 5.6c-.8 2.4.2 4 1.6 5" stroke="#fde047" strokeWidth="1.7" strokeLinecap="round" fill="none" />
        <path d="M25.2 11.4c2.6-3 1.6-6.6-1.8-5.8.8 2.4-.2 4-1.6 5" stroke="#fde047" strokeWidth="1.7" strokeLinecap="round" fill="none" />
        <path d="M7.6 22.8L6 12.2l5 4.2L16 8.6l5 7.8 5-4.2-1.6 10.6H7.6z" fill="#c084fc" stroke="#f3e8ff" strokeWidth="1.2" strokeLinejoin="round" />
        <rect x="7" y="23.2" width="18" height="2.6" rx="1.2" fill="#9333ea" />
      </svg>
    )
  },

  light_brigade: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(245, 158, 11, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(245, 158, 11, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M7.5 16.5L9.8 10l3.2 3 3-6.2 3 6.2 3.2-3 2.3 6.5H7.5z" fill="#fde047" stroke="#ca8a04" strokeWidth="1" strokeLinejoin="round" />
        <path d="M7 20.5l9-3 9 3M7 24.5l9-3 9 3" stroke="#f59e0b" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  },

  weak_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(100, 116, 139, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(100, 116, 139, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <circle cx="9.2" cy="9.2" r="2.1" fill="#e2e8f0" />
        <circle cx="16" cy="9.2" r="2.1" fill="#e2e8f0" />
        <circle cx="22.8" cy="9.2" r="2.1" fill="#e2e8f0" />
        <rect x="5.5" y="13.2" width="21" height="4.2" rx="1.6" fill="#94a3b8" stroke="#cbd5e1" strokeWidth="0.9" />
        <rect x="5.5" y="19.2" width="21" height="4.2" rx="1.6" fill="#64748b" stroke="#94a3b8" strokeWidth="0.9" />
        <path d="M7 25.8h18" stroke="#cbd5e1" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    )
  },

  transcendental: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(14, 165, 233, 0.32), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(14, 165, 233, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <circle cx="16" cy="16" r="10.2" stroke="#38bdf8" strokeWidth="1.7" strokeDasharray="5 3" strokeLinecap="round" />
        <circle cx="16" cy="16" r="6" stroke="#7dd3fc" strokeWidth="1.6" strokeDasharray="3.5 2.5" strokeLinecap="round" />
        <circle cx="16" cy="16" r="2.5" fill="#e0f2fe" />
        <circle cx="24" cy="9.8" r="1.5" fill="#bae6fd" />
        <circle cx="8" cy="22.2" r="1.5" fill="#bae6fd" />
      </svg>
    )
  },

  gothic: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(147, 51, 234, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(147, 51, 234, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Pointed Gothic lancet spire with arched doorway & diamond rose (zero cross!) */}
        <path d="M16 4.2l7.2 9.4V25a1.2 1.2 0 0 1-1.2 1.2H10A1.2 1.2 0 0 1 8.8 25V13.6L16 4.2z" fill="#c084fc" stroke="#f3e8ff" strokeWidth="1.25" strokeLinejoin="round" />
        <path d="M12.4 26.2v-6.4c0-2.4 3.6-4.4 3.6-4.4s3.6 2 3.6 4.4v6.4" fill="#3b0764" stroke="#e9d5ff" strokeWidth="1" />
        <polygon points="16,9.2 18.2,11.6 16,14 13.8,11.6" fill="#4c1d95" stroke="#f3e8ff" strokeWidth="0.7" />
        <path d="M6.2 26.2l2.6-6.2M25.8 26.2l-2.6-6.2" stroke="#a855f7" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    )
  },

  grand_10x10: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(16, 185, 129, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(16, 185, 129, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <MiniBoardBadge x={7.5} y={4.8} w={17} h={17} cols={5} rows={5} frameFill="#065f46" frameStroke="#6ee7b7" tileColor="rgba(110,231,183,0.36)" label="10×10" labelColor="#ecfdf5" fontSize={5.4} />
      </svg>
    )
  },

  janus: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(99, 102, 241, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(99, 102, 241, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Mirrored dual-facing Janus emblem */}
        <path d="M16 6.2c-4.4 0-7.8 4.2-7.8 9.8s3.4 9.8 7.8 9.8V6.2z" fill="#a5b4fc" stroke="#e0e7ff" strokeWidth="1" strokeLinejoin="round" />
        <path d="M16 6.2c4.4 0 7.8 4.2 7.8 9.8s-3.4 9.8-7.8 9.8V6.2z" fill="#4f46e5" stroke="#c7d2fe" strokeWidth="1" strokeLinejoin="round" />
        <circle cx="12.6" cy="14" r="1.2" fill="#1e1b4b" />
        <circle cx="19.4" cy="14" r="1.2" fill="#e0e7ff" />
        <polygon points="16,17.8 18,20.2 16,22.6 14,20.2" fill="#fde68a" />
      </svg>
    )
  },

  embassy: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(245, 158, 11, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(245, 158, 11, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <polygon points="16,5.2 26.2,11 5.8,11" fill="#fbbf24" stroke="#fef3c7" strokeWidth="1" strokeLinejoin="round" />
        <rect x="7.8" y="12" width="3.2" height="11.2" rx="0.6" fill="#fde68a" />
        <rect x="14.4" y="12" width="3.2" height="11.2" rx="0.6" fill="#fde68a" />
        <rect x="21" y="12" width="3.2" height="11.2" rx="0.6" fill="#fde68a" />
        <rect x="5.8" y="23.2" width="20.4" height="3.2" rx="1.1" fill="#d97706" />
      </svg>
    )
  },

  birds_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(20, 184, 166, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(20, 184, 166, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Soaring falcon crest over chess plinth */}
        <path d="M5.2 11.4c3.6-.8 7.2.6 9.8 3.6 0-2.4.9-4.2 2.4-5.2-.2 1.6.8 2.6 2 3.2 2.4-1.8 4.9-2.2 7.4-1.6-2.2 2.8-4.4 5.2-7.6 6.2l.4 3.4h-7.2l.4-3.4c-3.2-1-5.4-3.4-7.6-6.2z" fill="#2dd4bf" stroke="#ccfbf1" strokeWidth="1.05" strokeLinejoin="round" />
        <rect x="9.5" y="22.4" width="13" height="3.2" rx="1.3" fill="#0d9488" stroke="#5eead4" strokeWidth="0.9" />
      </svg>
    )
  },

  carreras_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(217, 119, 6, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(217, 119, 6, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Champion heater shield with diagonal gold sash */}
        <path d="M16 5.2l8.5 3.2v7.2c0 5.4-3.6 9-8.5 11.2-4.9-2.2-8.5-5.8-8.5-11.2V8.4L16 5.2z" fill="#92400e" stroke="#fde68a" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M8.6 18.8l13.2-9.6 1.8 2.8-13.2 9.6z" fill="#fbbf24" />
        <circle cx="16" cy="15.8" r="2.2" fill="#fef3c7" stroke="#b45309" strokeWidth="0.9" />
      </svg>
    )
  },

  seirawan: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(14, 165, 233, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(14, 165, 233, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Sleek hawk wing crest symbolizing Seirawan Hawk + Elephant */}
        <path d="M6.4 20.6C8.8 11.8 15.8 6.4 25.4 6.8c-2 3.2-4.8 5.2-8.2 6 3-.2 5.4.4 7.2 1.6-2.4 2.4-5.4 3.6-8.8 3.6 2 .6 3.6 1.6 4.8 3-4.6 2.8-10.2 3.2-14-.4z" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.15" strokeLinejoin="round" />
        <circle cx="13.8" cy="13.4" r="1.2" fill="#0c4a6e" />
      </svg>
    )
  },

  musketeer: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(59, 130, 246, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(59, 130, 246, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Plumed Musketeer Hat silhouette */}
        <path d="M18.6 12.2c2.2-4.2 5.8-5.6 8.6-4.4-.8 3.2-3 5.8-6.4 6.6z" fill="#fde68a" stroke="#ca8a04" strokeWidth="0.9" strokeLinejoin="round" />
        <path d="M9.6 18.6l1.4-7.4h10l1.4 7.4H9.6z" fill="#2563eb" stroke="#bfdbfe" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M4.8 19.6c3.2-1.8 7-2.6 11.2-2.6s8 .8 11.2 2.6c-2.2 2.2-6.4 3.6-11.2 3.6s-9-1.4-11.2-3.6z" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="1.25" strokeLinejoin="round" />
        <path d="M11 16.4h10" stroke="#fde047" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    )
  },

  baby_5x5: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(244, 114, 182, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(244, 114, 182, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <MiniBoardBadge x={7.5} y={4.8} w={17} h={17} cols={5} rows={5} frameFill="#9d174d" frameStroke="#f9a8d4" tileColor="rgba(251,207,232,0.36)" label="5×5" labelColor="#fdf2f8" fontSize={6.2} />
      </svg>
    )
  },

  hexapawn: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(52, 211, 153, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(52, 211, 153, 0.44)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <MiniBoardBadge x={7.5} y={4.8} w={17} h={17} cols={3} rows={3} frameFill="#065f46" frameStroke="#6ee7b7" tileColor="rgba(167,243,208,0.38)" label="3×3" labelColor="#ecfdf5" fontSize={6.4} />
        <circle cx="11.3" cy="9.1" r="1.5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="0.6" />
        <circle cx="16" cy="9.1" r="1.5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="0.6" />
        <circle cx="20.7" cy="9.1" r="1.5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="0.6" />
        <circle cx="11.3" cy="17.5" r="1.5" fill="#f8fafc" stroke="#065f46" strokeWidth="0.6" />
        <circle cx="16" cy="17.5" r="1.5" fill="#f8fafc" stroke="#065f46" strokeWidth="0.6" />
        <circle cx="20.7" cy="17.5" r="1.5" fill="#f8fafc" stroke="#065f46" strokeWidth="0.6" />
      </svg>
    )
  },

  minichess_3x3: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(251, 191, 36, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(251, 191, 36, 0.44)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <MiniBoardBadge x={7.5} y={4.8} w={17} h={17} cols={3} rows={3} frameFill="#78350f" frameStroke="#fcd34d" tileColor="rgba(254,243,199,0.34)" label="3×3" labelColor="#fffbeb" fontSize={6.4} />
        <rect x="14.2" y="11.4" width="3.6" height="3.6" rx="0.8" fill="#fbbf24" stroke="#451a03" strokeWidth="0.6" />
      </svg>
    )
  },

  silverman_4x5: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(148, 163, 184, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(148, 163, 184, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <MiniBoardBadge x={9} y={4.6} w={14} h={17.2} cols={4} rows={5} frameFill="#334155" frameStroke="#e2e8f0" tileColor="rgba(226,232,240,0.38)" label="4×5" labelColor="#f8fafc" fontSize={6.2} />
      </svg>
    )
  },

  microchess_4x5: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(6, 182, 212, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(6, 182, 212, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <MiniBoardBadge x={9} y={4.6} w={14} h={17.2} cols={4} rows={5} frameFill="#155e75" frameStroke="#67e8f9" tileColor="rgba(165,243,252,0.4)" label="4×5" labelColor="#ecfeff" fontSize={6.2} />
      </svg>
    )
  },

  courier_12x8: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(234, 179, 8, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(234, 179, 8, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <MiniBoardBadge x={4.8} y={6.8} w={22.4} h={14.6} cols={6} rows={4} frameFill="#854d0e" frameStroke="#fde047" tileColor="rgba(254,240,138,0.36)" label="12×8" labelColor="#fef9c3" fontSize={6.0} />
      </svg>
    )
  },

  tamerlane_11x10: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(217, 119, 6, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(217, 119, 6, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <MiniBoardBadge x={6.4} y={5.2} w={19.2} h={16.6} cols={5} rows={5} frameFill="#78350f" frameStroke="#fbbf24" tileColor="rgba(253,230,138,0.35)" label="11×10" labelColor="#fef3c7" fontSize={5.4} />
      </svg>
    )
  },

  makruk: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(245, 158, 11, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(245, 158, 11, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Thai temple spire (Chedi / Khun silhouette) */}
        <path d="M16 4.4l1.4 3.4h-2.8L16 4.4z" fill="#fef08a" />
        <path d="M13.2 8.2h5.6l1.8 6.8h-9.2l1.8-6.8z" fill="#fbbf24" stroke="#fef3c7" strokeWidth="1" strokeLinejoin="round" />
        <path d="M9.6 15.8h12.8l1.4 4.2H8.2l1.4-4.2z" fill="#f59e0b" stroke="#fde68a" strokeWidth="0.9" strokeLinejoin="round" />
        <rect x="6.8" y="21" width="18.4" height="4.8" rx="1.6" fill="#d97706" stroke="#fde68a" strokeWidth="0.9" />
      </svg>
    )
  },

  sittuyin: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(236, 72, 153, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(236, 72, 153, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Sculpted Burmese lotus blossom emblem */}
        <path d="M16 6.2c3.2 4 3.8 9.2 0 14.8-3.8-5.6-3.2-10.8 0-14.8z" fill="#f472b6" stroke="#fce7f3" strokeWidth="0.95" strokeLinejoin="round" />
        <path d="M8.6 12c3.6.8 6.4 3.8 7 8.8-4.8-.6-7.6-4-7-8.8zM23.4 12c-3.6.8-6.4 3.8-7 8.8 4.8-.6 7.6-4 7-8.8z" fill="#fbcfe8" stroke="#db2777" strokeWidth="0.85" strokeLinejoin="round" />
        <path d="M7.5 22.8c2.6-1.4 5.6-1.8 8.5-1.8s5.9.4 8.5 1.8c-2 2-5.2 3-8.5 3s-6.5-1-8.5-3z" fill="#be185d" />
      </svg>
    )
  },

  xiangqi: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(239, 68, 68, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(239, 68, 68, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Traditional Xiangqi double-ringed disc with river wave & diamond seal (zero Red Cross!) */}
        <circle cx="16" cy="16" r="10.4" fill="#991b1b" stroke="#fca5a5" strokeWidth="1.5" />
        <circle cx="16" cy="16" r="7.4" stroke="#fecaca" strokeWidth="1" />
        <path d="M9.6 18.8c1.8-1.4 3.6 1.4 5.4 0s3.6 1.4 5.4 0 1.8.4 2.2 0" stroke="#fde68a" strokeWidth="1.35" strokeLinecap="round" />
        <polygon points="16,10.8 19.2,13.6 16,16.4 12.8,13.6" fill="#fef2f2" stroke="#fde047" strokeWidth="0.8" />
      </svg>
    )
  },

  janggi: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(59, 130, 246, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(59, 130, 246, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Authentic octagonal Janggi tile with palace diagonal lines & center gem */}
        <polygon points="11.8,5.4 20.2,5.4 26.6,11.8 26.6,20.2 20.2,26.6 11.8,26.6 5.4,20.2 5.4,11.8" fill="#1e3a8a" stroke="#93c5fd" strokeWidth="1.45" strokeLinejoin="round" />
        <path d="M11 11l10 10M21 11L11 21" stroke="#bfdbfe" strokeWidth="1.25" strokeLinecap="round" />
        <circle cx="16" cy="16" r="2.8" fill="#60a5fa" stroke="#eff6ff" strokeWidth="0.9" />
      </svg>
    )
  },

  shogi: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(245, 158, 11, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(245, 158, 11, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Authentic pentagonal Shogi koma tile with inner bevel & stepped crown bars (zero cross!) */}
        <polygon points="16,4.6 24,9.6 26.4,25.8 5.6,25.8 8,9.6" fill="#fde68a" stroke="#d97706" strokeWidth="1.4" strokeLinejoin="round" />
        <polygon points="16,7.2 21.8,10.8 23.6,23.6 8.4,23.6 10.2,10.8" stroke="#b45309" strokeWidth="0.7" strokeOpacity="0.4" />
        {/* Stylized horizontal kanji tiers inspired by 王/玉 */}
        <path d="M12 13h8M13.2 16.8h5.6M11.2 20.6h9.6" stroke="#78350f" strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="16" cy="10.2" r="1.15" fill="#b45309" />
      </svg>
    )
  },

  minishogi: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(249, 115, 22, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(249, 115, 22, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <polygon points="16,5.6 22.8,10.2 24.4,25.4 7.6,25.4 9.2,10.2" fill="#fed7aa" stroke="#ea580c" strokeWidth="1.4" strokeLinejoin="round" />
        <text x="16" y="20.6" fill="#9a3412" fontSize="8" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace" fontWeight="800" textAnchor="middle">5</text>
      </svg>
    )
  },

  chu_shogi: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(220, 38, 38, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(220, 38, 38, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <polygon points="16,4.6 24.4,9.6 26.6,25.8 5.4,25.8 7.6,9.6" fill="#b91c1c" stroke="#fde047" strokeWidth="1.4" strokeLinejoin="round" />
        <text x="16" y="20.2" fill="#fef08a" fontSize="7" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace" fontWeight="800" textAnchor="middle">12</text>
      </svg>
    )
  },

  wildebeest_11x10: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(180, 83, 9, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(180, 83, 9, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Swept curved wildebeest horns */}
        <path d="M12.4 12.2C8.4 12 5.4 9.8 6.4 6.6c1.2 2.4 3.4 3.2 6.8 3.2M19.6 12.2c4-.2 7-2.4 6-5.6-1.2 2.4-3.4 3.2-6.8 3.2" stroke="#fde68a" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        {/* Sculpted horned head silhouette */}
        <path d="M10.4 12.6c0-1.4 2.4-2.2 5.6-2.2s5.6.8 5.6 2.2l-2.2 10.6c-.4 1.6-1.8 2.6-3.4 2.6s-3-1-3.4-2.6l-2.2-10.6z" fill="#b45309" stroke="#fbbf24" strokeWidth="1.25" strokeLinejoin="round" />
        <circle cx="13.4" cy="15.8" r="1.05" fill="#fef3c7" />
        <circle cx="18.6" cy="15.8" r="1.05" fill="#fef3c7" />
        <path d="M14.4 21.8h3.2" stroke="#fde68a" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    )
  },

  berolina: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(34, 197, 94, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(34, 197, 94, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M7.5 23.5L23.5 7.5m0 0h-5.8m5.8 0v5.8" stroke="#4ade80" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M24.5 23.5L8.5 7.5" stroke="#86efac" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="3 2.5" />
        <circle cx="16" cy="23.5" r="2.2" fill="#bbf7d0" stroke="#16a34a" strokeWidth="0.9" />
      </svg>
    )
  },

  nightrider_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(139, 92, 246, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(139, 92, 246, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M6.8 24.4l7.6-8.6 9.6-7.6" stroke="#c4b5fd" strokeWidth="2" strokeDasharray="3 2.5" strokeLinecap="round" />
        <circle cx="6.8" cy="24.4" r="2.1" fill="#8b5cf6" />
        <circle cx="14.4" cy="15.8" r="2.4" fill="#a78bfa" stroke="#ede9fe" strokeWidth="0.9" />
        <path d={emblemStar5(24, 8.2, 3.8, 1.7)} fill="#ede9fe" />
      </svg>
    )
  },

  grasshopper_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(132, 204, 22, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(132, 204, 22, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M6 21.8c3.6-10.6 14.8-10.6 19.6-.8" stroke="#bef264" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M22.2 20.6l3.8 1.6 1.2-3.8" stroke="#bef264" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="16" cy="21.4" r="3.1" fill="#65a30d" stroke="#d9f99d" strokeWidth="1.1" />
      </svg>
    )
  },

  maharajah: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(234, 179, 8, 0.34), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(234, 179, 8, 0.5)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M6.4 21.8L8.2 11l4.2 4L16 6.8l3.6 8.2 4.2-4 1.8 10.8H6.4z" fill="#fde047" stroke="#ca8a04" strokeWidth="1.25" strokeLinejoin="round" />
        <circle cx="16" cy="5.8" r="1.7" fill="#fef9c3" />
        <circle cx="16" cy="17.8" r="1.6" fill="#e11d48" stroke="#fef08a" strokeWidth="0.7" />
        <rect x="6" y="23" width="20" height="3.2" rx="1.3" fill="#eab308" />
      </svg>
    )
  },

  spartan: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(220, 38, 38, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(220, 38, 38, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Iconic Corinthian Spartan plumed helmet (no shorts!) */}
        <path d="M12.2 8.2c2.2-3.4 9.8-3 11.4 3.2-1.8-.4-3.4-.2-5 .4-1.6-2-4-2.8-6.4-3.6z" fill="#f87171" stroke="#fecaca" strokeWidth="0.95" strokeLinejoin="round" />
        <path d="M9.6 15.8c0-4.2 2.9-6.6 6.6-6.6 3.8 0 6.6 2.8 6.6 7v7.4l-3.8 1.8-.8-6.2c-.8.4-1.6.6-2.4.6h-.8v5.4l-4.2-1.8c-.8-.6-1.2-2.2-1.2-7.6z" fill="#fbbf24" stroke="#92400e" strokeWidth="1.2" strokeLinejoin="round" />
        {/* Eye slit visor */}
        <path d="M10.4 16.4l4.4 1.2v1.6l-4.2-.8z" fill="#1e293b" />
      </svg>
    )
  },

  monster_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(244, 63, 94, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(244, 63, 94, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Sculpted horned monster crown */}
        <path d="M8.6 12.2L6.2 6l5.4 3.6h8.8L25.8 6l-2.4 6.2c.8 1.2 1.2 2.6 1.2 4.2 0 3.8-3.8 6.4-8.6 6.4s-8.6-2.6-8.6-6.4c0-1.6.4-3 1.2-4.2z" fill="#e11d48" stroke="#fda4af" strokeWidth="1.25" strokeLinejoin="round" />
        <path d="M11.6 15.2l2.6 1.4M20.4 15.2l-2.6 1.4" stroke="#fef2f2" strokeWidth="1.9" strokeLinecap="round" />
        <text x="16" y="27.8" fill="#fecdd3" fontSize="6.8" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace" fontWeight="800" textAnchor="middle">2×</text>
      </svg>
    )
  },

  dragon_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(249, 115, 22, 0.32), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(249, 115, 22, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Sleek curved dragon crest */}
        <path d="M11.6 25.4c.4-3.4 1.6-6 3.6-8.2-2.8.8-5.4.4-7.4-1.2 1.2-2.4 3.2-3.6 5.6-3.8-1-2-.8-4 .4-5.4 1.6 1.4 3.4 2.2 5.4 2.2 2.8 0 5.4 2 6.2 5-1.2 0-2.4.4-3.2 1.2 1.8.8 3 2.4 3.2 4.6-2-.4-3.8 0-5 1.2.2 1.4 0 2.8-.6 4.4h-8.2z" fill="#fb923c" stroke="#ffedd5" strokeWidth="1.15" strokeLinejoin="round" />
        <circle cx="14.6" cy="13.2" r="1.1" fill="#431407" />
      </svg>
    )
  },

  centaur_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(16, 185, 129, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(16, 185, 129, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Royal coronet atop sculpted knight */}
        <path d="M11.8 7.8L10.8 4.8l2.8 1.8L15.8 4l2.2 2.6 2.8-1.8-1 3h-8z" fill="#fde047" stroke="#065f46" strokeWidth="0.8" strokeLinejoin="round" />
        <g transform="translate(0 1.4) scale(0.95)">
          <path d={KNIGHT_HEAD_D} fill="#6ee7b7" stroke="#065f46" strokeWidth="1.35" strokeLinejoin="round" />
          <circle cx="13.1" cy="13.3" r="1.05" fill="#064e3b" />
          <circle cx="9.6" cy="17.1" r="0.65" fill="#064e3b" />
        </g>
      </svg>
    )
  },

  alibaba_leapers: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(245, 158, 11, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(245, 158, 11, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* 8-point geometric compass diamond star (zero '+' cross!) */}
        <polygon points="16,5.2 19,13 26.8,16 19,19 16,26.8 13,19 5.2,16 13,13" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1" strokeLinejoin="round" />
        <polygon points="16,9 18.2,13.8 23,16 18.2,18.2 16,23 13.8,18.2 9,16 13.8,13.8" fill="#fbbf24" transform="rotate(45 16 16)" />
        <circle cx="16" cy="16" r="2.6" fill="#fef9c3" stroke="#92400e" strokeWidth="0.9" />
      </svg>
    )
  },

  bede_waffle: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(217, 70, 239, 0.28), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(217, 70, 239, 0.42)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Diamond lattice waffle shield (zero '+' cross!) */}
        <polygon points="16,4.8 27.2,16 16,27.2 4.8,16" fill="#86198f" stroke="#f5d0fe" strokeWidth="1.4" strokeLinejoin="round" />
        <polygon points="16,10.2 21.8,16 16,21.8 10.2,16" fill="#c026d3" stroke="#f0abfc" strokeWidth="1" strokeLinejoin="round" />
        <circle cx="16" cy="16" r="2" fill="#fae8ff" />
        <circle cx="16" cy="9.2" r="1.2" fill="#f5d0fe" />
        <circle cx="16" cy="22.8" r="1.2" fill="#f5d0fe" />
        <circle cx="9.2" cy="16" r="1.2" fill="#f5d0fe" />
        <circle cx="22.8" cy="16" r="1.2" fill="#f5d0fe" />
      </svg>
    )
  },

  unicorn_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(192, 132, 252, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(192, 132, 252, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Golden tapered spiral horn */}
        <path d="M13.6 11.4L5.6 5.2l10.2 4.2z" fill="#fde047" stroke="#ca8a04" strokeWidth="0.9" strokeLinejoin="round" />
        {/* Clean sculpted left-facing unicorn head */}
        <g transform="translate(1 1) scale(0.95)">
          <path d={KNIGHT_HEAD_D} fill="#ede9fe" stroke="#9333ea" strokeWidth="1.35" strokeLinejoin="round" />
          <circle cx="13.1" cy="13.3" r="1.05" fill="#7e22ce" />
          <circle cx="9.6" cy="17.1" r="0.65" fill="#6b21a8" />
        </g>
      </svg>
    )
  },

  cannon_chess_8x8: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(239, 68, 68, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(239, 68, 68, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M11 19l9.6-5.8" stroke="#fca5a5" strokeWidth="4" strokeLinecap="round" />
        <circle cx="10.8" cy="20.6" r="4.8" fill="#dc2626" stroke="#fecaca" strokeWidth="1.4" />
        <circle cx="10.8" cy="20.6" r="1.8" fill="#fee2e2" />
        <circle cx="24" cy="9.2" r="2.4" fill="#fde047" stroke="#f97316" strokeWidth="0.85" />
      </svg>
    )
  },

  double_chess_12x8: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(99, 102, 241, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(99, 102, 241, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Dual offset wide mini-boards + accurate 12×8 label */}
        <rect x="7" y="5" width="19.6" height="12.6" rx="2" fill="#312e81" stroke="#818cf8" strokeWidth="1.15" />
        <MiniBoardBadge x={5} y={7.4} w={21.4} h={13.8} cols={6} rows={4} frameFill="#3730a3" frameStroke="#a5b4fc" tileColor="rgba(199,210,254,0.38)" label="12×8" labelColor="#e0e7ff" fontSize={6.0} />
      </svg>
    )
  },

  omega_10x10: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(14, 165, 233, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(14, 165, 233, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <path d="M10.8 24.4H5.8v-2.8h4.1A8.8 8.8 0 1 1 22.1 21.6h4.1v2.8h-5v-2.6a6.2 6.2 0 1 0-10.4 0v2.6z" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="0.95" strokeLinejoin="round" />
      </svg>
    )
  },

  progressive_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(16, 185, 129, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(16, 185, 129, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <rect x="5.2" y="20.2" width="4.2" height="5.8" rx="1.2" fill="#34d399" />
        <rect x="11" y="15.4" width="4.2" height="10.6" rx="1.2" fill="#10b981" />
        <rect x="16.8" y="10.6" width="4.2" height="15.4" rx="1.2" fill="#059669" />
        <rect x="22.6" y="5.8" width="4.2" height="20.2" rx="1.2" fill="#6ee7b7" />
      </svg>
    )
  },

  grid_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(56, 189, 248, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(56, 189, 248, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        {/* Four separated rounded quadrant tiles (zero single '+' cross!) */}
        <rect x="5.8" y="5.8" width="9" height="9" rx="2.2" fill="#38bdf8" stroke="#bae6fd" strokeWidth="1.1" />
        <rect x="17.2" y="5.8" width="9" height="9" rx="2.2" fill="#0369a1" stroke="#7dd3fc" strokeWidth="1.1" />
        <rect x="5.8" y="17.2" width="9" height="9" rx="2.2" fill="#0369a1" stroke="#7dd3fc" strokeWidth="1.1" />
        <rect x="17.2" y="17.2" width="9" height="9" rx="2.2" fill="#38bdf8" stroke="#bae6fd" strokeWidth="1.1" />
      </svg>
    )
  },

  cylinder_chess: {
    bgGradient: 'radial-gradient(circle at 35% 30%, rgba(168, 85, 247, 0.3), rgba(15, 23, 42, 0.96))',
    borderColor: 'rgba(168, 85, 247, 0.45)',
    icon: () => (
      <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
        <ellipse cx="16" cy="9.2" rx="9" ry="3.4" fill="#581c87" fillOpacity="0.45" stroke="#d8b4fe" strokeWidth="1.5" />
        <path d="M7 9.2v13.6c0 1.9 4 3.4 9 3.4s9-1.5 9-3.4V9.2" stroke="#a855f7" strokeWidth="1.55" />
        <path d="M7 16c3 1.6 15 1.6 18 0" stroke="#c084fc" strokeWidth="1.25" strokeDasharray="3 2" strokeLinecap="round" />
      </svg>
    )
  }
};

export const VariantEmblem: React.FC<VariantEmblemProps> = React.memo(
  ({ variantId, sizePx = 52, className = '' }) => {
    const config = EMBLEM_CONFIGS[variantId] || EMBLEM_CONFIGS.standard;

    return (
      <div
        className={`rounded-xl flex items-center justify-center shrink-0 select-none shadow-sm relative overflow-hidden ${className}`}
        style={{
          width: `${sizePx}px`,
          height: `${sizePx}px`,
          background: config.bgGradient,
          border: `1.5px solid ${config.borderColor}`
        }}
        aria-hidden="true"
      >
        <div className="w-[74%] h-[74%] flex items-center justify-center drop-shadow-sm">
          {config.icon('#ffffff')}
        </div>
      </div>
    );
  }
);

VariantEmblem.displayName = 'VariantEmblem';
