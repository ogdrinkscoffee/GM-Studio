import React, { useId } from 'react';
import { PieceType, PieceColor, PieceSetId, KingFinialStyle } from '../types/chess';
import { usePieceDisplay } from '../context/ThemeContext';
import { isBasicPieceSet } from '../theme/themes';
import '../theme/boardVariantPresets';
import {
  renderKingFinial,
  renderStyledPawn,
  renderStyledRook,
  renderStyledKnight,
  renderStyledBishop,
  renderStyledQueen,
  renderStyledKingBody,
  PieceRenderProps
} from './pieceShapes';
import { isThemedGroupA } from './pieces/themedPiecesA';
import { isThemedGroupB } from './pieces/themedPiecesB';
import { isClassicOrNeoSet, renderClassicAndNeoVariant } from './pieces/variantClassicAndNeo';
import { renderThemedVariantA } from './pieces/variantThemedA';
import { renderThemedVariantB } from './pieces/variantThemedB';
import { SCULPTED_FAIRY_AND_DUCK_TYPES, renderFairyOrDuckPiece } from './pieces/fairyPieces';
import { crescentPath, star5Path } from './pieces/pieceTypes';
import { renderBespokeBatch1 } from './pieces/bespokeBatch1';
import { renderBespokeBatch2 } from './pieces/bespokeBatch2';
import { renderBespokeBatch3 } from './pieces/bespokeBatch3';
import { renderBespokeBatch4 } from './pieces/bespokeBatch4';

interface PieceStyleConfig {
  whiteFillGrad: [string, string, string];
  blackFillGrad: [string, string, string];
  whiteStroke: string;
  blackStroke: string;
  whiteInner: string;
  blackInner: string;
  whiteHighlight: string;
  blackHighlight: string;
  strokeWidth?: number;
  isPixel?: boolean;
}

