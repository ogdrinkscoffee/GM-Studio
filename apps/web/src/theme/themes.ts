import {
  AppThemeId,
  BoardOrnamentKind,
  BoardThemeId,
  ColorMode,
  CustomBoardRecipe,
  PieceSetId,
  SignatureBoardId,
  UserSettings
} from '../types/chess';

export type { BoardOrnamentKind } from '../types/chess';

/* ------------------------------------------------------------------ */
/*  Board themes                                                       */
/* ------------------------------------------------------------------ */

export interface BoardFrameParts {
  corners?: boolean;
  edges?: boolean;
  sides?: boolean;
  studs?: boolean;
}

export interface BoardFrameConfig {
  /** Which ornament set the frame draws (see components/BoardFrame.tsx). */
  ornament: BoardOrnamentKind | 'none';
  /** Hide individual ornament groups (all shown by default). */
  parts?: BoardFrameParts;
  /** Show the inset filigree line in the band (default on). */
  bandLine?: boolean;
  /** Animate every ornament group, not just the set's defaults. */
  animateAll?: boolean;
  /** CSS background for the frame band (gradients / patterns). */
  plating: string;
  /** Outer rim colour. */
  rim: string;
  /** Thin line framing the squares. */
  innerLine: string;
  /** Ornament palette. */
  primary: string;
  secondary: string;
  accent: string;
  /** Optional outer glow colour. */
  glow?: string;
  /** Band thickness as % of board width. */
  thickness?: number;
  /** Corner radius in px. */
  radius?: number;
  /** Ornament animation flavour. */
  motion?: 'pulse' | 'twinkle' | 'shimmer' | 'flicker';
  /** Render the band with a frosted backdrop blur. */
  frosted?: boolean;
}

export interface BoardThemeConfig {
  id: BoardThemeId;
  name: string;
  darkHex: string;
  lightHex: string;
  selectedHex: string;
  lastMoveHex: string;
  coordDark: string;
  coordLight: string;
  description: string;
  /** Signature boards are paired with a piece style. */
  pieceSet?: PieceSetId;
  frame?: BoardFrameConfig;
  /** CSS background-image layered over the square colour. */
  squareTexture?: { dark?: string; light?: string };
}

export interface AppThemeConfig {
  id: AppThemeId;
  name: string;
  mode: ColorMode;
  bgHex: string;
  /** Atmospheric layers painted behind the whole app. */
  bgGradient: string;
  headerHex: string;
  cardHex: string;
  cardSecondaryHex: string;
  cardBorderHex: string;
  /** Must stay a 6-digit hex: components append alpha suffixes to it. */
  accentHex: string;
  /** Paired thematic secondary accent (6-digit hex, never a surface tint). */
  accent2Hex: string;
  /** Subtle active-control fill derived from accent or muted surface tint. */
  accentTintHex?: string;
  accentTextHex: string;
  textPrimary: string;
  textSecondary: string;
  textMutedHex: string;
  surfaceHoverHex: string;
  description: string;
}

export interface AppThemeFamily {
  id: AppThemeId;
  name: string;
  description: string;
  dark: Omit<AppThemeConfig, 'id' | 'name' | 'mode' | 'description'>;
  light: Omit<AppThemeConfig, 'id' | 'name' | 'mode' | 'description'>;
}

export interface PieceSetConfig {
  id: PieceSetId;
  name: string;
  tagline: string;
  icon: string;
}

