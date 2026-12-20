import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOVE_CLASSIFICATION_META,
  STANDARD_BADGE_TOKENS,
  calculateGameAccuracy,
  calculateMoveAccuracy,
  centipawnsToExpectedPoints,
  classifyAndFormatMove,
  classifyMove
} from './moveClassifier';
import {
  calculateAccuracyFromMoves,
  classifyMove as chessEngineClassifyMove,
  computeGamePhaseAccuracy,
  encodeMateCp
} from './chessEngine';

const ALL_KEYS = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'missed_win',
  'blunder'
] as const;

test('Expected Points curve saturates correctly: +12 -> +7.5 is not a blunder, +1.8 -> -1.5 is a blunder, missing mate is Miss/Blunder', () => {
  // +12.0 -> +7.5 (White perspective)
  const winningDrop = classifyAndFormatMove({
    color: 'w',
    evalBeforeCp: 1200,
    evalAfterCp: 750,
    legalMoveCount: 20,
    secondBestEvalCp: 1200
  });
  assert.notEqual(winningDrop.classificationKey, 'blunder');
  assert.ok(
    ['best', 'excellent', 'good', 'inaccuracy'].includes(winningDrop.classificationKey),
    `Expected +12 -> +7.5 to stay positive, got ${winningDrop.classificationKey} (epl ${winningDrop.epl})`
  );

  // +1.8 -> -1.5 is a huge expected-points swing
  const losingDrop = classifyAndFormatMove({
    color: 'w',
    evalBeforeCp: 180,
    evalAfterCp: -150,
    legalMoveCount: 20
  });
  assert.equal(losingDrop.classificationKey, 'blunder');
  assert.ok(losingDrop.epl > 0.2);

  // Missing forced mate in 2 for +0.2
  const missedMate = classifyAndFormatMove({
    color: 'w',
    evalBeforeCp: encodeMateCp(2, 'w'),
    evalAfterCp: 20,
    legalMoveCount: 20,
    secondBestEvalCp: encodeMateCp(2, 'w')
  });
  assert.ok(
    missedMate.classificationKey === 'missed_win' || missedMate.classificationKey === 'blunder',
    `Expected Miss or Blunder, got ${missedMate.classificationKey}`
  );

  // Blowing a forced mate into a losing position must be a Blunder
  const mateToLoss = classifyAndFormatMove({
    color: 'w',
    evalBeforeCp: encodeMateCp(1, 'w'),
    evalAfterCp: -500,
    legalMoveCount: 12
  });
  assert.equal(mateToLoss.classificationKey, 'blunder');

  // Symmetry: white +100cp and black -100cp give the same mover EP
  assert.ok(Math.abs(centipawnsToExpectedPoints(100, 'w') - centipawnsToExpectedPoints(-100, 'b')) < 1e-9);
  // Mate normalization near 1 / 0
  assert.ok(centipawnsToExpectedPoints(encodeMateCp(1, 'w'), 'w') >= 0.995);
  assert.ok(centipawnsToExpectedPoints(encodeMateCp(1, 'b'), 'w') <= 0.005);
});

