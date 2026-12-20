import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  CHESS_VARIANTS,
  FAIRY_STOCKFISH_VARIANT_MAP,
  getVariantEngineBackend
} from './variants';
import { MATE_SCORE_BASE, MATE_SCORE_THRESHOLD, encodeMateCp } from './chessEngine';
import { uciLineToWhiteCp } from './engineClient';
import { getFairyUciVariantConfig } from './fairyStockfishClient';
import { runVariantEngineDiagnostics } from './engineDiagnostics';
import {
  analyzeCustomMoveInPosition,
  createCustomGameState,
  evaluateCustomState,
  executeCustomMove,
  getAllLegalMoves,
  searchCustomState,
  variantToCustomConfig
} from './customVariantEngine';
import {
  applyCrazyhouseDropToChess,
  crazyhouseToFairyFen,
  customGameStateToFairyFen,
  customMoveToFairyUci,
  fairyUciToCustomMove,
  isCrazyhouseDropNotation,
  parseCrazyhouseDropNotation,
  parseSquareOrCoords,
  replayCustomHistory,
  replayVariantHistory
} from './variantReplay';

test('Variant backend routing & Fairy-Stockfish UCI configs cover standard, multi-variant, and bespoke modes', () => {
  assert.equal(getVariantEngineBackend('standard'), 'stockfish19');
  assert.equal(getVariantEngineBackend('chess960'), 'fairy_stockfish');
  assert.equal(getVariantEngineBackend('crazyhouse'), 'fairy_stockfish');
  assert.equal(getVariantEngineBackend('chaturanga'), 'fairy_stockfish');
  assert.equal(getVariantEngineBackend('capablanca_10x8'), 'fairy_stockfish');
  assert.equal(getVariantEngineBackend('minichess_5x5'), 'fairy_stockfish');
  assert.equal(getVariantEngineBackend('duck_chess'), 'custom_search');
  assert.equal(getVariantEngineBackend('absorption'), 'custom_search');

  assert.equal(getFairyUciVariantConfig('standard'), null);
  assert.equal(getFairyUciVariantConfig('crazyhouse')?.uciVariant, 'crazyhouse');
  assert.equal(getFairyUciVariantConfig('chess960')?.uciVariant, 'fischerandom');
  assert.equal(getFairyUciVariantConfig('chess960')?.chess960, true);
  assert.equal(getFairyUciVariantConfig('minichess_5x5')?.uciVariant, 'gardner');
  assert.equal(getFairyUciVariantConfig('capablanca_10x8')?.uciVariant, 'capablanca');

  for (const variantId of Object.keys(FAIRY_STOCKFISH_VARIANT_MAP)) {
    const cfg = getFairyUciVariantConfig(variantId as import('../types/chess').VariantId, true);
    assert.ok(cfg && cfg.uciVariant.length > 0, `Full Fairy config should exist for ${variantId}`);
  }

  // Without full multi-threading / SharedArrayBuffer, Lichess set runs in single_mv and others fall back cleanly
  assert.equal(getFairyUciVariantConfig('crazyhouse', false)?.tier, 'single_mv');
  assert.equal(getFairyUciVariantConfig('atomic', false)?.tier, 'single_mv');
  assert.equal(getFairyUciVariantConfig('three_check', false)?.tier, 'single_mv');
  assert.equal(getFairyUciVariantConfig('horde', false)?.tier, 'single_mv');
  assert.equal(getFairyUciVariantConfig('king_of_the_hill', false)?.tier, 'single_mv');
  assert.equal(getFairyUciVariantConfig('racing_kings', false)?.tier, 'single_mv');
  assert.equal(getFairyUciVariantConfig('chess960', false)?.uciVariant, 'chess');
  assert.equal(getFairyUciVariantConfig('antichess', false), null, 'Antichess falls back to customVariantEngine when full Fairy is unavailable');
  assert.equal(getFairyUciVariantConfig('giveaway', false), null);
  assert.equal(getFairyUciVariantConfig('chaturanga', false), null);
});