const PIECE_STYLE_CONFIGS: Record<PieceSetId, PieceStyleConfig> = {
  // Alpha: Eric Bentzen high-contrast tournament vectors with subtle sculpted charcoal shading
  basic: {
    whiteFillGrad: ['#ffffff', '#fbfbfc', '#efeff3'],
    blackFillGrad: ['#2C2C33', '#222228', '#16161A'],
    whiteStroke: '#14151A',
    blackStroke: '#0D0E12',
    whiteInner: '#181920',
    blackInner: '#e4e6ee',
    whiteHighlight: 'rgba(255, 255, 255, 0.45)',
    blackHighlight: 'rgba(226, 232, 240, 0.20)',
    strokeWidth: 1.25
  },
  // Neo: crisp Chess.com Neo two-tone cel-shaded tournament vectors
  basic_neo: {
    whiteFillGrad: ['#fafafa', '#f7f7f7', '#ededeb'],
    blackFillGrad: ['#56565B', '#46464C', '#38383E'],
    whiteStroke: '#2C2B2A',
    blackStroke: '#141418',
    whiteInner: '#474645',
    blackInner: '#e6e6e4',
    whiteHighlight: '#ffffff',
    blackHighlight: '#7c7d85',
    strokeWidth: 1.28
  },
  // Cburnett: warm cream-shaded club vectors vs. sculpted obsidian charcoal
  basic_cburnett: {
    whiteFillGrad: ['#fcfbf2', '#f4f0dc', '#dcd5b8'],
    blackFillGrad: ['#323239', '#232329', '#16161A'],
    whiteStroke: '#171716',
    blackStroke: '#0D0E12',
    whiteInner: '#1a1a18',
    blackInner: '#e9eaef',
    whiteHighlight: 'rgba(255, 255, 255, 0.90)',
    blackHighlight: 'rgba(229, 231, 235, 0.34)',
    strokeWidth: 1.22
  },
  // Merida: classic Staunton vectors with crisp outlines & multi-tone obsidian bevels
  basic_merida: {
    whiteFillGrad: ['#ffffff', '#fcfaf3', '#ece6d8'],
    blackFillGrad: ['#34343C', '#24242B', '#16161A'],
    whiteStroke: '#161614',
    blackStroke: '#0D0E12',
    whiteInner: '#181816',
    blackInner: '#ebe8df',
    whiteHighlight: 'rgba(255, 255, 255, 0.92)',
    blackHighlight: 'rgba(235, 232, 223, 0.36)',
    strokeWidth: 1.22
  },
  // Cases: bold high-contrast woodcut tournament silhouettes with multi-tone charcoal depth
  basic_cases: {
    whiteFillGrad: ['#ffffff', '#faf9f5', '#eae6dc'],
    blackFillGrad: ['#32333B', '#22232A', '#16161A'],
    whiteStroke: '#141417',
    blackStroke: '#0D0E12',
    whiteInner: '#16161A',
    blackInner: '#eceef3',
    whiteHighlight: 'rgba(255, 255, 255, 0.92)',
    blackHighlight: 'rgba(236, 238, 243, 0.34)',
    strokeWidth: 1.28
  },
  // Tournament (Arena): heirloom warm ivory-cream vs. obsidian emerald
  neo: {
    whiteFillGrad: ['#fffdf7', '#f3ede0', '#d9ccb3'],
    blackFillGrad: ['#3c4240', '#222624', '#101311'],
    whiteStroke: '#1e2920',
    blackStroke: '#0b130e',
    whiteInner: '#316b47',
    blackInner: '#4ade80',
    whiteHighlight: '#fffdf7',
    blackHighlight: 'rgba(226, 232, 240, 0.34)',
    strokeWidth: 1.32
  },
  // Granite (Geode): carved limestone with sapphire inlay vs. basalt with icy sky rim
  classic: {
    whiteFillGrad: ['#fcfaf4', '#e7dfd0', '#b8b0a2'],
    blackFillGrad: ['#525761', '#32363e', '#181a1f'],
    whiteStroke: '#292524',
    blackStroke: '#93c5fd',
    whiteInner: '#1d4ed8',
    blackInner: '#93c5fd',
    whiteHighlight: 'rgba(255, 255, 255, 0.90)',
    blackHighlight: 'rgba(147, 197, 253, 0.30)',
    strokeWidth: 1.3
  },
  // Electric: pearl-to-gold vs. slate-to-obsidian with electric yellow & cyan trim (invertible)
  modern: {
    whiteFillGrad: [
      'var(--electric-piece-grad-w-1, #ffffff)',
      'var(--electric-piece-grad-w-2, #f8fafc)',
      'var(--electric-piece-grad-w-3, #fef08a)'
    ],
    blackFillGrad: [
      'var(--electric-piece-grad-b-1, #334155)',
      'var(--electric-piece-grad-b-2, #0f172a)',
      'var(--electric-piece-grad-b-3, #040711)'
    ],
    whiteStroke: 'var(--electric-piece-stroke-w, #0f172a)',
    blackStroke: 'var(--electric-piece-stroke-b, #facc15)',
    whiteInner: 'var(--electric-piece-trim-w, #eab308)',
    blackInner: 'var(--electric-piece-trim-b, #38bdf8)',
    whiteHighlight: '#ffffff',
    blackHighlight: 'var(--electric-piece-gold-b, #fde047)',
    strokeWidth: 1.45
  },
  // Carved Wood: Walnut, Oak, or Ebony wood grain with warm brass trim
  wood: {
    whiteFillGrad: [
      'var(--carved-piece-grad-w-1, #fffef5)',
      'var(--carved-piece-grad-w-2, #f3e1bd)',
      'var(--carved-piece-grad-w-3, #d4b078)'
    ],
    blackFillGrad: [
      'var(--carved-piece-grad-b-1, #6b3818)',
      'var(--carved-piece-grad-b-2, #42200c)',
      'var(--carved-piece-grad-b-3, #210e04)'
    ],
    whiteStroke: 'var(--carved-piece-stroke-w, #2c1406)',
    blackStroke: 'var(--carved-piece-stroke-b, #120702)',
    whiteInner: 'var(--carved-piece-brass-w, #b45309)',
    blackInner: 'var(--carved-piece-brass-b, #e6c280)',
    whiteHighlight: 'rgba(255, 254, 245, 0.88)',
    blackHighlight: 'rgba(230, 194, 128, 0.28)',
    strokeWidth: 1.3
  },
  // Hairline: solid Carrara Marble vs. Nero slate architectural silhouettes (invertible trim)
  minimal: {
    whiteFillGrad: ['#ffffff', '#f7f7f5', '#f1f1ee'],
    blackFillGrad: ['#334155', '#273244', '#1e293b'],
    whiteStroke: 'var(--hairline-stroke-w, #1e293b)',
    blackStroke: 'var(--hairline-stroke-b, #0f172a)',
    whiteInner: 'var(--hairline-cut-w, #475569)',
    blackInner: 'var(--hairline-cut-b, #e2e8f0)',
    whiteHighlight: 'rgba(255, 255, 255, 0.90)',
    blackHighlight: 'rgba(226, 232, 240, 0.28)',
    strokeWidth: 1.22
  },
  // Cyber: cyan chrome vs. deep indigo-carbon with bright cyan rim & magenta accents
  cyber: {
    whiteFillGrad: ['#f0f9ff', '#bae6fd', '#38bdf8'],
    blackFillGrad: ['#312e81', '#171235', '#09071a'],
    whiteStroke: '#082f49',
    blackStroke: '#22d3ee',
    whiteInner: '#0ea5e9',
    blackInner: '#fb7185',
    whiteHighlight: '#ffffff',
    blackHighlight: 'rgba(103, 232, 249, 0.40)',
    strokeWidth: 1.35
  },
  // Prism (glass): crystal faceted glass silhouettes with bright sky rim on dark glass
  glass: {
    whiteFillGrad: ['rgba(255,255,255,0.96)', 'rgba(224,242,254,0.88)', 'rgba(147,197,253,0.82)'],
    blackFillGrad: ['rgba(71,85,105,0.94)', 'rgba(30,41,59,0.92)', 'rgba(15,23,42,0.96)'],
    whiteStroke: '#0c4a6e',
    blackStroke: '#bae6fd',
    whiteInner: '#0369a1',
    blackInner: '#7dd3fc',
    whiteHighlight: '#ffffff',
    blackHighlight: 'rgba(186, 230, 253, 0.46)',
    strokeWidth: 1.3
  },
  // Throne (gold): gilded ivory vs. gunmetal obsidian with electric gold rim
  gold: {
    whiteFillGrad: ['#fffef7', '#fef08a', '#d97706'],
    blackFillGrad: ['#475569', '#1e222e', '#0c0e14'],
    whiteStroke: '#4a2c04',
    blackStroke: '#facc15',
    whiteInner: '#b45309',
    blackInner: '#fde047',
    whiteHighlight: '#ffffff',
    blackHighlight: 'rgba(253, 224, 71, 0.34)',
    strokeWidth: 1.35
  },
  // Arcade (retro): 8-bit gold vs. deep violet with bright yellow rim & cyan accents
  retro: {
    whiteFillGrad: ['#fef9c3', '#fde047', '#ca8a04'],
    blackFillGrad: ['#a78bfa', '#6d28d9', '#3b0764'],
    whiteStroke: '#1a0c38',
    blackStroke: '#facc15',
    whiteInner: '#ef4444',
    blackInner: '#38bdf8',
    whiteHighlight: '#ffffff',
    blackHighlight: 'rgba(167, 139, 250, 0.36)',
    strokeWidth: 1.25,
    isPixel: true
  },
  // Citadel (gothic): bone marble vs. blackened obsidian with silver rim & crimson lancets
  gothic: {
    whiteFillGrad: ['#f8fafc', '#e2e8f0', '#94a3b8'],
    blackFillGrad: ['#3f3f46', '#1e1e24', '#0b0b0e'],
    whiteStroke: '#1e293b',
    blackStroke: '#a1a1aa',
    whiteInner: '#be123c',
    blackInner: '#e11d48',
    whiteHighlight: '#ffffff',
    blackHighlight: 'rgba(253, 164, 175, 0.32)',
    strokeWidth: 1.35
  },
  // Bulkhead (metal): brushed steel vs. gunmetal titanium with silver-slate rim
  metal: {
    whiteFillGrad: ['#f8fafc', '#cbd5e1', '#94a3b8'],
    blackFillGrad: ['#475569', '#262d38', '#11151b'],
    whiteStroke: '#1e293b',
    blackStroke: '#cbd5e1',
    whiteInner: '#334155',
    blackInner: '#e2e8f0',
    whiteHighlight: '#ffffff',
    blackHighlight: 'rgba(226, 232, 240, 0.34)',
    strokeWidth: 1.3
  },
  // Ruby: rose pearl ivory vs. deep garnet with warm gold rim
  ruby: {
    whiteFillGrad: ['#fffafa', '#fce7f3', '#fda4af'],
    blackFillGrad: ['#9f1239', '#5c0a21', '#28030e'],
    whiteStroke: '#4c0519',
    blackStroke: '#f0c265',
    whiteInner: '#be123c',
    blackInner: '#f5d07a',
    whiteHighlight: '#ffffff',
    blackHighlight: 'rgba(253, 164, 175, 0.38)',
    strokeWidth: 1.32
  },
  // Jade (emerald_gem): mint porcelain vs. imperial jade with antique gold rim
  emerald_gem: {
    whiteFillGrad: ['#f8fffc', '#d1fae5', '#6ee7b7'],
    blackFillGrad: ['#0f766e', '#065f46', '#022c22'],
    whiteStroke: '#064e3b',
    blackStroke: '#dfbc65',
    whiteInner: '#ca8a04',
    blackInner: '#f3d78a',
    whiteHighlight: '#ffffff',
    blackHighlight: 'rgba(243, 215, 138, 0.32)',
    strokeWidth: 1.32
  },
  // Venom (monochrome_bold): acid-lime vs. ultraviolet obsidian with neon lime rim
  monochrome_bold: {
    whiteFillGrad: ['#f7fee7', '#d9f99d', '#84cc16'],
    blackFillGrad: ['#581c87', '#2e1065', '#120524'],
    whiteStroke: '#1a0b2e',
    blackStroke: '#a3e635',
    whiteInner: '#86198f',
    blackInner: '#d946ef',
    whiteHighlight: 'rgba(247, 254, 231, 0.95)',
    blackHighlight: 'rgba(163, 230, 53, 0.34)',
    strokeWidth: 1.35
  },
  // Celestial: solar ivory-gold vs. royal twilight indigo with warm gold rim
  celestial: {
    whiteFillGrad: ['#fffdf5', '#fef3c7', '#f59e0b'],
    blackFillGrad: ['#5b4bd6', '#2e2070', '#120c36'],
    whiteStroke: '#451a03',
    blackStroke: '#fde68a',
    whiteInner: '#b45309',
    blackInner: '#fde68a',
    whiteHighlight: '#ffffff',
    blackHighlight: 'rgba(253, 230, 138, 0.40)',
    strokeWidth: 1.35
  },
  // Orbital Horizon: starlight white vs. deep indigo void with bright sky rim
  orbital_horizon: {
    whiteFillGrad: ['#ffffff', '#dbeafe', '#94a3b8'],
    blackFillGrad: ['#4338ca', '#1e1b4b', '#090c1e'],
    whiteStroke: '#0f172a',
    blackStroke: '#7dd3fc',
    whiteInner: '#0284c7',
    blackInner: '#38bdf8',
    whiteHighlight: '#ffffff',
    blackHighlight: 'rgba(125, 211, 252, 0.42)',
    strokeWidth: 1.35
  }
};

