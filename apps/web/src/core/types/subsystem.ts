/**
 * Core discriminated subsystem state machine contracts, disposal registry,
 * and maxed offline asset slot descriptors.
 *
 * Every core subsystem MUST expose an explicit state (zero silent failures).
 */

export type SubsystemState =
  | 'UNINITIALIZED'
  | 'LOADING'
  | 'READY'
  | 'DEGRADED'
  | 'ERROR';

export type SubsystemId =
  | 'engine'
  | 'openingBook'
  | 'humanModel'
  | 'puzzleDb'
  | 'storage';

export interface SubsystemErrorInfo {
  code: string;
  message: string;
  retryable: boolean;
  hint?: string;
}

export interface SubsystemSnapshot<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  id: SubsystemId;
  label: string;
  state: SubsystemState;
  mode: string;
  reason: string;
  progress: number | null;
  updatedAt: number;
  error: SubsystemErrorInfo | null;
  meta: TMeta;
}

export interface MaxedAssetSlotDescriptor {
  id: 'stockfish19_full' | 'polyglot_book_bin' | 'maia3_79m_onnx' | 'lichess_puzzles_sqlite';
  label: string;
  expectedApproxBytes: number;
  license: 'GPL-3.0' | 'AGPL-3.0' | 'CC0-1.0' | 'ODbL-1.0';
  targetPaths: {
    web: string;
    desktop: string;
    android: string;
  };
  stagedSha256: string | null;
  notes: string;
}

export const MAXED_ASSET_SLOTS: readonly MaxedAssetSlotDescriptor[] = [
  {
    id: 'stockfish19_full',
    label: 'Stockfish 19 Full (SFNNv16)',
    expectedApproxBytes: 99_076_105,
    license: 'GPL-3.0',
    targetPaths: {
      web: 'apps/web/public/stockfish/stockfish-19.wasm',
      desktop: 'apps/desktop/src-tauri/binaries/stockfish-19-x86_64-pc-windows-msvc.exe',
      android: 'apps/android/app/src/main/jniLibs/arm64-v8a/libstockfish19.so'
    },
    stagedSha256: 'a599d78d72e0722d8895be84aca8b492d12e8bba3cdfcbcbc4a64017888c6667',
    notes: 'Full SFNNv16 v19.0.2 WASM staged (threaded 99,076,105 B + single-threaded 99,169,054 B fallback).'
  },
  {
    id: 'polyglot_book_bin',
    label: 'Polyglot Opening Book (book.bin)',
    expectedApproxBytes: 177_973_984,
    license: 'ODbL-1.0',
    targetPaths: {
      web: 'apps/web/public/books/book.bin',
      desktop: 'apps/desktop/src-tauri/resources/books/book.bin',
      android: 'apps/android/app/src/main/assets/books/book.bin'
    },
    stagedSha256: '5b2f1794c20f095e23364a966f682b1c235afd46ec1f1acbc6e4bf72f1f92bfe',
    notes: 'Promoted to Base (177.98 MB, 11,123,374 sorted 16-byte big-endian Polyglot entries queried via O(log N) binary seek).'
  },
  {
    id: 'maia3_79m_onnx',
    label: 'Maia-3 79M ONNX Human Model',
    expectedApproxBytes: 311_720_935,
    license: 'AGPL-3.0',
    targetPaths: {
      web: 'apps/web/public/models/maia3-79m.onnx',
      desktop: 'apps/desktop/src-tauri/resources/maia3-79m.onnx',
      android: 'apps/android/app/src/main/assets/maia3-79m.onnx'
    },
    stagedSha256: 'fbdf7d32b41184c1fb6f352ed901c4cf1b60e93a71b6708c5e9e4c7ca0805c04',
    notes: 'Full FP32 ONNX IR v8 (PyTorch 2.8 export). Loaded lazily on demand with RAM guard.'
  },
  {
    id: 'lichess_puzzles_sqlite',
    label: 'Lichess Pre-Indexed Puzzle DB (1,000,000)',
    expectedApproxBytes: 451_936_256,
    license: 'CC0-1.0',
    targetPaths: {
      web: 'apps/web/public/puzzles/lichess_puzzles.sqlite',
      desktop: 'apps/desktop/src-tauri/resources/lichess_puzzles.sqlite',
      android: 'apps/android/app/src/main/assets/lichess_puzzles.sqlite'
    },
    stagedSha256: 'd3b76dbaf6935bd125187bcf0cb842922ee7f6c2543205a947521c940128365c',
    notes: '1,000,000 indexed Lichess CC0 puzzles (4,527,699 theme links). Full 6,217,718-row dump supported via scripts/build-lichess-puzzle-db.py locally.'
  }
] as const;