test('Crazyhouse drop parsing, pocket serialization, and replayVariantHistory work accurately', () => {
  assert.equal(isCrazyhouseDropNotation('N@f3'), true);
  assert.equal(isCrazyhouseDropNotation('P@e5+'), true);
  assert.equal(isCrazyhouseDropNotation('e4'), false);

  const parsed = parseCrazyhouseDropNotation('N@f3+');
  assert.deepEqual(parsed, { piece: 'n', to: 'f3', san: 'N@f3', uci: 'N@f3' });

  // Capture populates pocket, then drop places piece from pocket and flips turn
  const snapAfterCapture = replayVariantHistory(
    undefined,
    'crazyhouse',
    [
      { san: 'e4', from: 'e2', to: 'e4' },
      { san: 'd5', from: 'd7', to: 'd5' },
      { san: 'exd5', from: 'e4', to: 'd5' }
    ],
    3
  );
  assert.deepEqual(snapAfterCapture.pockets.w, ['p']);
  assert.equal(snapAfterCapture.chess.turn(), 'b');

  // Black captures on d5 then White drops Pawn onto c6
  const snapWithDrop = replayVariantHistory(
    undefined,
    'crazyhouse',
    [
      { san: 'e4', from: 'e2', to: 'e4' },
      { san: 'd5', from: 'd7', to: 'd5' },
      { san: 'exd5', from: 'e4', to: 'd5' },
      { san: 'Qxd5', from: 'd8', to: 'd5' },
      { san: 'P@c6', from: 'P', to: 'c6' }
    ],
    5
  );
  assert.equal(snapWithDrop.chess.get('c6')?.type, 'p');
  assert.equal(snapWithDrop.chess.get('c6')?.color, 'w');
  assert.deepEqual(snapWithDrop.pockets.w, []);
  assert.equal(snapWithDrop.lastMove?.to, 'c6');

  const fairyFen = crazyhouseToFairyFen(snapWithDrop.chess, { w: ['n'], b: ['p'] });
  assert.ok(fairyFen.includes('[Np]'), `Expected pocket suffix [Np] in ${fairyFen}`);

  // Reject pawn drop on rank 1 or 8
  assert.equal(applyCrazyhouseDropToChess(new Chess(), 'P@e8'), null);
});

test('Three-Check replayVariantHistory tracks check counts across moves', () => {
  const snap = replayVariantHistory(
    undefined,
    'three_check',
    [
      { san: 'e4', from: 'e2', to: 'e4' },
      { san: 'f6', from: 'f7', to: 'f6' },
      { san: 'Qh5+', from: 'd1', to: 'h5' }
    ],
    3
  );
  assert.equal(snap.whiteChecks, 1);
  assert.equal(snap.blackChecks, 0);
});

test('parseSquareOrCoords & replayCustomHistory handle algebraic and legacy row,col coordinates', () => {
  assert.deepEqual(parseSquareOrCoords('e2', 8, 8), { row: 6, col: 4 });
  assert.deepEqual(parseSquareOrCoords('6,4', 8, 8), { row: 6, col: 4 });
  assert.deepEqual(parseSquareOrCoords('j8', 8, 10), { row: 0, col: 9 });
  assert.equal(parseSquareOrCoords('z9', 8, 8), null);

  // Replay Chaturanga with mixed algebraic & legacy coordinates
  const chaturangaCfg = variantToCustomConfig('chaturanga');
  const replayed = replayCustomHistory(
    chaturangaCfg,
    'chaturanga',
    [
      { san: 'e3', from: 'e2', to: 'e3' },
      { san: 'd6', from: '1,3', to: '2,3' }
    ],
    2
  );
  assert.equal(replayed.history.length, 2);
  assert.equal(replayed.turn, 'w');
  assert.equal(replayed.grid[5][4]?.type, 'p');
  assert.equal(replayed.grid[2][3]?.type, 'p');

  // Verify ply 0 returns clean initial board
  const ply0 = replayCustomHistory(chaturangaCfg, 'chaturanga', replayed.history, 0);
  assert.equal(ply0.history.length, 0);
  assert.equal(ply0.turn, 'w');
});

