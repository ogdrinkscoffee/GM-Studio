import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EngineAdapter,
  UciTransport,
  computeEngineResources,
  isFullStockfish19Identity,
  probeWasmThreading
} from '../engine/engineAdapter.ts';
import {
  HumanModelAdapter,
  encodeFenToTensorPlanes,
  maskAndCalibratePolicy,
  selectExecutionProvider
} from '../human-ai/humanModelAdapter.ts';
import { SubsystemStore } from '../types/subsystem.ts';

function createFakeTransport(opts: {
  idName?: string;
  crashOnGo?: boolean;
  criticalLine?: string;
} = {}): UciTransport & { commands: string[] } {
  const lineHandlers = new Set<(l: string) => void>();
  const crashHandlers = new Set<(r: string) => void>();
  const commands: string[] = [];
  const emit = (l: string) => {
    for (const h of lineHandlers) h(l);
  };
  return {
    commands,
    send(cmd: string) {
      commands.push(cmd);
      queueMicrotask(() => {
        if (cmd === 'uci') {
          emit(`id name ${opts.idName ?? 'Stockfish 19'}`);
          emit('option name EvalFile type string default nn-sfnnv16.nnue');
          emit('uciok');
        } else if (cmd === 'isready') {
          emit('readyok');
        } else if (cmd.startsWith('go ')) {
          if (opts.criticalLine) {
            emit(opts.criticalLine);
            return;
          }
          if (opts.crashOnGo) {
            for (const h of crashHandlers) h('Simulated worker abort');
            return;
          }
          emit('info depth 12 multipv 1 score cp 28 nps 420000 pv e2e4 e7e5');
          emit('bestmove e2e4 ponder e7e5');
        } else if (cmd === 'stop') {
          emit('bestmove e2e4');
        }
      });
    },
    onLine(handler) {
      lineHandlers.add(handler);
      return () => lineHandlers.delete(handler);
    },
    onCrash(handler) {
      crashHandlers.add(handler);
      return () => crashHandlers.delete(handler);
    },
    terminate() {
      lineHandlers.clear();
      crashHandlers.clear();
    }
  };
}

test('probeWasmThreading explicitly selects single_wasm when not isolated', () => {
  const r1 = probeWasmThreading({ crossOriginIsolated: false, hasSharedArrayBuffer: true });
  assert.equal(r1.mode, 'single_wasm');
  assert.match(r1.reason, /crossOriginIsolated/i);

  const r2 = probeWasmThreading({
    crossOriginIsolated: true,
    hasSharedArrayBuffer: true,
    canAllocateSharedMemory: () => true
  });
  assert.equal(r2.mode, 'threaded_wasm');
});

test('computeEngineResources auto-scales Hash 16/64/128/256 MB and threads', () => {
  assert.equal(computeEngineResources({ lowBattery: true }).hashMb, 16);
  assert.equal(computeEngineResources({ isMobile: true, deviceMemoryGb: 4 }).hashMb, 64);
  assert.equal(computeEngineResources({ deviceMemoryGb: 8, hardwareConcurrency: 4 }).hashMb, 128);
  assert.equal(computeEngineResources({ deviceMemoryGb: 16, hardwareConcurrency: 12 }).hashMb, 256);
});

test('EngineAdapter confirms full SF19 and rejects Lite as DEGRADED', async () => {
  assert.equal(isFullStockfish19Identity('Stockfish 19'), true);
  assert.equal(isFullStockfish19Identity('Stockfish 19 Lite'), false);

  const fullStore = new SubsystemStore();
  const fullEngine = new EngineAdapter({
    store: fullStore,
    createTransport: () => createFakeTransport({ idName: 'Stockfish 19' })
  });
  await fullEngine.init();
  assert.equal(fullStore.getSnapshot('engine').state, 'READY');
  const res = await fullEngine.search({
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    depth: 12,
    multipv: 99 // must clamp to 5
  });
  assert.equal(res.bestmove, 'e2e4');
  assert.equal(res.isFullSf19, true);
  fullEngine.dispose();

  const liteStore = new SubsystemStore();
  const liteEngine = new EngineAdapter({
    store: liteStore,
    createTransport: () => createFakeTransport({ idName: 'Stockfish 19 Lite Single' })
  });
  await liteEngine.init();
  assert.equal(liteStore.getSnapshot('engine').state, 'DEGRADED');
  liteEngine.dispose();
});

test('EngineAdapter rejects malformed FEN pre-dispatch before hitting transport', async () => {
  const transport = createFakeTransport();
  const engine = new EngineAdapter({
    store: new SubsystemStore(),
    createTransport: () => transport
  });
  await assert.rejects(
    () => engine.search({ fen: 'invalid-fen\nquit' }),
    /Pre-dispatch UCI validation rejected/i
  );
  assert.equal(transport.commands.length, 0);
  engine.dispose();
});

test('EngineAdapter traps SF19 CRITICAL ERROR and enters bounded restart then ERROR', async () => {
  const store = new SubsystemStore();
  const engine = new EngineAdapter({
    store,
    createTransport: () =>
      createFakeTransport({
        criticalLine: 'info string CRITICAL ERROR: invalid position'
      })
  });
  const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  await assert.rejects(() => engine.search({ fen }), /CRITICAL ERROR/i);
  assert.equal(store.getSnapshot('engine').state, 'DEGRADED');

  await assert.rejects(() => engine.search({ fen }), /CRITICAL ERROR/i);
  await assert.rejects(() => engine.search({ fen }), /CRITICAL ERROR/i);
  await assert.rejects(() => engine.search({ fen }), /CRITICAL ERROR/i);
  assert.equal(store.getSnapshot('engine').state, 'ERROR');
  engine.dispose();
});

test('Maia-3 tensor encoding, legal-move masking, EP selection, and RAM guard', async () => {
  assert.equal(selectExecutionProvider({ platform: 'windows', hasDirectMl: true }), 'directml');
  assert.equal(selectExecutionProvider({ platform: 'android', hasNnapi: true }), 'nnapi');
  assert.equal(selectExecutionProvider({ platform: 'web', hasWebGpu: true }), 'webgpu');
  assert.equal(selectExecutionProvider({ platform: 'web', hasWebGpu: false }), 'wasm');

  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const planes = encodeFenToTensorPlanes(startFen);
  assert.equal(planes.length, 18 * 64);
  assert.equal(planes[0 * 64 + 8], 1); // White pawn on a2
  assert.equal(planes[12 * 64], 1); // White to move

  // Illegal move e2e5 must be strictly stripped!
  const masked = maskAndCalibratePolicy(startFen, ['e2e4', 'e2e5', 'd2d4'], [2.0, 99.0, 1.0], 1.0);
  assert.equal(masked.some(c => c.uci === 'e2e5'), false);
  assert.equal(masked[0].uci, 'e2e4');
  assert.ok(Math.abs(masked.reduce((s, c) => s + c.humanProbability, 0) - 1) < 1e-6);

  // RAM guard fails closed cleanly.
  const store = new SubsystemStore();
  const maia = new HumanModelAdapter({ store });
  await assert.rejects(() => maia.loadOnDemand({ deviceMemoryGb: 1 }), /RAM/i);
  assert.equal(store.getSnapshot('humanModel').state, 'DEGRADED');

  // Missing asset fails closed cleanly (zero random fallback).
  const maiaMissing = new HumanModelAdapter({ store });
  await assert.rejects(() => maiaMissing.loadOnDemand({ deviceMemoryGb: 8 }), /not staged/i);
  assert.equal(store.getSnapshot('humanModel').state, 'DEGRADED');
});
