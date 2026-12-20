import { CustomBoardSquare, PieceColor, PieceType } from '../types/chess';
import type { CustomBoardMoveTarget } from '../components/ChessBoard';

/**
 * Independent, pure Solo Chess rules engine.
 *
 * Rules (Chess.com Solo Chess):
 *  - Single player, capture-only. Every move must capture another piece using
 *    standard capture geometry (pawns capture diagonally forward 1).
 *  - Every piece may capture at most twice. After the 1st capture it has 1
 *    capture left (still active/white). After the 2nd it is exhausted (0 left),
 *    rendered dark/black and locked, but it can STILL be captured.
 *  - If a King is on the board, no piece may ever capture it and the puzzle is
 *    solved only when the King is the last piece standing. The King itself also
 *    has a 2-capture budget.
 *  - Pawn captures onto rank 8 promote deterministically to a Queen while
 *    preserving the decremented capture budget.
 */

export type SoloChessTier = 'Beginner' | 'Easy' | 'Medium' | 'Hard' | 'Expert' | 'Master';
export type SoloChessPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type SoloCapturesRemaining = 0 | 1 | 2;

export interface SoloChessPiece {
  type: SoloChessPieceType;
  capturesRemaining: SoloCapturesRemaining;
}

export type SoloChessGrid = (SoloChessPiece | null)[][];

export interface SoloChessPuzzle {
  id: string;
  title: string;
  difficulty: SoloChessTier;
  hint: string;
  /** Compact list of pieces on an 8x8 board (rank 1..8, file a..h). */
  pieces: Array<{ square: string; type: SoloChessPieceType }>;
  seed?: number;
}

export interface SoloChessMove {
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  pieceType: SoloChessPieceType;
  capturedType: SoloChessPieceType;
  promotion?: SoloChessPieceType;
  san: string;
}

export type SoloChessStatus = 'playing' | 'solved' | 'stuck';

export interface SoloChessState {
  puzzleId: string;
  hasKing: boolean;
  grid: SoloChessGrid;
  initialGrid: SoloChessGrid;
  history: SoloChessMove[];
  undoStack: SoloChessGrid[];
  status: SoloChessStatus;
  /** True when the current branch cannot be won even though legal moves exist. */
  branchUnsolvable: boolean;
}

export const SOLO_CHESS_SOLVED_STORAGE_KEY = 'gm_chess_solo_solved_v1';
export const SOLO_CHESS_STATS_STORAGE_KEY = 'gm_chess_solo_stats_v1';
export const SOLO_CHESS_PROGRESS_STORAGE_KEY = 'gm_chess_solo_progress_v2';

export const SOLO_TIERS: SoloChessTier[] = ['Beginner', 'Easy', 'Medium', 'Hard', 'Expert', 'Master'];

export function coordsToSoloSquare(row: number, col: number): string {
  return `${String.fromCharCode(97 + col)}${8 - row}`;
}

export function soloSquareToCoords(square: string): { row: number; col: number } {
  const col = square.charCodeAt(0) - 97;
  const rank = parseInt(square.slice(1), 10);
  return { row: 8 - rank, col };
}

export function cloneSoloGrid(grid: SoloChessGrid): SoloChessGrid {
  return grid.map(row => row.map(cell => (cell ? { ...cell } : null)));
}

export function createEmptySoloGrid(): SoloChessGrid {
  return Array.from({ length: 8 }, () => Array<SoloChessPiece | null>(8).fill(null));
}

/** Build a grid from a Solo Chess puzzle or from an FEN-like piece list. */
export function soloGridFromPieces(
  pieces: Array<{ square: string; type: SoloChessPieceType }>
): SoloChessGrid {
  const grid = createEmptySoloGrid();
  for (const item of pieces) {
    const { row, col } = soloSquareToCoords(item.square);
    if (row < 0 || row > 7 || col < 0 || col > 7) continue;
    grid[row][col] = { type: item.type, capturesRemaining: 2 };
  }
  return grid;
}

export function soloGridHasKing(grid: SoloChessGrid): boolean {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (grid[r][c]?.type === 'k') return true;
    }
  }
  return false;
}

export function countSoloPieces(grid: SoloChessGrid): number {
  let count = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (grid[r][c]) count += 1;
    }
  }
  return count;
}

