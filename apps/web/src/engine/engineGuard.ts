/**
 * Shared UCI engine guardrails, resource scaling, MultiPV clamping,
 * adaptive review budgets, and typed worker error contracts.
 */

export const DEFAULT_ANALYSIS_MULTIPV = 3;
export const MAX_ANALYSIS_MULTIPV = 5;
export const MIN_ANALYSIS_MULTIPV = 1;

export interface EngineHashOptions {
  lowBattery?: boolean;
  isMobile?: boolean;
}

/**
 * Dynamic Hash sizing (Q09):
 * - 16 MB on battery-saver / low-battery mode
 * - 64 MB on mobile viewports
 * - 128 MB on desktop viewports
 */
export function computeEngineHashMb(options: EngineHashOptions = {}): number {
  if (options.lowBattery) return 16;
  if (options.isMobile) return 64;
  return 128;
}

/**
 * Dynamic Fairy-Stockfish Hash sizing (keeps mobile/battery footprints conservative).
 */
export function computeFairyHashMb(options: EngineHashOptions = {}): number {
  if (options.lowBattery) return 16;
  if (options.isMobile) return 32;
  return 64;
}

/**
 * Infer default mobile/battery context safely when running in a browser.
 */
export function detectRuntimeEngineOptions(): EngineHashOptions {
  const isMobile =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 900px)').matches;
  return {
    isMobile,
    lowBattery: false
  };
}

/**
 * Clamp user/UI MultiPV for live analysis & review (Q28: default 3, max 5).
 * Note: below-floor bot calibration uses `resolveEloStrength` directly.
 */
export function clampAnalysisMultiPv(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_ANALYSIS_MULTIPV;
  }
  return Math.max(MIN_ANALYSIS_MULTIPV, Math.min(MAX_ANALYSIS_MULTIPV, Math.round(value)));
}

export interface AdaptiveReviewBudget {
  tier: 'battery' | 'mobile' | 'desktop';
  movetimeMs: number;
  depth: number;
  multipv: number;
}

/**
 * Adaptive per-ply review budget (Q26): faster on battery/mobile, deeper on desktop.
 */
export function computeAdaptiveReviewBudget(options: {
  isMobile?: boolean;
  lowBattery?: boolean;
  deviceMemoryGb?: number;
} = {}): AdaptiveReviewBudget {
  if (options.lowBattery || (typeof options.deviceMemoryGb === 'number' && options.deviceMemoryGb <= 2)) {
    return { tier: 'battery', movetimeMs: 140, depth: 8, multipv: 2 };
  }
  if (options.isMobile) {
    return { tier: 'mobile', movetimeMs: 220, depth: 10, multipv: DEFAULT_ANALYSIS_MULTIPV };
  }
  return { tier: 'desktop', movetimeMs: 380, depth: 13, multipv: DEFAULT_ANALYSIS_MULTIPV };
}

export interface UciValidationOptions {
  allowPockets?: boolean;
  minRanks?: number;
  maxRanks?: number;
  minFiles?: number;
  maxFiles?: number;
  allowDrops?: boolean;
}

export interface UciValidationResult {
  valid: boolean;
  reason?: string;
}

const CONTROL_CHAR_RE = /[\r\n\0]/;
const STANDARD_UCI_MOVE_RE = /^[a-h][1-8][a-h][1-8][nbrq]?$/i;
const FAIRY_UCI_MOVE_RE = /^(?:[a-j](?:10|[1-9])[a-j](?:10|[1-9])[a-z]?|[pnbrqafcegm]@[a-j](?:10|[1-9]))$/i;
const STANDARD_PIECE_RE = /^[pnbrqkPNBRQK]$/;
const FAIRY_PIECE_RE = /^[a-zA-Z]$/;

