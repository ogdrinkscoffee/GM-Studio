import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SOLO_TIERS,
  applySoloMoveToGrid,
  coordsToSoloSquare,
  countSoloPieces,
  createSoloStateFromGrid,
  evaluateSoloStatus,
  executeSoloChessMove,
  getSoloLegalMoves,
  resetSoloChessState,
  soloGridFromPieces,
  soloGridHasKing,
  soloGridToBoardSquares,
  undoSoloChessMove,
  type SoloChessPieceType
} from './soloChessEngine';
import {
  countLosingFirstMoves,
  getSoloSolution,
  getSoloWinningMove,
  isSoloBranchDeadEnd,
  solveSoloChess,
  undoSoloToLastSolvableState
} from './soloChessSolver';
import { generateSoloChessPuzzle, seedFromDateKey } from './soloChessGenerator';
import { SOLO_CHESS_PACK, verifySoloPack } from '../data/soloChessPacks';

function grid(entries: Array<[string, SoloChessPieceType]>) {
  return soloGridFromPieces(entries.map(([square, type]) => ({ square, type })));
}

function hasMoveTo(moves: ReturnType<typeof getSoloLegalMoves>, square: string): boolean {
  const [row, col] = [8 - parseInt(square[1], 10), square.charCodeAt(0) - 97];
  return moves.some(m => m.toRow === row && m.toCol === col);
}

test('Solo Chess is strictly capture-only (zero quiet moves generated)', () => {
  // Rook on a1 has many quiet squares along the a-file and 1st rank, but only a3 is occupied.
  const g = grid([['a1', 'r'], ['a3', 'p'], ['b8', 'n'], ['h6', 'q']]);
  const moves = getSoloLegalMoves(g);
  assert.ok(moves.length > 0);
  for (const m of moves) {
    assert.ok(g[m.toRow][m.toCol], `Move ${m.san} targets an empty square`);
  }
  // Rook can only capture a3 (a2 quiet and blocked further), not offer quiet a2/b1.
  const rookMoves = moves.filter(m => m.pieceType === 'r');
  assert.equal(rookMoves.length, 1);
  assert.equal(rookMoves[0].toRow, 5); // row 5 = rank 3
  assert.equal(rookMoves[0].toCol, 0);
  // Knight on b8 has quiet squares a6/c6/d7, none of which are occupied.
  assert.equal(moves.filter(m => m.pieceType === 'n').length, 0);
  // Queen on h6 has no captures either.
  assert.equal(moves.filter(m => m.pieceType === 'q').length, 0);
});

test('Solo Chess enforces the exact 2-capture cap: piece exhausts and locks, but remains capturable', () => {
  let state = createSoloStateFromGrid(grid([['a1', 'r'], ['a3', 'p'], ['a5', 'p'], ['b7', 'n']]));
  const move = (from: string, to: string) => {
    const [fr, fc] = [8 - parseInt(from[1], 10), from.charCodeAt(0) - 97];
    const [tr, tc] = [8 - parseInt(to[1], 10), to.charCodeAt(0) - 97];
    const found = getSoloLegalMoves(state.grid).find(
      m => m.fromRow === fr && m.fromCol === fc && m.toRow === tr && m.toCol === tc
    );
    assert.ok(found, `expected legal capture ${from}${to}`);
    state = executeSoloChessMove(state, found!);
    return found!;
  };

  // 1st capture: rook has 1 capture left.
  move('a1', 'a3');
  assert.equal(state.grid[5][0]?.type, 'r');
  assert.equal(state.grid[5][0]?.capturesRemaining, 1);
  // 2nd capture: rook at a5 is exhausted (0 left).
  move('a3', 'a5');
  assert.equal(state.grid[3][0]?.type, 'r');
  assert.equal(state.grid[3][0]?.capturesRemaining, 0);

  // Exhausted rook cannot move/capture again.
  const legalAfterExhaust = getSoloLegalMoves(state.grid);
  assert.equal(legalAfterExhaust.filter(m => m.pieceType === 'r').length, 0);

  // Another active piece (knight b7) CAN capture the exhausted rook on a5.
  const knightCapture = legalAfterExhaust.find(m => m.pieceType === 'n' && m.toRow === 3 && m.toCol === 0);
  assert.ok(knightCapture, 'exhausted rook must remain capturable');
  state = executeSoloChessMove(state, knightCapture!);
  assert.equal(state.grid[3][0]?.type, 'n');
  assert.equal(state.grid[3][0]?.capturesRemaining, 1);
  assert.equal(countSoloPieces(state.grid), 1);
  assert.equal(state.status, 'solved');

  // UI model flips exhausted pieces to Black/dark and active pieces to White.
  const render = soloGridToBoardSquares(grid([['a1', 'r'], ['a2', 'p']]));
  assert.equal(render.boardGrid[7][0]?.color, 'w'); // row 7 = rank 1
  assert.equal(render.boardGrid[6][0]?.color, 'w');
  const exhaustedRender = soloGridToBoardSquares(
    grid([['a1', 'r'], ['a2', 'p']]).map(row =>
      row.map(cell => (cell && cell.type === 'r' ? { ...cell, capturesRemaining: 0 as const } : cell))
    )
  );
  assert.equal(exhaustedRender.boardGrid[7][0]?.color, 'b');
  assert.equal(exhaustedRender.exhaustedGrid[7][0], true);
  assert.equal(exhaustedRender.badgesGrid[7][0], '0');
});

