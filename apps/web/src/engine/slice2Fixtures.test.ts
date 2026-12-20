import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { parsePgnTree, serializePgnTree, splitPgnGames } from './pgnTree';
import { parsePgn, buildImportedGame } from './pgnImport';
import { buildAnnotatedPgn } from './annotatedPgn';
import { perftChess, perftCrazyhouse, perftCustomVariant, perftFromFen } from './perft';
import { generateChess960Fen } from './variants';
import { createCustomGameState, variantToCustomConfig } from './customVariantEngine';
import {
  chapterToPgn,
  importChapterFromPgnOrFen,
  loadStudiesSafely,
  persistStudiesSafely,
  STUDIES_QUARANTINE_KEY,
  STUDIES_STORAGE_KEY
} from './studyStorage';
import { pgnTreeToVariationTreeState, variationTreeStateToPgnTree } from './variationTreeOps';
import {
  ACTIVE_MATCH_QUARANTINE_KEY,
  ACTIVE_MATCH_STORAGE_KEY,
  ActiveMatchSnapshotInput,
  clearSavedActiveMatch,
  loadActiveMatchSnapshot,
  parsePersistedActiveMatch,
  saveActiveMatchSnapshot,
  serializeActiveMatch
} from '../hooks/useActiveMatchPersistence';
import { safeLocalStorageSet, subscribeStorageIssues } from '../utils/asyncStorage';
import {
  CORRUPT_MATCHES_BACKUP_KEY,
  LEGACY_MATCHES_LOCALSTORAGE_KEY,
  readLegacyMatchesSync,
  saveMatchesToStorage
} from '../utils/matchStorage';
import { publishCrossTabChange, subscribeCrossTabChanges } from '../utils/storageEvents';
import { MoveAnalysis } from '../types/chess';

function installMockStorage(options: { throwQuotaOnSet?: boolean } = {}) {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (options.throwQuotaOnSet) {
        const err = new Error('QuotaExceededError: mock storage full');
        err.name = 'QuotaExceededError';
        throw err;
      }
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear()
  };

  const prevLS = (globalThis as { localStorage?: unknown }).localStorage;
  (globalThis as { localStorage?: unknown }).localStorage = mockLocalStorage;
  return {
    store,
    restore: () => {
      if (prevLS === undefined) {
        delete (globalThis as { localStorage?: unknown }).localStorage;
      } else {
        (globalThis as { localStorage?: unknown }).localStorage = prevLS;
      }
    }
  };
}

// ---------------------------------------------------------------------------
// 1. Deterministic perft checks
// ---------------------------------------------------------------------------

test('perftChess matches known standard chess opening and edge-case node counts', () => {
  const start = new Chess();
  assert.equal(perftChess(start, 0), 1);
  assert.equal(perftChess(start, 1), 20);
  assert.equal(perftChess(start, 2), 400);
  assert.equal(perftChess(start, 3), 8902);
  assert.equal(perftChess(start, 4), 197281);

  const kiwipete = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
  assert.equal(perftFromFen(kiwipete, 1), 48);
  assert.equal(perftFromFen(kiwipete, 2), 2039);
  assert.equal(perftFromFen(kiwipete, 3), 97862);

  const pos3 = '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1';
  assert.equal(perftFromFen(pos3, 1), 14);
  assert.equal(perftFromFen(pos3, 2), 191);
  assert.equal(perftFromFen(pos3, 3), 2812);

  const pos4 = 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1';
  assert.equal(perftFromFen(pos4, 1), 6);
  assert.equal(perftFromFen(pos4, 2), 264);
  assert.equal(perftFromFen(pos4, 3), 9467);
});

