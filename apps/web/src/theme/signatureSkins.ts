import type { BoardThemeId } from '../types/chess';

export type SignatureSkinKey =
  | 'electric'
  | 'cyber'
  | 'celestial'
  | 'orbital'
  | 'gold'
  | 'gothic'
  | 'ruby'
  | 'jade'
  | 'prism'
  | 'arena'
  | 'bulkhead'
  | 'venom'
  | 'arcade'
  | 'carved'
  | 'geode'
  | 'hairline';

export type SignatureCornerKind =
  | 'pylon'
  | 'node'
  | 'star'
  | 'dish'
  | 'fleur'
  | 'rose'
  | 'ruby'
  | 'cloud'
  | 'prism'
  | 'bracket'
  | 'bolt'
  | 'vial'
  | 'pixel'
  | 'clamp'
  | 'cluster'
  | 'pin';

export type SignatureRailKind =
  | 'conduit'
  | 'trace'
  | 'constellation'
  | 'orbit'
  | 'luster'
  | 'ember'
  | 'facet'
  | 'mist'
  | 'refract'
  | 'tally'
  | 'hazard'
  | 'vein'
  | 'chaser'
  | 'brass'
  | 'quartz'
  | 'rule';

export type SignatureCoordFont = 'mono' | 'serif' | 'sans';

export interface SignatureBoardSkinConfig {
  boardId: BoardThemeId;
  skinKey: SignatureSkinKey;
  bezelPad: string;
  radius: number;
  coordFont: SignatureCoordFont;
  cornerKind: SignatureCornerKind;
  railKind: SignatureRailKind;
  frosted?: boolean;
  /** Primary / secondary / accent colors passed to bespoke corner SVG anchors. */
  cornerColors: {
    primary: string;
    secondary: string;
    accent: string;
  };
  /** Optional subtle glow shadow color on the outer chassis. */
  glowColor?: string;
}