const svgUrl = (svg: string) => `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;

/* Classic colour-only boards ---------------------------------------- */

export const ALL_15_BOARD_THEMES: BoardThemeConfig[] = [
  { id: 'emerald', name: 'Emerald', darkHex: '#739552', lightHex: '#ebecd0', selectedHex: 'rgba(186, 202, 68, 0.85)', lastMoveHex: 'rgba(246, 246, 105, 0.45)', coordDark: '#ebecd0', coordLight: '#739552', description: 'Iconic tournament emerald and buff parchment' },
  { id: 'wood', name: 'Walnut', darkHex: '#8b5a3c', lightHex: '#ebd8b7', selectedHex: 'rgba(217, 162, 66, 0.85)', lastMoveHex: 'rgba(229, 185, 92, 0.45)', coordDark: '#ebd8b7', coordLight: '#7c4d30', description: 'Handcrafted European walnut and warm sugar maple' },
  { id: 'obsidian', name: 'Obsidian', darkHex: '#181e28', lightHex: '#2e3848', selectedHex: 'rgba(59, 130, 246, 0.75)', lastMoveHex: 'rgba(59, 130, 246, 0.35)', coordDark: '#94a3b8', coordLight: '#cbd5e1', description: 'Ultra dark midnight carbon steel' },
  { id: 'abyssal_slate', name: 'Abyssal', darkHex: '#182232', lightHex: '#43556d', selectedHex: 'rgba(96, 165, 250, 0.8)', lastMoveHex: 'rgba(96, 165, 250, 0.36)', coordDark: '#cbd5e1', coordLight: '#0f172a', description: 'Deep abyssal obsidian slate with ice-blue highlights' },
  { id: 'slate', name: 'Slate', darkHex: '#475569', lightHex: '#cbd5e1', selectedHex: 'rgba(56, 189, 248, 0.8)', lastMoveHex: 'rgba(56, 189, 248, 0.4)', coordDark: '#cbd5e1', coordLight: '#475569', description: 'Cool architectural slate and mist' },
  { id: 'glass', name: 'Glass', darkHex: 'rgba(30, 41, 59, 0.88)', lightHex: 'rgba(226, 232, 240, 0.88)', selectedHex: 'rgba(16, 185, 129, 0.8)', lastMoveHex: 'rgba(52, 211, 153, 0.4)', coordDark: '#e2e8f0', coordLight: '#334155', description: 'Frosted translucent crystal' },
  { id: 'marble', name: 'Marble', darkHex: '#334155', lightHex: '#f1f5f9', selectedHex: 'rgba(234, 179, 8, 0.85)', lastMoveHex: 'rgba(250, 204, 21, 0.4)', coordDark: '#f1f5f9', coordLight: '#334155', description: 'Carrara marble and Nero Marquina' },
  { id: 'crimson', name: 'Crimson', darkHex: '#881337', lightHex: '#ffe4e6', selectedHex: 'rgba(244, 63, 94, 0.85)', lastMoveHex: 'rgba(251, 113, 133, 0.45)', coordDark: '#ffe4e6', coordLight: '#881337', description: 'Deep ruby wine & blush velvet' },
  { id: 'ocean', name: 'Ocean', darkHex: '#1e3a8a', lightHex: '#dbeafe', selectedHex: 'rgba(6, 182, 212, 0.85)', lastMoveHex: 'rgba(56, 189, 248, 0.45)', coordDark: '#dbeafe', coordLight: '#1e3a8a', description: 'Deep naval ocean & cool sea foam' },
  { id: 'desert', name: 'Sahara', darkHex: '#9a3412', lightHex: '#ffedd5', selectedHex: 'rgba(249, 115, 22, 0.85)', lastMoveHex: 'rgba(251, 146, 60, 0.45)', coordDark: '#ffedd5', coordLight: '#9a3412', description: 'Terracotta clay & warm desert sand' },
  { id: 'forest', name: 'Evergreen', darkHex: '#14532d', lightHex: '#dcfce7', selectedHex: 'rgba(34, 197, 94, 0.85)', lastMoveHex: 'rgba(74, 222, 128, 0.45)', coordDark: '#dcfce7', coordLight: '#14532d', description: 'Nordic spruce & spring clover' },
  { id: 'sunset', name: 'Sunset', darkHex: '#581c87', lightHex: '#fed7aa', selectedHex: 'rgba(236, 72, 153, 0.85)', lastMoveHex: 'rgba(244, 114, 182, 0.45)', coordDark: '#fed7aa', coordLight: '#581c87', description: 'Imperial violet & warm apricot' },
  { id: 'amethyst', name: 'Amethyst', darkHex: '#581c87', lightHex: '#f3e8ff', selectedHex: 'rgba(168, 85, 247, 0.85)', lastMoveHex: 'rgba(192, 132, 252, 0.45)', coordDark: '#f3e8ff', coordLight: '#581c87', description: 'Crystalline amethyst & lavender' },
  { id: 'mocha', name: 'Mocha', darkHex: '#451a03', lightHex: '#fef3c7', selectedHex: 'rgba(217, 119, 6, 0.85)', lastMoveHex: 'rgba(245, 158, 11, 0.45)', coordDark: '#fef3c7', coordLight: '#451a03', description: 'Espresso & frothy cream' },
  { id: 'monochrome', name: 'Monochrome', darkHex: '#090d16', lightHex: '#f8fafc', selectedHex: 'rgba(16, 185, 129, 0.85)', lastMoveHex: 'rgba(148, 163, 184, 0.5)', coordDark: '#f8fafc', coordLight: '#090d16', description: 'High-contrast black & white' }
];

/* Signature boards: one per piece style, with clean mitered bezels --- */

const WOOD_GRAIN_LIGHT = svgUrl(
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120">' +
    '<g fill="none" stroke-linecap="round">' +
      '<path d="M11 0C16 40 6 80 11 120M29 0C24 38 34 82 29 120M47 0C52 42 42 78 47 120M66 0C61 36 71 84 66 120M85 0C90 40 80 80 85 120M104 0C99 38 109 82 104 120" stroke="#8c5f31" stroke-opacity="0.08" stroke-width="1.2"/>' +
      '<path d="M20 0C16 42 24 78 20 120M38 0C42 38 34 82 38 120M56 0C52 40 60 80 56 120M75 0C79 38 71 82 75 120M94 0C90 42 98 78 94 120M113 0C117 38 109 82 113 120" stroke="#a67441" stroke-opacity="0.055" stroke-width="2.4"/>' +
      '<path d="M33 0Q38 60 33 120M79 0Q74 60 79 120" stroke="#fff9ef" stroke-opacity="0.22" stroke-width="1.6"/>' +
      '<path d="M14 28v7M51 74v8M89 44v6M108 92v7" stroke="#7c5025" stroke-opacity="0.08" stroke-width="0.8"/>' +
    '</g>' +
  '</svg>'
);
const WOOD_GRAIN_DARK = svgUrl(
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120">' +
    '<g fill="none" stroke-linecap="round">' +
      '<path d="M0 9C36 4 84 14 120 9M0 24C42 29 78 19 120 24M0 41C34 35 86 47 120 41M0 57C44 63 76 51 120 57M0 74C38 68 82 80 120 74M0 91C42 96 78 86 120 91M0 108C34 103 86 113 120 108" stroke="#2f1707" stroke-opacity="0.14" stroke-width="1.35"/>' +
      '<path d="M0 16C45 20 75 12 120 16M0 33C35 28 85 38 120 33M0 49C46 53 74 45 120 49M0 65C36 61 84 69 120 65M0 82C44 87 76 77 120 82M0 99C36 95 84 103 120 99M0 115C44 119 76 111 120 115" stroke="#47240d" stroke-opacity="0.10" stroke-width="2.6"/>' +
      '<path d="M0 28Q60 21 120 28M0 69Q60 76 120 69M0 103Q60 97 120 103" stroke="#d8a26d" stroke-opacity="0.065" stroke-width="1.8"/>' +
      '<path d="M18 13h9M68 37h12M32 61h8M92 86h10M48 111h9" stroke="#241003" stroke-opacity="0.16" stroke-width="0.9"/>' +
    '</g>' +
  '</svg>'
);
const STONE_SPECKLE_DARK = svgUrl(
  '<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84">' +
    '<g fill="#fff"><circle cx="11" cy="14" r="0.8" fill-opacity="0.08"/><circle cx="46" cy="9" r="0.6" fill-opacity="0.07"/><circle cx="69" cy="39" r="0.9" fill-opacity="0.06"/><circle cx="26" cy="54" r="0.7" fill-opacity="0.08"/><circle cx="59" cy="71" r="0.6" fill-opacity="0.07"/></g>' +
    '<g fill="#000"><circle cx="33" cy="26" r="0.9" fill-opacity="0.08"/><circle cx="76" cy="15" r="0.7" fill-opacity="0.07"/><circle cx="15" cy="69" r="0.8" fill-opacity="0.07"/><circle cx="44" cy="76" r="0.6" fill-opacity="0.06"/></g>' +
    '<path d="M0 44c20-5 34 6 54 1s20-8 30-5" fill="none" stroke="#fff" stroke-opacity="0.045" stroke-width="0.9"/>' +
  '</svg>'
);
const STONE_SPECKLE_LIGHT = svgUrl(
  '<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84">' +
    '<g fill="#423b31"><circle cx="14" cy="18" r="0.7" fill-opacity="0.07"/><circle cx="54" cy="11" r="0.6" fill-opacity="0.06"/><circle cx="71" cy="48" r="0.8" fill-opacity="0.055"/><circle cx="29" cy="62" r="0.6" fill-opacity="0.065"/><circle cx="45" cy="37" r="0.5" fill-opacity="0.05"/></g>' +
    '<path d="M0 32c22 6 36-5 56 0s18 8 28 5" fill="none" stroke="#423b31" stroke-opacity="0.04" stroke-width="0.85"/>' +
  '</svg>'
);

export const SIGNATURE_BOARDS: BoardThemeConfig[] = [
  {
    id: 'sig_neo', pieceSet: 'neo', name: 'Arena',
    darkHex: '#316b47', lightHex: '#f3f3eb',
    selectedHex: 'rgba(186, 202, 68, 0.85)', lastMoveHex: 'rgba(246, 246, 105, 0.5)',
    coordDark: '#f3f3eb', coordLight: '#316b47',
    description: 'Mitered carbon-fibre stage with emerald inlays and championship crest',
    squareTexture: {
      dark: 'linear-gradient(155deg, rgba(255,255,255,0.07) 0%, transparent 48%, rgba(0,0,0,0.06) 100%)',
      light: 'linear-gradient(155deg, rgba(255,255,255,0.38) 0%, transparent 52%, rgba(47,107,69,0.04) 100%)'
    },
    frame: {
      ornament: 'tournament',
      parts: { studs: false },
      plating: [
        'repeating-linear-gradient(45deg, rgba(255,255,255,0.03) 0 2px, transparent 2px 5px)',
        'repeating-linear-gradient(-45deg, rgba(0,0,0,0.22) 0 2px, transparent 2px 5px)',
        'linear-gradient(145deg, #272f3d 0%, #11161f 52%, #202835 100%)'
      ].join(', '),
      rim: '#06080d', innerLine: '#4ade80',
      primary: '#e2e8f0', secondary: '#14261b', accent: '#4ade80',
      glow: 'rgba(74, 222, 128, 0.16)', thickness: 4.4, radius: 11
    }
  },
  {
    id: 'sig_minimal', pieceSet: 'minimal', name: 'Hairline',
    darkHex: '#c4c8ce', lightHex: '#f7f7f5',
    selectedHex: 'rgba(100, 116, 139, 0.45)', lastMoveHex: 'rgba(148, 163, 184, 0.35)',
    coordDark: '#f7f7f5', coordLight: '#7d838d',
    description: 'Museum archival mat with mitered seams and hairline corner ticks',
    squareTexture: {
      dark: 'linear-gradient(160deg, rgba(255,255,255,0.06) 0%, transparent 55%)',
      light: 'linear-gradient(160deg, rgba(255,255,255,0.45) 0%, transparent 55%)'
    },
    frame: {
      ornament: 'hairline',
      parts: { studs: false },
      plating: 'linear-gradient(180deg, #fafaf8 0%, #ededeb 100%)',
      rim: '#cfd0cb', innerLine: '#334155',
      primary: '#334155', secondary: '#94a3b8', accent: '#334155',
      thickness: 3.4, radius: 4
    }
  },
  {
    id: 'sig_modern', pieceSet: 'modern', name: 'Electric',
    darkHex: '#11254d', lightHex: '#e4f2ff',
    selectedHex: 'rgba(250, 204, 21, 0.56)', lastMoveHex: 'rgba(250, 204, 21, 0.34)',
    coordDark: '#fde047', coordLight: '#0f172a',
    description: 'Dark metallic chassis with animated volt conduits, corner pylons, and blueprint tiles',
    squareTexture: {
      dark: svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path d="M0 16h16M16 0v16" fill="none" stroke="#38bdf8" stroke-opacity="0.11" stroke-width="1"/></svg>'),
      light: svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path d="M0 16h16M16 0v16" fill="none" stroke="#0e2a5c" stroke-opacity="0.08" stroke-width="1"/></svg>')
    },
    frame: {
      ornament: 'electric',
      parts: { studs: false },
      plating: 'linear-gradient(165deg, #151e30 0%, #0d1526 48%, #080d18 100%)',
      rim: '#060a14', innerLine: '#38bdf8',
      primary: '#38bdf8', secondary: '#0d1526', accent: '#facc15',
      glow: 'rgba(56, 189, 248, 0.28)', thickness: 4.6, radius: 10
    }
  },
  {
    id: 'sig_wood', pieceSet: 'wood', name: 'Carved',
    darkHex: '#8a583a', lightHex: '#ecd9b8',
    selectedHex: 'rgba(218, 165, 68, 0.7)', lastMoveHex: 'rgba(232, 188, 96, 0.44)',
    coordDark: '#f2e2c4', coordLight: '#73462b',
    description: 'Mitered European walnut frame with boxwood inlays and organic maple grain',
    squareTexture: { dark: WOOD_GRAIN_DARK, light: WOOD_GRAIN_LIGHT },
    frame: {
      ornament: 'hardwood',
      parts: { studs: false },
      plating: `${WOOD_GRAIN_DARK}, linear-gradient(155deg, #5a3319 0%, #3d200d 52%, #502c15 100%)`,
      rim: '#231105', innerLine: '#d6ae6e',
      primary: '#e6c280', secondary: '#321908', accent: '#c89b54',
      thickness: 4.5, radius: 10
    }
  },
  {
    id: 'sig_classic', pieceSet: 'classic', name: 'Geode',
    darkHex: '#767e89', lightHex: '#ece6da',
    selectedHex: 'rgba(45, 212, 191, 0.58)', lastMoveHex: 'rgba(96, 165, 250, 0.42)',
    coordDark: '#ece6da', coordLight: '#5f6670',
    description: 'Mitered granite bezel with faceted sapphire and amethyst inlays',
    squareTexture: { dark: STONE_SPECKLE_DARK, light: STONE_SPECKLE_LIGHT },
    frame: {
      ornament: 'geode',
      parts: { studs: false },
      plating: `${STONE_SPECKLE_DARK}, linear-gradient(150deg, #575b63 0%, #383b41 52%, #4a4e56 100%)`,
      rim: '#1b1c20', innerLine: '#99c4d6',
      primary: '#60a5fa', secondary: '#2b2d33', accent: '#c084fc',
      glow: 'rgba(96, 165, 250, 0.16)', thickness: 4.5, radius: 10
    }
  },
  {
    id: 'sig_cyber', pieceSet: 'cyber', name: 'Cyber',
    darkHex: '#1b173d', lightHex: '#302963',
    selectedHex: 'rgba(34, 211, 238, 0.56)', lastMoveHex: 'rgba(244, 63, 94, 0.38)',
    coordDark: '#67e8f9', coordLight: '#fda4af',
    description: 'Precision obsidian-indigo chassis with restrained circuit traces',
    squareTexture: {
      dark: svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><path d="M0 32h24l8-8h32M32 0v24" fill="none" stroke="#22d3ee" stroke-opacity="0.06" stroke-width="0.9"/><circle cx="32" cy="24" r="1.1" fill="#22d3ee" fill-opacity="0.09"/></svg>'),
      light: svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><path d="M0 40h28l8 8h28" fill="none" stroke="#fb7185" stroke-opacity="0.055" stroke-width="0.9"/><circle cx="36" cy="48" r="1" fill="#fb7185" fill-opacity="0.08"/></svg>')
    },
    frame: {
      ornament: 'circuit',
      parts: { studs: false },
      plating: 'linear-gradient(145deg, #130f30 0%, #09071a 52%, #110d2b 100%)',
      rim: '#0f172a', innerLine: '#22d3ee',
      primary: '#22d3ee', secondary: '#f43f5e', accent: '#e879f9',
      glow: 'rgba(34, 211, 238, 0.22)', thickness: 4.3, radius: 6
    }
  },
  {
    id: 'sig_glass', pieceSet: 'glass', name: 'Prism',
    darkHex: '#567a9d', lightHex: '#e6f2fa',
    selectedHex: 'rgba(125, 211, 252, 0.68)', lastMoveHex: 'rgba(186, 230, 253, 0.52)',
    coordDark: '#e0f2fe', coordLight: '#3b648b',
    description: 'Frosted crystal bezel with mitered prism inlays',
    squareTexture: {
      dark: 'linear-gradient(140deg, rgba(255,255,255,0.12) 0%, transparent 48%, rgba(15,23,42,0.06) 100%)',
      light: 'linear-gradient(140deg, rgba(255,255,255,0.45) 0%, transparent 52%)'
    },
    frame: {
      ornament: 'crystal',
      parts: { studs: false },
      plating: 'linear-gradient(135deg, rgba(255,255,255,0.5) 0%, rgba(186,230,253,0.26) 45%, rgba(255,255,255,0.38) 72%, rgba(125,211,252,0.28) 100%)',
      rim: 'rgba(255,255,255,0.72)', innerLine: 'rgba(255,255,255,0.85)',
      primary: '#e0f2fe', secondary: '#7dd3fc', accent: '#ffffff',
      glow: 'rgba(125, 211, 252, 0.24)', thickness: 4.2, radius: 14, frosted: true
    }
  },
  {
    id: 'sig_gold', pieceSet: 'gold', name: 'Throne',
    darkHex: '#76222e', lightHex: '#f3e7ca',
    selectedHex: 'rgba(250, 204, 21, 0.68)', lastMoveHex: 'rgba(253, 224, 71, 0.42)',
    coordDark: '#f3e7ca', coordLight: '#76222e',
    description: 'Brushed gold-leaf mitered frame with fine royal inlays',
    squareTexture: {
      dark: svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><path d="M24 6l8 18-8 18-8-18z" fill="none" stroke="#f5d17a" stroke-opacity="0.065" stroke-width="0.9"/></svg>'),
      light: 'linear-gradient(150deg, rgba(255,255,255,0.32) 0%, transparent 58%)'
    },
    frame: {
      ornament: 'royal',
      parts: { studs: false },
      plating: 'linear-gradient(135deg, #8b5c0e 0%, #e5be67 22%, #ad7b14 48%, #f3d78a 64%, #9c6c10 84%, #6e4607 100%)',
      rim: '#442a04', innerLine: '#f6df98',
      primary: '#ffe494', secondary: '#704908', accent: '#be123c',
      glow: 'rgba(245, 209, 122, 0.22)', thickness: 4.6, radius: 10
    }
  },
  {
    id: 'sig_retro', pieceSet: 'retro', name: 'Arcade',
    darkHex: '#3b6b3b', lightHex: '#a6c236',
    selectedHex: 'rgba(250, 204, 21, 0.65)', lastMoveHex: 'rgba(15, 56, 15, 0.3)',
    coordDark: '#d9f99d', coordLight: '#144414',
    description: 'Crisp pocket-console bezel with restrained 8-bit corner & emblem inlays',
    squareTexture: {
      dark: svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" shape-rendering="crispEdges"><rect width="2" height="2" fill="#0f380f" fill-opacity="0.10"/><rect x="8" y="8" width="2" height="2" fill="#0f380f" fill-opacity="0.10"/></svg>'),
      light: svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" shape-rendering="crispEdges"><rect width="2" height="2" fill="#6b8b11" fill-opacity="0.12"/><rect x="8" y="8" width="2" height="2" fill="#6b8b11" fill-opacity="0.12"/></svg>')
    },
    frame: {
      ornament: 'pixel',
      parts: { studs: false },
      plating: 'linear-gradient(160deg, #2d1d6b 0%, #20134f 55%, #2a1a63 100%)',
      rim: '#0b0623', innerLine: '#eab308',
      primary: '#facc15', secondary: '#ef4444', accent: '#f8fafc',
      thickness: 4.4, radius: 2
    }
  },
  {
    id: 'sig_gothic', pieceSet: 'gothic', name: 'Citadel',
    darkHex: '#4f262e', lightHex: '#ccc6bb',
    selectedHex: 'rgba(225, 29, 72, 0.52)', lastMoveHex: 'rgba(190, 18, 60, 0.34)',
    coordDark: '#ccc6bb', coordLight: '#4f262e',
    description: 'Carved ashlar stone bezel with Gothic lancet and rose inlays',
    squareTexture: { dark: STONE_SPECKLE_DARK, light: STONE_SPECKLE_LIGHT },
    frame: {
      ornament: 'gothic',
      parts: { studs: false },
      plating: `${STONE_SPECKLE_DARK}, linear-gradient(160deg, #2c2c31 0%, #19191d 52%, #242428 100%)`,
      rim: '#070709', innerLine: '#9f1239',
      primary: '#a1a1aa', secondary: '#3f3f46', accent: '#e11d48',
      glow: 'rgba(159, 18, 57, 0.2)', thickness: 4.6, radius: 6
    }
  },
  {
    id: 'sig_metal', pieceSet: 'metal', name: 'Bulkhead',
    darkHex: '#525c6a', lightHex: '#c8cfd8',
    selectedHex: 'rgba(250, 204, 21, 0.52)', lastMoveHex: 'rgba(148, 163, 184, 0.48)',
    coordDark: '#e2e8f0', coordLight: '#475569',
    description: 'Mitered brushed-steel frame with recessed hex bolts',
    squareTexture: {
      dark: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.03) 0 1px, transparent 1px 4px), linear-gradient(155deg, rgba(255,255,255,0.06) 0%, transparent 50%)',
      light: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.025) 0 1px, transparent 1px 4px), linear-gradient(155deg, rgba(255,255,255,0.28) 0%, transparent 55%)'
    },
    frame: {
      ornament: 'industrial',
      parts: { studs: false },
      plating: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.035) 0 1px, transparent 1px 4px), linear-gradient(160deg, #586270 0%, #2f3640 52%, #48505c 100%)',
      rim: '#0f1318', innerLine: '#64748b',
      primary: '#cbd5e1', secondary: '#1e252e', accent: '#facc15',
      thickness: 4.4, radius: 8
    }
  },
  {
    id: 'sig_ruby', pieceSet: 'ruby', name: 'Ruby',
    darkHex: '#b3586b', lightHex: '#fbf1f3',
    selectedHex: 'rgba(244, 63, 94, 0.55)', lastMoveHex: 'rgba(253, 164, 175, 0.5)',
    coordDark: '#fbf1f3', coordLight: '#9f3e53',
    description: 'Faceted crimson bezel with cut-corner and marquise gold inlays',
    squareTexture: {
      dark: 'linear-gradient(135deg, rgba(255,255,255,0.11) 0%, transparent 44%, rgba(0,0,0,0.07) 100%)',
      light: 'linear-gradient(135deg, rgba(255,255,255,0.44) 0%, transparent 48%)'
    },
    frame: {
      ornament: 'ruby',
      parts: { studs: false },
      plating: 'linear-gradient(145deg, #881332 0%, #590a1d 52%, #7d102c 100%)',
      rim: '#2a0410', innerLine: '#f0c265',
      primary: '#fb7185', secondary: '#6b0d24', accent: '#f0c265',
      glow: 'rgba(225, 29, 72, 0.2)', thickness: 4.5, radius: 10
    }
  },
  {
    id: 'sig_emerald_gem', pieceSet: 'emerald_gem', name: 'Jade',
    darkHex: '#599377', lightHex: '#eaf4ee',
    selectedHex: 'rgba(234, 179, 8, 0.52)', lastMoveHex: 'rgba(167, 243, 208, 0.55)',
    coordDark: '#eaf4ee', coordLight: '#3b7358',
    description: 'Polished nephrite jade bezel with ruyi cloud-scroll and pearl inlays',
    squareTexture: {
      dark: `${STONE_SPECKLE_DARK}, linear-gradient(145deg, rgba(255,255,255,0.08) 0%, transparent 55%)`,
      light: 'linear-gradient(145deg, rgba(255,255,255,0.42) 0%, rgba(52,211,153,0.04) 100%)'
    },
    frame: {
      ornament: 'jade',
      parts: { studs: false },
      plating: `${STONE_SPECKLE_DARK}, linear-gradient(135deg, #115d44 0%, #093f2c 50%, #126b4a 100%)`,
      rim: '#032217', innerLine: '#dfbc65',
      primary: '#f5efe2', secondary: '#dfbc65', accent: '#34d399',
      thickness: 4.5, radius: 12
    }
  },
  {
    id: 'sig_monochrome_bold', pieceSet: 'monochrome_bold', name: 'Venom',
    darkHex: '#3d6429', lightHex: '#e4dcf0',
    selectedHex: 'rgba(217, 70, 239, 0.55)', lastMoveHex: 'rgba(163, 230, 53, 0.45)',
    coordDark: '#d9f99d', coordLight: '#5b2888',
    description: 'Obsidian-violet bezel with restrained alchemical diamond inlays',
    squareTexture: {
      dark: svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72"><circle cx="18" cy="20" r="1.1" fill="#d9f99d" fill-opacity="0.09"/><circle cx="52" cy="48" r="0.9" fill="#d9f99d" fill-opacity="0.07"/><path d="M12 58c18-6 30 5 48-2" fill="none" stroke="#a3e635" stroke-opacity="0.05" stroke-width="0.9"/></svg>'),
      light: 'linear-gradient(145deg, rgba(255,255,255,0.42) 0%, transparent 55%, rgba(168,85,247,0.05) 100%)'
    },
    frame: {
      ornament: 'venom',
      parts: { studs: false },
      plating: 'linear-gradient(155deg, #1d0e33 0%, #0d0718 55%, #190c2b 100%)',
      rim: '#050209', innerLine: '#a3e635',
      primary: '#a3e635', secondary: '#1a0b2e', accent: '#d946ef',
      glow: 'rgba(163, 230, 53, 0.2)', thickness: 4.5, radius: 9
    }
  },
  {
    id: 'sig_celestial', pieceSet: 'celestial', name: 'Celestial',
    darkHex: '#6e63b5', lightHex: '#e7e1f7',
    selectedHex: 'rgba(253, 230, 138, 0.62)', lastMoveHex: 'rgba(196, 181, 253, 0.48)',
    coordDark: '#fdf6d8', coordLight: '#5a4fa3',
    description: 'Midnight-indigo bezel with subtle gold sun, crescent and star inlays',
    squareTexture: {
      dark: svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84"><circle cx="16" cy="20" r="0.75" fill="#fff" fill-opacity="0.22"/><circle cx="62" cy="54" r="0.65" fill="#fde68a" fill-opacity="0.24"/><circle cx="40" cy="70" r="0.55" fill="#fff" fill-opacity="0.18"/></svg>'),
      light: 'linear-gradient(145deg, rgba(255,255,255,0.36) 0%, transparent 55%, rgba(139,92,246,0.05) 100%)'
    },
    frame: {
      ornament: 'celestial',
      parts: { studs: false },
      plating: `${svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="90" height="90"><circle cx="12" cy="16" r="0.7" fill="#fff" fill-opacity="0.45"/><circle cx="54" cy="10" r="0.55" fill="#fde68a" fill-opacity="0.5"/><circle cx="72" cy="48" r="0.7" fill="#fff" fill-opacity="0.4"/><circle cx="32" cy="68" r="0.55" fill="#c4b5fd" fill-opacity="0.45"/></svg>')}, linear-gradient(140deg, #191442 0%, #0d0b28 100%)`,
      rim: '#05041a', innerLine: '#fde68a',
      primary: '#fde68a', secondary: '#c4b5fd', accent: '#ffffff',
      glow: 'rgba(139, 92, 246, 0.22)', thickness: 4.5, radius: 12
    }
  },
  {
    id: 'sig_orbital_horizon', pieceSet: 'orbital_horizon', name: 'Orbital',
    darkHex: '#1e264d', lightHex: '#cfd8ec',
    selectedHex: 'rgba(56, 189, 248, 0.68)', lastMoveHex: 'rgba(167, 139, 250, 0.42)',
    coordDark: '#e0f2fe', coordLight: '#1e295b',
    description: 'Deep-space indigo bezel with restrained planetary and telemetry inlays',
    squareTexture: {
      dark: svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84"><circle cx="14" cy="18" r="0.65" fill="#e0f2fe" fill-opacity="0.24"/><circle cx="60" cy="24" r="0.55" fill="#7dd3fc" fill-opacity="0.22"/><circle cx="40" cy="48" r="0.75" fill="#ffffff" fill-opacity="0.24"/><circle cx="22" cy="68" r="0.5" fill="#c4b5fd" fill-opacity="0.20"/><circle cx="70" cy="70" r="0.6" fill="#e0f2fe" fill-opacity="0.22"/></svg>'),
      light: 'linear-gradient(145deg, rgba(255,255,255,0.38) 0%, transparent 56%, rgba(99,102,241,0.05) 100%)'
    },
    frame: {
      ornament: 'orbital',
      parts: { studs: false },
      plating: [
        svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84"><path d="M0 28h84M28 0v84" fill="none" stroke="#7dd3fc" stroke-opacity="0.09" stroke-width="0.8"/><circle cx="14" cy="14" r="0.7" fill="#ffffff" fill-opacity="0.45"/><circle cx="70" cy="42" r="0.6" fill="#38bdf8" fill-opacity="0.45"/></svg>'),
        'linear-gradient(145deg, #1b2244 0%, #0a0e21 52%, #151b38 100%)'
      ].join(', '),
      rim: '#050714', innerLine: '#38bdf8',
      primary: '#e2e8f0', secondary: '#1e1b4b', accent: '#38bdf8',
      glow: 'rgba(56, 189, 248, 0.2)', thickness: 4.5, radius: 11
    }
  }
];

