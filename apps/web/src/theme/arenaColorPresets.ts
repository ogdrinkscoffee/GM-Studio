export type ArenaColorId = 'emerald' | 'cobalt' | 'crimson' | 'amber' | 'slate';
export type ArenaColorMode = ArenaColorId | 'custom';

export interface ArenaColorPreset {
  id: ArenaColorId;
  label: string;
  accentHex: string;
  whiteTrimHex: string;
  darkSquareHex: string;
  lightSquareHex: string;
}

export interface ArenaColorState {
  mode: ArenaColorMode;
  customHex: string;
}

export type ArenaCssTokenMap = Record<string, string>;

export const ARENA_COLOR_STORAGE_KEY = 'gm_arena_color_preset';
export const DEFAULT_ARENA_CUSTOM_HEX = '#4ade80';

export const ARENA_COLOR_PRESETS: readonly ArenaColorPreset[] = [
  {
    id: 'emerald',
    label: 'Emerald',
    accentHex: '#4ade80',
    whiteTrimHex: '#316b47',
    darkSquareHex: '#3b7c54',
    lightSquareHex: '#f5f5ee'
  },
  {
    id: 'cobalt',
    label: 'Cobalt',
    accentHex: '#60a5fa',
    whiteTrimHex: '#2b5280',
    darkSquareHex: '#355d8c',
    lightSquareHex: '#f1f4f8'
  },
  {
    id: 'crimson',
    label: 'Crimson',
    accentHex: '#fb7185',
    whiteTrimHex: '#7c2d38',
    darkSquareHex: '#883d46',
    lightSquareHex: '#f7f1f2'
  },
  {
    id: 'amber',
    label: 'Amber',
    accentHex: '#fbbf24',
    whiteTrimHex: '#7c5324',
    darkSquareHex: '#8b6234',
    lightSquareHex: '#f7f4eb'
  },
  {
    id: 'slate',
    label: 'Slate',
    accentHex: '#cbd5e1',
    whiteTrimHex: '#3f4b5b',
    darkSquareHex: '#515c6b',
    lightSquareHex: '#f2f4f6'
  }
];

const DEFAULT_ARENA_COLOR: ArenaColorId = 'emerald';
const PRESET_IDS = new Set<string>(ARENA_COLOR_PRESETS.map(p => p.id));

export const ARENA_CSS_TOKEN_KEYS: readonly string[] = [
  '--arena-sq-light-1',
  '--arena-sq-light-2',
  '--arena-sq-dark-1',
  '--arena-sq-dark-2',
  '--arena-accent',
  '--arena-accent-rgb',
  '--arena-secondary',
  '--arena-trim-w',
  '--arena-trim-b',
  '--arena-core-w',
  '--arena-core-b',
  '--arena-stroke-w',
  '--arena-stroke-b',
  '--arena-aura-w-rgb'
];

export function normalizeArenaColorId(raw: unknown): ArenaColorId {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().toLowerCase();
    if (PRESET_IDS.has(cleaned)) {
      return cleaned as ArenaColorId;
    }
  }
  return DEFAULT_ARENA_COLOR;
}

export function normalizeHexColor(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  if (/^[0-9a-f]{6}$/.test(trimmed)) return `#${trimmed}`;
  return null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s * 100, l * 100];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hn < 60) [r1, g1, b1] = [c, x, 0];
  else if (hn < 120) [r1, g1, b1] = [x, c, 0];
  else if (hn < 180) [r1, g1, b1] = [0, c, x];
  else if (hn < 240) [r1, g1, b1] = [0, x, c];
  else if (hn < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return [Math.round((r1 + m) * 255), Math.round((g1 + m) * 255), Math.round((b1 + m) * 255)];
}

