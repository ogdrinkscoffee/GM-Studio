import { Chess } from 'chess.js';

export type AutomaticDrawReason =
  | 'stalemate'
  | 'insufficient_material'
  | 'fivefold_repetition'
  | 'seventyfive_move';

export type ClaimableDrawReason = 'threefold_repetition' | 'fifty_move';

export interface DrawEvaluation {
  isAutomaticDraw: boolean;
  isClaimableDraw: boolean;
  automaticReason: AutomaticDrawReason | null;
  claimableReasons: ClaimableDrawReason[];
  repetitionCount: number;
  halfmoveClock: number;
}

/**
 * Canonical position key matching FIDE repetition rules:
 * piece placement + side to move + castling rights + en-passant target.
 */
export function positionRepetitionKey(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  return parts.slice(0, 4).join(' ');
}

function readHalfmoveClock(fen: string): number {
  const parts = fen.trim().split(/\s+/);
  const parsed = Number.parseInt(parts[4] ?? '0', 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

/**
 * Count how many times the current position appeared in a sequence of FENs
 * (including the current position at the end).
 */
export function countPositionRepetitions(chess: Chess): number {
  const currentKey = positionRepetitionKey(chess.fen());
  const history = chess.history({ verbose: true });
  if (history.length === 0) return 1;

  // Replay from initial/setup position using before/after FEN snapshots emitted by chess.js.
  let count = 0;
  const seenKeys: string[] = [];
  if (history[0]?.before) {
    seenKeys.push(positionRepetitionKey(history[0].before));
  }
  for (const mv of history) {
    if (mv.after) seenKeys.push(positionRepetitionKey(mv.after));
  }
  for (const k of seenKeys) {
    if (k === currentKey) count += 1;
  }
  return Math.max(1, count);
}

/**
 * Evaluate FIDE draw conditions (Q23):
 * - Automatic mandatory draws: stalemate, insufficient material, 5-fold repetition, 75-move rule.
 * - Claimable player draws: 3-fold repetition, 50-move rule.
 */
export function evaluateDrawState(chess: Chess): DrawEvaluation {
  const halfmoveClock = readHalfmoveClock(chess.fen());
  const repetitionCount = countPositionRepetitions(chess);

  let automaticReason: AutomaticDrawReason | null = null;
  if (chess.isStalemate()) {
    automaticReason = 'stalemate';
  } else if (chess.isInsufficientMaterial()) {
    automaticReason = 'insufficient_material';
  } else if (repetitionCount >= 5) {
    automaticReason = 'fivefold_repetition';
  } else if (halfmoveClock >= 150) {
    automaticReason = 'seventyfive_move';
  }

  const claimableReasons: ClaimableDrawReason[] = [];
  if (repetitionCount >= 3) {
    claimableReasons.push('threefold_repetition');
  }
  if (halfmoveClock >= 100) {
    claimableReasons.push('fifty_move');
  }

  return {
    isAutomaticDraw: automaticReason !== null,
    isClaimableDraw: claimableReasons.length > 0 && automaticReason === null,
    automaticReason,
    claimableReasons,
    repetitionCount,
    halfmoveClock
  };
}
