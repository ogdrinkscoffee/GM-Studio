import React from 'react';
import { PieceSetId } from '../../types/chess';
import {
  ClippedShape,
  PieceRenderProps,
  themedStroke
} from './pieceTypes';

function thinBorder(sw: number, scale: number = 1): number {
  return Math.max(1.0, Number((sw * scale).toFixed(2)));
}

export interface DuckThemePalette {
  gradStops: [string, string, string]; // [topHighlight, midBody, baseCushion]
  celShadow: string;
  baseShadow: string;
  topHighlight: string;
}

/**
 * Bespoke yellow-gold palettes calibrated across all 21 piece sets so the Duck
 * and its cushion base share a uniform continuous gradient while matching
 * the unique personality, warmth, and luster of each theme.
 */
export const DUCK_THEME_PALETTES: Record<PieceSetId, DuckThemePalette> = {
  // Alpha: crisp high-contrast tournament canary-gold
  basic: {
    gradStops: ['#fef9c3', '#facc15', '#eab308'],
    celShadow: '#ca8a04',
    baseShadow: 'rgba(161, 98, 7, 0.44)',
    topHighlight: '#ffffff'
  },
  // Neo: punchy two-tone saturated tournament yellow
  basic_neo: {
    gradStops: ['#fff566', '#fed31a', '#e6a800'],
    celShadow: '#b88200',
    baseShadow: 'rgba(184, 130, 0, 0.50)',
    topHighlight: '#ffffff'
  },
  // Cburnett: warm heirloom cream-yellow to rich honey-amber
  basic_cburnett: {
    gradStops: ['#fef8d8', '#f6d354', '#df9f20'],
    celShadow: '#b8740c',
    baseShadow: 'rgba(146, 75, 12, 0.45)',
    topHighlight: '#fffdf5'
  },
  // Merida: classic Staunton warm amber-gold
  basic_merida: {
    gradStops: ['#fef3c7', '#fbbf24', '#d97706'],
    celShadow: '#b45309',
    baseShadow: 'rgba(146, 64, 14, 0.45)',
    topHighlight: '#fffbeb'
  },
  // Cases: bold woodcut deep cadmium gold
  basic_cases: {
    gradStops: ['#fef08a', '#eab308', '#ca8a04'],
    celShadow: '#a16207',
    baseShadow: 'rgba(133, 77, 14, 0.50)',
    topHighlight: '#fef9c3'
  },
  // Tournament (Neo): heirloom warm saffron-gold
  neo: {
    gradStops: ['#fef3c7', '#f59e0b', '#d97706'],
    celShadow: '#b45309',
    baseShadow: 'rgba(146, 64, 14, 0.48)',
    topHighlight: '#fffdf7'
  },
  // Granite / Classic: honed sandstone travertine ochre-gold
  classic: {
    gradStops: ['#fef9c3', '#eab308', '#c28108'],
    celShadow: '#92400e',
    baseShadow: 'rgba(113, 63, 18, 0.48)',
    topHighlight: '#fefce8'
  },
  // Electric / Modern: radiant electric citrus-gold
  modern: {
    gradStops: ['#ffff80', '#fde047', '#eab308'],
    celShadow: '#ca8a04',
    baseShadow: 'rgba(161, 98, 7, 0.52)',
    topHighlight: '#ffffff'
  },
  // Carved Wood: polished boxwood amber & warm honey maple
  wood: {
    gradStops: ['#fef3c7', '#f59e0b', '#b45309'],
    celShadow: '#92400e',
    baseShadow: 'rgba(120, 53, 15, 0.55)',
    topHighlight: '#fffbeb'
  },
  // Hairline / Minimal: architectural pale champagne-lemon gold
  minimal: {
    gradStops: ['#fefce8', '#fef08a', '#e0c54e'],
    celShadow: '#bca030',
    baseShadow: 'rgba(142, 118, 30, 0.42)',
    topHighlight: '#ffffff'
  },
  // Cyber: radiant laser cyber-amber
  cyber: {
    gradStops: ['#fef08a', '#facc15', '#f97316'],
    celShadow: '#c2410c',
    baseShadow: 'rgba(194, 65, 12, 0.55)',
    topHighlight: '#e0f2fe'
  },
  // Prism / Glass: luminous sunlit citrine crystal
  glass: {
    gradStops: ['#fffbeb', '#fde047', '#f59e0b'],
    celShadow: '#d97706',
    baseShadow: 'rgba(180, 83, 9, 0.42)',
    topHighlight: '#ffffff'
  },
  // Throne / Gold: sovereign imperial deep 24k gold
  gold: {
    gradStops: ['#fffbeb', '#facc15', '#b45309'],
    celShadow: '#854d0e',
    baseShadow: 'rgba(113, 63, 18, 0.58)',
    topHighlight: '#ffffff'
  },
  // Retro 8-bit Pixel: arcade bright pixel yellow
  retro: {
    gradStops: ['#fef08a', '#facc15', '#ca8a04'],
    celShadow: '#eab308',
    baseShadow: '#a16207',
    topHighlight: '#fef9c3'
  },
  // Citadel / Gothic: burnished cathedral antique brass-gold
  gothic: {
    gradStops: ['#fef3c7', '#d97706', '#92400e'],
    celShadow: '#78350f',
    baseShadow: 'rgba(120, 53, 15, 0.55)',
    topHighlight: '#f8fafc'
  },
  // Bulkhead / Metal: precision-milled titanium-brass gold
  metal: {
    gradStops: ['#fef9c3', '#eab308', '#947513'],
    celShadow: '#715a0c',
    baseShadow: 'rgba(80, 65, 12, 0.52)',
    topHighlight: '#ffffff'
  },
  // Ruby: saffron sunset-gold with warm rose-amber depth
  ruby: {
    gradStops: ['#fff1f2', '#facc15', '#e11d48'],
    celShadow: '#be123c',
    baseShadow: 'rgba(159, 18, 57, 0.52)',
    topHighlight: '#ffffff'
  },
  // Emerald / Jade: imperial sun-jade citrine-gold
  emerald_gem: {
    gradStops: ['#ecfdf5', '#fde047', '#10b981'],
    celShadow: '#047857',
    baseShadow: 'rgba(4, 120, 87, 0.50)',
    topHighlight: '#ffffff'
  },
  // Venom / Monochrome Bold: striking chartreuse acid-gold
  monochrome_bold: {
    gradStops: ['#f7fee7', '#d9f99d', '#84cc16'],
    celShadow: '#4d7c0f',
    baseShadow: 'rgba(54, 83, 20, 0.55)',
    topHighlight: '#ffffff'
  },
  // Celestial: radiant solar-flare gold
  celestial: {
    gradStops: ['#fffbeb', '#fde68a', '#d97706'],
    celShadow: '#b45309',
    baseShadow: 'rgba(146, 64, 14, 0.54)',
    topHighlight: '#ffffff'
  },
  // Orbital Horizon: solar-flare gold with cobalt horizon trim
  orbital_horizon: {
    gradStops: ['#fefce8', '#facc15', '#eab308'],
    celShadow: '#b45309',
    baseShadow: 'rgba(30, 58, 138, 0.48)',
    topHighlight: '#ffffff'
  }
};

