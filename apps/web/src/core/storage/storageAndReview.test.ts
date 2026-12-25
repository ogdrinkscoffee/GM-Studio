import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AtomicStorageAdapter,
  createInMemoryAtomicDriver
} from './atomicStorageAdapter.ts';
import {
  classifyWinPercentDrop,
  computeReviewBudget,
  reviewPlies,
  scoreToWinPercent,
  winLossToMoveAccuracy
} from '../review/gameReviewService.ts';
import {
  validateArchiveEntryPath,
  validateDecompressionRatio
} from '../security/archiveGuards.ts';
import { MonotonicChessClock } from '../media/clockAndAudio.ts';
import { DisposalRegistry, SubsystemStore } from '../types/subsystem.ts';

test('AtomicStorageAdapter commits atomically and preserves prior record on torn write', async () => {
  const store = new SubsystemStore();
  const driver = createInMemoryAtomicDriver('sqlite_opfs');
  const storage = new AtomicStorageAdapter({ store, driver });
  storage.init();
  assert.equal(store.getSnapshot('storage').state, 'READY');

  await storage.commitAtomic('games_library', { count: 2, title: 'Club Games' });
  const loaded = await storage.readVerified<{ count: number; title: string }>('games_library');
  assert.equal(loaded.ok, true);
  if (loaded.ok) assert.equal(loaded.data.count, 2);

  // Simulate torn write -> must fail and preserve original committed snapshot!
  const failingDriver = createInMemoryAtomicDriver('sqlite_opfs', { failWriteContains: '.tmp.' });
  await failingDriver.write(
    'games_library',
    (await driver.read('games_library'))!
  );
  const failingStorage = new AtomicStorageAdapter({ store, driver: failingDriver });
  await assert.rejects(() => failingStorage.commitAtomic('games_library', { count: 999 }));
  const afterFail = await failingStorage.readVerified<{ count: number }>('games_library');
  assert.equal(afterFail.ok, true);
  if (afterFail.ok) assert.equal(afterFail.data.count, 2);

  // Tamper payload directly -> checksum verification MUST reject!
  await driver.write(
    'games_library',
    JSON.stringify({
      schemaVersion: 2,
      createdAtIso: new Date().toISOString(),
      payloadJson: '{"count":99999}',
      sha256: '0'.repeat(64)
    })
  );
  const tampered = await storage.readVerified('games_library');
  assert.equal(tampered.ok, false);
  if (!tampered.ok) assert.equal(tampered.code, 'CHECKSUM_MISMATCH');
  assert.equal(store.getSnapshot('storage').state, 'ERROR');
});

test('GameReviewService computes adaptive budgets, win-prob curve, and classifications', () => {
  assert.equal(computeReviewBudget({ lowBattery: true }).tier, 'battery');
  assert.equal(computeReviewBudget({ isMobile: true }).tier, 'mobile');
  assert.equal(computeReviewBudget({ isMobile: false, deviceMemoryGb: 8 }).tier, 'desktop');

  assert.equal(scoreToWinPercent({ mate: 3 }), 100);
  assert.equal(scoreToWinPercent({ mate: -2 }), 0);
  assert.ok(Math.abs(scoreToWinPercent({ cp: 0 }) - 50) < 0.01);
  assert.equal(classifyWinPercentDrop(0, true), 'best');
  assert.equal(classifyWinPercentDrop(25, false), 'blunder');
  assert.ok(winLossToMoveAccuracy(0) >= 99);
  assert.ok(winLossToMoveAccuracy(30) < 30);

  const summary = reviewPlies([
    { san: 'e4', mover: 'w', scoreBeforeWhite: { cp: 20 }, scoreAfterWhite: { cp: 25 }, playedIsEngineTopMove: true },
    { san: 'f6', mover: 'b', scoreBeforeWhite: { cp: 25 }, scoreAfterWhite: { cp: 420 }, playedIsEngineTopMove: false }
  ]);
  assert.equal(summary.plies[0].classification, 'best');
  assert.equal(summary.plies[1].classification, 'blunder');
  assert.ok(summary.whiteAccuracy > summary.blackAccuracy);
});

test('Security guards block zip-slip, symlinks, and zip bombs', () => {
  assert.equal(validateArchiveEntryPath('../../etc/passwd').safe, false);
  assert.equal(validateArchiveEntryPath('/abs/path.bin').safe, false);
  assert.equal(validateArchiveEntryPath('C:\\win\\evil.exe').safe, false);
  assert.equal(validateArchiveEntryPath('sym', { isSymlink: true }).safe, false);
  assert.equal(validateArchiveEntryPath('books/book.bin', { allowedExtensions: ['.bin'] }).safe, true);

  assert.equal(validateDecompressionRatio(1024, 1024 * 200).safe, false); // 200:1 bomb
  assert.equal(validateDecompressionRatio(100_000, 500_000).safe, true);
});

test('MonotonicChessClock tracks elapsed time, increment, pause, and flag without drift', () => {
  let fakeNow = 1000;
  const clock = new MonotonicChessClock(10_000, 2_000, () => fakeNow);
  clock.start('w');
  fakeNow += 3_000;
  const afterMove = clock.press();
  assert.equal(afterMove.whiteMs, 9_000); // 10k - 3k + 2k inc
  assert.equal(afterMove.active, 'b');
  clock.pause();
  fakeNow += 50_000;
  assert.equal(clock.snapshot().blackMs, 10_000);
  clock.resume();
  fakeNow += 12_000;
  assert.equal(clock.snapshot().flagged, 'b');
});

test('DisposalRegistry runs cleanup LIFO and reports errors without skipping remaining disposers', () => {
  const order: string[] = [];
  const reg = new DisposalRegistry();
  reg.register('first', () => { order.push('first'); });
  reg.register('boom', () => { throw new Error('expected test error'); });
  reg.register('last', () => { order.push('last'); });
  const res = reg.disposeAll();
  assert.equal(res.count, 3);
  assert.equal(res.errors.length, 1);
  assert.deepEqual(order, ['last', 'first']);
});
