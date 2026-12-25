import { VariantId } from '../types/chess';
import type { UciLine, UciSearchResult, UciStrength } from './stockfishClient';
import {
  EngineHashOptions,
  computeFairyHashMb,
  detectRuntimeEngineOptions,
  isCriticalEngineLine,
  validateUciCommandInput
} from './engineGuard';

/**
 * UCI client for Fairy-Stockfish WASM (and single-threaded Multi-Variant Stockfish WASM fallback
 * when SharedArrayBuffer is unavailable in restricted iframe contexts).
 *
 * - Full Fairy-Stockfish WASM runs when SharedArrayBuffer is available; otherwise the single-threaded
 *   Multi-Variant build is used. Both run classic HCE (`Use NNUE: false`) — no external NNUE download.
 * - Transient failures respawn within a bounded budget; repeated failures enter an explicit cooldown.
 * - Every long-lived timer is tracked and cleared on early bestmove, crash, reset and timeout.
 */

export interface FairySearchRequest {
  variant: string;
  fen: string;
  moves?: string[];
  chess960?: boolean;
  movetime?: number;
  depth?: number;
  multipv?: number;
  strength?: UciStrength;
}

export interface FairyStockfishClientStatus {
  unavailable: boolean;
  inCooldown: boolean;
  consecutiveFailures: number;
  usesNnue: boolean;
  backendMode: 'full' | 'single_mv' | 'fallback';
  activeBackend: 'full' | 'single_mv' | null;
  hasWorker: boolean;
  eloMin: number;
  eloMax: number;
  hashMb: number;
  lastError: string | null;
  options: Record<string, string>;
}

interface FairyJob {
  req: FairySearchRequest;
  key?: string;
  resolve: (r: UciSearchResult) => void;
  reject: (e: Error) => void;
}

const BASE_URL = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
const FULL_FAIRY_WORKER_URL = `${BASE_URL}fairy-stockfish/worker.js`;
const SINGLE_MV_WORKER_URL = `${BASE_URL}fairy-stockfish-mv/stockfish-mv.js`;

const INIT_TIMEOUT_MS = 20000;
const READY_TIMEOUT_MS = 5000;
const SEARCH_GRACE_MS = 5000;
const STOP_GRACE_MS = 1500;
const MAX_CONSECUTIVE_FAILURES = 3;
const COOLDOWN_MS = 30000;
const DEFAULT_ELO_MIN = 1320;
const DEFAULT_ELO_MAX = 2850;

type TimerHandle = ReturnType<typeof setTimeout>;

const SINGLE_MV_VARIANTS: ReadonlySet<string> = new Set([
  'chess',
  'crazyhouse',
  'atomic',
  'horde',
  'kingofthehill',
  'racingkings',
  '3check'
]);

const FULL_FAIRY_VARIANTS: ReadonlySet<string> = new Set([
  ...SINGLE_MV_VARIANTS,
  'antichess',
  'fischerandom',
  'chaturanga',
  'shatranj',
  'capablanca',
  'gothic',
  'grand',
  'janus',
  'embassy',
  'losalamos',
  'gardner',
  'micro',
  'makruk',
  'almost',
  'amazon',
  'extinction',
  'grasshopper'
]);