function contactShadowRx(type: PieceType): number {
  switch (type) {
    case 'p':
    case 'y':
    case 'f':
    case 'm':
    case 'd':
      return 11.4;
    case 'n':
    case 'b':
    case 'e':
    case 'a':
    case 'o':
    case '+b':
    case 'g':
    case 'i':
    case 'v':
    case 'w':
    case 'x':
      return 12.6;
    case 'r':
    case '+r':
    case 'q':
    case 'k':
    case 'c':
    case 'z':
    case 'u':
    case 'l':
    case 's':
    case 'h':
    case 'j':
    case 't':
    default:
      return 13.8;
  }
}

export const ChessPieceIcon: React.FC<{
  type: PieceType;
  color: PieceColor;
  set?: PieceSetId;
  kingFinial?: KingFinialStyle;
  className?: string;
  disableShadowFilter?: boolean;
}> = React.memo(({ type, color, set = 'basic', kingFinial, className = 'w-full h-full', disableShadowFilter = false }) => {
  const { kingFinial: contextKingFinial } = usePieceDisplay();
  const activeKingFinial: KingFinialStyle = kingFinial || contextKingFinial || 'crescent';
  const isWhite = color === 'w';
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const gradId = `grad_${safeId}`;
  const microTexId = `tex_${safeId}`;
  const glossId = `gloss_${safeId}`;
  const compositeFillId = `cfill_${safeId}`;

  const cfg = PIECE_STYLE_CONFIGS[set] || PIECE_STYLE_CONFIGS.neo;
  const gradStops = isWhite ? cfg.whiteFillGrad : cfg.blackFillGrad;
  const stroke = isWhite ? cfg.whiteStroke : cfg.blackStroke;
  const inner = isWhite ? cfg.whiteInner : cfg.blackInner;
  const sheen = isWhite ? cfg.whiteHighlight : cfg.blackHighlight;
  const sw = Math.min(1.45, Math.max(1.05, cfg.strokeWidth ?? 1.22));
  const join: 'round' | 'miter' | 'bevel' = cfg.isPixel ? 'miter' : 'round';
  const cap: 'round' | 'square' | 'butt' = cfg.isPixel ? 'square' : 'round';

  const fillRef = `url(#${compositeFillId})`;
  const shapeProps: PieceRenderProps = {
    uid: safeId,
    set,
    fillRef,
    stroke,
    inner,
    sheen,
    sw,
    join,
    cap,
    isWhite,
    kingFinial: activeKingFinial,
    cutoutSw: Number(Math.max(0.75, sw * 0.68).toFixed(2))
  };

  const renderMicroTexture = () => {
    switch (set) {
      case 'minimal':
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="12" height="12">
            <path d="M0 4c3-1.2 6 1.2 12 0M0 9.5c4 1 8-1 12 0" stroke={inner} strokeWidth="0.45" fill="none" opacity="0.08" />
          </pattern>
        );
      case 'glass':
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="12" height="12">
            <path d="M0 5c3.5-2.6 8.5 2.6 12 0" stroke={sheen} strokeWidth="0.65" fill="none" opacity="0.28" />
            <path d="M0 10.5c4 1.6 8-1.6 12 0" stroke={inner} strokeWidth="0.45" fill="none" opacity="0.14" />
          </pattern>
        );
      case 'wood':
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="14" height="8">
            <path d="M0 2c3.5-1.2 7 1.2 14 0M0 5.8c4 1.3 8-1.3 14 0" stroke={inner} strokeWidth="0.65" fill="none" opacity="0.24" />
            <path d="M2 4c3-.7 6 .7 10 0" stroke={sheen} strokeWidth="0.4" fill="none" opacity="0.14" />
          </pattern>
        );
      case 'modern':
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="12" height="12">
            <path d="M0 4.5c4-2.2 8 2.2 12 0" stroke={inner} strokeWidth="0.55" fill="none" opacity="0.22" strokeLinecap="round" />
            <circle cx="8.5" cy="9.2" r="0.48" fill={sheen} opacity="0.38" />
          </pattern>
        );
      case 'metal':
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="12" height="3.5">
            <line x1="0" y1="1.1" x2="12" y2="1.1" stroke={sheen} strokeWidth="0.55" opacity="0.28" />
            <line x1="0" y1="2.7" x2="12" y2="2.7" stroke={inner} strokeWidth="0.45" opacity="0.18" />
          </pattern>
        );
      case 'gold':
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="6" height="6">
            <path d="M3 0L6 3L3 6L0 3Z" stroke={inner} strokeWidth="0.5" fill="none" opacity="0.24" />
            <circle cx="3" cy="3" r="0.45" fill={sheen} opacity="0.35" />
          </pattern>
        );
      case 'cyber':
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="8" height="8">
            <path d="M0 4h3l2-2h3M4 0v2M4 6v2" stroke={inner} strokeWidth="0.55" fill="none" opacity="0.26" />
            <circle cx="5" cy="2" r="0.6" fill={sheen} opacity="0.35" />
          </pattern>
        );
      case 'retro':
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="4" height="4">
            <rect x="0" y="0" width="2" height="2" fill={sheen} opacity="0.14" />
            <rect x="2" y="2" width="2" height="2" fill={inner} opacity="0.14" />
          </pattern>
        );
      case 'gothic':
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="6" height="6">
            <circle cx="1.5" cy="1.5" r="0.6" fill={inner} opacity="0.22" />
            <circle cx="4.5" cy="4.5" r="0.55" fill={stroke} opacity="0.22" />
            <path d="M0 6L6 0" stroke={sheen} strokeWidth="0.4" opacity="0.14" />
          </pattern>
        );
      case 'ruby':
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="8" height="8">
            <polygon points="4,0 8,4 4,8 0,4" fill={sheen} opacity="0.18" />
            <path d="M0 0L8 8M8 0L0 8" stroke={sheen} strokeWidth="0.45" opacity="0.22" />
          </pattern>
        );
      case 'emerald_gem':
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="12" height="10">
            <path d="M0 3c3 2 6-2 12 0M0 8c4-2 7 2 12-1" stroke={sheen} strokeWidth="0.7" fill="none" opacity="0.25" />
            <circle cx="7" cy="4.5" r="0.7" fill={inner} opacity="0.18" />
          </pattern>
        );
      case 'celestial':
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="11" height="11">
            <circle cx="2.5" cy="3" r="0.65" fill={sheen} opacity="0.45" />
            <circle cx="8" cy="7.5" r="0.45" fill={inner} opacity="0.4" />
            <circle cx="6.5" cy="2" r="0.35" fill={sheen} opacity="0.3" />
          </pattern>
        );
      case 'monochrome_bold':
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="7" height="7">
            <circle cx="2" cy="2" r="1.1" fill="none" stroke={inner} strokeWidth="0.45" opacity="0.35" />
            <circle cx="5.2" cy="5" r="0.6" fill="none" stroke={sheen} strokeWidth="0.4" opacity="0.4" />
            <circle cx="1.7" cy="1.7" r="0.3" fill={sheen} opacity="0.5" />
          </pattern>
        );
      case 'classic':
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="7" height="7">
            <circle cx="1.4" cy="2" r="0.45" fill={stroke} opacity="0.18" />
            <circle cx="4.8" cy="1.2" r="0.3" fill={stroke} opacity="0.14" />
            <circle cx="3.2" cy="5.2" r="0.55" fill={stroke} opacity="0.12" />
            <path d="M5.5 4.5l0.9 0.9-0.9 0.9-0.9-0.9z" fill={inner} opacity="0.35" />
            <path d="M0 6.4L2.6 4.2" stroke={sheen} strokeWidth="0.35" opacity="0.25" />
          </pattern>
        );
      case 'orbital_horizon':
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="10" height="10">
            <path d="M0 5h10M5 0v10" stroke={inner} strokeWidth="0.35" opacity="0.16" />
            <circle cx="2.2" cy="2.6" r="0.5" fill={sheen} opacity="0.45" />
            <circle cx="7.6" cy="7.2" r="0.4" fill={inner} opacity="0.4" />
          </pattern>
        );
      case 'basic':
      case 'basic_neo':
      case 'basic_cburnett':
      case 'basic_merida':
      case 'basic_cases':
      default:
        return (
          <pattern id={microTexId} patternUnits="userSpaceOnUse" width="8" height="8">
            <rect x="0" y="0" width="8" height="8" fill="transparent" />
          </pattern>
        );
    }
  };

  const isBasicNeo = set === 'basic_neo';
  const isNeoTournament = set === 'neo';
  const shadowRx = contactShadowRx(type);
  const showContactShadow = !disableShadowFilter && type !== 'd';

  // Electric (modern) exact verbatim Staunton SVGs — diamond finial on King, no crosses or lightning bolts
  if (
    set === 'modern' &&
    (type === 'p' || type === 'r' || type === 'n' || type === 'b' || type === 'q' || type === 'k')
  ) {
    const electricGradId = `vp_${safeId}`;
    const eStroke = isWhite
      ? 'var(--electric-piece-stroke-w, #0f172a)'
      : 'var(--electric-piece-stroke-b, #facc15)';
    const eTrim = isWhite
      ? 'var(--electric-piece-trim-w, #eab308)'
      : 'var(--electric-piece-trim-b, #38bdf8)';
    const eGold = isWhite
      ? 'var(--electric-piece-gold-w, #facc15)'
      : 'var(--electric-piece-gold-b, #fde047)';
    const eCore = isWhite ? '#ffffff' : 'var(--electric-piece-core-b, #38bdf8)';
    const eSw = isWhite ? 1.65 : 1.55;
    const eFill = `url(#${electricGradId})`;

    return (
      <svg
        viewBox="0 0 45 45"
        className={`chess-piece-svg piece-svg ${isWhite ? 'white-piece' : 'black-piece'} ${className} select-none`}
        style={{ overflow: 'visible' }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={electricGradId} x1="12%" y1="6%" x2="88%" y2="94%">
            {isWhite ? (
              <>
                <stop offset="0%" stopColor="var(--electric-piece-grad-w-1, #ffffff)" />
                <stop offset="58%" stopColor="var(--electric-piece-grad-w-2, #f8fafc)" />
                <stop offset="100%" stopColor="var(--electric-piece-grad-w-3, #fef08a)" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="var(--electric-piece-grad-b-1, #334155)" />
                <stop offset="48%" stopColor="var(--electric-piece-grad-b-2, #0f172a)" />
                <stop offset="100%" stopColor="var(--electric-piece-grad-b-3, #040711)" />
              </>
            )}
          </linearGradient>
        </defs>

        {type === 'p' && (
          <>
            <circle cx="22.5" cy="13.2" r="5.3" fill={eFill} stroke={eStroke} strokeWidth={eSw} />
            <path
              d="M16.5 19.8 C16.5 17.8 28.5 17.8 28.5 19.8 L26.6 22.6 C29.5 25.6 31.3 29.8 31.8 34.4 L13.2 34.4 C13.7 29.8 15.5 25.6 18.4 22.6 Z"
              fill={eFill}
              stroke={eStroke}
              strokeWidth={eSw}
              strokeLinejoin="round"
            />
            <rect x="11" y="34.4" width="23" height="4.4" rx="2.1" fill={eFill} stroke={eStroke} strokeWidth={eSw} />
            <line x1="14.5" y1="32.4" x2="30.5" y2="32.4" stroke={eTrim} strokeWidth="1.65" strokeLinecap="round" />
          </>
        )}

        {type === 'r' && (
          <>
            <path
              d="M11 10 H15.6 V14 H20 V10 H25 V14 H29.4 V10 H34 V17.4 L30.6 20.2 V34.4 H14.4 V20.2 L11 17.4 Z"
              fill={eFill}
              stroke={eStroke}
              strokeWidth={eSw}
              strokeLinejoin="round"
            />
            <line x1="14.2" y1="20.2" x2="30.8" y2="20.2" stroke={eTrim} strokeWidth="1.65" strokeLinecap="round" />
            <rect x="10.2" y="34.4" width="24.6" height="4.5" rx="2.1" fill={eFill} stroke={eStroke} strokeWidth={eSw} />
            <line x1="14" y1="32.4" x2="31" y2="32.4" stroke={eGold} strokeWidth="1.65" strokeLinecap="round" />
          </>
        )}

        {type === 'n' && (
          <>
            <path
              d="M13.5 34.4 C14.1 28.6 16.7 24.8 19.5 22 C16.9 22.4 14.2 23.3 12 24.2 C10.3 24.8 9 23.8 8.8 22.2 C8.6 20.7 9.5 19.2 11.2 17.9 L15.6 14.3 L14.3 10.6 C14.1 9.9 14.8 9.2 15.5 9.6 L18.8 11.2 L19.9 8.1 C20.1 7.4 21 7.3 21.5 7.9 L23.9 10.7 C29.4 11.8 33.5 16.4 33.9 23.2 C34.1 27.3 33 31 32 34.4 Z"
              fill={eFill}
              stroke={eStroke}
              strokeWidth={eSw}
              strokeLinejoin="round"
            />
            <path
              d="M24.2 12.8 C28.6 14.3 31.2 18.2 31 24.2 C30.8 27.2 30 30 29.1 32"
              fill="none"
              stroke={eTrim}
              strokeWidth="1.75"
              strokeLinecap="round"
            />
            <circle cx="16.9" cy="15.8" r="1.4" fill={eGold} />
            <circle cx="11.5" cy="21.3" r="0.9" fill={eStroke} />
            <rect x="10.2" y="34.4" width="24.6" height="4.5" rx="2.1" fill={eFill} stroke={eStroke} strokeWidth={eSw} />
            <line x1="14" y1="32.4" x2="31" y2="32.4" stroke={eGold} strokeWidth="1.65" strokeLinecap="round" />
          </>
        )}

        {type === 'b' && (
          <>
            <circle cx="22.5" cy="8.4" r="2.7" fill={eGold} stroke={eStroke} strokeWidth="1.3" />
            <path
              d="M22.5 11.4 C15.8 15.8 13.8 22.2 15.5 29 L13.8 34.4 H31.2 L29.5 29 C31.2 22.2 29.2 15.8 22.5 11.4 Z"
              fill={eFill}
              stroke={eStroke}
              strokeWidth={eSw}
              strokeLinejoin="round"
            />
            <line x1="19.3" y1="22.6" x2="26.4" y2="16.2" stroke={eTrim} strokeWidth="1.9" strokeLinecap="round" />
            <rect x="10.2" y="34.4" width="24.6" height="4.5" rx="2.1" fill={eFill} stroke={eStroke} strokeWidth={eSw} />
            <line x1="14.2" y1="32.4" x2="30.8" y2="32.4" stroke={eGold} strokeWidth="1.65" strokeLinecap="round" />
          </>
        )}

        {type === 'q' && (
          <>
            <path
              d="M8.4 14.8 L14 26 L16.2 12.2 L22.5 24.4 L28.8 12.2 L31 26 L36.6 14.8 L32.6 34.4 H12.4 Z"
              fill={eFill}
              stroke={eStroke}
              strokeWidth={eSw}
              strokeLinejoin="round"
            />
            <circle cx="8.4" cy="12.6" r="2.2" fill={eGold} stroke={eStroke} strokeWidth="1.2" />
            <circle cx="16.2" cy="10.1" r="2.2" fill={eGold} stroke={eStroke} strokeWidth="1.2" />
            <circle cx="22.5" cy="8.8" r="2.4" fill={eGold} stroke={eStroke} strokeWidth="1.2" />
            <circle cx="28.8" cy="10.1" r="2.2" fill={eGold} stroke={eStroke} strokeWidth="1.2" />
            <circle cx="36.6" cy="12.6" r="2.2" fill={eGold} stroke={eStroke} strokeWidth="1.2" />
            <rect x="10" y="34.4" width="25" height="4.5" rx="2.1" fill={eFill} stroke={eStroke} strokeWidth={eSw} />
            <line x1="13.5" y1="32.4" x2="31.5" y2="32.4" stroke={eTrim} strokeWidth="1.65" strokeLinecap="round" />
          </>
        )}

        {type === 'k' && (
          <>
            {/* Grounded collar seating the emblem solidly into the crown saddle */}
            <path
              d={
                activeKingFinial === 'star'
                  ? 'M21.0 13.2 H24.0 L23.7 18.4 H21.3 Z'
                  : 'M21.0 14.6 H24.0 L23.7 18.4 H21.3 Z'
              }
              fill={eTrim}
              stroke={eStroke}
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
            <path
              d="M12.4 34.4 L9.8 21.6 C9.2 17.5 12.5 14.8 16.8 15.5 C19.5 16 21.4 17.2 22.5 18.4 C23.6 17.2 25.5 16 28.2 15.5 C32.5 14.8 35.8 17.5 35.2 21.6 L32.6 34.4 Z"
              fill={eFill}
              stroke={eStroke}
              strokeWidth={eSw}
              strokeLinejoin="round"
            />
            {activeKingFinial === 'star' ? (
              <g>
                <path
                  d={star5Path(22.5, 9.6, 5.7, 2.45)}
                  fill={eGold}
                  stroke={eStroke}
                  strokeWidth="1.35"
                  strokeLinejoin="round"
                />
                <circle cx="22.5" cy="9.9" r="1.2" fill={eTrim} opacity="0.95" />
              </g>
            ) : activeKingFinial === 'crescent_star' ? (
              <g>
                <path
                  d={crescentPath(22.5, 11.2, 5.3, 0.85)}
                  fill={eGold}
                  stroke={eStroke}
                  strokeWidth="1.35"
                  strokeLinejoin="round"
                />
                <path
                  d={star5Path(22.5, 9.1, 2.85, 1.24)}
                  fill={eCore}
                  stroke={eStroke}
                  strokeWidth="1.15"
                  strokeLinejoin="round"
                />
              </g>
            ) : (
              <path
                d={crescentPath(22.5, 10.6, 5.25, 0.84)}
                fill={eGold}
                stroke={eStroke}
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
            )}
            <line x1="15" y1="27.8" x2="30" y2="27.8" stroke={eTrim} strokeWidth="1.7" strokeLinecap="round" />
            <rect x="10" y="34.4" width="25" height="4.5" rx="2.1" fill={eFill} stroke={eStroke} strokeWidth={eSw} />
            <line x1="13.5" y1="32.4" x2="31.5" y2="32.4" stroke={eGold} strokeWidth="1.65" strokeLinecap="round" />
          </>
        )}
      </svg>
    );
  }

  // Bespoke 12-piece SVG sets for the other 15 signature themes (p, r, n, b, q, k)
  if (type === 'p' || type === 'r' || type === 'n' || type === 'b' || type === 'q' || type === 'k') {
    const bespokeArgs = {
      type,
      color,
      kingFinial: activeKingFinial,
      uid: safeId,
      className
    };
    const bespokeNode =
      renderBespokeBatch1(set, bespokeArgs) ??
      renderBespokeBatch2(set, bespokeArgs) ??
      renderBespokeBatch3(set, bespokeArgs) ??
      renderBespokeBatch4(set, bespokeArgs);
    if (bespokeNode) return <>{bespokeNode}</>;
  }

  return (
    <svg
      viewBox="0 0 45 45"
      className={`chess-piece-svg ${className} transition-transform duration-150 select-none`}
      style={{ overflow: 'visible' }}
    >
      <defs>
        <linearGradient
          id={gradId}
          x1={isBasicNeo || set === 'basic_cburnett' ? '0' : '0.15'}
          y1={isBasicNeo || set === 'basic_cburnett' ? '0.2' : '0.08'}
          x2={isBasicNeo || set === 'basic_cburnett' ? '1' : '0.86'}
          y2={isBasicNeo || set === 'basic_cburnett' ? '0.35' : '0.92'}
        >
          <stop offset="0%" stopColor={gradStops[0]} />
          <stop offset={isBasicNeo || set === 'basic_cburnett' ? '58%' : '52%'} stopColor={gradStops[1]} />
          <stop offset="100%" stopColor={gradStops[2]} />
        </linearGradient>

        <radialGradient id={glossId} cx="0.32" cy="0.22" r="0.65">
          <stop
            offset="0%"
            stopColor={sheen}
            stopOpacity={
              set === 'basic_cburnett' || isBasicNeo
                ? '0'
                : set === 'basic'
                ? isWhite
                  ? '0.06'
                  : '0.10'
                : isNeoTournament
                ? isWhite
                  ? '0.16'
                  : '0.14'
                : isBasicPieceSet(set)
                ? isWhite
                  ? '0.09'
                  : '0.14'
                : isWhite
                ? '0.26'
                : '0.22'
            }
          />
          <stop
            offset="60%"
            stopColor={sheen}
            stopOpacity={
              set === 'basic_cburnett' || isBasicNeo
                ? '0'
                : isNeoTournament
                ? '0.03'
                : isBasicPieceSet(set)
                ? '0.02'
                : '0.04'
            }
          />
          <stop offset="100%" stopColor={sheen} stopOpacity="0" />
        </radialGradient>

        {renderMicroTexture()}

        <pattern id={compositeFillId} patternUnits="userSpaceOnUse" x="0" y="0" width="45" height="45">
          <rect x="0" y="0" width="45" height="45" fill={`url(#${gradId})`} />
          <rect x="0" y="0" width="45" height="45" fill={`url(#${microTexId})`} />
          <rect x="0" y="0" width="45" height="45" fill={`url(#${glossId})`} />
        </pattern>
      </defs>

      {/* Crisp width-matched contact shadow directly under base rim */}
      {showContactShadow &&
        (cfg.isPixel ? (
          <rect
            x={Math.round(22.5 - shadowRx)}
            y="40"
            width={Math.round(shadowRx * 2)}
            height="2"
            fill="#0D0E14"
            opacity="0.34"
            shapeRendering="crispEdges"
          />
        ) : (
          <g aria-hidden="true">
            <ellipse
              cx="22.5"
              cy="40.8"
              rx={shadowRx + 0.55}
              ry="1.55"
              fill="#121318"
              opacity={isBasicPieceSet(set) ? '0.15' : '0.21'}
            />
            <ellipse
              cx="22.5"
              cy="40.5"
              rx={shadowRx - 0.45}
              ry="0.98"
              fill="#0B0C10"
              opacity={isBasicPieceSet(set) ? '0.28' : '0.35'}
            />
          </g>
        ))}

      {(() => {
        switch (type) {
          case 'p':
            return renderStyledPawn(shapeProps);

          case 'r':
            return renderStyledRook(shapeProps);

          case 'n':
            return renderStyledKnight(shapeProps);

          case 'b':
            return renderStyledBishop(shapeProps);

          case 'q':
            return renderStyledQueen(shapeProps);

          case 'k':
            return (
              <g strokeLinejoin={join} strokeLinecap={cap}>
                {renderKingFinial(shapeProps)}
                {renderStyledKingBody(shapeProps)}
              </g>
            );

          case 'e':
          case 'f':
          case 'c':
          case 'a':
          case 'z':
          case 'o':
          case 'm': {
            if (isThemedGroupA(set)) return renderThemedVariantA(type, shapeProps);
            if (isThemedGroupB(set)) return renderThemedVariantB(type, shapeProps);
            if (isClassicOrNeoSet(set)) return renderClassicAndNeoVariant(type, shapeProps);
            return renderClassicAndNeoVariant(type, { ...shapeProps, set: 'neo' });
          }

          default:
            if (SCULPTED_FAIRY_AND_DUCK_TYPES.has(type)) {
              return renderFairyOrDuckPiece(type, shapeProps);
            }
            return null;
        }
      })()}
    </svg>
  );
});