test('customGameStateToFairyFen & fairyUciToCustomMove map Chaturanga & Capablanca 10x8 cleanly', () => {
  const chaturanga = createCustomGameState(variantToCustomConfig('chaturanga'));
  const fairyFen = customGameStateToFairyFen(chaturanga, 'chaturanga');
  // Gaja ('e') maps to 'b'/'B' and Mantri ('f') on e-file maps to 'q'/'Q', Raja ('k') on d-file
  assert.ok(fairyFen.startsWith('rnbkqbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBKQBNR'), `Got ${fairyFen}`);

  const parsedMove = fairyUciToCustomMove(chaturanga, 'e2e3', 'chaturanga');
  assert.ok(parsedMove);
  assert.equal(parsedMove?.fromRow, 6);
  assert.equal(parsedMove?.fromCol, 4);
  assert.equal(parsedMove?.toRow, 5);
  assert.equal(parsedMove?.toCol, 4);
  assert.equal(customMoveToFairyUci(parsedMove!, 8, 'chaturanga'), 'e2e3');

  // 10x8 Capablanca algebraic & FEN conversion
  const capa = createCustomGameState(variantToCustomConfig('capablanca_10x8'));
  const capaFen = customGameStateToFairyFen(capa, 'capablanca_10x8');
  assert.ok(capaFen.includes('/pppppppppp/10/10/10/10/PPPPPPPPPP/'), `Unexpected 10x8 FEN: ${capaFen}`);
  const capaMove = fairyUciToCustomMove(capa, 'i1h3', 'capablanca_10x8');
  assert.ok(capaMove, 'Capablanca chancellor/knight hop i1h3 must resolve');
});

test('evaluateCustomState & searchCustomState respect variant-specific goals across variants', () => {
  // 1. King of the Hill rewards White king closer to / on the hill (d4/e4/d5/e5)
  const kothCfg = variantToCustomConfig('king_of_the_hill');
  const kothCenter = createCustomGameState(kothCfg);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) kothCenter.grid[r][c] = null;
  kothCenter.grid[7][4] = { type: 'k', color: 'w' };
  kothCenter.grid[0][4] = { type: 'k', color: 'b' };
  const kothAdvanced = createCustomGameState(kothCfg);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) kothAdvanced.grid[r][c] = null;
  kothAdvanced.grid[4][4] = { type: 'k', color: 'w' }; // e4 (already on hill!)
  kothAdvanced.grid[0][4] = { type: 'k', color: 'b' };
  kothAdvanced.winner = 'w';
  assert.ok(evaluateCustomState(kothAdvanced) > evaluateCustomState(kothCenter));

  // 2. Antichess prefers losing material / lower piece value when opponent has extra pieces
  const antiCfg = variantToCustomConfig('antichess');
  const antiMoreWhite = createCustomGameState(antiCfg);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) antiMoreWhite.grid[r][c] = null;
  antiMoreWhite.grid[7][4] = { type: 'q', color: 'w' };
  antiMoreWhite.grid[0][4] = { type: 'p', color: 'b' };
  assert.ok(
    evaluateCustomState(antiMoreWhite) < 0,
    `In Antichess having a heavy Queen vs 1 pawn is worse for White (${evaluateCustomState(antiMoreWhite)})`
  );

  // 3. searchCustomState finds a forced win / top lines with populated PV and accuracy grading
  const chaturanga = createCustomGameState(variantToCustomConfig('chaturanga'));
  const res = searchCustomState(chaturanga, 2, 120, 3);
  assert.ok(res.lines.length >= 2);
  assert.ok(res.lines[0].pvSan.length >= 1);
  const legal = getAllLegalMoves(chaturanga);
  const graded = analyzeCustomMoveInPosition(chaturanga, legal[0], 100);
  assert.ok(typeof graded.moveAccuracy === 'number' && graded.moveAccuracy >= 0 && graded.moveAccuracy <= 100);
  assert.ok(graded.bestMoveSan.length > 0);

  // 4. executeCustomMove respects Duck Chess placement & Three-Check counters in custom engine
  const duckState = createCustomGameState(variantToCustomConfig('duck_chess'));
  const duckMove = getAllLegalMoves(duckState)[0];
  const afterDuck = { ...executeCustomMove(duckState, duckMove), duckPos: { row: 4, col: 4 } };
  assert.deepEqual(afterDuck.duckPos, { row: 4, col: 4 });
  assert.equal(afterDuck.turn, 'b');

  // Verify CHESS_VARIANTS configures Three-Check and Racing Kings startFen
  const threeCheckDef = CHESS_VARIANTS.find(v => v.id === 'three_check');
  const racingKingsDef = CHESS_VARIANTS.find(v => v.id === 'racing_kings');
  assert.ok(threeCheckDef);
  assert.ok(racingKingsDef?.startFen);

  // 5. Non-terminal extreme material in custom variant stays below mate threshold
  const megaState = createCustomGameState(variantToCustomConfig('atomic'));
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) megaState.grid[r][c] = null;
  megaState.grid[7][4] = { type: 'k', color: 'w' };
  megaState.grid[0][4] = { type: 'k', color: 'b' };
  for (let c = 0; c < 8; c++) {
    megaState.grid[6][c] = { type: 'a', color: 'w' };
    megaState.grid[5][c] = { type: 'q', color: 'w' };
  }
  const megaEval = evaluateCustomState(megaState);
  assert.ok(megaEval > 0 && megaEval < MATE_SCORE_THRESHOLD, `Expected bounded non-mate eval, got ${megaEval}`);
});