/** Hash/canonical key for memoization: sorted square + piece type + capturesRemaining. */
export function soloGridKey(grid: SoloChessGrid): string {
  const parts: string[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = grid[r][c];
      if (p) parts.push(`${r}${c}${p.type}${p.capturesRemaining}`);
    }
  }
  return parts.join('|');
}

/** Total captures still available across all pieces. */
export function totalRemainingCaptures(grid: SoloChessGrid): number {
  let total = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = grid[r][c];
      if (p) total += p.capturesRemaining;
    }
  }
  return total;
}

function findKing(grid: SoloChessGrid): { row: number; col: number; piece: SoloChessPiece } | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = grid[r][c];
      if (p?.type === 'k') return { row: r, col: c, piece: p };
    }
  }
  return null;
}

/** Capture-only legal moves. Quiet moves are never generated. */
export function getSoloLegalMoves(grid: SoloChessGrid): SoloChessMove[] {
  const moves: SoloChessMove[] = [];

  const pushCapture = (
    fromRow: number,
    fromCol: number,
    toRow: number,
    toCol: number,
    piece: SoloChessPiece
  ): boolean => {
    if (toRow < 0 || toRow >= 8 || toCol < 0 || toCol >= 8) return false;
    const target = grid[toRow][toCol];
    if (!target) return false; // capture-only: empty squares are never targets
    if (target.type === 'k') return true; // Kings block rays but can never be captured
    const promotes = piece.type === 'p' && toRow === 0;
    const promotion: SoloChessPieceType | undefined = promotes ? 'q' : undefined;
    const destination = coordsToSoloSquare(toRow, toCol);
    const san = `${piece.type === 'p' ? coordsToSoloSquare(fromRow, fromCol)[0] : piece.type.toUpperCase()}x${destination}${promotes ? '=Q' : ''}`;
    moves.push({
      fromRow,
      fromCol,
      toRow,
      toCol,
      pieceType: piece.type,
      capturedType: target.type,
      ...(promotion ? { promotion } : {}),
      san
    });
    return true;
  };

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = grid[r][c];
      if (!piece || piece.capturesRemaining <= 0) continue; // exhausted pieces are locked

      if (piece.type === 'p') {
        for (const dc of [-1, 1]) {
          pushCapture(r, c, r - 1, c + dc, piece);
        }
      } else if (piece.type === 'n') {
        for (const [dr, dc] of [
          [-2, -1], [-2, 1], [-1, -2], [-1, 2],
          [1, -2], [1, 2], [2, -1], [2, 1]
        ]) {
          pushCapture(r, c, r + dr, c + dc, piece);
        }
      } else if (piece.type === 'k') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            pushCapture(r, c, r + dr, c + dc, piece);
          }
        }
      } else {
        const dirs: [number, number][] = [];
        if (piece.type === 'r' || piece.type === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
        if (piece.type === 'b' || piece.type === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            const occ = grid[nr][nc];
            if (occ) {
              // Kings are invulnerable but still block sliding rays.
              pushCapture(r, c, nr, nc, piece);
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      }
    }
  }

  return moves;
}

export function applySoloMoveToGrid(grid: SoloChessGrid, move: SoloChessMove): SoloChessGrid {
  const next = cloneSoloGrid(grid);
  const moving = next[move.fromRow]?.[move.fromCol];
  if (!moving) return next;
  next[move.fromRow][move.fromCol] = null;
  const promotedType = moving.type === 'p' && move.toRow === 0 ? (move.promotion || 'q') : moving.type;
  next[move.toRow][move.toCol] = {
    type: promotedType,
    capturesRemaining: Math.max(0, moving.capturesRemaining - 1) as SoloCapturesRemaining
  };
  return next;
}

/** Win/dead-end evaluation for a grid. */
export function evaluateSoloStatus(grid: SoloChessGrid, hasKing = soloGridHasKing(grid)): SoloChessStatus {
  const remaining = countSoloPieces(grid);
  if (remaining <= 1) {
    if (remaining === 0) return 'stuck';
    if (!hasKing) return 'solved';
    // With a King in the puzzle, only the King itself may be the final survivor.
    const sole = findKing(grid);
    return sole ? 'solved' : 'stuck';
  }

  const king = hasKing ? findKing(grid) : null;
  if (hasKing && !king) return 'stuck';
  // An exhausted King can never capture the final non-king piece, and no piece can capture the King.
  if (king && king.piece.capturesRemaining <= 0) return 'stuck';
  // Every remaining piece except one must be captured; each capture needs one remaining budget.
  if (totalRemainingCaptures(grid) < remaining - 1) return 'stuck';
  if (getSoloLegalMoves(grid).length === 0) return 'stuck';
  return 'playing';
}