function hslToHex(h: number, s: number, l: number): string {
  const [r, g, b] = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

/**
 * Derives a complete, tournament-legible Arena colorway (board squares,
 * carbon bezel glow/rails/brackets, and Tournament piece trim/core/strokes)
 * from a single chosen accent hex color.
 */
export function deriveArenaCustomTokens(rawAccentHex: string): ArenaCssTokenMap {
  const normalized = normalizeHexColor(rawAccentHex) ?? DEFAULT_ARENA_CUSTOM_HEX;
  const [r, g, b] = hexToRgb(normalized);
  const [h, s, l] = rgbToHsl(r, g, b);
  const isNeutral = s < 10;

  const accentRgb = hslToRgb(h, isNeutral ? Math.min(s, 12) : clamp(s, 55, 88), clamp(l, 60, 74));
  const accentHex = rgbToHex(accentRgb[0], accentRgb[1], accentRgb[2]);
  const secRgb = hslToRgb(h, isNeutral ? Math.min(s, 10) : Math.min(s, 42), 12);

  return {
    '--arena-sq-light-1': hslToHex(h, isNeutral ? Math.min(s, 8) : Math.min(s, 24), 95),
    '--arena-sq-light-2': hslToHex(h, isNeutral ? Math.min(s, 10) : Math.min(s, 26), 89),
    '--arena-sq-dark-1': hslToHex(h, isNeutral ? Math.min(s, 12) : clamp(s * 0.56, 22, 46), 34),
    '--arena-sq-dark-2': hslToHex(h, isNeutral ? Math.min(s, 12) : clamp(s * 0.58, 22, 48), 26),
    '--arena-accent': accentHex,
    '--arena-accent-rgb': `${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}`,
    '--arena-secondary': rgbToHex(secRgb[0], secRgb[1], secRgb[2]),
    '--arena-trim-w': hslToHex(h, isNeutral ? Math.min(s, 12) : clamp(s * 0.65, 28, 56), 31),
    '--arena-trim-b': accentHex,
    '--arena-core-w': hslToHex(h, isNeutral ? Math.min(s, 10) : Math.min(s, 45), 96),
    '--arena-core-b': hslToHex(h, isNeutral ? Math.min(s, 14) : Math.min(s, 68), 86),
    '--arena-stroke-w': hslToHex(h, isNeutral ? Math.min(s, 12) : Math.min(s, 28), 14),
    '--arena-stroke-b': hslToHex(h, isNeutral ? Math.min(s, 10) : Math.min(s, 28), 6),
    '--arena-aura-w-rgb': `${secRgb[0]}, ${secRgb[1]}, ${secRgb[2]}`
  };
}

export function getArenaColorPreset(id: ArenaColorId): ArenaColorPreset {
  return ARENA_COLOR_PRESETS.find(p => p.id === id) ?? ARENA_COLOR_PRESETS[0];
}

export function getNextArenaColorPreset(id: ArenaColorId): ArenaColorPreset {
  const idx = ARENA_COLOR_PRESETS.findIndex(p => p.id === id);
  const nextIdx = idx >= 0 ? (idx + 1) % ARENA_COLOR_PRESETS.length : 1;
  return ARENA_COLOR_PRESETS[nextIdx];
}

export function getArenaColorLabel(state: ArenaColorState): string {
  if (state.mode === 'custom') return 'Custom';
  return getArenaColorPreset(state.mode).label;
}

export function parseStoredArenaColorState(raw: string | null | undefined): ArenaColorState {
  if (!raw || typeof raw !== 'string') {
    return { mode: DEFAULT_ARENA_COLOR, customHex: DEFAULT_ARENA_CUSTOM_HEX };
  }
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { mode?: unknown; customHex?: unknown };
      const customHex = normalizeHexColor(parsed.customHex) ?? DEFAULT_ARENA_CUSTOM_HEX;
      if (parsed.mode === 'custom') {
        return { mode: 'custom', customHex };
      }
      return { mode: normalizeArenaColorId(parsed.mode), customHex };
    } catch (err) {
      console.warn('[arena-color] Malformed stored Arena color JSON:', err instanceof Error ? err.message : String(err));
      return { mode: DEFAULT_ARENA_COLOR, customHex: DEFAULT_ARENA_CUSTOM_HEX };
    }
  }
  return { mode: normalizeArenaColorId(trimmed), customHex: DEFAULT_ARENA_CUSTOM_HEX };
}