export function getDuckPalette(set: PieceSetId): DuckThemePalette {
  return DUCK_THEME_PALETTES[set] || DUCK_THEME_PALETTES.neo;
}

/**
 * Low, compact rounded cushion plinth ("sitting place") filled with the exact same
 * yellow-gold gradient as the duck body, with theme-matched outlines, sculpted base shadow,
 * and delicate surface trim details. Sits flush on y = 40.3 with zero pawn collar or conical pawn skirt.
 */
function renderThemedCushionBase(
  p: PieceRenderProps,
  outlineStroke: string,
  fillGradUrl: string,
  palette: DuckThemePalette
): React.ReactNode {
  const { uid, set, inner, sw, cutoutSw, join, cap } = p;
  const sheenOpacity = set === 'basic_neo' ? 0.45 : 0.72;

  // Chamfered architectural shoulder for cyber & orbital_horizon
  if (set === 'cyber' || set === 'orbital_horizon') {
    const chamferD = 'M10.3 40.3V36.4L12.6 33.8H32.4L34.7 36.4V40.3Z';
    return (
      <ClippedShape uid={uid} part="d_cushion" d={chamferD} fill={fillGradUrl} stroke={outlineStroke} sw={sw} join={join} cap={cap}>
        <path d="M27.8 33.8H32.4L34.7 36.4V40.3H29.6C29.8 38.0 29.2 35.6 27.8 33.8Z" fill={palette.baseShadow} />
        <path d="M11.6 36.4L13.1 34.6H31.9L33.4 36.4" stroke={palette.topHighlight} strokeWidth={0.95} fill="none" opacity={sheenOpacity} />
        <line x1="12.4" y1="37.7" x2="32.6" y2="37.7" stroke={inner} strokeWidth={cutoutSw * 1.05} opacity="0.85" />
      </ClippedShape>
    );
  }

  // Bowed cloud-scroll jade cushion for emerald_gem
  if (set === 'emerald_gem') {
    const jadeD = 'M10.2 40.3C9.8 37.8 10.6 33.8 13.6 33.8H31.4C34.4 33.8 35.2 37.8 34.8 40.3Z';
    return (
      <ClippedShape uid={uid} part="d_cushion" d={jadeD} fill={fillGradUrl} stroke={outlineStroke} sw={sw} join={join} cap={cap}>
        <path d="M27.8 33.8H31.4C34.4 33.8 35.2 37.8 34.8 40.3H29.8C30.2 38.0 29.4 35.6 27.8 33.8Z" fill={palette.baseShadow} />
        <path d="M11.8 36.6C12.0 35.2 13.0 34.5 14.4 34.5H30.6C32.0 34.5 33.0 35.2 33.2 36.6" stroke={palette.topHighlight} strokeWidth={0.95} fill="none" opacity={0.68} />
        <path d="M12.2 38.4C13.0 37.6 14.2 37.6 15.0 38.4M30.0 38.4C30.8 37.6 32.0 37.6 32.8 38.4" stroke={inner} strokeWidth={cutoutSw * 0.9} fill="none" opacity="0.75" />
      </ClippedShape>
    );
  }

  // Beveled gothic / minimal plinth
  if (set === 'gothic' || set === 'minimal') {
    const bevelD = 'M10.3 40.3V36.4C10.3 35.0 11.4 33.8 13.0 33.8H32.0C33.6 33.8 34.7 35.0 34.7 36.4V40.3Z';
    return (
      <ClippedShape uid={uid} part="d_cushion" d={bevelD} fill={fillGradUrl} stroke={outlineStroke} sw={sw} join={join} cap={cap}>
        <path d="M28.0 33.8H32.0C33.6 33.8 34.7 35.0 34.7 36.4V40.3H29.8C30.0 38.0 29.4 35.6 28.0 33.8Z" fill={palette.baseShadow} />
        <path d="M11.4 36.4C11.4 35.3 12.2 34.5 13.4 34.5H31.6" stroke={palette.topHighlight} strokeWidth={0.9} fill="none" opacity={0.62} />
        {set === 'minimal' ? (
          <>
            <line x1="16.5" y1="35.3" x2="16.5" y2="39.2" stroke={inner} strokeWidth={cutoutSw * 0.8} opacity="0.55" />
            <line x1="22.5" y1="35.3" x2="22.5" y2="39.2" stroke={inner} strokeWidth={cutoutSw * 0.8} opacity="0.55" />
            <line x1="28.5" y1="35.3" x2="28.5" y2="39.2" stroke={inner} strokeWidth={cutoutSw * 0.8} opacity="0.55" />
          </>
        ) : (
          <path d="M20.4 39.8V37.2C20.4 36.2 22.5 35.2 22.5 35.2C22.5 35.2 24.6 36.2 24.6 37.2V39.8" stroke={inner} strokeWidth={cutoutSw * 0.95} fill="none" opacity="0.82" />
        )}
      </ClippedShape>
    );
  }

  // Standard curved cushion plinth (Classic, Neo, Wood, Glass, Metal, Ruby, Gold, Modern, Monochrome, Celestial)
  const cushionD =
    set === 'basic_cburnett'
      ? 'M10.2 40.3C10.1 37.6 10.6 34.0 13.7 33.8H31.3C34.4 34.0 34.9 37.6 34.8 40.3C30.6 39.5 26.2 39.4 22.5 39.8C18.8 39.4 14.4 39.5 10.2 40.3Z'
      : 'M10.3 40.3V36.9C10.3 34.8 11.7 33.8 13.7 33.8H31.3C33.3 33.8 34.7 34.8 34.7 36.9V40.3Z';

  return (
    <ClippedShape uid={uid} part="d_cushion" d={cushionD} fill={fillGradUrl} stroke={outlineStroke} sw={sw} join={join} cap={cap}>
      {/* Right-side sculpted base shadow */}
      <path d="M27.8 33.8H31.3C33.3 33.8 34.7 34.8 34.7 36.9V40.3H29.6C30.0 38.0 29.4 35.6 27.8 33.8Z" fill={palette.baseShadow} />
      {/* Upper rim highlight matching reference sitting-place bevel */}
      <path
        d="M11.4 36.8C11.4 35.4 12.4 34.5 14.0 34.5H31.0C32.4 34.5 33.4 35.2 33.6 36.4"
        stroke={palette.topHighlight}
        strokeWidth={1.05}
        fill="none"
        opacity={sheenOpacity}
      />
      {/* Theme-specific surface finish details */}
      {set === 'glass' && (
        <>
          <path d="M13.0 40.2L17.6 34.0H20.8L16.2 40.2Z" fill={palette.topHighlight} opacity="0.38" />
          <line x1="22.5" y1="34.2" x2="22.5" y2="39.8" stroke={palette.topHighlight} strokeWidth="0.8" opacity="0.62" />
        </>
      )}
      {set === 'wood' && (
        <path d="M11.5 37.8C15.5 36.8 19.5 38.8 24.5 37.6C28.0 36.8 31.0 37.8 33.5 37.2" stroke={inner} strokeWidth={cutoutSw * 0.78} fill="none" opacity="0.55" />
      )}
      {set === 'metal' && (
        <>
          <line x1="11.2" y1="36.4" x2="33.8" y2="36.4" stroke={palette.topHighlight} strokeWidth="0.7" opacity="0.55" />
          <line x1="11.2" y1="38.2" x2="33.8" y2="38.2" stroke={inner} strokeWidth={cutoutSw * 0.75} opacity="0.45" />
        </>
      )}
      {set === 'ruby' && (
        <path d="M11.6 37.4C14.8 36.4 18.8 38.0 22.5 37.0C26.2 38.0 30.2 36.4 33.4 37.4" stroke={inner} strokeWidth={cutoutSw * 0.9} fill="none" opacity="0.75" />
      )}
      {(set === 'gold' || set === 'celestial' || set === 'classic') && (
        <polygon points="22.5,35.8 23.9,37.2 22.5,38.6 21.1,37.2" fill={inner} opacity="0.82" />
      )}
      {set === 'monochrome_bold' && (
        <path d="M13.5 37.6C17.5 36.6 27.5 36.6 31.5 37.6" stroke={inner} strokeWidth={cutoutSw * 0.95} fill="none" opacity="0.82" />
      )}
    </ClippedShape>
  );
}

