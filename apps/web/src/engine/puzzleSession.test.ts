import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  createPuzzleSession,
  getExpectedPlayerMove,
  getRemainingSolutionUci,
  isFirstTryClean,
  puzzleSessionReducer,
  resolvePuzzleSolution,
  type PuzzleSessionState
} from './puzzleSession';

// A 5-ply tactical sequence starting from the initial position:
// 1. e4 e5 2. Qh5 Nc6 3. Bc4 (5 plies, player moves at plies 0, 2, 4).
const OPENING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FIVE_PLY_MOVES = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4'];

function makeSession(moves = FIVE_PLY_MOVES): PuzzleSessionState {
  return createPuzzleSession({
    puzzleId: 'test-5ply',
    initialFen: OPENING_FEN,
    moves,
    playerColor: 'w'
  });
}

function playCorrectAndReply(state: PuzzleSessionState): PuzzleSessionState {
  const expected = getExpectedPlayerMove(state);
  assert.ok(expected, 'expected a player move');
  const uci = expected!.uci;
  let next = puzzleSessionReducer(state, {
    type: 'PLAYER_MOVE',
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci.length > 4 ? uci[4] : undefined
  });
  assert.equal(next.status, 'opponent_replying');
  next = puzzleSessionReducer(next, { type: 'OPPONENT_REPLY', token: next.pendingReplyToken });
  return next;
}

