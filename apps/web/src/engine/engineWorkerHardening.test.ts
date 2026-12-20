import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { StockfishClient } from './stockfishClient';
import { FairyStockfishClient } from './fairyStockfishClient';
import {
  engineAnalyzeMove,
  engineSearch,
  getEngineRuntimeStatus,
  resetEngineWorkers
} from './engineClient';
import { runEngineRequest, EngineRequest } from './engineOps';
import { runVariantEngineDiagnostics } from './engineDiagnostics';

type TimerFn = typeof globalThis.setTimeout;
type ClearTimerFn = typeof globalThis.clearTimeout;

function installTimerTracker(minTrackedMs = 1000) {
  const origSet = globalThis.setTimeout;
  const origClear = globalThis.clearTimeout;
  const activeLongTimers = new Set<ReturnType<typeof setTimeout>>();

  globalThis.setTimeout = ((fn: (...args: unknown[]) => void, delay?: number, ...args: unknown[]) => {
    const id = origSet(fn, delay, ...args);
    if (typeof delay === 'number' && delay >= minTrackedMs) {
      activeLongTimers.add(id);
    }
    return id;
  }) as unknown as TimerFn;

  globalThis.clearTimeout = ((id?: ReturnType<typeof setTimeout>) => {
    if (id !== undefined) activeLongTimers.delete(id);
    return origClear(id);
  }) as unknown as ClearTimerFn;

  return {
    activeCount: () => activeLongTimers.size,
    restore: () => {
      for (const id of activeLongTimers) origClear(id);
      activeLongTimers.clear();
      globalThis.setTimeout = origSet;
      globalThis.clearTimeout = origClear;
    }
  };
}