/**
 * Renders the redesigned sculpted Duck piece:
 * - Left-facing plump rubber duck silhouette (rounded head, open 2-part curved beak, upright oval eye,
 *   S-curve chest/neck, upturned tail peak, curved side wing with feather notch and top highlight rim)
 * - UNIFIED continuous yellow-gold gradient spanning the entire piece from crown through cushion base
 * - Distinct per-theme yellow-gold palette tuned to each theme's style, contrast, and materials
 * - Unified yellow-gold 8-bit pixel duck + matching yellow pixel cushion base in Retro mode
 */
export function renderSculptedDuck(p: PieceRenderProps): React.ReactNode {
  const { uid, set, sw, join, cap } = p;
  const st = themedStroke(p);
  const palette = getDuckPalette(set);
  const duckGradId = `duck_grad_${uid}`;
  const fillGradUrl = `url(#${duckGradId})`;

  // 8-bit Retro Pixel-Art Duck Sprite matching the exact reference silhouette + low pixel cushion base
  if (set === 'retro') {
    const cr = 'crispEdges' as const;
    const pixelYellow = palette.gradStops[1]; // '#facc15'
    return (
      <g shapeRendering={cr}>
        {/* Low stepped pixel cushion base (y = 34..40, zero pawn collar/skirt) - UNIFIED YELLOW PIXEL BASE */}
        <ClippedShape
          uid={uid}
          part="d_px_cushion"
          d="M10 36h2v-2h21v2h2v4H10z"
          fill={pixelYellow}
          stroke={st}
          sw={sw}
          join={join}
          cap={cap}
          shapeRendering={cr}
        >
          <rect x="12" y="35" width="18" height="1" fill={palette.topHighlight} opacity="0.85" />
          <rect x="29" y="34" width="6" height="6" fill={palette.celShadow} />
          <rect x="12" y="38" width="21" height="2" fill={palette.baseShadow} opacity="0.6" />
        </ClippedShape>

        {/* Plump left-facing pixel duck body, rounded head, upturned tail & open pixel beak */}
        <ClippedShape
          uid={uid}
          part="d_px_body"
          d="M17 6h8v1h2v2h1v6h-2v3h5v-1h2v-2h3v4h1v8h-1v4h-2v2h-2v1H14v-1h-2v-2h-2v-3H9v-6h1v-3h2v-2H8v-2h2v-1H7v-1H5v-2h4v1h4V8h2V7h2z"
          fill={pixelYellow}
          stroke={st}
          sw={sw}
          join={join}
          cap={cap}
          shapeRendering={cr}
        >
          {/* Top crown highlight */}
          <rect x="17" y="7" width="6" height="1" fill={palette.topHighlight} opacity="0.85" />
          {/* Left chest & belly warm amber shade */}
          <rect x="10" y="21" width="2" height="8" fill={palette.celShadow} />
          <rect x="12" y="29" width="2" height="4" fill={palette.celShadow} />
          {/* Neck-back hollow & under-tail shadow */}
          <rect x="25" y="16" width="8" height="2" fill={palette.celShadow} />
          {/* Right rump amber cel shadow */}
          <rect x="33" y="19" width="3" height="12" fill={palette.celShadow} />
          <rect x="31" y="30" width="3" height="3" fill={palette.celShadow} />
          {/* Cheek-beak smile curve */}
          <rect x="13" y="11" width="2" height="5" fill={st} />
          {/* Upright pixel eye */}
          <rect x="16" y="9" width="2" height="3" fill={st} />
        </ClippedShape>

        {/* Pixel side wing with top rim highlight & tip feather notch */}
        <ClippedShape
          uid={uid}
          part="d_px_wing"
          d="M17 22h7v1h3v2h4v2h-1v2h-2v2H18v-1h-2v-2h-1v-4h2z"
          fill={pixelYellow}
          stroke={st}
          sw={thinBorder(sw, 0.92)}
          join={join}
          cap={cap}
          shapeRendering={cr}
        >
          <rect x="17" y="23" width="6" height="1" fill={palette.topHighlight} opacity="0.85" />
          <rect x="25" y="27" width="5" height="1" fill={st} />
        </ClippedShape>
      </g>
    );
  }

  // Smooth sculpted vector Duck matching attached reference screenshot
  const duckBodyD =
    'M19.6 5.5C24.4 5.5 27.5 8.8 27.3 13.4C27.2 15.2 25.0 16.5 24.8 17.6C26.8 19.6 31.6 18.8 34.7 15.0C35.3 14.3 36.2 14.7 36.5 16.0C37.8 21.0 38.4 27.2 34.8 31.4C33.6 32.8 32.3 33.5 31.0 33.8H14.0C11.0 32.6 8.6 29.2 8.6 24.6C8.6 21.0 10.6 18.2 13.0 16.6C10.8 17.3 8.3 17.1 7.6 16.1C7.3 15.6 8.6 14.4 10.6 13.8C7.8 13.2 5.4 11.6 5.4 10.4C5.4 9.5 8.6 10.8 11.8 10.0C13.2 7.2 16.0 5.5 19.6 5.5Z';

  const wingD =
    'M14.6 26.0C14.6 22.0 18.4 20.4 22.4 21.2C25.8 21.9 28.5 25.3 31.8 27.0C29.4 30.8 24.2 32.0 19.4 31.2C16.2 30.6 14.6 28.6 14.6 26.0Z';

  const innerLineSw = Math.max(1.05, Number((sw * 0.92).toFixed(2)));
  const outlineJoin = 'round' as const;
  const outlineCap = 'round' as const;

  return (
    <g strokeLinejoin={outlineJoin} strokeLinecap={outlineCap}>
      <defs>
        {/* Continuous uniform spatial gradient running from duck crown (y=5) down to cushion base bottom (y=41) */}
        <linearGradient
          id={duckGradId}
          x1="18"
          y1="5"
          x2="27"
          y2="41"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={palette.gradStops[0]} />
          <stop offset="50%" stopColor={palette.gradStops[1]} />
          <stop offset="100%" stopColor={palette.gradStops[2]} />
        </linearGradient>
      </defs>

      {/* Low rounded cushion sitting base ("sitting place") - UNIFIED YELLOW-GOLD GRADIENT */}
      {renderThemedCushionBase(p, st, fillGradUrl, palette)}

      {/* Plump Duck head, open curved beak, chest, concave back, upturned tail & belly */}
      <ClippedShape
        uid={uid}
        part="d_body"
        d={duckBodyD}
        fill={fillGradUrl}
        stroke={st}
        sw={sw}
        join={outlineJoin}
        cap={outlineCap}
      >
        {/* Warm theme-tuned cel-shadows along chest, under-cheek, neck hollow & right rump */}
        <path
          d="M12.6 16.8C9.8 19.8 9.2 26.8 14.0 33.8H11.0C7.8 28.6 7.8 20.4 11.4 16.4Z"
          fill={palette.celShadow}
          opacity="0.34"
        />
        <path
          d="M11.6 16.3C13.2 16.8 14.8 15.8 15.4 14.2C16.2 16.0 14.6 17.8 12.2 17.5Z"
          fill={palette.celShadow}
          opacity="0.32"
        />
        <path
          d="M24.6 15.4C25.4 17.0 28.0 18.4 31.8 17.6C33.8 17.2 35.4 15.6 36.2 14.6C35.2 18.0 31.6 20.0 27.0 19.6C24.4 19.4 23.2 17.4 24.6 15.4Z"
          fill={palette.celShadow}
          opacity="0.32"
        />
        <path
          d="M35.2 16.2C37.6 21.2 38.0 28.0 33.8 33.8H28.8C33.2 31.4 35.8 24.8 35.2 16.2Z"
          fill={palette.celShadow}
          opacity="0.36"
        />

        {/* Soft crown & upper-beak specular highlight */}
        <path
          d="M14.4 8.2C16.6 6.4 20.4 6.1 22.8 7.5"
          stroke={palette.topHighlight}
          strokeWidth={1.1}
          fill="none"
          opacity="0.75"
        />
        <path
          d="M6.4 10.6C7.8 11.2 9.4 11.1 10.9 10.6"
          stroke={palette.topHighlight}
          strokeWidth={0.85}
          fill="none"
          opacity="0.65"
        />

        {/* Curved smiling cheek fold framing the open beak base */}
        <path
          d="M11.8 10.0C14.9 11.2 15.1 15.2 12.6 16.6"
          stroke={st}
          strokeWidth={innerLineSw}
          fill="none"
        />

        {/* Crisp dark upright oval eye */}
        <ellipse
          cx="16.4"
          cy="10.4"
          rx="1.12"
          ry="1.62"
          transform="rotate(-6 16.4 10.4)"
          fill={st}
        />
      </ClippedShape>

      {/* Plump side wing with top specular rim & upturned feather notch */}
      <ClippedShape
        uid={uid}
        part="d_wing"
        d={wingD}
        fill={fillGradUrl}
        stroke={st}
        sw={sw}
        join={outlineJoin}
        cap={outlineCap}
      >
        <path
          d="M15.8 25.4C16.0 22.6 18.8 21.3 22.0 21.8"
          stroke={palette.topHighlight}
          strokeWidth={1.15}
          fill="none"
          opacity="0.85"
        />
        <path
          d="M17.6 30.2C22.4 31.3 27.6 30.1 30.8 27.4L31.8 27.0C29.4 30.8 24.2 32.0 19.4 31.2Z"
          fill={palette.celShadow}
          opacity="0.28"
        />
        <path
          d="M31.3 27.1C29.1 28.4 26.8 28.5 24.9 27.9"
          stroke={st}
          strokeWidth={innerLineSw}
          fill="none"
        />
      </ClippedShape>
    </g>
  );
}
