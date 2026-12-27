import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  evaluateBoard,
  minimax,
  winChanceFromCp,
  evalBarPercentFromCp,
  formatEvaluation,
  formatEvalBar,
  formatEvalLine,
  encodeMateCp,
  decodeMateMoves,
  advanceMateAfterMove,
  clampCentipawns,
  MATE_SCORE_BASE,
  classifyMove,
  AI_BOT_PROFILES,
  MIN_AI_ELO,
  MAX_AI_ELO,
  createCustomBotProfile,
  getAIMove,
  analyzeTopLines,
  decodeMoveReasons,
  calculateAccuracyFromMoves,
  getThreatenedSquares,
  computeHumanThinkDelayMs,
  calculateSingleMoveAccuracy,
  analyzeMoveInPosition,
  analyzeCompletedGame,
  computeGamePhaseAccuracy,
  estimatePerformanceElo
} from './chessEngine';
import {
  CHESS_VARIANTS,
  generateChess960Fen,
  generateTranscendentalFen,
  checkKingOfTheHillWin,
  checkRacingKingsWin
} from './variants';
import {
  PUZZLE_DATABASE,
  getAdaptivePuzzle,
  getFilteredPuzzle,
  getPuzzleRushSequence,
  normalizePuzzleCategory,
  calculatePuzzleRatingChange,
  getLocalDailyPuzzle
} from './puzzles';
import { detectOpening } from './openings';

test('Initial chess board evaluation is approximately equal (near 0)', () => {
  const chess = new Chess();
  const evalScore = evaluateBoard(chess);
  // Both sides have symmetric material and PSTs, slight mobility difference may exist
  assert.ok(Math.abs(evalScore) < 50, `Initial eval score should be close to 0, was ${evalScore}`);
});

test('Minimax detects checkmate in 1', () => {
  // Scholar's mate setup: White queen at f3, bishop at c4, black king at e8. Move Qf7#
  const chess = new Chess('r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1');
  const result = minimax(chess, 2, -Infinity, Infinity, true);
  assert.ok(result.bestMove, 'Should find a move');
  assert.equal(result.bestMove?.from, 'f3');
  assert.equal(result.bestMove?.to, 'f7');
});

test('Minimax mate distance encodes exact mate-in-N without off-by-100 artifacts', () => {
  // Forced mate in 1 (Qxf7#) -> +M1
  const mate1 = new Chess('r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1');
  const res1 = minimax(mate1, 2, -Infinity, Infinity, true);
  assert.equal(formatEvalLine(res1.score), '+M1');
  assert.equal(formatEvalBar(res1.score), 'M1');

  // Forced mate in 2 (1.Re8+ Rxe8 2.Rxe8#, no mate in 1)
  const mate2 = new Chess('r5k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1');
  const res2 = minimax(mate2, 4, -Infinity, Infinity, true);
  const decoded = decodeMateMoves(res2.score);
  assert.equal(decoded?.winner, 'w');
  assert.equal(decoded?.moves, 2, `Expected M2, got ${formatEvalLine(res2.score)} (${res2.score})`);
});

test('Win chance and Eval Bar curve share the unified 0.00368208 Win% sigmoid (+600 ≈ 90%, +300 ≈ 75%)', () => {
  assert.equal(winChanceFromCp(0), 50);
  assert.ok(Math.abs(evalBarPercentFromCp(0) - 50) < 0.01);
  assert.ok(Math.abs(evalBarPercentFromCp(300) - 75.15) < 0.25, `Expected +3.00 to fill ~75.15%, got ${evalBarPercentFromCp(300)}`);
  assert.ok(Math.abs(evalBarPercentFromCp(-300) - 24.85) < 0.25);
  assert.ok(Math.abs(evalBarPercentFromCp(600) - 90.08) < 0.35, `Expected +6.00 to fill ~90%, got ${evalBarPercentFromCp(600)}`);
  assert.ok(Math.abs(evalBarPercentFromCp(-600) - 9.92) < 0.35);
  assert.equal(winChanceFromCp(MATE_SCORE_BASE), 100);
  assert.equal(winChanceFromCp(-MATE_SCORE_BASE), 0);
  assert.equal(evalBarPercentFromCp(0, '1-0'), 100);
  assert.equal(evalBarPercentFromCp(0, '0-1'), 0);
  assert.equal(evalBarPercentFromCp(300, '1/2-1/2'), 50);
});

test('Chess.com Eval Bar, Engine Line formatters, and mate encoding work consistently', () => {
  // Engine lines: signed, 2 decimals
  assert.equal(formatEvaluation(150), '+1.50');
  assert.equal(formatEvaluation(-80), '-0.80');
  assert.equal(formatEvaluation(0), '0.00');
  assert.equal(formatEvaluation(-2), '-0.02');
  assert.equal(formatEvaluation(encodeMateCp(3, 'w')), '+M3');
  assert.equal(formatEvaluation(encodeMateCp(3, 'b')), '-M3');
  assert.equal(formatEvaluation(0, '1-0'), '1-0');
  assert.equal(formatEvaluation(0, '0-1'), '0-1');
  assert.equal(formatEvaluation(0, '1/2-1/2'), '1/2');

  // Eval Bar: unsigned, 1 decimal, M# for mates, result strings for game-over
  assert.equal(formatEvalBar(150), '1.5');
  assert.equal(formatEvalBar(-80), '0.8');
  assert.equal(formatEvalBar(-2), '0.0');
  assert.equal(formatEvalBar(12450), '125');
  assert.equal(formatEvalBar(encodeMateCp(3, 'w')), 'M3');
  assert.equal(formatEvalBar(encodeMateCp(3, 'b')), 'M3');
  assert.equal(formatEvalBar(500, '1-0'), '1-0');
  assert.equal(formatEvalBar(-500, '0-1'), '0-1');
  assert.equal(formatEvalBar(0, '1/2-1/2'), '1/2');

  // Clamp and advanceMateAfterMove
  assert.equal(clampCentipawns(16500), 15000);
  assert.equal(clampCentipawns(25000), MATE_SCORE_BASE);
  assert.equal(advanceMateAfterMove(encodeMateCp(2, 'w'), 'w'), encodeMateCp(1, 'w'));
  assert.equal(advanceMateAfterMove(encodeMateCp(1, 'w'), 'w'), MATE_SCORE_BASE);
});

test('Classify move accurately distinguishes blunder and best move', () => {
  // From +200 to -300 is a severe blunder
  const blunderClassification = classifyMove(200, -300, 'w', false, false);
  assert.equal(blunderClassification, 'blunder');

  // Finding the top move
  const bestClassification = classifyMove(100, 150, 'w', true, false);
  assert.equal(bestClassification, 'best');
});

test('Chess960 generator produces valid 8-rank starting FEN', () => {
  const fen = generateChess960Fen();
  assert.ok(fen.length > 20);
  const parts = fen.split(' ');
  const ranks = parts[0].split('/');
  assert.equal(ranks.length, 8);
  // Should have 1 king, 2 rooks, 2 bishops, 2 knights, 1 queen in rank 1
  const rank1 = ranks[7];
  assert.equal(rank1.length, 8);
  assert.ok(rank1.includes('K'));
  assert.ok(rank1.includes('Q'));
  assert.ok(rank1.includes('R'));
  assert.ok(rank1.includes('B'));
  assert.ok(rank1.includes('N'));
});

test('King of the Hill detects victory on center squares', () => {
  const chess = new Chess();
  assert.equal(checkKingOfTheHillWin(chess), null);

  // Position with white king on e4
  const kingCenterChess = new Chess('rnbqkbnr/pppppppp/8/8/4K3/8/PPPP1PPP/RNBQ1BNR w - - 0 1');
  assert.equal(checkKingOfTheHillWin(kingCenterChess), 'w');
});

test('Racing Kings detects victory when king reaches rank 8', () => {
  const racingFen = CHESS_VARIANTS.find(v => v.id === 'racing_kings')?.startFen!;
  const chess = new Chess(racingFen);
  assert.equal(checkRacingKingsWin(chess), null);

  const kingRank8Chess = new Chess('4K3/8/8/8/8/8/8/4k3 w - - 0 1');
  assert.equal(checkRacingKingsWin(kingRank8Chess), 'w');
});

test('Adaptive puzzle algorithm adapts to user rating', () => {
  const puz1 = getAdaptivePuzzle(500);
  assert.ok(puz1.rating <= 1000);

  const puzGM = getAdaptivePuzzle(2600);
  assert.ok(puzGM.rating >= 1900);

  // Rating change math
  const gain = calculatePuzzleRatingChange(1200, 1200, true);
  assert.equal(gain, 16); // 32 * (1 - 0.5)

  const loss = calculatePuzzleRatingChange(1200, 1200, false);
  assert.equal(loss, -16);
});

test('Bot profiles are configured with valid depth and elo', () => {
  assert.ok(AI_BOT_PROFILES.length >= 6);
  for (const bot of AI_BOT_PROFILES) {
    assert.ok(bot.depth >= 1);
    assert.ok(bot.elo >= 100);
  }
});

test('15 classic + 16 signature boards, 10 app themes (dark & light), and 5 Basic + 16 Signature piece sets are configured', async () => {
  const {
    ALL_15_BOARD_THEMES,
    APP_THEME_FAMILIES,
    SIGNATURE_BOARDS,
    BASIC_CLASSIC_PIECE_SETS,
    SIGNATURE_PIECE_SETS,
    ALL_15_PIECE_SETS,
    TEXTURE_PRESETS,
    PLATING_PRESETS,
    ORNAMENT_OPTIONS,
    isBasicPieceSet,
    getBoardTheme,
    getAppTheme,
    signatureBoardFor,
    normalizeThemeSettings
  } = await import('../theme/themes');
  
  // Verify 15 Boards
  assert.equal(ALL_15_BOARD_THEMES.length, 15, 'Should have exactly 15 board themes');
  const boardIds = new Set(ALL_15_BOARD_THEMES.map(b => b.id));
  assert.equal(boardIds.size, 15, 'All 15 board IDs must be unique');
  for (const b of ALL_15_BOARD_THEMES) {
    assert.ok(b.name && b.name.length > 0);
    assert.ok(b.darkHex && b.darkHex.length > 0);
    assert.ok(b.lightHex && b.lightHex.length > 0);
    assert.equal(getBoardTheme(b.id).name, b.name);
  }

  // Verify 14 App Themes, each with a dark and a light mode
  assert.equal(APP_THEME_FAMILIES.length, 14, 'Should have exactly 14 app themes');
  const themeIds = new Set(APP_THEME_FAMILIES.map(t => t.id));
  assert.equal(themeIds.size, 14, 'All 14 app theme IDs must be unique');
  assert.equal(APP_THEME_FAMILIES.find(t => t.id === 'nordic_moss')?.name, 'Nordic Moss');
  assert.equal(APP_THEME_FAMILIES.find(t => t.id === 'royal_velvet')?.name, 'Grandmaster Crimson');
  for (const f of APP_THEME_FAMILIES) {
    assert.ok(f.name && f.name.length > 0);
    for (const mode of ['dark', 'light'] as const) {
      const t = getAppTheme(f.id, mode);
      assert.equal(t.mode, mode);
      assert.equal(t.name, f.name);
      assert.match(t.accentHex, /^#[0-9a-f]{6}$/i, 'accentHex must be 6-digit hex (alpha suffixes are appended)');
      assert.ok(t.bgHex && t.bgGradient);
    }
  }

  // Basic Classic style uses frameless classic board; every Signature piece style has a framed signature board
  assert.equal(BASIC_CLASSIC_PIECE_SETS.length, 1, 'Should have 1 Basic Classic piece style');
  assert.deepEqual(
    BASIC_CLASSIC_PIECE_SETS.map(p => p.id),
    ['basic_cburnett']
  );
  assert.equal(BASIC_CLASSIC_PIECE_SETS[0].name, 'Cburnett');
  assert.equal(SIGNATURE_PIECE_SETS.length, 16, 'Should have 16 Signature piece styles');
  assert.equal(SIGNATURE_BOARDS.length, 16, 'Should have 16 framed signature boards');
  assert.equal(ALL_15_PIECE_SETS[0].id, 'basic_cburnett');
  for (const p of ALL_15_PIECE_SETS) {
    const sig = signatureBoardFor(p.id, 'emerald');
    if (isBasicPieceSet(p.id)) {
      assert.equal(sig.id, 'emerald');
      assert.equal(sig.frame, undefined);
    } else {
      assert.equal(sig.pieceSet, p.id);
      assert.ok(sig.frame, `${p.id} signature board needs a frame`);
    }
  }

  // Verify Orbital Horizon signature board and Board Editor presets
  const orbitalBoard = signatureBoardFor('orbital_horizon');
  assert.equal(orbitalBoard.id, 'sig_orbital_horizon');
  assert.equal(orbitalBoard.frame?.ornament, 'orbital');
  assert.ok(TEXTURE_PRESETS.some(t => t.id === 'nebula_starfield'));
  assert.ok(PLATING_PRESETS.some(p => p.id === 'orbital_horizon'));
  assert.ok(ORNAMENT_OPTIONS.some(o => o.id === 'orbital'));

  // Legacy single-mode theme ids migrate to a family + mode once Studio Charcoal migration is already completed
  const migrated = normalizeThemeSettings({
    appTheme: 'rose_light',
    themeMigratedStudioCharcoal: true,
    themeMigratedLichessObsidianDefault: true
  } as unknown as Partial<import('../types/chess').UserSettings>);
  assert.equal(migrated.appTheme, 'ink_vermilion');
  assert.equal(migrated.colorMode, 'light');

  // Replaced v2 families migrate without touching the chosen mode
  const replaced = normalizeThemeSettings({
    appTheme: 'deep_ocean',
    colorMode: 'light',
    themeMigratedStudioCharcoal: true
  } as unknown as Partial<import('../types/chess').UserSettings>);
  assert.equal(replaced.appTheme, 'coral_reef');
  assert.equal(replaced.colorMode, 'light');

  // Verify 1 Basic + 16 Signature Piece Sets (17 total)
  assert.equal(ALL_15_PIECE_SETS.length, 17, 'Should have 1 Basic + 16 Signature piece styles');
  const pieceIds = new Set(ALL_15_PIECE_SETS.map(p => p.id));
  assert.equal(pieceIds.size, 17, 'All 17 piece set IDs must be unique');
  for (const p of ALL_15_PIECE_SETS) {
    assert.ok(p.name && p.tagline && p.tagline.length > 0);
    assert.ok(p.icon && p.icon.length > 0);
  }
  const migratedMerida = normalizeThemeSettings({
    pieceSet: 'basic_merida'
  } as unknown as Partial<import('../types/chess').UserSettings>);
  assert.equal(migratedMerida.pieceSet, 'basic_cburnett');
  const migratedCases = normalizeThemeSettings({
    pieceSet: 'basic_cases'
  } as unknown as Partial<import('../types/chess').UserSettings>);
  assert.equal(migratedCases.pieceSet, 'basic_cburnett');
});

test('Chaturanga variant is properly configured in CHESS_VARIANTS', () => {
  const chaturanga = CHESS_VARIANTS.find(v => v.id === 'chaturanga');
  assert.ok(chaturanga, 'Chaturanga variant must exist in CHESS_VARIANTS');
  assert.equal(chaturanga?.category, 'Historical');
  assert.ok(chaturanga?.name.includes('Chaturanga'));
  assert.ok(chaturanga?.specialRules.some(r => r.includes('Gaja') || r.includes('Elephant')));
  assert.ok(chaturanga?.specialRules.some(r => r.includes('Mantri') || r.includes('Counselor')));
});

test('Custom Variant Engine correctly handles fairy pieces, custom sizes, and bare king victory', async () => {
  const {
    getPieceMoves,
    executeCustomMove,
    DEFAULT_CUSTOM_PRESETS
  } = await import('./customVariantEngine');

  // 1. Elephant (Gaja / Alfil) leaps exactly 2 squares diagonally over any piece
  const grid: (import('../types/chess').CustomBoardSquare | null)[][] = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => null));
  grid[4][4] = { type: 'e', color: 'w' };
  // Put a piece right next to the elephant (at 3, 3) to test jumping over
  grid[3][3] = { type: 'p', color: 'w' };

  const elephantMoves = getPieceMoves(grid, 4, 4, {
    pawnDoubleStep: false,
    enPassant: false,
    castling: false,
    mandatoryCaptures: false,
    atomicExplosions: false,
    allowDuckPlacement: false,
    winConditions: { checkmate: true, centerHill: false, racingKings: false, bareKing: true, threeCheck: false }
  }, null);

  // An Elephant at (4,4) should leap to (2,2), (2,6), (6,2), (6,6) even jumping over (3,3)!
  const targetSquares = elephantMoves.map(m => `${m.toRow},${m.toCol}`);
  assert.ok(targetSquares.includes('2,2'), 'Elephant leaps over piece at (3,3) to (2,2)');
  assert.ok(targetSquares.includes('2,6'), 'Elephant leaps to (2,6)');
  assert.ok(targetSquares.includes('6,2'), 'Elephant leaps to (6,2)');
  assert.ok(targetSquares.includes('6,6'), 'Elephant leaps to (6,6)');
  assert.equal(elephantMoves.length, 4, 'Elephant on open board has exactly 4 diagonal leaps');

  // 2. Ferz / Mantri moves 1 square diagonally
  grid[4][4] = { type: 'f', color: 'w' };
  const ferzMoves = getPieceMoves(grid, 4, 4, {
    pawnDoubleStep: false,
    enPassant: false,
    castling: false,
    mandatoryCaptures: false,
    atomicExplosions: false,
    allowDuckPlacement: false,
    winConditions: { checkmate: true, centerHill: false, racingKings: false, bareKing: true, threeCheck: false }
  }, null);
  // (3,3) has a friendly pawn, so Ferz can move to (3,5), (5,3), (5,5)
  assert.equal(ferzMoves.length, 3, 'Ferz moves 1 diagonal step');

  // 3. Chancellor (Rook + Knight compound)
  grid[4][4] = { type: 'c', color: 'w' };
  const chancellorMoves = getPieceMoves(grid, 4, 4, {
    pawnDoubleStep: false,
    enPassant: false,
    castling: false,
    mandatoryCaptures: false,
    atomicExplosions: false,
    allowDuckPlacement: false,
    winConditions: { checkmate: true, centerHill: false, racingKings: false, bareKing: false, threeCheck: false }
  }, null);
  // Should have orthogonal moves + knight hops
  assert.ok(chancellorMoves.some(m => m.toRow === 4 && m.toCol === 0), 'Chancellor moves like Rook');
  assert.ok(chancellorMoves.some(m => m.toRow === 2 && m.toCol === 5), 'Chancellor jumps like Knight');

  // 4. Bare King Victory test
  const bareKingPreset = DEFAULT_CUSTOM_PRESETS[0]; // Chaturanga
  const customGrid: (import('../types/chess').CustomBoardSquare | null)[][] = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => null));
  const customState = {
    config: bareKingPreset,
    grid: customGrid,
    turn: 'w' as const,
    moveNumber: 1,
    history: [],
    duckPos: null,
    whiteChecks: 0,
    blackChecks: 0,
    winner: null
  };
  // White has King and Rook, Black has King and 1 Pawn
  customState.grid[7][4] = { type: 'k', color: 'w' };
  customState.grid[7][0] = { type: 'r', color: 'w' };
  customState.grid[0][4] = { type: 'k', color: 'b' };
  customState.grid[1][0] = { type: 'p', color: 'b' };

  // Rook captures the last Black pawn
  const captureMove = {
    fromRow: 7,
    fromCol: 0,
    toRow: 1,
    toCol: 0,
    piece: { type: 'r' as const, color: 'w' as const },
    captured: { type: 'p' as const, color: 'b' as const },
    san: 'Rxa7'
  };
  const afterCap = executeCustomMove(customState, captureMove);
  assert.equal(afterCap.winner, 'w', 'White wins by baring the Black King');
  assert.ok(afterCap.winReason?.includes('bared the opponent King'));
});

test('variantToCustomConfig produces authentic Chaturanga setup and enforces check legality', async () => {
  const {
    variantToCustomConfig,
    getAllLegalMoves,
    executeCustomMove
  } = await import('./customVariantEngine');

  const chaturangaConfig = variantToCustomConfig('chaturanga');
  assert.equal(chaturangaConfig.boardWidth, 8);
  assert.equal(chaturangaConfig.boardHeight, 8);
  assert.equal(chaturangaConfig.rules.pawnDoubleStep, false);
  assert.equal(chaturangaConfig.rules.castling, false);
  assert.equal(chaturangaConfig.rules.promotionPiece, 'f');
  assert.equal(chaturangaConfig.rules.winConditions.bareKing, true);

  // Verify White back rank has Gaja (e) on c1/f1, Raja (k) on d1, and Mantri (f) on e1
  assert.equal(chaturangaConfig.grid[7][2]?.type, 'e');
  assert.equal(chaturangaConfig.grid[7][3]?.type, 'k');
  assert.equal(chaturangaConfig.grid[7][4]?.type, 'f');
  assert.equal(chaturangaConfig.grid[7][5]?.type, 'e');

  const game = {
    config: chaturangaConfig,
    grid: chaturangaConfig.grid.map(row => row.map(sq => (sq ? { ...sq } : null))),
    turn: 'w' as const,
    moveNumber: 1,
    history: [],
    duckPos: null,
    whiteChecks: 0,
    blackChecks: 0,
    winner: null
  };
  const openingMoves = getAllLegalMoves(game);
  // 8 pawns x 1 step (no double step) + 2 knights x 2 hops + 2 Gajas x 2 diagonal leaps over pawns = 16
  assert.equal(openingMoves.length, 16, 'Chaturanga opening has 16 legal moves (single pawn steps + knight hops + Gaja leaps)');

  // Verify self-check is filtered and back-rank checkmate ends the game
  const emptyGrid: (import('../types/chess').CustomBoardSquare | null)[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null)
  );
  emptyGrid[0][7] = { type: 'k', color: 'b' };
  emptyGrid[1][6] = { type: 'p', color: 'b' };
  emptyGrid[1][7] = { type: 'p', color: 'b' };
  emptyGrid[7][4] = { type: 'k', color: 'w' };
  emptyGrid[2][0] = { type: 'r', color: 'w' };

  const mateSetup = {
    config: chaturangaConfig,
    grid: emptyGrid,
    turn: 'w' as const,
    moveNumber: 10,
    history: [],
    duckPos: null,
    whiteChecks: 0,
    blackChecks: 0,
    winner: null
  };

  const mateMove = {
    fromRow: 2,
    fromCol: 0,
    toRow: 0,
    toCol: 0,
    piece: { type: 'r' as const, color: 'w' as const },
    san: 'Ra8'
  };
  const afterMate = executeCustomMove(mateSetup, mateMove);
  assert.equal(afterMate.winner, 'w', 'Back-rank rook mate awards victory in customVariantEngine');
  assert.ok(afterMate.winReason?.includes('Checkmate'));
});

