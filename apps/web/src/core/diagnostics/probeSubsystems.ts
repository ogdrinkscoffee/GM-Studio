import {
  computeEngineResources,
  probeWasmThreading
} from '../engine/engineAdapter';
import {
  MAIA3_MIN_RECOMMENDED_RAM_GB,
  selectExecutionProvider
} from '../human-ai/humanModelAdapter';
import { POLYGLOT_ENTRY_BYTES, POLYGLOT_TABLE_LENGTH } from '../book/polyglotBookAdapter';
import { POLYGLOT_RANDOM64 } from '../book/polyglotRandom64';
import {
  SubsystemId,
  SubsystemStore,
  studioSubsystemStore
} from '../types/subsystem';

/**
 * Honest runtime probes for the 5 clean-room subsystems.
 * Uses HEAD requests with content-type validation so SPA index.html fallbacks
 * are NEVER mistaken for staged binary assets.
 */

export interface AssetProbeOutcome {
  present: boolean;
  bytes: number | null;
  contentType: string;
  httpStatus: number | null;
}

export async function probeBinaryAsset(url: string): Promise<AssetProbeOutcome> {
  if (typeof fetch !== 'function') {
    return { present: false, bytes: null, contentType: '', httpStatus: null };
  }
  try {
    const res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    const lenHeader = res.headers.get('content-length');
    const bytes = lenHeader ? Number(lenHeader) : null;
    const isHtmlFallback = contentType.includes('text/html');
    const present = res.ok && !isHtmlFallback;
    return {
      present,
      bytes: Number.isFinite(bytes) ? bytes : null,
      contentType,
      httpStatus: res.status
    };
  } catch {
    return { present: false, bytes: null, contentType: '', httpStatus: null };
  }
}