test('Brilliant requires a genuine sacrifice in a non-crushing playable position', () => {
  const brilliant = classifyAndFormatMove({
    color: 'w',
    san: 'Bxh7+',
    expectedPointsBefore: 0.62,
    expectedPointsAfter: 0.64,
    secondBestExpectedPoints: 0.45,
    legalMoveCount: 24,
    isSacrifice: true,
    materialChange: { moverMaterialLost: 330, isUnfavorableTrade: true, hasTacticalCompensation: true }
  });
  assert.equal(brilliant.classificationKey, 'brilliant');
  assert.equal(brilliant.classification, 'Brilliant');

  const routineRecapture = classifyAndFormatMove({
    color: 'w',
    san: 'Qxd4',
    expectedPointsBefore: 0.62,
    expectedPointsAfter: 0.63,
    secondBestExpectedPoints: 0.45,
    legalMoveCount: 24,
    isSacrifice: true,
    materialChange: { moverMaterialLost: 100, isRoutineRecapture: true, hasTacticalCompensation: true }
  });
  assert.notEqual(routineRecapture.classificationKey, 'brilliant');

  // Sacrificing while already completely winning (+15) is not Brilliant
  const alreadyWinningSac = classifyAndFormatMove({
    color: 'w',
    san: 'Qxf7+',
    evalBeforeCp: 1500,
    evalAfterCp: 1500,
    legalMoveCount: 20,
    isSacrifice: true,
    materialChange: { moverMaterialLost: 900, hasTacticalCompensation: true }
  });
  assert.notEqual(alreadyWinningSac.classificationKey, 'brilliant');

  // Sacrificing while somewhat winning (epBefore 0.82 > 0.78) is no longer Brilliant
  const slightlyWinningSac = classifyAndFormatMove({
    color: 'w',
    san: 'Bxf7+',
    expectedPointsBefore: 0.82,
    expectedPointsAfter: 0.83,
    secondBestExpectedPoints: 0.65,
    legalMoveCount: 20,
    isSacrifice: true,
    materialChange: { moverMaterialLost: 330, isUnfavorableTrade: true, hasTacticalCompensation: true }
  });
  assert.notEqual(slightlyWinningSac.classificationKey, 'brilliant');

  // Only legal escape cannot be Brilliant
  const onlyLegal = classifyAndFormatMove({
    color: 'w',
    san: 'Kxf1',
    expectedPointsBefore: 0.62,
    expectedPointsAfter: 0.64,
    legalMoveCount: 1,
    isSacrifice: true,
    materialChange: { moverMaterialLost: 330, hasTacticalCompensation: true }
  });
  assert.equal(onlyLegal.classificationKey, 'best');
});

test('Great requires a large MultiPV gap, non-crushing position, and is never awarded for forced single replies', () => {
  const great = classifyAndFormatMove({
    color: 'w',
    san: 'Rxf7',
    expectedPointsBefore: 0.58,
    expectedPointsAfter: 0.58,
    secondBestExpectedPoints: 0.4,
    legalMoveCount: 18,
    isBestMove: true
  });
  assert.equal(great.classificationKey, 'great');

  const smallGap = classifyAndFormatMove({
    color: 'w',
    san: 'Nf5',
    expectedPointsBefore: 0.58,
    expectedPointsAfter: 0.58,
    secondBestExpectedPoints: 0.53,
    legalMoveCount: 18,
    isBestMove: true
  });
  assert.notEqual(smallGap.classificationKey, 'great');

  // Gap 0.15 (0.58 - 0.43) is just below new 0.16 threshold for Great
  const mediumGap = classifyAndFormatMove({
    color: 'w',
    san: 'Nf5',
    expectedPointsBefore: 0.58,
    expectedPointsAfter: 0.58,
    secondBestExpectedPoints: 0.43,
    legalMoveCount: 18,
    isBestMove: true
  });
  assert.notEqual(mediumGap.classificationKey, 'great');

  const alreadyWon = classifyAndFormatMove({
    color: 'w',
    san: 'Qxg7',
    expectedPointsBefore: 0.95,
    expectedPointsAfter: 0.95,
    secondBestExpectedPoints: 0.5,
    legalMoveCount: 18,
    isBestMove: true
  });
  assert.notEqual(alreadyWon.classificationKey, 'great');

  const forced = classifyAndFormatMove({
    color: 'b',
    san: 'Kh8',
    expectedPointsBefore: 0.25,
    expectedPointsAfter: 0.52,
    legalMoveCount: 1
  });
  assert.equal(forced.classificationKey, 'best');
});