export const ALL_BOARD_THEMES: BoardThemeConfig[] = [...SIGNATURE_BOARDS, ...ALL_15_BOARD_THEMES];

/* ------------------------------------------------------------------ */
/*  Board Editor: presets and custom board building                    */
/* ------------------------------------------------------------------ */

const sigTexture = (pieceSet: PieceSetId) => SIGNATURE_BOARDS.find(b => b.pieceSet === pieceSet)?.squareTexture || {};

export interface TexturePreset {
  id: string;
  name: string;
  dark?: string;
  light?: string;
}

export const TEXTURE_PRESETS: TexturePreset[] = [
  { id: 'none', name: 'Flat' },
  { id: 'wood', name: 'Walnut & maple grain', dark: WOOD_GRAIN_DARK, light: WOOD_GRAIN_LIGHT },
  { id: 'granite', name: 'Speckled granite', ...sigTexture('classic') },
  {
    id: 'marble',
    name: 'Marble veins',
    dark: svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84"><path d="M-4 22C14 14 26 38 46 28S72 10 88 20M-4 62c18-10 30 8 48-2s24-18 44-8" fill="none" stroke="#fff" stroke-opacity="0.06" stroke-width="1"/><path d="M12 0c8 22-4 42 8 64s-6 14 2 20" fill="none" stroke="#fff" stroke-opacity="0.035" stroke-width="0.7"/></svg>'),
    light: svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84"><path d="M-4 18C16 26 28 8 48 18s22 22 40 12M-4 58c16 8 32-10 50-2s22 14 42 6" fill="none" stroke="#475569" stroke-opacity="0.045" stroke-width="0.95"/></svg>')
  },
  {
    id: 'linen',
    name: 'Woven linen',
    dark: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.03) 0 1px, transparent 1px 5px), repeating-linear-gradient(-45deg, rgba(255,255,255,0.025) 0 1px, transparent 1px 5px)',
    light: 'repeating-linear-gradient(45deg, rgba(0,0,0,0.025) 0 1px, transparent 1px 5px), repeating-linear-gradient(-45deg, rgba(0,0,0,0.02) 0 1px, transparent 1px 5px)'
  },
  { id: 'brushed', name: 'Brushed metal', ...sigTexture('metal') },
  {
    id: 'grid',
    name: 'Circuit grid',
    dark: 'linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)',
    light: 'linear-gradient(rgba(0,0,0,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.04) 1px, transparent 1px)'
  },
  { id: 'glass', name: 'Glass sheen', ...sigTexture('glass') },
  { id: 'damask', name: 'Damask diamonds', ...sigTexture('gold') },
  {
    id: 'pixel',
    name: 'Pixel dither',
    dark: svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" shape-rendering="crispEdges"><rect width="2" height="2" fill="#000" fill-opacity="0.10"/><rect x="8" y="8" width="2" height="2" fill="#000" fill-opacity="0.10"/></svg>'),
    light: svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" shape-rendering="crispEdges"><rect width="2" height="2" fill="#000" fill-opacity="0.06"/><rect x="8" y="8" width="2" height="2" fill="#000" fill-opacity="0.06"/></svg>')
  },
  { id: 'stone', name: 'Weathered stone', ...sigTexture('gothic') },
  { id: 'facets', name: 'Gem facets', ...sigTexture('ruby') },
  { id: 'jade', name: 'Polished jade', ...sigTexture('emerald_gem') },
  { id: 'stars', name: 'Starlight', ...sigTexture('celestial') },
  { id: 'sparks', name: 'Fine grid', ...sigTexture('modern') },
  { id: 'bubbles', name: 'Botanical stipple', ...sigTexture('monochrome_bold') },
  { id: 'nebula_starfield', name: 'Nebula starfield', ...sigTexture('orbital_horizon') }
];