export function createSoloChessState(
  puzzle: SoloChessPuzzle,
  options?: { branchUnsolvable?: boolean }
): SoloChessState {
  const grid = soloGridFromPieces(puzzle.pieces);
  const hasKing = soloGridHasKing(grid);
  return {
    puzzleId: puzzle.id,
    hasKing,
    grid,
    initialGrid: cloneSoloGrid(grid),
    history: [],
    undoStack: [],
    status: evaluateSoloStatus(grid, hasKing),
    branchUnsolvable: Boolean(options?.branchUnsolvable)
  };
}

export function createSoloStateFromGrid(
  grid: SoloChessGrid,
  hasKing = soloGridHasKing(grid),
  puzzleId = 'custom'
): SoloChessState {
  return {
    puzzleId,
    hasKing,
    grid: cloneSoloGrid(grid),
    initialGrid: cloneSoloGrid(grid),
    history: [],
    undoStack: [],
    status: evaluateSoloStatus(grid, hasKing),
    branchUnsolvable: false
  };
}

export function executeSoloChessMove(state: SoloChessState, move: SoloChessMove): SoloChessState {
  const legal = getSoloLegalMoves(state.grid);
  const matched = legal.find(
    m =>
      m.fromRow === move.fromRow &&
      m.fromCol === move.fromCol &&
      m.toRow === move.toRow &&
      m.toCol === move.toCol
  );
  if (!matched) return state; // illegal moves are rejected without mutating state

  const nextGrid = applySoloMoveToGrid(state.grid, matched);
  const status = evaluateSoloStatus(nextGrid, state.hasKing);
  return {
    ...state,
    grid: nextGrid,
    history: [...state.history, matched],
    undoStack: [...state.undoStack, cloneSoloGrid(state.grid)],
    status,
    branchUnsolvable: false
  };
}

export function undoSoloChessMove(state: SoloChessState): SoloChessState {
  if (state.undoStack.length === 0) return state;
  const prevGrid = state.undoStack[state.undoStack.length - 1];
  return {
    ...state,
    grid: cloneSoloGrid(prevGrid),
    history: state.history.slice(0, -1),
    undoStack: state.undoStack.slice(0, -1),
    status: evaluateSoloStatus(prevGrid, state.hasKing),
    branchUnsolvable: false
  };
}

export function resetSoloChessState(state: SoloChessState): SoloChessState {
  return {
    ...state,
    grid: cloneSoloGrid(state.initialGrid),
    history: [],
    undoStack: [],
    status: evaluateSoloStatus(state.initialGrid, state.hasKing),
    branchUnsolvable: false
  };
}

/** Rebuild a state at a specific history length (used by the solver-driven playback). */
export function soloStateAtHistoryLength(state: SoloChessState, length: number): SoloChessState {
  let next: SoloChessState = resetSoloChessState(state);
  const limit = Math.max(0, Math.min(state.history.length, length));
  for (let i = 0; i < limit; i++) {
    next = executeSoloChessMove(next, state.history[i]);
  }
  return next;
}

export function soloMovesToCustomTargets(moves: SoloChessMove[]): CustomBoardMoveTarget[] {
  return moves.map(m => ({
    fromRow: m.fromRow,
    fromCol: m.fromCol,
    toRow: m.toRow,
    toCol: m.toCol
  }));
}

export interface SoloBoardRenderModel {
  boardGrid: (CustomBoardSquare | null)[][];
  badgesGrid: (string | null)[][];
  exhaustedGrid: boolean[][];
  activeGrid: boolean[][];
}

/**
 * Convert a Solo grid to ChessBoard's custom-grid format.
 * Active pieces (1-2 captures left) render as White; exhausted pieces (0 left)
 * flip to Black/dark locked styling while staying capturable.
 */