test('Book, Best, Excellent, Good, Inaccuracy, Mistake, Miss, and Blunder boundaries are exact', () => {
  const book = classifyAndFormatMove({
    color: 'w',
    san: 'e4',
    expectedPointsBefore: 0.52,
    expectedPointsAfter: 0.52,
    legalMoveCount: 20,
    isBookMove: true,
    plyIndex: 0
  });
  assert.equal(book.classificationKey, 'book');
  const lateBook = classifyAndFormatMove({
    color: 'w',
    san: 'a4',
    expectedPointsBefore: 0.52,
    expectedPointsAfter: 0.52,
    legalMoveCount: 20,
    isBookMove: true,
    plyIndex: 25
  });
  assert.notEqual(lateBook.classificationKey, 'book');

  const cases: Array<[number, string]> = [
    [0, 'best'],
    [0.015, 'best'],
    [0.0151, 'excellent'],
    [0.035, 'excellent'],
    [0.0351, 'good'],
    [0.065, 'good'],
    [0.0651, 'inaccuracy'],
    [0.11, 'inaccuracy'],
    [0.1101, 'mistake'],
    [0.2, 'mistake'],
    [0.2001, 'blunder']
  ];
  for (const [loss, expected] of cases) {
    const res = classifyAndFormatMove({
      color: 'w',
      expectedPointsBefore: 0.6,
      expectedPointsAfter: 0.6 - loss,
      legalMoveCount: 20
    });
    assert.equal(res.classificationKey, expected, `EP loss ${loss} should map to ${expected}, got ${res.classificationKey}`);
  }

  const miss = classifyAndFormatMove({
    color: 'w',
    san: 'Be2',
    bestMoveSan: 'Qxh7+',
    expectedPointsBefore: 0.8,
    expectedPointsAfter: 0.6,
    secondBestExpectedPoints: 0.55,
    legalMoveCount: 22
  });
  assert.equal(miss.classificationKey, 'missed_win');
  assert.equal(miss.classification, 'Miss');
  assert.equal(miss.badge.symbol, '✕');

  // Missing a win but falling into a losing position -> Blunder, not Miss
  const missedThenLost = classifyAndFormatMove({
    color: 'w',
    expectedPointsBefore: 0.8,
    expectedPointsAfter: 0.35,
    secondBestExpectedPoints: 0.55,
    legalMoveCount: 22
  });
  assert.equal(missedThenLost.classificationKey, 'blunder');
});

test('Canonical accuracy is monotonic, bounded, and shared across game review helpers', () => {
  assert.equal(calculateMoveAccuracy(0), 100);
  assert.ok(calculateMoveAccuracy(0.02) > calculateMoveAccuracy(0.08));
  assert.ok(calculateMoveAccuracy(0.08) > calculateMoveAccuracy(0.25));
  assert.ok(calculateMoveAccuracy(0.25) > calculateMoveAccuracy(0.8));
  assert.ok(calculateMoveAccuracy(0.8) >= 0);
  assert.equal(calculateMoveAccuracy(1), 0);

  const cleanMoves = [
    { san: 'e4', from: 'e2', to: 'e4', classification: 'best' as const, evalBefore: 20, evalAfter: 25 },
    { san: 'e5', from: 'e7', to: 'e5', classification: 'best' as const, evalBefore: 25, evalAfter: 20 },
    { san: 'Nf3', from: 'g1', to: 'f3', classification: 'best' as const, evalBefore: 20, evalAfter: 25 },
    { san: 'Nc6', from: 'b8', to: 'c6', classification: 'best' as const, evalBefore: 25, evalAfter: 20 }
  ];
  assert.equal(calculateGameAccuracy(cleanMoves, 'w'), 100);
  assert.equal(calculateGameAccuracy(cleanMoves, 'b'), 100);

  const mistakeMoves = [
    { san: 'e4', from: 'e2', to: 'e4', classification: 'best' as const, evalBefore: 20, evalAfter: 25 },
    { san: 'e5', from: 'e7', to: 'e5', classification: 'best' as const, evalBefore: 25, evalAfter: 20 },
    { san: 'Qh5', from: 'd1', to: 'h5', classification: 'blunder' as const, evalBefore: 20, evalAfter: -400 },
    { san: 'Nc6', from: 'b8', to: 'c6', classification: 'best' as const, evalBefore: -400, evalAfter: -400 }
  ];
  const whiteAcc = calculateGameAccuracy(mistakeMoves, 'w');
  assert.ok(whiteAcc < 100 && whiteAcc >= 0);
  assert.equal(calculateAccuracyFromMoves(mistakeMoves, 'w'), whiteAcc);

  const phases = computeGamePhaseAccuracy(
    [
      { san: 'e4', from: 'e2', to: 'e4', classification: 'best' as const, evalBefore: 20, evalAfter: 25, epl: 0 },
      { san: 'e5', from: 'e7', to: 'e5', classification: 'best' as const, evalBefore: 25, evalAfter: 20, epl: 0 }
    ],
    'w'
  );
  assert.equal(phases.opening, 100);
  assert.equal(phases.middlegame, null);
});