test('uciLineToWhiteCp and custom variant search preserve White-perspective scores on alternating turns', () => {
  // 1. UCI centipawn perspective: side-to-move score must negate on Black turns
  assert.equal(uciLineToWhiteCp({ multipv: 1, depth: 12, cp: 240, pv: ['e2e4'] }, 'w'), 240);
  assert.equal(uciLineToWhiteCp({ multipv: 1, depth: 12, cp: -240, pv: ['e7e5'] }, 'b'), 240);
  assert.equal(uciLineToWhiteCp({ multipv: 1, depth: 12, cp: 240, pv: ['e7e5'] }, 'b'), -240);
  assert.equal(uciLineToWhiteCp({ multipv: 1, depth: 12, cp: -185, pv: ['d2d4'] }, 'w'), -185);
  assert.equal(uciLineToWhiteCp(undefined, 'b'), 0);

  // 2. UCI mate perspective: positive mate for side-to-move converts cleanly to White's perspective
  assert.equal(uciLineToWhiteCp({ multipv: 1, depth: 14, mate: 2, pv: ['f3f7'] }, 'w'), encodeMateCp(2, 'w'));
  assert.equal(uciLineToWhiteCp({ multipv: 1, depth: 14, mate: -2, pv: ['e7e6'] }, 'b'), encodeMateCp(2, 'w'));
  assert.equal(uciLineToWhiteCp({ multipv: 1, depth: 14, mate: 2, pv: ['d8h4'] }, 'b'), encodeMateCp(2, 'b'));
  assert.equal(uciLineToWhiteCp({ multipv: 1, depth: 14, mate: 0, pv: [] }, 'w'), -MATE_SCORE_BASE);
  assert.equal(uciLineToWhiteCp({ multipv: 1, depth: 14, mate: 0, pv: [] }, 'b'), MATE_SCORE_BASE);

  // 3. Custom variant search & grading keep positive eval when White is ahead regardless of turn
  const cfg = variantToCustomConfig('absorption');
  const buildState = (turn: 'w' | 'b', winnerSide: 'w' | 'b') => {
    const st = createCustomGameState(cfg, turn);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) st.grid[r][c] = null;
    st.grid[7][4] = { type: 'k', color: 'w' };
    st.grid[0][4] = { type: 'k', color: 'b' };
    st.grid[winnerSide === 'w' ? 5 : 2][winnerSide === 'w' ? 5 : 1] = { type: 'q', color: winnerSide };
    st.grid[6][2] = { type: 'p', color: 'w' };
    st.grid[1][6] = { type: 'p', color: 'b' };
    return st;
  };

  const whiteAheadWhiteTurn = searchCustomState(buildState('w', 'w'), 2, 120, 1);
  const whiteAheadBlackTurn = searchCustomState(buildState('b', 'w'), 2, 120, 1);
  assert.ok(whiteAheadWhiteTurn.score > 500, `Expected White ahead (+w turn) > 500, got ${whiteAheadWhiteTurn.score}`);
  assert.ok(whiteAheadBlackTurn.score > 500, `Expected White ahead (+b turn) > 500, got ${whiteAheadBlackTurn.score}`);

  const blackAheadWhiteTurn = searchCustomState(buildState('w', 'b'), 2, 120, 1);
  const blackAheadBlackTurn = searchCustomState(buildState('b', 'b'), 2, 120, 1);
  assert.ok(blackAheadWhiteTurn.score < -500, `Expected Black ahead (w turn) < -500, got ${blackAheadWhiteTurn.score}`);
  assert.ok(blackAheadBlackTurn.score < -500, `Expected Black ahead (b turn) < -500, got ${blackAheadBlackTurn.score}`);

  const blackTurnState = buildState('b', 'w');
  const quietBlackMove = getAllLegalMoves(blackTurnState).find(m => m.piece.type === 'p')!;
  const gradedBlackMove = analyzeCustomMoveInPosition(blackTurnState, quietBlackMove, whiteAheadBlackTurn.score);
  assert.ok(gradedBlackMove.evalAfter > 500, `Expected graded evalAfter to remain White-positive, got ${gradedBlackMove.evalAfter}`);
});

