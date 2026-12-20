import { Color } from 'chess.js';
import { GameHistoryItem, MoveAnalysis, MoveClassification, VariantId } from '../types/chess';

/**
 * Single canonical move classification + accuracy engine for GM Studio.
 *
 * Every mode (Game Review, Live Analysis, Play vs Bot, Puzzles, Studies, Variant
 * engines and PGN annotation) is expected to route through this module so the
 * same move + evaluation context always produces the same label and accuracy.
 *
 * Model:
 *  - Raw centipawns/mate scores are converted to mover-perspective Expected
 *    Points (EP in [0, 1]) with a logistic win-probability curve
 *    `1 / (1 + exp(-0.00368208 * cp))` and smooth mate normalization.
 *  - Classification uses EP loss (`epLoss = max(0, epBefore - epAfter)`), never
 *    raw centipawn loss, so +12 -> +7.5 is not a blunder while +1.8 -> -1.5 is.
 */

export type StandardClassificationLabel =
  | 'Brilliant'
  | 'Great'
  | 'Best'
  | 'Excellent'
  | 'Good'
  | 'Book'
  | 'Inaccuracy'
  | 'Mistake'
  | 'Miss'
  | 'Blunder';

export interface ClassificationBadgeToken {
  label: StandardClassificationLabel;
  symbol: string;
  accentHex: string;
  ariaLabel: string;
}

export interface MoveClassificationMeta {
  key: MoveClassification;
  label: StandardClassificationLabel;
  symbol: string;
  /** Standard PGN numeric annotation glyph ('' when no NAG is exported). */
  nag: string;
  color: string;
  bgColor: string;
  icon: string;
  description: string;
  accentHex: string;
  gradientTopHex: string;
  gradientBottomHex: string;
  borderHex: string;
  textHex: string;
  shortDesc: string;
}

export interface MaterialChangeInfo {
  moverMaterialLost?: number;
  moverMaterialGained?: number;
  netMaterialChange?: number;
  isUnfavorableTrade?: boolean;
  hasTacticalCompensation?: boolean;
  isRoutineRecapture?: boolean;
}

export interface OpponentNextReplyInfo {
  missedOpportunityForMover?: boolean;
  punishedMove?: boolean;
}

export interface GameContextInput {
  variant?: VariantId | string;
}

export interface MoveClassificationInput {
  gameContext?: GameContextInput;
  moveNumber?: number;
  color?: Color | 'white' | 'black';
  san?: string;
  /** Moving side Expected Points before the move (0.00 - 1.00). */
  expectedPointsBefore?: number;
  /** Moving side Expected Points after the move (0.00 - 1.00). */
  expectedPointsAfter?: number;
  /** Fallback White-perspective centipawn evaluations if Expected Points are omitted. */
  evalBeforeCp?: number;
  evalAfterCp?: number;
  secondBestEvalCp?: number;
  secondBestExpectedPoints?: number;
  legalMoveCount?: number;
  isBookMove?: boolean;
  isBestMove?: boolean;
  plyIndex?: number;
  opponentNextReply?: OpponentNextReplyInfo;
  materialChange?: MaterialChangeInfo;
  /** True when move is a genuine material sacrifice with engine compensation. */
  isSacrifice?: boolean;
  /** True when the move advances or secures a variant-specific win condition. */
  variantStateShift?: boolean;
  /** Best move SAN when player deviated from the top engine line. */
  bestMoveSan?: string;
}

export interface MoveClassificationOutput {
  classificationKey: MoveClassification;
  classification: StandardClassificationLabel;
  badge: ClassificationBadgeToken;
  expectedPointsBefore: number;
  expectedPointsAfter: number;
  epl: number;
  legalMoveCount: number;
  reason: string;
}

export interface ClassifyMoveOptions {
  variant?: string;
  legalMoveCount?: number;
  isBookMove?: boolean;
  plyIndex?: number;
  missedOpportunityForMover?: boolean;
  secondBestEvalCp?: number;
  variantStateShift?: boolean;
  san?: string;
  bestMoveSan?: string;
}

export interface JsonMoveReportEntry {
  moveNumber: number;
  color: 'white' | 'black';
  san: string;
  classification: StandardClassificationLabel;
  badge: ClassificationBadgeToken;
  expectedPointsBefore: number;
  expectedPointsAfter: number;
  epl: number;
  legalMoveCount: number;
  reason: string;
}