test('All 1000+ puzzles in PUZZLE_DATABASE have valid FENs and 100% legal UCI move sequences', () => {
  assert.ok(PUZZLE_DATABASE.length >= 1000, `Expected at least 1000 puzzles, found ${PUZZLE_DATABASE.length}`);
  const seenIds = new Set<string>();

  for (const puzzle of PUZZLE_DATABASE) {
    assert.ok(!seenIds.has(puzzle.id), `Duplicate puzzle ID: ${puzzle.id}`);
    seenIds.add(puzzle.id);

    const game = new Chess(puzzle.fen);
    assert.equal(game.turn(), puzzle.playerColor, `Turn mismatch for puzzle ${puzzle.id}`);
    assert.ok(puzzle.moves.length >= 1, `Puzzle ${puzzle.id} must have moves`);

    for (let i = 0; i < puzzle.moves.length; i++) {
      const uci = puzzle.moves[i];
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promotion = uci.length > 4 ? uci[4] : undefined;
      const move = game.move({ from, to, promotion });
      assert.ok(move, `Illegal move ${uci} at step ${i} in puzzle ${puzzle.id} (FEN: ${puzzle.fen})`);
    }
  }
});

test('Puzzle filtering, search query, daily fallback, and Puzzle Rush ordering work accurately', () => {
  assert.equal(normalizePuzzleCategory('Pin & Skewer'), 'Pins & Skewers');
  assert.equal(normalizePuzzleCategory('Greek Gift'), 'Sacrifices & Attack');

  const forkPuzzle = getFilteredPuzzle(1000, 'Forks & Outposts', 'all', []);
  assert.equal(forkPuzzle.category, 'Forks & Outposts');

  const masterPuzzle = getFilteredPuzzle(2400, 'All Themes', 'master', []);
  assert.ok(masterPuzzle.rating >= 2200);

  const searchMatch = getFilteredPuzzle(1500, 'All Themes', 'all', [], undefined, 'smothered');
  assert.ok(
    searchMatch.theme.toLowerCase().includes('smothered') ||
      searchMatch.description.toLowerCase().includes('smothered'),
    'Search query "smothered" must match in puzzle theme or description'
  );

  const dailyFallback = getLocalDailyPuzzle();
  assert.ok(dailyFallback.fen && dailyFallback.moves.length >= 1);

  const rush = getPuzzleRushSequence();
  assert.equal(rush.length, PUZZLE_DATABASE.length);
  for (let i = 1; i < rush.length; i++) {
    assert.ok(rush[i].rating >= rush[i - 1].rating, 'Puzzle Rush must be sorted in ascending difficulty');
  }
});

test('ECO Opening Book detects classic chess openings accurately', () => {
  const italian = detectOpening(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']);
  assert.equal(italian?.eco, 'C50');
  assert.ok(italian?.name.includes('Italian'));

  const sicilianNajdorf = detectOpening(['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6']);
  assert.equal(sicilianNajdorf?.eco, 'B90');
  assert.ok(sicilianNajdorf?.name.includes('Najdorf'));

  const empty = detectOpening([]);
  assert.equal(empty, null);
});

test('Custom AI Elo scales cleanly from 100 minimum to 3600 maximum local strength', () => {
  const lowBot = createCustomBotProfile(25);
  assert.equal(lowBot.elo, MIN_AI_ELO); // Clamped to 100
  assert.equal(lowBot.depth, 1);
  assert.ok(lowBot.blunderRate > 0.5);

  const highBot = createCustomBotProfile(5000);
  assert.equal(highBot.elo, MAX_AI_ELO); // Clamped to 3600
  assert.ok(highBot.depth >= 6);
  assert.equal(highBot.blunderRate, 0);

  // Ensure both bots produce valid moves swiftly
  const chess = new Chess('r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1');
  const lowMove = getAIMove(chess, lowBot);
  assert.ok(lowMove, '100 Elo bot returns a valid legal move');

  const maxMove = getAIMove(chess, highBot);
  assert.ok(maxMove, '3600 Elo Max bot returns a valid legal move');
  assert.equal(maxMove?.from, 'f3');
  assert.equal(maxMove?.to, 'f7'); // Finds forced Qf7# mate immediately
});

test('analyzeTopLines and decodeMoveReasons produce ranked lines and plain-English insights', () => {
  const chess = new Chess('r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1');
  const lines = analyzeTopLines(chess, 3, 3, 400);
  assert.ok(lines.length >= 2);
  assert.equal(lines[0].san, 'Qxf7#');
  assert.ok(lines[0].reasons.some(r => r.toLowerCase().includes('checkmate')));
  assert.ok(lines[0].pvSan.length >= 1);

  const startBoard = new Chess();
  const e4 = startBoard.move('e4');
  startBoard.undo();
  const reasons = decodeMoveReasons(startBoard, e4);
  assert.ok(reasons.length >= 1);
  assert.ok(reasons.some(r => r.includes('e4')));

  const acc = calculateAccuracyFromMoves(
    [
      { san: 'e4', from: 'e2', to: 'e4', classification: 'best', evalBefore: 10, evalAfter: 25 },
      { san: 'e5', from: 'e7', to: 'e5', classification: 'good', evalBefore: 25, evalAfter: 10 }
    ],
    'w'
  );
  assert.ok(acc >= 90);
});

test('74+ chess variants, Transcendental FEN, and expanded 4x4..12x12 custom configs are configured accurately', async () => {
  const { variantToCustomConfig, getAllLegalMoves } = await import('./customVariantEngine');

  assert.ok(CHESS_VARIANTS.length >= 74, `Should configure 74+ distinct chess variants, got ${CHESS_VARIANTS.length}`);
  const uniqueVariantIds = new Set(CHESS_VARIANTS.map(v => v.id));
  assert.equal(uniqueVariantIds.size, CHESS_VARIANTS.length, 'All variant IDs must be unique');

  const transFen = generateTranscendentalFen();
  const transBoard = new Chess(transFen);
  assert.equal(transBoard.turn(), 'w');
  assert.ok(transBoard.moves().length >= 16);

  const losAlamos = variantToCustomConfig('los_alamos');
  assert.equal(losAlamos.boardWidth, 6);
  assert.equal(losAlamos.boardHeight, 6);

  const gardner = variantToCustomConfig('minichess_5x5');
  assert.equal(gardner.boardWidth, 5);
  assert.equal(gardner.boardHeight, 5);

  const capablanca = variantToCustomConfig('capablanca_10x8');
  assert.equal(capablanca.boardWidth, 10);
  assert.equal(capablanca.boardHeight, 8);
  const capaMoves = getAllLegalMoves({
    config: capablanca,
    grid: capablanca.grid,
    turn: 'w',
    moveNumber: 1,
    history: [],
    duckPos: null,
    whiteChecks: 0,
    blackChecks: 0,
    winner: null
  });
  // 10 pawns * 2 steps + 2 knights * 2 + Archbishop * 2 + Chancellor * 2 = 28 moves
  assert.equal(capaMoves.length, 28, 'Capablanca 10x8 opening has 28 legal moves');

  const cannon = variantToCustomConfig('cannon_siege');
  assert.equal(cannon.boardWidth, 8);
  assert.ok(cannon.customPiecesUsed.includes('o'));
});

test('AI bot characters include distinct personas and getThreatenedSquares flags hanging pieces', () => {
  assert.ok(AI_BOT_PROFILES.length >= 9);
  const ids = new Set(AI_BOT_PROFILES.map(b => b.id));
  assert.equal(ids.size, AI_BOT_PROFILES.length);
  for (const bot of AI_BOT_PROFILES) {
    assert.ok(bot.title && bot.title.length > 0, `Bot ${bot.name} should have a character title`);
    assert.ok(bot.accentHex && bot.accentHex.startsWith('#'), `Bot ${bot.name} should have an accent color`);
  }

  // White knight on e5 is undefended and attacked by Black bishop on g7 or pawn on d6; also White queen on d4 attacked by pawn c5
  const chess = new Chess('rnbqkbnr/ppp2ppp/3p4/4N3/3Q4/8/PPPPPPPP/RNB1KB1R w KQkq - 0 4');
  const threats = getThreatenedSquares(chess, 'w');
  assert.ok(threats.includes('e5'), `Expected hanging knight on e5 to be flagged, got ${threats.join(',')}`);
});

test('computeHumanThinkDelayMs scales naturally by time control, low-clock scramble, and forcingness', () => {
  const bot = AI_BOT_PROFILES[3]; // Viktor 1250 Elo
  const complexMid = new Chess('r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 9');
  const forcedOnlyKing = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'); // Only one or two legal moves (Kg8)

  const rapidDelay = computeHumanThinkDelayMs(complexMid, bot, 600, 580, 0.5);
  const blitzDelay = computeHumanThinkDelayMs(complexMid, bot, 180, 170, 0.5);
  const bulletDelay = computeHumanThinkDelayMs(complexMid, bot, 60, 55, 0.5);
  const scrambleDelay = computeHumanThinkDelayMs(complexMid, bot, 600, 8, 0.5);
  const forcedDelay = computeHumanThinkDelayMs(forcedOnlyKing, bot, 600, 580, 0.5);

  assert.ok(rapidDelay > blitzDelay, `Rapid (${rapidDelay}ms) should exceed Blitz (${blitzDelay}ms)`);
  assert.ok(blitzDelay > bulletDelay, `Blitz (${blitzDelay}ms) should exceed Bullet (${bulletDelay}ms)`);
  assert.ok(scrambleDelay <= 720 && scrambleDelay >= 220, `Scramble (${scrambleDelay}ms) should stay brisk`);
  assert.ok(forcedDelay < rapidDelay, `Forced reply (${forcedDelay}ms) should be quicker than complex middlegame (${rapidDelay}ms)`);
  assert.ok(rapidDelay >= 2000 && rapidDelay <= 5000, `Rapid (${rapidDelay}ms) should be between 2000ms and 5000ms`);
  assert.ok(blitzDelay >= 2000 && blitzDelay <= 5000, `Blitz (${blitzDelay}ms) should be between 2000ms and 5000ms`);
  assert.ok(forcedDelay >= 2000 && forcedDelay <= 5000, `Forced (${forcedDelay}ms) should be between 2000ms and 5000ms`);
});

test('analyzeMoveInPosition classifies best move vs hanging-piece blunder and populates PV & accuracy', () => {
  // Queen takes pawn on e5 when e5 is defended by Knight on c6
  const dropFen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4Q3/8/PPPP1PPP/RNB1KBNR w KQkq - 0 3';
  const dropBoard = new Chess(dropFen);
  const qxe5 = dropBoard.move('Qxe5');
  dropBoard.undo();

  const blunderResult = analyzeMoveInPosition(dropBoard, qxe5, 80, 10);
  assert.equal(blunderResult.classification, 'blunder', `Expected Qxe5 to be blunder, got ${blunderResult.classification}`);
  assert.ok(blunderResult.moveAccuracy < 45, `Expected low move accuracy for queen blunder, got ${blunderResult.moveAccuracy}`);
  assert.ok(blunderResult.bestMoveSan && blunderResult.bestMoveSan !== 'Qxe5');
  assert.ok(blunderResult.pvSan.length >= 1);
  assert.ok(blunderResult.commentary.length > 10);

  // Mate in 1 is always top-tier & ~100% accuracy
  const mateFen = 'r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1';
  const mateBoard = new Chess(mateFen);
  const qxf7 = mateBoard.move('Qxf7#');
  mateBoard.undo();
  const bestResult = analyzeMoveInPosition(mateBoard, qxf7, 80, 12);
  assert.ok(['best', 'great', 'brilliant'].includes(bestResult.classification));
  assert.ok(bestResult.moveAccuracy >= 95);
});

test('analyzeCompletedGame, computeGamePhaseAccuracy, and estimatePerformanceElo work cleanly', () => {
  const sampleGame = new Chess();
  const rawMoves: import('../types/chess').MoveAnalysis[] = [];
  for (const san of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6']) {
    const m = sampleGame.move(san);
    rawMoves.push({
      san: m.san,
      from: m.from,
      to: m.to,
      classification: 'good',
      evalBefore: 0,
      evalAfter: 0
    });
  }
  const enriched = analyzeCompletedGame(rawMoves);
  assert.equal(enriched.length, 6);
  for (const item of enriched) {
    assert.equal(typeof item.moveAccuracy, 'number');
    assert.ok(item.bestMoveSan && item.bestMoveSan.length > 0);
    assert.ok(item.commentary && item.commentary.length > 0);
  }

  const phases = computeGamePhaseAccuracy(enriched, 'w');
  assert.ok(phases.opening !== null && phases.opening >= 50);
  assert.equal(phases.middlegame, null);

  const singleAcc = calculateSingleMoveAccuracy(50, 50, 'w', true, 'best');
  assert.equal(singleAcc, 100);
  assert.equal(calculateSingleMoveAccuracy(50, 50, 'w', true, 'brilliant'), 100);

  const winElo = estimatePerformanceElo(92, 1400, 1);
  const lossElo = estimatePerformanceElo(45, 1400, 0);
  assert.ok(winElo > 1600);
  assert.ok(lossElo < 1000);
});

test('Rule-changing custom variants (Horde, Atomic, Antichess, Checkless, Gladiator, Extinction, Absorption, Knightmare) execute legally', async () => {
  const {
    createCustomGameState,
    variantToCustomConfig,
    getAllLegalMoves,
    executeCustomMove,
    chooseSmartDuckPos
  } = await import('./customVariantEngine');

  // Horde: White starts with 36 pawns vs Black full army
  const hordeState = createCustomGameState(variantToCustomConfig('horde'));
  const hordeMoves = getAllLegalMoves(hordeState);
  assert.ok(hordeMoves.length >= 8, `Horde White opening should have legal pawn moves, got ${hordeMoves.length}`);

  // Antichess: Captures are mandatory when available
  const antiCfg = variantToCustomConfig('antichess');
  const antiGrid: (import('../types/chess').CustomBoardSquare | null)[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null)
  );
  antiGrid[4][4] = { type: 'r', color: 'w' };
  antiGrid[4][6] = { type: 'p', color: 'b' };
  const antiMoves = getAllLegalMoves({
    ...createCustomGameState(antiCfg),
    grid: antiGrid
  });
  assert.equal(antiMoves.length, 1, 'Antichess forces the single available capture');
  assert.equal(antiMoves[0].toRow, 4);
  assert.equal(antiMoves[0].toCol, 6);

  // Duck Chess: chooseSmartDuckPos picks an empty square
  const duckState = createCustomGameState(variantToCustomConfig('duck_chess'));
  const duckTarget = chooseSmartDuckPos(duckState);
  assert.ok(duckTarget !== null, 'chooseSmartDuckPos returns a valid empty square');
  assert.equal(duckState.grid[duckTarget!.row][duckTarget!.col], null);

  // Checkless: Non-checkmating check moves are filtered out
  const checklessCfg = variantToCustomConfig('checkless');
  const checklessGrid: (import('../types/chess').CustomBoardSquare | null)[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null)
  );
  checklessGrid[0][4] = { type: 'k', color: 'b' };
  checklessGrid[7][0] = { type: 'r', color: 'w' };
  checklessGrid[7][7] = { type: 'k', color: 'w' };
  const checklessMoves = getAllLegalMoves({
    ...createCustomGameState(checklessCfg),
    grid: checklessGrid
  });
  assert.ok(
    !checklessMoves.some(m => m.toRow === 0 && m.toCol === 0),
    'Checkless must forbid non-mating checking move Ra8+'
  );

  // Gladiator: Capturer receives one-turn shield, preventing immediate recapture
  const gladCfg = variantToCustomConfig('gladiator');
  const gladGrid: (import('../types/chess').CustomBoardSquare | null)[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null)
  );
  gladGrid[7][4] = { type: 'k', color: 'w' };
  gladGrid[0][4] = { type: 'k', color: 'b' };
  gladGrid[4][4] = { type: 'r', color: 'w' };
  gladGrid[3][4] = { type: 'n', color: 'b' };
  gladGrid[2][3] = { type: 'p', color: 'b' };
  const gladStart = { ...createCustomGameState(gladCfg), grid: gladGrid };
  const gladCap = getAllLegalMoves(gladStart).find(m => m.fromRow === 4 && m.fromCol === 4 && m.toRow === 3 && m.toCol === 4);
  assert.ok(gladCap, 'White rook can capture Black knight');
  const afterGlad = executeCustomMove(gladStart, gladCap!);
  assert.equal(afterGlad.shieldedPos?.row, 3);
  assert.equal(afterGlad.shieldedPos?.col, 4);
  assert.equal(afterGlad.shieldedPos?.protectedColor, 'w');
  const blackReplies = getAllLegalMoves(afterGlad);
  assert.ok(
    !blackReplies.some(m => m.toRow === 3 && m.toCol === 4),
    'Gladiator shield prevents Black pawn from immediately recapturing shielded Rook'
  );

  // Absorption: Capturing a Knight grants Knight hops to a Rook
  const absCfg = variantToCustomConfig('absorption');
  const absGrid: (import('../types/chess').CustomBoardSquare | null)[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null)
  );
  absGrid[7][4] = { type: 'k', color: 'w' };
  absGrid[0][4] = { type: 'k', color: 'b' };
  absGrid[4][4] = { type: 'r', color: 'w' };
  absGrid[4][6] = { type: 'n', color: 'b' };
  const absStart = { ...createCustomGameState(absCfg), grid: absGrid };
  const absCap = getAllLegalMoves(absStart).find(m => m.fromRow === 4 && m.fromCol === 4 && m.toRow === 4 && m.toCol === 6);
  assert.ok(absCap);
  const afterAbs = executeCustomMove(absStart, absCap!);
  assert.ok(afterAbs.grid[4][6]?.absorbed?.includes('n'), 'Rook absorbs captured Knight ability');

  // Extinction: Capturing the last enemy Pawn awards immediate win
  const extCfg = variantToCustomConfig('extinction');
  const extGrid: (import('../types/chess').CustomBoardSquare | null)[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null)
  );
  extGrid[7][4] = { type: 'k', color: 'w' };
  extGrid[0][4] = { type: 'k', color: 'b' };
  extGrid[4][0] = { type: 'r', color: 'w' };
  extGrid[2][0] = { type: 'p', color: 'b' };
  extGrid[0][7] = { type: 'r', color: 'b' };
  const extStart = { ...createCustomGameState(extCfg), grid: extGrid };
  const extCap = getAllLegalMoves(extStart).find(m => m.fromRow === 4 && m.fromCol === 0 && m.toRow === 2 && m.toCol === 0);
  assert.ok(extCap);
  const afterExt = executeCustomMove(extStart, extCap!);
  assert.equal(afterExt.winner, 'w', 'Extinction awards victory when all enemy Pawns are eliminated');
});

test('STOCKFISH_VARIANTS excludes rule-changing variants and keeps standard-rule variants', async () => {
  const { STOCKFISH_VARIANTS } = await import('./variants');
  assert.ok(STOCKFISH_VARIANTS.has('standard'));
  assert.ok(STOCKFISH_VARIANTS.has('chess960'));
  assert.ok(STOCKFISH_VARIANTS.has('transcendental'));
  assert.ok(!STOCKFISH_VARIANTS.has('crazyhouse'));
  assert.ok(!STOCKFISH_VARIANTS.has('fog_of_war'));
  assert.ok(!STOCKFISH_VARIANTS.has('atomic'));
  assert.ok(!STOCKFISH_VARIANTS.has('duck_chess'));
});

test('pgnImport parses valid PGNs, formats time controls, and rejects non-standard FEN/Variant headers', async () => {
  const { parsePgn, formatTimeControl } = await import('./pgnImport');

  assert.equal(formatTimeControl('600+5'), 'Rapid 10+5');
  assert.equal(formatTimeControl('180+0'), 'Blitz 3+0');
  assert.equal(formatTimeControl('60+0'), 'Bullet 1+0');
  assert.equal(formatTimeControl('-'), 'Imported');

  const valid = parsePgn('[Event "Club Match"]\n[White "Alice"]\n[Black "Bob"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.game.white, 'Alice');
    assert.equal(valid.game.moves.length, 7);
    assert.equal(valid.game.reason, 'checkmate');
  }

  const customFenPgn = parsePgn('[SetUp "1"]\n[FEN "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"]\n\n1... e5');
  assert.equal(customFenPgn.ok, false);

  const variantPgn = parsePgn('[Variant "Crazyhouse"]\n\n1. e4 e5');
  assert.equal(variantPgn.ok, false);
});

test('searchGlobalCatalog finds games, variants, custom variants, help topics, openings, and endgames accurately', async () => {
  const { searchGlobalCatalog } = await import('./globalSearch');
  const sampleMatches: import('../types/chess').GameHistoryItem[] = [
    {
      id: 'g-1',
      date: '2026-11-10',
      variant: 'standard',
      playerColor: 'w',
      opponentName: 'Viktor (Intermediate)',
      opponentElo: 1400,
      timeControl: 'Rapid 10+0',
      result: '1-0',
      reason: 'checkmate',
      movesCount: 28,
      pgn: '1. e4 e5 2. Nf3 Nc6'
    },
    {
      id: 'g-2',
      date: '2026-11-08',
      variant: 'king_of_the_hill',
      playerColor: 'b',
      opponentName: 'Elena (Club Player)',
      opponentElo: 900,
      timeControl: 'Blitz 5+0',
      result: '0-1',
      reason: 'variant_goal',
      movesCount: 16,
      pgn: '1. e4 e5'
    }
  ];

  // Empty query returns featured results across categories
  const defaults = searchGlobalCatalog('', { matches: sampleMatches });
  assert.ok(defaults.some(r => r.kind === 'game'));
  assert.ok(defaults.some(r => r.kind === 'variant'));
  assert.ok(defaults.some(r => r.kind === 'help'));

  // Finds game by opponent or variant name
  const gameResults = searchGlobalCatalog('viktor', { matches: sampleMatches, category: 'game' });
  assert.equal(gameResults.length, 1);
  assert.equal(gameResults[0].kind, 'game');

  const kothGame = searchGlobalCatalog('king of the hill', { matches: sampleMatches, category: 'game' });
  assert.equal(kothGame.length, 1);
  assert.equal(kothGame[0].id, 'game:g-2');

  // Finds built-in and custom variants
  const chaturanga = searchGlobalCatalog('chaturanga', { matches: sampleMatches, category: 'variant' });
  assert.ok(chaturanga.some(r => r.kind === 'variant' && r.variantId === 'chaturanga'));

  const customSearch = searchGlobalCatalog('Nebula 9x9', {
    matches: sampleMatches,
    category: 'variant',
    customVariants: [
      {
        id: 'cv-nebula',
        name: 'Nebula 9x9',
        tagline: 'Custom 9x9 test board',
        description: 'Custom test variant',
        boardWidth: 9,
        boardHeight: 9,
        grid: [],
        customPiecesUsed: ['k'],
        createdAt: '2026-11-17',
        rules: {
          castling: false,
          enPassant: false,
          pawnDoubleStep: false,
          mandatoryCaptures: false,
          atomicExplosions: false,
          allowDuckPlacement: false,
          winConditions: {
            checkmate: true,
            centerHill: false,
            racingKings: false,
            bareKing: false,
            threeCheck: false
          }
        }
      }
    ]
  });
  assert.ok(customSearch.some(r => r.kind === 'custom_variant' && r.title === 'Nebula 9x9'));

  // Finds help topics, openings, and endgames
  const e2eeHelp = searchGlobalCatalog('e2ee vault', { matches: sampleMatches, category: 'help' });
  assert.ok(
    e2eeHelp.some(
      r =>
        r.kind === 'help' &&
        r.helpTopic.action?.target.type === 'settings' &&
        r.helpTopic.action.target.tab === 'gameplay'
    )
  );

  const lucenaHelp = searchGlobalCatalog('lucena', { matches: sampleMatches, category: 'help' });
  assert.ok(
    lucenaHelp.some(
      r =>
        r.kind === 'help' &&
        r.helpTopic.action?.target.type === 'tab' &&
        r.helpTopic.action.target.tab === 'learn' &&
        r.helpTopic.action.target.learnSection === 'endgames'
    )
  );
});