export const INITIAL_SUBSYSTEM_LABELS: Record<SubsystemId, string> = {
  engine: 'Stockfish 19 Engine',
  openingBook: 'Polyglot Opening Book',
  humanModel: 'Maia-3 79M Human AI',
  puzzleDb: 'Lichess Puzzle Database',
  storage: 'Atomic Local Storage'
};

export function createInitialSnapshot(
  id: SubsystemId,
  mode = 'uninitialized',
  reason = 'Not yet initialized'
): SubsystemSnapshot {
  return {
    id,
    label: INITIAL_SUBSYSTEM_LABELS[id],
    state: 'UNINITIALIZED',
    mode,
    reason,
    progress: null,
    updatedAt: Date.now(),
    error: null,
    meta: {}
  };
}

export type SubsystemListener = (snapshots: Record<SubsystemId, SubsystemSnapshot>) => void;

export interface DiagnosticsBundle {
  schemaVersion: 1;
  generatedAtIso: string;
  userAgent: string;
  online: boolean;
  crossOriginIsolated: boolean;
  sharedArrayBufferAvailable: boolean;
  deviceMemoryGb: number | null;
  hardwareConcurrency: number | null;
  subsystems: Record<SubsystemId, SubsystemSnapshot>;
  maxedAssetSlots: readonly MaxedAssetSlotDescriptor[];
  telemetryEnabled: false;
}

export class SubsystemStore {
  private snapshots: Record<SubsystemId, SubsystemSnapshot> = {
    engine: createInitialSnapshot('engine'),
    openingBook: createInitialSnapshot('openingBook'),
    humanModel: createInitialSnapshot('humanModel'),
    puzzleDb: createInitialSnapshot('puzzleDb'),
    storage: createInitialSnapshot('storage')
  };

  private listeners = new Set<SubsystemListener>();

  getSnapshot(id: SubsystemId): SubsystemSnapshot {
    return this.snapshots[id];
  }

  getAll(): Record<SubsystemId, SubsystemSnapshot> {
    return { ...this.snapshots };
  }

  update(
    id: SubsystemId,
    patch: Partial<Omit<SubsystemSnapshot, 'id' | 'label' | 'updatedAt'>>
  ): SubsystemSnapshot {
    const prev = this.snapshots[id];
    const next: SubsystemSnapshot = {
      ...prev,
      ...patch,
      id,
      label: prev.label,
      meta: patch.meta ? { ...prev.meta, ...patch.meta } : prev.meta,
      updatedAt: Date.now()
    };
    this.snapshots = { ...this.snapshots, [id]: next };
    const snap = this.getAll();
    for (const listener of this.listeners) {
      listener(snap);
    }
    return next;
  }

  subscribe(listener: SubsystemListener): () => void {
    this.listeners.add(listener);
    listener(this.getAll());
    return () => {
      this.listeners.delete(listener);
    };
  }

  buildDiagnosticsBundle(): DiagnosticsBundle {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
    return {
      schemaVersion: 1,
      generatedAtIso: new Date().toISOString(),
      userAgent: nav?.userAgent ?? 'node-runtime',
      online: typeof navigator !== 'undefined' ? Boolean(navigator.onLine) : false,
      crossOriginIsolated: Boolean(globalThis.crossOriginIsolated),
      sharedArrayBufferAvailable: typeof SharedArrayBuffer !== 'undefined',
      deviceMemoryGb: typeof nav?.deviceMemory === 'number' ? nav.deviceMemory : null,
      hardwareConcurrency: typeof nav?.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
      subsystems: this.getAll(),
      maxedAssetSlots: MAXED_ASSET_SLOTS,
      telemetryEnabled: false
    };
  }
}

export type Disposer = () => void;

/**
 * Deterministic cleanup registry for workers, subprocesses, timers, audio nodes, and observers.
 */
export class DisposalRegistry {
  private disposers: Array<{ label: string; dispose: Disposer }> = [];
  private disposed = false;

  register(label: string, dispose: Disposer): Disposer {
    if (this.disposed) {
      dispose();
      return () => undefined;
    }
    const entry = { label, dispose };
    this.disposers.push(entry);
    return () => {
      const idx = this.disposers.indexOf(entry);
      if (idx !== -1) this.disposers.splice(idx, 1);
    };
  }

  get size(): number {
    return this.disposers.length;
  }

  disposeAll(): { count: number; errors: Array<{ label: string; message: string }> } {
    this.disposed = true;
    const errors: Array<{ label: string; message: string }> = [];
    const list = this.disposers.splice(0, this.disposers.length).reverse();
    for (const item of list) {
      try {
        item.dispose();
      } catch (err) {
        errors.push({
          label: item.label,
          message: err instanceof Error ? err.message : String(err)
        });
      }
    }
    return { count: list.length, errors };
  }
}

export const studioSubsystemStore = new SubsystemStore();
