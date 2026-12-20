import { Chess, PieceSymbol, Square } from 'chess.js';
import {
  CustomBoardSquare,
  CustomVariantConfig,
  MoveAnalysis,
  PieceColor,
  PieceType,
  VariantId
} from '../types/chess';
import {
  GameOverResult,
  MATE_SCORE_BASE,
  clampCentipawns,
  evaluateBoard
} from './chessEngine';
import {
  CustomGameState,
  CustomMove,
  cloneCustomGrid,
  coordsToSquare,
  createCustomGameState,
  evaluateCustomBoard,
  executeCustomMove,
  getAllLegalMoves,
  variantToCustomConfig
} from './customVariantEngine';
import { CHESS_VARIANTS, checkKingOfTheHillWin, checkRacingKingsWin } from './variants';

export interface CrazyhousePockets {
  w: PieceSymbol[];
  b: PieceSymbol[];
}

export interface ParsedDropMove {
  piece: Exclude<PieceSymbol, 'k'>;
  to: Square;
  san: string;
  uci: string;
}

const VALID_DROP_PIECES = new Set(['p', 'n', 'b', 'r', 'q']);

export function isCrazyhouseDropNotation(input: string): boolean {
  return /^[PNBRQpnbrq]?@[a-h][1-8][+#]?$/.test(input.trim());
}

export function parseCrazyhouseDropNotation(input: string): ParsedDropMove | null {
  const cleaned = input.trim().replace(/[+#]$/, '');
  const match = /^([PNBRQpnbrq]?)@([a-h][1-8])$/.exec(cleaned);
  if (!match) return null;
  const rawPiece = (match[1] || 'p').toLowerCase();
  if (!VALID_DROP_PIECES.has(rawPiece)) return null;
  const piece = rawPiece as Exclude<PieceSymbol, 'k'>;
  const to = match[2] as Square;
  const pieceUpper = piece.toUpperCase();
  return {
    piece,
    to,
    san: piece === 'p' ? `P@${to}` : `${pieceUpper}@${to}`,
    uci: `${pieceUpper}@${to}`
  };
}

export function loadChessLenient(fen?: string): Chess {
  if (!fen) return new Chess();
  try {
    return new Chess(fen);
  } catch {
    return new Chess(fen, { skipValidation: true });
  }
}

export function removeOnePocketPiece(
  pockets: CrazyhousePockets,
  color: PieceColor,
  piece: PieceSymbol
): CrazyhousePockets {
  const nextW = [...pockets.w];
  const nextB = [...pockets.b];
  const arr = color === 'w' ? nextW : nextB;
  const idx = arr.indexOf(piece);
  if (idx >= 0) arr.splice(idx, 1);
  return { w: nextW, b: nextB };
}

export function addPocketPiece(
  pockets: CrazyhousePockets,
  color: PieceColor,
  piece: PieceSymbol
): CrazyhousePockets {
  if (piece === 'k') return pockets;
  const nextW = [...pockets.w];
  const nextB = [...pockets.b];
  if (color === 'w') nextW.push(piece);
  else nextB.push(piece);
  return { w: nextW, b: nextB };
}

/**
 * Apply a single Crazyhouse @ drop to a Chess board and flip turn/fullmove counters cleanly.
 */
export function applyCrazyhouseDropToChess(
  board: Chess,
  dropInput: string,
  pockets?: CrazyhousePockets
): { chess: Chess; pockets: CrazyhousePockets; san: string; to: Square; piece: Exclude<PieceSymbol, 'k'> } | null {
  const parsed = parseCrazyhouseDropNotation(dropInput);
  if (!parsed) return null;
  const rank = parsed.to[1];
  if (parsed.piece === 'p' && (rank === '1' || rank === '8')) return null;

  const next = loadChessLenient(board.fen());
  if (next.get(parsed.to)) return null;

  const turn = next.turn();
  next.put({ type: parsed.piece, color: turn }, parsed.to);

  const parts = next.fen().split(' ');
  parts[1] = turn === 'w' ? 'b' : 'w';
  parts[3] = '-';
  const half = parseInt(parts[4] || '0', 10);
  parts[4] = String(Number.isFinite(half) ? half + 1 : 1);
  if (turn === 'b') {
    const full = parseInt(parts[5] || '1', 10);
    parts[5] = String(Number.isFinite(full) ? full + 1 : 2);
  }

  const updated = loadChessLenient(parts.join(' '));
  const nextPockets = pockets ? removeOnePocketPiece(pockets, turn, parsed.piece) : { w: [], b: [] };
  return {
    chess: updated,
    pockets: nextPockets,
    san: parsed.san,
    to: parsed.to,
    piece: parsed.piece
  };
}

/** Format an 8x8 Chess + pockets into Fairy-Stockfish Crazyhouse FEN with `[...]` pocket field. */
export function crazyhouseToFairyFen(chess: Chess, pockets: CrazyhousePockets): string {
  const parts = chess.fen().split(' ');
  const whitePocket = pockets.w.map(p => p.toUpperCase()).join('');
  const blackPocket = pockets.b.map(p => p.toLowerCase()).join('');
  parts[0] = `${parts[0]}[${whitePocket}${blackPocket}]`;
  return parts.join(' ');
}

export interface VariantReplaySnapshot {
  chess: Chess;
  pockets: CrazyhousePockets;
  lastMove: { from: Square; to: Square } | null;
  whiteChecks: number;
  blackChecks: number;
}

/**
 * Reconstruct an 8x8 game (including Crazyhouse drops & variant starting FENs) up to `targetPly`.
 */
export function replayVariantHistory(
  startFen: string | undefined,
  variant: VariantId,
  moves: Pick<MoveAnalysis, 'san' | 'from' | 'to' | 'promotion'>[],
  targetPly: number
): VariantReplaySnapshot {
  const defFen = startFen || CHESS_VARIANTS.find(v => v.id === variant)?.startFen;
  let chess = loadChessLenient(defFen);
  let pockets: CrazyhousePockets = { w: [], b: [] };
  let lastMove: { from: Square; to: Square } | null = null;
  let whiteChecks = 0;
  let blackChecks = 0;

  const limit = Math.max(0, Math.min(targetPly, moves.length));
  for (let i = 0; i < limit; i++) {
    const item = moves[i];
    const dropSpec = isCrazyhouseDropNotation(item.san)
      ? item.san
      : isCrazyhouseDropNotation(`${item.from}@${item.to}`)
        ? `${item.from}@${item.to}`
        : null;

    if (dropSpec) {
      const dropped = applyCrazyhouseDropToChess(chess, dropSpec, pockets);
      if (!dropped) break;
      const mover = chess.turn();
      chess = dropped.chess;
      pockets = dropped.pockets;
      lastMove = { from: dropped.to, to: dropped.to };
      if (variant === 'three_check' && chess.inCheck()) {
        if (mover === 'w') whiteChecks++;
        else blackChecks++;
      }
      continue;
    }

    const mover = chess.turn();
    try {
      let played;
      try {
        played = chess.move(item.san);
      } catch {
        played = chess.move({
          from: item.from as Square,
          to: item.to as Square,
          promotion: item.promotion as PieceSymbol | undefined
        });
      }
      if (played) {
        if (variant === 'crazyhouse' && played.captured) {
          pockets = addPocketPiece(pockets, mover, played.captured);
        }
        if (variant === 'three_check' && chess.inCheck()) {
          if (mover === 'w') whiteChecks++;
          else blackChecks++;
        }
        lastMove = { from: played.from, to: played.to };
      }
    } catch {
      // Fallback for non-standard moves when replaying variant histories
      break;
    }
  }

  return { chess, pockets, lastMove, whiteChecks, blackChecks };
}

/**
 * Parse either algebraic square ("e4", "j8") or legacy "row,col" string ("6,4") into board coordinates.
 */
export function parseSquareOrCoords(
  value: string | undefined,
  height: number,
  width: number
): { row: number; col: number } | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (trimmed.includes(',')) {
    const [rStr, cStr] = trimmed.split(',');
    const row = parseInt(rStr, 10);
    const col = parseInt(cStr, 10);
    if (Number.isInteger(row) && Number.isInteger(col) && row >= 0 && row < height && col >= 0 && col < width) {
      return { row, col };
    }
    return null;
  }
  const match = /^([a-lA-L])(\d{1,2})$/.exec(trimmed);
  if (!match) return null;
  const col = match[1].toLowerCase().charCodeAt(0) - 97;
  const rank = parseInt(match[2], 10);
  const row = height - rank;
  if (row >= 0 && row < height && col >= 0 && col < width) {
    return { row, col };
  }
  return null;
}

/**
 * Match a recorded move (MoveAnalysis or CustomMove) against legal moves in a CustomGameState.
 * Supports algebraic coords ("e2"->"e4"), legacy "row,col" coords, and SAN matching.
 */
export function matchCustomMove(
  state: CustomGameState,
  item:
    | CustomMove
    | Pick<MoveAnalysis, 'san' | 'from' | 'to' | 'promotion'>
): CustomMove | null {
  const legal = getAllLegalMoves(state);
  if (legal.length === 0) return null;

  if ('fromRow' in item && typeof item.fromRow === 'number') {
    const exact = legal.find(
      m =>
        m.fromRow === item.fromRow &&
        m.fromCol === item.fromCol &&
        m.toRow === item.toRow &&
        m.toCol === item.toCol &&
        (!item.promotion || m.promotion === item.promotion)
    );
    if (exact) return exact;
  }

  const height = state.grid.length;
  const width = state.grid[0]?.length || 8;
  const fromStr = 'from' in item ? item.from : undefined;
  const toStr = 'to' in item ? item.to : undefined;
  const promo = 'promotion' in item ? item.promotion : undefined;
  const san = item.san;

  const fromCoords = parseSquareOrCoords(fromStr, height, width);
  const toCoords = parseSquareOrCoords(toStr, height, width);

  if (fromCoords && toCoords) {
    const byCoords = legal.find(
      m =>
        m.fromRow === fromCoords.row &&
        m.fromCol === fromCoords.col &&
        m.toRow === toCoords.row &&
        m.toCol === toCoords.col &&
        (!promo || m.promotion === promo)
    );
    if (byCoords) return byCoords;

    // Fallback without strict promotion filter
    const looseCoords = legal.find(
      m =>
        m.fromRow === fromCoords.row &&
        m.fromCol === fromCoords.col &&
        m.toRow === toCoords.row &&
        m.toCol === toCoords.col
    );
    if (looseCoords) return looseCoords;
  }

  if (san) {
    const cleanSan = san.replace(/[+#]$/, '');
    const bySan = legal.find(m => m.san.replace(/[+#]$/, '') === cleanSan);
    if (bySan) return bySan;
  }

  return null;
}

/**
 * Reconstruct a CustomGameState at any ply `0..moves.length` from a starting config and recorded moves.
 * Handles both live `CustomMove[]` history and saved `MoveAnalysis[]` (with algebraic OR legacy "row,col" coords).
 */
export function replayCustomHistory(
  startConfig: CustomVariantConfig | undefined,
  variant: VariantId,
  moves: (CustomMove | Pick<MoveAnalysis, 'san' | 'from' | 'to' | 'promotion'>)[],
  targetPly: number
): CustomGameState {
  const baseConfig = startConfig
    ? { ...startConfig, grid: cloneCustomGrid(startConfig.grid) }
    : variantToCustomConfig(variant);
  let state = createCustomGameState(baseConfig, 'w');
  const limit = Math.max(0, Math.min(targetPly, moves.length));

  for (let i = 0; i < limit; i++) {
    const matched = matchCustomMove(state, moves[i]);
    if (!matched) break;
    state = executeCustomMove(state, matched);
  }
  return state;
}

// ---------------------------------------------------------------------------
// Fairy-Stockfish FEN <-> CustomGameState bridges
// ---------------------------------------------------------------------------

function mapPieceToFairyChar(piece: CustomBoardSquare, variant: VariantId): string {
  let ch: string = piece.type;
  if (variant === 'chaturanga' || variant === 'shatranj') {
    if (piece.type === 'e') ch = 'b';
    else if (piece.type === 'f') ch = 'q';
  } else if (variant === 'amazon_chess') {
    if (piece.type === 'z') ch = 'a';
  } else if (variant === 'janus') {
    if (piece.type === 'a') ch = 'j';
  } else if (variant === 'grasshopper_chess') {
    if (piece.type === 'x') ch = 'g';
  } else if (variant === 'makruk') {
    if (piece.type === 'f') ch = 'm';
    else if (piece.type === 'e') ch = 's';
  }
  if (ch.startsWith('+')) {
    const letter = piece.color === 'w' ? ch[1].toUpperCase() : ch[1].toLowerCase();
    return `+${letter}`;
  }
  return piece.color === 'w' ? ch.toUpperCase() : ch.toLowerCase();
}

export function customGameStateToFairyFen(state: CustomGameState, variant: VariantId): string {
  const height = state.grid.length;
  const width = state.grid[0]?.length || 8;
  const ranks: string[] = [];

  for (let r = 0; r < height; r++) {
    let rowStr = '';
    let empty = 0;
    for (let c = 0; c < width; c++) {
      const sq = state.grid[r][c];
      if (!sq) {
        empty++;
      } else {
        if (empty > 0) {
          rowStr += String(empty);
          empty = 0;
        }
        rowStr += mapPieceToFairyChar(sq, variant);
      }
    }
    if (empty > 0) rowStr += String(empty);
    ranks.push(rowStr);
  }

  let castling = '-';
  if (state.config.rules.castling && state.castlingRights) {
    let cStr = '';
    if (state.castlingRights.wK) cStr += 'K';
    if (state.castlingRights.wQ) cStr += 'Q';
    if (state.castlingRights.bK) cStr += 'k';
    if (state.castlingRights.bQ) cStr += 'q';
    if (cStr) castling = cStr;
  }

  const ep = state.enPassantTarget
    ? coordsToSquare(state.enPassantTarget.row, state.enPassantTarget.col, height)
    : '-';

  const basePlacement = `${ranks.join('/')} ${state.turn} ${castling} ${ep}`;
  if (variant === 'three_check') {
    const wRem = Math.max(0, 3 - state.whiteChecks);
    const bRem = Math.max(0, 3 - state.blackChecks);
    return `${basePlacement} ${wRem}+${bRem} 0 ${state.moveNumber}`;
  }
  return `${basePlacement} 0 ${state.moveNumber}`;
}

function mapFairyPromoToCustomType(promo: string | undefined, variant: VariantId): PieceType | undefined {
  if (!promo) return undefined;
  const low = promo.toLowerCase() as PieceType;
  if (variant === 'chaturanga' || variant === 'shatranj') {
    if (low === 'q') return 'f';
    if (low === 'b') return 'e';
  }
  if (variant === 'amazon_chess' && low === 'a') return 'z';
  if (variant === 'janus' && low === 'j') return 'a';
  if (variant === 'grasshopper_chess' && low === 'g') return 'x';
  if (variant === 'makruk') {
    if (low === 'm') return 'f';
    if (low === 's') return 'e';
  }
  return low;
}

export function fairyUciToCustomMove(
  state: CustomGameState,
  uci: string,
  variant: VariantId
): CustomMove | null {
  const clean = uci.trim();
  const height = state.grid.length;
  const width = state.grid[0]?.length || 8;
  const legal = getAllLegalMoves(state);

  // Drop notation: e.g. P@e4, +R@d5
  const dropMatch = /^(\+?[a-zA-Z])@([a-l])(\d{1,2})$/.exec(clean);
  if (dropMatch) {
    const droppedType = mapFairyPromoToCustomType(dropMatch[1], variant);
    const to = parseSquareOrCoords(`${dropMatch[2]}${dropMatch[3]}`, height, width);
    if (!droppedType || !to) return null;
    return legal.find(lm => lm.dropPiece === droppedType && lm.toRow === to.row && lm.toCol === to.col) ?? null;
  }

  const m = /^([a-l])(\d{1,2})([a-l])(\d{1,2})(\+?[a-z])?$/.exec(clean);
  if (!m) return null;

  const from = parseSquareOrCoords(`${m[1]}${m[2]}`, height, width);
  const to = parseSquareOrCoords(`${m[3]}${m[4]}`, height, width);
  if (!from || !to) return null;

  const promo = mapFairyPromoToCustomType(m[5], variant);

  const direct = legal.find(
    lm =>
      lm.fromRow === from.row &&
      lm.fromCol === from.col &&
      lm.toRow === to.row &&
      lm.toCol === to.col &&
      (!promo || lm.promotion === promo)
  );
  if (direct) return direct;

  // Handle UCI castling representations (e1h1 -> O-O on Chess960 / FSF if applicable)
  if (state.config.rules.castling && width === 8 && from.col === 4 && from.row === to.row) {
    if (to.col === 7 || to.col === 6) {
      const kCastle = legal.find(lm => lm.fromRow === from.row && lm.fromCol === from.col && lm.isCastle === 'k');
      if (kCastle) return kCastle;
    }
    if (to.col === 0 || to.col === 2) {
      const qCastle = legal.find(lm => lm.fromRow === from.row && lm.fromCol === from.col && lm.isCastle === 'q');
      if (qCastle) return qCastle;
    }
  }

  return (
    legal.find(
      lm => lm.fromRow === from.row && lm.fromCol === from.col && lm.toRow === to.row && lm.toCol === to.col
    ) ?? null
  );
}

/**
 * Convert a CustomMove into UCI string compatible with Fairy-Stockfish.
 */
export function customMoveToFairyUci(move: CustomMove, height: number, variant: VariantId): string {
  const toSq = coordsToSquare(move.toRow, move.toCol, height);
  if (move.dropPiece) {
    const label = move.dropPiece.startsWith('+')
      ? `+${move.dropPiece[1].toUpperCase()}`
      : move.dropPiece.toUpperCase();
    return `${label}@${toSq}`;
  }
  const fromSq = coordsToSquare(move.fromRow, move.fromCol, height);
  let promo = move.promotion ? String(move.promotion) : '';
  if (promo && (variant === 'chaturanga' || variant === 'shatranj')) {
    if (promo === 'f') promo = 'q';
    else if (promo === 'e') promo = 'b';
  } else if (promo && variant === 'amazon_chess' && promo === 'z') {
    promo = 'a';
  } else if (promo && variant === 'janus' && promo === 'a') {
    promo = 'j';
  } else if (promo && variant === 'grasshopper_chess' && promo === 'x') {
    promo = 'g';
  } else if (promo && variant === 'makruk') {
    if (promo === 'f') promo = 'm';
    else if (promo === 'e') promo = 's';
  }
  return `${fromSq}${toSq}${promo}`;
}

const CRAZYHOUSE_POCKET_BONUS: Record<PieceSymbol, number> = {
  p: 85,
  n: 260,
  b: 270,
  r: 410,
  q: 760,
  k: 0
};

/**
 * Determine completed-game PGN result ('1-0' | '0-1' | '1/2-1/2') for an 8x8 board + variant state, or null.
 */
export function resolveVariantGameOverResult(
  chess: Chess,
  variant: VariantId = 'standard',
  extra?: { whiteChecks?: number; blackChecks?: number }
): GameOverResult | null {
  if (variant === 'king_of_the_hill') {
    const w = checkKingOfTheHillWin(chess);
    if (w) return w === 'w' ? '1-0' : '0-1';
  }
  if (variant === 'racing_kings') {
    const w = checkRacingKingsWin(chess);
    if (w) return w === 'w' ? '1-0' : '0-1';
  }
  if (variant === 'three_check') {
    if ((extra?.whiteChecks ?? 0) >= 3) return '1-0';
    if ((extra?.blackChecks ?? 0) >= 3) return '0-1';
  }
  if (variant === 'atomic') {
    let hasWhiteKing = false;
    let hasBlackKing = false;
    for (const row of chess.board()) {
      for (const sq of row) {
        if (sq?.type === 'k') {
          if (sq.color === 'w') hasWhiteKing = true;
          else hasBlackKing = true;
        }
      }
    }
    if (!hasWhiteKing && hasBlackKing) return '0-1';
    if (!hasBlackKing && hasWhiteKing) return '1-0';
  }
  if (variant === 'horde') {
    let whitePieces = 0;
    for (const row of chess.board()) {
      for (const sq of row) {
        if (sq?.color === 'w') whitePieces++;
      }
    }
    if (whitePieces === 0) return '0-1';
  }
  if (variant === 'antichess' || variant === 'giveaway') {
    let wCount = 0;
    let bCount = 0;
    for (const row of chess.board()) {
      for (const sq of row) {
        if (sq?.color === 'w') wCount++;
        else if (sq?.color === 'b') bCount++;
      }
    }
    if (wCount === 0) return '1-0';
    if (bCount === 0) return '0-1';
    if (chess.moves().length === 0) {
      return chess.turn() === 'w' ? '1-0' : '0-1';
    }
    return null;
  }
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? '0-1' : '1-0';
  }
  if (chess.isDraw()) {
    return '1/2-1/2';
  }
  return null;
}

/**
 * Lightweight static White-perspective evaluation that respects variant rules (never uses standard eval on Antichess/Racing Kings/Atomic/Horde).
 */
export function quickVariantStaticEval(
  chess: Chess,
  variant: VariantId = 'standard',
  extra?: { pockets?: CrazyhousePockets; whiteChecks?: number; blackChecks?: number }
): number {
  const result = resolveVariantGameOverResult(chess, variant, extra);
  if (result === '1-0') return MATE_SCORE_BASE;
  if (result === '0-1') return -MATE_SCORE_BASE;
  if (result === '1/2-1/2') return 0;

  if (
    variant === 'antichess' ||
    variant === 'giveaway' ||
    variant === 'racing_kings' ||
    variant === 'horde' ||
    variant === 'atomic'
  ) {
    const baseCfg = variantToCustomConfig(variant);
    const grid = chess.board().map(row =>
      row.map(sq => (sq ? { type: sq.type as PieceType, color: sq.color as PieceColor } : null))
    );
    const customScore = evaluateCustomBoard(grid, baseCfg.rules, {
      winner: null,
      whiteChecks: extra?.whiteChecks ?? 0,
      blackChecks: extra?.blackChecks ?? 0,
      turn: chess.turn()
    });
    return clampCentipawns(customScore);
  }

  let score = evaluateBoard(chess);
  if (variant === 'crazyhouse' && extra?.pockets) {
    for (const p of extra.pockets.w) score += CRAZYHOUSE_POCKET_BONUS[p] ?? 0;
    for (const p of extra.pockets.b) score -= CRAZYHOUSE_POCKET_BONUS[p] ?? 0;
  }
  if (variant === 'three_check') {
    const wc = extra?.whiteChecks ?? 0;
    const bc = extra?.blackChecks ?? 0;
    score += (wc - bc) * 240;
    if (wc === 2) score += 160;
    if (bc === 2) score -= 160;
  }
  if (variant === 'king_of_the_hill') {
    const center = new Set(['d4', 'e4', 'd5', 'e5']);
    for (const row of chess.board()) {
      for (const sq of row) {
        if (sq?.type === 'k' && center.has(sq.square)) {
          score += sq.color === 'w' ? 500 : -500;
        }
      }
    }
  }
  return clampCentipawns(score);
}
