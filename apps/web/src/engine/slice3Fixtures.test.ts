import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  isOpeningLineDue,
  OpeningProgress,
  scheduleOpeningSm2
} from './openingRepertoire';
import {
  buildTreeFromLinearMoves,
  deleteVariationNode,
  getPathToNode,
  insertMoveIntoTree,
  promoteVariationNode
} from './variationTreeOps';
import {
  chapterToPgn,
  chapterToVariationTree,
  countChapterVariations,
  importChapterFromPgnOrFen,
  StudyChapter,
  syncChapterWithVariationTree
} from './studyStorage';
import { STANDARD_START_FEN } from './pgnTree';

test('SuperMemo SM-2 algorithm: initial state, failure reset, progression, and EF clamping', () => {
  const baseDate = new Date('2026-06-01T12:00:00Z');

  // 1. Initial clean drill
  const step1 = scheduleOpeningSm2(undefined, 0, true, baseDate);
  assert.equal(step1.attempts, 1);
  assert.equal(step1.perfectDrills, 1);
  assert.equal(step1.intervalDays, 1);
  assert.equal(step1.nextReviewDate, '2026-06-02');
  assert.equal(step1.streak, 1);
  assert.equal(step1.easeFactor, 2.6); // q=5: 2.5 + 0.1

  // 2. Second consecutive clean drill
  const step2Date = new Date('2026-06-02T12:00:00Z');
  const step2 = scheduleOpeningSm2(step1, 0, true, step2Date);
  assert.equal(step2.attempts, 2);
  assert.equal(step2.perfectDrills, 2);
  assert.equal(step2.intervalDays, 6);
  assert.equal(step2.nextReviewDate, '2026-06-08');
  assert.equal(step2.streak, 2);
  assert.equal(step2.easeFactor, 2.7);

  // 3. Third clean drill scales interval by EF
  const step3Date = new Date('2026-06-08T12:00:00Z');
  const step3 = scheduleOpeningSm2(step2, 0, true, step3Date);
  assert.equal(step3.attempts, 3);
  assert.equal(step3.intervalDays, Math.round(6 * 2.8)); // 17 days
  assert.equal(step3.nextReviewDate, '2026-06-25');
  assert.equal(step3.streak, 3);

  // 4. Failed drill (2+ mistakes -> quality 1) resets streak and interval
  const step4Date = new Date('2026-06-25T12:00:00Z');
  const step4 = scheduleOpeningSm2(step3, 2, true, step4Date);
  assert.equal(step4.attempts, 4);
  assert.equal(step4.intervalDays, 1);
  assert.equal(step4.streak, 0);
  assert.equal(step4.nextReviewDate, '2026-06-26');
  assert.ok((step4.easeFactor ?? 0) < (step3.easeFactor ?? 0), 'EF should decrease after failure');

  // 5. Clamping test: repeated failures never drop EF below 1.3
  let clampState: OpeningProgress = step4;
  for (let i = 0; i < 20; i += 1) {
    clampState = scheduleOpeningSm2(clampState, 3, true, new Date('2026-07-01T12:00:00Z'));
  }
  assert.equal(clampState.easeFactor, 1.3, 'EF must clamp at 1.3');
  assert.equal(clampState.intervalDays, 1);
  assert.equal(clampState.streak, 0);
});

test('SuperMemo SM-2 due date filtering', () => {
  const current: OpeningProgress = {
    attempts: 2,
    perfectDrills: 2,
    intervalDays: 6,
    easeFactor: 2.5,
    nextReviewDate: '2026-06-10',
    streak: 2
  };

  assert.equal(isOpeningLineDue(undefined, new Date('2026-06-10T12:00:00Z')), true);
  assert.equal(isOpeningLineDue({ ...current, nextReviewDate: '2026-06-09' }, new Date('2026-06-10T12:00:00Z')), true);
  assert.equal(isOpeningLineDue({ ...current, nextReviewDate: '2026-06-10' }, new Date('2026-06-10T12:00:00Z')), true);
  assert.equal(isOpeningLineDue({ ...current, nextReviewDate: '2026-06-11' }, new Date('2026-06-10T12:00:00Z')), false);

  // Practice mode increments attempts without resetting spaced-repetition schedule
  const practiced = scheduleOpeningSm2(current, 2, false, new Date('2026-06-08T12:00:00Z'));
  assert.equal(practiced.attempts, 3);
  assert.equal(practiced.perfectDrills, 2);
  assert.equal(practiced.nextReviewDate, '2026-06-10');
});

