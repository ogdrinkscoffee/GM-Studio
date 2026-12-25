import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OpeningBookAdapter,
  POLYGLOT_ENTRY_BYTES,
  POLYGLOT_TABLE_LENGTH,
  binarySeekPolyglotEntries,
  computePolyglotHash,
  createInMemoryRangeReader,
  decodePolyglotMove,
  encodePolyglotMove,
  hasCapturableEnPassantPawn,
  selectBookMove
} from '../book/polyglotBookAdapter.ts';
import {
  PuzzleDbAdapter,
  advanceSpacedRepetition,
  gradePuzzleMove,
  prepareLichessPuzzle
} from '../puzzles/puzzleDbAdapter.ts';
import { SubsystemStore } from '../types/subsystem.ts';

function buildDeterministicTestTable(): bigint[] {
  // Deterministic SplitMix64 table strictly for unit-testing hash/binary-seek invariants.
  let state = 0x123456789abcdef0n;
  const out: bigint[] = [];
  for (let i = 0; i < POLYGLOT_TABLE_LENGTH; i += 1) {
    state = BigInt.asUintN(64, state + 0x9e3779b97f4a7c15n);
    let z = state;
    z = BigInt.asUintN(64, (z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n);
    z = BigInt.asUintN(64, (z ^ (z >> 27n)) * 0x94d049bb133111ebn);
    z = BigInt.asUintN(64, z ^ (z >> 31n));
    out.push(z);
  }
  return out;
}

test('Polyglot en passant invariant XORs ep file ONLY when enemy pawn can capture', () => {
  // After 1. e4: no Black pawn on d4 or f4 -> ep e3 is pseudo only!
  assert.equal(
    hasCapturableEnPassantPawn('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR', 'b', 'e3'),
    false
  );
  // Black pawn on d4 CAN capture e4 en passant on e3!
  assert.equal(
    hasCapturableEnPassantPawn('rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR', 'b', 'e3'),
    true
  );

  const table = buildDeterministicTestTable();
  const hPseudo = computePolyglotHash('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1', table);
  const hDash = computePolyglotHash('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', table);
  assert.equal(hPseudo, hDash); // must match when no capturing pawn exists!

  const hCapturable = computePolyglotHash('rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1', table);
  const hNoEp = computePolyglotHash('rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', table);
  assert.notEqual(hCapturable, hNoEp);
});

test('Polyglot move encoding, castling decoding, binary seek, and weighted selection', async () => {
  const rawE2e4 = encodePolyglotMove('e2e4');
  assert.equal(decodePolyglotMove(rawE2e4, 'w'), 'e2e4');

  // Polyglot encodes White O-O as e1h1 -> decoded to e1g1
  const rawCastle = encodePolyglotMove('e1h1');
  assert.equal(decodePolyglotMove(rawCastle, 'w'), 'e1g1');

  const table = buildDeterministicTestTable();
  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const targetKey = computePolyglotHash(startFen, table);

  const records = [
    { key: targetKey - 5n, move: encodePolyglotMove('a2a3'), weight: 10 },
    { key: targetKey, move: encodePolyglotMove('d2d4'), weight: 40 },
    { key: targetKey, move: encodePolyglotMove('e2e4'), weight: 60 },
    { key: targetKey + 9n, move: encodePolyglotMove('h2h3'), weight: 5 }
  ].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

  const buf = new Uint8Array(records.length * POLYGLOT_ENTRY_BYTES);
  const view = new DataView(buf.buffer);
  records.forEach((rec, i) => {
    const off = i * POLYGLOT_ENTRY_BYTES;
    view.setBigUint64(off, rec.key, false);
    view.setUint16(off + 8, rec.move, false);
    view.setUint16(off + 10, rec.weight, false);
    view.setUint32(off + 12, 0, false);
  });

  const hits = await binarySeekPolyglotEntries(createInMemoryRangeReader(buf), targetKey, 'w');
  assert.equal(hits.length, 2);
  assert.equal(hits[0].uci, 'e2e4'); // sorted descending by weight

  const top = selectBookMove(
    hits.map(h => ({ uci: h.uci, san: h.uci, weight: h.weight, sharePercent: h.weight, learn: 0 })),
    'top'
  );
  assert.equal(top?.uci, 'e2e4');

  const store = new SubsystemStore();
  const missingBook = new OpeningBookAdapter({ store });
  missingBook.init();
  assert.equal(store.getSnapshot('openingBook').state, 'DEGRADED');
});

test('Lichess puzzle enforces Moves[0] offset and accepts any legal checkmate on mate-in-1', () => {
  // Position before opponent plays ...Kh8; White has two different legal mates-in-1 (Qb7# or Qa8#)!
  const row = {
    id: 'test-m1',
    fen: '6k1/5ppp/8/8/8/8/1Q6/Q3K3 b - - 0 1',
    moves: 'g8h8 b2b8', // Moves[0] = Kh8, canonical Moves[1] = Qb8#
    rating: 850,
    ratingDeviation: 70,
    popularity: 95,
    themes: ['mate', 'mateIn1', 'backRankMate']
  };
  const prepared = prepareLichessPuzzle(row);
  assert.equal(prepared.opponentMoveUci, 'g8h8');
  assert.equal(prepared.startFen.includes('7k/'), true);

  // Canonical move Qb8#
  const canonical = gradePuzzleMove(prepared, prepared.startFen, 'b2b8', 0);
  assert.equal(canonical.correct, true);
  assert.equal(canonical.reason, 'exact_solution');
  assert.equal(canonical.completed, true);

  // Alternate legal mate-in-1 Qa8# must ALSO be accepted!
  const alternate = gradePuzzleMove(prepared, prepared.startFen, 'a1a8', 0);
  assert.equal(alternate.correct, true);
  assert.equal(alternate.reason, 'alternate_checkmate');
  assert.equal(alternate.completed, true);

  // Non-mating legal move rejected
  const wrong = gradePuzzleMove(prepared, prepared.startFen, 'b2b3', 0);
  assert.equal(wrong.correct, false);
  assert.equal(wrong.reason, 'wrong_move');
});

test('PuzzleDbAdapter flags missing 6.2M DB as DEGRADED and SM-2 schedule advances', () => {
  const store = new SubsystemStore();
  const db = new PuzzleDbAdapter({ store });
  db.init();
  assert.equal(store.getSnapshot('puzzleDb').state, 'DEGRADED');

  const s1 = advanceSpacedRepetition(null, 'p1', true, 1000);
  assert.equal(s1.reps, 1);
  assert.equal(s1.intervalDays, 1);
  const s2 = advanceSpacedRepetition(s1, 'p1', true, 1000);
  assert.equal(s2.reps, 2);
  assert.equal(s2.intervalDays, 3);
  const sReset = advanceSpacedRepetition(s2, 'p1', false, 1000);
  assert.equal(sReset.reps, 0);
  assert.equal(sReset.intervalDays, 1);
});