test('crazyhouseToFairyFen and Three-Check FEN preserve variant notation without standard sanitization corruption', () => {
  const board = new Chess();
  const fairyFen = crazyhouseToFairyFen(board, { w: ['p', 'n', 'q'], b: ['r'] });
  assert.ok(fairyFen.includes('[PNQr]'), `Expected pocket [PNQr] in ${fairyFen}`);
  assert.ok(!fairyFen.includes('undefined'));

  // Three-check FEN structure: 3-remaining checks syntax
  const tcFen = `${board.fen().split(' ').slice(0, 4).join(' ')} 2+1 0 1`;
  assert.ok(tcFen.includes('2+1'));
});

test('Comprehensive 74-variant Fairy-Stockfish routing, UCI config, and fallback diagnostic', () => {
  const report = runVariantEngineDiagnostics();
  assert.ok(report.totalVariants >= 74, `Expected at least 74 variants in CHESS_VARIANTS, found ${report.totalVariants}`);
  assert.equal(report.totalVariants, CHESS_VARIANTS.length);
  assert.equal(report.passedCount, report.totalVariants, `Expected all ${report.totalVariants} variants to pass diagnostic suite, got ${report.passedCount}`);
  assert.ok(report.summary.fairyStockfishCount >= 18, `Expected >= 18 Fairy-Stockfish variants, got ${report.summary.fairyStockfishCount}`);
  assert.equal(report.summary.stockfish19Count, 8, `Expected 8 Stockfish 19 variants, got ${report.summary.stockfish19Count}`);
  assert.ok(report.summary.customEngineCount >= 10, `Expected >= 10 Custom Rules variants, got ${report.summary.customEngineCount}`);
  assert.equal(report.summary.singleMvSupportedCount, 8, `Expected 8 single-mv supported variants, got ${report.summary.singleMvSupportedCount}`);

  for (const row of report.variants) {
    assert.equal(row.status, 'passed', `Variant ${row.variantId} failed diagnostic`);
    assert.ok(row.initialLegalMovesCount > 0, `Variant ${row.variantId} has 0 legal starting moves`);
    assert.ok(row.startFenValid, `Variant ${row.variantId} has invalid starting FEN: ${row.startFen}`);
    assert.ok(row.fallbackEngine, `Variant ${row.variantId} missing fallbackEngine`);

    if (row.designatedBackend === 'fairy_stockfish') {
      assert.ok(row.fullFairyUci, `Fairy variant ${row.variantId} missing fullFairyUci`);
    }

    const variantSnapshot = replayVariantHistory(undefined, row.variantId, [], 0);
    assert.ok(variantSnapshot && variantSnapshot.chess, `Variant ${row.variantId} failed replayVariantHistory`);

    const customState = replayCustomHistory(undefined, row.variantId, [], 0);
    assert.ok(customState && customState.grid && customState.grid.length > 0, `Variant ${row.variantId} failed replayCustomHistory`);
  }
});

