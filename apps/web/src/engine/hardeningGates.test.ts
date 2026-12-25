import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  DEFAULT_ANALYSIS_MULTIPV,
  MAX_ANALYSIS_MULTIPV,
  clampAnalysisMultiPv,
  computeAdaptiveReviewBudget,
  computeEngineHashMb,
  computeFairyHashMb,
  isCriticalEngineLine,
  validateUciCommandInput,
  validateUciFen
} from './engineGuard';
import { StockfishClient } from './stockfishClient';
import { evaluateDrawState } from './drawRules';
import { MAX_PGN_BYTES, formatTimeControl, parsePgn, sanitizePgnComment } from './pgnImport';
import { validatePuzzlePackRecords } from './optionalPacks';
import { parsePgnTree } from './pgnTree';
import {
  sha256Hex,
  validateAssetManifestEntry,
  verifySha256
} from '../utils/assetIntegrity';
import {
  buildLocalDiagnosticReport,
  createAtomicBackupBundle,
  exportMatchesAsPgn,
  validateBackupPayload
} from '../utils/backupAndDiagnostics';
import { paginateAndFilterMatches } from '../utils/matchStorage';
import type { GameHistoryItem } from '../types/chess';

test('engineGuard scales Hash dynamically, clamps analysis MultiPV, and computes adaptive review budgets', () => {
  assert.equal(computeEngineHashMb({ lowBattery: true, isMobile: false }), 16);
  assert.equal(computeEngineHashMb({ lowBattery: true, isMobile: true }), 16);
  assert.equal(computeEngineHashMb({ lowBattery: false, isMobile: true }), 64);
  assert.equal(computeEngineHashMb({ lowBattery: false, isMobile: false }), 128);

  assert.equal(computeFairyHashMb({ lowBattery: true }), 16);
  assert.equal(computeFairyHashMb({ isMobile: true }), 32);
  assert.equal(computeFairyHashMb({ isMobile: false }), 64);

  assert.equal(clampAnalysisMultiPv(undefined), DEFAULT_ANALYSIS_MULTIPV);
  assert.equal(clampAnalysisMultiPv(0), 1);
  assert.equal(clampAnalysisMultiPv(99), MAX_ANALYSIS_MULTIPV);
  assert.equal(clampAnalysisMultiPv(4), 4);

  const bat = computeAdaptiveReviewBudget({ lowBattery: true });
  const mob = computeAdaptiveReviewBudget({ isMobile: true });
  const desk = computeAdaptiveReviewBudget({ isMobile: false });
  assert.ok(bat.depth < mob.depth && mob.depth < desk.depth);
  assert.ok(bat.movetimeMs < mob.movetimeMs && mob.movetimeMs < desk.movetimeMs);
});

test('engineGuard strictly validates FEN and UCI moves before dispatch and detects CRITICAL ERROR lines', async () => {
  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  assert.equal(validateUciCommandInput(startFen, ['e2e4', 'e7e5']).valid, true);
  assert.equal(validateUciCommandInput(`${startFen}\nquit`, []).valid, false);
  assert.equal(validateUciCommandInput('8/8/8/8/8/8/8/8 w - - 0 1', []).valid, false, 'Missing kings must be rejected');
  assert.equal(validateUciCommandInput(startFen, ['e2e4\nquit']).valid, false, 'UCI injection must be rejected');
  assert.equal(validateUciFen('nrk/p1P/KRN w - - 0 1', { allowPockets: true, minRanks: 3, maxRanks: 10, minFiles: 3, maxFiles: 10 }).valid, true);

  assert.equal(isCriticalEngineLine('info string CRITICAL ERROR: invalid position'), true);
  assert.equal(isCriticalEngineLine('RuntimeError: Aborted()'), true);
  assert.equal(isCriticalEngineLine('info depth 14 score cp 20 pv e2e4'), false);

  const origWorker = globalThis.Worker;
  let spawned = false;
  let activeWorker: MockCritWorker | null = null;
  class MockCritWorker {
    onmessage: ((ev: MessageEvent) => void) | null = null;
    onerror: ((ev: Event) => void) | null = null;
    constructor() {
      spawned = true;
      activeWorker = this;
    }
    postMessage(cmd: string) {
      queueMicrotask(() => {
        if (cmd === 'uci') this.onmessage?.({ data: 'uciok' } as MessageEvent);
        else if (cmd === 'isready') this.onmessage?.({ data: 'readyok' } as MessageEvent);
        else if (cmd.startsWith('go ')) {
          this.onmessage?.({ data: 'info string CRITICAL ERROR: bad board state' } as MessageEvent);
        }
      });
    }
    terminate() {}
  }
  globalThis.Worker = MockCritWorker as unknown as typeof Worker;
  try {
    const client = new StockfishClient();
    await assert.rejects(
      () => client.search({ fen: 'invalid-fen' }),
      /Invalid UCI search input/i
    );
    assert.equal(spawned, false, 'Invalid FEN must be rejected before spawning or messaging Stockfish');

    await assert.rejects(
      () => client.search({ fen: startFen, movetime: 100 }),
      /critical engine error/i
    );
    assert.ok(activeWorker);
    assert.match(client.getStatus().lastError || '', /CRITICAL ERROR/i);
    client.reset();
  } finally {
    globalThis.Worker = origWorker;
  }
});

