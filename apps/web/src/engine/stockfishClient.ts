import {
  EngineHashOptions,
  computeEngineHashMb,
  detectRuntimeEngineOptions,
  isCriticalEngineLine,
  validateUciCommandInput
} from './engineGuard';

/**
 * Minimal UCI client for Stockfish 19 (lite, single-threaded WASM) running in a Web Worker.
 * Files live in /public/stockfish (GPL-3, see public/stockfish/README.md).
 *
 * - One search at a time; requests queue up.
 * - A request with a `key` supersedes queued requests with the same key and stops a running one,
 *   so rapid position changes (e.g. stepping through moves) never pile up.
 * - Transient failures respawn within a bounded budget; repeated failures enter an explicit
 *   cooldown instead of a silent permanent lockout, and `reset()` clears it immediately.
 * - Every long-lived timer is tracked so early `bestmove`, crash, reset and timeout paths
 *   cannot leak timers.
 */

export interface UciLine {
  multipv: number;
  depth: number;
  nps?: number;
  /** Score from the side to move's perspective. Exactly one of cp / mate is set. */
  cp?: number;
  mate?: number;
  pv: string[];
}

export interface UciSearchResult {
  bestmove: string | null;
  lines: UciLine[];
}

export type UciStrength = { kind: 'full' } | { kind: 'elo'; elo: number } | { kind: 'skill'; level: number };

export interface UciSearchRequest {
  /** FEN of the starting position, plus optional UCI moves played from it. */
  fen: string;
  moves?: string[];
  movetime?: number;
  depth?: number;
  multipv?: number;
  strength?: UciStrength;
}

export type StockfishAssetMode = 'full_threaded' | 'full_single' | 'lite_single';

export interface StockfishClientStatus {
  unavailable: boolean;
  inCooldown: boolean;
  consecutiveFailures: number;
  hasWorker: boolean;
  eloMin: number;
  eloMax: number;
  hashMb: number;
  assetMode: StockfishAssetMode;
  scriptUrl: string;
  lastError: string | null;
  options: Record<string, string>;
}

interface Job {
  req: UciSearchRequest;
  key?: string;
  resolve: (r: UciSearchResult) => void;
  reject: (e: Error) => void;
}

const STOCKFISH_BASE = `${(import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'}stockfish/`;
const FULL_THREADED_URL = `${STOCKFISH_BASE}stockfish-19.js`;
const FULL_SINGLE_URL = `${STOCKFISH_BASE}stockfish-19-single.js`;
const LITE_SINGLE_URL = `${STOCKFISH_BASE}stockfish-19-lite-single.js`;
const INIT_TIMEOUT_MS = 20000;
const READY_TIMEOUT_MS = 5000;
const SEARCH_GRACE_MS = 5000;
const STOP_GRACE_MS = 1500;
const MAX_CONSECUTIVE_FAILURES = 3;
const COOLDOWN_MS = 30000;
const DEFAULT_UCI_ELO_MIN = 1320;
const DEFAULT_UCI_ELO_MAX = 3190;

