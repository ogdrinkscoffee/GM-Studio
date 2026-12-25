import { Chess, Move } from 'chess.js';
import { validateUciFen } from '../../engine/engineGuard';

/**
 * Hardened ChessRulesAdapter backed by chess.js with strict FEN/SAN/UCI validation,
 * claimable vs mandatory draw adjudication, and untrusted PGN sanitization.
 */

export const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const MAX_PGN_BYTES = 512 * 1024;
export const MAX_PGN_PLIES = 1000;
export const MAX_PGN_NESTING_DEPTH = 12;
export const MAX_PGN_TAG_LEN = 256;
export const MAX_PGN_COMMENT_LEN = 2000;

export type GameStatus =
  | 'playing'
  | 'checkmate'
  | 'stalemate'
  | 'draw_claimable'
  | 'draw_mandatory';

export type DrawReason =
  | 'threefold_repetition'
  | 'fivefold_repetition'
  | 'fifty_move_rule'
  | 'seventy_five_move_rule'
  | 'insufficient_material'
  | 'stalemate';

export interface AdjudicationResult {
  status: GameStatus;
  winner: 'w' | 'b' | null;
  reason?: DrawReason | 'checkmate';
  claimable: boolean;
}

export interface MoveResult {
  ok: boolean;
  san?: string;
  uci?: string;
  fen?: string;
  captured?: string;
  isCheckmate?: boolean;
  reason?: string;
}

export interface LegalMoveSummary {
  uci: string;
  san: string;
  from: string;
  to: string;
  promotion?: string;
}

function positionKeyFromFen(fen: string): string {
  const parts = fen.split(/\s+/);
  return parts.slice(0, 4).join(' ');
}

function halfmoveClockFromFen(fen: string): number {
  const parts = fen.split(/\s+/);
  const val = Number.parseInt(parts[4] ?? '0', 10);
  return Number.isFinite(val) && val >= 0 ? val : 0;
}

export class ChessRulesAdapter {
  private chess: Chess;
  private positionCounts = new Map<string, number>();

  constructor(initialFen = STARTING_FEN) {
    this.chess = new Chess();
    const res = this.loadFen(initialFen);
    if (!res.ok) {
      throw new Error(res.reason || 'Invalid initial FEN');
    }
  }

  get fen(): string {
    return this.chess.fen();
  }

  get turn(): 'w' | 'b' {
    return this.chess.turn();
  }