test('StockfishClient clears search safety timeouts on early bestmove and recovers via bounded respawn + reset', async () => {
  const origWorker = globalThis.Worker;
  const tracker = installTimerTracker(2000);
  let spawnCount = 0;
  let forceCrashNextSearch = false;

  class MockStockfishWorker {
    onmessage: ((ev: MessageEvent) => void) | null = null;
    onerror: ((ev: Event) => void) | null = null;
    terminated = false;

    constructor(_url: string | URL) {
      spawnCount += 1;
    }

    postMessage(cmd: string) {
      if (this.terminated) return;
      queueMicrotask(() => {
        if (this.terminated) return;
        if (cmd === 'uci') {
          this.onmessage?.({ data: 'id name MockStockfish 19' } as MessageEvent);
          this.onmessage?.({ data: 'uciok' } as MessageEvent);
        } else if (cmd === 'isready') {
          this.onmessage?.({ data: 'readyok' } as MessageEvent);
        } else if (cmd.startsWith('go ')) {
          if (forceCrashNextSearch) {
            this.onerror?.({ type: 'error' } as Event);
            return;
          }
          this.onmessage?.({
            data: 'info depth 12 multipv 1 score cp 32 pv e2e4 e7e5'
          } as MessageEvent);
          this.onmessage?.({ data: 'bestmove e2e4' } as MessageEvent);
        }
      });
    }

    terminate() {
      this.terminated = true;
    }
  }

  globalThis.Worker = MockStockfishWorker as unknown as typeof Worker;

  try {
    const client = new StockfishClient();
    const res = await client.search({
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      movetime: 250
    });

    assert.equal(res.bestmove, 'e2e4');
    assert.equal(res.lines[0]?.cp, 32);
    assert.equal(tracker.activeCount(), 0, 'Early bestmove must clear all dangling search/stop timeouts');
    assert.equal(spawnCount, 1);
    assert.equal(client.isUnavailable, false);

    // Trigger 2 crashes: bounded respawn must keep client available and recover cleanly on the 3rd search
    forceCrashNextSearch = true;
    await assert.rejects(
      () => client.search({ fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', movetime: 200 }),
      /crashed/i
    );
    assert.equal(client.isUnavailable, false, 'Single crash must NOT permanently disable Stockfish');

    await assert.rejects(
      () => client.search({ fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', movetime: 200 }),
      /crashed/i
    );
    assert.equal(client.isUnavailable, false, 'Two consecutive crashes stay within respawn budget');

    forceCrashNextSearch = false;
    const recovered = await client.search({
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      movetime: 200
    });
    assert.equal(recovered.bestmove, 'e2e4');
    assert.equal(tracker.activeCount(), 0);
    assert.equal(client.getStatus().consecutiveFailures, 0);

    // Trigger 3 consecutive crashes -> enters bounded cooldown instead of silent infinite retry
    forceCrashNextSearch = true;
    for (let i = 0; i < 3; i++) {
      await assert.rejects(
        () => client.search({ fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', movetime: 200 })
      );
    }
    assert.equal(client.isUnavailable, true);
    assert.equal(client.getStatus().inCooldown, true);
    assert.equal(tracker.activeCount(), 0);

    // Explicit reset() immediately clears cooldown and allows clean respawn
    forceCrashNextSearch = false;
    client.reset();
    assert.equal(client.isUnavailable, false);
    assert.equal(client.getStatus().inCooldown, false);

    const afterReset = await client.search({
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      movetime: 200
    });
    assert.equal(afterReset.bestmove, 'e2e4');
    assert.equal(tracker.activeCount(), 0);
    client.reset();
  } finally {
    tracker.restore();
    globalThis.Worker = origWorker;
  }
});

test('FairyStockfishClient clears search timers, tolerates transient init failure before cooldown, and resets cleanly', async () => {
  const origWorker = globalThis.Worker;
  const tracker = installTimerTracker(2000);
  let failInit = false;

  class MockFairyWorker {
    onmessage: ((ev: MessageEvent) => void) | null = null;
    onerror: ((ev: Event) => void) | null = null;
    terminated = false;

    constructor(_url: string | URL) {}

    postMessage(cmd: string) {
      if (this.terminated) return;
      queueMicrotask(() => {
        if (this.terminated) return;
        if (failInit && cmd === 'uci') {
          this.onerror?.({ type: 'error' } as Event);
          return;
        }
        if (cmd === 'uci') {
          this.onmessage?.({ data: 'option name UCI_Variant type combo default chess var chess var crazyhouse' } as MessageEvent);
          this.onmessage?.({ data: 'option name Use NNUE type check default false' } as MessageEvent);
          this.onmessage?.({ data: 'uciok' } as MessageEvent);
        } else if (cmd === 'isready') {
          this.onmessage?.({ data: 'readyok' } as MessageEvent);
        } else if (cmd.startsWith('go ')) {
          this.onmessage?.({
            data: 'info depth 8 multipv 1 score cp 44 pv e2e4'
          } as MessageEvent);
          this.onmessage?.({ data: 'bestmove e2e4' } as MessageEvent);
        }
      });
    }

    terminate() {
      this.terminated = true;
    }
  }

  globalThis.Worker = MockFairyWorker as unknown as typeof Worker;

  try {
    const client = new FairyStockfishClient();
    failInit = true;
    await assert.rejects(() =>
      client.search({
        variant: 'crazyhouse',
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[] w KQkq - 0 1',
        movetime: 200
      })
    );
    assert.equal(client.isUnavailable, false, 'Single init failure must not lock out Fairy-Stockfish permanently');
    assert.ok(client.getStatus().consecutiveFailures >= 1);

    failInit = false;
    const res = await client.search({
      variant: 'crazyhouse',
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[] w KQkq - 0 1',
      movetime: 200
    });
    assert.equal(res.bestmove, 'e2e4');
    assert.equal(tracker.activeCount(), 0, 'Early bestmove must clear all Fairy search timers');
    assert.equal(client.getStatus().usesNnue, false);
    client.reset();
  } finally {
    tracker.restore();
    globalThis.Worker = origWorker;
  }
});

test('engineClient isolates search and analysis worker lane failures cleanly', async () => {
  const origWorker = globalThis.Worker;
  const tracker = installTimerTracker(5000);
  let crashSearchLane = true;
  let analysisWorkerCalls = 0;

  class MockLaneWorker {
    onmessage: ((ev: MessageEvent) => void) | null = null;
    onerror: ((ev: Event) => void) | null = null;
    terminated = false;

    constructor(_url: string | URL) {}

    postMessage(envelope: { id: number; req: EngineRequest }) {
      if (this.terminated) return;
      queueMicrotask(() => {
        if (this.terminated) return;
        const { id, req } = envelope;
        if (crashSearchLane && req.op === 'search') {
          this.onerror?.({ type: 'error' } as Event);
          return;
        }
        if (req.op === 'analyzeMove') {
          analysisWorkerCalls += 1;
        }
        try {
          const result = runEngineRequest(req);
          this.onmessage?.({ data: { id, result } } as MessageEvent);
        } catch (err) {
          this.onmessage?.({
            data: { id, error: err instanceof Error ? err.message : String(err) }
          } as MessageEvent);
        }
      });
    }

    terminate() {
      this.terminated = true;
    }
  }

  globalThis.Worker = MockLaneWorker as unknown as typeof Worker;
  resetEngineWorkers();

  try {
    const chess = new Chess();
    // 3 search-lane worker crashes put ONLY 'search' into cooldown while falling back cleanly to JS
    for (let i = 0; i < 3; i++) {
      const searchRes = await engineSearch(chess, 1, 60, { allowStockfish: false });
      assert.ok(searchRes.bestMove, 'Main-thread fallback must still produce a valid search move');
    }

    const statusAfterSearchErrors = getEngineRuntimeStatus();
    assert.equal(statusAfterSearchErrors.lanes.search.inCooldown, true);
    assert.equal(statusAfterSearchErrors.lanes.search.consecutiveFailures, 3);
    assert.equal(
      statusAfterSearchErrors.lanes.analysis.inCooldown,
      false,
      'Search lane failures must NOT poison the analysis worker lane'
    );
    assert.equal(statusAfterSearchErrors.lanes.analysis.consecutiveFailures, 0);

    // Analysis lane must still execute cleanly via its dedicated worker
    const analysisRes = await engineAnalyzeMove(
      chess.fen(),
      { from: 'e2', to: 'e4' },
      60,
      0,
      { allowStockfish: false }
    );
    assert.ok(analysisRes.classification);
    assert.equal(analysisWorkerCalls, 1, 'Analysis lane must continue running in its own worker');
    assert.equal(tracker.activeCount(), 0, 'Worker responses must clear pending request timeouts');

    // Manual reset clears search lane cooldown cleanly
    crashSearchLane = false;
    resetEngineWorkers();
    const afterResetStatus = getEngineRuntimeStatus();
    assert.equal(afterResetStatus.lanes.search.inCooldown, false);
    assert.equal(afterResetStatus.lanes.search.consecutiveFailures, 0);
  } finally {
    resetEngineWorkers();
    tracker.restore();
    globalThis.Worker = origWorker;
  }
});

test('runVariantEngineDiagnostics honestly reports crossOriginIsolated, active tier, and classic HCE status', () => {
  const report = runVariantEngineDiagnostics();
  assert.equal(typeof report.crossOriginIsolated, 'boolean');
  assert.equal(report.fairyUsesNnue, false);
  assert.match(report.nnueStatus, /Use NNUE: false/i);
  assert.ok(['full', 'single_mv', 'fallback'].includes(report.fairyBackendMode));
});

test('engineClient reset invalidates in-flight replies via generation token and clears pending timers', async () => {
  const origWorker = globalThis.Worker;
  const tracker = installTimerTracker(5000);
  let lateReplyTimer: ReturnType<typeof setTimeout> | null = null;

  class HangingAnalysisWorker {
    onmessage: ((ev: MessageEvent) => void) | null = null;
    onerror: ((ev: Event) => void) | null = null;
    terminated = false;

    constructor(_url: string | URL) {}

    postMessage(envelope: { id: number; req: EngineRequest }) {
      if (envelope.req.op !== 'analyzeMove') return;
      lateReplyTimer = globalThis.setTimeout(() => {
        // Simulate a stale reply arriving after reset/termination.
        this.onmessage?.({
          data: {
            id: envelope.id,
            result: {
              classification: 'Best',
              classificationKey: 'best',
              reason: 'stale'
            }
          }
        } as MessageEvent);
      }, 15);
    }

    terminate() {
      this.terminated = true;
    }
  }

  globalThis.Worker = HangingAnalysisWorker as unknown as typeof Worker;
  resetEngineWorkers();

  try {
    const chess = new Chess();
    const pendingPromise = engineAnalyzeMove(
      chess.fen(),
      { from: 'e2', to: 'e4' },
      60,
      0,
      { allowStockfish: false }
    );

    await new Promise(resolve => globalThis.setTimeout(resolve, 3));
    assert.equal(getEngineRuntimeStatus().lanes.analysis.pending, 1, 'Request must be pending on the analysis lane');

    // Reset increments the lane generation, terminates the worker and rejects the pending request.
    resetEngineWorkers();
    await assert.rejects(pendingPromise, /Engine workers reset/);
    assert.equal(getEngineRuntimeStatus().lanes.analysis.pending, 0);
    assert.equal(getEngineRuntimeStatus().lanes.analysis.hasWorker, false);
    assert.equal(tracker.activeCount(), 0, 'Reset must clear the 15s request timeout');

    // Let the stale reply fire and confirm it cannot resurrect pending state.
    await new Promise(resolve => globalThis.setTimeout(resolve, 30));
    assert.equal(getEngineRuntimeStatus().lanes.analysis.pending, 0);
    assert.equal(getEngineRuntimeStatus().lanes.analysis.consecutiveFailures, 0);
  } finally {
    if (lateReplyTimer) globalThis.clearTimeout(lateReplyTimer);
    resetEngineWorkers();
    tracker.restore();
    globalThis.Worker = origWorker;
  }
});