test('Solo Chess enforces King-last-standing: Kings can never be captured and must finish last', () => {
  // Queen on d4 could capture the King on e4 horizontally, but that target must be filtered.
  const g = grid([['e4', 'k'], ['d4', 'q'], ['c3', 'p']]);
  const moves = getSoloLegalMoves(g);
  assert.equal(hasMoveTo(moves, 'e4'), false, 'no piece may ever capture a King');
  assert.ok(moves.some(m => m.pieceType === 'q' && m.toRow === 5 && m.toCol === 2), 'Qxc3 remains legal');
  // The King itself may capture the queen on d4 (non-king target).
  assert.ok(moves.some(m => m.pieceType === 'k' && m.toRow === 4 && m.toCol === 3));

  // Non-solved when another piece remains even if no legal captures exist.
  const stuck = createSoloStateFromGrid(grid([['e1', 'k'], ['a8', 'r']]));
  assert.equal(stuck.status, 'stuck');
  assert.notEqual(stuck.status, 'solved');

  // Solved only when the King is the sole remaining piece.
  const solvedKing = createSoloStateFromGrid(grid([['e1', 'k']]));
  assert.equal(solvedKing.status, 'solved');
  assert.equal(solvedKing.hasKing, true);

  // King must capture the final piece.
  let kingState = createSoloStateFromGrid(grid([['e1', 'k'], ['e2', 'p'], ['d2', 'p']]));
  const sol = solveSoloChess(kingState, true);
  assert.equal(sol.solvable, true);
  assert.equal(sol.solution.length, 2);
  for (const m of sol.solution) {
    assert.notEqual(m.capturedType, 'k');
  }
  for (const m of sol.solution) {
    kingState = executeSoloChessMove(kingState, m);
  }
  assert.equal(kingState.status, 'solved');
  assert.equal(countSoloPieces(kingState.grid), 1);
  assert.equal(kingState.grid[6][4]?.type, 'k');

  // An exhausted King cannot win while other pieces remain -> immediate dead end.
  const exhaustedKingGrid = grid([['e1', 'k'], ['e2', 'p']]);
  exhaustedKingGrid[7][4] = { type: 'k', capturesRemaining: 0 };
  assert.equal(evaluateSoloStatus(exhaustedKingGrid, true), 'stuck');

  // A non-king sole survivor in a King puzzle is impossible / treated as stuck.
  const noKingLeft = grid([['e1', 'p']]);
  assert.equal(evaluateSoloStatus(noKingLeft, true), 'stuck');
});

