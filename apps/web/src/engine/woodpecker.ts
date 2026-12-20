import { Puzzle } from '../types/chess';
import { PUZZLE_DATABASE } from './puzzles';

export type WoodpeckerSetId = 'starter30' | 'club50' | 'master80';

export interface WoodpeckerSetMeta {
  id: WoodpeckerSetId;
  title: string;
  subtitle: string;
  count: number;
  minRating: number;
  maxRating: number;
  targetCycles: number;
}

export interface WoodpeckerCompletedCycle {
  cycle: number;
  elapsedSec: number;
  accuracyPct: number;
  solvedCount: number;
  totalCount: number;
  completedAt: string;
}

export interface WoodpeckerProgress {
  setId: WoodpeckerSetId;
  currentCycle: number;
  index: number;
  correctCount: number;
  startedAtMs: number;
  completedCycles: WoodpeckerCompletedCycle[];
}

export const WOODPECKER_STORAGE_KEY = 'gm_woodpecker_cycles_v1';
export const PUZZLE_STREAK_BEST_KEY = 'gm_puzzle_streak_best_v1';

export const WOODPECKER_SETS: WoodpeckerSetMeta[] = [
  {
    id: 'starter30',
    title: 'Starter 30',
    subtitle: 'Foundational mates, forks & pins (600–1350)',
    count: 30,
    minRating: 550,
    maxRating: 1350,
    targetCycles: 7,
  },
  {
    id: 'club50',
    title: 'Club 50',
    subtitle: 'Intermediate tactics & deflections (1100–1750)',
    count: 50,
    minRating: 1100,
    maxRating: 1750,
    targetCycles: 7,
  },
  {
    id: 'master80',
    title: 'Master 80',
    subtitle: 'Deep calculation & sacrifices (1450–2350)',
    count: 80,
    minRating: 1450,
    maxRating: 2400,
    targetCycles: 7,
  },
];

/**
 * Deterministically samples a fixed tactical deck from PUZZLE_DATABASE so Cycles 1–7
 * always repeat the exact same set of positions for Axel Smith & Hans Tikkanen's Woodpecker Method.
 */
export function getWoodpeckerPuzzles(setId: WoodpeckerSetId): Puzzle[] {
  const meta = WOODPECKER_SETS.find((s) => s.id === setId) || WOODPECKER_SETS[0];
  const filtered = PUZZLE_DATABASE.filter(
    (p) => p.rating >= meta.minRating && p.rating <= meta.maxRating
  ).sort((a, b) => a.rating - b.rating || a.id.localeCompare(b.id));

  const pool = filtered.length >= meta.count ? filtered : [...PUZZLE_DATABASE].sort((a, b) => a.rating - b.rating);
  if (pool.length <= meta.count) return pool;

  const picked: Puzzle[] = [];
  const step = pool.length / meta.count;
  for (let i = 0; i < meta.count; i++) {
    picked.push(pool[Math.min(pool.length - 1, Math.floor(i * step))]);
  }
  return picked;
}

export function createDefaultWoodpeckerProgress(setId: WoodpeckerSetId = 'starter30'): WoodpeckerProgress {
  return {
    setId,
    currentCycle: 1,
    index: 0,
    correctCount: 0,
    startedAtMs: Date.now(),
    completedCycles: [],
  };
}

export function loadWoodpeckerProgress(): Record<WoodpeckerSetId, WoodpeckerProgress> {
  const fallback: Record<WoodpeckerSetId, WoodpeckerProgress> = {
    starter30: createDefaultWoodpeckerProgress('starter30'),
    club50: createDefaultWoodpeckerProgress('club50'),
    master80: createDefaultWoodpeckerProgress('master80'),
  };
  try {
    const raw = localStorage.getItem(WOODPECKER_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Record<WoodpeckerSetId, WoodpeckerProgress>>;
    return {
      starter30: parsed.starter30?.setId === 'starter30' ? parsed.starter30 : fallback.starter30,
      club50: parsed.club50?.setId === 'club50' ? parsed.club50 : fallback.club50,
      master80: parsed.master80?.setId === 'master80' ? parsed.master80 : fallback.master80,
    };
  } catch {
    return fallback;
  }
}

export function saveWoodpeckerProgress(map: Record<WoodpeckerSetId, WoodpeckerProgress>): void {
  try {
    localStorage.setItem(WOODPECKER_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

/**
 * Selects the next Puzzle Streak position (starts ~600 Elo, climbs +45 per consecutive solve, sudden-death).
 */
export function getPuzzleStreakNext(streakCount: number, usedIds: string[] = []): Puzzle {
  const targetRating = Math.min(2600, 600 + streakCount * 45);
  const usedSet = new Set(usedIds);
  const candidates = PUZZLE_DATABASE.filter((p) => !usedSet.has(p.id));
  const pool = candidates.length > 0 ? candidates : PUZZLE_DATABASE;
  const sorted = [...pool].sort(
    (a, b) => Math.abs(a.rating - targetRating) - Math.abs(b.rating - targetRating)
  );
  const band = sorted.slice(0, Math.min(6, sorted.length));
  return band[Math.floor(Math.random() * band.length)];
}