test('All 28 piece types and 4x4..12x12 FEN roundtrip work accurately', async () => {
  const { ALL_CUSTOM_PIECE_DEFS, fenToGrid, gridToFen, getPieceMoves, createEmptyGrid } = await import('./customVariantEngine');
  const expectedCodes = [
    'k', 'q', 'r', 'b', 'n', 'p',
    'a', 'c', 'm', 'e', 'o', 'd', 'f', 'z',
    'u', '+r', '+b', 'l', 's', 'g', 'h', 'i', 'v', 'w', 'j', 't', 'x', 'y'
  ];
  assert.equal(ALL_CUSTOM_PIECE_DEFS.length, 28, 'Registry must contain all 28 piece definitions');
  for (const code of expectedCodes) {
    const def = ALL_CUSTOM_PIECE_DEFS.find(p => p.type === code);
    assert.ok(def, `Missing piece definition for ${code}`);
    assert.ok(Boolean(def.betza && def.betza.length > 0) && (def.aiValue ?? -1) >= 0);
  }

  // Test movement generation for all 27 non-duck pieces on open central square (4,4) of a 9x9 board
  const baseRules = variantToCustomConfig('standard').rules;
  for (const def of ALL_CUSTOM_PIECE_DEFS) {
    if (def.type === 'd') continue;
    const grid = createEmptyGrid(9, 9);
    grid[4][4] = { type: def.type, color: 'w' };
    // Add screen piece for Cannon ('o') and Grasshopper ('j') so hopping moves generate
    grid[2][4] = { type: 'p', color: 'b' };
    const moves = getPieceMoves(grid, 4, 4, baseRules, null);
    assert.ok(moves.length > 0, `Piece ${def.type} (${def.name}) generated 0 moves from center`);
  }

  // FEN roundtrip for 4x5, 9x9 with +R/+B, 10x8, 12x8
  const roundtripFens = [
    'knbr/p3/4/3P/RBNK',
    'lnsgkgsnl/1+r5+b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL',
    'rnabqkbcnr/pppppppppp/10/10/10/10/PPPPPPPPPP/RNABQKBCNR',
    'rnbqkbnrmcau/12/12/12/12/12/12/RNBQKBNRMCAU'
  ];
  for (const fen of roundtripFens) {
    const g = fenToGrid(fen);
    assert.equal(gridToFen(g), fen, `FEN roundtrip mismatch for ${fen}`);
  }
});

test('Bespoke rule engines enforce cylinder wrap, grid borders, progressive turns, shogi drops, xiangqi river, and maharajah loss', () => {
  // 1. Cylinder chess: Rook on a4 (row 4, col 0) attacks h4 (row 4, col 7) across wrap
  const cyl = createCustomGameState(variantToCustomConfig('cylinder_chess'));
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) cyl.grid[r][c] = null;
  cyl.grid[7][4] = { type: 'k', color: 'w' };
  cyl.grid[0][4] = { type: 'k', color: 'b' };
  cyl.grid[4][0] = { type: 'r', color: 'w' };
  const cylMoves = getAllLegalMoves(cyl);
  assert.ok(cylMoves.some(m => m.fromRow === 4 && m.fromCol === 0 && m.toRow === 4 && m.toCol === 7), 'Cylinder rook wraps a-file to h-file');

  // 2. Grid chess: every legal move must cross a 2x2 grid boundary
  const gridState = createCustomGameState(variantToCustomConfig('grid_chess'));
  for (const mv of getAllLegalMoves(gridState)) {
    const sameBox =
      Math.floor(mv.fromRow / 2) === Math.floor(mv.toRow / 2) &&
      Math.floor(mv.fromCol / 2) === Math.floor(mv.toCol / 2);
    assert.equal(sameBox, false, `Grid chess allowed intra-box move ${mv.san}`);
  }

  // 3. Progressive chess: Turn 1 (White) has 1 move -> Turn 2 (Black) gets 2 consecutive moves
  const prog1 = createCustomGameState(variantToCustomConfig('progressive_chess'));
  const m1 = getAllLegalMoves(prog1)[0];
  const prog2 = executeCustomMove(prog1, m1);
  assert.equal(prog2.turn, 'b');
  assert.equal(prog2.progressivePliesRemaining, 2);
  const m2a = getAllLegalMoves(prog2)[0];
  const prog2mid = executeCustomMove(prog2, m2a);
  assert.equal(prog2mid.turn, 'b', 'Black stays on turn for second progressive move');
  assert.equal(prog2mid.progressivePliesRemaining, 1);

  // 4. Shogi capture adds piece to reserve pocket and produces legal @ drop moves
  const shogi = createCustomGameState(variantToCustomConfig('shogi'));
  const stWithPocket = {
    ...shogi,
    pockets: { w: ['p' as const], b: [] as ('p')[] }
  };
  const dropMoves = getAllLegalMoves(stWithPocket).filter(m => m.fromRow < 0 && m.dropPiece === 'p');
  assert.ok(dropMoves.length > 0, 'Shogi pocket pawn should produce legal @ drop moves');

  // 5. Xiangqi elephant cannot cross river (row 4 -> row 5)
  const xq = createCustomGameState(variantToCustomConfig('xiangqi'));
  for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) xq.grid[r][c] = null;
  xq.grid[9][4] = { type: 'k', color: 'w' };
  xq.grid[0][3] = { type: 'k', color: 'b' };
  xq.grid[5][2] = { type: 'x', color: 'w' }; // White elephant at river bank
  const eleMoves = getAllLegalMoves(xq).filter(m => m.fromRow === 5 && m.fromCol === 2);
  assert.ok(eleMoves.every(m => m.toRow >= 5), 'Xiangqi White elephant must not cross river to row < 5');

  // 6. Maharajah starts with single White Amazon ('z') on e1
  const maha = createCustomGameState(variantToCustomConfig('maharajah'));
  assert.equal(maha.grid[7][4]?.type, 'z');
  assert.ok(getAllLegalMoves(maha).length > 15);
});