export interface PlatingPreset {
  id: string;
  name: string;
  plating: string;
  rim: string;
  innerLine: string;
  frosted?: boolean;
}

const PLATING_NAMES: Partial<Record<PieceSetId, string>> = {
  neo: 'Carbon',
  classic: 'Granite',
  modern: 'Cobalt',
  wood: 'Walnut',
  minimal: 'Gallery',
  cyber: 'Neon',
  glass: 'Crystal',
  gold: 'Gold',
  retro: 'Arcade',
  gothic: 'Citadel',
  metal: 'Gunmetal',
  ruby: 'Ruby',
  emerald_gem: 'Jade',
  monochrome_bold: 'Venom',
  celestial: 'Celestial',
  orbital_horizon: 'Orbital'
};

export const PLATING_PRESETS: PlatingPreset[] = SIGNATURE_BOARDS.map(b => ({
  id: b.pieceSet!,
  name: PLATING_NAMES[b.pieceSet!] || b.name,
  plating: b.frame!.plating,
  rim: b.frame!.rim,
  innerLine: b.frame!.innerLine,
  frosted: b.frame!.frosted
}));

export function hasTiledSquareTexture(board?: Pick<BoardThemeConfig, 'squareTexture'>): boolean {
  const tex = board?.squareTexture;
  return Boolean(tex?.dark?.includes('data:image/svg+xml') || tex?.light?.includes('data:image/svg+xml'));
}

export const ORNAMENT_OPTIONS: { id: BoardOrnamentKind | 'none'; name: string }[] = [
  { id: 'none', name: 'No ornaments' },
  { id: 'royal', name: 'Crowns & fleur-de-lis' },
  { id: 'geode', name: 'Gems & geodes' },
  { id: 'staunton', name: 'Brass caps & knight' },
  { id: 'tournament', name: 'Trophy & arena inlays' },
  { id: 'electric', name: 'Cobalt chevrons & cores' },
  { id: 'venom', name: 'Alchemical diamonds' },
  { id: 'geometric', name: 'Chevrons & hexes' },
  { id: 'hardwood', name: 'Walnut & boxwood inlays' },
  { id: 'hairline', name: 'Pin dots' },
  { id: 'circuit', name: 'Circuits & chips' },
  { id: 'crystal', name: 'Crystal prisms' },
  { id: 'pixel', name: 'Pixel hearts & coins' },
  { id: 'gothic', name: 'Towers & oculus windows' },
  { id: 'industrial', name: 'Bolts & hazard plate' },
  { id: 'ruby', name: 'Cut gems' },
  { id: 'jade', name: 'Cloud scrolls & pearls' },
  { id: 'noir', name: 'Deco sunbursts' },
  { id: 'celestial', name: 'Sun, moon & stars' },
  { id: 'orbital', name: 'Planets, satellites & comets' }
];