let currentState: ArenaColorState = {
  mode: DEFAULT_ARENA_COLOR,
  customHex: DEFAULT_ARENA_CUSTOM_HEX
};
let hydrated = false;
const listeners = new Set<(state: ArenaColorState) => void>();

export function applyArenaColorToDocument(stateOrId: ArenaColorState | ArenaColorId): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const state: ArenaColorState =
    typeof stateOrId === 'string'
      ? { mode: normalizeArenaColorId(stateOrId), customHex: currentState.customHex }
      : stateOrId;

  root.dataset.arenaColor = state.mode;
  if (state.mode === 'custom') {
    const tokens = deriveArenaCustomTokens(state.customHex);
    for (const [key, val] of Object.entries(tokens)) {
      root.style.setProperty(key, val);
    }
  } else {
    for (const key of ARENA_CSS_TOKEN_KEYS) {
      root.style.removeProperty(key);
    }
  }
}

function hydrateArenaColor(): void {
  if (hydrated) return;
  hydrated = true;
  if (typeof window === 'undefined') return;
  try {
    const stored = window.localStorage.getItem(ARENA_COLOR_STORAGE_KEY);
    currentState = parseStoredArenaColorState(stored);
  } catch (err) {
    console.warn('[arena-color] Failed to read saved Arena color preset:', err instanceof Error ? err.message : String(err));
    currentState = { mode: DEFAULT_ARENA_COLOR, customHex: DEFAULT_ARENA_CUSTOM_HEX };
  }
  applyArenaColorToDocument(currentState);
}

function persistAndNotify(next: ArenaColorState): ArenaColorState {
  currentState = next;
  applyArenaColorToDocument(next);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ARENA_COLOR_STORAGE_KEY, JSON.stringify(next));
    } catch (err) {
      console.warn('[arena-color] Failed to persist Arena color preset:', err instanceof Error ? err.message : String(err));
    }
  }
  listeners.forEach(listener => listener(next));
  return next;
}

export function readArenaColorState(): ArenaColorState {
  hydrateArenaColor();
  return currentState;
}

export function readArenaColorPreset(): ArenaColorId {
  hydrateArenaColor();
  return currentState.mode === 'custom' ? DEFAULT_ARENA_COLOR : currentState.mode;
}

export function setArenaColorPreset(id: ArenaColorId): ArenaColorId {
  hydrateArenaColor();
  const normalized = normalizeArenaColorId(id);
  persistAndNotify({ mode: normalized, customHex: currentState.customHex });
  return normalized;
}

export function setArenaCustomHex(rawHex: string): string | null {
  hydrateArenaColor();
  const normalized = normalizeHexColor(rawHex);
  if (!normalized) return null;
  persistAndNotify({ mode: 'custom', customHex: normalized });
  return normalized;
}

export function resetArenaColor(): ArenaColorState {
  hydrateArenaColor();
  return persistAndNotify({ mode: DEFAULT_ARENA_COLOR, customHex: currentState.customHex });
}

export function cycleArenaColorPreset(): ArenaColorPreset {
  const next = getNextArenaColorPreset(readArenaColorPreset());
  setArenaColorPreset(next.id);
  return next;
}

export function subscribeArenaColorState(listener: (state: ArenaColorState) => void): () => void {
  hydrateArenaColor();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function subscribeArenaColor(listener: (id: ArenaColorId) => void): () => void {
  return subscribeArenaColorState(state => {
    listener(state.mode === 'custom' ? DEFAULT_ARENA_COLOR : state.mode);
  });
}

if (typeof window !== 'undefined') {
  hydrateArenaColor();
}
