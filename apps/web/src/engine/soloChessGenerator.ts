import {
  SoloChessGrid,
  SoloChessPieceType,
  SoloChessPuzzle,
  SoloChessTier,
  coordsToSoloSquare,
  createSoloStateFromGrid,
  getSoloLegalMoves,
  soloSquareToCoords
} from './soloChessEngine';
import { countLosingFirstMoves, solveSoloChess } from './soloChessSolver';

/**
 * Deterministic reverse-construction Solo Chess puzzle generator.
 *
 * We start from the final surviving piece and repeatedly "un-capture":
 *  - Move a piece backwards from its capture square B to a valid predecessor A.
 *  - Place a fresh victim at B.
 *
 * The forward solution is the reverse of the construction sequence, so every
 * generated candidate is provably solvable. Each candidate is then verified by
 * the exact backtracking solver and filtered for tier-specific difficulty
 * (multiple movers, capture-order traps, King-last-standing constraints).
 *
 * Every generated piece starts with `capturesRemaining = 2`.
 */

export interface SoloGenerateOptions {
  seed?: number;
  number?: number;
  /** Max construction attempts before relaxing constraints. */
  maxAttempts?: number;
  /** Optional explicit title override. */
  title?: string;
}

interface TierSpec {
  minPieces: number;
  maxPieces: number;
  kingChance: number;
  weights: Array<[SoloChessPieceType, number]>;
  requireTrap: boolean;
  minDistinctMovers: number;
  minLegalAtStart: number;
}

export const SOLO_TIER_SPECS: Record<SoloChessTier, TierSpec> = {
  Beginner: {
    minPieces: 3,
    maxPieces: 3,
    kingChance: 0,
    weights: [['p', 2], ['n', 3], ['b', 3], ['r', 3], ['q', 2]],
    requireTrap: false,
    minDistinctMovers: 1,
    minLegalAtStart: 1
  },
  Easy: {
    minPieces: 4,
    maxPieces: 4,
    kingChance: 0,
    weights: [['p', 2], ['n', 3], ['b', 3], ['r', 3], ['q', 2]],
    requireTrap: false,
    minDistinctMovers: 2,
    minLegalAtStart: 1
  },
  Medium: {
    minPieces: 5,
    maxPieces: 6,
    kingChance: 0.25,
    weights: [['p', 2], ['n', 3], ['b', 3], ['r', 3], ['q', 2]],
    requireTrap: true,
    minDistinctMovers: 2,
    minLegalAtStart: 2
  },
  Hard: {
    minPieces: 6,
    maxPieces: 7,
    kingChance: 0.8,
    weights: [['p', 2], ['n', 3], ['b', 3], ['r', 3], ['q', 2]],
    requireTrap: true,
    minDistinctMovers: 2,
    minLegalAtStart: 2
  },
  Expert: {
    minPieces: 8,
    maxPieces: 9,
    kingChance: 0.55,
    weights: [['p', 1], ['n', 3], ['b', 3], ['r', 3], ['q', 2]],
    requireTrap: true,
    minDistinctMovers: 3,
    minLegalAtStart: 2
  },
  Master: {
    minPieces: 9,
    maxPieces: 10,
    kingChance: 0.85,
    weights: [['p', 1], ['n', 3], ['b', 3], ['r', 3], ['q', 3]],
    requireTrap: true,
    minDistinctMovers: 3,
    minLegalAtStart: 3
  }
};

const TIER_TITLES: Record<SoloChessTier, string[]> = {
  Beginner: ['First Blood', 'Twin Capture', 'Corner Sweep', 'Simple Relay', 'Pawn Step', 'Quick Finish'],
  Easy: ['Double Hand-Off', 'Short Chain', 'Knight Hop', 'File Sweep', 'Bishop Link', 'Three-Capture Arc'],
  Medium: ['Budget Trap', 'Relay Fork', 'Queen Lane', 'Rank Cascade', 'Tempo Split', 'Exhaustion Test'],
  Hard: ['Royal Relay', 'King’s Escort', 'Crown Guard', 'Sovereign Path', 'Royal Switchback', 'Throne Room'],
  Expert: ['Ray Blockade', 'Capture Order', 'Diagonal Net', 'Multi-Mover Chain', 'Pinwheel Lattice', 'Blocked Battery'],
  Master: ['Grand Cascade', 'Sovereign Gauntlet', 'Crown Constellation', 'Tight Budget', 'Final Conveyor', 'Master’s Gambit']
};