export const SIGNATURE_BOARD_SKINS: readonly SignatureBoardSkinConfig[] = [
  // Benchmark
  {
    boardId: 'sig_modern',
    skinKey: 'electric',
    bezelPad: '4.6%',
    radius: 10,
    coordFont: 'mono',
    cornerKind: 'pylon',
    railKind: 'conduit',
    cornerColors: { primary: '#38bdf8', secondary: '#0d1526', accent: '#facc15' },
    glowColor: 'rgba(56, 189, 248, 0.28)'
  },
  // Batch 1 — Showcase
  {
    boardId: 'sig_cyber',
    skinKey: 'cyber',
    bezelPad: '4.6%',
    radius: 7,
    coordFont: 'mono',
    cornerKind: 'node',
    railKind: 'trace',
    cornerColors: { primary: '#22d3ee', secondary: '#140f33', accent: '#f43f5e' },
    glowColor: 'rgba(34, 211, 238, 0.24)'
  },
  {
    boardId: 'sig_celestial',
    skinKey: 'celestial',
    bezelPad: '4.6%',
    radius: 12,
    coordFont: 'serif',
    cornerKind: 'star',
    railKind: 'constellation',
    cornerColors: { primary: '#fde68a', secondary: '#1d1650', accent: '#c4b5fd' },
    glowColor: 'rgba(139, 92, 246, 0.24)'
  },
  {
    boardId: 'sig_orbital_horizon',
    skinKey: 'orbital',
    bezelPad: '4.6%',
    radius: 11,
    coordFont: 'mono',
    cornerKind: 'dish',
    railKind: 'orbit',
    cornerColors: { primary: '#e2e8f0', secondary: '#1e1b4b', accent: '#38bdf8' },
    glowColor: 'rgba(56, 189, 248, 0.22)'
  },
  {
    boardId: 'sig_gold',
    skinKey: 'gold',
    bezelPad: '4.6%',
    radius: 10,
    coordFont: 'serif',
    cornerKind: 'fleur',
    railKind: 'luster',
    cornerColors: { primary: '#ffe494', secondary: '#5e3c06', accent: '#be123c' },
    glowColor: 'rgba(245, 209, 122, 0.22)'
  },
  // Batch 2 — Material & Fantasy Craft
  {
    boardId: 'sig_gothic',
    skinKey: 'gothic',
    bezelPad: '4.6%',
    radius: 6,
    coordFont: 'serif',
    cornerKind: 'rose',
    railKind: 'ember',
    cornerColors: { primary: '#a1a1aa', secondary: '#29292f', accent: '#e11d48' },
    glowColor: 'rgba(159, 18, 57, 0.2)'
  },
  {
    boardId: 'sig_ruby',
    skinKey: 'ruby',
    bezelPad: '4.6%',
    radius: 10,
    coordFont: 'serif',
    cornerKind: 'ruby',
    railKind: 'facet',
    cornerColors: { primary: '#fb7185', secondary: '#590a1d', accent: '#f0c265' },
    glowColor: 'rgba(225, 29, 72, 0.22)'
  },
  {
    boardId: 'sig_emerald_gem',
    skinKey: 'jade',
    bezelPad: '4.6%',
    radius: 12,
    coordFont: 'serif',
    cornerKind: 'cloud',
    railKind: 'mist',
    cornerColors: { primary: '#f5efe2', secondary: '#dfbc65', accent: '#34d399' },
    glowColor: 'rgba(52, 211, 153, 0.2)'
  },
  {
    boardId: 'sig_glass',
    skinKey: 'prism',
    bezelPad: '4.4%',
    radius: 12,
    coordFont: 'sans',
    cornerKind: 'prism',
    railKind: 'refract',
    frosted: true,
    cornerColors: { primary: '#e0f2fe', secondary: '#7dd3fc', accent: '#ffffff' },
    glowColor: 'rgba(125, 211, 252, 0.24)'
  },
  // Batch 3 — Tactical & Mechanical
  {
    boardId: 'sig_neo',
    skinKey: 'arena',
    bezelPad: '4.5%',
    radius: 11,
    coordFont: 'sans',
    cornerKind: 'bracket',
    railKind: 'tally',
    cornerColors: { primary: '#e2e8f0', secondary: '#14261b', accent: '#4ade80' },
    glowColor: 'rgba(74, 222, 128, 0.18)'
  },
  {
    boardId: 'sig_metal',
    skinKey: 'bulkhead',
    bezelPad: '4.6%',
    radius: 8,
    coordFont: 'mono',
    cornerKind: 'bolt',
    railKind: 'hazard',
    cornerColors: { primary: '#cbd5e1', secondary: '#1e252e', accent: '#facc15' },
    glowColor: 'rgba(148, 163, 184, 0.14)'
  },
  {
    boardId: 'sig_monochrome_bold',
    skinKey: 'venom',
    bezelPad: '4.6%',
    radius: 9,
    coordFont: 'mono',
    cornerKind: 'vial',
    railKind: 'vein',
    cornerColors: { primary: '#a3e635', secondary: '#1a0b2e', accent: '#d946ef' },
    glowColor: 'rgba(163, 230, 53, 0.22)'
  },
  {
    boardId: 'sig_retro',
    skinKey: 'arcade',
    bezelPad: '4.6%',
    radius: 2,
    coordFont: 'mono',
    cornerKind: 'pixel',
    railKind: 'chaser',
    cornerColors: { primary: '#facc15', secondary: '#ef4444', accent: '#f8fafc' },
    glowColor: 'rgba(250, 204, 21, 0.18)'
  },
  // Batch 4 — Organic, Stone & Minimal
  {
    boardId: 'sig_wood',
    skinKey: 'carved',
    bezelPad: '4.5%',
    radius: 10,
    coordFont: 'serif',
    cornerKind: 'clamp',
    railKind: 'brass',
    cornerColors: { primary: '#e6c280', secondary: '#321908', accent: '#c89b54' },
    glowColor: 'rgba(200, 155, 84, 0.14)'
  },
  {
    boardId: 'sig_classic',
    skinKey: 'geode',
    bezelPad: '4.6%',
    radius: 10,
    coordFont: 'sans',
    cornerKind: 'cluster',
    railKind: 'quartz',
    cornerColors: { primary: '#60a5fa', secondary: '#2b2d33', accent: '#c084fc' },
    glowColor: 'rgba(96, 165, 250, 0.18)'
  },
  {
    boardId: 'sig_minimal',
    skinKey: 'hairline',
    bezelPad: '3.4%',
    radius: 4,
    coordFont: 'sans',
    cornerKind: 'pin',
    railKind: 'rule',
    cornerColors: { primary: '#334155', secondary: '#94a3b8', accent: '#ef4444' }
  }
];

export const SIGNATURE_SKIN_BY_BOARD_ID: Partial<Record<BoardThemeId, SignatureBoardSkinConfig>> =
  SIGNATURE_BOARD_SKINS.reduce((acc, skin) => {
    acc[skin.boardId] = skin;
    return acc;
  }, {} as Partial<Record<BoardThemeId, SignatureBoardSkinConfig>>);

export function getSignatureSkin(boardId?: string | null): SignatureBoardSkinConfig | null {
  if (!boardId) return null;
  return SIGNATURE_SKIN_BY_BOARD_ID[boardId as BoardThemeId] ?? null;
}

export function isSignatureSkinBoard(boardId?: string | null): boolean {
  return Boolean(getSignatureSkin(boardId));
}
