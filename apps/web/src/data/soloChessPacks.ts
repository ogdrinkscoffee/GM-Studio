import {
  SOLO_TIERS,
  SoloChessPuzzle,
  SoloChessTier,
  SoloChessState,
  createSoloChessState
} from '../engine/soloChessEngine';
import {
  generateSoloChessPuzzle,
  getSoloDailyPuzzle,
  seedFromDateKey
} from '../engine/soloChessGenerator';
import { solveSoloChess } from '../engine/soloChessSolver';

/**
 * Curated, solver-verified Solo Chess pack: 10 deterministic puzzles per tier
 * (60 total) spanning Beginner -> Master. Each puzzle is generated from a fixed
 * seed and verified with the exact backtracking solver when the pack is built.
 */

const PUZZLES_PER_TIER = 10;

function buildCuratedPack(): SoloChessPuzzle[] {
  const pack: SoloChessPuzzle[] = [];
  for (const tier of SOLO_TIERS) {
    for (let i = 0; i < PUZZLES_PER_TIER; i++) {
      const seed = seedFromDateKey(`solo-pack-${tier}-${i}`);
      const puzzle = generateSoloChessPuzzle(tier, { seed, number: i + 1 });
      const state = createSoloChessState(puzzle);
      const result = solveSoloChess(state, state.hasKing, { maxNodes: 150_000 });
      if (!result.solvable) {
        // A generated puzzle must always be solvable. Throw loudly at module load
        // instead of shipping an invalid puzzle silently.
        throw new Error(`[SoloChess] Curated pack puzzle ${puzzle.id} (${tier}) failed solver verification.`);
      }
      pack.push({
        ...puzzle,
        id: `solo-pack-${tier.toLowerCase()}-${String(i + 1).padStart(2, '0')}`
      });
    }
  }
  return pack;
}

export const SOLO_CHESS_PACK: SoloChessPuzzle[] = buildCuratedPack();

export function getSoloPuzzlesByTier(tier: SoloChessTier): SoloChessPuzzle[] {
  return SOLO_CHESS_PACK.filter(p => p.difficulty === tier);
}

export function getSoloPackProgress(
  solvedIds: ReadonlySet<string> | string[],
  tier: SoloChessTier
): { solved: number; total: number; complete: boolean; next: SoloChessPuzzle | null } {
  const set = solvedIds instanceof Set ? solvedIds : new Set(solvedIds);
  const tierPuzzles = getSoloPuzzlesByTier(tier);
  const solved = tierPuzzles.filter(p => set.has(p.id)).length;
  const next = tierPuzzles.find(p => !set.has(p.id)) || null;
  return { solved, total: tierPuzzles.length, complete: solved === tierPuzzles.length && tierPuzzles.length > 0, next };
}

/** Deterministic seeded generator entry point for the infinite mode. */
export function generateSeededSoloPuzzle(
  tier: SoloChessTier,
  seed: number | string,
  number?: number
): SoloChessPuzzle {
  const numericSeed = typeof seed === 'number' ? seed >>> 0 : seedFromDateKey(String(seed));
  return generateSoloChessPuzzle(tier, { seed: numericSeed, number });
}

/** Daily challenge wrapper (deterministic by local date). */
export function getDailySoloPuzzle(dateKey: string, tier: SoloChessTier = 'Medium'): SoloChessPuzzle {
  return getSoloDailyPuzzle(dateKey, tier);
}

/** Test-only helper: verify every curated puzzle with the solver. */
export function verifySoloPack(): { total: number; solved: number; failures: string[] } {
  const failures: string[] = [];
  let solved = 0;
  for (const puzzle of SOLO_CHESS_PACK) {
    const state: SoloChessState = createSoloChessState(puzzle);
    const res = solveSoloChess(state, state.hasKing, { maxNodes: 200_000 });
    if (res.solvable && res.solution.length === puzzle.pieces.length - 1) {
      solved += 1;
    } else {
      failures.push(puzzle.id);
    }
  }
  return { total: SOLO_CHESS_PACK.length, solved, failures };
}