  loadFen(fen: string): { ok: boolean; reason?: string } {
    const check = validateUciFen(fen, {
      allowPockets: false,
      minRanks: 8,
      maxRanks: 8,
      minFiles: 8,
      maxFiles: 8
    });
    if (!check.valid) {
      return { ok: false, reason: check.reason };
    }
    try {
      const next = new Chess(fen.trim());
      this.chess = next;
      this.positionCounts.clear();
      this.recordCurrentPosition();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : 'Malformed FEN rejected by rules engine'
      };
    }
  }

  private recordCurrentPosition(): void {
    const key = positionKeyFromFen(this.chess.fen());
    this.positionCounts.set(key, (this.positionCounts.get(key) ?? 0) + 1);
  }

  getRepetitionCount(): number {
    const key = positionKeyFromFen(this.chess.fen());
    return this.positionCounts.get(key) ?? 1;
  }

  listLegalMoves(): LegalMoveSummary[] {
    return this.chess.moves({ verbose: true }).map((m: Move) => ({
      uci: `${m.from}${m.to}${m.promotion ?? ''}`,
      san: m.san,
      from: m.from,
      to: m.to,
      ...(m.promotion ? { promotion: m.promotion } : {})
    }));
  }

  isLegalUci(uci: string): boolean {
    if (typeof uci !== 'string') return false;
    const normalized = uci.trim().toLowerCase();
    return this.listLegalMoves().some(m => m.uci === normalized);
  }

  applyMoveUci(uci: string): MoveResult {
    if (typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][nbrq]?$/i.test(uci.trim())) {
      return { ok: false, reason: `Invalid UCI move token "${String(uci)}"` };
    }
    const clean = uci.trim().toLowerCase();
    const from = clean.slice(0, 2);
    const to = clean.slice(2, 4);
    const promotion = clean.length === 5 ? clean[4] : undefined;

    try {
      const moved = this.chess.move({ from, to, promotion });
      if (!moved) {
        return { ok: false, reason: `Illegal move "${clean}" in current position` };
      }
      this.recordCurrentPosition();
      return {
        ok: true,
        san: moved.san,
        uci: `${moved.from}${moved.to}${moved.promotion ?? ''}`,
        fen: this.chess.fen(),
        captured: moved.captured,
        isCheckmate: this.chess.isCheckmate()
      };
    } catch (err) {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : `Illegal move "${clean}"`
      };
    }
  }

  applyMoveSan(san: string): MoveResult {
    if (typeof san !== 'string' || !san.trim() || /[\r\n\0]/.test(san)) {
      return { ok: false, reason: 'Invalid SAN move token' };
    }
    try {
      const moved = this.chess.move(san.trim());
      if (!moved) {
        return { ok: false, reason: `Illegal SAN move "${san}"` };
      }
      this.recordCurrentPosition();
      return {
        ok: true,
        san: moved.san,
        uci: `${moved.from}${moved.to}${moved.promotion ?? ''}`,
        fen: this.chess.fen(),
        captured: moved.captured,
        isCheckmate: this.chess.isCheckmate()
      };
    } catch (err) {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : `Illegal SAN move "${san}"`
      };
    }
  }

  getAdjudication(): AdjudicationResult {
    if (this.chess.isCheckmate()) {
      const winner = this.chess.turn() === 'w' ? 'b' : 'w';
      return { status: 'checkmate', winner, reason: 'checkmate', claimable: false };
    }
    if (this.chess.isStalemate()) {
      return { status: 'stalemate', winner: null, reason: 'stalemate', claimable: false };
    }
    if (this.chess.isInsufficientMaterial()) {
      return {
        status: 'draw_mandatory',
        winner: null,
        reason: 'insufficient_material',
        claimable: false
      };
    }

    const halfmoves = halfmoveClockFromFen(this.chess.fen());
    if (halfmoves >= 150) {
      return {
        status: 'draw_mandatory',
        winner: null,
        reason: 'seventy_five_move_rule',
        claimable: false
      };
    }

    const reps = this.getRepetitionCount();
    if (reps >= 5) {
      return {
        status: 'draw_mandatory',
        winner: null,
        reason: 'fivefold_repetition',
        claimable: false
      };
    }

    if (halfmoves >= 100) {
      return {
        status: 'draw_claimable',
        winner: null,
        reason: 'fifty_move_rule',
        claimable: true
      };
    }

    if (reps >= 3) {
      return {
        status: 'draw_claimable',
        winner: null,
        reason: 'threefold_repetition',
        claimable: true
      };
    }

    return { status: 'playing', winner: null, claimable: false };
  }

  clone(): ChessRulesAdapter {
    const copy = new ChessRulesAdapter(this.fen);
    copy.positionCounts = new Map(this.positionCounts);
    return copy;
  }
}

/* ------------------------------------------------------------------ */
/*  Untrusted PGN Sanitizer & Bounded Parser                          */
/* ------------------------------------------------------------------ */

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const HTML_SCRIPT_STYLE_RE = /<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;
const HTML_TAG_RE = /<[^>]*>/g;
const DANGEROUS_SCHEME_RE = /\b(?:javascript|vbscript|data)\s*:/gi;

function stripUnsafeMarkup(raw: string): string {
  return raw
    .replace(CONTROL_CHARS_RE, '')
    .replace(HTML_SCRIPT_STYLE_RE, '')
    .replace(HTML_TAG_RE, '')
    .replace(DANGEROUS_SCHEME_RE, '');
}

export function sanitizePgnTagValue(raw: string): string {
  if (typeof raw !== 'string') return '';
  return stripUnsafeMarkup(raw)
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PGN_TAG_LEN);
}

export function sanitizePgnComment(raw: string): string {
  if (typeof raw !== 'string') return '';
  return stripUnsafeMarkup(raw)
    .replace(/\r\n/g, '\n')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PGN_COMMENT_LEN);
}

export interface ParsedUntrustedPgn {
  ok: boolean;
  errorCode?:
    | 'PGN_EMPTY'
    | 'PGN_TOO_LARGE'
    | 'PGN_NESTING_EXCEEDED'
    | 'PGN_UNBALANCED_PAREN'
    | 'PGN_TOO_MANY_PLIES'
    | 'PGN_INVALID_MOVE';
  reason?: string;
  headers?: Record<string, string>;
  sanMoves?: string[];
  comments?: string[];
  nags?: string[];
  startingFen?: string;
}