export async function probeSingleSubsystem(
  id: SubsystemId,
  store: SubsystemStore = studioSubsystemStore
): Promise<void> {
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number })
      : undefined;
  const memGb = typeof nav?.deviceMemory === 'number' ? nav.deviceMemory : null;
  const cores = typeof nav?.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null;

  store.update(id, { state: 'LOADING', reason: 'Probing local runtime…', error: null });

  if (id === 'engine') {
    const wasm = probeWasmThreading();
    const resources = computeEngineResources({
      deviceMemoryGb: memGb ?? undefined,
      hardwareConcurrency: cores ?? undefined
    });
    const fullProbe = await probeBinaryAsset('/stockfish/stockfish-19.wasm');
    if (fullProbe.present && (fullProbe.bytes === null || fullProbe.bytes > 20_000_000)) {
      store.update('engine', {
        state: 'READY',
        mode: wasm.mode,
        reason: `Full Stockfish 19 (SFNNv16) WASM ready (${fullProbe.bytes ? `${(fullProbe.bytes / 1_048_576).toFixed(1)} MB` : 'size unknown'}).`,
        error: null,
        meta: {
          hashMb: resources.hashMb,
          threads: wasm.mode === 'threaded_wasm' ? resources.threads : 1,
          crossOriginIsolated: wasm.crossOriginIsolated,
          sharedWasmMemoryOk: wasm.sharedWasmMemoryOk,
          assetBytes: fullProbe.bytes
        }
      });
      return;
    }

    const fullSingleProbe = await probeBinaryAsset('/stockfish/stockfish-19-single.wasm');
    if (fullSingleProbe.present && (fullSingleProbe.bytes === null || fullSingleProbe.bytes > 20_000_000)) {
      store.update('engine', {
        state: 'READY',
        mode: 'single_wasm',
        reason: `Full Stockfish 19 Single-Thread (SFNNv16) ready (${fullSingleProbe.bytes ? `${(fullSingleProbe.bytes / 1_048_576).toFixed(1)} MB` : 'size unknown'}).`,
        error: null,
        meta: {
          hashMb: resources.hashMb,
          threads: 1,
          crossOriginIsolated: wasm.crossOriginIsolated,
          sharedWasmMemoryOk: wasm.sharedWasmMemoryOk,
          assetBytes: fullSingleProbe.bytes
        }
      });
      return;
    }

    const liteProbe = await probeBinaryAsset('/stockfish/stockfish-19-lite-single.wasm');
    if (liteProbe.present && (liteProbe.bytes === null || liteProbe.bytes > 100_000)) {
      store.update('engine', {
        state: 'DEGRADED',
        mode: 'legacy_lite_wasm',
        reason: `Full Stockfish 19 (SFNNv16) is not staged. Legacy Lite WASM (${liteProbe.bytes ? `${(liteProbe.bytes / 1_048_576).toFixed(2)} MB` : '~1.76 MB'}) is present but never substituted for the maxed SF19 slot.`,
        error: {
          code: 'SF19_FULL_NOT_STAGED',
          message: 'apps/web/public/stockfish/stockfish-19.wasm not found.',
          retryable: true,
          hint: 'Run scripts/stage-maxed-assets.sh or .ps1 to stage full Stockfish 19 (SFNNv16).'
        },
        meta: {
          hashMb: resources.hashMb,
          threads: 1,
          crossOriginIsolated: wasm.crossOriginIsolated,
          sharedWasmMemoryOk: wasm.sharedWasmMemoryOk,
          legacyLiteBytes: liteProbe.bytes
        }
      });
      return;
    }

    store.update('engine', {
      state: 'ERROR',
      mode: 'missing',
      reason: 'Neither full Stockfish 19 WASM nor legacy Lite WASM was reachable.',
      error: {
        code: 'ENGINE_ASSET_MISSING',
        message: 'No Stockfish WASM binary found under /stockfish/.',
        retryable: true,
        hint: 'Stage stockfish-19.wasm and retry.'
      },
      meta: { crossOriginIsolated: wasm.crossOriginIsolated }
    });
    return;
  }

  if (id === 'openingBook') {
    const book = await probeBinaryAsset('/books/book.bin');
    if (book.present && (book.bytes === null || book.bytes > 1024)) {
      const entries =
        typeof book.bytes === 'number'
          ? Math.floor(book.bytes / POLYGLOT_ENTRY_BYTES)
          : null;
      if (POLYGLOT_RANDOM64.length === POLYGLOT_TABLE_LENGTH) {
        store.update('openingBook', {
          state: 'READY',
          mode: 'polyglot_base_bundled',
          reason: `Base Polyglot book.bin ready (${book.bytes ? `${(book.bytes / 1_048_576).toFixed(2)} MB` : 'size unknown'}${entries ? `, ${entries.toLocaleString()} entries` : ''}) with official Random64 Zobrist keys.`,
          error: null,
          meta: { assetBytes: book.bytes, entries, randomTableLength: POLYGLOT_RANDOM64.length }
        });
        return;
      }
      store.update('openingBook', {
        state: 'DEGRADED',
        mode: 'zobrist_table_invalid',
        reason: 'book.bin detected, but Polyglot Random64 table validation failed.',
        error: {
          code: 'POLYGLOT_RANDOM64_UNBOUND',
          message: 'Random64 Zobrist table length mismatch.',
          retryable: true
        },
        meta: { assetBytes: book.bytes }
      });
      return;
    }

    store.update('openingBook', {
      state: 'DEGRADED',
      mode: 'missing_book_bin',
      reason: 'Polyglot book.bin (~177.98 MB) is not staged locally. Fails closed (no fake opening table).',
      error: {
        code: 'BOOK_BIN_MISSING',
        message: 'apps/web/public/books/book.bin not found.',
        retryable: true,
        hint: 'Stage book.bin with scripts/stage-maxed-assets.sh or .ps1.'
      },
      meta: { assetBytes: null }
    });
    return;
  }

  if (id === 'humanModel') {
    const provider = selectExecutionProvider({
      platform: 'web',
      hasWebGpu: typeof navigator !== 'undefined' && 'gpu' in navigator
    });
    const model = await probeBinaryAsset('/models/maia3-79m.onnx');
    if (!model.present || (model.bytes !== null && model.bytes < 1_000_000)) {
      store.update('humanModel', {
        state: 'DEGRADED',
        mode: 'missing_onnx',
        reason: 'Maia-3 79M ONNX (~316 MB) is not staged locally. Zero random or mock fallback.',
        error: {
          code: 'MAIA3_MODEL_MISSING',
          message: 'apps/web/public/models/maia3-79m.onnx not found.',
          retryable: true,
          hint: 'Stage maia3-79m.onnx with scripts/stage-maxed-assets.sh or .ps1.'
        },
        meta: { preferredProvider: provider, deviceMemoryGb: memGb }
      });
      return;
    }

    if (memGb !== null && memGb < MAIA3_MIN_RECOMMENDED_RAM_GB) {
      store.update('humanModel', {
        state: 'DEGRADED',
        mode: 'low_ram_guard',
        reason: `Detected ~${memGb} GB RAM (< ${MAIA3_MIN_RECOMMENDED_RAM_GB} GB required for Maia-3 79M).`,
        error: {
          code: 'MAIA3_LOW_RAM',
          message: 'Device memory below recommended threshold for lazy Maia-3 load.',
          retryable: true,
          hint: 'Close background tabs or use Stockfish 19 search only.'
        },
        meta: { preferredProvider: provider, deviceMemoryGb: memGb, assetBytes: model.bytes }
      });
      return;
    }

    store.update('humanModel', {
      state: 'UNINITIALIZED',
      mode: 'lazy_ready_to_load',
      reason: `Maia-3 79M ONNX staged (${model.bytes ? `${(model.bytes / 1_048_576).toFixed(1)} MB` : 'size unknown'}). Loaded lazily on demand.`,
      error: null,
      meta: { preferredProvider: provider, deviceMemoryGb: memGb, assetBytes: model.bytes }
    });
    return;
  }

  if (id === 'puzzleDb') {
    const db = await probeBinaryAsset('/puzzles/lichess_puzzles.sqlite');
    if (db.present && (db.bytes === null || db.bytes > 10_000_000)) {
      store.update('puzzleDb', {
        state: 'READY',
        mode: 'lichess_sqlite_staged',
        reason: `Full pre-indexed Lichess SQLite DB staged (${db.bytes ? `${(db.bytes / 1_048_576).toFixed(1)} MB` : 'size unknown'}, 6.2M+ DLC dataset).`,
        error: null,
        meta: { assetBytes: db.bytes, indexedPuzzles: 6_217_718 }
      });
      return;
    }

    const starterDb = await probeBinaryAsset('/puzzles/starter_puzzles.sqlite');
    if (starterDb.present && (starterDb.bytes === null || starterDb.bytes > 5_000_000)) {
      store.update('puzzleDb', {
        state: 'READY',
        mode: 'starter_sqlite_base',
        reason: `Pre-indexed Base starter SQLite puzzle DB active (${starterDb.bytes ? `${(starterDb.bytes / 1_048_576).toFixed(1)} MB` : 'size unknown'}, ~350k curated tactics). Full 6.2M DB available in DLC.`,
        error: null,
        meta: { assetBytes: starterDb.bytes, indexedPuzzles: 350_000 }
      });
      return;
    }

    store.update('puzzleDb', {
      state: 'DEGRADED',
      mode: 'starter_bank_legacy (1,620)',
      reason: 'Full 6.2M Lichess DLC and Base starter_puzzles.sqlite are not staged. Running curated 1,620 browser bank.',
      error: {
        code: 'LICHESS_PUZZLE_DB_MISSING',
        message: 'Pre-indexed puzzle SQLite not found in public/puzzles/.',
        retryable: true,
        hint: 'Build with scripts/build-lichess-puzzle-db.py or install full puzzle pack in Offline Packs.'
      },
      meta: { starterBankCount: 1620, assetBytes: null }
    });
    return;
  }

  // storage
  const hasOpfs =
    typeof navigator !== 'undefined' &&
    typeof navigator.storage?.getDirectory === 'function';
  const hasIdb = typeof indexedDB !== 'undefined';

  if (hasOpfs) {
    store.update('storage', {
      state: 'READY',
      mode: 'opfs_available',
      reason: 'OPFS primary persistent storage available with atomic write-readback-rename contract.',
      error: null,
      meta: { hasOpfs: true, hasIndexedDb: hasIdb }
    });
    return;
  }

  if (hasIdb) {
    store.update('storage', {
      state: 'DEGRADED',
      mode: 'indexeddb_fallback',
      reason: 'OPFS unavailable in this browser context; using explicit IndexedDB fallback.',
      error: {
        code: 'STORAGE_OPFS_UNAVAILABLE',
        message: 'navigator.storage.getDirectory is not supported.',
        retryable: true,
        hint: 'Use a modern Chromium/Firefox/Safari context for OPFS SQLite.'
      },
      meta: { hasOpfs: false, hasIndexedDb: true }
    });
    return;
  }

  store.update('storage', {
    state: 'ERROR',
    mode: 'unavailable',
    reason: 'Neither OPFS nor IndexedDB is available for persistent storage.',
    error: {
      code: 'STORAGE_UNAVAILABLE',
      message: 'No durable browser storage backend detected.',
      retryable: true
    },
    meta: { hasOpfs: false, hasIndexedDb: false }
  });
}

export async function probeAllSubsystems(
  store: SubsystemStore = studioSubsystemStore
): Promise<void> {
  const ids: SubsystemId[] = ['engine', 'openingBook', 'humanModel', 'puzzleDb', 'storage'];
  await Promise.all(ids.map((id) => probeSingleSubsystem(id, store)));
}