test('perft handles Chess960 back-rank positions, Crazyhouse drops, and custom variants', () => {
  const frcFen = generateChess960Fen();
  const frcNodes1 = perftFromFen(frcFen, 1);
  assert.ok(frcNodes1 >= 16 && frcNodes1 <= 24, `Unexpected FRC depth-1 node count: ${frcNodes1}`);
  const frcNodes2 = perftFromFen(frcFen, 2);
  assert.ok(frcNodes2 >= 256);

  // Crazyhouse drop legality: pawn drops cannot go to rank 1 or 8, and drops must leave king safe
  const zhBoard = new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
  const zhKnightOnly = perftCrazyhouse(zhBoard, { w: ['n'], b: [] }, 1);
  assert.equal(zhKnightOnly, 5 + 62);

  const zhPawnOnly = perftCrazyhouse(zhBoard, { w: ['p'], b: [] }, 1);
  assert.equal(zhPawnOnly, 5 + 48);

  // Check evasion drop constraint: White king on e1 checked by Black rook on e8; only drops on e2..e7 block check
  const zhChecked = new Chess('4rk2/8/8/8/8/8/8/4K3 w - - 0 1');
  const zhCheckedDrops = perftCrazyhouse(zhChecked, { w: ['n'], b: [] }, 1);
  assert.equal(zhCheckedDrops, 4 + 6);

  // Custom variants (valid VariantId entries supported by customVariantEngine)
  for (const variantId of ['chaturanga', 'los_alamos', 'minichess_5x5', 'capablanca_10x8'] as const) {
    const state = createCustomGameState(variantToCustomConfig(variantId));
    const d1 = perftCustomVariant(state, 1);
    const d2 = perftCustomVariant(state, 2);
    assert.ok(d1 > 0, `${variantId} depth-1 should have legal moves`);
    assert.ok(d2 > d1, `${variantId} depth-2 (${d2}) should expand beyond depth-1 (${d1})`);
  }
});

// ---------------------------------------------------------------------------
// 2. Dirty-PGN golden fixtures & lossless round-trip tests
// ---------------------------------------------------------------------------

test('pgnTree preserves nested RAVs, NAG glyphs/$n codes, comments, headers, and no-space move numbers', () => {
  const dirtyPgn = [
    '[Event "Championship {Stage 1}"]',
    '[Site "Online Arena"]',
    '[CustomTag "Preserved\\"Quote"]',
    '[White "Player One"]',
    '[Black "Player Two"]',
    '[Result "1-0"]',
    '',
    '{ Opening preamble comment',
    'spanning multiple lines }',
    '1.e4!! c5! (1... e5 $1 2. Nf3 (2. Bc4!? Bc5) 2... Nc6) 2. Nf3 {[%eval 0.28] [%clk 0:09:58]}',
    '2...d6?! 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 $6 a6?? 1-0'
  ].join('\n');

  const doc = parsePgnTree(dirtyPgn);
  assert.equal(doc.headers.CustomTag, 'Preserved"Quote');
  assert.match(doc.notes, /spanning multiple lines/);

  assert.equal(doc.moves[0].san, 'e4');
  assert.equal(doc.moves[0].nag, '!!');
  assert.deepEqual(doc.moves[0].nags, ['$3']);
  assert.equal(doc.moves[1].san, 'c5');
  assert.equal(doc.moves[1].nag, '!');
  assert.equal(doc.moves[2].san, 'Nf3');
  assert.match(doc.moves[2].comment ?? '', /\[%eval 0\.28\] \[%clk 0:09:58\]/);
  assert.equal(doc.moves[3].san, 'd6');
  assert.equal(doc.moves[3].nag, '?!');

  // Verify nested RAV sidelines (e5 -> Nf3 -> Nc6, with sideline Bc4!? Bc5)
  assert.equal(doc.moves[1].variations?.length, 1);
  const e5Line = doc.moves[1].variations![0];
  assert.equal(e5Line[0].san, 'e5');
  assert.deepEqual(e5Line[0].nags, ['$1']);
  assert.equal(e5Line[1].san, 'Nf3');
  assert.equal(e5Line[1].variations?.length, 1);
  assert.equal(e5Line[1].variations![0][0].san, 'Bc4');
  assert.equal(e5Line[1].variations![0][0].nag, '!?');

  // Round-trip serialize -> re-parse preserves structure & annotations
  const exported = serializePgnTree(doc);
  const reparsed = parsePgnTree(exported);
  assert.equal(reparsed.headers.CustomTag, 'Preserved"Quote');
  assert.deepEqual(
    reparsed.moves.map(n => n.san),
    doc.moves.map(n => n.san)
  );
  assert.equal(reparsed.moves[0].nag, '!!');
  assert.equal(reparsed.moves[3].nag, '?!');
  assert.equal(reparsed.moves[1].variations?.length, 1);
  assert.equal(reparsed.moves[1].variations![0][1].variations?.length, 1);
});