export async function resolveStockfishRuntimeAsset(): Promise<{
  scriptUrl: string;
  assetMode: StockfishAssetMode;
}> {
  if (typeof fetch !== 'function') {
    return { scriptUrl: LITE_SINGLE_URL, assetMode: 'lite_single' };
  }
  const probeJsAndWasm = async (jsUrl: string, wasmUrl: string): Promise<boolean> => {
    try {
      const [jsRes, wasmRes] = await Promise.all([
        fetch(jsUrl, { method: 'HEAD', cache: 'no-store' }),
        fetch(wasmUrl, { method: 'HEAD', cache: 'no-store' })
      ]);
      const jsCt = (jsRes.headers.get('content-type') ?? '').toLowerCase();
      const wasmCt = (wasmRes.headers.get('content-type') ?? '').toLowerCase();
      const wasmBytes = Number(wasmRes.headers.get('content-length') ?? '0');
      if (!jsRes.ok || jsCt.includes('text/html')) return false;
      if (!wasmRes.ok || wasmCt.includes('text/html')) return false;
      if (Number.isFinite(wasmBytes) && wasmBytes > 0 && wasmBytes < 20_000_000) return false;
      return true;
    } catch {
      return false;
    }
  };

  const canThread =
    typeof globalThis !== 'undefined' &&
    Boolean((globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated) &&
    typeof SharedArrayBuffer !== 'undefined';

  if (canThread && (await probeJsAndWasm(FULL_THREADED_URL, `${STOCKFISH_BASE}stockfish-19.wasm`))) {
    return { scriptUrl: FULL_THREADED_URL, assetMode: 'full_threaded' };
  }
  if (await probeJsAndWasm(FULL_SINGLE_URL, `${STOCKFISH_BASE}stockfish-19-single.wasm`)) {
    return { scriptUrl: FULL_SINGLE_URL, assetMode: 'full_single' };
  }
  return { scriptUrl: LITE_SINGLE_URL, assetMode: 'lite_single' };
}

type TimerHandle = ReturnType<typeof setTimeout>;

export class StockfishClient {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private unavailable = typeof Worker === 'undefined';
  private consecutiveFailures = 0;
  private cooldownUntil = 0;
  private queue: Job[] = [];
  private current: Job | null = null;
  private lines = new Map<number, UciLine>();
  private waiter: {
    match: (line: string) => boolean;
    resolve: () => void;
    reject: (err: Error) => void;
    timer: TimerHandle;
  } | null = null;
  private options: Record<string, string> = {};
  private timers = new Set<TimerHandle>();
  private eloMin = DEFAULT_UCI_ELO_MIN;
  private eloMax = DEFAULT_UCI_ELO_MAX;
  private usesNnue = false;
  private generation = 0;
  private runtimeOptions: EngineHashOptions = detectRuntimeEngineOptions();
  private lastError: string | null = null;
  private assetMode: StockfishAssetMode = 'lite_single';
  private scriptUrl: string = LITE_SINGLE_URL;

  get isUnavailable(): boolean {
    if (this.unavailable && this.cooldownUntil > 0 && Date.now() >= this.cooldownUntil) {
      this.clearCooldown();
    }
    return this.unavailable;
  }

  getStatus(): StockfishClientStatus {
    const unavailable = this.isUnavailable;
    return {
      unavailable,
      inCooldown: unavailable && this.cooldownUntil > Date.now(),
      consecutiveFailures: this.consecutiveFailures,
      hasWorker: this.worker !== null,
      eloMin: this.eloMin,
      eloMax: this.eloMax,
      hashMb: computeEngineHashMb(this.runtimeOptions),
      assetMode: this.assetMode,
      scriptUrl: this.scriptUrl,
      lastError: this.lastError,
      options: { ...this.options }
    };
  }

  setRuntimeOptions(options: EngineHashOptions): void {
    this.runtimeOptions = { ...this.runtimeOptions, ...options };
    const nextHash = String(computeEngineHashMb(this.runtimeOptions));
    if (this.worker && this.options['Hash'] !== nextHash) {
      this.setOption('Hash', nextHash);
    }
  }

  getDeclaredEloBounds(): { min: number; max: number } {
    return { min: this.eloMin, max: this.eloMax };
  }

  private setTimer(fn: () => void, ms: number): TimerHandle {
    const id = globalThis.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  private clearTimer(id: TimerHandle) {
    globalThis.clearTimeout(id);
    this.timers.delete(id);
  }

  private clearAllTimers() {
    for (const id of this.timers) globalThis.clearTimeout(id);
    this.timers.clear();
  }

  private clearCooldown() {
    this.unavailable = typeof Worker === 'undefined';
    this.cooldownUntil = 0;
    this.consecutiveFailures = 0;
  }

  /** @returns true when the failure budget is exhausted and the client entered cooldown. */
  private registerFailure(): boolean {
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
      this.unavailable = true;
      this.cooldownUntil = Date.now() + COOLDOWN_MS;
      return true;
    }
    return false;
  }

  /** Start downloading/initialising the engine early so the first request is fast. */
  warmUp() {
    if (typeof Worker === 'undefined') return;
    this.ensureReady().catch(err => {
      this.lastError = err instanceof Error ? err.message : String(err);
    });
  }

  search(req: UciSearchRequest, key?: string): Promise<UciSearchResult> {
    if (this.isUnavailable) {
      return Promise.reject(new Error(this.lastError || 'Stockfish unavailable'));
    }
    const validation = validateUciCommandInput(req.fen, req.moves, {
      allowPockets: false,
      minRanks: 8,
      maxRanks: 8,
      minFiles: 8,
      maxFiles: 8
    });
    if (!validation.valid) {
      const err = new Error(`Invalid UCI search input: ${validation.reason}`);
      this.lastError = err.message;
      return Promise.reject(err);
    }
    return new Promise<UciSearchResult>((resolve, reject) => {
      if (key) {
        // Drop queued requests for the same purpose, and cut a running one short
        this.queue = this.queue.filter(j => {
          if (j.key !== key) return true;
          j.reject(new Error('superseded'));
          return false;
        });
        if (this.current?.key === key) this.worker?.postMessage('stop');
      }
      this.queue.push({ req, key, resolve, reject });
      this.pump();
    });
  }

  private ensureReady(): Promise<void> {
    if (this.isUnavailable) return Promise.reject(new Error('Stockfish unavailable'));
    if (this.ready) return this.ready;

    const promise = resolveStockfishRuntimeAsset().then(({ scriptUrl, assetMode }) => {
      this.scriptUrl = scriptUrl;
      this.assetMode = assetMode;
      return new Promise<void>((resolve, reject) => {
        let settled = false;
        let worker: Worker;
        try {
          worker = new Worker(scriptUrl);
        } catch (err) {
          settled = true;
          this.failInit(err instanceof Error ? err : new Error(String(err)));
          reject(err instanceof Error ? err : new Error(String(err)));
          return;
        }
        this.worker = worker;
      const gen = this.generation;
      const timer = this.setTimer(() => {
        if (settled) return;
        settled = true;
        const err = new Error('Stockfish init timed out');
        this.failInit(err);
        reject(err);
      }, INIT_TIMEOUT_MS);

      worker.onmessage = e => {
        if (this.worker !== worker || this.generation !== gen) return;
        this.onLine(String(e.data));
      };
      worker.onerror = () => {
        if (this.worker !== worker || this.generation !== gen) return;
        if (!settled) {
          settled = true;
          this.clearTimer(timer);
          const err = new Error('Stockfish failed to load');
          this.failInit(err);
          reject(err);
        } else {
          this.recoverFromCrash('Stockfish worker crashed');
        }
      };

      this.send('uci');
      this.waitFor(l => l === 'uciok', INIT_TIMEOUT_MS)
        .then(() => {
          this.setOption('Hash', String(computeEngineHashMb(this.runtimeOptions)));
          this.send('isready');
          return this.waitFor(l => l === 'readyok', READY_TIMEOUT_MS);
        })
        .then(() => {
          if (settled) return;
          this.clearTimer(timer);
          settled = true;
          resolve();
        })
        .catch(err => {
          this.clearTimer(timer);
          if (settled) return;
          settled = true;
          const error = err instanceof Error ? err : new Error(String(err));
          this.failInit(error);
          reject(error);
        });
      });
    });
    this.ready = promise;
    promise.catch(() => {
      if (this.ready === promise) this.ready = null;
    });
    return promise;
  }

  private clearWaiter(err?: Error) {
    if (!this.waiter) return;
    const w = this.waiter;
    this.waiter = null;
    this.clearTimer(w.timer);
    if (err) w.reject(err);
  }

  private terminateWorker() {
    try {
      this.worker?.terminate();
    } catch {
      /* ignore */
    }
    this.worker = null;
    this.options = {};
    this.lines.clear();
    this.declaredOptionNames.clear();
    this.eloMin = DEFAULT_UCI_ELO_MIN;
    this.eloMax = DEFAULT_UCI_ELO_MAX;
    this.usesNnue = false;
  }

  private declaredOptionNames = new Set<string>();

  public reset(): void {
    this.generation += 1;
    const pending = [...this.queue];
    this.queue = [];
    pending.forEach(j => j.reject(new Error('Stockfish reset')));
    if (this.current) {
      const cur = this.current;
      this.current = null;
      try {
        this.worker?.postMessage('stop');
      } catch {
        /* ignore */
      }
      cur.reject(new Error('Stockfish reset'));
    }
    this.clearWaiter(new Error('Stockfish reset'));
    this.clearAllTimers();
    this.terminateWorker();
    this.ready = null;
    this.unavailable = typeof Worker === 'undefined';
    this.cooldownUntil = 0;
    this.consecutiveFailures = 0;
    this.lastError = null;
  }

  private failInit(err: Error) {
    this.lastError = err.message;
    this.clearWaiter(err);
    this.clearAllTimers();
    this.terminateWorker();
    this.ready = null;
    const enteredCooldown = this.registerFailure();
    if (enteredCooldown) {
      const fatal = new Error(`Stockfish unavailable: ${err.message}`);
      this.queue.forEach(j => j.reject(fatal));
      this.queue = [];
    }
  }

  private recoverFromCrash(reason: string) {
    this.lastError = reason;
    this.clearAllTimers();
    this.clearWaiter(new Error(reason));
    this.terminateWorker();
    this.ready = null;
    const job = this.current;
    this.current = null;
    job?.reject(new Error(reason));

    const enteredCooldown = this.registerFailure();
    if (enteredCooldown) {
      const fatal = new Error('Stockfish unavailable');
      this.queue.forEach(j => j.reject(fatal));
      this.queue = [];
      return;
    }
    this.pump();
  }

  private send(cmd: string) {
    this.worker?.postMessage(cmd);
  }

  private setOption(name: string, value: string) {
    if (this.declaredOptionNames.size > 0 && !this.declaredOptionNames.has(name)) return;
    if (this.options[name] === value) return;
    this.options[name] = value;
    this.send(`setoption name ${name} value ${value}`);
    if (name === 'Use NNUE') this.usesNnue = value === 'true';
  }

  private waitFor(match: (line: string) => boolean, timeoutMs = READY_TIMEOUT_MS): Promise<void> {
    this.clearWaiter(new Error('Superseded waiter'));
    return new Promise((resolve, reject) => {
      const timer = this.setTimer(() => {
        if (this.waiter) {
          this.waiter = null;
          reject(new Error('Stockfish handshake timed out'));
        }
      }, timeoutMs);
      this.waiter = { match, resolve, reject, timer };
    });
  }

  private parseOptionLine(line: string) {
    if (!line.startsWith('option name ')) return;
    const nameEnd = line.indexOf(' type ');
    if (nameEnd <= 12) return;
    const name = line.slice(12, nameEnd).trim();
    this.declaredOptionNames.add(name);
    if (name === 'UCI_Elo') {
      const minMatch = line.match(/\bmin\s+(-?\d+)/);
      const maxMatch = line.match(/\bmax\s+(-?\d+)/);
      if (minMatch) this.eloMin = Number(minMatch[1]);
      if (maxMatch) this.eloMax = Number(maxMatch[1]);
    }
  }

  private onLine(line: string) {
    if (isCriticalEngineLine(line)) {
      const reason = `Stockfish critical engine error: ${line.slice(0, 180)}`;
      this.recoverFromCrash(reason);
      return;
    }
    this.parseOptionLine(line);
    if (this.waiter && this.waiter.match(line)) {
      const w = this.waiter;
      this.waiter = null;
      this.clearTimer(w.timer);
      w.resolve();
      return;
    }
    if (!this.current) return;

    if (line.startsWith('info ') && !line.includes('bound')) {
      const parsed = parseInfo(line);
      if (parsed && (parsed.pv.length > 0 || (!this.lines.has(parsed.multipv) && parsed.mate === 0))) {
        this.lines.set(parsed.multipv, parsed);
      }
      return;
    }
    if (line.startsWith('bestmove')) {
      this.clearAllTimers();
      const best = line.split(/\s+/)[1];
      const job = this.current;
      this.current = null;
      this.consecutiveFailures = 0;
      this.lastError = null;
      const lines = [...this.lines.values()].sort((a, b) => a.multipv - b.multipv);
      this.lines.clear();
      job.resolve({ bestmove: best && best !== '(none)' ? best : null, lines });
      this.pump();
    }
  }

  private async pump() {
    if (this.current || this.queue.length === 0) return;
    if (this.isUnavailable) {
      const fatal = new Error('Stockfish unavailable');
      this.queue.forEach(j => j.reject(fatal));
      this.queue = [];
      return;
    }
    const job = this.queue.shift()!;
    this.current = job;
    try {
      await this.ensureReady();
    } catch (err) {
      if (this.current === job) {
        this.current = null;
        this.ready = null;
        job.reject(err instanceof Error ? err : new Error(String(err)));
        if (this.isUnavailable) {
          const fatal = new Error('Stockfish unavailable');
          this.queue.forEach(j => j.reject(fatal));
          this.queue = [];
        } else {
          this.pump();
        }
      }
      return;
    }
    if (this.current !== job) return;

    const { req } = job;
    const strength = req.strength ?? { kind: 'full' };
    this.setOption('MultiPV', String(Math.max(1, req.multipv ?? 1)));
    if (strength.kind === 'elo') {
      this.setOption('Skill Level', '20');
      this.setOption('UCI_LimitStrength', 'true');
      const clamped = Math.round(Math.min(this.eloMax, Math.max(this.eloMin, strength.elo)));
      this.setOption('UCI_Elo', String(clamped));
    } else {
      this.setOption('UCI_LimitStrength', 'false');
      this.setOption('Skill Level', String(strength.kind === 'skill' ? Math.min(20, Math.max(0, strength.level)) : 20));
    }

    try {
      this.send('isready');
      await this.waitFor(l => l === 'readyok', READY_TIMEOUT_MS);
    } catch {
      if (this.current === job) {
        this.recoverFromCrash('Stockfish isready timed out');
      }
      return;
    }
    if (this.current !== job) return;

    this.lines.clear();
    const movesPart = req.moves && req.moves.length > 0 ? ` moves ${req.moves.join(' ')}` : '';
    this.send(`position fen ${req.fen}${movesPart}`);
    const limits = [req.depth ? `depth ${req.depth}` : '', req.movetime ? `movetime ${req.movetime}` : ''].filter(Boolean);
    this.send(`go ${limits.length ? limits.join(' ') : 'movetime 500'}`);

    // Safety net: if a single search stalls, recycle the worker and continue queued jobs
    const budget = (req.movetime ?? 3000) + SEARCH_GRACE_MS;
    this.setTimer(() => {
      if (this.current !== job) return;
      this.send('stop');
      this.setTimer(() => {
        if (this.current === job) {
          this.recoverFromCrash('Stockfish search timed out');
        }
      }, STOP_GRACE_MS);
    }, budget);
  }
}

function parseInfo(line: string): UciLine | null {
  const tokens = line.split(/\s+/);
  let multipv = 1;
  let depth = 0;
  let nps: number | undefined;
  let cp: number | undefined;
  let mate: number | undefined;
  let pv: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'multipv') multipv = parseInt(tokens[++i], 10);
    else if (t === 'depth') depth = parseInt(tokens[++i], 10);
    else if (t === 'nps') {
      const parsedNps = parseInt(tokens[++i], 10);
      if (Number.isFinite(parsedNps) && parsedNps > 0) nps = parsedNps;
    } else if (t === 'score') {
      const kind = tokens[++i];
      const value = parseInt(tokens[++i], 10);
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

export const stockfish = new StockfishClient();