test('drawRules separates claimable draws (3-fold, 50-move) from mandatory automatic draws (5-fold, 75-move)', () => {
  const chess = new Chess();
  const loop = () => {
    chess.move('Nf3');
    chess.move('Nf6');
    chess.move('Ng1');
    chess.move('Ng8');
  };
  loop();
  loop(); // 3rd occurrence
  const atThree = evaluateDrawState(chess);
  assert.equal(atThree.repetitionCount, 3);
  assert.equal(atThree.isClaimableDraw, true);
  assert.equal(atThree.isAutomaticDraw, false);
  assert.ok(atThree.claimableReasons.includes('threefold_repetition'));

  loop();
  loop(); // 5th occurrence
  const atFive = evaluateDrawState(chess);
  assert.equal(atFive.repetitionCount, 5);
  assert.equal(atFive.isAutomaticDraw, true);
  assert.equal(atFive.automaticReason, 'fivefold_repetition');

  const fiftyFen = '8/8/8/4k3/8/4K3/8/7R w - - 100 60';
  const atFifty = evaluateDrawState(new Chess(fiftyFen));
  assert.equal(atFifty.isClaimableDraw, true);
  assert.equal(atFifty.isAutomaticDraw, false);
  assert.ok(atFifty.claimableReasons.includes('fifty_move'));

  const seventyFiveFen = '8/8/8/4k3/8/4K3/8/7R w - - 150 85';
  const atSeventyFive = evaluateDrawState(new Chess(seventyFiveFen));
  assert.equal(atSeventyFive.isAutomaticDraw, true);
  assert.equal(atSeventyFive.automaticReason, 'seventyfive_move');
});

test('pgnImport enforces size limits, sanitizes comments to plain text, and pgnTree maps $4 to ??', () => {
  const oversized = `[Event "TooBig"]\n\n1. e4 ${' '.repeat(MAX_PGN_BYTES + 100)}*`;
  const bigRes = parsePgn(oversized);
  assert.equal(bigRes.ok, false);
  if (!bigRes.ok) assert.match(bigRes.error, /too large/i);

  assert.equal(sanitizePgnComment('Nice <script>alert(1)</script>   move\u0000!'), 'Nice alert(1) move!');

  const annotated = parsePgn('[Event "Test"]\n\n1. e4 { <b>Strong</b> center } e5 $4 *');
  assert.equal(annotated.ok, true);
  if (annotated.ok) {
    assert.equal(annotated.game.moves[0].coachExplanation, 'Strong center');
  }

  const tree = parsePgnTree('1. e4 e5 $4 *');
  assert.equal(tree.moves[1].nag, '??');
});

