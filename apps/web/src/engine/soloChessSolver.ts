import {
  SoloChessGrid,
  SoloChessMove,
  SoloChessState,
  applySoloMoveToGrid,
  countSoloPieces,
  evaluateSoloStatus,
  getSoloLegalMoves,
  soloGridHasKing,
  soloGridKey,
  totalRemainingCaptures
} from './soloChessEngine';

/**
 * Exact backtracking DFS solver for Solo Chess with memoized failed states.
 *
 * Pruning:
 *  - Total remaining capture budget must cover (pieces - 1) captures.
 *  - If a King is present it must survive, so it needs >= 1 capture remaining
 *    whenever more than one piece is on the board.
 *  - Failed states are memoized by canonical key (square -> type + budget).
 */

export interface SoloSolveResult {
  solvable: boolean;
  solution: SoloChessMove[];
  nodesVisited: number;
  truncated: boolean;
}

export interface SoloSolveOptions {
  maxNodes?: number;
  /** Optional memo shared across repeated checks (e.g. dead-end probing). */
  memo?: Set<string>;
}

const DEFAULT_MAX_NODES = 250_000;

function findKingBudget(grid: SoloChessGrid): number | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = grid[r][c];
      if (p?.type === 'k') return p.capturesRemaining;
    }
  }
  return null;
}

function isTerminalSolved(grid: SoloChessGrid, hasKing: boolean): boolean {
  return evaluateSoloStatus(grid, hasKing) === 'solved';
}

function orderMoves(grid: SoloChessGrid, moves: SoloChessMove[]): SoloChessMove[] {
  // Prefer captures that consume exhausted/low-budget victims first, and keep
  // the King's captures for the end.
  return [...moves].sort((a, b) => {
    const aTarget = grid[a.toRow][a.toCol]?.capturesRemaining ?? 0;
    const bTarget = grid[b.toRow][b.toCol]?.capturesRemaining ?? 0;
    const aMover = a.pieceType === 'k' ? 1 : 0;
    const bMover = b.pieceType === 'k' ? 1 : 0;
    if (aMover !== bMover) return aMover - bMover;
    return aTarget - bTarget;
  });
}

export function solveSoloChess(
  input: SoloChessState | SoloChessGrid,
  hasKingArg?: boolean,
  options?: SoloSolveOptions
): SoloSolveResult {
  const isState = !Array.isArray(input);
  const grid: SoloChessGrid = isState ? (input as SoloChessState).grid : (input as SoloChessGrid);
  const hasKing = hasKingArg ?? (isState ? (input as SoloChessState).hasKing : soloGridHasKing(grid));
  const maxNodes = options?.maxNodes ?? DEFAULT_MAX_NODES;
  const failed = options?.memo ?? new Set<string>();
  let nodesVisited = 0;
  let truncated = false;

  const dfs = (cur: SoloChessGrid): SoloChessMove[] | null => {
    nodesVisited += 1;
    if (nodesVisited > maxNodes) {
      truncated = true;
      return null;
    }

    const pieces = countSoloPieces(cur);
    if (pieces <= 1) {
      return isTerminalSolved(cur, hasKing) ? [] : null;
    }

    const status = evaluateSoloStatus(cur, hasKing);
    if (status === 'stuck') return null;

    if (totalRemainingCaptures(cur) < pieces - 1) return null;
    if (hasKing) {
      const kingBudget = findKingBudget(cur);
      if (kingBudget === null || kingBudget <= 0) return null;
    }

    const key = `${hasKing ? 'K' : 'N'}|${soloGridKey(cur)}`;
    if (failed.has(key)) return null;

    const legal = orderMoves(cur, getSoloLegalMoves(cur));
    for (const move of legal) {
      const next = applySoloMoveToGrid(cur, move);
      const rest = dfs(next);
      if (rest !== null) return [move, ...rest];
      if (truncated) break;
    }

    failed.add(key);
    return null;
  };

  if (isTerminalSolved(grid, hasKing)) {
    return { solvable: true, solution: [], nodesVisited, truncated: false };
  }
  const solution = dfs(grid);
  return {
    solvable: solution !== null,
    solution: solution ?? [],
    nodesVisited,
    truncated
  };
}

export function isSoloSolvable(grid: SoloChessGrid, hasKing?: boolean, maxNodes?: number): boolean {
  return solveSoloChess(grid, hasKing, { maxNodes }).solvable;
}

/** Returns a guaranteed-winning next capture from the current position, or null. */
export function getSoloWinningMove(state: SoloChessState, maxNodes?: number): SoloChessMove | null {
  if (state.status !== 'playing') return null;
  const res = solveSoloChess(state, state.hasKing, { maxNodes });
  return res.solvable && res.solution.length > 0 ? res.solution[0] : null;
}

/** Full winning continuation from the current position. */
export function getSoloSolution(state: SoloChessState, maxNodes?: number): SoloChessMove[] | null {
  if (state.status === 'solved') return [];
  if (state.status === 'stuck') return null;
  const res = solveSoloChess(state, state.hasKing, { maxNodes });
  return res.solvable ? res.solution : null;
}

/** Fast bounded check for dead-end branches after a move. */
export function isSoloBranchDeadEnd(state: SoloChessState, maxNodes = 40_000): boolean {
  if (state.status === 'solved') return false;
  if (state.status === 'stuck') return true;
  const res = solveSoloChess(state, state.hasKing, { maxNodes });
  return !res.solvable && !res.truncated;
}

/**
 * Walk the undo stack backwards until a solvable position is found.
 * Returns the restored state and how many moves were undone.
 */
export function undoSoloToLastSolvableState(
  state: SoloChessState,
  maxNodes = 60_000
): { state: SoloChessState; undone: number; found: boolean } {
  let cur = state;
  let undone = 0;
  let found = isSoloSolvable(cur.grid, cur.hasKing, maxNodes);
  while (!found && cur.undoStack.length > 0) {
    const prevGrid = cur.undoStack[cur.undoStack.length - 1];
    cur = {
      ...cur,
      grid: prevGrid.map(row => row.map(cell => (cell ? { ...cell } : null))),
      history: cur.history.slice(0, -1),
      undoStack: cur.undoStack.slice(0, -1),
      status: evaluateSoloStatus(prevGrid, cur.hasKing),
      branchUnsolvable: false
    };
    undone += 1;
    found = isSoloSolvable(cur.grid, cur.hasKing, maxNodes);
  }
  return { state: cur, undone, found };
}

/**
 * Count how many legal first moves lead to a dead end. Used by the generator
 * to guarantee non-trivial puzzles with capture-order traps.
 */
export function countLosingFirstMoves(state: SoloChessState, maxNodes = 30_000): number {
  const legal = getSoloLegalMoves(state.grid);
  if (legal.length <= 1) return 0;
  let losing = 0;
  for (const move of legal) {
    const next = applySoloMoveToGrid(state.grid, move);
    if (evaluateSoloStatus(next, state.hasKing) === 'solved') continue;
    const res = solveSoloChess(next, state.hasKing, { maxNodes });
    if (!res.solvable && !res.truncated) losing += 1;
  }
  return losing;
}