export function validateAndParseUntrustedPgn(rawPgn: string): ParsedUntrustedPgn {
  if (typeof rawPgn !== 'string' || !rawPgn.trim()) {
    return { ok: false, errorCode: 'PGN_EMPTY', reason: 'PGN input is empty.' };
  }

  const byteLen = new TextEncoder().encode(rawPgn).byteLength;
  if (byteLen > MAX_PGN_BYTES) {
    return {
      ok: false,
      errorCode: 'PGN_TOO_LARGE',
      reason: `PGN size (${byteLen} B) exceeds cap (${MAX_PGN_BYTES} B).`
    };
  }

  // Enforce strict variation nesting depth & capture plain-text comments safely.
  const comments: string[] = [];
  let inBrace = false;
  let currentComment = '';
  let depth = 0;

  for (let i = 0; i < rawPgn.length; i += 1) {
    const ch = rawPgn[i];
    if (inBrace) {
      if (ch === '}') {
        inBrace = false;
        const clean = sanitizePgnComment(currentComment);
        if (clean) comments.push(clean);
        currentComment = '';
      } else {
        currentComment += ch;
      }
      continue;
    }
    if (ch === '{') {
      inBrace = true;
      currentComment = '';
    } else if (ch === '(') {
      depth += 1;
      if (depth > MAX_PGN_NESTING_DEPTH) {
        return {
          ok: false,
          errorCode: 'PGN_NESTING_EXCEEDED',
          reason: `Variation nesting depth exceeds maximum (${MAX_PGN_NESTING_DEPTH}).`
        };
      }
    } else if (ch === ')') {
      depth -= 1;
      if (depth < 0) {
        return {
          ok: false,
          errorCode: 'PGN_UNBALANCED_PAREN',
          reason: 'Unbalanced closing parenthesis in PGN.'
        };
      }
    }
  }
  if (depth !== 0) {
    return {
      ok: false,
      errorCode: 'PGN_UNBALANCED_PAREN',
      reason: 'Unclosed variation parenthesis in PGN.'
    };
  }

  // Extract & sanitize headers line by line.
  const headers: Record<string, string> = {};
  const lines = rawPgn.split(/\r?\n/);
  const bodyLines: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    const headerMatch = /^\[([A-Za-z0-9_]+)\s+"((?:\\.|[^"\\])*)"\]$/.exec(trimmed);
    if (headerMatch) {
      const key = headerMatch[1].slice(0, 64);
      const rawVal = headerMatch[2].replace(/\\"/g, '"').replace(/\\\\/g, '\\');
      headers[key] = sanitizePgnTagValue(rawVal);
    } else if (trimmed.length > 0) {
      bodyLines.push(trimmed);
    }
  }

  const nags = Array.from(bodyLines.join(' ').matchAll(/\$([1-9]\d{0,2})/g))
    .map(m => {
      const n = Number.parseInt(m[1], 10);
      return n >= 1 && n <= 255 ? `$${n}` : null;
    })
    .filter((v): v is string => v !== null);

  // Strip comments, nested variations, move numbers, NAGs, and game results for strict mainline legality verification.
  let mainline = bodyLines.join(' ').replace(/\{[^}]*\}/g, ' ');
  while (/\([^()]*\)/.test(mainline)) {
    mainline = mainline.replace(/\([^()]*\)/g, ' ');
  }
  mainline = mainline
    .replace(/\$\d+/g, ' ')
    .replace(/\b(?:1-0|0-1|1\/2-1\/2|\*)\b/g, ' ')
    .replace(/\d+\.+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const startFen = headers.FEN && headers.SetUp === '1' ? headers.FEN : STARTING_FEN;
  const verifier = new ChessRulesAdapter();
  const loadRes = verifier.loadFen(startFen);
  if (!loadRes.ok) {
    return { ok: false, errorCode: 'PGN_INVALID_MOVE', reason: loadRes.reason };
  }

  const tokens = mainline ? mainline.split(' ') : [];
  if (tokens.length > MAX_PGN_PLIES) {
    return {
      ok: false,
      errorCode: 'PGN_TOO_MANY_PLIES',
      reason: `PGN ply count (${tokens.length}) exceeds cap (${MAX_PGN_PLIES}).`
    };
  }

  const sanMoves: string[] = [];
  for (const token of tokens) {
    const res = verifier.applyMoveSan(token);
    if (!res.ok || !res.san) {
      return {
        ok: false,
        errorCode: 'PGN_INVALID_MOVE',
        reason: `Invalid or illegal SAN move "${token}" at ply ${sanMoves.length + 1}.`
      };
    }
    sanMoves.push(res.san);
  }

  return {
    ok: true,
    headers,
    sanMoves,
    comments,
    nags,
    startingFen: startFen
  };
}