export interface GameAnalysisJsonReport {
  moves: JsonMoveReportEntry[];
}

// ---------------------------------------------------------------------------
// Canonical classification metadata (single source of truth for UI + PGN NAGs)
// ---------------------------------------------------------------------------

export const MOVE_CLASSIFICATION_META: Record<MoveClassification, MoveClassificationMeta> = {
  brilliant: {
    key: 'brilliant',
    label: 'Brilliant',
    symbol: '!!',
    nag: '$3',
    color: '#14B8A6',
    bgColor: 'rgba(20, 184, 166, 0.16)',
    icon: '!!',
    description: 'Tactically justified sacrifice backed by concrete compensation',
    accentHex: '#14B8A6',
    gradientTopHex: '#2DD4BF',
    gradientBottomHex: '#0D9488',
    borderHex: '#0F766E',
    textHex: '#FFFFFF',
    shortDesc: 'Tactically justified sacrifice backed by concrete compensation'
  },
  great: {
    key: 'great',
    label: 'Great',
    symbol: '!',
    nag: '$1',
    color: '#3B82F6',
    bgColor: 'rgba(59, 130, 246, 0.16)',
    icon: '!',
    description: 'The only move that preserves or seizes a decisive advantage',
    accentHex: '#3B82F6',
    gradientTopHex: '#60A5FA',
    gradientBottomHex: '#2563EB',
    borderHex: '#1D4ED8',
    textHex: '#FFFFFF',
    shortDesc: 'The only move that preserves or seizes a decisive advantage'
  },
  best: {
    key: 'best',
    label: 'Best',
    symbol: '★',
    nag: '',
    color: '#84CC16',
    bgColor: 'rgba(132, 204, 22, 0.16)',
    icon: '★',
    description: 'Top engine choice maximizing expected points',
    accentHex: '#84CC16',
    gradientTopHex: '#A3E635',
    gradientBottomHex: '#65A30D',
    borderHex: '#4D7C0F',
    textHex: '#FFFFFF',
    shortDesc: 'Top engine choice maximizing expected points'
  },
  excellent: {
    key: 'excellent',
    label: 'Excellent',
    symbol: '▲',
    nag: '',
    color: '#65A30D',
    bgColor: 'rgba(101, 163, 13, 0.16)',
    icon: '▲',
    description: 'Strong continuation nearly matching the top choice',
    accentHex: '#65A30D',
    gradientTopHex: '#84CC16',
    gradientBottomHex: '#4D7C0F',
    borderHex: '#3F6212',
    textHex: '#FFFFFF',
    shortDesc: 'Strong continuation nearly matching the top choice'
  },
  good: {
    key: 'good',
    label: 'Good',
    symbol: '✓',
    nag: '',
    color: '#64748B',
    bgColor: 'rgba(100, 116, 139, 0.16)',
    icon: '✓',
    description: 'Solid move that keeps the position intact',
    accentHex: '#64748B',
    gradientTopHex: '#94A3B8',
    gradientBottomHex: '#475569',
    borderHex: '#334155',
    textHex: '#FFFFFF',
    shortDesc: 'Solid move that keeps the position intact'
  },
  book: {
    key: 'book',
    label: 'Book',
    symbol: '📖',
    nag: '',
    color: '#A8825E',
    bgColor: 'rgba(168, 130, 94, 0.16)',
    icon: '📖',
    description: 'Recognized balanced opening theory',
    accentHex: '#A8825E',
    gradientTopHex: '#C29B75',
    gradientBottomHex: '#8A6746',
    borderHex: '#6E5135',
    textHex: '#FFFFFF',
    shortDesc: 'Recognized balanced opening theory'
  },
  inaccuracy: {
    key: 'inaccuracy',
    label: 'Inaccuracy',
    symbol: '?!',
    nag: '$6',
    color: '#EAB308',
    bgColor: 'rgba(234, 179, 8, 0.16)',
    icon: '?!',
    description: 'Slight slip giving the opponent easier play',
    accentHex: '#EAB308',
    gradientTopHex: '#FACC15',
    gradientBottomHex: '#CA8A04',
    borderHex: '#A16207',
    textHex: '#111827',
    shortDesc: 'Slight slip giving the opponent easier play'
  },
  mistake: {
    key: 'mistake',
    label: 'Mistake',
    symbol: '?',
    nag: '$2',
    color: '#F97316',
    bgColor: 'rgba(249, 115, 22, 0.16)',
    icon: '?',
    description: 'Significant error that concedes initiative',
    accentHex: '#F97316',
    gradientTopHex: '#FB923C',
    gradientBottomHex: '#EA580C',
    borderHex: '#C2410C',
    textHex: '#FFFFFF',
    shortDesc: 'Significant error that concedes initiative'
  },
  missed_win: {
    key: 'missed_win',
    label: 'Miss',
    symbol: '✕',
    nag: '$6',
    color: '#EF4444',
    bgColor: 'rgba(239, 68, 68, 0.16)',
    icon: '✕',
    description: 'Passed up a clear winning shot or decisive punishment',
    accentHex: '#EF4444',
    gradientTopHex: '#F87171',
    gradientBottomHex: '#DC2626',
    borderHex: '#B91C1C',
    textHex: '#FFFFFF',
    shortDesc: 'Passed up a clear winning shot or decisive punishment'
  },
  blunder: {
    key: 'blunder',
    label: 'Blunder',
    symbol: '??',
    nag: '$4',
    color: '#DC2626',
    bgColor: 'rgba(220, 38, 38, 0.16)',
    icon: '??',
    description: 'Severe oversight losing decisive expected points',
    accentHex: '#DC2626',
    gradientTopHex: '#EF4444',
    gradientBottomHex: '#B91C1C',
    borderHex: '#991B1B',
    textHex: '#FFFFFF',
    shortDesc: 'Severe oversight losing decisive expected points'
  }
};