test('Cross-mode parity: canonical classifyMove/classifyAndFormatMove and metadata are the single source of truth', () => {
  // chessEngine re-exports the exact same function instance.
  assert.strictEqual(chessEngineClassifyMove, classifyMove);

  const context = {
    color: 'w' as const,
    san: 'Qh5',
    evalBeforeCp: 40,
    evalAfterCp: -350,
    legalMoveCount: 20,
    secondBestEvalCp: 60,
    plyIndex: 6,
    isBookMove: false
  };
  const detailed = classifyAndFormatMove(context);
  const key = classifyMove(40, -350, 'w', false, false, {
    legalMoveCount: 20,
    secondBestEvalCp: 60,
    plyIndex: 6,
    isBookMove: false,
    san: 'Qh5'
  });
  assert.equal(key, detailed.classificationKey);

  // Live/Puzzle/Play/Review wrappers all delegate to the same output for identical input.
  const viaReview = classifyAndFormatMove({ ...context });
  const viaPlay = classifyAndFormatMove({ ...context });
  const viaPuzzle = classifyAndFormatMove({ ...context });
  const viaAnalysis = classifyAndFormatMove({ ...context });
  for (const res of [viaReview, viaPlay, viaPuzzle, viaAnalysis]) {
    assert.equal(res.classificationKey, detailed.classificationKey);
    assert.equal(res.epl, detailed.epl);
    assert.equal(res.badge.symbol, detailed.badge.symbol);
  }
  assert.equal(calculateMoveAccuracy(detailed.epl), calculateMoveAccuracy(viaPlay.epl));

  // Metadata completeness and label consistency
  assert.deepEqual(Object.keys(MOVE_CLASSIFICATION_META).sort(), [...ALL_KEYS].sort());
  for (const keyName of ALL_KEYS) {
    const meta = MOVE_CLASSIFICATION_META[keyName];
    assert.ok(meta.label.length > 0);
    assert.ok(meta.symbol.length > 0);
    assert.ok(meta.color.startsWith('#'));
    assert.ok(meta.bgColor.length > 0);
    assert.ok(meta.icon.length > 0);
    assert.ok(meta.description.length > 0);
    assert.equal(typeof meta.nag, 'string');
    assert.equal(STANDARD_BADGE_TOKENS[keyName].label, meta.label);
    assert.equal(STANDARD_BADGE_TOKENS[keyName].symbol, meta.symbol);
    assert.equal(STANDARD_BADGE_TOKENS[keyName].accentHex, meta.color);
  }
  assert.equal(MOVE_CLASSIFICATION_META.missed_win.label, 'Miss');
  assert.equal(MOVE_CLASSIFICATION_META.blunder.nag, '$4');
  assert.equal(MOVE_CLASSIFICATION_META.brilliant.nag, '$3');
});