test('puzzleSession resolves UCI and SAN sequences, castling and promotion equivalence', () => {
  const resolved = resolvePuzzleSolution({
    initialFen: OPENING_FEN,
    moves: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4']
  });
  assert.deepEqual(resolved.solutionUci, FIVE_PLY_MOVES);
  assert.deepEqual(resolved.solutionSan, ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4']);
  assert.equal(resolved.fens.length, 6);

  // Castling SAN O-O vs 0-0 and king-to-rook UCI are normalized by the reducer.
  const castleFen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';
  const castle = createPuzzleSession({
    puzzleId: 'castle',
    initialFen: castleFen,
    moves: ['e1h1'],
    playerColor: 'w'
  });
  assert.equal(castle.solutionUci[0], 'e1g1');
  const afterCastle = puzzleSessionReducer(castle, {
    type: 'PLAYER_MOVE',
    from: 'e1',
    to: 'g1'
  });
  assert.equal(afterCastle.status, 'solved');

  // Underpromotion must match the solution promotion.
  const promoFen = '7k/P7/8/8/8/8/8/7K w - - 0 1';
  const promo = createPuzzleSession({
    puzzleId: 'promo',
    initialFen: promoFen,
    moves: ['a7a8n'],
    playerColor: 'w'
  });
  const wrongPromo = puzzleSessionReducer(promo, {
    type: 'PLAYER_MOVE',
    from: 'a7',
    to: 'a8',
    promotion: 'q'
  });
  assert.equal(wrongPromo.status, 'wrong_move_feedback');
  assert.equal(wrongPromo.checkpointPly, 0);
  const rightPromo = puzzleSessionReducer(promo, {
    type: 'PLAYER_MOVE',
    from: 'a7',
    to: 'a8',
    promotion: 'n'
  });
  assert.equal(rightPromo.status, 'solved');
});

test('wrong move at ply 3 of a 5-ply puzzle snaps back to checkpoint ply (not ply 0)', () => {
  let state = makeSession();
  // Ply 1: correct e4 + opponent e5 -> checkpointPly 2
  state = playCorrectAndReply(state);
  assert.equal(state.checkpointPly, 2);
  assert.equal(state.currentPly, 2);

  // Ply 3 (1-based) is the player's second move at solution index 2 (Qh5).
  // Player plays a wrong move instead: Nf3.
  const wrong = puzzleSessionReducer(state, {
    type: 'PLAYER_MOVE',
    from: 'g1',
    to: 'f3'
  });
  assert.equal(wrong.status, 'wrong_move_feedback');
  assert.equal(wrong.checkpointPly, 2, 'checkpoint must NOT reset to 0');
  assert.equal(wrong.checkpointFen, state.checkpointFen);
  assert.equal(wrong.totalMistakes, 1);
  assert.equal(wrong.mistakesAtCurrentCheckpoint, 1);
  assert.ok(wrong.wrongMoveAttempt);
  assert.equal(wrong.wrongMoveAttempt?.from, 'g1');
  assert.equal(wrong.wrongMoveAttempt?.to, 'f3');
  assert.notEqual(wrong.currentFen, state.checkpointFen); // board briefly shows the attempted move
  assert.match(wrong.currentFen, / b KQkq /);

  // Snapback with stale token is ignored.
  const stale = puzzleSessionReducer(wrong, { type: 'SNAPBACK', token: state.pendingReplyToken });
  assert.equal(stale.status, 'wrong_move_feedback');

  // Snapback with the current token restores the exact checkpoint position.
  const snapped = puzzleSessionReducer(wrong, { type: 'SNAPBACK', token: wrong.pendingReplyToken });
  assert.equal(snapped.status, 'awaiting_player');
  assert.equal(snapped.checkpointPly, 2);
  assert.equal(snapped.currentPly, 2);
  assert.equal(snapped.currentFen, state.checkpointFen);
  assert.equal(snapped.wrongMoveAttempt, null);
});

test('multiple wrong moves at the same checkpoint keep checkpointPly locked and increment counters', () => {
  let state = makeSession();
  state = playCorrectAndReply(state);
  const checkpoint = state.checkpointPly;

  for (let i = 1; i <= 3; i++) {
    const wrong = puzzleSessionReducer(state, { type: 'PLAYER_MOVE', from: 'g1', to: 'f3' });
    assert.equal(wrong.checkpointPly, checkpoint);
    assert.equal(wrong.mistakesAtCurrentCheckpoint, i);
    assert.equal(wrong.totalMistakes, i);
    state = puzzleSessionReducer(wrong, { type: 'SNAPBACK', token: wrong.pendingReplyToken });
    assert.equal(state.status, 'awaiting_player');
    assert.equal(state.checkpointPly, checkpoint);
  }

  // Progress is preserved: the correct move still solves from the checkpoint.
  state = playCorrectAndReply(state);
  assert.equal(state.checkpointPly, 4);
  const finalMove = getExpectedPlayerMove(state);
  assert.equal(finalMove?.uci, 'f1c4');
  const solved = puzzleSessionReducer(state, { type: 'PLAYER_MOVE', from: 'f1', to: 'c4' });
  assert.equal(solved.status, 'solved');
  assert.equal(isFirstTryClean(solved), false, 'mistakes invalidate clean-solve credit');
});

test('Retry from Checkpoint and Restart Puzzle are distinct controls', () => {
  let state = makeSession();
  state = playCorrectAndReply(state);
  const cpFen = state.checkpointFen;
  const wrong = puzzleSessionReducer(state, { type: 'PLAYER_MOVE', from: 'g1', to: 'f3' });
  const retried = puzzleSessionReducer(wrong, { type: 'RETRY_CHECKPOINT' });
  assert.equal(retried.checkpointPly, 2);
  assert.equal(retried.currentFen, cpFen);
  assert.equal(retried.status, 'awaiting_player');

  const restarted = puzzleSessionReducer(wrong, { type: 'RESTART_PUZZLE' });
  assert.equal(restarted.checkpointPly, 0);
  assert.equal(restarted.currentPly, 0);
  assert.equal(restarted.currentFen, OPENING_FEN);
  assert.equal(restarted.totalMistakes, 0);
  assert.equal(restarted.mistakesAtCurrentCheckpoint, 0);
});

test('Solution playback animates remaining moves from checkpoint in order, supports pause/step/replay', () => {
  let state = makeSession();
  state = playCorrectAndReply(state);
  const wrong = puzzleSessionReducer(state, { type: 'PLAYER_MOVE', from: 'g1', to: 'f3' });
  assert.equal(wrong.status, 'wrong_move_feedback');

  // Clicking Solution cancels pending snapback/reply timers and snaps to checkpoint.
  const started = puzzleSessionReducer(wrong, { type: 'START_SOLUTION' });
  assert.equal(started.status, 'playing_solution');
  assert.equal(started.playbackPly, 2);
  assert.equal(started.playbackPlaying, true);
  assert.equal(started.currentFen, state.checkpointFen);
  assert.ok(started.pendingReplyToken > wrong.pendingReplyToken);
  assert.deepEqual(getRemainingSolutionUci(started), ['d1h5', 'b8c6', 'f1c4']);

  // Stale opponent reply after solution started is ignored.
  const staleReply = puzzleSessionReducer(started, {
    type: 'OPPONENT_REPLY',
    token: wrong.pendingReplyToken
  });
  assert.equal(staleReply.status, 'playing_solution');
  assert.equal(staleReply.currentPly, 2);

  // Tick 1: Qh5
  const t1 = puzzleSessionReducer(started, { type: 'PLAYBACK_TICK' });
  assert.equal(t1.playbackPly, 3);
  assert.equal(t1.status, 'playing_solution');
  assert.equal(t1.lastMove?.san, 'Qh5');

  // Pause stops further ticks.
  const paused = puzzleSessionReducer(t1, { type: 'PLAYBACK_PAUSE' });
  assert.equal(paused.playbackPlaying, false);
  assert.equal(puzzleSessionReducer(paused, { type: 'PLAYBACK_TICK' }), paused);

  // Resume then finish: Nc6, Bc4 -> failed_revealed
  const resumed = puzzleSessionReducer(paused, { type: 'PLAYBACK_RESUME' });
  const t2 = puzzleSessionReducer(resumed, { type: 'PLAYBACK_TICK' });
  assert.equal(t2.playbackPly, 4);
  const t3 = puzzleSessionReducer(t2, { type: 'PLAYBACK_TICK' });
  assert.equal(t3.playbackPly, 5);
  assert.equal(t3.status, 'failed_revealed');
  assert.equal(t3.playbackPlaying, false);
  assert.equal(t3.currentFen, new Chess(t3.currentFen).fen());
  const expectedFinal = resolvePuzzleSolution({ initialFen: OPENING_FEN, moves: FIVE_PLY_MOVES }).fens[5];
  assert.equal(t3.currentFen, expectedFinal);

  // Step back/forward through the full line including ply 0.
  const back = puzzleSessionReducer(t3, { type: 'PLAYBACK_STEP', delta: -1 });
  assert.equal(back.playbackPly, 4);
  assert.equal(back.status, 'playing_solution');
  const backToZero = puzzleSessionReducer(t3, { type: 'PLAYBACK_SEEK', ply: 0 });
  assert.equal(backToZero.playbackPly, 0);
  assert.equal(backToZero.currentFen, OPENING_FEN);
  assert.equal(backToZero.lastMove, null);

  // Replay from checkpoint animates the remaining line again.
  const replayed = puzzleSessionReducer(t3, { type: 'PLAYBACK_REPLAY' });
  assert.equal(replayed.status, 'playing_solution');
  assert.equal(replayed.playbackPly, 2);
  assert.equal(replayed.playbackPlaying, true);
  assert.equal(isFirstTryClean(t3), false, 'revealed solution never counts as first-try clean');
});

test('opponent auto-reply timer cancellation prevents stale replies after reset or puzzle switch', () => {
  let state = makeSession();
  const correct = puzzleSessionReducer(state, { type: 'PLAYER_MOVE', from: 'e2', to: 'e4' });
  assert.equal(correct.status, 'opponent_replying');
  const replyToken = correct.pendingReplyToken;

  // Reset cancels the pending opponent reply.
  const restarted = puzzleSessionReducer(correct, { type: 'RESTART_PUZZLE' });
  assert.ok(restarted.pendingReplyToken > replyToken);
  const stale = puzzleSessionReducer(restarted, { type: 'OPPONENT_REPLY', token: replyToken });
  assert.equal(stale.status, 'awaiting_player');
  assert.equal(stale.currentFen, OPENING_FEN);

  // A fresh puzzle session never accepts an old token either.
  const fresh = createPuzzleSession({
    puzzleId: 'other',
    initialFen: OPENING_FEN,
    moves: ['d2d4', 'd7d5'],
    playerColor: 'w'
  });
  assert.equal(fresh.currentFen, OPENING_FEN);
  const applyStale = puzzleSessionReducer(fresh, { type: 'OPPONENT_REPLY', token: replyToken });
  assert.equal(applyStale.status, 'awaiting_player');
  assert.equal(applyStale.currentFen, OPENING_FEN);

  // Correct token applies the opponent reply and advances checkpoint.
  const replied = puzzleSessionReducer(correct, { type: 'OPPONENT_REPLY', token: replyToken });
  assert.equal(replied.status, 'awaiting_player');
  assert.equal(replied.checkpointPly, 2);
  assert.notEqual(replied.currentFen, OPENING_FEN);
});

test('alternate forced checkmate on the board is accepted as a valid tactical solve', () => {
  // Position with two different mate-in-1 moves for White: Qh7# and Qg7# are both illegal here,
  // use a clean back-rank setup with two mating queen moves (Qd8# and Qe8# cannot both exist without
  // hanging queen, so use Ra8# and Rh8# style: black king trapped on h8, white rooks on a1 and b1).
  // Black king h8, pawns g7 h7, White king g1, rooks a1 and b1. Ra8# and Rb8# are both mate.
  const fen = '7k/6pp/8/8/8/8/8/RR4K1 w - - 0 1';
  const session = createPuzzleSession({
    puzzleId: 'alt-mate',
    initialFen: fen,
    moves: ['a1a8'], // nominal mainline mate
    playerColor: 'w'
  });
  // Player finds the other mate: Rb8# (b1b8)
  const alt = puzzleSessionReducer(session, { type: 'PLAYER_MOVE', from: 'b1', to: 'b8' });
  assert.equal(alt.status, 'solved');
  assert.equal(alt.lastSolvedBy, 'alternate_mate');
  assert.equal(alt.totalMistakes, 0);
  assert.equal(isFirstTryClean(alt), true);

  // Verify the alternate move truly is checkmate.
  const board = new Chess(fen);
  board.move({ from: 'b1', to: 'b8' });
  assert.equal(board.isCheckmate(), true);
});

test('hints progress from piece highlight to arrow and mark clean credit as used', () => {
  let state = makeSession();
  const h1 = puzzleSessionReducer(state, { type: 'HINT' });
  assert.equal(h1.hintsUsed, 1);
  const h2 = puzzleSessionReducer(h1, { type: 'HINT' });
  assert.equal(h2.hintsUsed, 2);
  const h3 = puzzleSessionReducer(h2, { type: 'HINT' });
  assert.equal(h3.hintsUsed, 2, 'hint level caps at 2');

  // Clean solution after hints is not first-try clean.
  state = puzzleSessionReducer(h1, { type: 'PLAYER_MOVE', from: 'e2', to: 'e4' });
  assert.equal(state.status, 'opponent_replying');
  state = puzzleSessionReducer(state, { type: 'OPPONENT_REPLY', token: state.pendingReplyToken });
  state = puzzleSessionReducer(state, { type: 'PLAYER_MOVE', from: 'd1', to: 'h5' });
  state = puzzleSessionReducer(state, { type: 'OPPONENT_REPLY', token: state.pendingReplyToken });
  state = puzzleSessionReducer(state, { type: 'PLAYER_MOVE', from: 'f1', to: 'c4' });
  assert.equal(state.status, 'solved');
  assert.equal(isFirstTryClean(state), false);
});
