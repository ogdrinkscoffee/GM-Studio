/**
 * Calibrated Elo strength model for every engine backend (Stockfish WASM,
 * Fairy-Stockfish WASM, and the built-in TypeScript search fallback).
 *
 * Stockfish's native `UCI_Elo` only covers roughly 1320..3190. For targets
 * below the engine's advertised floor we query MultiPV lines at a shallow
 * depth and choose with an Elo-tuned expected-points softmax + mate-in-1
 * oversight floor. At 2800+ we run at full strength (`UCI_LimitStrength =
 * false`) so "Max / GM" bots are never artificially handicapped.
 */
import type { UciStrength } from './stockfishClient';

export type EloBand = 'beginner' | 'novice' | 'club' | 'expert' | 'master' | 'max';

export interface EloProfile {
  requestedElo: number;
  /** Clamped calibrated Elo (250..3200). */
  targetElo: number;
  band: EloBand;
  /** True for 2800+ (full engine strength, no UCI_LimitStrength). */
  useFullStrength: boolean;
  /** True when native UCI_Elo should be used (1320..2799, above engine floor). */
  useNativeUciElo: boolean;
  /** 0..20 skill level proxy for below-floor / fallback paths. */
  skillLevel: number;
  movetimeMs: number;
  depth?: number;
  /** MultiPV candidates to request for play move selection. */
  multipv: number;
  /** Softmax temperature in expected-point units (0 = deterministic best). */
  temperatureEp: number;
  /** Maximum acceptable expected-point loss for a selectable candidate. */
  maxEpDrop: number;
  /** Probability of converting an available mate in 1 (0..1). */
  mateIn1Accuracy: number;
  /** Weight applied to playstyle bias (in centipawns) when ranking candidates. */
  styleWeight: number;
  /** Nominal expected centipawn noise (diagnostics / TS fallback). */
  noiseCp: number;
}

export interface EloBounds {
  min: number;
  max: number;
}

export const MIN_CALIBRATED_ELO = 250;
export const MAX_CALIBRATED_ELO = 3200;
export const NATIVE_ELO_FLOOR = 1320;
export const FULL_STRENGTH_ELO = 2800;

