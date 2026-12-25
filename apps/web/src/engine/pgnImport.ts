import { GameHistoryItem, MoveAnalysis, PieceColor, VariantId } from '../types/chess';
import {
  PgnMoveNode,
  PgnWarning,
  STANDARD_START_FEN,
  parsePgnTree,
  serializePgnTree
} from './pgnTree';
import { replayVariantHistory } from './variantReplay';
import { resolveVariantGameOverResult } from './variantReplay';

/** A pasted PGN parsed into what the archive and Game Review need (before engine analysis). */
export interface ParsedPgn {
  headers: Record<string, string>;
  white: string;
  black: string;
  whiteElo: number;
  blackElo: number;
  result: GameHistoryItem['result'];
  reason: GameHistoryItem['reason'];
  date: string;
  timeControl: string;
  variant: VariantId;
  startFen?: string;
  pgn: string;
  moves: MoveAnalysis[];
  tree: PgnMoveNode[];
  warnings: PgnWarning[];
}

export interface ParsePgnOptions {
  /** Enable importing `[SetUp "1"]` / `[FEN ...]` and variant PGNs (e.g. Crazyhouse, Chess960). */
  allowCustomStartAndVariants?: boolean;
}

export type ParsePgnResult =
  | { ok: true; game: ParsedPgn }
  | { ok: false; error: string; warnings?: PgnWarning[] };

const RESULTS: GameHistoryItem['result'][] = ['1-0', '0-1', '1/2-1/2', '*'];

export const MAX_PGN_BYTES = 512 * 1024;
export const MAX_PGN_PLIES = 1000;
export const MAX_PGN_COMMENT_CHARS = 2000;

/**
 * Strip HTML/markup tags and control characters from PGN comments so imported text
 * is strictly plain text everywhere it is displayed or exported.
 */
export function sanitizePgnComment(raw: string): string {
  if (!raw) return '';
  const withoutControls = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  const withoutTags = withoutControls.replace(/<[^>]*>/g, '');
  const collapsed = withoutTags.replace(/\s+/g, ' ').trim();
  return collapsed.length > MAX_PGN_COMMENT_CHARS
    ? collapsed.slice(0, MAX_PGN_COMMENT_CHARS)
    : collapsed;
}