export function validateUciFen(fen: string, options: UciValidationOptions = {}): UciValidationResult {
  if (typeof fen !== 'string') {
    return { valid: false, reason: 'FEN must be a string' };
  }
  const trimmed = fen.trim();
  if (!trimmed) {
    return { valid: false, reason: 'FEN cannot be empty' };
  }
  if (CONTROL_CHAR_RE.test(trimmed)) {
    return { valid: false, reason: 'FEN contains illegal control characters' };
  }
  if (trimmed.length > 256) {
    return { valid: false, reason: 'FEN exceeds maximum safe length' };
  }

  const parts = trimmed.split(/\s+/);
  if (parts.length < 4 || parts.length > 6) {
    return { valid: false, reason: `FEN must have 4 to 6 fields (got ${parts.length})` };
  }

  const allowPockets = options.allowPockets === true;
  const minRanks = options.minRanks ?? 8;
  const maxRanks = options.maxRanks ?? 8;
  const minFiles = options.minFiles ?? 8;
  const maxFiles = options.maxFiles ?? 8;

  let placement = parts[0];
  if (allowPockets) {
    // Strip optional Crazyhouse pocket bracket suffix e.g. [...].
    placement = placement.replace(/\[[a-zA-Z0-9]*\]$/, '');
  }

  const ranks = placement.split('/');
  if (ranks.length < minRanks || ranks.length > maxRanks) {
    return { valid: false, reason: `FEN rank count ${ranks.length} outside allowed [${minRanks}, ${maxRanks}]` };
  }

  let expectedWidth = -1;
  let whiteKings = 0;
  let blackKings = 0;
  const pieceRe = allowPockets ? FAIRY_PIECE_RE : STANDARD_PIECE_RE;

  for (const rank of ranks) {
    if (!rank) return { valid: false, reason: 'FEN contains an empty rank segment' };
    let width = 0;
    let i = 0;
    while (i < rank.length) {
      const ch = rank[i];
      if (ch >= '0' && ch <= '9') {
        // Support multi-digit empty file runs (e.g. '10' on 10x8 / 10x10 boards).
        let digits = ch;
        while (i + 1 < rank.length && rank[i + 1] >= '0' && rank[i + 1] <= '9') {
          i += 1;
          digits += rank[i];
        }
        const n = Number(digits);
        if (!Number.isInteger(n) || n < 1 || n > maxFiles) {
          return { valid: false, reason: `Invalid empty square count "${digits}" in FEN` };
        }
        width += n;
      } else if (ch === '~' && allowPockets) {
        // Promoted piece marker in Crazyhouse/Fairy-Stockfish FENs.
        if (i === 0) return { valid: false, reason: 'Unexpected promoted marker in FEN' };
      } else if (pieceRe.test(ch)) {
        if (ch === 'K') whiteKings += 1;
        if (ch === 'k') blackKings += 1;
        width += 1;
      } else {
        return { valid: false, reason: `Invalid piece character "${ch}" in FEN` };
      }
      i += 1;
    }

    if (width < minFiles || width > maxFiles) {
      return { valid: false, reason: `FEN rank width ${width} outside allowed [${minFiles}, ${maxFiles}]` };
    }
    if (expectedWidth === -1) expectedWidth = width;
    else if (width !== expectedWidth) {
      return { valid: false, reason: `Inconsistent FEN rank widths (${expectedWidth} vs ${width})` };
    }
  }

  // Standard chess always requires exactly one king per side.
  if (!allowPockets && (whiteKings !== 1 || blackKings !== 1)) {
    return { valid: false, reason: `Standard FEN requires 1 white and 1 black king (got W=${whiteKings}, B=${blackKings})` };
  }

  const turn = parts[1];
  if (turn !== 'w' && turn !== 'b') {
    return { valid: false, reason: `Invalid active color "${turn}" in FEN` };
  }

  const castling = parts[2];
  if (!/^(?:-|[KQkqA-Ha-h]{1,8})$/.test(castling)) {
    return { valid: false, reason: `Invalid castling rights "${castling}" in FEN` };
  }

  const ep = parts[3];
  const epRe = allowPockets ? /^(?:-|[a-j](?:10|[1-9]))$/ : /^(?:-|[a-h][36])$/;
  if (!epRe.test(ep)) {
    return { valid: false, reason: `Invalid en-passant square "${ep}" in FEN` };
  }

  if (parts[4] !== undefined && !/^\d+$/.test(parts[4])) {
    return { valid: false, reason: `Invalid halfmove clock "${parts[4]}" in FEN` };
  }
  if (parts[5] !== undefined && !/^[1-9]\d*$/.test(parts[5])) {
    return { valid: false, reason: `Invalid fullmove number "${parts[5]}" in FEN` };
  }

  return { valid: true };
}

export function validateUciMoveToken(move: string, options: UciValidationOptions = {}): boolean {
  if (typeof move !== 'string' || !move || CONTROL_CHAR_RE.test(move)) return false;
  const trimmed = move.trim();
  if (options.allowDrops || options.allowPockets) {
    return FAIRY_UCI_MOVE_RE.test(trimmed);
  }
  return STANDARD_UCI_MOVE_RE.test(trimmed);
}

export function validateUciCommandInput(
  fen: string,
  moves?: string[],
  options: UciValidationOptions = {}
): UciValidationResult {
  const fenRes = validateUciFen(fen, options);
  if (!fenRes.valid) return fenRes;
  if (moves !== undefined) {
    if (!Array.isArray(moves)) {
      return { valid: false, reason: 'Moves list must be an array' };
    }
    if (moves.length > 1000) {
      return { valid: false, reason: 'Move history exceeds maximum safe length (1000 plies)' };
    }
    for (const mv of moves) {
      if (!validateUciMoveToken(mv, options)) {
        return { valid: false, reason: `Invalid UCI move token "${String(mv)}"` };
      }
    }
  }
  return { valid: true };
}

/**
 * Detect fatal engine stderr/stdout lines (Q25) so crashes/invalid commands are trapped immediately.
 */
export function isCriticalEngineLine(line: string): boolean {
  if (!line) return false;
  const upper = line.toUpperCase();
  return (
    upper.includes('INFO STRING CRITICAL ERROR') ||
    upper.includes('FATAL ERROR') ||
    upper.includes('ASSERTION FAILED') ||
    upper.includes('RUNTIMEERROR: ABORT') ||
    upper.includes('MEMORY ACCESS OUT OF BOUNDS')
  );
}

export type EngineWorkerErrorCode =
  | 'WORKER_UNAVAILABLE'
  | 'WORKER_COOLDOWN'
  | 'WORKER_CRASHED'
  | 'WORKER_TIMEOUT'
  | 'WORKER_ERROR'
  | 'INVALID_UCI_INPUT'
  | 'CRITICAL_ENGINE_ERROR';

export class EngineWorkerError extends Error {
  public readonly lane: string;
  public readonly code: EngineWorkerErrorCode;
  public readonly retryable: boolean;

  constructor(
    lane: string,
    code: EngineWorkerErrorCode,
    message: string,
    retryable = true
  ) {
    super(message);
    this.name = 'EngineWorkerError';
    this.lane = lane;
    this.code = code;
    this.retryable = retryable;
  }
}

export function isEngineWorkerError(err: unknown): err is EngineWorkerError {
  return err instanceof EngineWorkerError;
}