test('Solo Chess handles pawn promotion deterministically while decrementing the capture budget', () => {
  const g = grid([['a7', 'p'], ['b8', 'r'], ['c8', 'r']]);
  const moves = getSoloLegalMoves(g);
  const promo = moves.find(m => m.pieceType === 'p' && m.toRow === 0 && m.toCol === 1);
  assert.ok(promo, 'pawn capture onto rank 8 must be generated');
  assert.equal(promo?.promotion, 'q');
  const next = applySoloMoveToGrid(g, promo!);
  assert.equal(next[0][1]?.type, 'q');
  assert.equal(next[0][1]?.capturesRemaining, 1);
  assert.equal(next[1][0], null);
});

test('solveSoloChess solves every puzzle in the curated pack (100% solvability across 6 tiers)', () => {
  assert.equal(SOLO_CHESS_PACK.length, 60);
  const byTier = new Map<string, number>();
  for (const puzzle of SOLO_CHESS_PACK) {
    byTier.set(puzzle.difficulty, (byTier.get(puzzle.difficulty) ?? 0) + 1);
    const state = createSoloStateFromGrid(soloGridFromPieces(puzzle.pieces), puzzle.pieces.some(p => p.type === 'k'));
    const res = solveSoloChess(state, state.hasKing, { maxNodes: 200_000 });
    assert.equal(res.solvable, true, `Puzzle ${puzzle.id} must be solvable`);
    assert.equal(res.solution.length, puzzle.pieces.length - 1, `Solution length for ${puzzle.id}`);
    assert.ok(res.nodesVisited > 0);
  }
  for (const tier of SOLO_TIERS) {
    assert.equal(byTier.get(tier), 10, `Expected 10 curated puzzles for ${tier}`);
  }
  const verification = verifySoloPack();
  assert.equal(verification.failures.length, 0);
  assert.equal(verification.solved, verification.total);

  // Higher tiers must genuinely be larger and include King-last-standing constraints.
  const hardWithKings = SOLO_CHESS_PACK.filter(
    p => (p.difficulty === 'Hard' || p.difficulty === 'Expert' || p.difficulty === 'Master') && p.pieces.some(x => x.type === 'k')
  );
  assert.ok(hardWithKings.length >= 10);
  const masterSizes = SOLO_CHESS_PACK.filter(p => p.difficulty === 'Master').map(p => p.pieces.length);
  assert.ok(Math.min(...masterSizes) >= 9);
});

test('generateSoloChessPuzzle is deterministic, solver-verified, and free of invalid states', () => {
  for (const tier of SOLO_TIERS) {
    const a = generateSoloChessPuzzle(tier, { seed: 987654, number: 3 });
    const b = generateSoloChessPuzzle(tier, { seed: 987654, number: 3 });
    assert.deepEqual(a.pieces, b.pieces, `${tier} must be deterministic for the same seed`);
    assert.equal(a.id, b.id);

    const g = soloGridFromPieces(a.pieces);
    // No pawn on rank 8 and no duplicate squares.
    assert.equal(new Set(a.pieces.map(p => p.square)).size, a.pieces.length);
    for (const p of a.pieces) {
      assert.ok(p.square.length === 2 && p.square[0] >= 'a' && p.square[0] <= 'h');
      if (p.type === 'p') assert.notEqual(p.square[1], '8', 'generated puzzles must not contain rank-8 pawns');
    }
    // Every piece starts with a full 2-capture budget.
    for (const row of g) {
      for (const cell of row) {
        if (cell) assert.equal(cell.capturesRemaining, 2);
      }
    }
    // Solver-verified.
    const hasKing = soloGridHasKing(g);
    if (tier === 'Beginner' || tier === 'Easy') assert.equal(hasKing, false);
    const res = solveSoloChess(g, hasKing, { maxNodes: 200_000 });
    assert.equal(res.solvable, true, `${tier} generated puzzle must be solvable`);
    assert.equal(res.solution.length, a.pieces.length - 1);
  }

  // Different seeds produce different puzzles.
  const s1 = generateSoloChessPuzzle('Medium', { seed: 111 });
  const s2 = generateSoloChessPuzzle('Medium', { seed: 222 });
  assert.notDeepEqual(s1.pieces, s2.pieces);

  // Daily seeded puzzle is deterministic for a date key.
  const d1 = generateSoloChessPuzzle('Hard', { seed: seedFromDateKey('solo-daily-2026-12-18'), number: 1 });
  const d2 = generateSoloChessPuzzle('Hard', { seed: seedFromDateKey('solo-daily-2026-12-18'), number: 1 });
  assert.deepEqual(d1.pieces, d2.pieces);
});