function lerp(a: number, b: number, t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return a + (b - a) * clamped;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export function clampCalibratedElo(elo: number): number {
  if (!Number.isFinite(elo)) return 1500;
  return Math.round(Math.max(MIN_CALIBRATED_ELO, Math.min(MAX_CALIBRATED_ELO, elo)));
}

/** Clamp a requested Elo to the bounds advertised by an engine during `uci` handshake. */
export function clampUciElo(targetElo: number, bounds: EloBounds): number {
  const min = Number.isFinite(bounds.min) ? bounds.min : NATIVE_ELO_FLOOR;
  const max = Number.isFinite(bounds.max) && bounds.max >= min ? bounds.max : 3190;
  const rounded = Math.round(Number.isFinite(targetElo) ? targetElo : min);
  return Math.round(Math.max(min, Math.min(max, rounded)));
}

export function getEloProfile(requestedElo: number): EloProfile {
  const target = clampCalibratedElo(requestedElo);
  let band: EloBand;
  let skillLevel: number;
  let movetimeMs: number;
  let depth: number | undefined;
  let multipv: number;
  let temperatureEp: number;
  let maxEpDrop: number;
  let mateIn1Accuracy: number;
  let styleWeight: number;
  let noiseCp: number;

  if (target < 500) {
    const t = (target - 250) / 250;
    band = 'beginner';
    skillLevel = 0;
    movetimeMs = Math.round(lerp(100, 140, t));
    depth = 1;
    multipv = Math.round(lerp(8, 8, t));
    temperatureEp = round4(lerp(0.22, 0.16, t));
    maxEpDrop = round4(lerp(0.45, 0.32, t));
    mateIn1Accuracy = round4(lerp(0.35, 0.5, t));
    styleWeight = 0.00024;
    noiseCp = Math.round(lerp(260, 190, t));
  } else if (target < 900) {
    const t = (target - 500) / 400;
    band = 'novice';
    skillLevel = target < 700 ? 1 : 2;
    movetimeMs = Math.round(lerp(140, 170, t));
    depth = target < 700 ? 2 : 3;
    multipv = target < 700 ? 7 : 6;
    temperatureEp = round4(lerp(0.12, 0.07, t));
    maxEpDrop = round4(lerp(0.25, 0.15, t));
    mateIn1Accuracy = round4(lerp(0.55, 0.75, t));
    styleWeight = 0.00028;
    noiseCp = Math.round(lerp(160, 95, t));
  } else if (target < NATIVE_ELO_FLOOR) {
    const t = (target - 900) / (NATIVE_ELO_FLOOR - 900);
    band = 'club';
    skillLevel = Math.round(lerp(3, 5, t));
    movetimeMs = Math.round(lerp(170, 220, t));
    depth = Math.round(lerp(3, 5, t));
    multipv = Math.round(lerp(6, 4, t));
    temperatureEp = round4(lerp(0.055, 0.03, t));
    maxEpDrop = round4(lerp(0.12, 0.07, t));
    mateIn1Accuracy = round4(lerp(0.8, 0.94, t));
    styleWeight = 0.00032;
    noiseCp = Math.round(lerp(85, 45, t));
  } else if (target < 1800) {
    const t = (target - 1320) / 480;
    band = 'club';
    skillLevel = Math.round(lerp(6, 10, t));
    movetimeMs = Math.round(lerp(260, 380, t));
    depth = undefined;
    multipv = target < 1500 ? 5 : 4;
    temperatureEp = round4(lerp(0.022, 0.015, t));
    maxEpDrop = round4(lerp(0.04, 0.028, t));
    mateIn1Accuracy = round4(lerp(0.96, 0.985, t));
    styleWeight = 0.00035;
    noiseCp = Math.round(lerp(38, 24, t));
  } else if (target < 2300) {
    const t = (target - 1800) / 500;
    band = 'expert';
    skillLevel = Math.round(lerp(11, 15, t));
    movetimeMs = Math.round(lerp(400, 520, t));
    depth = undefined;
    multipv = 4;
    temperatureEp = round4(lerp(0.012, 0.008, t));
    maxEpDrop = round4(lerp(0.022, 0.016, t));
    mateIn1Accuracy = round4(lerp(0.99, 0.995, t));
    styleWeight = 0.00032;
    noiseCp = Math.round(lerp(22, 14, t));
  } else if (target < FULL_STRENGTH_ELO) {
    const t = (target - 2300) / 500;
    band = 'master';
    skillLevel = Math.round(lerp(16, 19, t));
    movetimeMs = Math.round(lerp(560, 750, t));
    depth = undefined;
    multipv = 3;
    temperatureEp = round4(lerp(0.006, 0.003, t));
    maxEpDrop = round4(lerp(0.012, 0.007, t));
    mateIn1Accuracy = 0.998;
    styleWeight = 0.00025;
    noiseCp = Math.round(lerp(11, 6, t));
  } else {
    const t = (target - FULL_STRENGTH_ELO) / (MAX_CALIBRATED_ELO - FULL_STRENGTH_ELO);
    band = 'max';
    skillLevel = 20;
    movetimeMs = Math.round(lerp(850, 1200, t));
    depth = undefined;
    multipv = 1;
    temperatureEp = 0.0001;
    maxEpDrop = 0.002;
    mateIn1Accuracy = 1;
    styleWeight = 0.00012;
    noiseCp = 0;
  }

  return {
    requestedElo,
    targetElo: target,
    band,
    useFullStrength: target >= FULL_STRENGTH_ELO,
    useNativeUciElo: target >= NATIVE_ELO_FLOOR && target < FULL_STRENGTH_ELO,
    skillLevel,
    movetimeMs,
    depth,
    multipv,
    temperatureEp: round4(temperatureEp),
    maxEpDrop: round4(maxEpDrop),
    mateIn1Accuracy: round4(mateIn1Accuracy),
    styleWeight,
    noiseCp
  };
}

export interface ResolvedEloStrength {
  profile: EloProfile;
  strength: UciStrength;
  /** True when the selected strength path is native UCI_LimitStrength + UCI_Elo. */
  useUciElo: boolean;
  /** True when target is below the engine's advertised UCI_Elo floor (MultiPV calibration engaged). */
  belowEngineFloor: boolean;
  /** MultiPV count appropriate for this Elo + engine floor + legal move count. */
  multipv: number;
}

/**
 * Resolve the concrete strength settings for an engine whose `uci` handshake
 * advertised `bounds`. If the target lies below the engine floor we refuse to
 * silently clamp strength up, and instead engage MultiPV softmax calibration.
 */
export function resolveEloStrength(
  requestedElo: number,
  bounds?: EloBounds,
  legalMoveCount?: number
): ResolvedEloStrength {
  const profile = getEloProfile(requestedElo);
  const engineMin = bounds && Number.isFinite(bounds.min) ? bounds.min : NATIVE_ELO_FLOOR;
  const engineMax = bounds && Number.isFinite(bounds.max) ? bounds.max : 3190;
  const safeBounds: EloBounds = { min: engineMin, max: Math.max(engineMin, engineMax) };

  const belowFloor = profile.targetElo < engineMin;
  let strength: UciStrength;
  let useUciElo = false;
  let multipv = profile.multipv;

  if (profile.useFullStrength) {
    strength = { kind: 'full' };
    multipv = 1;
  } else if (profile.useNativeUciElo && !belowFloor) {
    const clamped = clampUciElo(profile.targetElo, safeBounds);
    strength = { kind: 'elo', elo: clamped };
    useUciElo = true;
  } else {
    strength = { kind: 'skill', level: profile.skillLevel };
    // Below the engine floor: always MultiPV-calibrate with at least 4 candidates.
    multipv = Math.max(multipv, 4);
  }

  if (!profile.useFullStrength && belowFloor) {
    multipv = Math.max(multipv, 6);
  } else if (profile.targetElo < 2600 && !profile.useFullStrength) {
    multipv = Math.max(multipv, 3);
  } else if (profile.targetElo < 2800) {
    multipv = Math.max(multipv, 2);
  }

  if (typeof legalMoveCount === 'number' && legalMoveCount > 0) {
    multipv = Math.max(1, Math.min(multipv, legalMoveCount));
  }

  return {
    profile,
    strength,
    useUciElo,
    belowEngineFloor: belowFloor,
    multipv
  };
}

/** Small deterministic PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRng(seed?: number, rng?: () => number): () => number {
  if (typeof rng === 'function') return rng;
  if (typeof seed === 'number' && Number.isFinite(seed)) return mulberry32(seed);
  return Math.random;
}

export interface EloMoveCandidate {
  uci: string;
  /** Mover-perspective expected points of the resulting line (0..1). */
  expectedPoints: number;
  /** Positive = mover delivers mate in N, negative = mover gets mated in N. */
  mate?: number;
  /** Optional mover-perspective centipawn score (used when expectedPoints missing). */
  cp?: number;
}

