import {
  clampAnalysisMultiPv,
  isCriticalEngineLine,
  validateUciCommandInput
} from '../../engine/engineGuard';
import {
  SubsystemStore,
  studioSubsystemStore
} from '../types/subsystem';

/**
 * Clean-room Stockfish 19 (SFNNv16) EngineAdapter with:
 * - Strict serialized UCI queue (`uci -> uciok`, `isready -> readyok`, `stop` + `bestmove` barrier)
 * - Pre-dispatch FEN/UCI validation (guards against SF19 CRITICAL ERROR aborts)
 * - Explicit full SF19 vs Lite verification (never silently claims Lite is full SFNNv16)
 * - SharedArrayBuffer / crossOriginIsolated + WebAssembly.Memory probe
 * - Auto-scaled Hash (16 / 64 / 128 / 256 MB) and CPU Threads
 * - Bounded auto-restart recovery reporting explicit SubsystemStore state
 */

export type WasmThreadingMode = 'threaded_wasm' | 'single_wasm';

export interface WasmProbeResult {
  mode: WasmThreadingMode;
  crossOriginIsolated: boolean;
  sharedArrayBuffer: boolean;
  sharedWasmMemoryOk: boolean;
  reason: string;
}

export function probeWasmThreading(env?: {
  crossOriginIsolated?: boolean;
  hasSharedArrayBuffer?: boolean;
  canAllocateSharedMemory?: () => boolean;
}): WasmProbeResult {
  const crossOriginIsolated = env?.crossOriginIsolated ?? Boolean(globalThis.crossOriginIsolated);
  const sharedArrayBuffer = env?.hasSharedArrayBuffer ?? typeof SharedArrayBuffer !== 'undefined';

  if (!crossOriginIsolated) {
    return {
      mode: 'single_wasm',
      crossOriginIsolated: false,
      sharedArrayBuffer,
      sharedWasmMemoryOk: false,
      reason: 'crossOriginIsolated is false; falling back explicitly to single-threaded WASM.'
    };
  }
  if (!sharedArrayBuffer) {
    return {
      mode: 'single_wasm',
      crossOriginIsolated: true,
      sharedArrayBuffer: false,
      sharedWasmMemoryOk: false,
      reason: 'SharedArrayBuffer is unavailable; falling back explicitly to single-threaded WASM.'
    };
  }

  let sharedWasmMemoryOk = false;
  try {
    if (env?.canAllocateSharedMemory) {
      sharedWasmMemoryOk = env.canAllocateSharedMemory();
    } else if (typeof WebAssembly !== 'undefined' && typeof WebAssembly.Memory === 'function') {
      const mem = new WebAssembly.Memory({ initial: 1, maximum: 2, shared: true });
      sharedWasmMemoryOk = mem.buffer instanceof SharedArrayBuffer;
    }
  } catch {
    sharedWasmMemoryOk = false;
  }

  if (!sharedWasmMemoryOk) {
    return {
      mode: 'single_wasm',
      crossOriginIsolated: true,
      sharedArrayBuffer: true,
      sharedWasmMemoryOk: false,
      reason: 'Shared WebAssembly.Memory allocation was blocked; using single-threaded WASM.'
    };
  }

  return {
    mode: 'threaded_wasm',
    crossOriginIsolated: true,
    sharedArrayBuffer: true,
    sharedWasmMemoryOk: true,
    reason: 'Cross-origin isolated with verified shared WebAssembly.Memory.'
  };
}

export interface EngineResourceAllocation {
  hashMb: 16 | 64 | 128 | 256;
  threads: number;
  tier: 'battery' | 'mobile' | 'desktop' | 'workstation';
}

export function computeEngineResources(options: {
  lowBattery?: boolean;
  isMobile?: boolean;
  deviceMemoryGb?: number;
  hardwareConcurrency?: number;
} = {}): EngineResourceAllocation {
  const cores = Math.max(1, Math.floor(options.hardwareConcurrency ?? 2));
  const mem = typeof options.deviceMemoryGb === 'number' && Number.isFinite(options.deviceMemoryGb)
    ? options.deviceMemoryGb
    : 4;

  if (options.lowBattery || mem <= 2) {
    return { hashMb: 16, threads: 1, tier: 'battery' };
  }
  if (options.isMobile || mem <= 4) {
    return { hashMb: 64, threads: Math.min(2, Math.max(1, cores - 1)), tier: 'mobile' };
  }
  if (mem >= 16 && cores >= 8) {
    return { hashMb: 256, threads: Math.min(8, Math.max(2, cores - 2)), tier: 'workstation' };
  }
  return { hashMb: 128, threads: Math.min(4, Math.max(1, cores - 1)), tier: 'desktop' };
}