/** Deterministic mulberry32 PRNG. */
export function createSoloRng(seed: number): () => number {
  let state = (seed >>> 0) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted(
  rng: () => number,
  weights: Array<[SoloChessPieceType, number]>,
  exclude?: (t: SoloChessPieceType) => boolean
): SoloChessPieceType {
  const filtered = weights.filter(([t]) => !exclude || !exclude(t));
  const total = filtered.reduce((acc, [, w]) => acc + w, 0);
  let roll = rng() * total;
  for (const [type, w] of filtered) {
    roll -= w;
    if (roll <= 0) return type;
  }
  return filtered[0]?.[0] || 'n';
}

function choose<T>(rng: () => number, list: T[]): T {
  return list[Math.floor(rng() * list.length)];
}

interface RevPiece {
  row: number;
  col: number;
  type: SoloChessPieceType;
  c: number;
}

interface RevResult {
  pieces: RevPiece[];
  /** Reverse ops in construction order; forward solution is the reverse of this list. */
  ops: Array<{ fromRow: number; fromCol: number; toRow: number; toCol: number; victimType: SoloChessPieceType; victimC: number }>;
}

function occupancyGrid(pieces: RevPiece[]): (RevPiece | null)[][] {
  const grid: (RevPiece | null)[][] = Array.from({ length: 8 }, () => Array<RevPiece | null>(8).fill(null));
  for (const p of pieces) grid[p.row][p.col] = p;
  return grid;
}

function isPawnAllowedSquare(row: number): boolean {
  // Rows 0 (rank 8) and 1 (rank 7) are excluded so generated pawns never promote.
  return row >= 2;
}

function intermediateSquares(
  type: SoloChessPieceType,
  fromRow: number,
  fromCol: number,
  toRow: number,
  toCol: number
): Array<{ row: number; col: number }> {
  const out: Array<{ row: number; col: number }> = [];
  if (type === 'n' || type === 'k' || type === 'p') return out;
  const dr = Math.sign(toRow - fromRow);
  const dc = Math.sign(toCol - fromCol);
  let r = fromRow + dr;
  let c = fromCol + dc;
  while (r !== toRow || c !== toCol) {
    out.push({ row: r, col: c });
    r += dr;
    c += dc;
  }
  return out;
}

/** Valid predecessor squares A from which `piece` at B could have captured onto B. */
function getPredecessors(
  piece: RevPiece,
  occ: (RevPiece | null)[][],
  reserved: Set<string>
): Array<{ row: number; col: number; path: Array<{ row: number; col: number }> }> {
  const out: Array<{ row: number; col: number; path: Array<{ row: number; col: number }> }> = [];
  const { row: br, col: bc, type } = piece;

  const tryPush = (ar: number, ac: number) => {
    if (ar < 0 || ar > 7 || ac < 0 || ac > 7) return;
    if (occ[ar][ac]) return;
    if (reserved.has(`${ar},${ac}`)) return;
    const path = intermediateSquares(type, ar, ac, br, bc);
    for (const sq of path) {
      if (occ[sq.row][sq.col]) return;
      if (reserved.has(`${sq.row},${sq.col}`)) return;
    }
    out.push({ row: ar, col: ac, path });
  };

  if (type === 'p') {
    if (br <= 0) return out;
    for (const dc of [-1, 1]) tryPush(br + 1, bc + dc);
    return out;
  }
  if (type === 'n') {
    for (const [dr, dc] of [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1]
    ]) {
      tryPush(br + dr, bc + dc);
    }
    return out;
  }
  if (type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        tryPush(br + dr, bc + dc);
      }
    }
    return out;
  }
  const dirs: [number, number][] = [];
  if (type === 'r' || type === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
  if (type === 'b' || type === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  for (const [dr, dc] of dirs) {
    let r = br + dr;
    let c = bc + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      if (occ[r][c] || reserved.has(`${r},${c}`)) break;
      // Path is already confirmed empty along this ray; reuse tryPush for consistency.
      const path: Array<{ row: number; col: number }> = [];
      let pr = br + dr;
      let pc = bc + dc;
      while (pr !== r || pc !== c) {
        path.push({ row: pr, col: pc });
        pr += dr;
        pc += dc;
      }
      out.push({ row: r, col: c, path });
      r += dr;
      c += dc;
    }
  }
  return out;
}