test('assetIntegrity verifies SHA-256 digests and validates HTTPS/relative manifests', async () => {
  const payload = new TextEncoder().encode('gm-studio-verified-pack');
  const digest = await sha256Hex(payload);
  assert.equal((await verifySha256(payload, digest)).ok, true);
  assert.equal((await verifySha256(payload, '0'.repeat(64))).ok, false);
  assert.equal((await verifySha256(payload, 'not-a-hash')).ok, false);

  assert.throws(() =>
    validateAssetManifestEntry({
      id: 'bad-http',
      label: 'Unsafe Pack',
      url: 'http://example.com/pack.bin',
      sizeBytes: 123,
      sha256: digest,
      kind: 'puzzle_pack',
      version: '1.0.0'
    })
  );
  const valid = validateAssetManifestEntry({
    id: 'puzzles-v2',
    label: 'Extended Tactical Pack',
    url: 'https://github.com/ogdrinkscoffee/GM-Studio/releases/download/v1/puzzles.bin',
    sizeBytes: payload.byteLength,
    sha256: digest,
    kind: 'puzzle_pack',
    version: '1.0.0'
  });
  assert.equal(valid.sha256, digest);
});

test('backupAndDiagnostics creates SHA-256-verified backups, rejects tampering, and exports paginated 1000+ games', async () => {
  const matches: GameHistoryItem[] = Array.from({ length: 1200 }, (_, i) => ({
    id: `g-${i}`,
    date: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`,
    variant: i % 5 === 0 ? 'hexapawn' : 'standard',
    playerColor: 'w',
    opponentName: i === 42 ? 'MagnusBot' : `Opponent ${i}`,
    opponentElo: 1500,
    timeControl: 'Rapid 10+0',
    result: '1-0',
    reason: 'checkmate',
    movesCount: 2,
    pgn: `[Event "G${i}"]\n\n1. e4 e5 1-0`
  }));

  const page1 = paginateAndFilterMatches(matches, { page: 1, pageSize: 25 });
  assert.equal(page1.total, 1200);
  assert.equal(page1.items.length, 25);
  assert.equal(page1.totalPages, 48);

  const searchRes = paginateAndFilterMatches(matches, { search: 'magnusbot' });
  assert.equal(searchRes.total, 1);
  assert.equal(searchRes.items[0].id, 'g-42');

  const bundle = await createAtomicBackupBundle({ matches: matches.slice(0, 5) });
  const okCheck = await validateBackupPayload(bundle);
  assert.equal(okCheck.valid, true);
  assert.equal(okCheck.checksumVerified, true);

  const tampered = structuredClone(bundle);
  tampered.payload.matches[0].opponentName = 'Tampered!';
  const badCheck = await validateBackupPayload(tampered);
  assert.equal(badCheck.valid, false);
  assert.match(badCheck.errors.join(' '), /checksum/i);

  const pgnDump = exportMatchesAsPgn(matches.slice(0, 3));
  assert.match(pgnDump, /\[Event "G0"\]/);
  assert.match(pgnDump, /\[Event "G2"\]/);

  const diag = JSON.parse(buildLocalDiagnosticReport({ testKey: true }));
  assert.equal(diag.telemetry, 'disabled');
  assert.equal(diag.testKey, true);
});

test('optionalPacks validates schema/sanitizes text and formatTimeControl matches crates/app-core/src/review.rs thresholds', () => {
  // Parity fixtures matching crates/app-core/src/review.rs (expected = base_sec + 40 * inc_sec: <180 Bullet, <480 Blitz, <1500 Rapid, else Classical)
  assert.equal(formatTimeControl('60+0'), 'Bullet 1+0');
  assert.equal(formatTimeControl('180+0'), 'Blitz 3+0');
  assert.equal(formatTimeControl('180+2'), 'Blitz 3+2');
  assert.equal(formatTimeControl('600+0'), 'Rapid 10+0');
  assert.equal(formatTimeControl('1800+0'), 'Classical 30+0');
  assert.equal(formatTimeControl('-'), 'Imported');

  const puzzles = validatePuzzlePackRecords([
    {
      id: 'pack-1',
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      moves: ['e2e4', 'e7e5'],
      rating: 1450,
      theme: 'fork\u0000',
      description: '  Win   material  ',
      playerColor: 'w'
    }
  ]);
  assert.equal(puzzles.length, 1);
  assert.equal(puzzles[0].theme, 'fork');
  assert.equal(puzzles[0].description, 'Win material');
  assert.throws(() => validatePuzzlePackRecords([]), /no puzzles/i);
  assert.throws(() => validatePuzzlePackRecords([{ id: 'x' }]), /missing required/i);
});