function formatDate(raw: string | undefined): string {
  const m = raw?.match(/^(\d{4})[.\-/](\d{2})[.\-/](\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return new Date().toISOString().split('T')[0];
}

/** "600+5" → "Rapid 10+5"; "-" or missing → "Imported". */
export function formatTimeControl(raw: string | undefined): string {
  const m = raw?.trim().match(/^(\d+)(?:\+(\d+))?$/);
  if (!m) return 'Imported';
  const baseSec = Number(m[1]);
  const incSec = Number(m[2] || 0);
  const expected = baseSec + 40 * incSec;
  const label = expected < 180 ? 'Bullet' : expected < 480 ? 'Blitz' : expected < 1500 ? 'Rapid' : 'Classical';
  const minutes = baseSec % 60 === 0 ? String(baseSec / 60) : (baseSec / 60).toFixed(1).replace(/\.0$/, '');
  return `${label} ${minutes}+${incSec}`;
}

function inferReason(
  termination: string | undefined,
  variant: VariantId,
  startFen: string,
  moves: MoveAnalysis[],
  result: GameHistoryItem['result']
): GameHistoryItem['reason'] {
  const snap = replayVariantHistory(startFen, variant, moves, moves.length);
  const board = snap.chess;
  const over = resolveVariantGameOverResult(board, variant, {
    whiteChecks: snap.whiteChecks,
    blackChecks: snap.blackChecks
  });
  const t = (termination || '').toLowerCase();
  if (board.isCheckmate() || t.includes('checkmate')) return 'checkmate';
  if (over && variant !== 'standard') return 'variant_goal';
  if (t.includes('time')) return 'timeout';
  if (t.includes('resign')) return 'resignation';
  if (t.includes('abandon')) return 'abandoned';
  if (t.includes('repetition') || board.isThreefoldRepetition()) return 'repetition';
  if (t.includes('stalemate') || board.isStalemate()) return 'stalemate';
  if (result === '1/2-1/2') return board.isDraw() ? 'stalemate' : 'repetition';
  if (result === '*') return 'abandoned';
  return 'resignation';
}

export function parsePgn(text: string, options: ParsePgnOptions = {}): ParsePgnResult {
  if (!text || !text.trim()) {
    return { ok: false, error: 'Paste a PGN first.' };
  }
  const byteLength = new TextEncoder().encode(text).byteLength;
  if (byteLength > MAX_PGN_BYTES) {
    return {
      ok: false,
      error: `PGN is too large (${Math.round(byteLength / 1024)} KB). Maximum allowed size is ${Math.round(MAX_PGN_BYTES / 1024)} KB.`
    };
  }

  const doc = parsePgnTree(text);
  const headers = doc.headers;

  if (!options.allowCustomStartAndVariants) {
    if (headers.SetUp === '1' || headers.FEN) {
      return {
        ok: false,
        error: 'Games from a custom start position (e.g. Chess960) can’t be imported yet — standard chess only.',
        warnings: doc.warnings
      };
    }
    const variantHeader = (headers.Variant || '').toLowerCase();
    if (variantHeader && variantHeader !== 'standard' && variantHeader !== 'chess') {
      return {
        ok: false,
        error: `“${headers.Variant}” games can’t be imported yet — standard chess only.`,
        warnings: doc.warnings
      };
    }
  }

  if (doc.moves.length === 0) {
    const firstErr = doc.warnings.find(w => w.code === 'illegal_move');
    return {
      ok: false,
      error: firstErr
        ? `That PGN couldn't be read (${firstErr.message}). Check for illegal or mistyped moves.`
        : 'That PGN has no moves.',
      warnings: doc.warnings
    };
  }

  if (doc.moves.length > MAX_PGN_PLIES) {
    return {
      ok: false,
      error: `PGN has ${doc.moves.length} plies, exceeding the safe limit of ${MAX_PGN_PLIES} plies.`,
      warnings: doc.warnings
    };
  }

  const moves: MoveAnalysis[] = doc.moves.map(m => {
    const cleanComment = m.comment ? sanitizePgnComment(m.comment) : '';
    return {
      san: m.san,
      from: m.from,
      to: m.to,
      ...(m.promotion ? { promotion: m.promotion } : {}),
      classification: 'good',
      evalBefore: 0,
      evalAfter: 0,
      ...(cleanComment ? { coachExplanation: cleanComment } : {})
    };
  });

  const snap = replayVariantHistory(doc.startFen, doc.variant, moves, moves.length);
  const endResult = resolveVariantGameOverResult(snap.chess, doc.variant, {
    whiteChecks: snap.whiteChecks,
    blackChecks: snap.blackChecks
  });

  let result: GameHistoryItem['result'] = RESULTS.includes(doc.result) ? doc.result : '*';
  if (result === '*' && endResult) result = endResult;

  const hasCustomFen = doc.startFen !== STANDARD_START_FEN || Boolean(headers.FEN);

  return {
    ok: true,
    game: {
      headers,
      white: headers.White && headers.White !== '?' ? headers.White : 'White',
      black: headers.Black && headers.Black !== '?' ? headers.Black : 'Black',
      whiteElo: parseInt(headers.WhiteElo || '', 10) || 0,
      blackElo: parseInt(headers.BlackElo || '', 10) || 0,
      result,
      reason: inferReason(headers.Termination, doc.variant, doc.startFen, moves, result),
      date: formatDate(headers.UTCDate || headers.Date),
      timeControl: formatTimeControl(headers.TimeControl),
      variant: doc.variant,
      ...(hasCustomFen ? { startFen: doc.startFen } : {}),
      pgn: serializePgnTree({
        headers: doc.headers,
        startFen: doc.startFen,
        variant: doc.variant,
        variantRaw: doc.variantRaw,
        result,
        notes: doc.notes,
        moves: doc.moves
      }),
      moves,
      tree: doc.moves,
      warnings: doc.warnings
    }
  };
}

/** Guess which side the user played from the PGN player names. */
export function guessPlayerColor(game: ParsedPgn, username: string): PieceColor {
  const me = username.trim().toLowerCase();
  if (me && game.black.toLowerCase() === me) return 'b';
  return 'w';
}

export function buildImportedGame(
  game: ParsedPgn,
  playerColor: PieceColor,
  analyzedMoves: MoveAnalysis[],
  accuracy: { white: number; black: number }
): GameHistoryItem {
  const isWhite = playerColor === 'w';
  return {
    id: `import-${Date.now()}`,
    date: game.date,
    variant: game.variant || 'standard',
    playerColor,
    opponentName: isWhite ? game.black : game.white,
    opponentElo: isWhite ? game.blackElo : game.whiteElo,
    timeControl: game.timeControl,
    result: game.result,
    reason: game.reason,
    movesCount: analyzedMoves.length,
    pgn: game.pgn,
    ...(game.startFen ? { startFen: game.startFen } : {}),
    accuracyWhite: accuracy.white,
    accuracyBlack: accuracy.black,
    playerAccuracy: isWhite ? accuracy.white : accuracy.black,
    blundersCount: analyzedMoves.filter(m => m.classification === 'blunder').length,
    analyzedMoves
  };
}