export const STANDARD_BADGE_TOKENS: Record<MoveClassification, Omit<ClassificationBadgeToken, 'ariaLabel'>> = {
  brilliant: { label: 'Brilliant', symbol: '!!', accentHex: MOVE_CLASSIFICATION_META.brilliant.accentHex },
  great: { label: 'Great', symbol: '!', accentHex: MOVE_CLASSIFICATION_META.great.accentHex },
  best: { label: 'Best', symbol: '★', accentHex: MOVE_CLASSIFICATION_META.best.accentHex },
  excellent: { label: 'Excellent', symbol: '▲', accentHex: MOVE_CLASSIFICATION_META.excellent.accentHex },
  good: { label: 'Good', symbol: '✓', accentHex: MOVE_CLASSIFICATION_META.good.accentHex },
  book: { label: 'Book', symbol: '📖', accentHex: MOVE_CLASSIFICATION_META.book.accentHex },
  inaccuracy: { label: 'Inaccuracy', symbol: '?!', accentHex: MOVE_CLASSIFICATION_META.inaccuracy.accentHex },
  mistake: { label: 'Mistake', symbol: '?', accentHex: MOVE_CLASSIFICATION_META.mistake.accentHex },
  missed_win: { label: 'Miss', symbol: '✕', accentHex: MOVE_CLASSIFICATION_META.missed_win.accentHex },
  blunder: { label: 'Blunder', symbol: '??', accentHex: MOVE_CLASSIFICATION_META.blunder.accentHex }
};

// ---------------------------------------------------------------------------
// Expected Points + thresholds
// ---------------------------------------------------------------------------

const MATE_SCORE_BASE_LOCAL = 20000;
const MATE_SCORE_THRESHOLD_LOCAL = 18000;
/** Standard logistic scaling constant used for Expected Points. */
export const EXPECTED_POINTS_SIGMOID_K = 0.00368208;

export const EP_LOSS_MAX = {
  BEST: 0.015,
  EXCELLENT: 0.035,
  GOOD: 0.065,
  INACCURACY: 0.11,
  MISTAKE: 0.2,
  MISS_MIN: 0.14,
  GREAT_GAP: 0.16,
  BRILLIANT_MAX: 0.015
} as const;

