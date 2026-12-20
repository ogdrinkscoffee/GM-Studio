import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { GameHistoryItem } from '../types/chess';
import { RepertoireLine } from './openingRepertoire';
import {
  buildPersonalOpeningExplorer,
  buildRefutationSteps,
  buildUnifiedReviewQueue,
  findRepertoireDeviation
} from './postGameLoop';

function makeGame(overrides: Partial<GameHistoryItem>): GameHistoryItem {
  return {
    id: overrides.id ?? 'g1',
    date: overrides.date ?? '2026-12-18',
    variant: overrides.variant ?? 'standard',
    playerColor: overrides.playerColor ?? 'w',
    opponentName: overrides.opponentName ?? 'Viktor',
    opponentElo: overrides.opponentElo ?? 1400,
    timeControl: overrides.timeControl ?? '10+0',
    result: overrides.result ?? '1-0',
    reason: overrides.reason ?? 'resignation',
    movesCount: overrides.movesCount ?? 4,
    pgn: overrides.pgn ?? '1. e4 e5 2. Nf3 Nc6',
    ...overrides
  };
}

test('findRepertoireDeviation flags exact player deviation and prefers custom lines on prefix tie', () => {
  const custom: RepertoireLine = {
    id: 'custom-italian-d4',
    name: 'My Italian Trap',
    eco: 'C50',
    side: 'w',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'd4'],
    summary: 'Custom rapid d4 break',
    ideas: ['Open center fast'],
    isCustom: true
  };

  // Matches 6 plies of My Italian Trap, then deviates on move 4 (ply 6) with c3 instead of d4
  const game = makeGame({
    pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6',
    playerColor: 'w'
  });

  const dev = findRepertoireDeviation(game, [custom]);
  assert.ok(dev, 'Expected a repertoire deviation');
  assert.equal(dev.lineId, 'custom-italian-d4');
  assert.equal(dev.deviationPly, 6);
  assert.equal(dev.moveNumber, 4);
  assert.equal(dev.playedSan, 'c3');
  assert.equal(dev.expectedSan, 'd4');
  assert.equal(dev.isCustom, true);

  // Non-standard variants must be skipped cleanly
  const atomic = findRepertoireDeviation(makeGame({ variant: 'atomic' }), [custom]);
  assert.equal(atomic, null);
});

test('buildPersonalOpeningExplorer aggregates player-perspective W/L/D stats across transpositions and skips malformed games', () => {
  const startFen = new Chess().fen();
  const games: GameHistoryItem[] = [
    makeGame({
      id: 'w-e4-win',
      playerColor: 'w',
      result: '1-0',
      opponentElo: 1500,
      date: '2026-12-10',
      pgn: '1. e4 e5 2. Nf3 Nc6'
    }),
    makeGame({
      id: 'w-e4-loss',
      playerColor: 'w',
      result: '0-1',
      opponentElo: 1700,
      date: '2026-12-15',
      pgn: '1. e4 c5 2. Nf3 d6'
    }),
    makeGame({
      id: 'b-e4-win',
      playerColor: 'b',
      result: '0-1',
      opponentElo: 1600,
      date: '2026-12-12',
      pgn: '1. e4 e5 2. d4 exd4'
    }),
    makeGame({
      id: 'w-d4-draw',
      playerColor: 'w',
      result: '1/2-1/2',
      opponentElo: 1400,
      date: '2026-12-11',
      pgn: '1. d4 d5 2. c4 e6'
    }),
    // Malformed PGN should be ignored without throwing
    makeGame({
      id: 'broken',
      pgn: '1. NOT_A_MOVE ???'
    }),
    // Non-standard variant should be excluded
    makeGame({
      id: 'variant',
      variant: 'crazyhouse',
      pgn: '1. e4 e5'
    })
  ];

  const startStats = buildPersonalOpeningExplorer(games, startFen);
  assert.equal(startStats.totalGames, 4);
  assert.equal(startStats.wins, 2);
  assert.equal(startStats.draws, 1);
  assert.equal(startStats.losses, 1);
  assert.equal(startStats.moves[0].san, 'e4');
  assert.equal(startStats.moves[0].totalGames, 3);
  assert.equal(startStats.moves[0].wins, 2);
  assert.equal(startStats.moves[0].losses, 1);
  assert.equal(startStats.moves[0].averageOpponentElo, 1600);
  assert.equal(startStats.moves[0].lastPlayedDate, '2026-12-15');

  // Transposition check: 1.d4 Nf6 2.c4 and 1.c4 Nf6 2.d4 reach the exact same FEN key
  const t1 = makeGame({
    id: 't1',
    playerColor: 'w',
    result: '1-0',
    pgn: '1. d4 Nf6 2. c4 e6'
  });
  const t2 = makeGame({
    id: 't2',
    playerColor: 'w',
    result: '0-1',
    pgn: '1. c4 Nf6 2. d4 g6'
  });
  const transposed = new Chess();
  transposed.move('d4');
  transposed.move('Nf6');
  transposed.move('c4');
  const transStats = buildPersonalOpeningExplorer([t1, t2], transposed.fen());
  assert.equal(transStats.totalGames, 2);
  assert.deepEqual(
    transStats.moves.map(m => m.san).sort(),
    ['e6', 'g6']
  );
});