export function isFullStockfish19Identity(idLine: string, evalFile?: string): boolean {
  const combined = `${idLine} ${evalFile ?? ''}`.toLowerCase();
  if (combined.includes('lite')) return false;
  return combined.includes('stockfish 19') || combined.includes('sf19');
}

export interface UciTransport {
  send(command: string): void;
  onLine(handler: (line: string) => void): () => void;
  onCrash(handler: (reason: string) => void): () => void;
  terminate(): void;
}

export interface AdapterSearchRequest {
  fen: string;
  moves?: string[];
  depth?: number;
  movetimeMs?: number;
  multipv?: number;
  key?: string;
}

export interface AdapterPvLine {
  multipv: number;
  depth: number;
  nps?: number;
  cp?: number;
  mate?: number;
  pv: string[];
}

export interface AdapterSearchResponse {
  bestmove: string | null;
  lines: AdapterPvLine[];
  engineId: string;
  isFullSf19: boolean;
}

interface PendingSearch {
  req: AdapterSearchRequest;
  resolve: (res: AdapterSearchResponse) => void;
  reject: (err: Error) => void;
}

export const MAX_ENGINE_RESTARTS = 3;

export class EngineAdapter {
  private readonly createTransport: () => UciTransport;
  private readonly store: SubsystemStore;
  private readonly resources: EngineResourceAllocation;
  private transport: UciTransport | null = null;
  private unsubLine: (() => void) | null = null;
  private unsubCrash: (() => void) | null = null;
  private queue: PendingSearch[] = [];
  private activeJob: PendingSearch | null = null;
  private waitingForStopBestmove = false;
  private waiter: {
    match: (line: string) => boolean;
    resolve: (line: string) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;
  private lines = new Map<number, AdapterPvLine>();
  private engineId = '';
  private evalFile = '';
  private restarts = 0;
  private initialized = false;
  private disposed = false;

  constructor(options: {
    createTransport: () => UciTransport;
    store?: SubsystemStore;
    resources?: EngineResourceAllocation;
  }) {
    this.createTransport = options.createTransport;
    this.store = options.store ?? studioSubsystemStore;
    this.resources = options.resources ?? computeEngineResources();
  }

  private clearWaiter(err?: Error): void {
    if (!this.waiter) return;
    const w = this.waiter;
    this.waiter = null;
    clearTimeout(w.timer);
    if (err) w.reject(err);
  }

  private waitForLine(match: (line: string) => boolean, timeoutMs = 5000): Promise<string> {
    this.clearWaiter(new Error('Superseded UCI waiter'));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.waiter) {
          this.waiter = null;
          reject(new Error(`UCI handshake timed out after ${timeoutMs}ms`));
        }
      }, timeoutMs);
      this.waiter = { match, resolve, reject, timer };
    });
  }

  private detachTransport(): void {
    this.unsubLine?.();
    this.unsubCrash?.();
    this.unsubLine = null;
    this.unsubCrash = null;
    if (this.transport) {
      this.transport.terminate();
      this.transport = null;
    }
    this.initialized = false;
    this.waitingForStopBestmove = false;
  }

  async init(handshakeTimeoutMs = 15_000): Promise<void> {
    if (this.disposed) throw new Error('EngineAdapter has been disposed');
    if (this.initialized && this.transport) return;

    const probe = probeWasmThreading();
    this.store.update('engine', {
      state: 'LOADING',
      mode: probe.mode,
      reason: 'Starting UCI handshake…',
      error: null,
      meta: {
        hashMb: this.resources.hashMb,
        threads: this.resources.threads,
        tier: this.resources.tier,
        threadingReason: probe.reason
      }
    });

    this.detachTransport();
    const t = this.createTransport();
    this.transport = t;
    this.engineId = '';
    this.evalFile = '';

    this.unsubLine = t.onLine(line => this.handleLine(line));
    this.unsubCrash = t.onCrash(reason => this.handleCrash(reason));

    try {
      t.send('uci');
      await this.waitForLine(l => l.trim() === 'uciok', handshakeTimeoutMs);
      t.send(`setoption name Hash value ${this.resources.hashMb}`);
      t.send(`setoption name Threads value ${this.resources.threads}`);
      t.send('isready');
      await this.waitForLine(l => l.trim() === 'readyok', 5000);
      this.initialized = true;

      const isFull = isFullStockfish19Identity(this.engineId, this.evalFile);
      this.store.update('engine', {
        state: isFull ? 'READY' : 'DEGRADED',
        mode: isFull ? `sf19_full (${probe.mode})` : `lite_detected (${probe.mode})`,
        reason: isFull
          ? `Ready (${this.engineId})`
          : `Detected non-full engine "${this.engineId || 'unknown'}". Full SF19 SFNNv16 binary is required for the maxed slot.`,
        error: isFull
          ? null
          : {
              code: 'LITE_ENGINE_REJECTED',
              message: 'Only a Lite engine responded. Stage full Stockfish 19 (SFNNv16) to reach READY.',
              retryable: true,
              hint: 'Run scripts/stage-maxed-assets.sh or scripts/stage-maxed-assets.ps1.'
            },
        meta: {
          engineId: this.engineId,
          evalFile: this.evalFile,
          isFullSf19: isFull,
          restarts: this.restarts
        }
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.detachTransport();
      this.store.update('engine', {
        state: 'ERROR',
        reason: msg,
        error: {
          code: 'ENGINE_INIT_FAILED',
          message: msg,
          retryable: true
        }
      });
      throw err instanceof Error ? err : new Error(msg);
    }
  }

  private handleLine(raw: string): void {
    const line = String(raw).trim();
    if (!line) return;

    if (isCriticalEngineLine(line)) {
      this.handleCrash(`CRITICAL ENGINE ERROR: ${line.slice(0, 180)}`);
      return;
    }

    if (line.startsWith('id name ')) {
      this.engineId = line.slice(8).trim();
    } else if (line.startsWith('option name EvalFile ') && line.includes(' default ')) {
      this.evalFile = line.split(' default ')[1]?.trim() ?? '';
    }

    if (this.waiter && this.waiter.match(line)) {
      const w = this.waiter;
      this.waiter = null;
      clearTimeout(w.timer);
      w.resolve(line);
      return;
    }

    if (line.startsWith('info ') && !line.includes('bound') && this.activeJob && !this.waitingForStopBestmove) {
      const parsed = parseUciInfoLine(line);
      if (parsed) this.lines.set(parsed.multipv, parsed);
      return;
    }

    if (line.startsWith('bestmove')) {
      const best = line.split(/\s+/)[1];
      const job = this.activeJob;
      const wasSupersededStop = this.waitingForStopBestmove;
      this.activeJob = null;
      this.waitingForStopBestmove = false;

      if (job) {
        if (wasSupersededStop) {
          job.reject(new Error('Search superseded'));
        } else {
          const sorted = [...this.lines.values()].sort((a, b) => a.multipv - b.multipv);
          job.resolve({
            bestmove: best && best !== '(none)' ? best : null,
            lines: sorted,
            engineId: this.engineId,
            isFullSf19: isFullStockfish19Identity(this.engineId, this.evalFile)
          });
        }
      }
      this.lines.clear();
      this.pump();
    }
  }

  private handleCrash(reason: string): void {
    this.clearWaiter(new Error(reason));
    this.detachTransport();
    const failedJob = this.activeJob;
    this.activeJob = null;
    this.lines.clear();
    failedJob?.reject(new Error(reason));

    if (this.restarts < MAX_ENGINE_RESTARTS) {
      this.restarts += 1;
      this.store.update('engine', {
        state: 'DEGRADED',
        reason: `Engine crashed (${reason}). Restart attempt ${this.restarts}/${MAX_ENGINE_RESTARTS}.`,
        error: {
          code: 'ENGINE_CRASHED',
          message: reason,
          retryable: true
        },
        meta: { restarts: this.restarts }
      });
      this.pump();
      return;
    }

    this.store.update('engine', {
      state: 'ERROR',
      reason: `Engine stopped after ${MAX_ENGINE_RESTARTS} restart attempts: ${reason}`,
      error: {
        code: 'ENGINE_RESTART_EXHAUSTED',
        message: reason,
        retryable: true,
        hint: 'Click Retry Engine in the Diagnostics drawer to reset the failure counter.'
      },
      meta: { restarts: this.restarts }
    });
    const fatal = new Error(`Engine unavailable after bounded restarts: ${reason}`);
    for (const j of this.queue.splice(0, this.queue.length)) {
      j.reject(fatal);
    }
  }

  async search(req: AdapterSearchRequest): Promise<AdapterSearchResponse> {
    if (this.disposed) throw new Error('EngineAdapter has been disposed');

    // Mandatory SF19 pre-dispatch validation guard.
    const validation = validateUciCommandInput(req.fen, req.moves, {
      allowPockets: false,
      minRanks: 8,
      maxRanks: 8,
      minFiles: 8,
      maxFiles: 8
    });
    if (!validation.valid) {
      const msg = `Pre-dispatch UCI validation rejected input: ${validation.reason}`;
      throw new Error(msg);
    }

    return new Promise<AdapterSearchResponse>((resolve, reject) => {
      if (req.key) {
        this.queue = this.queue.filter(item => {
          if (item.req.key !== req.key) return true;
          item.reject(new Error('Search superseded'));
          return false;
        });
        if (this.activeJob && this.activeJob.req.key === req.key && !this.waitingForStopBestmove) {
          this.waitingForStopBestmove = true;
          this.transport?.send('stop');
        }
      }
      this.queue.push({ req, resolve, reject });
      this.pump();
    });
  }

  private pump(): void {
    if (this.activeJob || this.queue.length === 0 || this.disposed) return;
    const job = this.queue.shift()!;
    this.activeJob = job;

    const run = async () => {
      if (!this.initialized || !this.transport) {
        await this.init();
      }
      if (this.activeJob !== job || !this.transport) return;

      const multipv = clampAnalysisMultiPv(job.req.multipv);
      this.transport.send(`setoption name MultiPV value ${multipv}`);
      this.transport.send('isready');
      await this.waitForLine(l => l.trim() === 'readyok', 5000);
      if (this.activeJob !== job || !this.transport) return;

      this.lines.clear();
      const movesPart = job.req.moves && job.req.moves.length > 0 ? ` moves ${job.req.moves.join(' ')}` : '';
      this.transport.send(`position fen ${job.req.fen.trim()}${movesPart}`);

      const limits: string[] = [];
      if (typeof job.req.depth === 'number' && job.req.depth > 0) limits.push(`depth ${Math.floor(job.req.depth)}`);
      if (typeof job.req.movetimeMs === 'number' && job.req.movetimeMs > 0) {
        limits.push(`movetime ${Math.floor(job.req.movetimeMs)}`);
      }
      this.transport.send(`go ${limits.length > 0 ? limits.join(' ') : 'movetime 500'}`);
    };

    run().catch(err => {
      if (this.activeJob === job) {
        this.activeJob = null;
        job.reject(err instanceof Error ? err : new Error(String(err)));
        this.pump();
      }
    });
  }

  retry(): void {
    this.restarts = 0;
    this.store.update('engine', {
      state: 'UNINITIALIZED',
      reason: 'Reset by user — ready to initialize.',
      error: null,
      meta: { restarts: 0 }
    });
    this.detachTransport();
  }

  dispose(): void {
    this.disposed = true;
    this.clearWaiter(new Error('EngineAdapter disposed'));
    const abortErr = new Error('EngineAdapter disposed');
    this.activeJob?.reject(abortErr);
    this.activeJob = null;
    for (const j of this.queue.splice(0, this.queue.length)) {
      j.reject(abortErr);
    }
    this.detachTransport();
  }
}

export function parseUciInfoLine(line: string): AdapterPvLine | null {
  const tokens = line.trim().split(/\s+/);
  let multipv = 1;
  let depth = 0;
  let nps: number | undefined;
  let cp: number | undefined;
  let mate: number | undefined;
  let pv: string[] = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t === 'multipv') multipv = Number.parseInt(tokens[++i] ?? '1', 10);
    else if (t === 'depth') depth = Number.parseInt(tokens[++i] ?? '0', 10);
    else if (t === 'nps') {
      const parsedNps = Number.parseInt(tokens[++i] ?? '0', 10);
      if (Number.isFinite(parsedNps) && parsedNps > 0) nps = parsedNps;
    } else if (t === 'score') {
      const kind = tokens[++i];
      const value = Number.parseInt(tokens[++i] ?? '0', 10);
      if (kind === 'cp') cp = value;
      else if (kind === 'mate') mate = value;
    } else if (t === 'pv') {
      pv = tokens.slice(i + 1);
      break;
    }
  }
  if ((cp === undefined && mate === undefined) || (pv.length === 0 && mate !== 0)) return null;
  return { multipv, depth, nps, cp, mate, pv };
}