export function round2(value: number): number {
  const r = Math.round(value * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
}

export function round1(value: number): number {
  const r = Math.round(value * 10) / 10;
  return Object.is(r, -0) ? 0 : r;
}

export function round4(value: number): number {
  const r = Math.round(value * 10000) / 10000;
  return Object.is(r, -0) ? 0 : r;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.max(0, Math.min(1, value));
}

function forcedMateEpForMover(mateMoves: number): number {
  const n = Math.max(1, Math.min(999, Math.round(Math.abs(mateMoves))));
  // Smoothly decays from ~0.9985 (M1) toward 0.995 (long mates).
  return clamp01(0.995 + 0.0045 * Math.exp(-n / 4));
}

/**
 * Convert a White-perspective centipawn/mate score into mover-perspective
 * Expected Points [0, 1]. Forced mates map smoothly near 1.0 / 0.0.
 */
export function centipawnsToExpectedPoints(cpWhite: number, moverColor: Color | 'white' | 'black'): number {
  const isWhite = moverColor === 'w' || moverColor === 'white';
  if (!Number.isFinite(cpWhite)) return 0.5;
  const moverCp = isWhite ? cpWhite : -cpWhite;

  if (moverCp >= MATE_SCORE_THRESHOLD_LOCAL) {
    const clampedCp = Math.min(moverCp, MATE_SCORE_BASE_LOCAL);
    const mateMoves = Math.ceil((MATE_SCORE_BASE_LOCAL - clampedCp) / 2);
    return forcedMateEpForMover(mateMoves);
  }
  if (moverCp <= -MATE_SCORE_THRESHOLD_LOCAL) {
    const clampedCp = Math.max(moverCp, -MATE_SCORE_BASE_LOCAL);
    const mateMoves = Math.ceil((MATE_SCORE_BASE_LOCAL - Math.abs(clampedCp)) / 2);
    return clamp01(1 - forcedMateEpForMover(mateMoves));
  }

  const safeCp = Math.max(-100000, Math.min(100000, moverCp));
  const raw = 1 / (1 + Math.exp(-EXPECTED_POINTS_SIGMOID_K * safeCp));
  return clamp01(raw);
}

export function normalizeVariantKey(variant?: string): string {
  if (!variant) return 'standard';
  return variant.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

export function isGiveawayVariant(variant?: string): boolean {
  const norm = normalizeVariantKey(variant);
  return norm === 'antichess' || norm === 'giveaway' || norm === 'suicide' || norm === 'losers';
}

export function isSpecialWinConditionVariant(variant?: string): boolean {
  const norm = normalizeVariantKey(variant);
  return (
    norm === 'kingofthehill' ||
    norm === 'threecheck' ||
    norm === 'atomic' ||
    norm === 'racingkings' ||
    norm === 'crazyhouse' ||
    norm === 'bareking' ||
    norm === 'extinction'
  );
}

function formatBestHint(san: string | undefined, bestMoveSan: string | undefined): string {
  if (!bestMoveSan || bestMoveSan === san) return '';
  return ` (${bestMoveSan} was stronger)`;
}

function buildOneSentenceReason(
  key: MoveClassification,
  params: {
    san: string;
    bestMoveSan?: string;
    variant?: string;
    legalMoveCount: number;
    stateShift: boolean;
    onlyGoodMove: boolean;
  }
): string {
  const moveLabel = params.san || 'This move';
  const bestHint = formatBestHint(params.san, params.bestMoveSan);

  switch (key) {
    case 'book':
      return `${moveLabel} follows recognized opening theory while keeping the position balanced.`;
    case 'missed_win':
      return `${moveLabel} passes up a clear winning shot${params.bestMoveSan && params.bestMoveSan !== params.san ? ` where ${params.bestMoveSan} seized a decisive advantage` : ''}.`;
    case 'brilliant':
      return `${moveLabel} launches a tactically justified sacrifice backed by concrete compensation.`;
    case 'great':
      if (params.stateShift) {
        return `${moveLabel} shifts the balance of the game to secure a decisive advantage.`;
      }
      if (params.onlyGoodMove) {
        return `${moveLabel} is the only sound choice that holds the position together under pressure.`;
      }
      return `${moveLabel} finds a critical resource that keeps full control of the position.`;
    case 'best':
      if (params.legalMoveCount === 1) {
        return `${moveLabel} is the only legal reply and matches the top continuation.`;
      }
      return `${moveLabel} is the strongest move available and maintains maximum pressure.`;
    case 'excellent':
      return `${moveLabel} is a strong continuation nearly matching the top choice${bestHint}.`;
    case 'good':
      return `${moveLabel} is a solid, playable move that keeps your position intact${bestHint}.`;
    case 'inaccuracy':
      return `${moveLabel} is a slight slip that surrenders a bit of momentum${bestHint}.`;
    case 'mistake':
      return `${moveLabel} concedes significant ground and lets the opponent gain the initiative${bestHint}.`;
    case 'blunder':
    default:
      return `${moveLabel} seriously hurts your winning chances and drops decisive ground${bestHint}.`;
  }
}

export function buildBadgeToken(key: MoveClassification, san?: string): ClassificationBadgeToken {
  const token = STANDARD_BADGE_TOKENS[key] || STANDARD_BADGE_TOKENS.good;
  return {
    label: token.label,
    symbol: token.symbol,
    accentHex: token.accentHex,
    ariaLabel: san ? `${token.label} (${token.symbol}): ${san}` : `${token.label} (${token.symbol})`
  };
}

function makeOutput(
  key: MoveClassification,
  input: MoveClassificationInput,
  epBefore: number,
  epAfter: number,
  epl: number,
  legalMoveCount: number,
  flags: { stateShift?: boolean; onlyGoodMove?: boolean } = {}
): MoveClassificationOutput {
  const moverColor: Color = input.color === 'b' || input.color === 'black' ? 'b' : 'w';
  const san = input.san ?? '';
  const variantInput = input.gameContext?.variant ?? 'standard';
  return {
    classificationKey: key,
    classification: MOVE_CLASSIFICATION_META[key].label,
    badge: buildBadgeToken(key, san),
    expectedPointsBefore: round4(epBefore),
    expectedPointsAfter: round4(epAfter),
    epl: round4(epl),
    legalMoveCount,
    reason: buildOneSentenceReason(key, {
      san,
      bestMoveSan: input.bestMoveSan,
      variant: variantInput,
      legalMoveCount,
      stateShift: flags.stateShift ?? false,
      onlyGoodMove: flags.onlyGoodMove ?? false
    })
  };
}

/**
 * Strictly classify a move using Expected Points and available context.
 *
 * Hierarchy:
 *  1. Book      — early opening theory without a material/tactical blunder
 *  2. Brilliant — best move + genuine sacrifice + epBefore <= 0.88 + maintains >= 0.45
 *  3. Great     — best move + MultiPV gap >= 0.14 + epBefore <= 0.90 + not forced single reply
 *  4. Miss      — missed winning tactic/forced mate with epLoss >= 0.14 while epAfter >= 0.45
 *  5. Best / Excellent / Good / Inaccuracy / Mistake / Blunder brackets
 */
export function classifyAndFormatMove(input: MoveClassificationInput): MoveClassificationOutput {
  const variant = input.gameContext?.variant ?? 'standard';
  const moverColor: Color = input.color === 'b' || input.color === 'black' ? 'b' : 'w';

  const rawEpBefore =
    typeof input.expectedPointsBefore === 'number'
      ? input.expectedPointsBefore
      : centipawnsToExpectedPoints(input.evalBeforeCp ?? 0, moverColor);
  const rawEpAfter =
    typeof input.expectedPointsAfter === 'number'
      ? input.expectedPointsAfter
      : centipawnsToExpectedPoints(input.evalAfterCp ?? input.evalBeforeCp ?? 0, moverColor);

  const epBefore = clamp01(rawEpBefore);
  const epAfter = clamp01(rawEpAfter);
  const epl = Math.max(0, round4(epBefore - epAfter));

  const legalMoveCount = Math.max(1, Math.round(input.legalMoveCount ?? 20));
  const giveaway = isGiveawayVariant(variant);
  const specialWinVariant = isSpecialWinConditionVariant(variant);

  const secondEp =
    typeof input.secondBestExpectedPoints === 'number'
      ? clamp01(input.secondBestExpectedPoints)
      : typeof input.secondBestEvalCp === 'number'
        ? centipawnsToExpectedPoints(input.secondBestEvalCp, moverColor)
        : undefined;
  const secondBestGapEp = secondEp !== undefined ? round4(epBefore - secondEp) : 0;

  // 1. Book: balanced early opening theory only.
  const isEarlyOpening = input.plyIndex === undefined || input.plyIndex < 20;
  const isBookEligible = input.isBookMove === true && isEarlyOpening && epl <= EP_LOSS_MAX.GOOD;
  if (isBookEligible) {
    return makeOutput('book', input, epBefore, epAfter, epl, legalMoveCount);
  }

  const isBestOrEquivalent = epl <= EP_LOSS_MAX.BEST && input.isBestMove !== false;

  // 2. Brilliant: rare, earned sacrifice.
  const lostMaterialOnPaper = Boolean(
    !input.materialChange?.isRoutineRecapture &&
      ((input.materialChange?.moverMaterialLost ?? 0) > 0 ||
        input.materialChange?.isUnfavorableTrade ||
        input.isSacrifice)
  );
  const hasGenuineSacrifice = giveaway
    ? Boolean(
        input.materialChange?.hasTacticalCompensation &&
          input.isSacrifice &&
          !input.materialChange?.isRoutineRecapture
      )
    : lostMaterialOnPaper;
  const notAlreadyCrushing = epBefore <= 0.78;
  const maintainsPlayableOutcome = epAfter >= 0.52 || (epBefore <= 0.22 && epAfter >= 0.45);
  if (
    isBestOrEquivalent &&
    hasGenuineSacrifice &&
    notAlreadyCrushing &&
    maintainsPlayableOutcome &&
    legalMoveCount > 1
  ) {
    return makeOutput('brilliant', input, epBefore, epAfter, epl, legalMoveCount);
  }

  // 3. Great: only sound move in a critical moment (large #1 vs #2 gap).
  const soleCriticalMove =
    isBestOrEquivalent &&
    legalMoveCount > 1 &&
    epBefore <= 0.85 &&
    epAfter >= 0.48 &&
    secondBestGapEp >= EP_LOSS_MAX.GREAT_GAP;
  const variantGoalShift = Boolean(
    specialWinVariant &&
      input.variantStateShift &&
      isBestOrEquivalent &&
      legalMoveCount > 1 &&
      (epAfter >= 0.68 || (epBefore < 0.62 && epAfter >= 0.72) || (epBefore < 0.38 && epAfter >= 0.48))
  );
  if (soleCriticalMove || variantGoalShift) {
    return makeOutput('great', input, epBefore, epAfter, epl, legalMoveCount, {
      stateShift: variantGoalShift || (epBefore < 0.62 && epAfter >= 0.72) || (epBefore < 0.38 && epAfter >= 0.48),
      onlyGoodMove: secondBestGapEp >= EP_LOSS_MAX.GREAT_GAP
    });
  }

  // 4. Miss: failed to capitalize on a winning tactic or forced mate while staying playable.
  const explicitMiss = input.opponentNextReply?.missedOpportunityForMover === true;
  const forcedMateAvailable = epBefore >= 0.99;
  const winningOpportunity = forcedMateAvailable || epBefore >= 0.72 || explicitMiss;
  const missedShotGapOk = secondEp === undefined ? true : round4(epBefore - secondEp) >= 0.15;
  const isMiss =
    winningOpportunity &&
    missedShotGapOk &&
    epl >= EP_LOSS_MAX.MISS_MIN &&
    epAfter >= 0.45;
  if (isMiss) {
    return makeOutput('missed_win', input, epBefore, epAfter, epl, legalMoveCount);
  }

  // 5. EP-loss brackets.
  let key: MoveClassification;
  if (epl <= EP_LOSS_MAX.BEST) key = 'best';
  else if (epl <= EP_LOSS_MAX.EXCELLENT) key = 'excellent';
  else if (epl <= EP_LOSS_MAX.GOOD) key = 'good';
  else if (epl <= EP_LOSS_MAX.INACCURACY) key = 'inaccuracy';
  else if (epl <= EP_LOSS_MAX.MISTAKE) key = 'mistake';
  else key = 'blunder';

  return makeOutput(key, input, epBefore, epAfter, epl, legalMoveCount);
}

/**
 * Convenience wrapper kept for legacy callers: returns only the canonical
 * MoveClassification key. Same implementation path as every other mode.
 */
export function classifyMove(
  evalBefore: number,
  evalAfter: number,
  turn: Color,
  isBestMove: boolean,
  isCaptureSacrifice: boolean,
  options?: ClassifyMoveOptions
): MoveClassification {
  return classifyAndFormatMove({
    gameContext: { variant: options?.variant ?? 'standard' },
    color: turn,
    san: options?.san,
    bestMoveSan: options?.bestMoveSan,
    evalBeforeCp: evalBefore,
    evalAfterCp: evalAfter,
    secondBestEvalCp: options?.secondBestEvalCp,
    legalMoveCount: options?.legalMoveCount,
    isBookMove: options?.isBookMove,
    isBestMove,
    plyIndex: options?.plyIndex,
    opponentNextReply: options?.missedOpportunityForMover
      ? { missedOpportunityForMover: true }
      : undefined,
    isSacrifice: isCaptureSacrifice,
    materialChange: isCaptureSacrifice
      ? { moverMaterialLost: 1, hasTacticalCompensation: true }
      : undefined,
    variantStateShift: options?.variantStateShift
  }).classificationKey;
}

// ---------------------------------------------------------------------------
// Canonical accuracy calculator
// ---------------------------------------------------------------------------

/** Exponential decay mapping an EP loss in [0, 1] to a 0-100 accuracy score. */
export function calculateMoveAccuracy(epLoss: number): number {
  if (!Number.isFinite(epLoss)) return 0;
  const clamped = Math.max(0, Math.min(1, epLoss));
  const winPercentDrop = clamped * 100;
  const raw = 103.1668 * Math.exp(-0.04354 * winPercentDrop) - 3.1668;
  return round1(Math.max(0, Math.min(100, raw)));
}

const FALLBACK_CLASSIFICATION_ACCURACY: Record<MoveClassification, number> = {
  brilliant: 100,
  great: 97,
  best: 98,
  excellent: 92,
  book: 98,
  good: 83,
  inaccuracy: 64,
  mistake: 40,
  missed_win: 34,
  blunder: 12
};

function epBeforeForMove(move: MoveAnalysis, moverColor: Color): number | null {
  if (typeof move.expectedPointsBefore === 'number' && Number.isFinite(move.expectedPointsBefore)) {
    return clamp01(move.expectedPointsBefore);
  }
  if (Number.isFinite(move.evalBefore)) {
    return centipawnsToExpectedPoints(move.evalBefore, moverColor);
  }
  return null;
}

/** Compute canonical accuracy for one analyzed move from the mover's perspective. */
export function calculateMoveAccuracyFromAnalysis(move: MoveAnalysis, moverColor: Color): number {
  if (typeof move.epl === 'number' && Number.isFinite(move.epl)) {
    return calculateMoveAccuracy(Math.max(0, move.epl));
  }
  if (
    typeof move.expectedPointsBefore === 'number' &&
    typeof move.expectedPointsAfter === 'number' &&
    Number.isFinite(move.expectedPointsBefore) &&
    Number.isFinite(move.expectedPointsAfter)
  ) {
    return calculateMoveAccuracy(Math.max(0, move.expectedPointsBefore - move.expectedPointsAfter));
  }
  if (Number.isFinite(move.evalBefore) && Number.isFinite(move.evalAfter)) {
    const before = centipawnsToExpectedPoints(move.evalBefore, moverColor);
    const after = centipawnsToExpectedPoints(move.evalAfter, moverColor);
    return calculateMoveAccuracy(Math.max(0, before - after));
  }
  if (typeof move.moveAccuracy === 'number' && Number.isFinite(move.moveAccuracy)) {
    return Math.max(0, Math.min(100, move.moveAccuracy));
  }
  return FALLBACK_CLASSIFICATION_ACCURACY[move.classification] ?? 80;
}

/**
 * Volatility-weighted harmonic mean of canonical move accuracies.
 * `moves` must already be filtered to the player's own moves and `moverColor`
 * is that player's color.
 */
export function calculateGameAccuracyFromPlayerMoves(
  moves: MoveAnalysis[],
  moverColor: Color
): number {
  if (moves.length === 0) return 90;
  let weightSum = 0;
  let harmonicSum = 0;
  for (const move of moves) {
    const accuracy = Math.max(1, calculateMoveAccuracyFromAnalysis(move, moverColor));
    const epBefore = epBeforeForMove(move, moverColor);
    const volatility = epBefore === null ? 0.5 : 4 * epBefore * (1 - epBefore);
    const weight = 1 + Math.max(0, Math.min(1, volatility));
    weightSum += weight;
    harmonicSum += weight / accuracy;
  }
  if (harmonicSum <= 0 || !Number.isFinite(harmonicSum)) return 0;
  return round1(Math.max(0, Math.min(100, weightSum / harmonicSum)));
}

/**
 * Canonical game accuracy for one side (or all moves when `color` is omitted).
 * Assumes the move list begins with White's move unless `color` filters by parity.
 */
export function calculateGameAccuracy(
  moves: MoveAnalysis[],
  color?: Color | 'white' | 'black'
): number {
  if (!color) {
    if (moves.length === 0) return 90;
    // Without a target color, still use the canonical move accuracy weights per mover parity.
    let weightSum = 0;
    let harmonicSum = 0;
    moves.forEach((move, idx) => {
      const moverColor: Color = idx % 2 === 0 ? 'w' : 'b';
      const accuracy = Math.max(1, calculateMoveAccuracyFromAnalysis(move, moverColor));
      const epBefore = epBeforeForMove(move, moverColor);
      const volatility = epBefore === null ? 0.5 : 4 * epBefore * (1 - epBefore);
      const weight = 1 + Math.max(0, Math.min(1, volatility));
      weightSum += weight;
      harmonicSum += weight / accuracy;
    });
    if (harmonicSum <= 0 || !Number.isFinite(harmonicSum)) return 0;
    return round1(Math.max(0, Math.min(100, weightSum / harmonicSum)));
  }
  const target: Color = color === 'b' || color === 'black' ? 'b' : 'w';
  const playerMoves = moves.filter((_, idx) => (target === 'w' ? idx % 2 === 0 : idx % 2 === 1));
  return calculateGameAccuracyFromPlayerMoves(playerMoves, target);
}

/**
 * Format an entire game's analyzed moves into the structured JSON report schema.
 */
export function formatGameAnalysisJsonReport(
  moves: MoveAnalysis[],
  game?: Pick<GameHistoryItem, 'variant' | 'startFen'>
): GameAnalysisJsonReport {
  const startTurn: Color = game?.startFen
    ? game.startFen.split(' ')[1] === 'b'
      ? 'b'
      : 'w'
    : 'w';
  let moveNumber = game?.startFen ? parseInt(game.startFen.split(' ')[5] || '1', 10) || 1 : 1;
  let turn: Color = startTurn;

  const formattedMoves: JsonMoveReportEntry[] = moves.map((m, idx) => {
    const colorName: 'white' | 'black' = turn === 'w' ? 'white' : 'black';
    const epBefore =
      typeof m.expectedPointsBefore === 'number'
        ? clamp01(m.expectedPointsBefore)
        : centipawnsToExpectedPoints(m.evalBefore, turn);
    const epAfter =
      typeof m.expectedPointsAfter === 'number'
        ? clamp01(m.expectedPointsAfter)
        : centipawnsToExpectedPoints(m.evalAfter, turn);
    const epl =
      typeof m.epl === 'number'
        ? Math.max(0, m.epl)
        : Math.max(0, epBefore - epAfter);
    const legalMoveCount = Math.max(1, Math.round(m.legalMoveCount ?? 20));
    const key = m.classification || 'good';
    const badge = buildBadgeToken(key, m.san);

    const reason =
      m.reason && m.reason.trim().length > 0
        ? m.reason.trim()
        : buildOneSentenceReason(key, {
            san: m.san,
            bestMoveSan: m.bestMoveSan,
            variant: game?.variant,
            legalMoveCount,
            stateShift: key === 'great',
            onlyGoodMove: false
          });

    const entry: JsonMoveReportEntry = {
      moveNumber,
      color: colorName,
      san: m.san,
      classification: badge.label,
      badge,
      expectedPointsBefore: round2(epBefore),
      expectedPointsAfter: round2(epAfter),
      epl: round4(epl),
      legalMoveCount,
      reason
    };

    if (turn === 'b') moveNumber += 1;
    turn = turn === 'w' ? 'b' : 'w';
    void idx;
    return entry;
  });

  return { moves: formattedMoves };
}