test('buildRefutationSteps parses multi-ply UCI refutation lines and falls back safely', () => {
  // Position after 1. e4 e5 2. Qh5?? (black to move) -> Nc6 / Nf6 / g6
  const afterBlunder = new Chess();
  afterBlunder.move('e4');
  afterBlunder.move('e5');
  afterBlunder.move('Qh5');
  const steps = buildRefutationSteps({
    startFen: afterBlunder.fen(),
    uciLine: ['b8c6', 'f1c4', 'g7g6', 'h5f3'],
    maxPlies: 4
  });
  assert.equal(steps.length, 4);
  assert.equal(steps[0].san, 'Nc6');
  assert.equal(steps[1].san, 'Bc4');
  assert.equal(steps[2].san, 'g6');
  assert.equal(steps[3].san, 'Qf3');

  // Fallback single move when no UCI line is available
  const fallback = buildRefutationSteps({
    startFen: afterBlunder.fen(),
    fallbackFrom: 'b8',
    fallbackTo: 'c6',
    fallbackSan: 'Nc6'
  });
  assert.equal(fallback.length, 1);
  assert.equal(fallback[0].san, 'Nc6');

  // Invalid FEN returns empty array cleanly
  assert.deepEqual(buildRefutationSteps({ startFen: 'invalid-fen' }), []);
});

test('buildUnifiedReviewQueue merges, deduplicates, interleaves, and respects solved blunder IDs', () => {
  // Real game with a huge blunder on ply 2 (1. f3 e5 2. g4?? Qh4#)
  const blunderGame = makeGame({
    id: 'bg-1',
    playerColor: 'w',
    opponentName: 'Clara',
    pgn: '1. f3 e5 2. g4 Qh4#',
    analyzedMoves: [
      {
        san: 'f3',
        from: 'f2',
        to: 'f3',
        evalBefore: 20,
        evalAfter: -100,
        classification: 'mistake',
        bestMoveFrom: 'e2',
        bestMoveTo: 'e4',
        bestMoveSan: 'e4'
      },
      {
        san: 'e5',
        from: 'e7',
        to: 'e5',
        evalBefore: -100,
        evalAfter: -80,
        classification: 'best',
        bestMoveFrom: 'e7',
        bestMoveTo: 'e5',
        bestMoveSan: 'e5'
      },
      {
        san: 'g4',
        from: 'g2',
        to: 'g4',
        evalBefore: -80,
        evalAfter: -9900,
        classification: 'blunder',
        bestMoveFrom: 'e2',
        bestMoveTo: 'e4',
        bestMoveSan: 'e4'
      }
    ]
  });

  const q1 = buildUnifiedReviewQueue({
    puzzleQueueIds: ['puz-12', 'puz-12', 'puz-23'],
    matches: [blunderGame],
    solvedBlunderIds: new Set(),
    puzzleLabelResolver: id => `Puzzle ${id}`
  });

  assert.equal(q1.puzzleCount, 2);
  assert.equal(q1.blunderCount, 1);
  assert.equal(q1.totalCount, 3);
  // First item should be the high-impact blunder interleaved ahead of puzzles
  assert.equal(q1.items[0].kind, 'blunder');
  assert.equal(q1.items[1].kind, 'puzzle');
  assert.equal(q1.items[2].kind, 'puzzle');

  // Marking the blunder solved removes it immediately
  const solvedId = q1.items[0].kind === 'blunder' ? q1.items[0].blunder.id : '';
  const q2 = buildUnifiedReviewQueue({
    puzzleQueueIds: ['puz-12', 'puz-23'],
    matches: [blunderGame],
    solvedBlunderIds: new Set([solvedId])
  });
  assert.equal(q2.blunderCount, 0);
  assert.equal(q2.puzzleCount, 2);
  assert.equal(q2.totalCount, 2);
});