function reverseConstruct(
  rng: () => number,
  targetCount: number,
  useKing: boolean,
  spec: TierSpec
): RevResult | null {
  if (targetCount < 2) return null;
  const d0 = targetCount === 2 ? 1 : rng() < 0.5 ? 1 : 2;
  const survivorFinalC = 2 - d0; // survivor made `d0` captures in forward play (>=1)
  const survivorType: SoloChessPieceType = useKing
    ? 'k'
    : pickWeighted(rng, spec.weights, t => t === 'k' || t === 'p');

  const startRow = 1 + Math.floor(rng() * 6);
  const startCol = 1 + Math.floor(rng() * 6);
  const pieces: RevPiece[] = [{ row: startRow, col: startCol, type: survivorType, c: survivorFinalC }];
  const reserved = new Set<string>();
  const ops: RevResult['ops'] = [];

  const stepsTotal = targetCount - 1;
  const c1Steps = stepsTotal - d0;
  const c2Steps = d0;

  for (let step = 0; step < stepsTotal; step++) {
    const victimC = step < c1Steps ? 1 : 2;
    // Eligible movers still have capture budget to reverse.
    const eligible = pieces.filter(p => p.c < 2);
    if (eligible.length === 0) return null;

    // Shuffle eligible movers deterministically; prefer fresh/low-deficit movers half the time.
    const movers = [...eligible].sort((a, b) => {
      if (step % 2 === 0) return a.c - b.c + (rng() - 0.5) * 0.05;
      return rng() - 0.5;
    });

    let placed = false;
    for (const mover of movers) {
      const occ = occupancyGrid(pieces);
      const preds = getPredecessors(mover, occ, reserved);
      if (preds.length === 0) continue;
      const pred = choose(rng, preds);

      const oldRow = mover.row;
      const oldCol = mover.col;

      // Victim type: never a King, never a pawn on an unsafe rank.
      const pawnUnsafe = oldRow < 2;
      const victimType = pickWeighted(
        rng,
        spec.weights,
        t => t === 'k' || (pawnUnsafe && t === 'p')
      );
      if (victimType === 'p' && !isPawnAllowedSquare(oldRow)) continue;

      // Reserve the path that must stay empty for this forward capture.
      for (const sq of pred.path) reserved.add(`${sq.row},${sq.col}`);

      ops.push({
        fromRow: pred.row,
        fromCol: pred.col,
        toRow: oldRow,
        toCol: oldCol,
        victimType,
        victimC
      });

      mover.row = pred.row;
      mover.col = pred.col;
      mover.c += 1;
      pieces.push({ row: oldRow, col: oldCol, type: victimType, c: victimC });
      placed = true;
      break;
    }

    if (!placed) return null;
  }

  // Every generated piece must start with a full 2-capture budget.
  if (pieces.some(p => p.c !== 2)) return null;
  if (new Set(pieces.map(p => `${p.row},${p.col}`)).size !== pieces.length) return null;
  return { pieces, ops };
}

function toGrid(pieces: RevPiece[]): SoloChessGrid {
  const grid: SoloChessGrid = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (const p of pieces) {
    grid[p.row][p.col] = { type: p.type, capturesRemaining: 2 };
  }
  return grid;
}

function countDistinctMovers(solution: Array<{ fromRow: number; fromCol: number }>): number {
  return new Set(solution.map(m => `${m.fromRow},${m.fromCol}`)).size;
}

function safeFallbackPuzzle(tier: SoloChessTier, useKing: boolean, seed: number, labelNum: number): SoloChessPuzzle {
  const pieces = useKing
    ? [
        { square: 'e1', type: 'k' as const },
        { square: 'e2', type: 'p' as const },
        { square: 'd2', type: 'p' as const }
      ]
    : [
        { square: 'd4', type: 'q' as const },
        { square: 'd6', type: 'p' as const },
        { square: 'd8', type: 'p' as const }
      ];
  const titles = TIER_TITLES[tier];
  return {
    id: `solo-gen-${tier.toLowerCase()}-${seed.toString(36)}`,
    title: `${titles[labelNum % titles.length]} #${labelNum}`,
    difficulty: tier,
    hint: useKing
      ? 'The King cannot be captured. Lead with Kxe2, then Kxd2.'
      : 'Capture along the d-file: Qxd6, then Qxd8.',
    pieces,
    seed
  };
}

/**
 * Generate a deterministic, solver-verified Solo Chess puzzle for a tier.
 */