test('keyboardShortcuts catalog filters cleanly and resolves global & PlayView keybindings without conflicts', async () => {
  const {
    KEYBOARD_SHORTCUTS,
    filterShortcuts,
    resolveGlobalNavigationShortcut,
    resolvePlayViewShortcut
  } = await import('./keyboardShortcuts');

  assert.ok(KEYBOARD_SHORTCUTS.length >= 20);
  const gameplayItems = filterShortcuts('flip', 'gameplay');
  assert.equal(gameplayItems.length, 1);
  assert.equal(gameplayItems[0].id, 'play-flip');

  // Global navigation shortcuts
  assert.deepEqual(resolveGlobalNavigationShortcut({ key: '?' }, { modalOpen: false }), {
    type: 'toggle_shortcuts'
  });
  assert.deepEqual(resolveGlobalNavigationShortcut({ key: '1' }, { modalOpen: false }), {
    type: 'switch_tab',
    tab: 'home'
  });
  assert.deepEqual(resolveGlobalNavigationShortcut({ key: '2' }, { modalOpen: false }), {
    type: 'switch_tab',
    tab: 'play'
  });
  assert.deepEqual(resolveGlobalNavigationShortcut({ key: '3' }, { modalOpen: false }), {
    type: 'switch_tab',
    tab: 'puzzles'
  });
  assert.deepEqual(resolveGlobalNavigationShortcut({ key: '4' }, { modalOpen: false }), {
    type: 'switch_tab',
    tab: 'learn'
  });
  assert.deepEqual(resolveGlobalNavigationShortcut({ key: '5' }, { modalOpen: false }), {
    type: 'switch_tab',
    tab: 'analyze'
  });
  assert.deepEqual(resolveGlobalNavigationShortcut({ key: ',' }, { modalOpen: false }), {
    type: 'open_settings'
  });
  assert.deepEqual(resolveGlobalNavigationShortcut({ key: 't', altKey: true }, { modalOpen: false }), {
    type: 'toggle_color_mode'
  });
  // Blocked when typing in input or when modal is open (except Escape / ?)
  assert.equal(
    resolveGlobalNavigationShortcut({ key: '1', target: { tagName: 'INPUT' } as unknown as EventTarget }, { modalOpen: false }),
    null
  );
  assert.equal(resolveGlobalNavigationShortcut({ key: '2' }, { modalOpen: true }), null);
  assert.deepEqual(resolveGlobalNavigationShortcut({ key: 'Escape' }, { modalOpen: true }), {
    type: 'close_modal'
  });

  // Play Arena gameplay shortcuts
  assert.deepEqual(resolvePlayViewShortcut({ key: 'f' }, { keyboardControl: true, hasMoves: true, modalOpen: false }), {
    type: 'flip'
  });
  assert.deepEqual(resolvePlayViewShortcut({ key: 'h' }, { keyboardControl: false, hasMoves: false, modalOpen: false }), {
    type: 'hint'
  });
  assert.deepEqual(resolvePlayViewShortcut({ key: 'u' }, { keyboardControl: false, hasMoves: true, modalOpen: false }), {
    type: 'undo'
  });
  assert.deepEqual(resolvePlayViewShortcut({ key: 'p' }, { keyboardControl: false, hasMoves: true, modalOpen: false }), {
    type: 'toggle_pause'
  });
  assert.deepEqual(resolvePlayViewShortcut({ key: 'n' }, { keyboardControl: false, hasMoves: true, modalOpen: false }), {
    type: 'new_game'
  });
  assert.deepEqual(resolvePlayViewShortcut({ key: 't' }, { keyboardControl: false, hasMoves: true, modalOpen: false }), {
    type: 'focus_notation'
  });

  // Arrow keys step history only when keyboardControl is OFF or Shift is held; [ / ] always step
  assert.equal(
    resolvePlayViewShortcut({ key: 'ArrowLeft' }, { keyboardControl: true, hasMoves: true, modalOpen: false }),
    null
  );
  assert.deepEqual(
    resolvePlayViewShortcut({ key: 'ArrowLeft', shiftKey: true }, { keyboardControl: true, hasMoves: true, modalOpen: false }),
    { type: 'history_prev' }
  );
  assert.deepEqual(
    resolvePlayViewShortcut({ key: '[' }, { keyboardControl: true, hasMoves: true, modalOpen: false }),
    { type: 'history_prev' }
  );
  assert.deepEqual(
    resolvePlayViewShortcut({ key: 'ArrowRight' }, { keyboardControl: false, hasMoves: true, modalOpen: false }),
    { type: 'history_next' }
  );
});

test('computeDailyPuzzleStreak tracks consecutive daily solves, yesterday grace window, missed-day resets, and 7-day history', async () => {
  const { computeDailyPuzzleStreak, shiftDateKey } = await import('./dailyPuzzleStreak');

  assert.equal(shiftDateKey('2026-11-18', -1), '2026-11-17');
  assert.equal(shiftDateKey('2026-03-01', -1), '2026-02-28');

  // Empty history -> 0 streak, 7 days ending today
  const empty = computeDailyPuzzleStreak(
    { solvedDates: [], dailyChallengeSolvedDates: [], bestStreak: 0 },
    '2026-11-18'
  );
  assert.equal(empty.currentStreak, 0);
  assert.equal(empty.solvedToday, false);
  assert.equal(empty.atRisk, false);
  assert.equal(empty.last7Days.length, 7);
  assert.equal(empty.last7Days[6].dateKey, '2026-11-18');
  assert.equal(empty.last7Days[6].isToday, true);

  // Solved yesterday + 2 days before, not yet today -> active 3-day streak at risk
  const graceWindow = computeDailyPuzzleStreak(
    {
      solvedDates: ['2026-11-15', '2026-11-16', '2026-11-17'],
      dailyChallengeSolvedDates: [],
      bestStreak: 2
    },
    '2026-11-18'
  );
  assert.equal(graceWindow.currentStreak, 3);
  assert.equal(graceWindow.bestStreak, 3);
  assert.equal(graceWindow.solvedToday, false);
  assert.equal(graceWindow.atRisk, true);

  // Extending today lifts currentStreak to 4 and clears atRisk
  const extendedToday = computeDailyPuzzleStreak(
    {
      solvedDates: ['2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18'],
      dailyChallengeSolvedDates: ['2026-11-18'],
      bestStreak: 3
    },
    '2026-11-18'
  );
  assert.equal(extendedToday.currentStreak, 4);
  assert.equal(extendedToday.bestStreak, 4);
  assert.equal(extendedToday.solvedToday, true);
  assert.equal(extendedToday.dailyChallengeSolvedToday, true);
  assert.equal(extendedToday.atRisk, false);

  // Broken gap (missed yesterday) resets currentStreak to 0 while keeping historical bestStreak
  const broken = computeDailyPuzzleStreak(
    {
      solvedDates: ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14'],
      dailyChallengeSolvedDates: [],
      bestStreak: 5
    },
    '2026-11-18'
  );
  assert.equal(broken.currentStreak, 0);
  assert.equal(broken.bestStreak, 5);
  assert.equal(broken.atRisk, false);
});

test('applyOddsToStandardFen removes target handicap piece and updates FEN castling availability', async () => {
  const { applyOddsToStandardFen } = await import('./odds');
  const { getLocalDailyPuzzle } = await import('./puzzles');

  const pawnOdds = new Chess(applyOddsToStandardFen('pawn', 'w'));
  assert.equal(pawnOdds.get('f2'), undefined);
  assert.equal(pawnOdds.turn(), 'w');

  const knightOdds = new Chess(applyOddsToStandardFen('knight', 'b'));
  assert.equal(knightOdds.get('b8'), undefined);
  assert.equal(knightOdds.get('b1')?.type, 'n');

  const rookOddsWhite = applyOddsToStandardFen('rook', 'w');
  assert.ok(rookOddsWhite.includes(' Kkq '), `White rook odds on a1 must strip Q castling right, got ${rookOddsWhite}`);
  const rookBoard = new Chess(rookOddsWhite);
  assert.equal(rookBoard.get('a1'), undefined);

  const queenOddsBlack = new Chess(applyOddsToStandardFen('queen', 'b'));
  assert.equal(queenOddsBlack.get('d8'), undefined);

  const d1 = getLocalDailyPuzzle('2026-11-18');
  const d1Repeat = getLocalDailyPuzzle('2026-11-18');
  const d2 = getLocalDailyPuzzle('2026-11-19');
  assert.equal(d1.id, d1Repeat.id);
  assert.ok(d1.theme.startsWith('Daily Challenge · '));
  assert.notEqual(d1.id, d2.id);
});

test('computeDragTransformOffset centers dragged piece directly beneath pointer relative to boardRect', async () => {
  const { computeDragTransformOffset } = await import('../components/ChessBoard');

  // Board container starts at (120, 80); piece rendered size is 60x60 (half = 30x30)
  // Pointer is at (250, 200) -> top-left transform must be (250 - 120 - 30, 200 - 80 - 30) = (100, 90)
  const offset = computeDragTransformOffset(250, 200, { left: 120, top: 80 }, 60, 60);
  assert.deepEqual(offset, { x: 100, y: 90 });

  // Center of piece in viewport coordinates matches pointer coordinates exactly
  assert.equal(120 + offset.x + 60 / 2, 250);
  assert.equal(80 + offset.y + 60 / 2, 200);

  // Handles non-square custom grids and subpixel client positions accurately
  const customOffset = computeDragTransformOffset(412.5, 315.5, { left: 100.5, top: 55.5 }, 50, 70);
  assert.deepEqual(customOffset, { x: 287, y: 225 });
});

test('AI bot roster offers 20+ personalities and multiple playstyles within identical Elo tiers', async () => {
  const { AI_BOT_PROFILES, scoreMoveStyleBias } = await import('./chessEngine');

  assert.ok(AI_BOT_PROFILES.length >= 20, `Expected at least 20 bots, found ${AI_BOT_PROFILES.length}`);

  const uniqueIds = new Set(AI_BOT_PROFILES.map(b => b.id));
  assert.equal(uniqueIds.size, AI_BOT_PROFILES.length, 'Bot IDs must be unique');

  const expectedCoaches = ['coach_mateo', 'coach_helena', 'coach_kenji', 'coach_soraya', 'coach_clara'];
  for (const cid of expectedCoaches) {
    const coach = AI_BOT_PROFILES.find(b => b.id === cid);
    assert.ok(coach && coach.isAdaptive === true && coach.category === 'special', `Expected coach bot ${cid}`);
  }

  // Verify matched-Elo cohorts with distinct playing styles
  const elosToCheck = [400, 850, 1250, 1600, 1950, 2350];
  for (const elo of elosToCheck) {
    const cohort = AI_BOT_PROFILES.filter(b => b.elo === elo);
    assert.ok(cohort.length >= 2, `Expected >= 2 bots at ${elo} Elo, found ${cohort.length}`);
    const styles = new Set(cohort.map(b => b.playStyle));
    assert.ok(styles.size >= 2, `Expected distinct play styles at ${elo} Elo`);
  }

  // Verify style bias awards different preferences on queen trade vs tactical check
  const tradeBoard = new Chess('3qk3/8/8/8/8/8/3Q4/4K3 w - - 0 1');
  const moves = tradeBoard.moves({ verbose: true });
  const queenTrade = moves.find(m => m.san === 'Qxd8+');
  const quietKing = moves.find(m => m.san === 'Kd1');
  assert.ok(queenTrade && quietKing);
  assert.ok(
    scoreMoveStyleBias(tradeBoard, queenTrade, 'endgame') > scoreMoveStyleBias(tradeBoard, quietKing, 'endgame'),
    'Endgame style should reward queen trade / check conversion'
  );
  assert.ok(
    scoreMoveStyleBias(tradeBoard, queenTrade, 'aggressive') > scoreMoveStyleBias(tradeBoard, quietKing, 'aggressive'),
    'Aggressive style should reward forcing checks'
  );
});

test('resolveAdaptiveBot dials difficulty down on slumps/deficits and up on hot streaks/leads', async () => {
  const { resolveAdaptiveBot } = await import('./adaptiveBot');

  const losingStreakGames = Array.from({ length: 4 }, (_, i) => ({
    id: `loss-${i}`,
    date: '2026-11-18',
    variant: 'standard' as const,
    playerColor: 'w' as const,
    opponentName: 'Test Bot',
    opponentElo: 1400,
    timeControl: 'Rapid 10+0',
    result: '0-1' as const,
    reason: 'checkmate' as const,
    movesCount: 28,
    pgn: '',
    playerAccuracy: 62,
    blundersCount: 3
  }));

  const winningStreakGames = Array.from({ length: 4 }, (_, i) => ({
    id: `win-${i}`,
    date: '2026-11-18',
    variant: 'standard' as const,
    playerColor: 'w' as const,
    opponentName: 'Test Bot',
    opponentElo: 1400,
    timeControl: 'Rapid 10+0',
    result: '1-0' as const,
    reason: 'checkmate' as const,
    movesCount: 28,
    pgn: '',
    playerAccuracy: 92,
    blundersCount: 0
  }));

  const eased = resolveAdaptiveBot({
    playerRapidElo: 1450,
    recentGames: losingStreakGames,
    posture: 'auto',
    inGameEvalCp: -320,
    playerColor: 'w',
    recentPlayerMoveAccuracies: [55, 60],
    playerBlundersInGame: 2,
    movesPlayed: 16
  });

  const sharpened = resolveAdaptiveBot({
    playerRapidElo: 1450,
    recentGames: winningStreakGames,
    posture: 'auto',
    inGameEvalCp: 260,
    playerColor: 'w',
    recentPlayerMoveAccuracies: [95, 93],
    playerBlundersInGame: 0,
    movesPlayed: 16
  });

  assert.ok(eased.effectiveElo < 1450, `Expected eased Elo < 1450, got ${eased.effectiveElo}`);
  assert.ok(sharpened.effectiveElo > 1450, `Expected sharpened Elo > 1450, got ${sharpened.effectiveElo}`);
  assert.ok(sharpened.effectiveElo - eased.effectiveElo >= 500);
  assert.ok(eased.blunderRate > sharpened.blunderRate);

  const forcedEasy = resolveAdaptiveBot({ playerRapidElo: 1450, recentGames: [], posture: 'easy' });
  const forcedHard = resolveAdaptiveBot({ playerRapidElo: 1450, recentGames: [], posture: 'hard' });
  assert.ok(forcedEasy.effectiveElo < forcedHard.effectiveElo);
});