test('Dead-end detection, live hints, undo stack, reset, and undo-to-last-solvable-state work accurately', () => {
  // Find a Medium curated puzzle with at least one losing first move (capture-order trap).
  const trapPuzzle = SOLO_CHESS_PACK.find(p => {
    if (p.difficulty !== 'Medium') return false;
    const st = createSoloStateFromGrid(soloGridFromPieces(p.pieces));
    return countLosingFirstMoves(st, 30_000) >= 1;
  });
  assert.ok(trapPuzzle, 'Expected at least one Medium puzzle with a capture-order trap');

  const baseState = createSoloStateFromGrid(soloGridFromPieces(trapPuzzle!.pieces));
  assert.equal(baseState.status, 'playing');

  // Solver hint from the initial state is a guaranteed winning capture.
  const hint = getSoloWinningMove(baseState);
  assert.ok(hint);
  const fullSolution = getSoloSolution(baseState);
  assert.ok(fullSolution && fullSolution.length === trapPuzzle!.pieces.length - 1);
  assert.deepEqual(fullSolution![0], hint);

  // Apply the hint: still solvable, undo restores exactly.
  const afterHint = executeSoloChessMove(baseState, hint!);
  assert.equal(afterHint.status !== 'stuck', true);
  const undone = undoSoloChessMove(afterHint);
  assert.equal(countSoloPieces(undone.grid), trapPuzzle!.pieces.length);
  assert.equal(undone.history.length, 0);
  assert.equal(undone.status, 'playing');

  // Pick a losing first move and verify dead-end detection + undo-to-last-solvable-state.
  const legal = getSoloLegalMoves(baseState.grid);
  const losing = legal.find(m => {
    const next = applySoloMoveToGrid(baseState.grid, m);
    if (evaluateSoloStatus(next, false) === 'solved') return false;
    return !solveSoloChess(next, false, { maxNodes: 30_000 }).solvable;
  });
  assert.ok(losing, 'Expected a losing first move in the trap puzzle');
  const badState = executeSoloChessMove(baseState, losing!);
  assert.equal(isSoloBranchDeadEnd(badState, 30_000), true);

  const restored = undoSoloToLastSolvableState(badState);
  assert.equal(restored.found, true);
  assert.equal(restored.undone, 1);
  assert.equal(restored.state.history.length, 0);
  assert.equal(restored.state.status, 'playing');

  // Explicit dead-end: no legal captures at all.
  const dead = createSoloStateFromGrid(grid([['a1', 'k'], ['h8', 'p']]));
  assert.equal(dead.status, 'stuck');
  assert.equal(isSoloBranchDeadEnd(dead), true);
  assert.equal(getSoloWinningMove(dead), null);

  // Reset restores the initial grid.
  let moved = baseState;
  for (const m of fullSolution!.slice(0, 2)) moved = executeSoloChessMove(moved, m);
  assert.ok(moved.history.length >= 1);
  const reset = resetSoloChessState(moved);
  assert.equal(reset.history.length, 0);
  assert.equal(countSoloPieces(reset.grid), trapPuzzle!.pieces.length);

  // Illegal (quiet) moves are rejected without mutating state.
  const quiet = executeSoloChessMove(baseState, {
    fromRow: 0,
    fromCol: 0,
    toRow: 0,
    toCol: 1,
    pieceType: 'r',
    capturedType: 'p',
    san: 'Rx?'
  });
  assert.strictEqual(quiet, baseState);
});