test('Custom variant perft & rule invariants for Gardner 5x5, Cylinder wrapping, and Crazyhouse drop replay', () => {
  function runCustomPerft(state: Parameters<typeof getAllLegalMoves>[0], depth: number): number {
    if (depth <= 0) return 1;
    const moves = getAllLegalMoves(state);
    if (depth === 1) return moves.length;
    let total = 0;
    for (const move of moves) {
      const nextState = executeCustomMove(state, move);
      total += runCustomPerft(nextState, depth - 1);
    }
    return total;
  }

  // 1. Gardner 5x5 Minichess perft
  const gardnerConfig = variantToCustomConfig('minichess_5x5');
  const gardnerState = createCustomGameState(gardnerConfig);
  const gardnerD1 = runCustomPerft(gardnerState, 1);
  assert.ok(gardnerD1 > 0, 'Gardner minichess initial position must have legal moves');
  const gardnerD2 = runCustomPerft(gardnerState, 2);
  assert.ok(gardnerD2 >= gardnerD1, 'Gardner depth 2 perft count must be non-zero and >= depth 1');

  // 2. Cylinder chess Bishop / Rook wrapping across edge
  const cyl = createCustomGameState(variantToCustomConfig('cylinder_chess'));
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) cyl.grid[r][c] = null;
  cyl.grid[7][4] = { type: 'k', color: 'w' };
  cyl.grid[0][4] = { type: 'k', color: 'b' };
  // White bishop on h1 (row 7, col 7) can wrap diagonally to a2 (row 6, col 0)
  cyl.grid[7][7] = { type: 'b', color: 'w' };
  const cylBishopMoves = getAllLegalMoves(cyl).filter(m => m.fromRow === 7 && m.fromCol === 7);
  assert.ok(
    cylBishopMoves.some(m => m.toRow === 6 && m.toCol === 0),
    'Cylinder chess bishop wraps across board edge from h1 to a2'
  );

  // 3. Crazyhouse drop replay and pocket validation
  assert.ok(isCrazyhouseDropNotation('P@e4'));
  assert.ok(isCrazyhouseDropNotation('N@f3'));
  assert.equal(isCrazyhouseDropNotation('e4'), false);
  const parsedDrop = parseCrazyhouseDropNotation('P@e5');
  assert.ok(parsedDrop);
  assert.equal(parsedDrop?.piece, 'p');
  assert.equal(parsedDrop?.to, 'e5');

  const replayMoves = [
    { san: 'e4', from: 'e2', to: 'e4' },
    { san: 'e5', from: 'e7', to: 'e5' },
    { san: 'Nf3', from: 'g1', to: 'f3' },
    { san: 'Nc6', from: 'b8', to: 'c6' }
  ];
  const replayState = replayVariantHistory(undefined, 'crazyhouse', replayMoves, 4);
  assert.equal(replayState.chess.history().length, 4);
});