export interface SelectEloCandidateParams {
  candidates: EloMoveCandidate[];
  targetElo: number;
  /** Optional engine bounds; when provided, below-floor calibration stays engaged. */
  bounds?: EloBounds;
  seed?: number;
  rng?: () => number;
  /** Defaults to true. */
  applyMateFloor?: boolean;
}

/**
 * Pure Elo-calibrated candidate selector without playstyle shaping.
 * Lower Elo widens the acceptable expected-point window and raises softmax
 * temperature, producing measurably larger average epLoss than higher Elo.
 */
export function selectEloCalibratedCandidate(params: SelectEloCandidateParams): string | null {
  const { candidates, targetElo, bounds } = params;
  if (!candidates || candidates.length === 0) return null;

  const valid: EloMoveCandidate[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (!c || !c.uci || seen.has(c.uci)) continue;
    if (!Number.isFinite(c.expectedPoints)) continue;
    seen.add(c.uci);
    valid.push(c);
  }
  if (valid.length === 0) return null;

  const resolved = resolveEloStrength(targetElo, bounds, valid.length);
  const profile = resolved.profile;
  const rng = createRng(params.seed, params.rng);
  if (valid.length === 1) return valid[0].uci;

  // Full-strength / Max tier: always take the top line (unless it's not a mating line).
  if (profile.useFullStrength) {
    const best = valid.reduce((a, b) => (b.expectedPoints > a.expectedPoints ? b : a));
    return best.uci;
  }

  // Mate-in-1 oversight floor: calibrated by Elo.
  let pool = valid;
  if (params.applyMateFloor !== false) {
    const mating = valid.filter(c => c.mate === 1);
    if (mating.length > 0) {
      if (rng() < profile.mateIn1Accuracy) {
        const bestMate = mating.reduce((a, b) =>
          (b.expectedPoints > a.expectedPoints ? b : a)
        );
        return bestMate.uci;
      }
      const nonMating = valid.filter(c => c.mate !== 1);
      if (nonMating.length > 0) pool = nonMating;
    }
  }

  const bestEp = Math.max(...pool.map(c => c.expectedPoints));
  let eligible = pool.filter(c => bestEp - c.expectedPoints <= profile.maxEpDrop + 1e-9);
  if (eligible.length === 0) {
    eligible = [pool.reduce((a, b) => (b.expectedPoints > a.expectedPoints ? b : a))];
  }
  if (eligible.length === 1) return eligible[0].uci;

  // Higher bands stay close to best: tiny temperature. Lower bands get genuine spread.
  const temperature = Math.max(profile.temperatureEp, 0.0001);
  const scores = eligible.map(c => c.expectedPoints);
  const maxScore = Math.max(...scores);
  const weights = scores.map(s => Math.exp((s - maxScore) / temperature));
  const total = weights.reduce((acc, w) => acc + w, 0);
  if (!Number.isFinite(total) || total <= 0) {
    return eligible.reduce((a, b) => (b.expectedPoints > a.expectedPoints ? b : a)).uci;
  }
  let roll = rng() * total;
  for (let i = 0; i < eligible.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return eligible[i].uci;
  }
  return eligible[eligible.length - 1].uci;
}
