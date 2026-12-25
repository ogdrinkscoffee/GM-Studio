/**
 * Clean-room GameReviewService implementing:
 * - Adaptive mobile vs desktop per-ply review budgets
 * - Lichess-style win-probability curve & expected-points accuracy formula
 * - Centipawn / mate delta move classification
 */

export type MoveClassification =
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export interface ReviewBudget {
  tier: 'battery' | 'mobile' | 'desktop';
  depth: number;
  movetimeMs: number;
  multipv: number;
}

export function computeReviewBudget(options: {
  lowBattery?: boolean;
  isMobile?: boolean;
  deviceMemoryGb?: number;
} = {}): ReviewBudget {
  if (options.lowBattery || (typeof options.deviceMemoryGb === 'number' && options.deviceMemoryGb <= 2)) {
    return { tier: 'battery', depth: 10, movetimeMs: 180, multipv: 2 };
  }
  if (options.isMobile) {
    return { tier: 'mobile', depth: 12, movetimeMs: 280, multipv: 3 };
  }
  return { tier: 'desktop', depth: 16, movetimeMs: 450, multipv: 3 };
}

/**
 * Convert centipawn score (or forced mate) to winning probability in [0, 100].
 * Uses Lichess calibrated logistic constant 0.00368208.
 */
export function scoreToWinPercent(score: { cp?: number; mate?: number }): number {
  if (typeof score.mate === 'number') {
    if (score.mate > 0) return 100;
    if (score.mate < 0) return 0;
  }
  const cp = typeof score.cp === 'number' && Number.isFinite(score.cp) ? score.cp : 0;
  const clamped = Math.max(-2000, Math.min(2000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/**
 * Convert win-percent loss (0..100) into move accuracy (0..100) using expected-points exponential curve.
 */
export function winLossToMoveAccuracy(winPercentLoss: number): number {
  const loss = Math.max(0, Math.min(100, winPercentLoss));
  const raw = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return Math.max(0, Math.min(100, Number(raw.toFixed(1))));
}

/**
 * Classify a move by win-probability drop (from the mover's perspective).
 */
export function classifyWinPercentDrop(
  winLoss: number,
  playedIsEngineTopMove: boolean
): MoveClassification {
  if (playedIsEngineTopMove || winLoss <= 0.5) return 'best';
  if (winLoss <= 2.5) return 'excellent';
  if (winLoss <= 5.0) return 'good';
  if (winLoss <= 10.0) return 'inaccuracy';
  if (winLoss <= 20.0) return 'mistake';
  return 'blunder';
}

export interface ReviewPlyInput {
  san: string;
  mover: 'w' | 'b';
  scoreBeforeWhite: { cp?: number; mate?: number };
  scoreAfterWhite: { cp?: number; mate?: number };
  playedIsEngineTopMove: boolean;
}

export interface ReviewedPlyResult {
  san: string;
  mover: 'w' | 'b';
  winPercentBefore: number;
  winPercentAfter: number;
  winPercentLoss: number;
  accuracy: number;
  classification: MoveClassification;
}

export function reviewPlies(plies: readonly ReviewPlyInput[]): {
  plies: ReviewedPlyResult[];
  whiteAccuracy: number;
  blackAccuracy: number;
} {
  const reviewed: ReviewedPlyResult[] = [];
  const wAcc: number[] = [];
  const bAcc: number[] = [];

  for (const ply of plies) {
    const beforeWhite = scoreToWinPercent(ply.scoreBeforeWhite);
    const afterWhite = scoreToWinPercent(ply.scoreAfterWhite);
    const winBefore = ply.mover === 'w' ? beforeWhite : 100 - beforeWhite;
    const winAfter = ply.mover === 'w' ? afterWhite : 100 - afterWhite;
    const winLoss = Math.max(0, Number((winBefore - winAfter).toFixed(2)));
    const accuracy = winLossToMoveAccuracy(winLoss);
    const classification = classifyWinPercentDrop(winLoss, ply.playedIsEngineTopMove);

    reviewed.push({
      san: ply.san,
      mover: ply.mover,
      winPercentBefore: Number(winBefore.toFixed(1)),
      winPercentAfter: Number(winAfter.toFixed(1)),
      winPercentLoss: winLoss,
      accuracy,
      classification
    });

    if (ply.mover === 'w') wAcc.push(accuracy);
    else bAcc.push(accuracy);
  }

  const avg = (arr: number[]) =>
    arr.length > 0 ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : 100;

  return {
    plies: reviewed,
    whiteAccuracy: avg(wAcc),
    blackAccuracy: avg(bAcc)
  };
}