test('pgnImport, buildAnnotatedPgn, and variation tree round-trip underpromotions & Crazyhouse drops', () => {
  const promoFen = '8/P1k5/8/8/8/8/8/4K3 w - - 0 1';
  const promoPgn = `[SetUp "1"]\n[FEN "${promoFen}"]\n\n1. a8=N+! Kd7 (1... Kc6 2. Nb6) 1-0`;
  const imp = parsePgn(promoPgn, { allowCustomStartAndVariants: true });
  assert.equal(imp.ok, true);
  if (!imp.ok) return;

  assert.equal(imp.game.moves[0].san, 'a8=N+');
  assert.equal(imp.game.moves[0].promotion, 'n');

  const moves: MoveAnalysis[] = [
    {
      san: 'a8=N+',
      from: 'a7',
      to: 'a8',
      promotion: 'n',
      classification: 'brilliant',
      evalBefore: 120,
      evalAfter: 450,
      bestMoveSan: 'a8=Q+'
    },
    {
      san: 'Kd7',
      from: 'c7',
      to: 'd7',
      classification: 'best',
      evalBefore: 450,
      evalAfter: 430
    }
  ];
  const gameItem = {
    id: 'test-promo-1',
    date: '2026-12-18',
    variant: 'standard' as const,
    playerColor: 'w' as const,
    opponentName: 'Tester',
    opponentElo: 1800,
    timeControl: 'Rapid 10+0',
    result: '1-0' as const,
    reason: 'checkmate' as const,
    movesCount: moves.length,
    pgn: '',
    startFen: promoFen,
    accuracyWhite: 96,
    accuracyBlack: 84,
    playerAccuracy: 96,
    blundersCount: 0,
    analyzedMoves: moves
  };

  const annotatedEval = buildAnnotatedPgn(gameItem);
  assert.match(annotatedEval, /\[SetUp "1"\]/);
  assert.match(annotatedEval, /a8=N\+/);
  assert.match(annotatedEval, /\$3/);
  assert.match(annotatedEval, /\[%eval 4\.50\]/);

  const variationsByPly: Record<number, typeof imp.game.tree[]> = {};
  imp.game.tree.forEach((node, idx) => {
    if (node.variations && node.variations.length > 0) {
      variationsByPly[idx] = node.variations;
    }
  });
  const annotatedWithRav = buildAnnotatedPgn(gameItem, { variationsByPly });
  assert.match(annotatedWithRav, /1\.\.\. Kc6/);

  const reparsedAnnotated = parsePgn(annotatedEval, { allowCustomStartAndVariants: true });
  assert.equal(reparsedAnnotated.ok, true);
  if (reparsedAnnotated.ok) {
    assert.equal(reparsedAnnotated.game.moves[0].promotion, 'n');
    const gameHistory = buildImportedGame(reparsedAnnotated.game, 'w', reparsedAnnotated.game.moves, {
      white: 96,
      black: 84
    });
    assert.equal(gameHistory.startFen, promoFen);
  }

  // Variation tree conversion round-trip
  const promoDoc = parsePgnTree(promoPgn);
  const vTree = pgnTreeToVariationTreeState(promoDoc, true);
  const exportedFromVariation = serializePgnTree(
    variationTreeStateToPgnTree(vTree, promoFen, 'standard')
  );
  const back = parsePgnTree(exportedFromVariation);
  assert.equal(back.moves[0].promotion, 'n');
  assert.equal(back.moves[1].variations?.length, 1);

  // Crazyhouse @ drop PGN round-trip (Qxf7+ puts Pawn in White's pocket; d5 is empty)
  const zhPgn = '[Variant "Crazyhouse"]\n\n1. e4 e5 2. Qh5 Nc6 3. Qxf7+ Kxf7 4. P@d5 1/2-1/2';
  const zhParsed = parsePgnTree(zhPgn);
  assert.equal(zhParsed.variant, 'crazyhouse');
  assert.equal(zhParsed.moves[6].san, 'P@d5');
  const zhExported = serializePgnTree(zhParsed);
  assert.match(zhExported, /P@d5/);
  const zhReparsed = parsePgnTree(zhExported);
  assert.equal(zhReparsed.moves[6].san, 'P@d5');
});