test('Branching Studies variationTreeOps: insert sidelines, promote to mainline, and delete branches', () => {
  let tree = buildTreeFromLinearMoves(
    [
      { from: 'e2', to: 'e4', san: 'e4' },
      { from: 'e7', to: 'e5', san: 'e5' },
      { from: 'g1', to: 'f3', san: 'Nf3' },
      { from: 'b8', to: 'c6', san: 'Nc6' },
      { from: 'f1', to: 'c4', san: 'Bc4' }
    ],
    STANDARD_START_FEN
  );

  const italianPath = getPathToNode(tree.nodes, tree.currentNodeId);
  assert.equal(italianPath.length, 5);
  assert.equal(italianPath[4].san, 'Bc4');

  // Step back to move 2... Nc6 (ply 4)
  const ply4NodeId = italianPath[3].id;
  tree = {
    ...tree,
    currentNodeId: ply4NodeId
  };

  // Insert alternative move 3. Bb5 (Ruy Lopez)
  const probe = new Chess(tree.nodes[ply4NodeId].fenAfter);
  const ruyMove = probe.move('Bb5');
  tree = insertMoveIntoTree(
    tree,
    { from: ruyMove.from, to: ruyMove.to, san: ruyMove.san },
    probe.fen(),
    probe.turn() as 'w' | 'b'
  );

  const parentNode = tree.nodes[ply4NodeId];
  assert.equal(parentNode.children.length, 2);
  assert.equal(tree.nodes[parentNode.children[0]].san, 'Bc4', 'First child remains Bc4 mainline');
  assert.equal(tree.nodes[parentNode.children[1]].san, 'Bb5', 'Second child is Bb5 sideline');

  const variations = countChapterVariations(tree);
  assert.equal(variations.branchPoints, 1);
  assert.equal(variations.totalNodes, 6);

  // Promote sideline (Bb5) to mainline
  const bb5NodeId = parentNode.children[1];
  tree = promoteVariationNode(tree, bb5NodeId);
  const updatedParent = tree.nodes[ply4NodeId];
  assert.equal(updatedParent.children[0], bb5NodeId, 'Bb5 must now be first child (mainline)');
  assert.equal(tree.nodes[updatedParent.children[1]].san, 'Bc4', 'Bc4 is now secondary sideline');

  // Delete variation branch (delete Bc4)
  const bc4NodeId = updatedParent.children[1];
  tree = deleteVariationNode(tree, bc4NodeId);
  assert.equal(tree.nodes[ply4NodeId].children.length, 1);
  assert.equal(tree.nodes[ply4NodeId].children[0], bb5NodeId);
  assert.equal(tree.nodes[bc4NodeId], undefined, 'Bc4 subtree must be deleted');
});

test('Branching Studies serialization: chapterToPgn and syncChapterWithVariationTree preserve sidelines in RAV syntax', () => {
  const ch: StudyChapter = {
    id: 'ch-branching-test',
    title: 'Italian & Ruy Lopez Divergence',
    startFen: STANDARD_START_FEN,
    orientation: 'w',
    moves: [],
    notes: 'Testing branch preservation'
  };

  let tree = chapterToVariationTree(ch);

  const movesMain = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'];
  const chessMain = new Chess();
  for (const san of movesMain) {
    const m = chessMain.move(san);
    tree = insertMoveIntoTree(
      tree,
      { from: m.from, to: m.to, san: m.san },
      chessMain.fen(),
      chessMain.turn() as 'w' | 'b'
    );
  }

  const mainPath = getPathToNode(tree.nodes, tree.currentNodeId);
  const ply4Id = mainPath[3].id;
  tree = { ...tree, currentNodeId: ply4Id };

  const chessSide = new Chess(tree.nodes[ply4Id].fenAfter);
  const m1 = chessSide.move('Bb5');
  tree = insertMoveIntoTree(
    tree,
    { from: m1.from, to: m1.to, san: m1.san },
    chessSide.fen(),
    chessSide.turn() as 'w' | 'b'
  );
  const m2 = chessSide.move('a6');
  tree = insertMoveIntoTree(
    tree,
    { from: m2.from, to: m2.to, san: m2.san },
    chessSide.fen(),
    chessSide.turn() as 'w' | 'b'
  );

  const syncedChapter = syncChapterWithVariationTree(ch, tree, 'Master Study', 'GM Author');
  assert.ok(syncedChapter.pgnTree, 'pgnTree must be populated');
  assert.equal(countChapterVariations(tree).branchPoints, 1);

  const pgnText = chapterToPgn(syncedChapter, 'Master Study', 'GM Author');
  assert.ok(pgnText.includes('1. e4 e5 2. Nf3 Nc6 3. Bc4'), 'Must include mainline 3. Bc4');
  assert.ok(pgnText.includes('3. Bb5 a6'), 'Must include RAV variation 3. Bb5 a6');

  const reimported = importChapterFromPgnOrFen(pgnText, 'Reimported Study');
  assert.ok(reimported.ok, 'Reimport must succeed');
  assert.ok(reimported.chapter?.pgnTree, 'Reimported chapter must retain pgnTree');

  const reimportedTree = chapterToVariationTree(reimported.chapter!);
  const reimportedStats = countChapterVariations(reimportedTree);
  assert.equal(reimportedStats.branchPoints, 1, 'Reimported study must maintain branch point');
});