export function soloGridToBoardSquares(grid: SoloChessGrid): SoloBoardRenderModel {
  const boardGrid: (CustomBoardSquare | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  const badgesGrid: (string | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  const exhaustedGrid: boolean[][] = Array.from({ length: 8 }, () => Array(8).fill(false));
  const activeGrid: boolean[][] = Array.from({ length: 8 }, () => Array(8).fill(false));

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = grid[r][c];
      if (!p) continue;
      const exhausted = p.capturesRemaining <= 0;
      activeGrid[r][c] = !exhausted;
      exhaustedGrid[r][c] = exhausted;
      boardGrid[r][c] = {
        type: p.type as PieceType,
        color: (exhausted ? 'b' : 'w') as PieceColor
      };
      // 2 captures left = clean default look; 1 = amber badge; 0 = lock badge.
      badgesGrid[r][c] = p.capturesRemaining === 2 ? null : String(p.capturesRemaining);
    }
  }
  return { boardGrid, badgesGrid, exhaustedGrid, activeGrid };
}

/** Human-readable rule-summary line for a puzzle (keys off King presence). */
export function describeSoloPuzzle(puzzle: Pick<SoloChessPuzzle, 'pieces'>): string {
  const hasKing = puzzle.pieces.some(p => p.type === 'k');
  const count = puzzle.pieces.length;
  if (hasKing) {
    return `${count} pieces · Capture everything and leave the King last standing.`;
  }
  return `${count} pieces · Every move captures; each piece may capture twice.`;
}

export function loadSolvedSoloPuzzleIds(): string[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SOLO_CHESS_SOLVED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(v => typeof v === 'string') : [];
  } catch (err) {
    console.warn('[SoloChess] Could not read solved puzzle ids; starting fresh.', err);
    return [];
  }
}

export function saveSolvedSoloPuzzleIds(ids: string[]): { ok: boolean; error?: string } {
  if (typeof localStorage === 'undefined') return { ok: false, error: 'localStorage unavailable' };
  try {
    localStorage.setItem(SOLO_CHESS_SOLVED_STORAGE_KEY, JSON.stringify(Array.from(new Set(ids))));
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[SoloChess] Could not save solved puzzle ids.', err);
    return { ok: false, error: message };
  }
}

export interface SoloChessStats {
  generatedSolved: number;
  currentStreak: number;
  bestStreak: number;
  solvedByTier: Record<SoloChessTier, number>;
}

const DEFAULT_SOLO_STATS: SoloChessStats = {
  generatedSolved: 0,
  currentStreak: 0,
  bestStreak: 0,
  solvedByTier: {
    Beginner: 0,
    Easy: 0,
    Medium: 0,
    Hard: 0,
    Expert: 0,
    Master: 0
  }
};

export function loadSoloChessStats(): SoloChessStats {
  if (typeof localStorage === 'undefined') {
    return { ...DEFAULT_SOLO_STATS, solvedByTier: { ...DEFAULT_SOLO_STATS.solvedByTier } };
  }
  try {
    const raw = localStorage.getItem(SOLO_CHESS_STATS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_SOLO_STATS, solvedByTier: { ...DEFAULT_SOLO_STATS.solvedByTier } };
    }
    const parsed = JSON.parse(raw) as Partial<SoloChessStats>;
    return {
      generatedSolved: typeof parsed.generatedSolved === 'number' ? parsed.generatedSolved : 0,
      currentStreak: typeof parsed.currentStreak === 'number' ? parsed.currentStreak : 0,
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
      solvedByTier: {
        Beginner: parsed.solvedByTier?.Beginner ?? 0,
        Easy: parsed.solvedByTier?.Easy ?? 0,
        Medium: parsed.solvedByTier?.Medium ?? 0,
        Hard: parsed.solvedByTier?.Hard ?? 0,
        Expert: parsed.solvedByTier?.Expert ?? 0,
        Master: parsed.solvedByTier?.Master ?? 0
      }
    };
  } catch (err) {
    console.warn('[SoloChess] Malformed stats entry; using defaults.', err);
    return { ...DEFAULT_SOLO_STATS, solvedByTier: { ...DEFAULT_SOLO_STATS.solvedByTier } };
  }
}

export function saveSoloChessStats(stats: SoloChessStats): { ok: boolean; error?: string } {
  if (typeof localStorage === 'undefined') return { ok: false, error: 'localStorage unavailable' };
  try {
    localStorage.setItem(SOLO_CHESS_STATS_STORAGE_KEY, JSON.stringify(stats));
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[SoloChess] Could not save stats.', err);
    return { ok: false, error: message };
  }
}