test('splitPgnGames separates multi-game PGN batches cleanly and reports malformed tokens non-destructively', () => {
  const multi = [
    '[Event "G1"]',
    '1. e4 e5 1-0',
    '',
    '[Event "G2"]',
    '1. d4 d5 1/2-1/2'
  ].join('\n');
  const games = splitPgnGames(multi);
  assert.equal(games.length, 2);

  const partialCorrupt = '1. e4 e5 2. Nf3 Zz99 3. Nc3';
  const parsed = parsePgnTree(partialCorrupt);
  assert.equal(parsed.moves.map(n => n.san).join(' '), 'e4 e5 Nf3');
  assert.ok(parsed.warnings.length > 0);
});

// ---------------------------------------------------------------------------
// 3. Studies backup-and-quarantine & PGN round-trip
// ---------------------------------------------------------------------------

test('studyStorage quarantines malformed chapters without wiping valid studies and round-trips chapter PGNs', () => {
  const storage = installMockStorage();
  try {
    const validStudy = {
      id: 'st-valid',
      title: 'Valid Repertoire',
      author: 'Tester',
      chapters: [
        {
          id: 'ch-good',
          title: 'Good Chapter',
          startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          orientation: 'w',
          moves: [{ from: 'e2', to: 'e4', san: 'e4', comment: 'Strong center claim', nag: '!' }],
          notes: 'Start with e4.'
        },
        {
          id: 'ch-bad',
          title: 'Broken Chapter',
          startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          orientation: 'w',
          moves: [{ from: 'e2', to: 'e8', san: 'Qe8#illegal' }],
          notes: ''
        }
      ]
    };

    storage.store.set(STUDIES_STORAGE_KEY, JSON.stringify([validStudy]));
    const loaded = loadStudiesSafely();
    assert.equal(loaded.usedSeedFallback, false);
    assert.equal(loaded.quarantinedCount, 1);
    assert.equal(loaded.studies.length, 1);
    assert.equal(loaded.studies[0].chapters.length, 1);
    assert.equal(loaded.studies[0].chapters[0].id, 'ch-good');
    assert.ok(storage.store.get(STUDIES_QUARANTINE_KEY)?.includes('ch-bad'));

    const chapterRes = importChapterFromPgnOrFen(
      '[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n{ Endgame study } 1. e4! Kd7 (1... Kf7 2. e5)',
      'Pawn Push'
    );
    assert.equal(chapterRes.ok, true);
    assert.ok(chapterRes.chapter);
    const exportedPgn = chapterToPgn(chapterRes.chapter!, 'Endgame Book', 'Author');
    assert.match(exportedPgn, /\[SetUp "1"\]/);
    assert.match(exportedPgn, /Endgame study/);
    assert.match(exportedPgn, /1\.\.\. Kf7/);
    assert.match(exportedPgn, /\$1/);
  } finally {
    storage.restore();
  }
});

// ---------------------------------------------------------------------------
// 4. Active match crash recovery & storage quota / cross-tab signaling
// ---------------------------------------------------------------------------