export function hasSharedArrayBufferSupport(): boolean {
  if (typeof SharedArrayBuffer === 'undefined') return false;
  if (typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated === false) {
    return false;
  }
  if (typeof WebAssembly !== 'undefined' && typeof WebAssembly.Memory === 'function') {
    try {
      const probe = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
      return probe.buffer instanceof SharedArrayBuffer;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Maps an app `VariantId` to a Fairy-Stockfish UCI variant identifier (and whether Chess960 castling applies).
 * Returns `null` when bespoke app rules are best handled by the custom rules engine.
 */
export function getFairyUciVariantConfig(
  variantId: VariantId,
  fullFairyAvailable: boolean = hasSharedArrayBufferSupport()
): { uciVariant: string; chess960?: boolean; tier: 'full' | 'single_mv' } | null {
  switch (variantId) {
    case 'crazyhouse':
      return { uciVariant: 'crazyhouse', tier: fullFairyAvailable ? 'full' : 'single_mv' };
    case 'king_of_the_hill':
      return { uciVariant: 'kingofthehill', tier: fullFairyAvailable ? 'full' : 'single_mv' };
    case 'three_check':
      return { uciVariant: '3check', tier: fullFairyAvailable ? 'full' : 'single_mv' };
    case 'atomic':
      return { uciVariant: 'atomic', tier: fullFairyAvailable ? 'full' : 'single_mv' };
    case 'horde':
      return { uciVariant: 'horde', tier: fullFairyAvailable ? 'full' : 'single_mv' };
    case 'antichess':
      if (!fullFairyAvailable) return null;
      return { uciVariant: 'antichess', tier: 'full' };
    case 'giveaway':
      if (!fullFairyAvailable) return null;
      return { uciVariant: 'antichess', tier: 'full' };
    case 'racing_kings':
      return { uciVariant: 'racingkings', tier: fullFairyAvailable ? 'full' : 'single_mv' };
    case 'chess960':
      return {
        uciVariant: fullFairyAvailable ? 'fischerandom' : 'chess',
        chess960: true,
        tier: fullFairyAvailable ? 'full' : 'single_mv'
      };
    case 'transcendental':
      return {
        uciVariant: 'chess',
        chess960: false,
        tier: fullFairyAvailable ? 'full' : 'single_mv'
      };
    default:
      break;
  }

  if (fullFairyAvailable) {
    switch (variantId) {
      case 'chaturanga':
        return { uciVariant: 'chaturanga', tier: 'full' };
      case 'shatranj':
        return { uciVariant: 'shatranj', tier: 'full' };
      case 'capablanca_10x8':
        return { uciVariant: 'capablanca', tier: 'full' };
      case 'gothic':
        return { uciVariant: 'gothic', tier: 'full' };
      case 'grand_10x10':
        return { uciVariant: 'grand', tier: 'full' };
      case 'janus':
        return { uciVariant: 'janus', tier: 'full' };
      case 'embassy':
        return { uciVariant: 'embassy', tier: 'full' };
      case 'los_alamos':
        return { uciVariant: 'losalamos', tier: 'full' };
      case 'minichess_5x5':
        return { uciVariant: 'gardner', tier: 'full' };
      case 'microchess_4x5':
        return { uciVariant: 'micro', tier: 'full' };
      case 'makruk':
        return { uciVariant: 'makruk', tier: 'full' };
      case 'almost_chess':
        return { uciVariant: 'almost', tier: 'full' };
      case 'amazon_chess':
        return { uciVariant: 'amazon', tier: 'full' };
      case 'extinction':
        return { uciVariant: 'extinction', tier: 'full' };
      case 'grasshopper_chess':
        return { uciVariant: 'grasshopper', tier: 'full' };
      default:
        return null;
    }
  }

  return null;
}

export class FairyStockfishClient {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private unavailable = typeof Worker === 'undefined';
  private consecutiveFailures = 0;
  private cooldownUntil = 0;
  private queue: FairyJob[] = [];
  private current: FairyJob | null = null;
  private lines = new Map<number, UciLine>();
  private waiter: {
    match: (line: string) => boolean;
    resolve: () => void;
    reject: (err: Error) => void;
    timer: TimerHandle;
  } | null = null;
  private options: Record<string, string> = {};
  private declaredOptions = new Set<string>();
  private activeBackend: 'full' | 'single_mv' | null = null;
  private timers = new Set<TimerHandle>();
  private eloMin = DEFAULT_ELO_MIN;
  private eloMax = DEFAULT_ELO_MAX;
  private generation = 0;
  private runtimeOptions: EngineHashOptions = detectRuntimeEngineOptions();
  private lastError: string | null = null;

  get isUnavailable(): boolean {
    if (this.unavailable && this.cooldownUntil > 0 && Date.now() >= this.cooldownUntil) {
      this.clearCooldown();
    }
    return this.unavailable;
  }

  get backendMode(): 'full' | 'single_mv' | 'fallback' {
    if (this.isUnavailable) return 'fallback';
    if (this.activeBackend) return this.activeBackend;
    return hasSharedArrayBufferSupport() ? 'full' : 'single_mv';
  }

  getStatus(): FairyStockfishClientStatus {
    const unavailable = this.isUnavailable;
    return {
      unavailable,
      inCooldown: unavailable && this.cooldownUntil > Date.now(),
      consecutiveFailures: this.consecutiveFailures,
      usesNnue: this.options['Use NNUE'] === 'true',
      backendMode: this.backendMode,
      activeBackend: this.activeBackend,
      hasWorker: this.worker !== null,
      eloMin: this.eloMin,
      eloMax: this.eloMax,
      hashMb: computeFairyHashMb(this.runtimeOptions),
      lastError: this.lastError,
      options: { ...this.options }
    };
  }

  setRuntimeOptions(options: EngineHashOptions): void {
    this.runtimeOptions = { ...this.runtimeOptions, ...options };
    const nextHash = String(computeFairyHashMb(this.runtimeOptions));
    if (this.worker && this.declaredOptions.has('Hash') && this.options['Hash'] !== nextHash) {
      this.setOption('Hash', nextHash);
    }
  }

  getDeclaredEloBounds(): { min: number; max: number } {
    return { min: this.eloMin, max: this.eloMax };
  }

  supportsUciVariant(uciVariant: string): boolean {
    if (this.isUnavailable) return false;
    if (this.activeBackend === 'full' || (!this.activeBackend && hasSharedArrayBufferSupport())) {
      return FULL_FAIRY_VARIANTS.has(uciVariant);
    }
    return SINGLE_MV_VARIANTS.has(uciVariant);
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

  private registerFailure(): boolean {
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
      this.unavailable = true;
      this.cooldownUntil = Date.now() + COOLDOWN_MS;
      return true;
    }
    return false;
  }

  warmUp() {
    if (typeof Worker === 'undefined') return;
    this.ensureReady().catch(err => {
      this.lastError = err instanceof Error ? err.message : String(err);
    });
  }

  search(req: FairySearchRequest, key?: string): Promise<UciSearchResult> {
    if (this.isUnavailable) {
      return Promise.reject(new Error(this.lastError || 'Fairy-Stockfish unavailable'));
    }
    if (!this.supportsUciVariant(req.variant)) {
      return Promise.reject(new Error(`Fairy-Stockfish backend does not support variant "${req.variant}"`));
    }
    const validation = validateUciCommandInput(req.fen, req.moves, {
      allowPockets: true,
      allowDrops: true,
      minRanks: 3,
      maxRanks: 10,
      minFiles: 3,
      maxFiles: 10
    });
    if (!validation.valid) {
      const err = new Error(`Invalid Fairy-Stockfish UCI input: ${validation.reason}`);
      this.lastError = err.message;
      return Promise.reject(err);
    }
    return new Promise<UciSearchResult>((resolve, reject) => {
      if (key) {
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
    if (this.isUnavailable) return Promise.reject(new Error('Fairy-Stockfish unavailable'));
    if (this.ready) return this.ready;

    const useFull = hasSharedArrayBufferSupport();
    const readyPromise = this.bootWorker(useFull ? 'full' : 'single_mv')
      .catch(err => {
        if (useFull) {
          // Retry once with single-threaded Multi-Variant Stockfish WASM if threaded Fairy-Stockfish fails to init
          return this.bootWorker('single_mv');
        }
        throw err;
      })
      .catch(err => {
        if (this.ready === readyPromise) this.ready = null;
        this.registerFailure();
        throw err instanceof Error ? err : new Error(String(err));
      });
    this.ready = readyPromise;
    return readyPromise;
  }

  private bootWorker(mode: 'full' | 'single_mv'): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const workerUrl = mode === 'full' ? FULL_FAIRY_WORKER_URL : SINGLE_MV_WORKER_URL;
      let worker: Worker;
      try {
        worker = new Worker(workerUrl);
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
        return;
      }

      this.terminateWorker(false);
      this.worker = worker;
      this.activeBackend = mode;
      this.declaredOptions.clear();
      this.options = {};
      this.eloMin = DEFAULT_ELO_MIN;
      this.eloMax = DEFAULT_ELO_MAX;
      const gen = this.generation;

      let settled = false;
      const timer = this.setTimer(() => {
        if (settled) return;
        settled = true;
        this.terminateWorker(false);
        reject(new Error(`Fairy-Stockfish (${mode}) init timed out`));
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
          this.terminateWorker(false);
          reject(new Error(`Fairy-Stockfish (${mode}) worker failed to load`));
        } else {
          this.recoverFromCrash(`Fairy-Stockfish (${mode}) worker crashed`);
        }
      };

      this.send('uci');
      this.waitFor(l => l === 'uciok', INIT_TIMEOUT_MS)
        .then(() => {
          if (this.declaredOptions.has('Hash')) {
            this.setOption('Hash', String(computeFairyHashMb(this.runtimeOptions)));
          }
          if (this.declaredOptions.has('Use NNUE')) {
            // Bundled engine runs classic Fairy-Stockfish eval reliably without large external .nnue downloads
            this.setOption('Use NNUE', 'false');
          }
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
          this.terminateWorker(false);
          reject(err instanceof Error ? err : new Error(String(err)));
        });
    });
  }

  private clearWaiter(err?: Error) {
    if (!this.waiter) return;
    const w = this.waiter;
    this.waiter = null;
    this.clearTimer(w.timer);
    if (err) w.reject(err);
  }

  private terminateWorker(clearReady = true) {
    try {
      this.worker?.terminate();
    } catch {
      /* ignore */
    }
    this.worker = null;
    if (clearReady) this.ready = null;
    this.options = {};
    this.declaredOptions.clear();
    this.lines.clear();
    this.activeBackend = null;
    this.eloMin = DEFAULT_ELO_MIN;
    this.eloMax = DEFAULT_ELO_MAX;
    this.clearAllTimers();
  }

  public reset(): void {
    this.generation += 1;
    const pending = [...this.queue];
    this.queue = [];
    pending.forEach(j => j.reject(new Error('Fairy-Stockfish reset')));
    if (this.current) {
      const cur = this.current;
      this.current = null;
      try {
        this.worker?.postMessage('stop');
      } catch {
        /* ignore */
      }
      cur.reject(new Error('Fairy-Stockfish reset'));
    }
    this.clearWaiter(new Error('Fairy-Stockfish reset'));
    this.clearAllTimers();
    this.terminateWorker(true);
    this.unavailable = typeof Worker === 'undefined';
    this.cooldownUntil = 0;
    this.consecutiveFailures = 0;
    this.lastError = null;
  }

  private recoverFromCrash(reason: string) {
    this.lastError = reason;
    this.clearAllTimers();
    this.clearWaiter(new Error(reason));
    this.terminateWorker(true);
    const job = this.current;
    this.current = null;
    job?.reject(new Error(reason));

    const enteredCooldown = this.registerFailure();
    if (enteredCooldown) {
      const fatal = new Error('Fairy-Stockfish unavailable');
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
    if (this.declaredOptions.size > 0 && !this.declaredOptions.has(name)) return;
    if (this.options[name] === value) return;
    this.options[name] = value;
    this.send(`setoption name ${name} value ${value}`);
    if (name === 'UCI_Variant') {
      this.send('ucinewgame');
    }
  }

  private waitFor(match: (line: string) => boolean, timeoutMs = READY_TIMEOUT_MS): Promise<void> {
    this.clearWaiter(new Error('Superseded waiter'));
    return new Promise((resolve, reject) => {
      const timer = this.setTimer(() => {
        if (this.waiter) {
          this.waiter = null;
          reject(new Error('Fairy-Stockfish handshake timed out'));
        }
      }, timeoutMs);
      this.waiter = { match, resolve, reject, timer };
    });
  }

  private parseOptionLine(line: string) {
    if (!line.startsWith('option name ')) return;
    const typeIdx = line.indexOf(' type ');
    if (typeIdx > 12) {
      const name = line.slice(12, typeIdx).trim();
      this.declaredOptions.add(name);
      if (name === 'UCI_Elo') {
        const minMatch = line.match(/\bmin\s+(-?\d+)/);
        const maxMatch = line.match(/\bmax\s+(-?\d+)/);
        if (minMatch) this.eloMin = Number(minMatch[1]);
        if (maxMatch) this.eloMax = Number(maxMatch[1]);
      }
    }
  }

  private onLine(line: string) {
    if (isCriticalEngineLine(line)) {
      const reason = `Fairy-Stockfish critical engine error: ${line.slice(0, 180)}`;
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
      const parsed = parseFairyInfo(line);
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
      const resolvedBest = best && best !== '(none)' ? best : null;
      if (lines.length === 0 && resolvedBest) {
        lines.push({ multipv: 1, depth: job.req.depth ?? 1, cp: 0, pv: [resolvedBest] });
      }
      job.resolve({ bestmove: resolvedBest, lines });
      this.pump();
    }
  }

  private async pump() {
    if (this.current || this.queue.length === 0) return;
    if (this.isUnavailable) {
      const fatal = new Error('Fairy-Stockfish unavailable');
      this.queue.forEach(j => j.reject(fatal));
      this.queue = [];
      return;
    }
    const job = this.queue.shift()!;
    this.current = job;
    try {
      await this.ensureReady();
    } catch (err) {
      this.ready = null;
      if (this.current === job) {
        this.current = null;
        job.reject(err instanceof Error ? err : new Error(String(err)));
        if (this.isUnavailable) {
          const fatal = new Error('Fairy-Stockfish unavailable');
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
    if (!this.supportsUciVariant(req.variant)) {
      this.current = null;
      job.reject(new Error(`Unsupported variant "${req.variant}" in ${this.activeBackend}`));
      this.pump();
      return;
    }

    this.setOption('UCI_Variant', req.variant);
    if (this.declaredOptions.has('UCI_Chess960')) {
      this.setOption('UCI_Chess960', req.chess960 ? 'true' : 'false');
    }

    const strength = req.strength ?? { kind: 'full' };
    this.setOption('MultiPV', String(Math.max(1, req.multipv ?? 1)));
    if (strength.kind === 'elo' && this.declaredOptions.has('UCI_LimitStrength')) {
      this.setOption('Skill Level', '20');
      this.setOption('UCI_LimitStrength', 'true');
      const clamped = Math.round(Math.min(this.eloMax, Math.max(this.eloMin, strength.elo)));
      this.setOption('UCI_Elo', String(clamped));
    } else {
      if (this.declaredOptions.has('UCI_LimitStrength')) {
        this.setOption('UCI_LimitStrength', 'false');
      }
      const skill =
        strength.kind === 'elo'
          ? Math.round(Math.min(20, Math.max(0, (strength.elo - 400) / 120)))
          : strength.kind === 'skill'
            ? Math.min(20, Math.max(0, strength.level))
            : 20;
      this.setOption('Skill Level', String(skill));
    }

    try {
      this.send('isready');
      await this.waitFor(l => l === 'readyok', READY_TIMEOUT_MS);
    } catch {
      if (this.current === job) {
        this.recoverFromCrash('Fairy-Stockfish isready timed out');
      }
      return;
    }
    if (this.current !== job) return;

    this.lines.clear();
    const movesPart = req.moves && req.moves.length > 0 ? ` moves ${req.moves.join(' ')}` : '';
    this.send(`position fen ${req.fen}${movesPart}`);
    const limits = [req.depth ? `depth ${req.depth}` : '', req.movetime ? `movetime ${req.movetime}` : ''].filter(Boolean);
    this.send(`go ${limits.length ? limits.join(' ') : 'movetime 450'}`);

    const budget = (req.movetime ?? 3000) + SEARCH_GRACE_MS;
    this.setTimer(() => {
      if (this.current !== job) return;
      this.send('stop');
      this.setTimer(() => {
        if (this.current === job) {
          this.recoverFromCrash('Fairy-Stockfish search timed out');
        }
      }, STOP_GRACE_MS);
    }, budget);
  }
}

function parseFairyInfo(line: string): UciLine | null {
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

export const fairyStockfish = new FairyStockfishClient();