test('fenEditor converts, edits, sanitizes castling, and validates FEN positions cleanly', async () => {
  const {
    fenToGridState,
    gridStateToFen,
    sanitizeCastlingForGrid,
    setSquarePieceInGrid,
    validateEditedPosition
  } = await import('./fenEditor');

  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const parsed = fenToGridState(startFen);
  assert.equal(parsed.turn, 'w');
  assert.deepEqual(parsed.castling, { K: true, Q: true, k: true, q: true });
  assert.equal(gridStateToFen(parsed), startFen);
  assert.equal(validateEditedPosition(startFen).valid, true);

  // Removing White's h1 rook (row 7, col 7) must strip White kingside 'K' castling right automatically
  const noH1Grid = setSquarePieceInGrid(parsed.grid, 7, 7, null);
  const noH1State = {
    ...parsed,
    grid: noH1Grid,
    castling: sanitizeCastlingForGrid(noH1Grid, parsed.castling)
  };
  assert.equal(noH1State.castling.K, false);
  assert.equal(noH1State.castling.Q, true);
  assert.equal(validateEditedPosition(gridStateToFen(noH1State)).valid, true);

  // Removing White King makes position invalid
  const noWhiteKingGrid = setSquarePieceInGrid(parsed.grid, 7, 4, null);
  const missingKingRes = validateEditedPosition(
    gridStateToFen({ ...parsed, grid: noWhiteKingGrid })
  );
  assert.equal(missingKingRes.valid, false);
  assert.ok(missingKingRes.errors.some(err => err.toLowerCase().includes('king')));

  // Pawn on rank 8 (row 0) makes position invalid
  const baseKings = fenToGridState('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
  const pawnOn8Grid = setSquarePieceInGrid(baseKings.grid, 0, 0, {
    type: 'p',
    color: 'w'
  });
  const pawnErr = validateEditedPosition(
    gridStateToFen({ ...baseKings, grid: pawnOn8Grid })
  );
  assert.equal(pawnErr.valid, false);
  assert.ok(pawnErr.errors.some(err => err.toLowerCase().includes('pawn')));
});

test('getOpeningContinuations returns valid ECO continuations without fake offline win percentages', async () => {
  const { getOpeningContinuations } = await import('./openings');

  const initial = getOpeningContinuations([]);
  assert.ok(initial.length >= 4);
  const sans = initial.map(c => c.san);
  assert.ok(sans.includes('e4') && sans.includes('d4') && sans.includes('c4') && sans.includes('Nf3'));
  for (const item of initial) {
    assert.equal(item.hasRealWinStats, false);
    assert.equal(item.whitePct + item.drawPct + item.blackPct, 0);
    assert.ok(item.sampleGames > 0);
  }

  const afterE4 = getOpeningContinuations(['e4']);
  const e4Replies = afterE4.map(c => c.san);
  assert.ok(e4Replies.includes('e5') && e4Replies.includes('c5') && e4Replies.includes('e6'));
  for (const item of afterE4) {
    assert.equal(item.hasRealWinStats, false);
  }
});

test('resolvePlayViewShortcut recognizes z for Zen Focus Mode', async () => {
  const { resolvePlayViewShortcut, KEYBOARD_SHORTCUTS } = await import('./keyboardShortcuts');
  assert.deepEqual(
    resolvePlayViewShortcut({ key: 'z' }, { keyboardControl: false, hasMoves: false, modalOpen: false }),
    { type: 'toggle_zen' }
  );
  assert.ok(KEYBOARD_SHORTCUTS.some(item => item.id === 'play-zen' && item.keys.includes('Z')));
});

test('buildAnyOnlineTimeControl supports any timestamp including sub-minute, multi-hour classical, and unlimited', async () => {
  const { buildAnyOnlineTimeControl, formatOnlineClock, getEloBucketForTimeControl } = await import('./onlineClassic');

  const ultraBullet = buildAnyOnlineTimeControl(0.25, 0, false);
  assert.equal(ultraBullet.type, 'bullet');
  assert.equal(ultraBullet.baseSeconds, 15);
  assert.equal(getEloBucketForTimeControl(ultraBullet.type), 'bulletElo');

  const blitz = buildAnyOnlineTimeControl(3, 2, false);
  assert.equal(blitz.type, 'blitz');
  assert.equal(blitz.baseSeconds, 180);
  assert.equal(blitz.incrementSeconds, 2);
  assert.equal(getEloBucketForTimeControl(blitz.type), 'blitzElo');

  const rapid = buildAnyOnlineTimeControl(10, 5, false);
  assert.equal(rapid.type, 'rapid');
  assert.equal(rapid.baseSeconds, 600);
  assert.equal(getEloBucketForTimeControl(rapid.type), 'rapidElo');

  const classical = buildAnyOnlineTimeControl(90, 30, false);
  assert.equal(classical.type, 'classical');
  assert.equal(classical.baseSeconds, 5400);
  assert.equal(getEloBucketForTimeControl(classical.type), 'classicalElo');

  const unlimited = buildAnyOnlineTimeControl(0, 0, true);
  assert.equal(unlimited.type, 'unlimited');
  assert.equal(unlimited.isUnlimited, true);
  assert.equal(formatOnlineClock(0, true), '∞');
  assert.equal(formatOnlineClock(9500, false), '0:09.5');
  assert.equal(formatOnlineClock(3661000, false), '1:01:01');
});

test('computeClassicOnlineMove enforces standard rules, turn lock, clock increment, checkmate, and Elo deltas', async () => {
  const { computeClassicOnlineMove, computeLiveClockMs, computeOnlineEloDelta, sanitizeOnlineUsername } = await import('./onlineClassic');

  const baseMatch = {
    matchId: 'm-test',
    inviteCode: 'TEST99',
    variant: 'standard' as const,
    isPublicSeek: true,
    rated: true,
    status: 'active' as const,
    creatorId: 'u1',
    creatorColorPref: 'w' as const,
    whiteUid: 'u1',
    blackUid: 'u2',
    whiteName: 'WhitePlayer',
    blackName: 'BlackPlayer',
    whiteElo: 1200,
    blackElo: 1200,
    timeControlType: 'blitz' as const,
    timeControlLabel: '3+2 Blitz',
    baseSeconds: 180,
    incrementSeconds: 2,
    isUnlimited: false,
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    pgn: '',
    lastMoveUci: '',
    lastMoveSan: '',
    movesCount: 0,
    turn: 'w' as const,
    whiteTimeMs: 180_000,
    blackTimeMs: 180_000,
    drawOfferBy: '' as const,
    takebackOfferBy: '' as const,
    winner: '' as const,
    result: '*' as const,
    reason: 'none' as const,
    rematchMatchId: '',
    createdAtMs: 1_000_000,
    lastMoveAtMs: 1_000_000,
    updatedAtMs: 1_000_000
  };

  // Black cannot move on White's turn
  assert.equal(computeClassicOnlineMove(baseMatch, 'b', 'e7', 'e5', 'q', 1_001_000), null);

  // White legal opening e4 updates turn, movesCount, and awards increment
  const m1 = computeClassicOnlineMove(baseMatch, 'w', 'e2', 'e4', 'q', 1_001_000);
  assert.ok(m1);
  assert.equal(m1.lastMoveSan, 'e4');
  assert.equal(m1.turn, 'b');
  assert.equal(m1.movesCount, 1);
  assert.equal(m1.whiteTimeMs, 182_000);

  // Elapsed clock check & flag detection after ply >= 1
  const secondTurnMatch = {
    ...baseMatch,
    ...m1,
    blackTimeMs: 5_000,
    lastMoveAtMs: 2_000_000
  };
  const flaggedClock = computeLiveClockMs(secondTurnMatch, 2_006_000);
  assert.equal(flaggedClock.blackMs, 0);
  assert.equal(flaggedClock.activeFlagged, 'b');
  // Black cannot move once flagged
  assert.equal(computeClassicOnlineMove(secondTurnMatch, 'b', 'e7', 'e5', 'q', 2_006_000), null);

  // Mate-in-1 detection (Fool's Mate)
  const foolsSetup = {
    ...baseMatch,
    fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2',
    pgn: '1. f3 e5 2. g4',
    movesCount: 3,
    turn: 'b' as const,
    lastMoveAtMs: 3_000_000
  };
  const mateTransition = computeClassicOnlineMove(foolsSetup, 'b', 'd8', 'h4', 'q', 3_001_500);
  assert.ok(mateTransition);
  assert.equal(mateTransition.status, 'finished');
  assert.equal(mateTransition.winner, 'b');
  assert.equal(mateTransition.result, '0-1');
  assert.equal(mateTransition.reason, 'checkmate');

  // Elo & sanitization checks
  assert.equal(computeOnlineEloDelta(1200, 1200, 1), 12);
  assert.equal(computeOnlineEloDelta(1200, 1200, 0.5), 0);
  assert.equal(sanitizeOnlineUsername('<script>alert(1)</script> GM'), 'scriptalert1script GM');
});

test('5 balanced coaches replace legacy Mikhail roster and adapt independently', async () => {
  const { COACH_ROSTER, DEFAULT_COACH_ID, getCoachDefinition, isCoachBotId } = await import('./coaches');
  const { resolveAdaptiveBot } = await import('./adaptiveBot');

  assert.equal(COACH_ROSTER.length, 5);
  assert.equal(DEFAULT_COACH_ID, 'coach_mateo');
  assert.deepEqual(
    COACH_ROSTER.map(c => c.archetype),
    ['tactician', 'strategist', 'opening', 'endgame', 'mentor']
  );
  for (const coach of COACH_ROSTER) {
    assert.ok(!coach.name.toLowerCase().includes('mikhail'));
    assert.ok(!coach.bio.toLowerCase().includes('mikhail'));
    assert.equal(isCoachBotId(coach.id), true);
  }
  assert.equal(getCoachDefinition('bot_adaptive_coach').id, 'coach_mateo');

  const sorayaRes = resolveAdaptiveBot({
    playerRapidElo: 1550,
    recentGames: [],
    posture: 'auto',
    coachId: 'coach_soraya'
  });
  assert.equal(sorayaRes.bot.id, 'coach_soraya');
  assert.equal(sorayaRes.bot.playStyle, 'endgame');
});

test('Studio Charcoal is the default theme with one-time migration and Basic board/piece styles sit cleanly above themed styles', async () => {
  const {
    APP_THEME_FAMILIES,
    ALL_15_BOARD_THEMES,
    ALL_15_PIECE_SETS,
    getAppTheme,
    getBoardTheme,
    normalizeThemeSettings,
    resolveBoardTheme
  } = await import('../theme/themes');

  assert.equal(APP_THEME_FAMILIES[0]?.id, 'studio_charcoal');
  assert.equal(getAppTheme('unknown_theme').id, 'studio_charcoal');
  assert.ok(APP_THEME_FAMILIES.some(t => t.id === 'ink_vermilion'));
  assert.ok(APP_THEME_FAMILIES.some(t => t.id === 'lichess_obsidian'));
  assert.ok(APP_THEME_FAMILIES.some(t => t.id === 'carbon_volt'));
  assert.equal(ALL_15_PIECE_SETS[0].id, 'basic_cburnett');
  assert.equal(ALL_15_BOARD_THEMES[0].id, 'emerald');

  const basicResolved = getBoardTheme('basic', [], 'emerald');
  assert.equal(basicResolved.id, 'emerald');
  assert.equal(basicResolved.frame, undefined);
  assert.equal(basicResolved.darkHex, '#739552');
  assert.equal(basicResolved.lightHex, '#ebecd0');

  const resolvedFromSettings = resolveBoardTheme({
    boardTheme: 'basic',
    matchBoardToPieces: true,
    pieceSet: 'basic_cburnett',
    basicClassicBoardId: 'obsidian'
  });
  assert.equal(resolvedFromSettings.id, 'obsidian');
  assert.equal(resolvedFromSettings.frame, undefined);

  // Returning user without Studio Charcoal migration migrates once to studio_charcoal
  const normalized: import('../types/chess').UserSettings | Record<string, unknown> = normalizeThemeSettings<Record<string, unknown>>({
    appTheme: 'emerald_studio',
    boardTheme: 'basic',
    basicClassicBoardId: 'wood',
    boardGradient: true
  });
  assert.equal(normalized.appTheme, 'studio_charcoal');
  assert.equal(normalized.themeMigratedObsidian, true);
  assert.equal(normalized.themeMigratedInkVermilion, true);
  assert.equal(normalized.themeMigratedStudioCharcoal, true);
  assert.equal(normalized.boardTheme, 'basic');
  assert.equal(normalized.basicClassicBoardId, 'wood');
  assert.equal(normalized.boardGradient, true);

  const migratedLegacyInk = normalizeThemeSettings<Partial<import('../types/chess').UserSettings>>({
    appTheme: 'ink_vermilion',
    themeMigratedObsidian: true,
    themeMigratedInkVermilion: true
  });
  assert.equal(migratedLegacyInk.appTheme, 'studio_charcoal');
  assert.equal(migratedLegacyInk.themeMigratedStudioCharcoal, true);

  const migratedObsidian = normalizeThemeSettings<Partial<import('../types/chess').UserSettings>>({
    appTheme: 'lichess_obsidian',
    themeMigratedObsidian: true,
    themeMigratedInkVermilion: true
  });
  assert.equal(migratedObsidian.appTheme, 'studio_charcoal');
  assert.equal(migratedObsidian.themeMigratedStudioCharcoal, true);

  // Once migrated, explicit user choices are preserved
  const preservedObsidianChoice = normalizeThemeSettings({
    appTheme: 'lichess_obsidian',
    themeMigratedObsidian: true,
    themeMigratedInkVermilion: true,
    themeMigratedStudioCharcoal: true
  });
  assert.equal(preservedObsidianChoice.appTheme, 'lichess_obsidian');

  const preservedCarbon = normalizeThemeSettings({
    appTheme: 'carbon_volt',
    themeMigratedObsidian: true,
    themeMigratedInkVermilion: true,
    themeMigratedStudioCharcoal: true,
    boardTheme: 'basic',
    basicClassicBoardId: 'emerald'
  });
  assert.equal(preservedCarbon.appTheme, 'carbon_volt');
  assert.equal(preservedCarbon.basicClassicBoardId, 'emerald');

  const gradientClassic = getBoardTheme('emerald', [], 'emerald', true);
  assert.ok(gradientClassic.squareTexture?.light?.includes('linear-gradient(135deg'));
  assert.ok(gradientClassic.squareTexture?.dark?.includes('linear-gradient(135deg'));
  assert.equal(gradientClassic.lightHex, '#ebecd0');
  assert.equal(gradientClassic.darkHex, '#739552');

  const gradientFromBasicSettings = resolveBoardTheme({
    boardTheme: 'basic',
    matchBoardToPieces: true,
    pieceSet: 'basic_cburnett',
    basicClassicBoardId: 'obsidian',
    boardGradient: true
  });
  assert.equal(gradientFromBasicSettings.id, 'obsidian');
  assert.equal(gradientFromBasicSettings.frame, undefined);
  assert.ok(gradientFromBasicSettings.squareTexture?.light?.includes('linear-gradient(135deg'));
  assert.ok(gradientFromBasicSettings.squareTexture?.dark?.includes('linear-gradient(135deg'));

  const solidFromBasicSettings = resolveBoardTheme({
    boardTheme: 'basic',
    matchBoardToPieces: true,
    pieceSet: 'basic_cburnett',
    basicClassicBoardId: 'obsidian',
    boardGradient: false
  });
  assert.equal(solidFromBasicSettings.squareTexture, undefined);

  assert.ok(APP_THEME_FAMILIES.some(t => t.id === 'smoked_onyx'));
  assert.ok(APP_THEME_FAMILIES.some(t => t.id === 'abyssal_slate'));
  assert.ok(!APP_THEME_FAMILIES.some(t => (t.id as string) === 'synthwave'));
  assert.ok(ALL_15_BOARD_THEMES.some(b => b.id === 'abyssal_slate'));
  assert.ok(!ALL_15_BOARD_THEMES.some(b => (b.id as string) === 'cyberpunk'));

  assert.equal(getAppTheme('synthwave').id, 'smoked_onyx');
  assert.equal(getBoardTheme('cyberpunk' as import('../types/chess').BoardThemeId).id, 'abyssal_slate');
  assert.ok(!getAppTheme('smoked_onyx', 'dark').bgGradient.includes('transparent 65%'));
  assert.ok(!getAppTheme('abyssal_slate', 'dark').bgGradient.includes('transparent 65%'));

  const migratedCyberSettings = normalizeThemeSettings<Record<string, unknown>>({
    appTheme: 'synthwave',
    boardTheme: 'cyberpunk',
    basicClassicBoardId: 'cyberpunk',
    themeMigratedObsidian: true,
    themeMigratedInkVermilion: true,
    themeMigratedStudioCharcoal: true
  });
  assert.equal(migratedCyberSettings.appTheme, 'smoked_onyx');
  assert.equal(migratedCyberSettings.boardTheme, 'abyssal_slate');
  assert.equal(migratedCyberSettings.basicClassicBoardId, 'abyssal_slate');

  // Every theme family (dark + light) must provide 3 valid crisp hex colors:
  // Canvas (bgHex), Primary Accent (accentHex), and vivid Secondary Accent (accent2Hex)
  assert.equal(APP_THEME_FAMILIES.length, 14);
  for (const family of APP_THEME_FAMILIES) {
    for (const mode of ['dark', 'light'] as const) {
      const palette = family[mode];
      assert.match(palette.bgHex, /^#[0-9a-fA-F]{6}$/, `${family.id}.${mode}.bgHex must be 6-digit hex`);
      assert.match(palette.accentHex, /^#[0-9a-fA-F]{6}$/, `${family.id}.${mode}.accentHex must be 6-digit hex`);
      assert.match(palette.accent2Hex, /^#[0-9a-fA-F]{6}$/, `${family.id}.${mode}.accent2Hex must be 6-digit hex`);
      assert.notEqual(
        palette.accent2Hex.toLowerCase(),
        palette.cardSecondaryHex.toLowerCase(),
        `${family.id}.${mode}.accent2Hex must be a secondary accent, not a card tint`
      );
      assert.notEqual(
        palette.accent2Hex.toLowerCase(),
        palette.bgHex.toLowerCase(),
        `${family.id}.${mode}.accent2Hex must be distinct from bgHex`
      );
    }
  }
  assert.equal(getAppTheme('blueprint', 'light').accent2Hex, '#0284c7');

  const visualDefaults = normalizeThemeSettings<Partial<import('../types/chess').UserSettings>>({
    themeMigratedStudioCharcoal: true,
    wallpaperIntensity: 180
  });
  assert.equal(visualDefaults.motionPreset, 'subtle');
  assert.equal(visualDefaults.wallpaperEffect, 'auto');
  assert.equal(visualDefaults.wallpaperIntensity, 100);
  assert.equal(visualDefaults.enable3dTilt, true);
  assert.equal(visualDefaults.enableParallax, true);
  assert.equal(visualDefaults.enableFilmGrain, true);

  const { DEFAULT_WALLPAPER_BY_THEME, resolveWallpaperEffect, WallpaperLayers, AmbientWallpaper } =
    await import('../components/ui/AmbientWallpaper');
  for (const family of APP_THEME_FAMILIES) {
    assert.ok(
      DEFAULT_WALLPAPER_BY_THEME[family.id],
      `${family.id} must have a default wallpaper effect`
    );
    assert.equal(
      resolveWallpaperEffect(family.id, 'auto'),
      DEFAULT_WALLPAPER_BY_THEME[family.id]
    );
    assert.equal(resolveWallpaperEffect(family.id, 'grid'), 'grid');
  }

  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { ThemeProvider } = await import('../context/ThemeContext');
  const { TiltCard } = await import('../components/ui/TiltCard');
  const { CountUp } = await import('../components/ui/CountUp');

  const baseSettings = normalizeThemeSettings<import('../types/chess').UserSettings>({
    appTheme: 'royal_velvet',
    colorMode: 'dark',
    boardTheme: 'basic',
    basicClassicBoardId: 'wood',
    boardGradient: false,
    matchBoardToPieces: false,
    customBoards: [],
    pieceSet: 'basic_cburnett',
    kingFinial: 'crescent',
    soundEnabled: true,
    soundVolume: 0.6,
    hapticsEnabled: true,
    batterySaver: false,
    motionPreset: 'subtle',
    wallpaperEffect: 'aurora',
    wallpaperIntensity: 75,
    enable3dTilt: true,
    enableParallax: true,
    enableFilmGrain: true,
    evalBarPosition: 'left',
    boardSize: 100,
    showLiveEval: true,
    showCoordinates: 'inside',
    showBestMoveArrow: true,
    autoQueen: false,
    moveInputMethod: 'both',
    keyboardControl: false,
    notationInput: false,
    autoFlipLocal2P: false,
    premoveMode: 'infinite',
    aiThinkingMode: 'human',
    highlightLegalMoves: true,
    engineMaxDepth: 16
  });

  // 1) Distinct rendered markup for every selectable wallpaper preset
  const presetHtml = new Map<string, string>();
  for (const preset of ['aurora', 'beams', 'grid', 'starfield', 'caustics', 'grain'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(ThemeProvider, {
        settings: { ...baseSettings, wallpaperEffect: preset },
        children: React.createElement(AmbientWallpaper)
      })
    );
    assert.ok(
      html.includes(`data-gm-wallpaper="${preset}"`),
      `AmbientWallpaper should stamp active preset "${preset}"`
    );
    presetHtml.set(preset, html);
  }
  assert.notEqual(presetHtml.get('aurora'), presetHtml.get('beams'));
  assert.notEqual(presetHtml.get('grid'), presetHtml.get('starfield'));
  assert.notEqual(presetHtml.get('caustics'), presetHtml.get('grain'));
  assert.ok(presetHtml.get('aurora')!.includes('gm-wall-aurora-a'));
  assert.ok(presetHtml.get('beams')!.includes('gm-wall-beams'));
  assert.ok(presetHtml.get('grid')!.includes('gm-wall-grid'));
  assert.ok(presetHtml.get('starfield')!.includes('gm-wall-starfield'));
  assert.ok(presetHtml.get('caustics')!.includes('gm-wall-caustics'));

  // 2) Intensity 0 hides wallpaper layer while 100 produces visible non-zero layer
  const sampleTheme = getAppTheme('royal_velvet', 'dark');
  const zeroHtml = renderToStaticMarkup(
    React.createElement(WallpaperLayers, {
      theme: sampleTheme,
      effect: 'aurora',
      intensityPercent: 0,
      enableFilmGrain: false,
      effectiveMotion: 'subtle'
    })
  );
  const maxHtml = renderToStaticMarkup(
    React.createElement(WallpaperLayers, {
      theme: sampleTheme,
      effect: 'aurora',
      intensityPercent: 100,
      enableFilmGrain: false,
      effectiveMotion: 'full'
    })
  );
  assert.ok(zeroHtml.includes('opacity:0'), 'Intensity 0 should hide wallpaper layer');
  assert.ok(maxHtml.includes('opacity:1'), 'Intensity 100 should activate wallpaper layer');
  assert.notEqual(zeroHtml, maxHtml);

  // 3) Film grain toggle turns [data-gm-film-grain="on"] off even on Grain-default theme
  const grainOnHtml = renderToStaticMarkup(
    React.createElement(WallpaperLayers, {
      theme: getAppTheme('lichess_obsidian', 'dark'),
      effect: 'grain',
      intensityPercent: 65,
      enableFilmGrain: true,
      effectiveMotion: 'subtle'
    })
  );
  const grainOffHtml = renderToStaticMarkup(
    React.createElement(WallpaperLayers, {
      theme: getAppTheme('lichess_obsidian', 'dark'),
      effect: 'grain',
      intensityPercent: 65,
      enableFilmGrain: false,
      effectiveMotion: 'subtle'
    })
  );
  assert.ok(grainOnHtml.includes('data-gm-film-grain="on"'));
  assert.ok(!grainOffHtml.includes('data-gm-film-grain="on"'));

  // 4) Motion Off hard-stops animation classes and TiltCard cursor highlight layers
  const motionOffWall = renderToStaticMarkup(
    React.createElement(WallpaperLayers, {
      theme: sampleTheme,
      effect: 'aurora',
      intensityPercent: 75,
      enableFilmGrain: true,
      effectiveMotion: 'off'
    })
  );
  assert.ok(!motionOffWall.includes('gm-wall-aurora-a'), 'Motion Off must strip wallpaper keyframe classes');

  const tiltOnHtml = renderToStaticMarkup(
    React.createElement(ThemeProvider, {
      settings: { ...baseSettings, enable3dTilt: true, motionPreset: 'full' },
      children: React.createElement(TiltCard, {
        children: React.createElement(
          React.Fragment,
          null,
          React.createElement('span', null, 'Hero'),
          React.createElement(CountUp, { value: 1842, suffix: '%' })
        )
      })
    })
  );
  const tiltOffHtml = renderToStaticMarkup(
    React.createElement(ThemeProvider, {
      settings: { ...baseSettings, enable3dTilt: false, motionPreset: 'full' },
      children: React.createElement(TiltCard, {
        children: React.createElement('span', null, 'Hero')
      })
    })
  );
  assert.ok(tiltOnHtml.includes('--tilt-mx'), 'TiltCard enabled renders specular border & sheen layers');
  assert.ok(tiltOnHtml.includes('1842%'), 'CountUp renders formatted target value');
  assert.ok(!tiltOffHtml.includes('--tilt-mx'), 'Disabling 3D hero tilt removes tilt sheen layers');

  // 5) SettingsModal renders Visual Effects & Motion controls + Live Preview
  const { SettingsModal } = await import('../components/SettingsModal');
  const modalSettings = normalizeThemeSettings({
    ...baseSettings,
    wallpaperEffect: 'beams',
    wallpaperIntensity: 80,
    motionPreset: 'full'
  });
  const modalHtml = renderToStaticMarkup(
    React.createElement(ThemeProvider, {
      settings: modalSettings,
      children: React.createElement(SettingsModal, {
        settings: modalSettings,
        isOpen: true,
        onClose: () => {},
        onSaveSettings: () => {},
        fullDataPayload: {},
        onRestoreDataPayload: () => {},
        initialTab: 'customization'
      })
    })
  );
  assert.ok(modalHtml.includes('Visual Effects &amp; Motion'));
  assert.ok(modalHtml.includes('beams wallpaper preview'));
  assert.ok(modalHtml.includes('80%'));
  assert.ok(modalHtml.includes('aria-label="Motion quality"'));
  assert.ok(modalHtml.includes('aria-label="Wallpaper style"'));
  assert.ok(modalHtml.includes('id="gm-wallpaper-intensity"'));
  assert.ok(modalHtml.includes('3D hero tilt'));
  assert.ok(modalHtml.includes('Cursor parallax'));
  assert.ok(modalHtml.includes('Film grain'));
});

test('Aimchess 360 scouting computes 6 pillars and extracts Weakness Workouts', async () => {
  const { buildScoutingReport360, classifyBlunderMotif } = await import('./scouting360');

  assert.equal(
    classifyBlunderMotif({
      san: 'Nxd5',
      from: 'f6',
      to: 'd5',
      classification: 'blunder',
      evalBefore: 40,
      evalAfter: -260,
      commentary: '10. Nxd5?? leaves the knight undefended'
    }),
    'Hanging Piece / Loose Square'
  );
  assert.equal(
    classifyBlunderMotif({
      san: 'Rf1',
      from: 'a1',
      to: 'f1',
      classification: 'blunder',
      evalBefore: 20,
      evalAfter: -19000,
      commentary: '22. Rf1?? misses mate threat'
    }),
    'Missed Checkmate / Mate Threat'
  );

  const sampleProfile: import('../types/chess').UserProfile = {
    id: 'u-scout',
    username: 'Tester',
    title: 'Club Player',
    avatarSeed: 'T',
    ratings: { bullet: 1300, blitz: 1350, rapid: 1400, puzzles: 1380, variants: 1200 },
    ratingHistory: { bullet: [], blitz: [], rapid: [], puzzles: [], variants: [] },
    stats: {
      gamesPlayed: 1,
      wins: 0,
      draws: 0,
      losses: 1,
      puzzlesSolved: 10,
      puzzlesAttempted: 12,
      highestRating: 1400,
      currentStreak: 0
    },
    settings: {
      appTheme: 'carbon_volt',
      colorMode: 'dark',
      boardTheme: 'basic',
      basicClassicBoardId: 'emerald',
      activeCoachId: 'coach_mateo',
      matchBoardToPieces: true,
      customBoards: [],
      pieceSet: 'basic_cburnett',
      kingFinial: 'crescent',
      soundEnabled: true,
      soundVolume: 0.5,
      hapticsEnabled: true,
      batterySaver: false,
      evalBarPosition: 'left',
      boardSize: 100,
      showLiveEval: true,
      showCoordinates: 'outside',
      showBestMoveArrow: true,
      autoQueen: true,
      moveInputMethod: 'both',
      keyboardControl: false,
      notationInput: true,
      autoFlipLocal2P: false,
      premoveMode: '2',
      aiThinkingMode: 'human',
      highlightLegalMoves: true,
      engineMaxDepth: 12
    }
  };

  const report = buildScoutingReport360(sampleProfile, [
    {
      id: 'g-scout-1',
      date: '2026-12-01',
      variant: 'standard',
      playerColor: 'w',
      opponentName: 'Viktor',
      opponentElo: 1350,
      timeControl: 'Rapid 10+0',
      result: '0-1',
      reason: 'checkmate',
      movesCount: 6,
      pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5',
      playerAccuracy: 74,
      blundersCount: 1,
      analyzedMoves: [
        {
          san: 'e4',
          from: 'e2',
          to: 'e4',
          classification: 'best',
          evalBefore: 20,
          evalAfter: 25,
          moveAccuracy: 98,
          bestMoveSan: 'e4',
          bestMoveFrom: 'e2',
          bestMoveTo: 'e4',
          commentary: 'Solid central advance'
        },
        {
          san: 'e5',
          from: 'e7',
          to: 'e5',
          classification: 'good',
          evalBefore: 25,
          evalAfter: 20
        },
        {
          san: 'Nf3',
          from: 'g1',
          to: 'f3',
          classification: 'blunder',
          evalBefore: 80,
          evalAfter: -220,
          moveAccuracy: 22,
          bestMoveSan: 'd4',
          bestMoveFrom: 'd2',
          bestMoveTo: 'd4',
          commentary: 'Hanging pawn on d4 allowed counterplay'
        }
      ]
    }
  ]);

  assert.equal(report.pillars.length, 6);
  assert.ok(report.overallScore >= 0 && report.overallScore <= 100);
  assert.ok(report.workouts.length >= 1);
  assert.equal(report.workouts[0].bestMoveSan, 'd4');
});

test('Courses library validates 45 classic chess books across 5 categories with legal sequences and SM-2 mastery', async () => {
  const {
    COURSE_LIBRARY,
    buildCourseChapterTimeline,
    computeBookStats,
    getCourseChapterKey,
    isChapterDue,
    recordChapterPractice,
    recordChapterImplementWin,
    markChapterLearned
  } = await import('./courses');
  const { resolveGlobalNavigationShortcut } = await import('./keyboardShortcuts');
  const { searchGlobalCatalog } = await import('./globalSearch');

  // Keyboard shortcut '6' routes directly to the 6th Courses pillar
  assert.deepEqual(resolveGlobalNavigationShortcut({ key: '6' }, { modalOpen: false }), {
    type: 'switch_tab',
    tab: 'courses'
  });

  // Global search indexes all 45 classic books
  const mySystemResults = searchGlobalCatalog('My System', { matches: [], category: 'help' });
  assert.ok(
    mySystemResults.some(
      r =>
        r.kind === 'help' &&
        r.helpTopic.action?.target.type === 'tab' &&
        r.helpTopic.action.target.tab === 'courses' &&
        r.helpTopic.action.target.courseBookId === 'book-my-system'
    )
  );

  // Verify exact 45 books across 5 balanced categories (9 each)
  assert.equal(COURSE_LIBRARY.length, 45);
  const byCategory: Record<string, number> = {};
  const uniqueBookIds = new Set<string>();
  for (const book of COURSE_LIBRARY) {
    uniqueBookIds.add(book.id);
    byCategory[book.category] = (byCategory[book.category] ?? 0) + 1;
    assert.ok(book.chapters.length >= 1, `Book ${book.id} needs >=1 chapter`);
    for (const ch of book.chapters) {
      const board = new Chess(ch.startFen);
      for (const san of ch.moves) {
        const mv = board.move(san);
        assert.ok(mv, `Move ${san} in ${book.id}:${ch.id} must be legal`);
      }
      const timeline = buildCourseChapterTimeline(ch);
      assert.equal(timeline.length, ch.moves.length);
    }
  }
  assert.equal(uniqueBookIds.size, 45);
  assert.deepEqual(byCategory, {
    Openings: 9,
    Tactics: 9,
    Strategy: 9,
    Endgames: 9,
    Classics: 9
  });

  // Lucena study sequence (regression test for Rd4 vs invalid Rc4)
  const lucena = new Chess('1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1');
  for (const san of ['Rd1+', 'Ke7', 'Rd4', 'Rb2', 'Kc7', 'Rc2+', 'Kb6', 'Rb2+', 'Kc6', 'Rc2+', 'Kb5', 'Rb2+', 'Rb4']) {
    assert.ok(lucena.move(san), `Lucena move ${san} must be legal`);
  }

  // Mock localStorage to verify SM-2 scheduling and book stats cleanly
  const store = new Map<string, string>();
  const prevStorage = (globalThis as { localStorage?: unknown }).localStorage;
  (globalThis as { localStorage: Storage }).localStorage = {
    getItem: k => store.get(k) ?? null,
    setItem: (k, v) => { store.set(k, v); },
    removeItem: k => { store.delete(k); },
    clear: () => { store.clear(); },
    key: i => Array.from(store.keys())[i] ?? null,
    get length() { return store.size; }
  };

  try {
    const book = COURSE_LIBRARY[0];
    const ch = book.chapters[0];
    const key = getCourseChapterKey(book.id, ch.id);
    const day0 = new Date('2026-12-01T10:00:00Z');

    let map = markChapterLearned(book.id, ch.id, true, day0);
    assert.equal(map[key].learned, true);
    assert.equal(isChapterDue(map[key], day0.getTime() + 1000), true);

    map = recordChapterPractice(book.id, ch.id, true, day0);
    assert.equal(map[key].streak, 1);
    assert.equal(map[key].intervalDays, 1);
    assert.equal(isChapterDue(map[key], day0.getTime() + 1000), false);
    assert.equal(isChapterDue(map[key], day0.getTime() + 2 * 86400 * 1000), true);

    const day2 = new Date('2026-12-03T10:00:00Z');
    map = recordChapterPractice(book.id, ch.id, true, day2);
    assert.equal(map[key].streak, 2);
    assert.equal(map[key].intervalDays, 3);

    map = recordChapterImplementWin(book.id, ch.id);
    assert.equal(map[key].implementWins, 1);

    const stats = computeBookStats(book, map, day2.getTime());
    assert.equal(stats.learnedCount, 1);
    assert.equal(stats.masteredCount, 1);
    assert.equal(stats.implementWins, 1);
    assert.ok(stats.masteryPct >= 50);
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    } else {
      (globalThis as { localStorage?: unknown }).localStorage = prevStorage;
    }
  }
});

test('MASTER_GAMES all play legally through chess.js including highlight alternatives', async () => {
  const { Chess } = await import('chess.js');
  const { MASTER_GAMES } = await import('./masterGames');

  assert.equal(MASTER_GAMES.length, 12);
  for (const game of MASTER_GAMES) {
    assert.ok(game.startPlyForGuess >= 0 && game.startPlyForGuess < game.moves.length);
    const board = new Chess();
    for (let ply = 0; ply < game.moves.length; ply++) {
      const highlight = game.highlights[ply];
      if (highlight?.goodAlternatives) {
        for (const alt of highlight.goodAlternatives) {
          const altBoard = new Chess(board.fen());
          assert.ok(altBoard.move(alt), `Alternative ${alt} at ply ${ply} in ${game.id} must be legal`);
        }
      }
      const mv = board.move(game.moves[ply]);
      assert.ok(mv, `Move ${game.moves[ply]} at ply ${ply} in ${game.id} must be legal`);
    }
  }
});

test('openingRepertoire parseSanOrPgnMoves parses numbered PGN cleanly and rejects invalid moves', async () => {
  const { parseSanOrPgnMoves } = await import('./openingRepertoire');

  const ok = parseSanOrPgnMoves('[Event "Test"] 1. e4 e5 2. Nf3 Nc6 3. Bb5 {Ruy Lopez} a6 1-0');
  assert.deepEqual(ok.moves, ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
  assert.equal(ok.error, undefined);

  const bare = parseSanOrPgnMoves('d4 d5 c4 e6 Nc3 Nf6');
  assert.deepEqual(bare.moves, ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6']);

  const bad = parseSanOrPgnMoves('1. e4 e5 2. Qh8');
  assert.ok(bad.error && bad.error.length > 0);
});

test('blunderBuster extracts real Win% > 25% blunders from played games with zero fake starter drills', async () => {
  const { Chess } = await import('chess.js');
  const blunderMod = await import('./blunderBuster');
  assert.equal('STARTER_BLUNDER_DRILLS' in blunderMod, false);

  const drills = blunderMod.extractBlunderDrills([
    {
      id: 'm-blunder-1',
      date: '2026-12-05',
      variant: 'standard',
      playerColor: 'w',
      opponentName: 'Club Rival',
      opponentElo: 1250,
      timeControl: 'Rapid 10+0',
      result: '0-1',
      reason: 'resignation',
      movesCount: 3,
      pgn: '1. e4 e5 2. Bc4 Nc6 3. a3 Nf6',
      analyzedMoves: [
        { san: 'e4', from: 'e2', to: 'e4', classification: 'book', evalBefore: 20, evalAfter: 25 },
        { san: 'e5', from: 'e7', to: 'e5', classification: 'book', evalBefore: 25, evalAfter: 20 },
        { san: 'Bc4', from: 'f1', to: 'c4', classification: 'good', evalBefore: 20, evalAfter: 18 },
        { san: 'Nc6', from: 'b8', to: 'c6', classification: 'good', evalBefore: 18, evalAfter: 20 },
        {
          san: 'a3',
          from: 'a2',
          to: 'a3',
          classification: 'blunder',
          evalBefore: 220,
          evalAfter: -180,
          bestMoveSan: 'Qh5',
          bestMoveFrom: 'd1',
          bestMoveTo: 'h5'
        }
      ]
    }
  ]);

  assert.equal(drills.length, 1);
  assert.equal(drills[0].playedSan, 'a3');
  assert.equal(drills[0].bestSan, 'Qh5');
  assert.ok(drills[0].winLossPct > 25);
  const verifyBoard = new Chess(drills[0].fen);
  assert.ok(verifyBoard.move(drills[0].bestSan));
});

test('globalSearch discovers new cool features and SOUND_PACKS defines all 5 acoustic profiles', async () => {
  const { searchGlobalCatalog } = await import('./globalSearch');
  const { SOUND_PACKS } = await import('../utils/sound');

  assert.deepEqual(
    SOUND_PACKS.map(p => p.id),
    ['classic', 'crystal', 'arcade', 'retro_arcade', 'felt']
  );

  const gmSearch = searchGlobalCatalog('guess the move', { matches: [], category: 'help' });
  assert.ok(
    gmSearch.some(
      r =>
        r.kind === 'help' &&
        r.helpTopic.action?.target.type === 'tab' &&
        r.helpTopic.action.target.learnSection === 'guess_gm'
    )
  );

  const battleSearch = searchGlobalCatalog('puzzle battle', { matches: [], category: 'help' });
  assert.ok(
    battleSearch.some(
      r =>
        r.kind === 'help' &&
        r.helpTopic.action?.target.type === 'tab' &&
        r.helpTopic.action.target.puzzlesSection === 'battle'
    )
  );

  const blunderSearch = searchGlobalCatalog('blunder buster', { matches: [], category: 'help' });
  assert.ok(
    blunderSearch.some(
      r =>
        r.kind === 'help' &&
        r.helpTopic.action?.target.type === 'tab' &&
        r.helpTopic.action.target.analyzeSection === 'blunders'
    )
  );

  const woodpeckerSearch = searchGlobalCatalog('woodpecker', { matches: [], category: 'help' });
  assert.ok(woodpeckerSearch.some(r => r.kind === 'help' && r.helpTopic.id === 'help-woodpecker-streak'));

  const sparringSearch = searchGlobalCatalog('live sparring', { matches: [], category: 'help' });
  assert.ok(sparringSearch.some(r => r.kind === 'help' && r.helpTopic.id === 'help-noctie-live-sparring'));

  const passportSearch = searchGlobalCatalog('endgame passport', { matches: [], category: 'help' });
  assert.ok(passportSearch.some(r => r.kind === 'help' && r.helpTopic.id === 'help-endgame-passport'));
});

test('Massive content upgrade: 1560+ puzzles, Woodpecker/Streak, 150+ ECO lines, 24 openings, 20 traps, 20 drills, and 41 AI profiles', async () => {
  const { EXTRA_PUZZLE_BANK } = await import('./puzzleBankExtra');
  const { WOODPECKER_SETS, getWoodpeckerPuzzles, getPuzzleStreakNext } = await import('./woodpecker');
  const { OPENING_BOOK, OPENING_BOOK_COUNT } = await import('./openings');
  const { OPENING_REPERTOIRE } = await import('./openingRepertoire');
  const { OPENING_TRAPS } = await import('./openingTraps');
  const { ENDGAME_DRILLS } = await import('./endgameDrills');

  assert.ok(EXTRA_PUZZLE_BANK.length >= 500);
  assert.ok(PUZZLE_DATABASE.length >= 1550);
  for (const puz of EXTRA_PUZZLE_BANK) {
    const board = new Chess(puz.fen);
    for (const uci of puz.moves) {
      const mv = board.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined
      });
      assert.ok(mv, `Puzzle ${puz.id} move ${uci} must be legal`);
    }
  }

  assert.equal(WOODPECKER_SETS.length, 3);
  for (const set of WOODPECKER_SETS) {
    const deck = getWoodpeckerPuzzles(set.id);
    assert.equal(deck.length, set.count);
    const uniqueIds = new Set(deck.map(p => p.id));
    assert.equal(uniqueIds.size, set.count);
  }
  const streakFirst = getPuzzleStreakNext(0, []);
  const streakFifth = getPuzzleStreakNext(15, [streakFirst.id]);
  assert.ok(streakFirst && streakFifth && streakFirst.id !== streakFifth.id);

  assert.ok(OPENING_BOOK_COUNT >= 145 && OPENING_BOOK.length === OPENING_BOOK_COUNT);
  for (const entry of OPENING_BOOK) {
    const b = new Chess();
    for (const san of entry.moves) {
      assert.ok(b.move(san), `Opening book move ${san} in ${entry.eco} ${entry.name} must be legal`);
    }
  }
  assert.equal(detectOpening(['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5'])?.name, 'Sicilian Defense: Sveshnikov');

  assert.equal(OPENING_REPERTOIRE.length, 24);
  for (const line of OPENING_REPERTOIRE) {
    const b = new Chess();
    for (const san of line.moves) {
      assert.ok(b.move(san), `Repertoire move ${san} in ${line.id} must be legal`);
    }
  }

  assert.equal(OPENING_TRAPS.length, 20);
  for (const trap of OPENING_TRAPS) {
    const b = new Chess();
    for (const san of trap.line) {
      assert.ok(b.move(san), `Trap move ${san} in ${trap.id} must be legal`);
    }
  }

  assert.equal(ENDGAME_DRILLS.length, 35);
  const drillIds = new Set<string>();
  for (const drill of ENDGAME_DRILLS) {
    assert.ok(!drillIds.has(drill.id), `Duplicate drill ID ${drill.id}`);
    drillIds.add(drill.id);
    const b = new Chess(drill.fen);
    assert.equal(b.turn(), drill.side);
    assert.equal(b.isGameOver(), false, `Drill ${drill.id} must not start over`);
    assert.ok(['Foundations', 'Technical Endings', 'Master Conversions'].includes(drill.tier));
  }

  assert.equal(AI_BOT_PROFILES.length, 41);
});

test('All 5 coaches resolve independently with unique names, ratings, opening lines, voices, and preserved accents', async () => {
  const { COACH_ROSTER, formatCoachMoveVoice, pickCoachOpeningMove } = await import('./coaches');
  const { resolveAdaptiveBot } = await import('./adaptiveBot');
  const { resolveViewportTier } = await import('../hooks/useViewportTier');

  assert.equal(new Set(COACH_ROSTER.map(c => c.id)).size, 5);
  assert.equal(new Set(COACH_ROSTER.map(c => c.name)).size, 5);
  assert.equal(new Set(COACH_ROSTER.map(c => c.baseElo)).size, 5);
  assert.equal(new Set(COACH_ROSTER.map(c => c.accentHex)).size, 5);

  // Validate every curated coach opening line contains legal moves
  for (const coach of COACH_ROSTER) {
    assert.ok(coach.openingLines.length >= 2, `${coach.name} should have multiple opening lines`);
    for (const line of coach.openingLines) {
      const board = new Chess();
      for (const san of line) {
        assert.ok(board.move(san), `Coach ${coach.name} opening move ${san} must be legal`);
      }
    }
  }

  // Under identical baseline input, every coach resolves to its own bot identity, Elo bias, playstyle, and accent
  const resolved = COACH_ROSTER.map(coach =>
    resolveAdaptiveBot({
      playerRapidElo: 1450,
      recentGames: [],
      posture: 'auto',
      coachId: coach.id
    })
  );

  assert.equal(new Set(resolved.map(r => r.bot.id)).size, 5);
  assert.equal(new Set(resolved.map(r => r.bot.name)).size, 5);
  assert.equal(new Set(resolved.map(r => r.bot.elo)).size, 5);
  assert.equal(new Set(resolved.map(r => r.bot.accentHex)).size, 5);

  for (let i = 0; i < COACH_ROSTER.length; i++) {
    assert.equal(resolved[i].bot.id, COACH_ROSTER[i].id);
    assert.equal(resolved[i].bot.accentHex, COACH_ROSTER[i].accentHex);
    assert.ok(resolved[i].bot.name.includes(COACH_ROSTER[i].name));
  }

  // Opening move picker returns coach-repertoire moves and refuses non-coach bots
  const freshBoard = new Chess();
  const mateoMove = pickCoachOpeningMove(freshBoard, 'coach_mateo');
  assert.ok(mateoMove && mateoMove.from === 'e2' && mateoMove.to === 'e4');
  assert.equal(pickCoachOpeningMove(freshBoard, 'bot_viktor'), null);

  // Voice commentary differs per coach
  const voices = new Set(
    COACH_ROSTER.map(c => formatCoachMoveVoice(c.id, 'blunder', 'Drops the bishop on c4.'))
  );
  assert.equal(voices.size, 5);

  // Three-tier viewport classifier boundaries
  assert.equal(resolveViewportTier(375), 'phone');
  assert.equal(resolveViewportTier(767), 'phone');
  assert.equal(resolveViewportTier(768), 'tablet');
  assert.equal(resolveViewportTier(1024), 'tablet');
  assert.equal(resolveViewportTier(1199), 'tablet');
  assert.equal(resolveViewportTier(1200), 'desktop');
  assert.equal(resolveViewportTier(1440), 'desktop');
});

test('Cloud studio sync merge handles first Google sign-in, seed adoption, offline conflict merge, and Firestore payload limits', async () => {
  const {
    emptyProgressSnapshot,
    toFirestoreSafeCustomVariant,
    fromFirestoreSafeCustomVariant,
    mergeStudioData,
    buildFirestoreStudioStatePayload,
    buildFirestoreGameRecordPayload
  } = await import('./cloudSyncMerge');
  type UserProfile = import('../types/chess').UserProfile;
  type UserSettings = import('../types/chess').UserSettings;
  type GameHistoryItem = import('../types/chess').GameHistoryItem;
  type CustomVariantConfig = import('../types/chess').CustomVariantConfig;

  const defaultSettings: UserSettings = {
    appTheme: 'carbon_volt',
    colorMode: 'dark',
    boardTheme: 'basic',
    matchBoardToPieces: false,
    customBoards: [],
    pieceSet: 'neo',
    kingFinial: 'crescent',
    soundEnabled: true,
    soundVolume: 0.65,
    hapticsEnabled: true,
    batterySaver: false,
    evalBarPosition: 'left',
    boardSize: 100,
    showLiveEval: true,
    showCoordinates: 'inside',
    showBestMoveArrow: true,
    autoQueen: true,
    moveInputMethod: 'both',
    keyboardControl: true,
    notationInput: false,
    autoFlipLocal2P: false,
    premoveMode: '2',
    aiThinkingMode: 'human',
    highlightLegalMoves: true,
    engineMaxDepth: 10
  };

  const makeSeedProfile = (): UserProfile => ({
    id: 'local-user',
    username: 'GrandmasterPilot',
    title: '',
    avatarSeed: 'n',
    ratings: { bullet: 1220, blitz: 1340, rapid: 1450, puzzles: 1520, variants: 1380 },
    ratingHistory: {
      bullet: [{ date: '2026-01-01', elo: 1220 }],
      blitz: [{ date: '2026-01-01', elo: 1340 }],
      rapid: [{ date: '2026-01-01', elo: 1450 }],
      puzzles: [{ date: '2026-01-01', elo: 1520 }],
      variants: [{ date: '2026-01-01', elo: 1380 }]
    },
    stats: {
      gamesPlayed: 24,
      wins: 16,
      draws: 3,
      losses: 5,
      puzzlesSolved: 48,
      puzzlesAttempted: 52,
      highestRating: 1520,
      currentStreak: 3
    },
    settings: { ...defaultSettings }
  });

  const seedMatch: GameHistoryItem = {
    id: 'seed-game-1',
    date: '2026-01-01',
    variant: 'standard',
    playerColor: 'w',
    opponentName: 'SeedBot',
    opponentElo: 1200,
    timeControl: 'Rapid 10+0',
    result: '1-0',
    reason: 'checkmate',
    movesCount: 20,
    pgn: '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0'
  };

  const realLocalMatch: GameHistoryItem = {
    id: 'match/real:1',
    date: '2026-12-01',
    variant: 'standard',
    playerColor: 'w',
    opponentName: 'Viktor',
    opponentElo: 1500,
    timeControl: 'Blitz 5+0',
    result: '1-0',
    reason: 'checkmate',
    movesCount: 30,
    pgn: '1. d4 d5 1-0',
    analyzedMoves: [
      { san: 'd4', from: 'd2', to: 'd4', classification: 'best', evalBefore: 20, evalAfter: 25 }
    ]
  };

  // 1. First Google sign-in (no cloudState yet): preserves guest progress, sanitizes displayName, excludes seed games from upload
  const firstSignIn = mergeStudioData({
    uid: 'uid_google_1',
    googleDisplayName: 'Magnus * Guest! 99',
    googleEmail: 'magnus@example.com',
    localProfile: makeSeedProfile(),
    localMatches: [seedMatch, realLocalMatch],
    localProgress: { ...emptyProgressSnapshot(), visionBest: 19 },
    defaultSettings,
    cloudState: null,
    cloudGames: []
  });
  assert.equal(firstSignIn.shouldWriteCloudState, true);
  assert.equal(firstSignIn.mergedProfile.id, 'uid_google_1');
  assert.match(firstSignIn.mergedProfile.username, /^[a-zA-Z0-9_ .-]{2,32}$/);
  assert.equal(firstSignIn.mergedProgress.visionBest, 19);
  assert.equal(firstSignIn.gamesToUpload.length, 1);
  assert.equal(firstSignIn.gamesToUpload[0].id, 'match_real_1');

  // 2. Existing cloud user with unmodified local seed profile adopts cloud ratings/stats cleanly
  const returningSeedDevice = mergeStudioData({
    uid: 'uid_google_2',
    localProfile: makeSeedProfile(),
    localMatches: [seedMatch],
    localProgress: emptyProgressSnapshot(),
    defaultSettings,
    cloudState: {
      uid: 'uid_google_2',
      username: 'CloudGM',
      title: 'GM',
      avatarSeed: 'q',
      ratings: { bullet: 1610, blitz: 1720, rapid: 1850, puzzles: 1910, variants: 1540 },
      ratingHistory: {
        bullet: [{ date: '2026-11-10', elo: 1610 }],
        blitz: [{ date: '2026-11-10', elo: 1720 }],
        rapid: [{ date: '2026-11-10', elo: 1850 }],
        puzzles: [{ date: '2026-11-10', elo: 1910 }],
        variants: [{ date: '2026-11-10', elo: 1540 }]
      },
      stats: {
        gamesPlayed: 80,
        wins: 55,
        draws: 10,
        losses: 15,
        puzzlesSolved: 140,
        puzzlesAttempted: 160,
        highestRating: 1910,
        currentStreak: 7
      },
      settings: { autoQueen: false },
      progress: { visionBest: 42, defeatedBots: ['bot_viktor'] }
    },
    cloudGames: [{ ...realLocalMatch, id: 'cloud_game_1', date: '2026-11-20' }]
  });
  assert.equal(returningSeedDevice.shouldWriteCloudState, false);
  assert.equal(returningSeedDevice.mergedProfile.username, 'CloudGM');
  assert.equal(returningSeedDevice.mergedProfile.ratings.rapid, 1850);
  assert.equal(returningSeedDevice.mergedProfile.stats.gamesPlayed, 80);
  assert.equal(returningSeedDevice.mergedProfile.settings.autoQueen, false);
  assert.equal(returningSeedDevice.mergedProgress.visionBest, 42);
  assert.equal(returningSeedDevice.mergedMatches.length, 1);
  assert.equal(returningSeedDevice.mergedMatches[0].id, 'cloud_game_1');
  assert.equal(returningSeedDevice.gamesToUpload.length, 0);

  // 3. Offline local progress + CustomVariantConfig 2D grid conversion merges without nested arrays
  const customVar: CustomVariantConfig = {
    id: 'cv_1',
    name: 'Mini Grid',
    tagline: '5x5',
    description: 'Compact tactical chess',
    boardWidth: 5,
    boardHeight: 5,
    grid: [
      [{ type: 'k', color: 'b' }, null],
      [null, { type: 'k', color: 'w' }]
    ],
    rules: {
      pawnDoubleStep: false,
      enPassant: false,
      castling: false,
      mandatoryCaptures: false,
      atomicExplosions: false,
      allowDuckPlacement: false,
      winConditions: {
        checkmate: true,
        centerHill: false,
        racingKings: false,
        bareKing: false,
        threeCheck: false
      }
    },
    customPiecesUsed: ['k'],
    createdAt: '2026-12-01T00:00:00.000Z'
  };
  const safeVar = toFirestoreSafeCustomVariant(customVar);
  assert.equal('grid' in (safeVar as unknown as Record<string, unknown>), false);
  assert.ok(Array.isArray(safeVar.gridRows) && !Array.isArray(safeVar.gridRows[0]));
  const roundTrippedVar = fromFirestoreSafeCustomVariant(safeVar);
  assert.deepEqual(roundTrippedVar.grid, customVar.grid);

  const offlineProfile = makeSeedProfile();
  offlineProfile.username = 'OfflineHero';
  offlineProfile.ratings.blitz = 1950;
  offlineProfile.stats.currentStreak = 12;

  const conflictMerge = mergeStudioData({
    uid: 'uid_google_3',
    localProfile: offlineProfile,
    localMatches: [realLocalMatch],
    localProgress: {
      ...emptyProgressSnapshot(),
      achievements: { first_win: '2026-12-01' },
      defeatedBots: ['bot_aria'],
      customVariants: [safeVar]
    },
    defaultSettings,
    cloudState: {
      uid: 'uid_google_3',
      username: 'CloudHero',
      title: 'FM',
      avatarSeed: 'k',
      ratings: { bullet: 1600, blitz: 1700, rapid: 1800, puzzles: 1900, variants: 1500 },
      ratingHistory: {
        bullet: [],
        blitz: [{ date: '2026-11-01', elo: 1700 }],
        rapid: [],
        puzzles: [],
        variants: []
      },
      stats: {
        gamesPlayed: 40,
        wins: 25,
        draws: 5,
        losses: 10,
        puzzlesSolved: 60,
        puzzlesAttempted: 75,
        highestRating: 1900,
        currentStreak: 4
      },
      settings: {},
      progress: {
        achievements: { first_win: '2026-10-01', tactical_eye: '2026-10-05' },
        defeatedBots: ['bot_viktor']
      }
    },
    cloudGames: [{ ...realLocalMatch, id: 'match_real_1', analyzedMoves: [] }]
  });
  assert.equal(conflictMerge.shouldWriteCloudState, true);
  assert.equal(conflictMerge.mergedProfile.ratings.blitz, 1950);
  assert.equal(conflictMerge.mergedProfile.stats.highestRating, 1950);
  assert.equal(conflictMerge.mergedProfile.stats.currentStreak, 12);
  assert.equal(conflictMerge.mergedProgress.achievements.first_win, '2026-10-01');
  assert.equal(conflictMerge.mergedProgress.achievements.tactical_eye, '2026-10-05');
  assert.deepEqual(new Set(conflictMerge.mergedProgress.defeatedBots), new Set(['bot_viktor', 'bot_aria']));
  assert.equal(conflictMerge.mergedProgress.customVariants.length, 1);
  assert.equal(conflictMerge.mergedMatches.length, 1);
  assert.equal(conflictMerge.mergedMatches[0].analyzedMoves?.length, 1);

  // 4. Payload builders enforce Firestore rules caps and strip undefined
  const studioPayload = buildFirestoreStudioStatePayload(
    'uid_google_3',
    conflictMerge.mergedProfile,
    conflictMerge.mergedProgress
  );
  assert.ok(Object.keys(studioPayload.settings as Record<string, unknown>).length <= 45);
  assert.ok(Object.keys(studioPayload.progress as Record<string, unknown>).length <= 30);

  const hugeGame: GameHistoryItem = {
    ...realLocalMatch,
    analyzedMoves: Array.from({ length: 450 }, (_, idx) => ({
      san: idx % 2 === 0 ? 'Nf3' : 'Nf6',
      from: 'g1',
      to: 'f3',
      classification: 'good',
      evalBefore: 0,
      evalAfter: 0,
      commentary: undefined
    }))
  };
  const gamePayload = buildFirestoreGameRecordPayload('uid_google_3', hugeGame);
  assert.equal(gamePayload.id, 'match_real_1');
  assert.equal((gamePayload.analyzedMoves as unknown[]).length, 400);
  assert.equal(
    'commentary' in ((gamePayload.analyzedMoves as Record<string, unknown>[])[0]),
    false
  );
});

test('Built-in chessEngine maintains White-perspective evaluation across alternating turns', () => {
  // White ahead by a full Queen, identical pieces on both White-to-move and Black-to-move turns
  const whiteUpW = new Chess('4k3/p4ppp/8/8/8/3Q4/P4PPP/4K3 w - - 0 1');
  const whiteUpB = new Chess('4k3/p4ppp/8/8/8/3Q4/P4PPP/4K3 b - - 0 1');
  assert.ok(evaluateBoard(whiteUpW) > 500);
  assert.ok(evaluateBoard(whiteUpB) > 500);

  const linesWhiteUpW = analyzeTopLines(whiteUpW, 2, 1, 120);
  const linesWhiteUpB = analyzeTopLines(whiteUpB, 2, 1, 120);
  assert.ok(linesWhiteUpW[0].scoreCp > 500, `White up on White turn should be >500, got ${linesWhiteUpW[0].scoreCp}`);
  assert.ok(linesWhiteUpB[0].scoreCp > 500, `White up on Black turn should stay >500, got ${linesWhiteUpB[0].scoreCp}`);

  // Black ahead by a full Queen on both White-to-move and Black-to-move turns
  const blackUpW = new Chess('4k3/p4ppp/3q4/8/8/8/P4PPP/4K3 w - - 0 1');
  const blackUpB = new Chess('4k3/p4ppp/3q4/8/8/8/P4PPP/4K3 b - - 0 1');
  assert.ok(evaluateBoard(blackUpW) < -500);
  assert.ok(evaluateBoard(blackUpB) < -500);

  const linesBlackUpW = analyzeTopLines(blackUpW, 2, 1, 120);
  const linesBlackUpB = analyzeTopLines(blackUpB, 2, 1, 120);
  assert.ok(linesBlackUpW[0].scoreCp < -500, `Black up on White turn should be <-500, got ${linesBlackUpW[0].scoreCp}`);
  assert.ok(linesBlackUpB[0].scoreCp < -500, `Black up on Black turn should stay <-500, got ${linesBlackUpB[0].scoreCp}`);

  // Move grading preserves White-perspective sign when Black moves while behind
  const blackReply = whiteUpB.move('a5');
  whiteUpB.undo();
  const graded = analyzeMoveInPosition(whiteUpB, blackReply, linesWhiteUpB[0].scoreCp, 2);
  assert.ok(graded.evalAfter > 500, `evalAfter after Black move while down a Queen must stay >500, got ${graded.evalAfter}`);
});

test('Expected Points classifier enforces Chess.com 10 labels, EPL clamping, forced-reply guard, and Book/Miss/Brilliant/Great rules', async () => {
  const { classifyAndFormatMove, formatGameAnalysisJsonReport, STANDARD_BADGE_TOKENS } = await import('./moveClassifier');
  const { isSanSequenceInOpeningBook } = await import('./openings');
  const { CLASSIFICATION_META } = await import('../components/MoveClassificationBadge');

  // Opening book prefix check: theoretical vs non-theoretical
  assert.equal(isSanSequenceInOpeningBook(['e4', 'e5', 'Nf3']), true);
  assert.equal(isSanSequenceInOpeningBook(['e4', 'h5']), false);

  // 1. Book only when isBookMove is true in balanced opening
  const bookRes = classifyAndFormatMove({
    gameContext: { variant: 'standard' },
    color: 'white',
    san: 'e4',
    expectedPointsBefore: 0.52,
    expectedPointsAfter: 0.52,
    legalMoveCount: 20,
    isBookMove: true,
    plyIndex: 0
  });
  assert.equal(bookRes.classification, 'Book');
  assert.deepEqual(bookRes.badge, {
    label: 'Book',
    symbol: '📖',
    accentHex: '#A8825E',
    ariaLabel: 'Book (📖): e4'
  });

  // Non-theoretical early move must never be Book
  const nonBookEarly = classifyAndFormatMove({
    gameContext: { variant: 'standard' },
    color: 'black',
    san: 'h5',
    expectedPointsBefore: 0.48,
    expectedPointsAfter: 0.41,
    legalMoveCount: 20,
    isBookMove: false,
    plyIndex: 1
  });
  assert.notEqual(nonBookEarly.classification, 'Book');
  assert.equal(nonBookEarly.classification, 'Inaccuracy');

  // 2. Miss when opponentNextReply.missedOpportunityForMover is true and the winning shot was missed
  const missRes = classifyAndFormatMove({
    gameContext: { variant: 'standard' },
    color: 'white',
    san: 'Be2',
    bestMoveSan: 'Qxh7+',
    expectedPointsBefore: 0.78,
    expectedPointsAfter: 0.55,
    secondBestExpectedPoints: 0.45,
    legalMoveCount: 24,
    isBookMove: false,
    opponentNextReply: { missedOpportunityForMover: true }
  });
  assert.equal(missRes.classification, 'Miss');
  assert.equal(missRes.badge.accentHex, '#EF4444');
  assert.equal(missRes.badge.symbol, '✕');

  // 3. Brilliant requires ALL 4 criteria: #1 engine move (<=2% loss), genuine sacrifice (never routine recapture), Win% >= 55% (or forced draw from lost), and #2 alternative drops >= 12%
  const brilliantRes = classifyAndFormatMove({
    gameContext: { variant: 'standard' },
    color: 'white',
    san: 'Bxh7+',
    expectedPointsBefore: 0.62,
    expectedPointsAfter: 0.64,
    secondBestExpectedPoints: 0.45,
    legalMoveCount: 28,
    isBookMove: false,
    materialChange: { moverMaterialLost: 330, isUnfavorableTrade: true, hasTacticalCompensation: true },
    isSacrifice: true
  });
  assert.equal(brilliantRes.classification, 'Brilliant');
  assert.equal(brilliantRes.epl, 0); // clamped from -0.02
  assert.equal(brilliantRes.expectedPointsBefore, 0.62);
  assert.equal(brilliantRes.expectedPointsAfter, 0.64);

  // Routine recapture must NEVER become Brilliant
  const routineRecapture = classifyAndFormatMove({
    gameContext: { variant: 'standard' },
    color: 'white',
    san: 'Qxd4',
    expectedPointsBefore: 0.62,
    expectedPointsAfter: 0.63,
    secondBestExpectedPoints: 0.45,
    legalMoveCount: 28,
    materialChange: { moverMaterialLost: 100, isRoutineRecapture: true, hasTacticalCompensation: true },
    isSacrifice: true
  });
  assert.notEqual(routineRecapture.classification, 'Brilliant');

  // Canonical Brilliant criteria do not require a MultiPV #2 gap; a genuine sacrifice in a playable position qualifies.
  const sacrificeWithModestGap = classifyAndFormatMove({
    gameContext: { variant: 'standard' },
    color: 'white',
    san: 'Bxh7+',
    expectedPointsBefore: 0.62,
    expectedPointsAfter: 0.64,
    secondBestExpectedPoints: 0.56,
    legalMoveCount: 28,
    materialChange: { moverMaterialLost: 330, isUnfavorableTrade: true, hasTacticalCompensation: true },
    isSacrifice: true
  });
  assert.equal(sacrificeWithModestGap.classification, 'Brilliant');

  // Already completely winning (>0.90) should not become Brilliant
  const alreadyWinningSac = classifyAndFormatMove({
    gameContext: { variant: 'standard' },
    color: 'white',
    san: 'Qxf7+',
    expectedPointsBefore: 0.95,
    expectedPointsAfter: 0.96,
    secondBestExpectedPoints: 0.75,
    legalMoveCount: 20,
    isBookMove: false,
    materialChange: { moverMaterialLost: 900, hasTacticalCompensation: true },
    isSacrifice: true
  });
  assert.notEqual(alreadyWinningSac.classification, 'Brilliant');

  // 4. Forced-reply guard: legalMoveCount === 1 and epl === 0 -> Best (never Great, never "Forced")
  const forcedReply = classifyAndFormatMove({
    gameContext: { variant: 'standard' },
    color: 'black',
    san: 'Kh8',
    expectedPointsBefore: 0.25,
    expectedPointsAfter: 0.52, // huge shift, but only 1 legal move!
    legalMoveCount: 1,
    isBookMove: false
  });
  assert.equal(forcedReply.classification, 'Best');
  assert.notEqual(forcedReply.classification as string, 'Forced');

  // 5. Baseline EPL thresholds: Best, Excellent, Good, Inaccuracy, Mistake, Blunder
  assert.equal(
    classifyAndFormatMove({ expectedPointsBefore: 0.55, expectedPointsAfter: 0.55, legalMoveCount: 18 }).classification,
    'Best'
  );
  assert.equal(
    classifyAndFormatMove({ expectedPointsBefore: 0.55, expectedPointsAfter: 0.52, legalMoveCount: 18 }).classification,
    'Excellent'
  );
  assert.equal(
    classifyAndFormatMove({ expectedPointsBefore: 0.55, expectedPointsAfter: 0.48, legalMoveCount: 18 }).classification,
    'Inaccuracy'
  );
  assert.equal(
    classifyAndFormatMove({ expectedPointsBefore: 0.55, expectedPointsAfter: 0.43, legalMoveCount: 18 }).classification,
    'Mistake'
  );
  assert.equal(
    classifyAndFormatMove({ expectedPointsBefore: 0.55, expectedPointsAfter: 0.35, legalMoveCount: 18 }).classification,
    'Mistake'
  );
  assert.equal(
    classifyAndFormatMove({ expectedPointsBefore: 0.55, expectedPointsAfter: 0.25, legalMoveCount: 18 }).classification,
    'Blunder'
  );

  // 6. Variant rules: Antichess material loss does not trigger Brilliant/Blunder by itself; KotH/Three-Check/Atomic/Crazyhouse state shift -> Great
  const antichessGiveaway = classifyAndFormatMove({
    gameContext: { variant: 'antichess' },
    color: 'white',
    san: 'Qxd7',
    expectedPointsBefore: 0.65,
    expectedPointsAfter: 0.67,
    legalMoveCount: 4,
    materialChange: { moverMaterialLost: 800, isUnfavorableTrade: true }
  });
  assert.equal(antichessGiveaway.classification, 'Best');
  assert.notEqual(antichessGiveaway.classification, 'Brilliant');

  for (const variantName of ['kingOfTheHill', 'threeCheck', 'atomic', 'crazyhouse', 'racingKings']) {
    const res = classifyAndFormatMove({
      gameContext: { variant: variantName },
      color: 'white',
      san: 'Ke4',
      expectedPointsBefore: 0.58,
      expectedPointsAfter: 0.70,
      legalMoveCount: 12,
      variantStateShift: true
    });
    assert.equal(res.classification, 'Great', `Expected variantStateShift in ${variantName} to yield Great`);
  }

  // 7. Badge metadata and JSON export structure match exact schema
  for (const key of Object.keys(STANDARD_BADGE_TOKENS) as Array<keyof typeof STANDARD_BADGE_TOKENS>) {
    assert.equal(CLASSIFICATION_META[key].label, STANDARD_BADGE_TOKENS[key].label);
    assert.equal(CLASSIFICATION_META[key].symbol, STANDARD_BADGE_TOKENS[key].symbol);
    assert.equal(CLASSIFICATION_META[key].hex, STANDARD_BADGE_TOKENS[key].accentHex);
  }

  const report = formatGameAnalysisJsonReport([
    {
      san: 'e4',
      from: 'e2',
      to: 'e4',
      classification: 'book',
      evalBefore: 15,
      evalAfter: 18,
      expectedPointsBefore: 0.51,
      expectedPointsAfter: 0.52,
      epl: 0,
      legalMoveCount: 20,
      reason: 'e4 follows recognized opening theory while keeping the position balanced.'
    },
    {
      san: 'Qh5',
      from: 'd1',
      to: 'h5',
      classification: 'blunder',
      evalBefore: 20,
      evalAfter: -350,
      expectedPointsBefore: 0.52,
      expectedPointsAfter: 0.22,
      epl: 0.3,
      legalMoveCount: 26,
      bestMoveSan: 'Nf3',
      reason: 'Qh5 seriously hurts your winning chances and drops decisive ground (Nf3 was stronger).'
    }
  ]);
  assert.equal(report.moves.length, 2);
  assert.deepEqual(Object.keys(report.moves[0]), [
    'moveNumber',
    'color',
    'san',
    'classification',
    'badge',
    'expectedPointsBefore',
    'expectedPointsAfter',
    'epl',
    'legalMoveCount',
    'reason'
  ]);
  assert.equal(report.moves[0].moveNumber, 1);
  assert.equal(report.moves[0].color, 'white');
  assert.equal(report.moves[1].color, 'black');
  assert.equal(report.moves[1].classification, 'Blunder');
  assert.equal(report.moves[1].epl, 0.3);
});

test('Bots >= 1400 Elo (including Selene 1950) enforce 0% blunder rate and strict <=15cp playstyle tie-breakers', async () => {
  const { scoreMoveStyleBias } = await import('./chessEngine');

  const selene = AI_BOT_PROFILES.find(b => b.id === 'bot_selene');
  assert.ok(selene);
  assert.equal(selene.elo, 1950);
  assert.equal(selene.blunderRate, 0);
  assert.ok(selene.depth >= 5);
  assert.ok((selene.timeLimitMs ?? 0) >= 1000);

  for (const bot of AI_BOT_PROFILES) {
    if (bot.elo >= 1400) {
      assert.equal(bot.blunderRate, 0, `${bot.name} (${bot.elo}) must have 0 blunderRate`);
    }
  }

  for (const elo of [1400, 1600, 1950, 2200, 2600]) {
    const custom = createCustomBotProfile(elo);
    assert.equal(custom.blunderRate, 0, `Custom bot ${elo} must have 0 blunderRate`);
    assert.ok(custom.depth >= 4);
  }

  const testPos = new Chess('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 5');
  const styles = ['aggressive', 'positional', 'tactical', 'defensive', 'endgame', 'chaotic'] as const;
  for (const move of testPos.moves({ verbose: true })) {
    for (const style of styles) {
      const bias = scoreMoveStyleBias(testPos, move, style);
      assert.ok(bias >= -15 && bias <= 15, `Style ${style} bias on ${move.san} exceeded +-15cp (${bias})`);
    }
  }
});

test('Glicko-2 puzzle rating updates scale ratings and RD dynamically across 600-2600+', async () => {
  const { updateGlicko2PuzzleRating } = await import('./puzzles');

  const base = { rating: 1500, rd: 180, volatility: 0.06, gamesPlayed: 5 };
  const solved = updateGlicko2PuzzleRating(base, 1700, true);
  assert.ok(solved.delta > 0, 'Solving harder puzzle must increase rating');
  assert.ok(solved.nextState.rating > base.rating);
  assert.ok(solved.nextState.rd < base.rd, 'Playing a rated puzzle must narrow RD');

  const failed = updateGlicko2PuzzleRating(base, 1300, false);
  assert.ok(failed.delta < 0, 'Failing easier puzzle must lower rating');
  assert.ok(failed.nextState.rating < base.rating);
});

test('TournamentView uses real Elo expected win probability math for non-user pairings', async () => {
  const { eloWinProbability, resolveEloBotPairingOutcome } = await import('../components/TournamentView');

  assert.equal(eloWinProbability(1500, 1500), 0.5);
  assert.ok(Math.abs(eloWinProbability(1900, 1500) - 0.90909) < 0.001);
  assert.ok(Math.abs(eloWinProbability(1500, 1900) - 0.09091) < 0.001);

  assert.equal(resolveEloBotPairingOutcome(1800, 1400, 0.01), 'a_win');
  assert.equal(resolveEloBotPairingOutcome(1400, 1800, 0.99), 'b_win');
  assert.equal(resolveEloBotPairingOutcome(1500, 1500, 0.45), 'draw');
});

test('All 76 variants and 28 custom Betza pieces initialize cleanly and generate legal moves', async () => {
  const {
    ALL_CUSTOM_PIECE_DEFS,
    createCustomGameState,
    getAllLegalMoves,
    variantToCustomConfig
  } = await import('./customVariantEngine');

  assert.equal(CHESS_VARIANTS.length, 76);
  assert.equal(ALL_CUSTOM_PIECE_DEFS.length, 28);

  const uniquePieceTypes = new Set(ALL_CUSTOM_PIECE_DEFS.map(p => p.type));
  assert.equal(uniquePieceTypes.size, 28);

  for (const variant of CHESS_VARIANTS) {
    const config = variantToCustomConfig(variant.id);
    const state = createCustomGameState(config);
    const legal = getAllLegalMoves(state);
    assert.ok(legal.length > 0, `Variant ${variant.id} must have >=1 legal initial move in engine`);
  }
});

test('resolveAdaptiveBot enforces 0% blunderRate and UCI calibration for effectiveElo >= 1400', async () => {
  const { resolveAdaptiveBot } = await import('./adaptiveBot');
  const { COACH_ROSTER } = await import('./coaches');

  for (const coach of COACH_ROSTER) {
    const res = resolveAdaptiveBot({
      playerRapidElo: 1850,
      recentGames: [],
      posture: 'auto',
      coachId: coach.id
    });
    assert.ok(res.effectiveElo >= 1400);
    assert.equal(res.blunderRate, 0, `${coach.name} at >=1400 Elo must have 0 blunderRate`);
    assert.equal(res.bot.blunderRate, 0);
    assert.ok(res.bot.depth >= 4, `${coach.name} at >=1400 Elo must search >= depth 4`);
  }
});

test('validateEditedPosition enforces strict 8x8 standard rules and flexible variant mode rules', async () => {
  const { validateEditedPosition } = await import('./fenEditor');

  const singleKingFen = '8/8/8/8/8/8/4Q3/4K3 w - - 0 1';
  const stdCheck = validateEditedPosition(singleKingFen, 'standard');
  assert.equal(stdCheck.valid, false);
  assert.ok(stdCheck.errors.some(e => e.includes('Black must have exactly 1 King')));

  const variantCheck = validateEditedPosition(singleKingFen, 'variant');
  assert.equal(variantCheck.valid, true, 'Variant mode allows single-king/hill setups');

  const pawnOnEighth = '4P3/8/8/8/8/8/8/4K2k w - - 0 1';
  assert.equal(validateEditedPosition(pawnOnEighth, 'variant').valid, false);
});

test('verifyPuzzleWithEngine verifies legal MultiPV-2 solutions and rejects invalid puzzles', async () => {
  const { PUZZLE_DATABASE, verifyPuzzleWithEngine } = await import('./puzzles');

  const scholarMate = PUZZLE_DATABASE.find(p => p.id === 'puz-01');
  assert.ok(scholarMate);
  const mateRes = await verifyPuzzleWithEngine(scholarMate);
  assert.equal(mateRes.verified, true);
  assert.equal(mateRes.verifiedMove, 'f3f7');
  assert.ok(mateRes.bestScoreCp >= 200);
  assert.ok((mateRes.gapCp ?? 0) >= 150);

  const broken = await verifyPuzzleWithEngine({
    ...scholarMate,
    id: 'broken-test',
    moves: ['a1a8']
  });
  assert.equal(broken.verified, false);
});

test('batchAudit isGameUnreviewed detects unanalyzed matches and unified Win% accuracy curve aligns', async () => {
  const { isGameUnreviewed } = await import('./batchAudit');

  const unreviewedGame: import('../types/chess').GameHistoryItem = {
    id: 'g-unrev-1',
    date: '2026-12-10',
    variant: 'standard',
    playerColor: 'w',
    opponentName: 'Club Opponent',
    opponentElo: 1450,
    timeControl: 'Rapid 10+0',
    result: '1-0',
    reason: 'resignation',
    movesCount: 2,
    pgn: '1. e4 e5 1-0',
    analyzedMoves: [
      { san: 'e4', from: 'e2', to: 'e4', classification: 'good', evalBefore: 0, evalAfter: 0 },
      { san: 'e5', from: 'e7', to: 'e5', classification: 'good', evalBefore: 0, evalAfter: 0 }
    ]
  };
  assert.equal(isGameUnreviewed(unreviewedGame), true);

  const analyzedMoves: import('../types/chess').MoveAnalysis[] = [
    {
      san: 'e4',
      from: 'e2',
      to: 'e4',
      classification: 'best',
      evalBefore: 20,
      evalAfter: 25,
      bestMoveSan: 'e4'
    },
    {
      san: 'e5',
      from: 'e7',
      to: 'e5',
      classification: 'good',
      evalBefore: 25,
      evalAfter: 20
    }
  ];
  const unifiedWhiteAcc = Number(calculateAccuracyFromMoves(analyzedMoves, 'w').toFixed(1));
  const reviewedGame: import('../types/chess').GameHistoryItem = {
    ...unreviewedGame,
    id: 'g-rev-1',
    analyzedMoves,
    playerAccuracy: unifiedWhiteAcc
  };
  assert.equal(isGameUnreviewed(reviewedGame), false);
  assert.ok(unifiedWhiteAcc >= 95 && unifiedWhiteAcc <= 100);
});

test('openingRepertoire SM-2 scheduler and live Win% deviation evaluator handle sidelines and mistakes cleanly', async () => {
  const { scheduleOpeningSm2, isOpeningLineDue, evaluateOpeningDeviation } = await import('./openingRepertoire');

  const day0 = new Date('2026-12-01T12:00:00Z');
  const firstPass = scheduleOpeningSm2(undefined, 0, true, day0);
  assert.equal(firstPass.attempts, 1);
  assert.equal(firstPass.perfectDrills, 1);
  assert.equal(firstPass.intervalDays, 1);
  assert.equal(firstPass.nextReviewDate, '2026-12-02');
  assert.equal(isOpeningLineDue(firstPass, day0), false);

  const day2 = new Date('2026-12-03T12:00:00Z');
  assert.equal(isOpeningLineDue(firstPass, day2), true);
  const secondPass = scheduleOpeningSm2(firstPass, 0, true, day2);
  assert.equal(secondPass.intervalDays, 6);
  assert.equal(secondPass.nextReviewDate, '2026-12-09');

  // ECO sideline (1. e4 e5 2. Nf3 Nc6 3. Bb5 when line asked for 3. Bc4)
  const ecoSideline = evaluateOpeningDeviation({
    historySans: ['e4', 'e5', 'Nf3', 'Nc6'],
    playedSan: 'Bb5',
    expectedSan: 'Bc4',
    moverColor: 'w',
    evalBeforeWhiteCp: 25,
    evalAfterWhiteCp: 30,
    bestReplySan: 'a6'
  });
  assert.equal(ecoSideline.inEcoBook, true);
  assert.equal(ecoSideline.verdict, 'book_sideline');
  assert.equal(ecoSideline.matchedEco, 'C60');

  // Clear tactical mistake dropping >15% Win%
  const blunderDev = evaluateOpeningDeviation({
    historySans: ['e4', 'e5', 'Nf3', 'Nc6'],
    playedSan: 'Nxe5',
    expectedSan: 'Bc4',
    moverColor: 'w',
    evalBeforeWhiteCp: 25,
    evalAfterWhiteCp: -280,
    bestReplySan: 'Nxe5'
  });
  assert.equal(blunderDev.inEcoBook, false);
  assert.equal(blunderDev.verdict, 'mistake');
  assert.ok(blunderDev.winLossPct > 15);
});

test('Glicko-2 puzzle RD and volatility hydrate from UserProfile and merge deterministically across devices', async () => {
  const { loadPuzzleGlicko2State } = await import('./puzzles');
  const { emptyProgressSnapshot, mergeStudioData } = await import('./cloudSyncMerge');
  type UserProfile = import('../types/chess').UserProfile;
  type UserSettings = import('../types/chess').UserSettings;

  // Fresh account without profile RD falls back to Glicko-2 initial uncertainty 350
  const freshState = loadPuzzleGlicko2State(1500);
  assert.equal(freshState.rating, 1500);
  assert.equal(freshState.rd, 350);
  assert.equal(freshState.volatility, 0.06);

  // Hydrated profile overrides RD & volatility cleanly within bounds
  const profileHydrated = loadPuzzleGlicko2State(1725, 92.4, 0.0581);
  assert.equal(profileHydrated.rating, 1725);
  assert.equal(profileHydrated.rd, 92.4);
  assert.equal(profileHydrated.volatility, 0.0581);

  const settings = {
    appTheme: 'studio_charcoal',
    colorMode: 'dark',
    boardTheme: 'basic',
    matchBoardToPieces: false,
    customBoards: [],
    pieceSet: 'basic_cburnett',
    kingFinial: 'crescent',
    soundEnabled: true,
    soundVolume: 0.6,
    hapticsEnabled: true,
    batterySaver: false,
    evalBarPosition: 'left',
    boardSize: 100,
    showLiveEval: true,
    showCoordinates: 'inside',
    showBestMoveArrow: true,
    autoQueen: true,
    moveInputMethod: 'both',
    keyboardControl: false,
    notationInput: false,
    autoFlipLocal2P: false,
    premoveMode: 'infinite',
    aiThinkingMode: 'human',
    highlightLegalMoves: true,
    engineMaxDepth: 16
  } as UserSettings;

  const baseProfile = (id: string, attempted: number, rd: number, vol: number): UserProfile => ({
    id,
    username: 'SyncTester',
    title: 'NM',
    avatarSeed: 'n',
    ratings: { bullet: 1200, blitz: 1300, rapid: 1400, puzzles: 1680, variants: 1250 },
    ratingHistory: { bullet: [], blitz: [], rapid: [], puzzles: [], variants: [] },
    stats: {
      gamesPlayed: 5,
      wins: 3,
      draws: 1,
      losses: 1,
      puzzlesSolved: 15,
      puzzlesAttempted: attempted,
      highestRating: 1680,
      currentStreak: 2,
      puzzleRd: rd,
      puzzleVolatility: vol
    },
    settings
  });

  const merged = mergeStudioData({
    uid: 'uid-sync-1',
    localProfile: baseProfile('uid-sync-1', 20, 145, 0.062),
    localMatches: [],
    localProgress: emptyProgressSnapshot(),
    defaultSettings: settings,
    cloudState: {
      uid: 'uid-sync-1',
      username: 'SyncTester',
      title: 'NM',
      avatarSeed: 'n',
      ratings: { bullet: 1200, blitz: 1300, rapid: 1400, puzzles: 1740, variants: 1250 },
      ratingHistory: { bullet: [], blitz: [], rapid: [], puzzles: [], variants: [] },
      stats: {
        gamesPlayed: 8,
        wins: 5,
        draws: 1,
        losses: 2,
        puzzlesSolved: 35,
        puzzlesAttempted: 42,
        highestRating: 1740,
        currentStreak: 4,
        puzzleRd: 84.5,
        puzzleVolatility: 0.055
      },
      settings
    },
    cloudGames: []
  });

  // Cloud side had more puzzle attempts -> adopts calibrated cloud RD & volatility
  assert.equal(merged.mergedProfile.stats.puzzleRd, 84.5);
  assert.equal(merged.mergedProfile.stats.puzzleVolatility, 0.055);
});

test('studyTree supports branching PGN RAV variations, sideline promotion, pruning, legacy migration, and round-trip export', async () => {
  const {
    addOrNavigateStudyMove,
    countStudyTreePlies,
    deleteStudyNodeAndTail,
    exportStudyChapterPgn,
    findStudyNodeContext,
    isStudyChapterTreeValid,
    normalizeStudyChapter,
    parseStudyPgnTree,
    promoteStudyVariation,
    replayStudyToNode
  } = await import('./studyTree');

  // 1. Parse nested PGN RAV tree with NAGs & comments
  const rawPgn =
    '[Event "Test RAV"]\n\n1. e4 e5 (1... c5 { Sicilian } 2. Nf3 $1 (2. Nc3 Nc6)) 2. Nf3 Nc6 *\n';
  const parsed = parseStudyPgnTree(rawPgn);
  assert.equal(parsed.moves.length, 4); // e4, e5, Nf3, Nc6
  assert.equal(parsed.moves[1].san, 'e5');
  assert.equal(parsed.moves[1].variations?.length, 1);
  const sicilianBranch = parsed.moves[1].variations![0];
  assert.equal(sicilianBranch[0].san, 'c5');
  assert.equal(sicilianBranch[0].comment, 'Sicilian');
  assert.equal(sicilianBranch[1].nag, '!');
  assert.equal(sicilianBranch[1].variations?.[0]?.[0]?.san, 'Nc3');
  assert.equal(countStudyTreePlies(parsed.moves), 8);

  // 2. Branch from e4 without erasing e5 -> Nc6 mainline
  const e4Id = parsed.moves[0].id;
  const french = addOrNavigateStudyMove(parsed.moves, e4Id, {
    from: 'e7',
    to: 'e6',
    san: 'e6'
  });
  assert.equal(french.moves[1].san, 'e5');
  assert.equal(french.moves[1].variations?.length, 2);
  assert.equal(french.moves[1].variations![1][0].san, 'e6');

  const boardAfterFrench = replayStudyToNode(parsed.startFen, french.moves, french.activeNodeId);
  assert.equal(boardAfterFrench.history()[1], 'e6');
  const frenchCtx = findStudyNodeContext(french.moves, french.activeNodeId);
  assert.equal(frenchCtx?.parentId, e4Id);
  assert.equal(frenchCtx?.isMainline, false);

  // 3. Promote Sicilian sideline into mainline
  const promoted = promoteStudyVariation(french.moves, sicilianBranch[1].id);
  assert.equal(promoted[1].san, 'c5');
  assert.equal(promoted[2].san, 'Nf3');
  assert.equal(promoted[1].variations?.[0]?.[0]?.san, 'e5');
  assert.equal(promoted[1].variations?.[1]?.[0]?.san, 'e6');

  // 4. Prune French sideline cleanly
  const pruned = deleteStudyNodeAndTail(promoted, french.activeNodeId);
  assert.equal(pruned.nextActiveId, e4Id);
  assert.equal(pruned.moves[1].variations?.length, 1);

  // 5. Round-trip PGN RAV export -> reparse preserves nested variations & comments
  const exported = exportStudyChapterPgn('Sicilian Study', {
    id: 'ch-1',
    title: 'Main Line',
    startFen: parsed.startFen,
    orientation: 'w',
    moves: pruned.moves,
    notes: 'Compare 1...c5 vs 1...e5.'
  });
  const reparsed = parseStudyPgnTree(exported);
  assert.equal(reparsed.moves[1].san, 'c5');
  assert.equal(reparsed.moves[1].comment, 'Sicilian');
  assert.equal(reparsed.moves[1].variations?.[0]?.[0]?.san, 'e5');
  assert.equal(reparsed.moves[2].variations?.[0]?.[0]?.san, 'Nc3');

  // 6. Legacy flat StudyChapter migrates cleanly
  const legacyChapter = normalizeStudyChapter({
    id: 'legacy-ch',
    title: 'Legacy Flat Chapter',
    startFen: parsed.startFen,
    orientation: 'w',
    notes: '',
    moves: [
      { id: '', from: 'e2', to: 'e4', san: 'e4' },
      { id: '', from: 'e7', to: 'e5', san: 'e5' }
    ]
  });
  assert.ok(legacyChapter.moves[0].id.length > 0);
  assert.equal(isStudyChapterTreeValid(legacyChapter), true);
});

/* ------------------------------------------------------------------ */
/*  Slice 2: Core Perft Suite & Move-Gen Invariants                   */
/* ------------------------------------------------------------------ */

function runChessPerft(board: Chess, depth: number): number {
  if (depth <= 0) return 1;
  const moves = board.moves({ verbose: true });
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const m of moves) {
    board.move(m);
    nodes += runChessPerft(board, depth - 1);
    board.undo();
  }
  return nodes;
}

test('deterministic perft validation for standard start position (depths 1 to 4)', () => {
  const board = new Chess();
  assert.equal(runChessPerft(board, 1), 20, 'Startpos depth 1 should have 20 nodes');
  assert.equal(runChessPerft(board, 2), 400, 'Startpos depth 2 should have 400 nodes');
  assert.equal(runChessPerft(board, 3), 8902, 'Startpos depth 3 should have 8,902 nodes');
  assert.equal(runChessPerft(board, 4), 197281, 'Startpos depth 4 should have 197,281 nodes');
});

test('deterministic perft validation for Kiwipete position (complex pins, checks, castling rights)', () => {
  const kiwipeteFen = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
  const board = new Chess(kiwipeteFen);
  assert.equal(runChessPerft(board, 1), 48, 'Kiwipete depth 1 should have 48 nodes');
  assert.equal(runChessPerft(board, 2), 2039, 'Kiwipete depth 2 should have 2,039 nodes');
});

test('deterministic perft validation for en-passant and promotion edge cases', () => {
  // Position 3 from standard chess programming perft tests
  const epPromoFen = '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1';
  const board = new Chess(epPromoFen);
  assert.equal(runChessPerft(board, 1), 14, 'Position 3 depth 1 should have 14 nodes');
  assert.equal(runChessPerft(board, 2), 191, 'Position 3 depth 2 should have 191 nodes');
});

test('deterministic perft validation for Chess960 randomized back rank start position', () => {
  const c960Fen = 'nrknbbqr/pppppppp/8/8/8/8/PPPPPPPP/NRKNBBQR w KQkq - 0 1';
  const board = new Chess(c960Fen);
  assert.equal(runChessPerft(board, 1), 19, 'Chess960 symmetric depth 1 should have 19 nodes');
  assert.equal(runChessPerft(board, 2), 361, 'Chess960 symmetric depth 2 should have 361 nodes');
});

/* ------------------------------------------------------------------ */
/*  Slice 2: Lossless PGN Tree, Dirty-PGN Fault Tolerance & Round Trips */
/* ------------------------------------------------------------------ */

test('parsePgnTree and serializePgnTree preserve nested RAV sidelines, comments, NAG badges, and underpromotions losslessly', async () => {
  const { parsePgnTree, serializePgnTree } = await import('./pgnTree');

  const pgnSource = `[Event "World Championship Match"]
[Site "London"]
[Date "2026.11.18"]
[Round "1"]
[White "Carlsen, Magnus"]
[Black "Caruana, Fabiano"]
[Result "1/2-1/2"]

{ Theoretical Sicilian battle with deep nested sidelines. } 1. e4 c5 2. Nf3 d6 (2... e6 3. d4 cxd4 4. Nxd4 a6 (4... Nf6 5. Nc3 $1 { Sharp Classical line })) 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 $1 { Najdorf signature } 6. Be3 e5 $3 { Explosive center counter } (6... Ng4 $5 7. Bg5 h6 8. Bh4 g5 9. Bg3 Bg7) 1/2-1/2
`;

  const parsed = parsePgnTree(pgnSource);
  assert.equal(parsed.headers.Event, 'World Championship Match');
  assert.equal(parsed.headers.White, 'Carlsen, Magnus');
  assert.equal(parsed.result, '1/2-1/2');
  assert.match(parsed.notes, /Theoretical Sicilian/);
  assert.equal(parsed.warnings.length, 0);

  // Mainline plies
  assert.equal(parsed.moves[0].san, 'e4');
  assert.equal(parsed.moves[1].san, 'c5');
  assert.equal(parsed.moves[2].san, 'Nf3');
  assert.equal(parsed.moves[3].san, 'd6');

  // Sideline on ply 4 (2...e6)
  assert.ok(parsed.moves[3].variations);
  assert.equal(parsed.moves[3].variations![0][0].san, 'e6');
  // Nested sub-sideline on 4...a6 vs 4...Nf6
  const subLine = parsed.moves[3].variations![0];
  const a6Node = subLine[4];
  assert.equal(a6Node.san, 'a6');
  assert.ok(a6Node.variations);
  assert.equal(a6Node.variations![0][0].san, 'Nf6');
  assert.equal(a6Node.variations![0][1].nag, '!');
  assert.equal(a6Node.variations![0][1].comment, 'Sharp Classical line');

  // NAG badges
  assert.equal(parsed.moves[9].nag, '!');
  assert.equal(parsed.moves[11].nag, '!!');

  // Serialization round-trip
  const serialized = serializePgnTree(parsed);
  assert.match(serialized, /\[Event "World Championship Match"\]/);
  assert.match(serialized, /\[Result "1\/2-1\/2"\]/);
  assert.match(serialized, /\{ Theoretical Sicilian/);
  assert.match(serialized, /\$1 \{ Sharp Classical line \}/);

  // Reparsed round-trip retains exact identity
  const reparsed = parsePgnTree(serialized);
  assert.equal(reparsed.moves.length, parsed.moves.length);
  assert.equal(reparsed.moves[3].variations![0][0].san, 'e6');
  assert.equal(reparsed.moves[9].san, 'a6');
  assert.equal(reparsed.moves[9].nag, '!');
});

test('parsePgnTree supports Crazyhouse @ drops, underpromotions (e8=N+), and custom [FEN] headers', async () => {
  const { parsePgnTree, serializePgnTree } = await import('./pgnTree');

  const crazyhousePgn = `[Event "Arena Zh"]
[Variant "Crazyhouse"]
[Result "*"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Bxf7+ Kxf7 5. N@g5+ Kg8 *
`;

  const parsedZh = parsePgnTree(crazyhousePgn);
  assert.equal(parsedZh.variant, 'crazyhouse');
  assert.equal(parsedZh.moves.length, 10);
  assert.equal(parsedZh.moves[8].san, 'N@g5+');

  const serializedZh = serializePgnTree(parsedZh);
  assert.match(serializedZh, /\[Variant "Crazyhouse"\]/);
  assert.match(serializedZh, /N@g5\+/);

  // Underpromotion test with custom start FEN
  const promoPgn = `[SetUp "1"]
[FEN "8/4P3/3k4/8/8/8/8/4K3 w - - 0 1"]

1. e8=N+ Kd7 2. Nf6+ *
`;
  const parsedPromo = parsePgnTree(promoPgn);
  assert.equal(parsedPromo.startFen, '8/4P3/3k4/8/8/8/8/4K3 w - - 0 1');
  assert.equal(parsedPromo.moves[0].san, 'e8=N+');
  assert.equal(parsedPromo.moves[0].promotion, 'n');
});

test('parsePgnTree tolerates dirty PGNs (unclosed parens, unclosed braces, stray parens, illegal moves) and emits structured warnings', async () => {
  const { parsePgnTree } = await import('./pgnTree');

  // 1. Unclosed comment and unclosed variation
  const dirty1 = '1. e4 e5 2. Nf3 (2. Bc4 Nc6 3. Qh5 { Unclosed comment at end';
  const parsed1 = parsePgnTree(dirty1);
  assert.equal(parsed1.moves.length, 3);
  assert.equal(parsed1.moves[2].san, 'Nf3');
  assert.ok(parsed1.warnings.some(w => w.code === 'unclosed_comment'));
  assert.ok(parsed1.warnings.some(w => w.code === 'unclosed_variation'));

  // 2. Stray closing paren and illegal move inside variation
  const dirty2 = '1. e4 ) e5 2. Nf3 (2. Bc4 Nc6 3. ILLEGAL_MOVE 4. d4) 2... Nc6 3. d4';
  const parsed2 = parsePgnTree(dirty2);
  assert.equal(parsed2.moves[0].san, 'e4');
  assert.equal(parsed2.moves[1].san, 'e5');
  assert.equal(parsed2.moves[2].san, 'Nf3');
  assert.equal(parsed2.moves[3].san, 'Nc6');
  assert.equal(parsed2.moves[4].san, 'd4');
  assert.ok(parsed2.warnings.some(w => w.code === 'stray_closing_paren'));
  assert.ok(parsed2.warnings.some(w => w.code === 'illegal_move'));
  assert.ok(parsed2.warnings.some(w => w.code === 'partial_recovery'));
});

/* ------------------------------------------------------------------ */
/*  Slice 2: Backup-and-Quarantine Isolation & Storage Quota Safety   */
/* ------------------------------------------------------------------ */

test('loadStudiesWithQuarantine isolates corrupted chapters into quarantine without wiping valid studies', async () => {
  const {
    loadStudiesWithQuarantine,
    STUDIES_STORAGE_KEY,
    STUDIES_QUARANTINE_KEY
  } = await import('./studyTree');

  const seedStudy = {
    id: 'study-valid-1',
    title: 'Valid Opening Study',
    author: 'Grandmaster Studio',
    chapters: [
      {
        id: 'ch-valid-1',
        title: 'Mainline e4',
        startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        orientation: 'w' as const,
        moves: [{ id: 'm-1', from: 'e2', to: 'e4', san: 'e4' }],
        notes: 'Sound e4 start'
      }
    ]
  };

  // 1. Corrupt JSON payload isolates cleanly
  const corruptJsonResult = loadStudiesWithQuarantine(() => [seedStudy], '{ this is not json }');
  assert.equal(corruptJsonResult.studies[0].title, 'Valid Opening Study');
  assert.ok(corruptJsonResult.quarantined.length >= 1);
  assert.match(corruptJsonResult.quarantined[0].reason, /invalid json/i);

  // 2. Study with one valid chapter and one corrupted chapter (illegal move sequence)
  const mixedPayload = JSON.stringify([
    {
      id: 'study-mixed-1',
      title: 'Mixed Study',
      author: 'You',
      chapters: [
        {
          id: 'ch-sound',
          title: 'Sound Chapter',
          startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          orientation: 'w',
          moves: [{ id: 'm-1', from: 'e2', to: 'e4', san: 'e4' }],
          notes: 'Legit'
        },
        {
          id: 'ch-corrupt',
          title: 'Corrupt Chapter',
          startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          orientation: 'w',
          moves: [{ id: 'm-corrupt', from: 'e2', to: 'e8', san: 'e8' }], // Illegal pawn teleport
          notes: 'Corrupt'
        }
      ]
    }
  ]);

  const mixedResult = loadStudiesWithQuarantine(() => [seedStudy], mixedPayload);
  assert.equal(mixedResult.studies.length, 1);
  assert.equal(mixedResult.studies[0].chapters.length, 1);
  assert.equal(mixedResult.studies[0].chapters[0].title, 'Sound Chapter');
  assert.ok(mixedResult.quarantined.some(q => q.chapterTitle === 'Corrupt Chapter'));
});

test('asyncStorage handles QuotaExceededError, notifies listeners, and reconciles snapshots', async () => {
  const {
    isQuotaExceededError,
    reportStorageIssue,
    subscribeStorageIssues,
    reconcileProfileSnapshot,
    reconcileMatchesSnapshot
  } = await import('../utils/asyncStorage');

  // 1. Quota error detection
  assert.equal(isQuotaExceededError({ name: 'QuotaExceededError', code: 22 }), true);
  assert.equal(isQuotaExceededError({ name: 'NS_ERROR_DOM_QUOTA_REACHED', code: 1014 }), true);
  assert.equal(isQuotaExceededError('DOMException: The quota has been exceeded.'), true);
  assert.equal(isQuotaExceededError(new Error('Normal network error')), false);

  // 2. Storage issue subscription
  let notifiedIssue: any = null;
  const unsub = subscribeStorageIssues(issue => {
    notifiedIssue = issue;
  });
  reportStorageIssue({
    key: 'test_key',
    quotaExceeded: true,
    message: 'Quota exceeded simulated'
  });
  assert.equal(notifiedIssue?.key, 'test_key');
  assert.equal(notifiedIssue?.quotaExceeded, true);
  unsub();

  // 3. Monotonic Profile Snapshot Reconciliation across tabs
  const localProfile: import('../types/chess').UserProfile = {
    id: 'user-1',
    username: 'MasterA',
    title: 'GM',
    avatarSeed: 'avatar-1',
    ratings: { bullet: 1500, blitz: 1600, rapid: 1700, puzzles: 1800, variants: 1400 },
    ratingHistory: { bullet: [], blitz: [], rapid: [], puzzles: [], variants: [] },
    stats: {
      gamesPlayed: 10,
      wins: 6,
      draws: 2,
      losses: 2,
      puzzlesAttempted: 50,
      puzzlesSolved: 40,
      highestRating: 1800,
      currentStreak: 5,
      puzzleRd: 65,
      puzzleVolatility: 0.059
    },
    settings: { appTheme: 'studio_charcoal' } as any
  };

  const incomingProfile: import('../types/chess').UserProfile = {
    id: 'user-1',
    username: 'MasterA',
    title: 'GM',
    avatarSeed: 'avatar-1',
    ratings: { bullet: 1520, blitz: 1590, rapid: 1710, puzzles: 1850, variants: 1400 },
    ratingHistory: { bullet: [], blitz: [], rapid: [], puzzles: [], variants: [] },
    stats: {
      gamesPlayed: 12,
      wins: 7,
      draws: 2,
      losses: 3,
      puzzlesAttempted: 55,
      puzzlesSolved: 44,
      highestRating: 1850,
      currentStreak: 6,
      puzzleRd: 60,
      puzzleVolatility: 0.058
    },
    settings: { appTheme: 'carbon_volt' } as any
  };

  const reconciledProfile = reconcileProfileSnapshot(localProfile, incomingProfile);
  // Monotonically takes max of games, wins, highest rating
  assert.equal(reconciledProfile.ratings.bullet, 1520);
  assert.equal(reconciledProfile.ratings.blitz, 1600); // Retained local higher blitz
  assert.equal(reconciledProfile.ratings.rapid, 1710);
  assert.equal(reconciledProfile.stats.gamesPlayed, 12);
  assert.equal(reconciledProfile.stats.wins, 7);
  assert.equal(reconciledProfile.stats.highestRating, 1850);
  assert.equal(reconciledProfile.settings.appTheme, 'carbon_volt'); // Adopts incoming settings

  // 4. Matches Snapshot Reconciliation
  const matchA: import('../types/chess').GameHistoryItem = {
    id: 'm-1',
    date: '2026-12-01',
    variant: 'standard',
    playerColor: 'w',
    opponentName: 'Bot',
    opponentElo: 1200,
    timeControl: '10+0',
    result: '1-0',
    reason: 'checkmate',
    movesCount: 20,
    pgn: '1. e4 e5',
    analyzedMoves: []
  };
  const matchAWithAnalysis: import('../types/chess').GameHistoryItem = {
    ...matchA,
    analyzedMoves: [{ san: 'e4', from: 'e2', to: 'e4', classification: 'good' as const, evalBefore: 0, evalAfter: 15 }]
  };
  const matchB: import('../types/chess').GameHistoryItem = {
    id: 'm-2',
    date: '2026-12-02',
    variant: 'standard',
    playerColor: 'b',
    opponentName: 'Bot 2',
    opponentElo: 1300,
    timeControl: '5+0',
    result: '0-1',
    reason: 'resignation',
    movesCount: 15,
    pgn: '1. d4 d5',
    analyzedMoves: []
  };

  const mergedMatches = reconcileMatchesSnapshot([matchA], [matchAWithAnalysis, matchB]);
  assert.equal(mergedMatches.length, 2);
  const m1 = mergedMatches.find(m => m.id === 'm-1');
  assert.equal(m1?.analyzedMoves?.length, 1, 'Should retain version with more analyzed moves');
});

test('useActiveMatchPersistence helpers serialize, parse, and isolate corrupt active matches', async () => {
  const {
    serializeActiveMatch,
    parsePersistedActiveMatch,
    loadActiveMatchSnapshot
  } = await import('../hooks/useActiveMatchPersistence');

  const sampleMatch = {
    variant: 'standard' as const,
    opponentMode: 'ai' as const,
    botId: 'bot_viktor',
    playerColor: 'w' as const,
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    currentFen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
    moves: [
      { san: 'e4', from: 'e2', to: 'e4', classification: 'good' as const, evalBefore: 0, evalAfter: 15 },
      { san: 'e5', from: 'e7', to: 'e5', classification: 'good' as const, evalBefore: 15, evalAfter: 12 },
      { san: 'Nf3', from: 'g1', to: 'f3', classification: 'best' as const, evalBefore: 12, evalAfter: 25 }
    ],
    timeControlName: 'Rapid 10+0',
    selectedPresetId: 'rapid_10_0',
    initialTimeSec: 600,
    incrementSec: 0,
    isTimeless: false,
    whiteTime: 592,
    blackTime: 597
  };

  const serialized = serializeActiveMatch(sampleMatch);
  assert.equal(serialized.version, 1);
  assert.ok(serialized.savedAt);

  const parsed = parsePersistedActiveMatch(JSON.stringify(serialized));
  assert.equal(parsed.match?.moves.length, 3);
  assert.equal(parsed.match?.currentFen, sampleMatch.currentFen);
  assert.equal(parsed.match?.whiteTime, 592);

  // Corrupt active match string produces quarantine reason
  const corruptParsed = parsePersistedActiveMatch('{ incomplete');
  assert.equal(corruptParsed.match, null);
  assert.ok(corruptParsed.quarantinedReason);
});

test('Auto-Queen one-time migration, variant-legal promotions, Hexapawn (3x3), and 3x3 Minichess', async () => {
  const { normalizeThemeSettings } = await import('../theme/themes');
  const {
    createCustomGameState,
    executeCustomMove,
    fenToGrid,
    gridToFen,
    getAllLegalMoves,
    isKingInCheck,
    variantToCustomConfig
  } = await import('./customVariantEngine');

  // 1. One-time Auto-Queen migration switches legacy true -> false once, then preserves user choice
  const migrated = normalizeThemeSettings<Partial<import('../types/chess').UserSettings>>({
    autoQueen: true
  });
  assert.equal(migrated.autoQueen, false);
  assert.equal(migrated.autoQueenMigratedOff, true);

  const userReenabled = normalizeThemeSettings<Partial<import('../types/chess').UserSettings>>({
    autoQueen: true,
    autoQueenMigratedOff: true
  });
  assert.equal(userReenabled.autoQueen, true);
  assert.equal(userReenabled.autoQueenMigratedOff, true);

  // 2. 3x3 FEN roundtrip
  assert.equal(gridToFen(fenToGrid('ppp/3/PPP')), 'ppp/3/PPP');
  assert.equal(gridToFen(fenToGrid('nrk/p1P/KRN')), 'nrk/p1P/KRN');

  // 3. Hexapawn rules: breakthrough win, elimination win, stalemate win, no promotions
  const hexaCfg = variantToCustomConfig('hexapawn');
  assert.equal(hexaCfg.boardWidth, 3);
  assert.equal(hexaCfg.boardHeight, 3);
  const hexaStart = createCustomGameState(hexaCfg);
  const hexaMoves = getAllLegalMoves(hexaStart);
  assert.equal(hexaMoves.length, 3);
  assert.ok(hexaMoves.every(m => !m.promotion));

  const hexaBreakState = createCustomGameState({
    ...hexaCfg,
    grid: fenToGrid('1p1/P2/1k1')
  });
  const breakMove = getAllLegalMoves(hexaBreakState).find(m => m.fromRow === 1 && m.fromCol === 0 && m.toRow === 0 && m.toCol === 0);
  assert.ok(breakMove, 'White pawn on a2 should advance to a3');
  const afterBreak = executeCustomMove(hexaBreakState, breakMove!);
  assert.equal(afterBreak.winner, 'w');
  assert.match(afterBreak.winReason || '', /breakthrough/i);

  const hexaStaleState = createCustomGameState({
    ...hexaCfg,
    grid: fenToGrid('3/p2/P2')
  });
  const hexaBlockState = createCustomGameState({
    ...hexaCfg,
    grid: fenToGrid('3/3/1pP')
  });
  // White pawn c1? Test real blocked stalemate: White pawn b2 moves to b3? Better: Black pawn a2 blocked by White pawn a1
  const hexaStalePos = createCustomGameState({
    ...hexaCfg,
    grid: fenToGrid('p2/1P1/3')
  });
  const pushToA2 = getAllLegalMoves(hexaStalePos).find(m => m.fromRow === 1 && m.fromCol === 1 && m.toRow === 0 && m.toCol === 1);
  assert.ok(pushToA2);
  // Capture final Black pawn -> elimination victory
  const capFinal = getAllLegalMoves(hexaStalePos).find(m => m.fromRow === 1 && m.fromCol === 1 && m.toRow === 0 && m.toCol === 0);
  assert.ok(capFinal);
  assert.equal(executeCustomMove(hexaStalePos, capFinal!).winner, 'w');
  assert.ok(hexaStaleState && hexaBlockState);

  const hexaBlocked = createCustomGameState({
    ...hexaCfg,
    grid: fenToGrid('3/p2/P2')
  });
  assert.equal(getAllLegalMoves(hexaBlocked).length, 0);
  // Move Black pawn into blocked position so White has 0 legal moves -> Black wins
  const hexaIntoBlock = createCustomGameState({
    ...hexaCfg,
    grid: fenToGrid('p2/3/P2')
  });
  const blackTurnBlock = { ...hexaIntoBlock, turn: 'b' as const };
  const bDown = getAllLegalMoves(blackTurnBlock).find(m => m.toRow === 1 && m.toCol === 0);
  assert.ok(bDown);
  const afterStale = executeCustomMove(blackTurnBlock, bDown!);
  assert.equal(afterStale.winner, 'b');

  // 4. 3x3 Minichess: zero starting checks, zero mate-in-1, legal R/N promotion options
  const miniCfg = variantToCustomConfig('minichess_3x3');
  assert.equal(miniCfg.boardWidth, 3);
  assert.equal(miniCfg.boardHeight, 3);
  assert.deepEqual(miniCfg.rules.promotionOptions, ['r', 'n']);
  const miniStart = createCustomGameState(miniCfg);
  assert.equal(isKingInCheck(miniStart.grid, 'w', miniCfg.rules, null), false);
  assert.equal(isKingInCheck(miniStart.grid, 'b', miniCfg.rules, null), false);
  const miniMoves = getAllLegalMoves(miniStart);
  const promoMoves = miniMoves.filter(m => m.fromRow === 1 && m.fromCol === 2 && m.toRow === 0 && m.toCol === 1);
  assert.deepEqual(
    promoMoves.map(m => m.promotion).sort(),
    ['n', 'r']
  );
  for (const m of miniMoves) {
    const next = executeCustomMove(miniStart, m);
    assert.notEqual(next.winner, 'w', `3x3 Minichess must not allow mate-in-1 via ${m.san}`);
  }

  // 5. Variant-legal promotion options emitted for fairy & antichess variants
  const capaMoves = getAllLegalMoves(
    createCustomGameState({
      ...variantToCustomConfig('capablanca_10x8'),
      grid: fenToGrid('4k5/P9/10/10/10/10/10/4K5')
    })
  ).filter(m => m.fromRow === 1 && m.fromCol === 0 && m.toRow === 0 && m.toCol === 0);
  assert.deepEqual(
    capaMoves.map(m => m.promotion).sort(),
    ['a', 'b', 'c', 'n', 'q', 'r']
  );

  const chaturangaMoves = getAllLegalMoves(
    createCustomGameState({
      ...variantToCustomConfig('chaturanga'),
      grid: fenToGrid('4k3/P7/8/8/8/8/8/4K3')
    })
  ).filter(m => m.fromRow === 1 && m.fromCol === 0 && m.toRow === 0 && m.toCol === 0);
  assert.deepEqual(
    chaturangaMoves.map(m => m.promotion),
    ['f']
  );

  const antiMoves = getAllLegalMoves(
    createCustomGameState({
      ...variantToCustomConfig('antichess'),
      grid: fenToGrid('8/P7/8/8/8/8/8/8')
    })
  ).filter(m => m.fromRow === 1 && m.fromCol === 0 && m.toRow === 0 && m.toCol === 0);
  assert.deepEqual(
    antiMoves.map(m => m.promotion).sort(),
    ['b', 'k', 'n', 'q', 'r']
  );
});

test('Puzzle tactical theme filter options, normalization, and motif matching work across fork, pin, discovered attack, and endgame', async () => {
  const {
    PUZZLE_TACTICAL_THEME_OPTIONS,
    getFilteredPuzzle,
    matchesPuzzleTacticalTheme,
    normalizePuzzleTacticalTheme
  } = await import('./puzzles');

  const ids = PUZZLE_TACTICAL_THEME_OPTIONS.map(o => o.id);
  assert.ok(ids.includes('fork'));
  assert.ok(ids.includes('pin'));
  assert.ok(ids.includes('discoveredAttack'));
  assert.ok(ids.includes('endgame'));

  for (const opt of PUZZLE_TACTICAL_THEME_OPTIONS) {
    assert.ok(opt.count > 0, `Expected non-zero count for tactical theme ${opt.id}`);
  }

  assert.equal(normalizePuzzleTacticalTheme('Knight Fork'), 'fork');
  assert.equal(normalizePuzzleTacticalTheme('Absolute Pin'), 'pin');
  assert.equal(normalizePuzzleTacticalTheme('Discovered Attack'), 'discoveredAttack');
  assert.equal(normalizePuzzleTacticalTheme('Rook Endgame'), 'endgame');

  for (const motif of ['fork', 'pin', 'discoveredAttack', 'endgame'] as const) {
    const picked = getFilteredPuzzle(1500, 'All Themes', 'all', [], undefined, '', motif);
    assert.ok(
      matchesPuzzleTacticalTheme(picked, motif),
      `Expected picked puzzle "${picked.theme}" to match motif "${motif}"`
    );
  }
});

test('4-color annotation modifier resolution, arrow color switching, and ChessBoard premove ghost/cancel UI', async () => {
  const React = await import('react');
  Reflect.set(globalThis, 'React', (React as { default?: unknown }).default ?? React);
  const { renderToStaticMarkup } = await import('react-dom/server');
  const {
    ChessBoard,
    ANNOTATION_COLORS,
    resolveAnnotationColor,
    toggleAnnotationArrow
  } = await import('../components/ChessBoard');
  const { ThemeProvider } = await import('../context/ThemeContext');
  const { normalizeThemeSettings } = await import('../theme/themes');

  assert.equal(ANNOTATION_COLORS.length, 4);
  assert.equal(resolveAnnotationColor({}), '#f59e0b');
  assert.equal(resolveAnnotationColor({ shiftKey: true }), '#10b981');
  assert.equal(resolveAnnotationColor({ altKey: true }), '#f43f5e');
  assert.equal(resolveAnnotationColor({ ctrlKey: true }), '#38bdf8');
  assert.equal(resolveAnnotationColor({ metaKey: true }), '#38bdf8');

  let arrows = toggleAnnotationArrow([], 'e2', 'e4', '#f59e0b');
  assert.equal(arrows[0].color, '#f59e0b');
  arrows = toggleAnnotationArrow(arrows, 'e2', 'e4', '#38bdf8');
  assert.equal(arrows.length, 1);
  assert.equal(arrows[0].color, '#38bdf8');
  arrows = toggleAnnotationArrow(arrows, 'e2', 'e4', '#38bdf8');
  assert.equal(arrows.length, 0);

  // Black to move so White can queue premoves
  const premoveChess = new Chess('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
  const baseSettings = normalizeThemeSettings<import('../types/chess').UserSettings>({
    appTheme: 'royal_velvet',
    colorMode: 'dark',
    boardTheme: 'basic',
    basicClassicBoardId: 'wood',
    boardGradient: false,
    matchBoardToPieces: false,
    customBoards: [],
    pieceSet: 'basic_cburnett',
    kingFinial: 'crescent',
    soundEnabled: true,
    soundVolume: 0.6,
    hapticsEnabled: true,
    batterySaver: false,
    motionPreset: 'subtle',
    wallpaperEffect: 'aurora',
    wallpaperIntensity: 75,
    enable3dTilt: true,
    enableParallax: true,
    enableFilmGrain: true,
    evalBarPosition: 'left',
    boardSize: 100,
    showLiveEval: true,
    showCoordinates: 'inside',
    showBestMoveArrow: true,
    autoQueen: false,
    moveInputMethod: 'both',
    keyboardControl: false,
    notationInput: false,
    autoFlipLocal2P: false,
    premoveMode: 'infinite',
    aiThinkingMode: 'human',
    highlightLegalMoves: true,
    engineMaxDepth: 16
  });
  const boardHtml = renderToStaticMarkup(
    React.createElement(ThemeProvider, {
      settings: baseSettings,
      children: React.createElement(ChessBoard, {
        chess: premoveChess,
        isFlipped: false,
        playerColor: 'w',
        premoveMode: 'infinite',
        premoves: [
          { from: 'd2', to: 'd4' },
          { from: 'd4', to: 'd5' }
        ],
        onQueuePremove: () => {},
        onCancelPremoves: () => {}
      })
    })
  );
  assert.ok(boardHtml.includes('data-premove-origin="d2"'));
  assert.ok(boardHtml.includes('data-premove-ghost="true"'));
  assert.ok(boardHtml.includes('data-testid="premove-badge-d5"'));
  assert.ok(boardHtml.includes('data-testid="cancel-premoves-btn"'));
  assert.ok(boardHtml.includes('Clear Premoves (2)'));
});

test('COURSE_LIBRARY_COUNT matches COURSE_LIBRARY.length and BlunderBusterView scopes to focusGameId', async () => {
  const React = await import('react');
  Reflect.set(globalThis, 'React', (React as { default?: unknown }).default ?? React);
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { COURSE_LIBRARY_COUNT } = await import('./courseMeta');
  const { COURSE_LIBRARY } = await import('./courses');
  assert.equal(COURSE_LIBRARY_COUNT, COURSE_LIBRARY.length);

  const { BlunderBusterView } = await import('../components/BlunderBusterView');
  const { ThemeProvider } = await import('../context/ThemeContext');
  const { normalizeThemeSettings } = await import('../theme/themes');

  const focusedMatch = {
    id: 'game-focus-1',
    date: '2026-12-27',
    opponentName: 'Grandmaster Bot',
    opponentElo: 2100,
    playerColor: 'w' as const,
    result: '0-1' as const,
    reason: 'resignation' as const,
    variant: 'standard' as const,
    timeControl: 'Rapid',
    movesCount: 2,
    pgn: '1. e4 e5 2. Qh5',
    analyzedMoves: [
      {
        san: 'e4',
        from: 'e2',
        to: 'e4',
        classification: 'good' as const,
        evalBefore: 20,
        evalAfter: 25,
        bestMoveSan: 'e4',
        bestFrom: 'e2',
        bestTo: 'e4'
      },
      {
        san: 'e5',
        from: 'e7',
        to: 'e5',
        classification: 'good' as const,
        evalBefore: 25,
        evalAfter: 20
      },
      {
        san: 'Qh5',
        from: 'd1',
        to: 'h5',
        classification: 'blunder' as const,
        evalBefore: 20,
        evalAfter: -380,
        bestMoveSan: 'Nf3',
        bestFrom: 'g1',
        bestTo: 'f3'
      }
    ]
  };
  const otherMatch = {
    ...focusedMatch,
    id: 'game-other-2',
    opponentName: 'Club Tactician'
  };

  const baseSettings = normalizeThemeSettings<import('../types/chess').UserSettings>({
    appTheme: 'royal_velvet',
    colorMode: 'dark',
    boardTheme: 'basic',
    basicClassicBoardId: 'wood',
    boardGradient: false,
    matchBoardToPieces: false,
    customBoards: [],
    pieceSet: 'basic_cburnett',
    kingFinial: 'crescent',
    soundEnabled: true,
    soundVolume: 0.6,
    hapticsEnabled: true,
    batterySaver: false,
    motionPreset: 'subtle',
    wallpaperEffect: 'aurora',
    wallpaperIntensity: 75,
    enable3dTilt: true,
    enableParallax: true,
    enableFilmGrain: true,
    evalBarPosition: 'left',
    boardSize: 100,
    showLiveEval: true,
    showCoordinates: 'inside',
    showBestMoveArrow: true,
    autoQueen: false,
    moveInputMethod: 'both',
    keyboardControl: false,
    notationInput: false,
    autoFlipLocal2P: false,
    premoveMode: 'infinite',
    aiThinkingMode: 'human',
    highlightLegalMoves: true,
    engineMaxDepth: 16
  });

  const bbHtml = renderToStaticMarkup(
    React.createElement(ThemeProvider, {
      settings: baseSettings,
      children: React.createElement(BlunderBusterView, {
        matches: [focusedMatch, otherMatch],
        focusGameId: 'game-focus-1',
        onClearFocusGame: () => {}
      })
    })
  );

  assert.ok(bbHtml.includes('data-testid="blunder-focus-game-banner"'));
  assert.ok(bbHtml.includes('Reviewing vs. Grandmaster Bot'));
  assert.ok(bbHtml.includes('This Game (1)'));
  assert.ok(bbHtml.includes('data-testid="blunder-clear-focus-game"'));
  assert.ok(bbHtml.includes('Show All Games'));
});