test('active match crash recovery persists snapshots, restores cleanly, and quarantines corrupt payloads', () => {
  const storage = installMockStorage();
  try {
    const snap: ActiveMatchSnapshotInput = {
      variant: 'crazyhouse',
      opponentMode: 'ai',
      botId: 'bot_viktor',
      playerColor: 'w',
      startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      currentFen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      moves: [
        { san: 'e4', from: 'e2', to: 'e4', classification: 'book', evalBefore: 0, evalAfter: 20 },
        { san: 'e5', from: 'e7', to: 'e5', classification: 'book', evalBefore: 20, evalAfter: 15 }
      ],
      crazyhousePocket: { w: ['n'], b: [] },
      checksWhite: 0,
      checksBlack: 0,
      duckSquare: null,
      customConfig: null,
      customState: null,
      timeControlName: 'Rapid 10+5',
      selectedPresetId: 'rapid_10_0',
      initialTimeSec: 600,
      incrementSec: 5,
      isTimeless: false,
      whiteTime: 540,
      blackTime: 555
    };

    const writeRes = saveActiveMatchSnapshot(snap);
    assert.equal(writeRes?.ok, true);
    const read1 = loadActiveMatchSnapshot();
    assert.ok(read1.match);
    assert.equal(read1.match!.variant, 'crazyhouse');
    assert.deepEqual(read1.match!.crazyhousePocket?.w, ['n']);
    assert.equal(read1.match!.whiteTime, 540);

    clearSavedActiveMatch();
    assert.equal(loadActiveMatchSnapshot().match, null);

    // Corrupt JSON quarantine
    storage.store.set(ACTIVE_MATCH_STORAGE_KEY, '{corrupt_json');
    const readCorrupt = loadActiveMatchSnapshot();
    assert.equal(readCorrupt.match, null);
    assert.ok(readCorrupt.quarantinedReason);
    assert.ok(storage.store.get(ACTIVE_MATCH_QUARANTINE_KEY)?.includes('{corrupt_json'));

    // Round-trip parse validation rejects empty moves
    const emptyParsed = parsePersistedActiveMatch(
      JSON.stringify(serializeActiveMatch({ ...snap, moves: [] }))
    );
    assert.equal(emptyParsed.match, null);
    assert.ok(emptyParsed.quarantinedReason);
  } finally {
    storage.restore();
  }
});

test('asyncStorage, studyStorage, and matchStorage surface QuotaExceededError and broadcast cross-tab signals', async () => {
  const quotaStorage = installMockStorage({ throwQuotaOnSet: true });
  const receivedErrors: { key: string; quotaExceeded: boolean }[] = [];
  const unsubErr = subscribeStorageIssues(ev => {
    receivedErrors.push({ key: ev.key, quotaExceeded: ev.quotaExceeded });
  });

  try {
    const lsRes = safeLocalStorageSet('gm_chess_profile', '{"a":1}');
    assert.equal(lsRes.ok, false);
    assert.equal(lsRes.quotaExceeded, true);

    const studySave = persistStudiesSafely([]);
    assert.equal(studySave.ok, false);

    // Match storage in Node falls back from unavailable IDB to localStorage and catches QuotaExceededError
    const matchSave = await saveMatchesToStorage([]);
    assert.equal(matchSave.ok, false);
    assert.equal(matchSave.quotaExceeded, true);

    assert.ok(receivedErrors.length >= 3);
    assert.ok(receivedErrors.every(e => e.quotaExceeded === true));
  } finally {
    unsubErr();
    quotaStorage.restore();
  }

  // Corrupt legacy match JSON gets backed up instead of silently dropped
  const okStorage = installMockStorage();
  try {
    okStorage.store.set(LEGACY_MATCHES_LOCALSTORAGE_KEY, 'not-json');
    const fallbackOut = readLegacyMatchesSync([]);
    assert.deepEqual(fallbackOut, []);
    assert.ok(okStorage.store.get(CORRUPT_MATCHES_BACKUP_KEY)?.includes('not-json'));
  } finally {
    okStorage.restore();
  }

  // Cross-tab subscriber filters out same-tab pings without throwing in Node
  let triggered = 0;
  const unsubSync = subscribeCrossTabChanges(() => {
    triggered += 1;
  });
  publishCrossTabChange('studies', STUDIES_STORAGE_KEY);
  unsubSync();
  assert.equal(triggered, 0);
});