/** Best-effort conversion of any CSS colour we use (hex / rgb / rgba) to #rrggbb. */
export function toHex(color: string | undefined, fallback = '#888888'): string {
  if (!color) return fallback;
  const c = color.trim();
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase();
  if (/^#[0-9a-f]{8}$/i.test(c)) return c.slice(0, 7).toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(c)) return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`.toLowerCase();
  const m = c.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (m) {
    return `#${[m[1], m[2], m[3]].map(v => Math.round(Number(v)).toString(16).padStart(2, '0')).join('')}`;
  }
  return fallback;
}

export function withAlpha(hex: string, alpha: number): string {
  const h = toHex(hex);
  const r = parseInt(h.slice(1, 3), 16);
  const g = parseInt(h.slice(3, 5), 16);
  const b = parseInt(h.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Turns an editor recipe into a renderable board. */
export function buildCustomBoard(r: CustomBoardRecipe): BoardThemeConfig {
  const texture = TEXTURE_PRESETS.find(t => t.id === r.texture);
  const preset = PLATING_PRESETS.find(p => p.id === r.plating);
  const plating =
    r.plating === 'none'
      ? null
      : r.plating === 'custom' || !preset
        ? { plating: `linear-gradient(135deg, ${r.plateA} 0%, ${r.plateB} 50%, ${r.plateA} 100%)`, frosted: false }
        : { plating: preset.plating, frosted: preset.frosted };

  return {
    id: r.id,
    name: r.name || 'Custom board',
    description: 'Built in the Board Editor',
    lightHex: r.lightHex,
    darkHex: r.darkHex,
    selectedHex: withAlpha(r.selectedHex, 0.8),
    lastMoveHex: withAlpha(r.lastMoveHex, 0.5),
    coordDark: r.lightHex,
    coordLight: r.darkHex,
    squareTexture: texture && texture.id !== 'none' ? { dark: texture.dark, light: texture.light } : undefined,
    frame: plating
      ? {
          ornament: r.ornament,
          plating: plating.plating,
          frosted: plating.frosted,
          rim: r.rim,
          innerLine: r.innerLine,
          primary: r.primary,
          secondary: r.secondary,
          accent: r.accent,
          glow: r.glow ? withAlpha(r.glowColor, 0.45) : undefined,
          thickness: r.thickness,
          radius: r.radius,
          motion: r.motion === 'none' ? undefined : r.motion,
          animateAll: true,
          bandLine: r.bandLine,
          parts: { corners: r.showCorners, edges: r.showEdges, sides: r.showSides, studs: r.showStuds }
        }
      : undefined
  };
}

/** Seeds an editor recipe from any existing board so it can be remixed. */
export function recipeFromBoard(board: BoardThemeConfig, id: CustomBoardRecipe['id'], name: string): CustomBoardRecipe {
  const f = board.frame;
  const texture = TEXTURE_PRESETS.find(t => t.id !== 'none' && t.dark && t.dark === board.squareTexture?.dark);
  const plating = f ? PLATING_PRESETS.find(p => p.plating === f.plating)?.id || 'custom' : 'none';
  return {
    id,
    name,
    lightHex: toHex(board.lightHex, '#eeeeee'),
    darkHex: toHex(board.darkHex, '#777777'),
    selectedHex: toHex(board.selectedHex, '#facc15'),
    lastMoveHex: toHex(board.lastMoveHex, '#fde047'),
    texture: texture?.id || 'none',
    plating,
    plateA: toHex(f?.rim, '#3b2a12'),
    plateB: toHex(f?.primary, '#c8941a'),
    rim: toHex(f?.rim, '#111111'),
    innerLine: toHex(f?.innerLine, '#d4af37'),
    ornament: f?.ornament || 'none',
    primary: toHex(f?.primary, '#ffe08a'),
    secondary: toHex(f?.secondary, '#8a5a0b'),
    accent: toHex(f?.accent, '#c81d3a'),
    showCorners: f?.parts?.corners !== false,
    showEdges: f?.parts?.edges !== false,
    showSides: f?.parts?.sides !== false,
    showStuds: f?.parts?.studs !== false,
    bandLine: f?.bandLine !== false,
    glow: Boolean(f?.glow),
    glowColor: toHex(f?.glow, '#f5d17a'),
    motion: f?.motion || 'none',
    thickness: f?.thickness ?? 5,
    radius: f?.radius ?? 10
  };
}

export function isClassicBoardId(id: BoardThemeId | string | undefined): boolean {
  return Boolean(id && (id === 'basic' || ALL_15_BOARD_THEMES.some(b => b.id === id)));
}

function parseColorChannels(color: string): { r: number; g: number; b: number; a: number } | null {
  const c = color.trim();
  if (/^#[0-9a-f]{6}$/i.test(c)) {
    return {
      r: parseInt(c.slice(1, 3), 16),
      g: parseInt(c.slice(3, 5), 16),
      b: parseInt(c.slice(5, 7), 16),
      a: 1
    };
  }
  if (/^#[0-9a-f]{3}$/i.test(c)) {
    return {
      r: parseInt(c[1] + c[1], 16),
      g: parseInt(c[2] + c[2], 16),
      b: parseInt(c[3] + c[3], 16),
      a: 1
    };
  }
  const m = c.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (m) {
    return {
      r: Math.round(Number(m[1])),
      g: Math.round(Number(m[2])),
      b: Math.round(Number(m[3])),
      a: m[4] !== undefined ? Number(m[4]) : 1
    };
  }
  return null;
}

function mixChannelColor(
  ch: { r: number; g: number; b: number; a: number },
  target: number,
  amount: number
): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(ch.r + (target - ch.r) * amount);
  const g = clamp(ch.g + (target - ch.g) * amount);
  const b = clamp(ch.b + (target - ch.b) * amount);
  if (ch.a < 0.999) {
    return `rgba(${r}, ${g}, ${b}, ${ch.a})`;
  }
  return `rgb(${r}, ${g}, ${b})`;
}

/** Generates subtle, contrast-safe 135° diagonal satin sheen gradients from a classic square's color. */
export function buildSquareSheenGradient(squareColor: string, isDarkSquare: boolean): string {
  const ch = parseColorChannels(squareColor);
  if (!ch) {
    return isDarkSquare
      ? 'linear-gradient(135deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.03) 28%, transparent 52%, rgba(0,0,0,0.06) 76%, rgba(0,0,0,0.14) 100%)'
      : 'linear-gradient(135deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.10) 28%, transparent 52%, rgba(0,0,0,0.03) 76%, rgba(0,0,0,0.08) 100%)';
  }
  const hi = mixChannelColor(ch, 255, isDarkSquare ? 0.12 : 0.22);
  const hiMid = mixChannelColor(ch, 255, isDarkSquare ? 0.04 : 0.08);
  const mid = ch.a < 0.999 ? `rgba(${ch.r}, ${ch.g}, ${ch.b}, ${ch.a})` : `rgb(${ch.r}, ${ch.g}, ${ch.b})`;
  const loMid = mixChannelColor(ch, 0, isDarkSquare ? 0.06 : 0.03);
  const lo = mixChannelColor(ch, 0, isDarkSquare ? 0.14 : 0.08);
  return `linear-gradient(135deg, ${hi} 0%, ${hiMid} 28%, ${mid} 52%, ${loMid} 76%, ${lo} 100%)`;
}

export function applyClassicBoardGradient(board: BoardThemeConfig, enabled?: boolean): BoardThemeConfig {
  if (!enabled || board.squareTexture || !isClassicBoardId(board.id)) {
    return board;
  }
  return {
    ...board,
    squareTexture: {
      light: buildSquareSheenGradient(board.lightHex, false),
      dark: buildSquareSheenGradient(board.darkHex, true)
    }
  };
}

function normalizeClassicBoardId(id?: BoardThemeId | string): BoardThemeId | undefined {
  if (!id) return undefined;
  if (id === 'cyberpunk') return 'abyssal_slate';
  return id as BoardThemeId;
}

export function getBoardTheme(
  id: BoardThemeId,
  customBoards: CustomBoardRecipe[] = [],
  basicClassicBoardId?: BoardThemeId,
  boardGradient = false
): BoardThemeConfig {
  const normalizedId = normalizeClassicBoardId(id) || 'basic';
  const normalizedBasicId = normalizeClassicBoardId(basicClassicBoardId);
  if (normalizedId === 'basic') {
    const fallback = normalizedBasicId && normalizedBasicId !== 'basic' ? normalizedBasicId : 'emerald';
    const base = ALL_15_BOARD_THEMES.find(t => t.id === fallback) || ALL_15_BOARD_THEMES[0];
    return applyClassicBoardGradient(base, boardGradient);
  }
  if (typeof normalizedId === 'string' && normalizedId.startsWith('custom_')) {
    const recipe = customBoards.find(c => c.id === normalizedId);
    if (recipe) return buildCustomBoard(recipe);
  }
  const found = ALL_BOARD_THEMES.find(t => t.id === normalizedId) || ALL_15_BOARD_THEMES[0];
  return applyClassicBoardGradient(found, boardGradient);
}

export function signatureBoardFor(
  pieceSet: PieceSetId,
  basicClassicBoardId?: BoardThemeId,
  boardGradient = false
): BoardThemeConfig {
  if (isBasicPieceSet(pieceSet)) {
    return getBoardTheme('basic', [], basicClassicBoardId, boardGradient);
  }
  return getBoardTheme(`sig_${pieceSet}` as SignatureBoardId);
}

/** The board actually shown: the piece style's signature board when matching is on. */
export function resolveBoardTheme(
  settings: Pick<UserSettings, 'boardTheme' | 'matchBoardToPieces' | 'pieceSet'> & {
    customBoards?: CustomBoardRecipe[];
    basicClassicBoardId?: BoardThemeId;
    boardGradient?: boolean;
  },
  pieceSetOverride?: PieceSetId
): BoardThemeConfig {
  const useGradient = Boolean(settings.boardGradient);
  if (settings.matchBoardToPieces !== false) {
    return signatureBoardFor(
      pieceSetOverride || settings.pieceSet || 'basic_cburnett',
      settings.basicClassicBoardId,
      useGradient
    );
  }
  return getBoardTheme(
    settings.boardTheme || settings.basicClassicBoardId || 'emerald',
    settings.customBoards || [],
    settings.basicClassicBoardId,
    useGradient
  );
}

/* ------------------------------------------------------------------ */
/*  App themes: 14 families (Studio Charcoal + 13 studio styles)      */
/* ------------------------------------------------------------------ */

const STARFIELD = svgUrl(
  '<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260"><g fill="#fff"><circle cx="22" cy="30" r="0.9" opacity="0.6"/><circle cx="140" cy="18" r="0.6" opacity="0.45"/><circle cx="210" cy="90" r="1.1" opacity="0.55"/><circle cx="80" cy="120" r="0.5" opacity="0.4"/><circle cx="170" cy="190" r="0.8" opacity="0.5"/><circle cx="40" cy="220" r="0.6" opacity="0.35"/><circle cx="240" cy="240" r="0.5" opacity="0.4"/></g></svg>'
);
const GRID_DARK = 'repeating-linear-gradient(0deg, rgba(255,255,255,0.025) 0 1px, transparent 1px 44px), repeating-linear-gradient(90deg, rgba(255,255,255,0.025) 0 1px, transparent 1px 44px)';
const GRID_LIGHT = 'repeating-linear-gradient(0deg, rgba(0,0,0,0.035) 0 1px, transparent 1px 44px), repeating-linear-gradient(90deg, rgba(0,0,0,0.035) 0 1px, transparent 1px 44px)';
const DAMASK = (c: string) => `repeating-linear-gradient(45deg, ${c} 0 1px, transparent 1px 22px), repeating-linear-gradient(-45deg, ${c} 0 1px, transparent 1px 22px)`;
const glow = (x: string, y: string, color: string, w = '900px', h = '560px') => {
  const ch = parseColorChannels(color);
  if (!ch) {
    return `radial-gradient(${w} ${h} at ${x} ${y}, ${color}, transparent 85%)`;
  }
  const stop = (factor: number, pct: number) =>
    `rgba(${ch.r}, ${ch.g}, ${ch.b}, ${Number((ch.a * factor).toFixed(4))}) ${pct}%`;
  return `radial-gradient(${w} ${h} at ${x} ${y}, ${stop(1, 0)}, ${stop(0.66, 22)}, ${stop(0.36, 44)}, ${stop(0.15, 66)}, ${stop(0.045, 84)}, rgba(${ch.r}, ${ch.g}, ${ch.b}, 0) 100%)`;
};

/* Background patterns for the themed families */
const HEX_CELLS = (color: string, opacity: number) =>
  svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="52" height="90"><path d="M26 0L52 15V45L26 60L0 45V15ZM26 60V90" fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="1.2"/></svg>`
  );
const CAUSTICS = (color: string, opacity: number) =>
  svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="120"><g fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="1.4"><path d="M0 30c20-14 40 10 60-4s38-18 60-2 40 8 60-6"/><path d="M0 72c24-10 36 14 62 2s34-20 58-6 42 14 60 0"/><path d="M-10 106c26-12 44 8 66-2s40-14 62-2 38 10 62-4"/></g></svg>`
  );
const PAPER_FIBRES = (color: string, opacity: number) =>
  svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><g fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="0.8" stroke-linecap="round"><path d="M12 20q10 4 22 1"/><path d="M80 14q8 6 18 3"/><path d="M150 40q10-3 20 2"/><path d="M30 90q12 5 26 0"/><path d="M110 82q6 7 16 6"/><path d="M170 120q8 4 18-2"/><path d="M20 160q14-4 24 3"/><path d="M90 150q10 6 22 1"/><path d="M140 186q8-5 20 0"/><path d="M60 50q4 8 12 10"/><path d="M128 130q10 2 16 10"/></g></svg>`
  );
const DRAFT_GRID = (rgb: string, minor: number, major: number) =>
  [
    `repeating-linear-gradient(0deg, rgba(${rgb},${major}) 0 1px, transparent 1px 120px)`,
    `repeating-linear-gradient(90deg, rgba(${rgb},${major}) 0 1px, transparent 1px 120px)`,
    `repeating-linear-gradient(0deg, rgba(${rgb},${minor}) 0 1px, transparent 1px 24px)`,
    `repeating-linear-gradient(90deg, rgba(${rgb},${minor}) 0 1px, transparent 1px 24px)`
  ].join(', ');

export const APP_THEME_FAMILIES: AppThemeFamily[] = [
  {
    id: 'studio_charcoal',
    name: 'Studio Charcoal',
    description: 'Material 3 matte charcoal surfaces with calm cobalt-blue tonal accents',
    dark: {
      bgHex: '#161512',
      headerHex: 'rgba(22, 21, 18, 0.96)',
      cardHex: '#201F1C',
      cardSecondaryHex: '#262522',
      cardBorderHex: 'rgba(255, 255, 255, 0.09)',
      accentHex: '#4E78C9',
      accent2Hex: '#D4A857',
      accentTintHex: '#2E3543',
      accentTextHex: '#FFFFFF',
      textPrimary: '#E6E4DF',
      textSecondary: '#A6A29A',
      textMutedHex: '#7C7870',
      surfaceHoverHex: 'rgba(255, 255, 255, 0.045)',
      bgGradient: 'none'
    },
    light: {
      bgHex: '#EDECE8',
      headerHex: 'rgba(255, 255, 255, 0.94)',
      cardHex: '#FFFFFF',
      cardSecondaryHex: '#E4E2DD',
      cardBorderHex: 'rgba(0, 0, 0, 0.08)',
      accentHex: '#3961AE',
      accent2Hex: '#B67B1E',
      accentTintHex: '#DCE3F1',
      accentTextHex: '#FFFFFF',
      textPrimary: '#1C1B18',
      textSecondary: '#54514B',
      textMutedHex: '#7A766E',
      surfaceHoverHex: 'rgba(0, 0, 0, 0.04)',
      bgGradient: 'none'
    }
  },
  {
    id: 'ink_vermilion', name: 'Ink & Vermilion', description: 'Sumi ink washes on rice paper under a vermilion sun',
    dark: {
      bgHex: '#111010', headerHex: 'rgba(20, 19, 18, 0.84)', cardHex: '#1a1918', cardSecondaryHex: '#252321',
      cardBorderHex: 'rgba(231, 229, 228, 0.12)', accentHex: '#ef4134', accent2Hex: '#d6c7a1', accentTextHex: '#fff5f2',
      textPrimary: '#f5f0e6', textSecondary: '#b8b0a2', textMutedHex: '#8a8274', surfaceHoverHex: 'rgba(239, 65, 52, 0.08)',
      bgGradient: [
        'radial-gradient(circle at 88% 16%, rgba(239,65,52,0.32) 0 90px, rgba(239,65,52,0.08) 92px, transparent 220px)',
        PAPER_FIBRES('#ffffff', 0.05),
        glow('10%', '90%', 'rgba(255,255,255,0.05)', '700px', '420px'),
        glow('40%', '30%', 'rgba(214,199,161,0.05)', '900px', '500px')
      ].join(', ')
    },
    light: {
      bgHex: '#f3ede1', headerHex: 'rgba(247, 242, 233, 0.86)', cardHex: '#faf6ee', cardSecondaryHex: '#ece4d4',
      cardBorderHex: '#dccfb6', accentHex: '#c8261d', accent2Hex: '#9A6B2F', accentTextHex: '#ffffff',
      textPrimary: '#1c1917', textSecondary: '#44403c', textMutedHex: '#716a62', surfaceHoverHex: 'rgba(200, 38, 29, 0.06)',
      bgGradient: [
        'radial-gradient(circle at 88% 16%, rgba(200,38,29,0.85) 0 70px, rgba(200,38,29,0.12) 72px, transparent 200px)',
        PAPER_FIBRES('#3f3a33', 0.07),
        glow('5%', '95%', 'rgba(28,25,23,0.10)', '760px', '420px'),
        glow('35%', '20%', 'rgba(28,25,23,0.05)', '900px', '480px')
      ].join(', ')
    }
  },
  {
    id: 'lichess_obsidian', name: 'Lichess Obsidian', description: 'Distraction-free matte charcoal surfaces with sage green accents',
    dark: {
      bgHex: '#161512', headerHex: 'rgba(22, 21, 18, 0.94)', cardHex: '#1E1D1A', cardSecondaryHex: '#262421',
      cardBorderHex: 'rgba(255, 255, 255, 0.08)', accentHex: '#629924', accent2Hex: '#3893e8', accentTextHex: '#ffffff',
      textPrimary: '#f0f0ef', textSecondary: '#b3b1ad', textMutedHex: '#7d7a74', surfaceHoverHex: 'rgba(255, 255, 255, 0.05)',
      bgGradient: 'none'
    },
    light: {
      bgHex: '#edebe9', headerHex: 'rgba(255, 255, 255, 0.92)', cardHex: '#ffffff', cardSecondaryHex: '#e3e0dc',
      cardBorderHex: 'rgba(0, 0, 0, 0.09)', accentHex: '#629924', accent2Hex: '#1b78d0', accentTextHex: '#ffffff',
      textPrimary: '#1f1d1a', textSecondary: '#545049', textMutedHex: '#78736a', surfaceHoverHex: 'rgba(0, 0, 0, 0.04)',
      bgGradient: 'none'
    }
  },
  {
    id: 'smoked_onyx', name: 'Smoked Onyx', description: 'Smoked charcoal obsidian with warm amber-gold luminescence',
    dark: {
      bgHex: '#0b0a09', headerHex: 'rgba(15, 13, 12, 0.86)', cardHex: '#151311', cardSecondaryHex: '#1e1b18',
      cardBorderHex: 'rgba(229, 169, 60, 0.16)', accentHex: '#e5a93c', accent2Hex: '#d6b984', accentTextHex: '#1a1204',
      textPrimary: '#f7f3eb', textSecondary: '#c4baa8', textMutedHex: '#8a8070', surfaceHoverHex: 'rgba(229, 169, 60, 0.08)',
      bgGradient: [
        glow('14%', '6%', 'rgba(229,169,60,0.14)', '1100px', '680px'),
        glow('88%', '86%', 'rgba(214,185,132,0.08)', '980px', '620px'),
        glow('52%', '46%', 'rgba(120,88,38,0.06)', '1200px', '760px'),
        'linear-gradient(155deg, rgba(32,27,22,0.52) 0%, rgba(18,16,14,0.28) 38%, rgba(11,10,9,0) 68%, rgba(28,22,15,0.36) 100%)'
      ].join(', ')
    },
    light: {
      bgHex: '#f5f1ea', headerHex: 'rgba(250, 247, 240, 0.88)', cardHex: '#fcfaf5', cardSecondaryHex: '#ece5d8',
      cardBorderHex: '#ddd2bf', accentHex: '#b47714', accent2Hex: '#8f6a2e', accentTextHex: '#ffffff',
      textPrimary: '#1a1612', textSecondary: '#4d4438', textMutedHex: '#786e60', surfaceHoverHex: 'rgba(180, 119, 20, 0.07)',
      bgGradient: [
        glow('12%', '6%', 'rgba(229,169,60,0.14)', '1050px', '640px'),
        glow('90%', '90%', 'rgba(180,119,20,0.08)', '900px', '560px'),
        'linear-gradient(155deg, rgba(255,252,246,0.65) 0%, rgba(245,241,234,0) 58%, rgba(226,214,192,0.35) 100%)'
      ].join(', ')
    }
  },
  {
    id: 'abyssal_slate', name: 'Abyssal Slate', description: 'Deep abyssal obsidian slate with cool ice-blue highlights',
    dark: {
      bgHex: '#080c14', headerHex: 'rgba(10, 15, 25, 0.86)', cardHex: '#101723', cardSecondaryHex: '#172131',
      cardBorderHex: 'rgba(96, 165, 250, 0.17)', accentHex: '#60a5fa', accent2Hex: '#38bdf8', accentTextHex: '#061529',
      textPrimary: '#f1f5f9', textSecondary: '#b4c2d4', textMutedHex: '#77879c', surfaceHoverHex: 'rgba(96, 165, 250, 0.08)',
      bgGradient: [
        glow('12%', '4%', 'rgba(96,165,250,0.15)', '1140px', '680px'),
        glow('90%', '88%', 'rgba(56,189,248,0.08)', '980px', '620px'),
        glow('48%', '52%', 'rgba(148,163,184,0.05)', '1200px', '760px'),
        'linear-gradient(155deg, rgba(19,30,48,0.56) 0%, rgba(12,18,30,0.28) 40%, rgba(8,12,20,0) 70%, rgba(16,28,46,0.38) 100%)'
      ].join(', ')
    },
    light: {
      bgHex: '#edf2f8', headerHex: 'rgba(246, 249, 253, 0.88)', cardHex: '#fafcff', cardSecondaryHex: '#e1e9f3',
      cardBorderHex: '#c8d5e6', accentHex: '#2563eb', accent2Hex: '#0284c7', accentTextHex: '#ffffff',
      textPrimary: '#0f172a', textSecondary: '#3b4a62', textMutedHex: '#64748b', surfaceHoverHex: 'rgba(37, 99, 235, 0.07)',
      bgGradient: [
        glow('14%', '6%', 'rgba(96,165,250,0.16)', '1050px', '640px'),
        glow('88%', '90%', 'rgba(59,130,246,0.09)', '900px', '560px'),
        'linear-gradient(155deg, rgba(255,255,255,0.68) 0%, rgba(237,242,248,0) 58%, rgba(203,218,238,0.34) 100%)'
      ].join(', ')
    }
  },
  {
    id: 'carbon_volt', name: 'Carbon Volt', description: 'Carbon black blueprint grid with volt-lime energy',
    dark: {
      bgHex: '#050505', headerHex: 'rgba(8, 8, 8, 0.8)', cardHex: '#101010', cardSecondaryHex: '#1a1a1a',
      cardBorderHex: 'rgba(198, 244, 50, 0.14)', accentHex: '#c6f432', accent2Hex: '#f97316', accentTextHex: '#111400',
      textPrimary: '#fafafa', textSecondary: '#a3a3a3', textMutedHex: '#7a7a7a', surfaceHoverHex: 'rgba(198, 244, 50, 0.07)',
      bgGradient: [glow('0%', '0%', 'rgba(198,244,50,0.11)'), glow('100%', '100%', 'rgba(249,115,22,0.08)'), GRID_DARK].join(', ')
    },
    light: {
      bgHex: '#f4f4f0', headerHex: 'rgba(250, 250, 247, 0.82)', cardHex: '#ffffff', cardSecondaryHex: '#ecece6',
      cardBorderHex: '#d9d9d0', accentHex: '#4d7c0f', accent2Hex: '#ea580c', accentTextHex: '#ffffff',
      textPrimary: '#0a0a0a', textSecondary: '#404040', textMutedHex: '#6b6b6b', surfaceHoverHex: 'rgba(77, 124, 15, 0.07)',
      bgGradient: [glow('0%', '0%', 'rgba(132,204,22,0.14)'), glow('100%', '100%', 'rgba(249,115,22,0.08)'), GRID_LIGHT].join(', ')
    }
  },
  {
    id: 'emerald_studio', name: 'Emerald Studio', description: 'Tournament emerald with a cool cyan aurora',
    dark: {
      bgHex: '#070b12', headerHex: 'rgba(9, 14, 22, 0.78)', cardHex: '#0f1622', cardSecondaryHex: '#162132',
      cardBorderHex: 'rgba(52, 211, 153, 0.16)', accentHex: '#10b981', accent2Hex: '#22d3ee', accentTextHex: '#022c22',
      textPrimary: '#f1f5f9', textSecondary: '#9fb3c8', textMutedHex: '#6b8197', surfaceHoverHex: 'rgba(16, 185, 129, 0.08)',
      bgGradient: [glow('8%', '-8%', 'rgba(16,185,129,0.20)', '1100px', '620px'), glow('100%', '0%', 'rgba(34,211,238,0.11)'), glow('50%', '115%', 'rgba(16,185,129,0.08)')].join(', ')
    },
    light: {
      bgHex: '#f1f7f4', headerHex: 'rgba(255, 255, 255, 0.76)', cardHex: '#ffffff', cardSecondaryHex: '#e8f3ed',
      cardBorderHex: '#cfe3d8', accentHex: '#059669', accent2Hex: '#0891b2', accentTextHex: '#ffffff',
      textPrimary: '#0b1f17', textSecondary: '#3d5a4c', textMutedHex: '#5f7a6d', surfaceHoverHex: 'rgba(5, 150, 105, 0.07)',
      bgGradient: [glow('8%', '-8%', 'rgba(16,185,129,0.16)', '1100px', '620px'), glow('100%', '0%', 'rgba(34,211,238,0.12)')].join(', ')
    }
  },
  {
    id: 'nordic_moss',
    name: 'Nordic Moss',
    description: 'Cool pine slate surfaces with soft Scandinavian sage accents',
    dark: {
      bgHex: '#101614',
      headerHex: 'rgba(16, 22, 20, 0.88)',
      cardHex: '#17201D',
      cardSecondaryHex: '#1F2B27',
      cardBorderHex: 'rgba(143, 184, 154, 0.14)',
      accentHex: '#8FB89A',
      accent2Hex: '#6BB5C9',
      accentTintHex: '#2B3E36',
      accentTextHex: '#0E1A13',
      textPrimary: '#ECF2EE',
      textSecondary: '#AABAB0',
      textMutedHex: '#73857B',
      surfaceHoverHex: 'rgba(143, 184, 154, 0.08)',
      bgGradient: [
        glow('12%', '4%', 'rgba(143,184,154,0.13)', '1100px', '640px'),
        glow('88%', '90%', 'rgba(72,118,96,0.09)', '960px', '580px'),
        'linear-gradient(160deg, rgba(24,36,31,0.45) 0%, rgba(16,22,20,0) 58%, rgba(20,30,26,0.28) 100%)'
      ].join(', ')
    },
    light: {
      bgHex: '#ECF0EC',
      headerHex: 'rgba(244, 247, 244, 0.88)',
      cardHex: '#F9FBF9',
      cardSecondaryHex: '#E1E7E2',
      cardBorderHex: '#C8D3CA',
      accentHex: '#3A634D',
      accent2Hex: '#2A7B8E',
      accentTintHex: '#D3E0D7',
      accentTextHex: '#FFFFFF',
      textPrimary: '#15201A',
      textSecondary: '#3F5247',
      textMutedHex: '#64766B',
      surfaceHoverHex: 'rgba(58, 99, 77, 0.07)',
      bgGradient: [
        glow('12%', '4%', 'rgba(143,184,154,0.18)', '1060px', '620px'),
        glow('90%', '92%', 'rgba(58,99,77,0.08)', '920px', '540px'),
        'linear-gradient(160deg, rgba(255,255,255,0.62) 0%, rgba(236,240,236,0) 60%, rgba(211,224,215,0.32) 100%)'
      ].join(', ')
    }
  },
  {
    id: 'royal_velvet', name: 'Grandmaster Crimson', description: 'Deep matte plum-charcoal surfaces with Grandmaster crimson accents',
    dark: {
      bgHex: '#171315', headerHex: 'rgba(23, 19, 21, 0.94)', cardHex: '#221C1F', cardSecondaryHex: '#2B2327',
      cardBorderHex: 'rgba(217, 78, 92, 0.16)', accentHex: '#D94E5C', accent2Hex: '#E5B869', accentTintHex: '#3A2328', accentTextHex: '#FFFFFF',
      textPrimary: '#F3ECEE', textSecondary: '#BCAEB2', textMutedHex: '#87787D', surfaceHoverHex: 'rgba(217, 78, 92, 0.09)',
      bgGradient: [glow('50%', '-12%', 'rgba(217,78,92,0.18)', '1100px', '600px'), glow('100%', '100%', 'rgba(217,78,92,0.06)'), DAMASK('rgba(217,78,92,0.025)')].join(', ')
    },
    light: {
      bgHex: '#F9F3F4', headerHex: 'rgba(255, 250, 251, 0.92)', cardHex: '#FFFFFF', cardSecondaryHex: '#F2E5E7',
      cardBorderHex: '#E5CED2', accentHex: '#B83242', accent2Hex: '#A6751E', accentTintHex: '#F3D8DC', accentTextHex: '#FFFFFF',
      textPrimary: '#241418', textSecondary: '#5B3E44', textMutedHex: '#886970', surfaceHoverHex: 'rgba(184, 50, 66, 0.07)',
      bgGradient: [glow('50%', '-12%', 'rgba(217,78,92,0.10)', '1100px', '600px'), DAMASK('rgba(184,50,66,0.03)')].join(', ')
    }
  },
  {
    id: 'honeycomb', name: 'Honeycomb', description: 'Espresso hive glowing with amber honey and hex cells',
    dark: {
      bgHex: '#120c05', headerHex: 'rgba(22, 15, 7, 0.82)', cardHex: '#1c140a', cardSecondaryHex: '#281c0e',
      cardBorderHex: 'rgba(251, 191, 36, 0.2)', accentHex: '#fbbf24', accent2Hex: '#f97316', accentTextHex: '#2a1a00',
      textPrimary: '#fff8e7', textSecondary: '#e3c99a', textMutedHex: '#a88b5c', surfaceHoverHex: 'rgba(251, 191, 36, 0.08)',
      bgGradient: [HEX_CELLS('#fbbf24', 0.07), glow('0%', '0%', 'rgba(251,191,36,0.20)'), glow('100%', '100%', 'rgba(249,115,22,0.12)')].join(', ')
    },
    light: {
      bgHex: '#fbf3dc', headerHex: 'rgba(255, 250, 236, 0.84)', cardHex: '#fffaf0', cardSecondaryHex: '#f6e8c3',
      cardBorderHex: '#ead6a0', accentHex: '#b45309', accent2Hex: '#c2410c', accentTextHex: '#ffffff',
      textPrimary: '#2b1d08', textSecondary: '#5e4a26', textMutedHex: '#836c43', surfaceHoverHex: 'rgba(180, 83, 9, 0.07)',
      bgGradient: [HEX_CELLS('#b45309', 0.1), glow('0%', '0%', 'rgba(251,191,36,0.28)'), glow('100%', '100%', 'rgba(249,115,22,0.12)')].join(', ')
    }
  },
  {
    id: 'coral_reef', name: 'Coral Reef', description: 'Sunlit teal lagoon with rippling caustics and living coral',
    dark: {
      bgHex: '#031a1f', headerHex: 'rgba(4, 30, 36, 0.8)', cardHex: '#072a31', cardSecondaryHex: '#0b3840',
      cardBorderHex: 'rgba(45, 212, 191, 0.2)', accentHex: '#ff7a59', accent2Hex: '#2dd4bf', accentTextHex: '#3a0d00',
      textPrimary: '#effdfb', textSecondary: '#9fd3cc', textMutedHex: '#649f98', surfaceHoverHex: 'rgba(255, 122, 89, 0.08)',
      bgGradient: [CAUSTICS('#ffffff', 0.05), glow('30%', '-10%', 'rgba(45,212,191,0.22)', '1100px', '600px'), glow('100%', '100%', 'rgba(255,122,89,0.14)')].join(', ')
    },
    light: {
      bgHex: '#e9f5f2', headerHex: 'rgba(247, 253, 251, 0.84)', cardHex: '#ffffff', cardSecondaryHex: '#d9efea',
      cardBorderHex: '#bfe1da', accentHex: '#e4572e', accent2Hex: '#0f766e', accentTextHex: '#ffffff',
      textPrimary: '#06302c', textSecondary: '#2f5a55', textMutedHex: '#567c77', surfaceHoverHex: 'rgba(228, 87, 46, 0.07)',
      bgGradient: [CAUSTICS('#0f766e', 0.08), glow('30%', '-10%', 'rgba(45,212,191,0.24)', '1100px', '600px'), glow('100%', '100%', 'rgba(255,122,89,0.16)')].join(', ')
    }
  },
  {
    id: 'cosmic_nebula', name: 'Cosmic Nebula', description: 'Violet nebula clouds drifting through a starfield',
    dark: {
      bgHex: '#07061a', headerHex: 'rgba(12, 10, 36, 0.78)', cardHex: '#110f2e', cardSecondaryHex: '#1a1742',
      cardBorderHex: 'rgba(167, 139, 250, 0.22)', accentHex: '#a78bfa', accent2Hex: '#2dd4bf', accentTextHex: '#1a0b40',
      textPrimary: '#f5f3ff', textSecondary: '#c4bdf0', textMutedHex: '#8a84c0', surfaceHoverHex: 'rgba(167, 139, 250, 0.09)',
      bgGradient: [STARFIELD, glow('15%', '5%', 'rgba(139,92,246,0.28)'), glow('90%', '80%', 'rgba(45,212,191,0.14)'), glow('60%', '30%', 'rgba(236,72,153,0.08)', '600px', '400px')].join(', ')
    },
    light: {
      bgHex: '#f4f3ff', headerHex: 'rgba(251, 250, 255, 0.82)', cardHex: '#ffffff', cardSecondaryHex: '#ebe8ff',
      cardBorderHex: '#d9d3fb', accentHex: '#6d28d9', accent2Hex: '#0d9488', accentTextHex: '#ffffff',
      textPrimary: '#1b1442', textSecondary: '#4a4380', textMutedHex: '#726ca3', surfaceHoverHex: 'rgba(109, 40, 217, 0.06)',
      bgGradient: [glow('15%', '5%', 'rgba(139,92,246,0.18)'), glow('90%', '80%', 'rgba(45,212,191,0.14)')].join(', ')
    }
  },
  {
    id: 'blueprint', name: 'Blueprint', description: 'Cobalt drafting paper with a white grid and highlighter yellow',
    dark: {
      bgHex: '#08224f', headerHex: 'rgba(8, 30, 70, 0.84)', cardHex: '#0c2b5f', cardSecondaryHex: '#11376f',
      cardBorderHex: 'rgba(191, 219, 254, 0.22)', accentHex: '#ffd23f', accent2Hex: '#7dd3fc', accentTextHex: '#2a2000',
      textPrimary: '#f0f6ff', textSecondary: '#b4cbf0', textMutedHex: '#86a3d1', surfaceHoverHex: 'rgba(255, 210, 63, 0.08)',
      bgGradient: [DRAFT_GRID('191,219,254', 0.06, 0.13), glow('50%', '-20%', 'rgba(125,211,252,0.16)', '1200px', '600px')].join(', ')
    },
    light: {
      bgHex: '#e8f0fb', headerHex: 'rgba(244, 248, 255, 0.86)', cardHex: '#f7faff', cardSecondaryHex: '#dde8f8',
      cardBorderHex: '#bcd0ee', accentHex: '#1d4ed8', accent2Hex: '#0284c7', accentTextHex: '#ffffff',
      textPrimary: '#0b1f44', textSecondary: '#33507f', textMutedHex: '#56709b', surfaceHoverHex: 'rgba(29, 78, 216, 0.06)',
      bgGradient: [DRAFT_GRID('29,78,216', 0.06, 0.12), glow('50%', '-20%', 'rgba(59,130,246,0.12)', '1200px', '600px')].join(', ')
    }
  },
  {
    id: 'liquid_chrome', name: 'Liquid Chrome', description: 'Polished silver monochrome with a sweeping metallic sheen',
    dark: {
      bgHex: '#0c0d10', headerHex: 'rgba(16, 17, 21, 0.82)', cardHex: '#16171b', cardSecondaryHex: '#202227',
      cardBorderHex: 'rgba(229, 231, 235, 0.14)', accentHex: '#e5e7eb', accent2Hex: '#93c5fd', accentTextHex: '#111214',
      textPrimary: '#fafafa', textSecondary: '#a1a1aa', textMutedHex: '#7c7c85', surfaceHoverHex: 'rgba(229, 231, 235, 0.06)',
      bgGradient: [
        'linear-gradient(115deg, transparent 25%, rgba(255,255,255,0.06) 42%, rgba(255,255,255,0.015) 50%, transparent 62%)',
        glow('50%', '-15%', 'rgba(255,255,255,0.10)', '1100px', '520px'),
        'repeating-linear-gradient(90deg, rgba(255,255,255,0.012) 0 1px, transparent 1px 3px)'
      ].join(', ')
    },
    light: {
      bgHex: '#e4e5e9', headerHex: 'rgba(240, 241, 244, 0.84)', cardHex: '#f4f4f6', cardSecondaryHex: '#e9eaee',
      cardBorderHex: '#c9cbd2', accentHex: '#18181b', accent2Hex: '#2563eb', accentTextHex: '#fafafa',
      textPrimary: '#0b0b0d', textSecondary: '#3f3f46', textMutedHex: '#63636c', surfaceHoverHex: 'rgba(24, 24, 27, 0.06)',
      bgGradient: [
        'linear-gradient(115deg, transparent 20%, rgba(255,255,255,0.75) 40%, rgba(255,255,255,0.15) 52%, transparent 65%)',
        glow('50%', '115%', 'rgba(24,24,27,0.10)', '1100px', '520px'),
        'repeating-linear-gradient(90deg, rgba(0,0,0,0.018) 0 1px, transparent 1px 3px)'
      ].join(', ')
    }
  }
];

/** Legacy single-mode theme ids map onto a family + mode. */
const LEGACY_APP_THEMES: Record<string, { id: AppThemeId; mode?: ColorMode }> = {
  // v1 single-mode themes
  midnight_dark: { id: 'emerald_studio', mode: 'dark' },
  oled_dark: { id: 'carbon_volt', mode: 'dark' },
  cyber_dark: { id: 'smoked_onyx', mode: 'dark' },
  synthwave: { id: 'smoked_onyx' },
  crimson_dark: { id: 'royal_velvet', mode: 'dark' },
  forest_dark: { id: 'emerald_studio', mode: 'dark' },
  clean_light: { id: 'emerald_studio', mode: 'light' },
  ivory_light: { id: 'honeycomb', mode: 'light' },
  sky_light: { id: 'blueprint', mode: 'light' },
  rose_light: { id: 'ink_vermilion', mode: 'light' },
  mint_light: { id: 'coral_reef', mode: 'light' },
  // v2 families that were replaced (keep the player's current mode)
  enchanted_forest: { id: 'blueprint' },
  deep_ocean: { id: 'coral_reef' },
  sahara_sunset: { id: 'honeycomb' },
  sakura_bloom: { id: 'ink_vermilion' },
  arctic_frost: { id: 'liquid_chrome' }
}

export function getAppTheme(id: AppThemeId | string, mode: ColorMode = 'dark'): AppThemeConfig {
  const legacy = LEGACY_APP_THEMES[id];
  const familyId = legacy ? legacy.id : id;
  const family =
    APP_THEME_FAMILIES.find(f => f.id === familyId) ||
    APP_THEME_FAMILIES.find(f => f.id === 'studio_charcoal') ||
    APP_THEME_FAMILIES[0];
  const variant = mode === 'light' ? family.light : family.dark;
  return {
    id: family.id,
    name: family.name,
    description: family.description,
    mode,
    ...variant,
    accentTintHex: variant.accentTintHex || withAlpha(variant.accentHex, mode === 'light' ? 0.14 : 0.18)
  };
}

const VALID_MOTION_PRESETS = new Set(['off', 'subtle', 'full']);
const VALID_WALLPAPER_EFFECTS = new Set(['auto', 'aurora', 'beams', 'grid', 'starfield', 'caustics', 'grain']);

/** Upgrades settings saved by older versions (legacy theme ids, missing toggles). */
export function normalizeThemeSettings<T extends Partial<UserSettings>>(s: T): T {
  const next = { ...s };
  const legacy = s.appTheme ? LEGACY_APP_THEMES[s.appTheme as string] : undefined;
  if (legacy) {
    next.appTheme = legacy.id;
    if (legacy.mode) next.colorMode = legacy.mode;
  } else if (!s.appTheme || !APP_THEME_FAMILIES.some(f => f.id === s.appTheme)) {
    next.appTheme = 'studio_charcoal';
  }
  if ((next.boardTheme as string) === 'cyberpunk') {
    next.boardTheme = 'abyssal_slate';
  }
  if ((next.basicClassicBoardId as string) === 'cyberpunk') {
    next.basicClassicBoardId = 'abyssal_slate';
  }
  if ((next.pieceSet as string) === 'basic_merida' || (next.pieceSet as string) === 'basic_cases') {
    next.pieceSet = 'basic_cburnett';
  }
  if (!next.themeMigratedStudioCharcoal) {
    if (
      !next.appTheme ||
      next.appTheme === 'lichess_obsidian' ||
      next.appTheme === 'emerald_studio' ||
      next.appTheme === 'ink_vermilion'
    ) {
      next.appTheme = 'studio_charcoal';
    }
    if (!next.boardTheme || next.boardTheme === 'emerald') {
      next.boardTheme = 'basic';
      next.basicClassicBoardId = 'wood';
      next.matchBoardToPieces = false;
    }
    next.themeMigratedObsidian = true;
    next.themeMigratedCarbonVolt = true;
    next.themeMigratedInkVermilion = true;
    next.themeMigratedStudioCharcoal = true;
  }
  if (next.colorMode !== 'light' && next.colorMode !== 'dark') next.colorMode = 'dark';
  if (typeof next.matchBoardToPieces !== 'boolean') next.matchBoardToPieces = false;
  if (!next.basicClassicBoardId || !ALL_15_BOARD_THEMES.some(b => b.id === next.basicClassicBoardId)) {
    next.basicClassicBoardId = isClassicBoardId(next.boardTheme) && next.boardTheme !== 'basic' ? next.boardTheme : 'wood';
  }
  if (typeof next.boardGradient !== 'boolean') next.boardGradient = false;
  if (!Array.isArray(next.customBoards)) next.customBoards = [];
  if (!next.autoQueenMigratedOff) {
    next.autoQueen = false;
    next.autoQueenMigratedOff = true;
  } else if (typeof next.autoQueen !== 'boolean') {
    next.autoQueen = false;
  }
  if (!next.motionPreset || !VALID_MOTION_PRESETS.has(next.motionPreset)) {
    next.motionPreset = next.batterySaver ? 'off' : 'subtle';
  }
  if (!next.wallpaperEffect || !VALID_WALLPAPER_EFFECTS.has(next.wallpaperEffect)) {
    next.wallpaperEffect = 'auto';
  }
  if (typeof next.wallpaperIntensity !== 'number' || !Number.isFinite(next.wallpaperIntensity)) {
    next.wallpaperIntensity = 65;
  } else {
    next.wallpaperIntensity = Math.max(0, Math.min(100, Math.round(next.wallpaperIntensity)));
  }
  if (typeof next.enable3dTilt !== 'boolean') next.enable3dTilt = true;
  if (typeof next.enableParallax !== 'boolean') next.enableParallax = true;
  if (typeof next.enableFilmGrain !== 'boolean') next.enableFilmGrain = true;
  next.boardSize = 100;
  return next;
}

/* ------------------------------------------------------------------ */
/*  Piece sets                                                         */
/* ------------------------------------------------------------------ */

export const BASIC_PIECE_SET_IDS: readonly PieceSetId[] = [
  'basic_cburnett'
];

export function isBasicPieceSet(id?: PieceSetId | string | null): boolean {
  return Boolean(id && (BASIC_PIECE_SET_IDS as readonly string[]).includes(id));
}

export const BASIC_CLASSIC_PIECE_SETS: PieceSetConfig[] = [
  { id: 'basic_cburnett', name: 'Cburnett', tagline: 'Warm cream-shaded club vectors', icon: '♟' }
];

export const SIGNATURE_PIECE_SETS: PieceSetConfig[] = [
  { id: 'neo', name: 'Tournament', tagline: 'Crisp modern FIDE vector', icon: '♟' },
  { id: 'classic', name: 'Granite', tagline: 'Carved limestone and basalt with gem inlays', icon: '💠' },
  { id: 'modern', name: 'Electric', tagline: 'Pearl-gold vs. obsidian-volt Staunton', icon: '⚡' },
  { id: 'wood', name: 'Wood', tagline: 'Warm oak and dark walnut grain', icon: '♜' },
  { id: 'minimal', name: 'Minimal', tagline: 'Ultra-thin architectural wireframe', icon: '♛' },
  { id: 'cyber', name: 'Cyber', tagline: 'Glowing circuit traces & neon edges', icon: '🔌' },
  { id: 'glass', name: 'Glass', tagline: 'Frosted crystal with refraction glow', icon: '💎' },
  { id: 'gold', name: 'Gold', tagline: 'Polished royal gold and platinum', icon: '👑' },
  { id: 'retro', name: 'Retro', tagline: 'Charming vintage pixel art', icon: '👾' },
  { id: 'gothic', name: 'Gothic', tagline: 'Dark fantasy in obsidian and blood-red steel', icon: '⚔' },
  { id: 'metal', name: 'Metal', tagline: 'Heavy industrial titanium alloy', icon: '🛡' },
  { id: 'ruby', name: 'Ruby', tagline: 'Brilliant faceted scarlet crystal', icon: '♦' },
  { id: 'emerald_gem', name: 'Jade', tagline: 'Luminescent jade and royal pearl', icon: '🟢' },
  { id: 'monochrome_bold', name: 'Venom', tagline: 'Acid-green and black-violet toxic silhouettes', icon: '☠' },
  { id: 'celestial', name: 'Celestial', tagline: 'Starlight cosmos and solar flares', icon: '✨' },
  { id: 'orbital_horizon', name: 'Orbital', tagline: 'Deep-space spacecraft and exoplanets', icon: '🪐' }
];

export const ALL_15_PIECE_SETS: PieceSetConfig[] = [
  ...BASIC_CLASSIC_PIECE_SETS,
  ...SIGNATURE_PIECE_SETS
];