export function generateSoloChessPuzzle(
  tier: SoloChessTier,
  options?: SoloGenerateOptions
): SoloChessPuzzle {
  const spec = SOLO_TIER_SPECS[tier];
  const seed = options?.seed ?? 0x51f15e;
  const rng = createSoloRng(seed);
  const labelNum = options?.number ?? 1 + Math.floor(rng() * 900);
  const maxAttempts = options?.maxAttempts ?? 90;

  let attempts = 0;
  let relaxed = false;
  while (attempts < maxAttempts) {
    attempts += 1;
    // After half the attempts, progressively relax non-essential filters so generation always completes.
    if (attempts === Math.floor(maxAttempts * 0.55)) relaxed = true;

    const targetCount =
      relaxed && spec.minPieces !== spec.maxPieces
        ? spec.minPieces
        : spec.minPieces + Math.floor(rng() * (spec.maxPieces - spec.minPieces + 1));
    const useKing = rng() < spec.kingChance;
    const constructed = reverseConstruct(rng, targetCount, useKing, spec);
    if (!constructed) continue;

    const grid = toGrid(constructed.pieces);
    const state = createSoloStateFromGrid(grid, useKing);
    const sol = solveSoloChess(state, useKing, { maxNodes: 120_000 });
    if (!sol.solvable || sol.solution.length !== targetCount - 1) continue;

    // Distinct movers and start branching filters.
    const distinctMovers = countDistinctMovers(sol.solution);
    if (!relaxed && distinctMovers < spec.minDistinctMovers) continue;
    const legalAtStart = state.status === 'playing' ? getSoloLegalMoves(grid).length : 0;
    if (!relaxed && legalAtStart < spec.minLegalAtStart) continue;

    if (!relaxed && spec.requireTrap) {
      const losingFirst = countLosingFirstMoves(state, 20_000);
      if (losingFirst < 1) continue;
    }

    const pieces = constructed.pieces.map(p => ({
      square: coordsToSoloSquare(p.row, p.col),
      type: p.type
    }));

    const firstSan = sol.solution[0]?.san;
    const titles = TIER_TITLES[tier];
    const hint = useKing
      ? `The King must finish last and cannot be captured.${firstSan ? ` Look for ${firstSan} first.` : ''}`
      : `Each piece may capture twice — plan the hand-off carefully.${firstSan ? ` Start with ${firstSan}.` : ''}`;

    return {
      id: `solo-gen-${tier.toLowerCase()}-${seed.toString(36)}-${attempts}`,
      title: options?.title || `${titles[labelNum % titles.length]} #${labelNum}`,
      difficulty: tier,
      hint,
      pieces,
      seed
    };
  }

  return safeFallbackPuzzle(tier, tier !== 'Beginner' && tier !== 'Easy', seed, labelNum);
}

/** Seed from an ISO date key (YYYY-MM-DD) for the deterministic Daily Challenge. */
export function seedFromDateKey(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getSoloDailyPuzzle(dateKey: string, tier: SoloChessTier = 'Medium'): SoloChessPuzzle {
  const seed = seedFromDateKey(`solo-daily-${dateKey.trim()}`);
  const puzzle = generateSoloChessPuzzle(tier, { seed, number: 1 });
  return {
    ...puzzle,
    id: `solo-daily-${tier.toLowerCase()}-${dateKey.trim()}`,
    title: `Daily Solo · ${dateKey.trim()}`
  };
}

/** Parse a square list helper for tests/custom puzzles. */
export function puzzleFromSquares(
  id: string,
  tier: SoloChessTier,
  entries: Array<[string, SoloChessPieceType]>
): SoloChessPuzzle {
  return {
    id,
    title: id,
    difficulty: tier,
    hint: '',
    pieces: entries.map(([square, type]) => ({ square, type }))
  };
}

/** Convert an arbitrary grid back into a Solo puzzle definition (for custom/imported positions). */
export function puzzleFromGrid(id: string, tier: SoloChessTier, grid: SoloChessGrid): SoloChessPuzzle {
  const pieces: SoloChessPuzzle['pieces'] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = grid[r][c];
      if (p) pieces.push({ square: coordsToSoloSquare(r, c), type: p.type });
    }
  }
  return { id, title: id, difficulty: tier, hint: '', pieces };
}

/** Re-export helper so tests can parse coordinates without duplicating logic. */
export { soloSquareToCoords };
