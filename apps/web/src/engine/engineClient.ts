import { Chess, PieceSymbol, Square } from 'chess.js';
import { CustomVariantConfig, MoveAnalysis, PieceColor, PieceType, VariantId } from '../types/chess';
import {
  BotPlayStyle,
  BotProfile,
  EngineLine,
  MATE_SCORE_BASE,
  advanceMateAfterMove,
  calculateSingleMoveAccuracy,
  clampCentipawns,
  encodeMateCp,
  formatEvaluation
} from './chessEngine';
import { centipawnsToExpectedPoints, classifyAndFormatMove } from './moveClassifier';
import {
  type EloBounds,
  type EloMoveCandidate,
  getEloProfile,
  resolveEloStrength
} from './eloCalibration';
import { normalizePlayStyle, selectMoveWithEloAndPlaystyle } from './playstyleSelector';
import { isSanSequenceInOpeningBook } from './openings';
import {
  CUSTOM_ENGINE_VARIANTS,
  CustomGameState,
  CustomMove,
  CustomMoveQualityResult,
  CustomSearchResult,
  coordsToSquare,
  createCustomGameState,
  evaluateCustomState,
  executeCustomMove,
  variantToCustomConfig
} from './customVariantEngine';
import {
  AnalyzeMoveResult,
  EngineRequest,
  MoveInput,
  PlainMove,
  SearchResult,
  runEngineRequest,
  snapshotPosition,
  toPlainMove
} from './engineOps';
import { fairyStockfish, getFairyUciVariantConfig } from './fairyStockfishClient';
import { UciLine, UciSearchResult, UciStrength, stockfish } from './stockfishClient';
import { EngineHashOptions, EngineWorkerError } from './engineGuard';
import {
  CrazyhousePockets,
  addPocketPiece,
  applyCrazyhouseDropToChess,
  crazyhouseToFairyFen,
  customGameStateToFairyFen,
  fairyUciToCustomMove,
  isCrazyhouseDropNotation,
  loadChessLenient,
  parseCrazyhouseDropNotation,
  quickVariantStaticEval,
  replayCustomHistory,
  replayVariantHistory,
  resolveVariantGameOverResult
} from './variantReplay';
import { CHESS_VARIANTS } from './variants';
export { runVariantEngineDiagnostics } from './engineDiagnostics';
export type { VariantDiagnosticReport, VariantDiagnosticRow } from './engineDiagnostics';

/**
 * Engine entry point for the whole app.
 *
 * - Standard-rules positions go to Stockfish 19 (WASM, its own worker).
 * - Multi-variant positions go to Fairy-Stockfish WASM (latest NNUE build with single-threaded MV fallback)
 *   when supported by the active backend.
 * - Bespoke / custom-grid variants (or offline/fallback scenarios) run on our upgraded iterative-deepening
 *   alpha-beta workers in two lanes ('search' and 'analysis') so bot searches never block move grading.
 */

// ---------------------------------------------------------------------------
// Built-in engine workers
// ---------------------------------------------------------------------------

type Lane = 'search' | 'analysis' | 'review' | 'hint';

interface PendingRequest {
  id: number;
  req: EngineRequest;
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
  timer: ReturnType<typeof setTimeout> | null;
  generation: number;
}

interface LaneState {
  worker: Worker | null;
  pending: Map<number, PendingRequest>;
  consecutiveFailures: number;
  cooldownUntil: number;
  /** Monotonic generation token: replies from older/terminated workers are discarded. */
  generation: number;
}

const MAX_LANE_FAILURES = 3;
const LANE_COOLDOWN_MS = 30000;
const LANE_REQUEST_TIMEOUT_MS = 15000;

function createLaneState(): LaneState {
  return {
    worker: null,
    pending: new Map(),
    consecutiveFailures: 0,
    cooldownUntil: 0,
    generation: 0
  };
}

const lanes: Record<Lane, LaneState> = {
  search: createLaneState(),
  analysis: createLaneState(),
  review: createLaneState(),
  hint: createLaneState()
};

let nextId = 1;

export interface ActiveBotConfigStatus {
  elo: number;
  targetElo: number;
  band: string;
  playStyle: string;
  useFullStrength: boolean;
  useNativeUciElo: boolean;
  belowEngineFloor: boolean;
  multipv: number;
}

let lastActiveBotConfig: ActiveBotConfigStatus | null = null;

function recordActiveBotConfig(elo: number, playStyle?: BotPlayStyle | string, bounds?: EloBounds): ActiveBotConfigStatus {
  const profile = getEloProfile(elo);
  const resolved = resolveEloStrength(elo, bounds ?? stockfish.getDeclaredEloBounds());
  const cfg: ActiveBotConfigStatus = {
    elo,
    targetElo: profile.targetElo,
    band: profile.band,
    playStyle: normalizePlayStyle(playStyle),
    useFullStrength: profile.useFullStrength,
    useNativeUciElo: resolved.useUciElo,
    belowEngineFloor: resolved.belowEngineFloor,
    multipv: resolved.multipv
  };
  lastActiveBotConfig = cfg;
  return cfg;
}

function isHeadlessNonBrowser(): boolean {
  return typeof Worker === 'undefined' && typeof window === 'undefined';
}

function failLaneRequest(
  lane: Lane,
  p: PendingRequest,
  code: EngineWorkerError['code'],
  message: string
) {
  p.reject(new EngineWorkerError(lane, code, message, true));
}

function runOnMainThreadOnlyInHeadless(lane: Lane, p: PendingRequest) {
  if (!isHeadlessNonBrowser()) {
    failLaneRequest(
      lane,
      p,
      'WORKER_UNAVAILABLE',
      `Engine worker lane "${lane}" is unavailable. Retry or reset the engine.`
    );
    return;
  }
  globalThis.setTimeout(() => {
    try {
      p.resolve(runEngineRequest(p.req));
    } catch (err) {
      p.reject(err);
    }
  }, 0);
}

function clearPendingTimer(p: PendingRequest) {
  if (p.timer !== null) {
    globalThis.clearTimeout(p.timer);
    p.timer = null;
  }
}

function expireLaneCooldown(state: LaneState) {
  if (state.cooldownUntil > 0 && Date.now() >= state.cooldownUntil) {
    state.cooldownUntil = 0;
    state.consecutiveFailures = 0;
  }
}

function registerLaneFailure(state: LaneState): boolean {
  state.consecutiveFailures += 1;
  if (state.consecutiveFailures >= MAX_LANE_FAILURES) {
    state.cooldownUntil = Date.now() + LANE_COOLDOWN_MS;
    return true;
  }
  return false;
}

function getWorker(lane: Lane): Worker | null {
  if (typeof Worker === 'undefined') return null;
  const state = lanes[lane];
  expireLaneCooldown(state);
  if (state.cooldownUntil > Date.now()) return null;
  if (state.worker) return state.worker;
  try {
    const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
    const generation = state.generation;
    worker.onmessage = (event: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
      // Stale-reply cancellation: discard replies from terminated workers or older generations.
      if (state.worker !== worker || state.generation !== generation) return;
      const { id, result, error } = event.data;
      const p = state.pending.get(id);
      if (!p) return;
      state.pending.delete(id);
      clearPendingTimer(p);
      state.consecutiveFailures = 0;
      if (error !== undefined) {
        failLaneRequest(lane, p, 'WORKER_ERROR', error || `Engine worker lane "${lane}" returned an error.`);
      } else {
        p.resolve(result);
      }
    };
    worker.onerror = () => {
      if (state.worker !== worker) return;
      // Strict lane isolation: only this lane's worker and in-flight requests are affected.
      try {
        worker.terminate();
      } catch {
        /* ignore */
      }
      state.worker = null;
      state.generation += 1;
      const outstanding = [...state.pending.values()];
      state.pending.clear();
      outstanding.forEach(p => clearPendingTimer(p));
      const inCooldown = registerLaneFailure(state);
      // Surface explicit typed error instead of silently dropping to main thread (Q10, Q39).
      outstanding.forEach(p =>
        failLaneRequest(
          lane,
          p,
          inCooldown ? 'WORKER_COOLDOWN' : 'WORKER_CRASHED',
          inCooldown
            ? `Engine worker lane "${lane}" crashed repeatedly and entered cooldown. Retry to reset.`
            : `Engine worker lane "${lane}" crashed unexpectedly. Retry to respawn.`
        )
      );
    };
    state.worker = worker;
    return worker;
  } catch {
    registerLaneFailure(state);
    return null;
  }
}

function request<T>(lane: Lane, req: EngineRequest): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const state = lanes[lane];
    expireLaneCooldown(state);
    const p: PendingRequest = {
      id: 0,
      req,
      resolve: resolve as (v: unknown) => void,
      reject,
      timer: null,
      generation: state.generation
    };
    if (state.cooldownUntil > Date.now()) {
      failLaneRequest(
        lane,
        p,
        'WORKER_COOLDOWN',
        `Engine worker lane "${lane}" is temporarily paused after repeated failures. Retry to reset.`
      );
      return;
    }
    const worker = getWorker(lane);
    if (!worker) {
      runOnMainThreadOnlyInHeadless(lane, p);
      return;
    }
    const id = nextId++;
    p.id = id;
    p.generation = state.generation;
    state.pending.set(id, p);
    p.timer = globalThis.setTimeout(() => {
      if (state.pending.get(id) !== p) return;
      state.pending.delete(id);
      p.timer = null;
      failLaneRequest(
        lane,
        p,
        'WORKER_TIMEOUT',
        `Engine worker lane "${lane}" timed out after ${Math.round(LANE_REQUEST_TIMEOUT_MS / 1000)}s.`
      );
    }, LANE_REQUEST_TIMEOUT_MS);
    try {
      worker.postMessage({ id, req });
    } catch (err) {
      state.pending.delete(id);
      clearPendingTimer(p);
      failLaneRequest(
        lane,
        p,
        'WORKER_ERROR',
        `Failed to dispatch request to "${lane}" worker: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  });
}

export function getEngineRuntimeStatus() {
  const laneStatus = (lane: Lane) => {
    const state = lanes[lane];
    expireLaneCooldown(state);
    return {
      inCooldown: state.cooldownUntil > Date.now(),
      consecutiveFailures: state.consecutiveFailures,
      hasWorker: Boolean(state.worker),
      pending: state.pending.size
    };
  };
  return {
    timestamp: new Date().toISOString(),
    crossOriginIsolated:
      typeof crossOriginIsolated !== 'undefined' ? Boolean(crossOriginIsolated) : false,
    workersSupported: typeof Worker !== 'undefined',
    lanes: {
      search: laneStatus('search'),
      analysis: laneStatus('analysis'),
      review: laneStatus('review'),
      hint: laneStatus('hint'),
      play: laneStatus('search')
    },
    stockfish: stockfish.getStatus(),
    fairyStockfish: fairyStockfish.getStatus(),
    activeBotConfig: lastActiveBotConfig,
    eloCalibration: {
      minElo: 250,
      maxElo: 3200,
      nativeFloor: 1320,
      fullStrengthAt: 2800,
      playstyles: ['aggressive', 'solid', 'tactical', 'gambiteer', 'endgame', 'balanced']
    }
  };
}

export function resetEngineWorkers(): void {
  for (const lane of Object.keys(lanes) as Lane[]) {
    const state = lanes[lane];
    state.generation += 1;
    try {
      state.worker?.terminate();
    } catch {
      /* ignore */
    }
    state.worker = null;
    for (const p of state.pending.values()) {
      clearPendingTimer(p);
      p.reject(new Error('Engine workers reset'));
    }
    state.pending.clear();
    state.consecutiveFailures = 0;
    state.cooldownUntil = 0;
  }
  stockfish.reset();
  fairyStockfish.reset();
  evalCache.clear();
}

// ---------------------------------------------------------------------------
// Stockfish & Fairy-Stockfish helpers
// ---------------------------------------------------------------------------

export type PreferredEngineId = 'auto' | 'stockfish19' | 'fairy' | 'builtin';

export interface EngineOptions {
  /** False for rule-changing variants when caller insists on built-in JS engine only. Default true. */
  allowStockfish?: boolean;
  /** Active variant identifier for routing to Fairy-Stockfish / Stockfish 19 / custom search. */
  variant?: VariantId;
  /** Preferred engine selector for manual engine override in Analysis Board. */
  preferredEngine?: PreferredEngineId;
  /** Crazyhouse pockets for accurate Fairy-Stockfish FEN serialization. */
  pockets?: CrazyhousePockets;
  /** Three-Check counters for accurate Fairy-Stockfish FEN / win detection. */
  whiteChecks?: number;
  blackChecks?: number;
  /** Optional root starting FEN when passing explicit UCI move replay. */
  startFen?: string;
  /** True when the played move continues a recognized standard opening line while balanced. */
  isBookMove?: boolean;
  /** True when the opponent's previous move left a winning tactical shot available. */
  missedOpportunityForMover?: boolean;
  /** Optional deterministic PRNG seed for calibrated bot move selection. */
  seed?: number;
  /** Optional PRNG injection for deterministic bot tests. */
  rng?: () => number;
}

const LIVE_GRADE_MS = 150;
const REVIEW_GRADE_MS = 90;

/** Begin loading Stockfish (and Fairy-Stockfish for variants) in the background. */
export function warmUpEngine(variant?: VariantId) {
  if (variant && getFairyUciVariantConfig(variant)) {
    fairyStockfish.warmUp();
  } else {
    stockfish.warmUp();
  }
}

/** Update dynamic Hash sizing across Stockfish 19 and Fairy-Stockfish (battery/mobile/desktop). */
export function setEngineRuntimeOptions(options: EngineHashOptions): void {
  stockfish.setRuntimeOptions(options);
  fairyStockfish.setRuntimeOptions(options);
}

/** Stockfish 19 only knows standard chess: one king each, <=16 men and <=8 pawns per side, no back-rank pawns. */
export function isStockfishSafe(board: Chess): boolean {
  const counts = { w: { all: 0, k: 0, p: 0 }, b: { all: 0, k: 0, p: 0 } };
  const rows = board.board();
  for (let r = 0; r < 8; r++) {
    for (const sq of rows[r]) {
      if (!sq) continue;
      const c = counts[sq.color];
      c.all++;
      if (sq.type === 'k') c.k++;
      if (sq.type === 'p') {
        c.p++;
        if (r === 0 || r === 7) return false;
      }
    }
  }
  return (['w', 'b'] as const).every(color => counts[color].k === 1 && counts[color].all <= 16 && counts[color].p <= 8);
}

function resolveFairyConfig(opts?: EngineOptions) {
  if (!opts?.variant || fairyStockfish.isUnavailable) return null;
  if (opts.allowStockfish === false && !getFairyUciVariantConfig(opts.variant)) return null;
  const cfg = getFairyUciVariantConfig(opts.variant);
  if (!cfg || !fairyStockfish.supportsUciVariant(cfg.uciVariant)) return null;
  return cfg;
}

function canUseStockfish19(board: Chess, opts?: EngineOptions): boolean {
  if (resolveFairyConfig(opts)) return false;
  return opts?.allowStockfish !== false && !stockfish.isUnavailable && isStockfishSafe(board);
}

/** Drop castling rights whose king/rook aren't on their standard squares (e.g. Chess960 / Transcendental starts). */
function sanitizeFen(fen: string): string {
  const parts = fen.split(' ');
  if (parts.length < 4 || parts[2] === '-') return fen;
  const board = loadChessLenient(fen);
  const at = (sq: string, type: string, color: 'w' | 'b') => {
    const p = board.get(sq as never);
    return Boolean(p && p.type === type && p.color === color);
  };
  const rights = parts[2]
    .split('')
    .filter(ch => {
      if (ch === 'K') return at('e1', 'k', 'w') && at('h1', 'r', 'w');
      if (ch === 'Q') return at('e1', 'k', 'w') && at('a1', 'r', 'w');
      if (ch === 'k') return at('e8', 'k', 'b') && at('h8', 'r', 'b');
      if (ch === 'q') return at('e8', 'k', 'b') && at('a8', 'r', 'b');
      return false;
    })
    .join('');
  parts[2] = rights || '-';
  return parts.join(' ');
}

function buildFairyFen(board: Chess, opts?: EngineOptions): string {
  let fen = board.fen();
  if (opts?.variant === 'crazyhouse') {
    const pockets = opts.pockets ?? { w: [], b: [] };
    fen = crazyhouseToFairyFen(board, pockets);
  }
  if (opts?.variant === 'three_check') {
    const parts = fen.split(' ');
    const wRem = Math.max(0, 3 - (opts.whiteChecks ?? 0));
    const bRem = Math.max(0, 3 - (opts.blackChecks ?? 0));
    if (parts.length >= 6) {
      return `${parts[0]} ${parts[1]} ${parts[2]} ${parts[3]} ${wRem}+${bRem} ${parts[4]} ${parts[5]}`;
    }
  }
  if (opts?.variant && opts.variant !== 'standard') {
    return fen;
  }
  return sanitizeFen(fen);
}

function parseUci(uci: string): MoveInput {
  if (uci.includes('@')) {
    const parsed = parseCrazyhouseDropNotation(uci);
    if (parsed) {
      return { from: parsed.piece.toUpperCase(), to: parsed.to };
    }
  }
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined };
}

function toUci(m: MoveInput): string {
  if (m.from.length === 1 && m.to.length === 2) {
    return `${m.from.toUpperCase()}@${m.to}`;
  }
  return `${m.from}${m.to}${m.promotion ?? ''}`;
}

/** UCI score (side to move) -> White-perspective centipawns, mates mapped to ±(20000 - 2n) and mate 0 to ±20000. */
export function uciLineToWhiteCp(line: UciLine | undefined, sideToMove: 'w' | 'b'): number {
  if (!line) return 0;
  if (line.mate !== undefined) {
    if (line.mate === 0) {
      return sideToMove === 'w' ? -MATE_SCORE_BASE : MATE_SCORE_BASE;
    }
    const opp: 'w' | 'b' = sideToMove === 'w' ? 'b' : 'w';
    const winner = line.mate > 0 ? sideToMove : opp;
    return encodeMateCp(Math.abs(line.mate), winner);
  }
  const rawCp = line.cp ?? 0;
  return clampCentipawns(sideToMove === 'b' ? -rawCp : rawCp);
}

const whiteCp = uciLineToWhiteCp;

function chessToCustomState(board: Chess, variantId: VariantId, opts?: EngineOptions): CustomGameState {
  const baseCfg = variantToCustomConfig(variantId);
  const grid = board.board().map(row =>
    row.map(sq => (sq ? { type: sq.type as PieceType, color: sq.color as PieceColor } : null))
  );
  const base = createCustomGameState({ ...baseCfg, grid }, board.turn());
  return {
    ...base,
    moveNumber: board.moveNumber(),
    whiteChecks: opts?.whiteChecks ?? 0,
    blackChecks: opts?.blackChecks ?? 0
  };
}

/** Play a UCI PV (including Crazyhouse drops and Chess960 castling) on a copy of the board and return SAN moves. */
function pvToSan(fen: string, pv: string[], maxPlies: number, variant?: VariantId): string[] {
  let board = loadChessLenient(fen);
  const out: string[] = [];
  for (const uci of pv.slice(0, maxPlies)) {
    if (variant === 'crazyhouse' && uci.includes('@')) {
      const dropped = applyCrazyhouseDropToChess(board, uci);
      if (!dropped) break;
      out.push(dropped.san);
      board = dropped.chess;
      continue;
    }
    try {
      out.push(board.move(parseUci(uci)).san);
    } catch {
      const input = parseUci(uci);
      let castleMove = null;
      if (input.from === 'e1' && (input.to === 'h1' || input.to === 'g1')) {
        try { castleMove = board.move('O-O'); } catch { /* ignore */ }
      } else if (input.from === 'e1' && (input.to === 'a1' || input.to === 'c1')) {
        try { castleMove = board.move('O-O-O'); } catch { /* ignore */ }
      } else if (input.from === 'e8' && (input.to === 'h8' || input.to === 'g8')) {
        try { castleMove = board.move('O-O'); } catch { /* ignore */ }
      } else if (input.from === 'e8' && (input.to === 'a8' || input.to === 'c8')) {
        try { castleMove = board.move('O-O-O'); } catch { /* ignore */ }
      }
      if (castleMove) {
        out.push(castleMove.san);
      } else {
        break;
      }
    }
  }
  return out;
}

// Position eval cache: shared between Stockfish 19 and Fairy-Stockfish keyed by variant + fen + time
const evalCache = new Map<string, Promise<UciSearchResult>>();
const EVAL_CACHE_LIMIT = 450;

function cacheSearchResult(cacheKey: string, factory: () => Promise<UciSearchResult>): Promise<UciSearchResult> {
  const cached = evalCache.get(cacheKey);
  if (cached) return cached;
  const pending = factory();
  evalCache.set(cacheKey, pending);
  pending.catch(() => evalCache.delete(cacheKey));
  if (evalCache.size > EVAL_CACHE_LIMIT) {
    const oldest = evalCache.keys().next().value;
    if (oldest !== undefined) evalCache.delete(oldest);
  }
  return pending;
}

function evaluatePosition(fen: string, movetime: number, opts?: EngineOptions, chessBoard?: Chess): Promise<UciSearchResult> {
  const fairyCfg = resolveFairyConfig(opts);
  if (fairyCfg) {
    const fairyFen = chessBoard ? buildFairyFen(chessBoard, opts) : fen;
    const cacheKey = `fs:${fairyCfg.uciVariant}|${movetime}|${fairyFen}`;
    return cacheSearchResult(cacheKey, () =>
      fairyStockfish.search({
        variant: fairyCfg.uciVariant,
        chess960: fairyCfg.chess960,
        fen: fairyFen,
        movetime,
        multipv: 3
      })
    );
  }
  const cacheKey = `sf19|${movetime}|${fen}`;
  return cacheSearchResult(cacheKey, () =>
    stockfish.search({ fen: sanitizeFen(fen), movetime, multipv: 3 })
  );
}

function terminalVariantScore(board: Chess, opts?: EngineOptions): number | null {
  if (opts?.variant) {
    const res = resolveVariantGameOverResult(board, opts.variant, {
      whiteChecks: opts.whiteChecks,
      blackChecks: opts.blackChecks
    });
    if (res === '1-0') return MATE_SCORE_BASE;
    if (res === '0-1') return -MATE_SCORE_BASE;
    if (res === '1/2-1/2') return 0;
    return null;
  }
  if (board.isCheckmate()) return board.turn() === 'w' ? -MATE_SCORE_BASE : MATE_SCORE_BASE;
  if (board.isDraw()) return 0;
  return null;
}

/** Grade one move with Stockfish / Fairy-Stockfish scores, reusing the built-in classifier/commentary. */
async function uciGradeMove(
  fenBefore: string,
  move: MoveInput,
  plyIndex: number,
  movetime: number,
  opts?: EngineOptions,
  dropSan?: string
): Promise<AnalyzeMoveResult> {
  const before = loadChessLenient(fenBefore);
  const legalMoveCount = Math.max(1, before.moves().length);
  const mover = before.turn();

  let after: Chess;
  let playedMoveInput: MoveInput = move;
  let nextPockets = opts?.pockets;
  let nextWChecks = opts?.whiteChecks ?? 0;
  let nextBChecks = opts?.blackChecks ?? 0;

  if (dropSan || isCrazyhouseDropNotation(`${move.from}@${move.to}`)) {
    const dropText = dropSan || `${move.from}@${move.to}`;
    const dropped = applyCrazyhouseDropToChess(before, dropText, nextPockets);
    if (!dropped) throw new Error('invalid crazyhouse drop');
    after = dropped.chess;
    nextPockets = dropped.pockets;
    playedMoveInput = { from: dropped.piece.toUpperCase(), to: dropped.to };
  } else {
    after = loadChessLenient(fenBefore);
    const played = after.move(move);
    playedMoveInput = { from: played.from, to: played.to, promotion: played.promotion };
    if (opts?.variant === 'crazyhouse' && played.captured && nextPockets) {
      nextPockets = addPocketPiece(nextPockets, mover, played.captured as PieceSymbol);
    }
  }

  if (opts?.variant === 'three_check' && after.inCheck()) {
    if (mover === 'w') nextWChecks += 1;
    else nextBChecks += 1;
  }

  const beforeEval = await evaluatePosition(fenBefore, movetime, opts, before);
  if (!beforeEval.bestmove) throw new Error('no best move');
  const activeVariant = opts?.variant ?? 'standard';
  const bestScore = beforeEval.lines[0]
    ? whiteCp(beforeEval.lines[0], mover)
    : quickVariantStaticEval(before, activeVariant, opts);
  const secondBestScore = beforeEval.lines[1] ? whiteCp(beforeEval.lines[1], mover) : bestScore;
  const best = parseUci(beforeEval.bestmove);
  const isBest =
    best.from.toLowerCase() === playedMoveInput.from.toLowerCase() &&
    best.to === playedMoveInput.to &&
    (best.promotion ?? undefined) === (playedMoveInput.promotion ?? undefined);

  const afterOpts: EngineOptions = {
    ...opts,
    pockets: nextPockets,
    whiteChecks: nextWChecks,
    blackChecks: nextBChecks
  };

  let evalAfter: number;
  const termScore = terminalVariantScore(after, afterOpts);
  if (termScore !== null) {
    evalAfter = termScore;
  } else if (isBest) {
    evalAfter = advanceMateAfterMove(bestScore, mover);
  } else {
    const afterEval = await evaluatePosition(after.fen(), movetime, afterOpts, after);
    evalAfter = afterEval.lines[0]
      ? whiteCp(afterEval.lines[0], after.turn())
      : quickVariantStaticEval(after, afterOpts.variant ?? 'standard', afterOpts);
  }

  const movedPieceAfter = after.get(playedMoveInput.to as Square);
  const variantStateShift = Boolean(
    termScore !== null ||
      (activeVariant === 'three_check' && after.inCheck()) ||
      (activeVariant === 'king_of_the_hill' &&
        movedPieceAfter?.type === 'k' &&
        ['d4', 'd5', 'e4', 'e5'].includes(playedMoveInput.to)) ||
      (activeVariant === 'racing_kings' &&
        movedPieceAfter?.type === 'k' &&
        ['7', '8'].includes(playedMoveInput.to[1] || '')) ||
      (activeVariant === 'crazyhouse' && after.inCheck()) ||
      (activeVariant === 'atomic' && after.inCheck())
  );

  return request<AnalyzeMoveResult>('analysis', {
    op: 'gradeFromScores',
    fenBefore,
    move: playedMoveInput,
    best,
    bestScore,
    secondBestScore,
    evalAfter,
    pvSan: pvToSan(fenBefore, beforeEval.lines[0]?.pv ?? [beforeEval.bestmove], 3, opts?.variant),
    legalMoveCount,
    plyIndex,
    depth: beforeEval.lines[0]?.depth,
    dropSan,
    variant: activeVariant,
    isBookMove: opts?.isBookMove ?? false,
    variantStateShift,
    missedOpportunityForMover: opts?.missedOpportunityForMover
  });
}

/** Map a bot rating onto Stockfish / Fairy-Stockfish strength controls via eloCalibration. */
function botStrength(
  bot: BotProfile,
  bounds?: EloBounds
): { strength: UciStrength; movetime: number; depth?: number; multipv: number } {
  const resolved = resolveEloStrength(bot.elo, bounds);
  const profile = resolved.profile;
  return {
    strength: resolved.strength,
    movetime:
      profile.useFullStrength && typeof bot.timeLimitMs === 'number'
        ? bot.timeLimitMs
        : profile.movetimeMs,
    depth: profile.depth,
    multipv: resolved.multipv
  };
}

function stockfishPosition(chess: Chess): { fen: string; moves: string[] } {
  const snap = snapshotPosition(chess);
  if (snap.startFen && snap.moves) return { fen: sanitizeFen(snap.startFen), moves: snap.moves.map(toUci) };
  return { fen: sanitizeFen(snap.fen), moves: [] };
}

function legalPlainMove(fen: string, uci: string | null, opts?: EngineOptions): PlainMove {
  if (!uci) throw new Error('no move');
  if (opts?.variant === 'crazyhouse' && uci.includes('@')) {
    const parsed = parseCrazyhouseDropNotation(uci);
    if (!parsed) throw new Error('invalid crazyhouse uci drop');
    const board = loadChessLenient(fen);
    return {
      from: parsed.piece.toUpperCase(),
      to: parsed.to,
      san: parsed.san,
      piece: parsed.piece,
      color: board.turn(),
      flags: '@'
    };
  }
  const board = loadChessLenient(fen);
  const input = parseUci(uci);
  try {
    return toPlainMove(board.move(input));
  } catch {
    const turn = board.turn();
    if (turn === 'w' && input.from === 'e1') {
      if (input.to === 'h1' || input.to === 'g1') {
        try { return toPlainMove(board.move('O-O')); } catch { /* ignore */ }
      } else if (input.to === 'a1' || input.to === 'c1') {
        try { return toPlainMove(board.move('O-O-O')); } catch { /* ignore */ }
      }
    } else if (turn === 'b' && input.from === 'e8') {
      if (input.to === 'h8' || input.to === 'g8') {
        try { return toPlainMove(board.move('O-O')); } catch { /* ignore */ }
      } else if (input.to === 'a8' || input.to === 'c8') {
        try { return toPlainMove(board.move('O-O-O')); } catch { /* ignore */ }
      }
    }
    const legal = board.moves({ verbose: true });
    const loose = legal.find(m => m.from === input.from && m.to === input.to);
    if (loose) return toPlainMove(loose);
    const piece = board.get(input.from as Square);
    return {
      from: input.from,
      to: input.to,
      promotion: input.promotion,
      san: `${input.from}-${input.to}`,
      piece: piece ? piece.type : 'p',
      color: turn,
      flags: 'n'
    };
  }
}

// ---------------------------------------------------------------------------
// Public API (Standard & 8x8 Variants)
// ---------------------------------------------------------------------------

function pickBotMoveFromMultiPv(
  chess: Chess,
  legalMoves: ReturnType<Chess['moves']>,
  result: UciSearchResult,
  bot: BotProfile,
  allowDropCandidates: boolean = false,
  opts?: EngineOptions
): string | null {
  if (!result.bestmove) return null;
  const profile = getEloProfile(bot.elo);
  if (profile.useFullStrength || result.lines.length <= 1) return result.bestmove;

  const turn = chess.turn();
  const candidates: EloMoveCandidate[] = [];
  const seen = new Set<string>();

  for (const line of result.lines) {
    const uci = line.pv?.[0];
    if (!uci || seen.has(uci)) continue;
    if (uci.includes('@')) {
      if (!allowDropCandidates) continue;
    } else {
      const parsed = parseUci(uci);
      const moveObj = legalMoves.find(
        m => m.from === parsed.from && m.to === parsed.to && (m.promotion ?? undefined) === parsed.promotion
      );
      if (!moveObj && !allowDropCandidates) continue;
    }
    seen.add(uci);
    const lineWhiteCp = whiteCp(line, turn);
    const moverCp = turn === 'w' ? lineWhiteCp : -lineWhiteCp;
    const mate = line.mate !== undefined ? line.mate : undefined;
    candidates.push({
      uci,
      cp: moverCp,
      mate,
      expectedPoints: centipawnsToExpectedPoints(lineWhiteCp, turn)
    });
  }

  if (candidates.length === 0) return result.bestmove;
  const picked = selectMoveWithEloAndPlaystyle({
    candidates,
    targetElo: bot.elo,
    playStyle: bot.playStyle || 'balanced',
    fen: chess.fen(),
    seed: opts?.seed,
    rng: opts?.rng
  });
  return picked ?? result.bestmove;
}

export async function engineGetAIMove(chess: Chess, bot: BotProfile, opts?: EngineOptions): Promise<PlainMove | null> {
  const fen = chess.fen();
  const legalMoves = chess.moves({ verbose: true });
  const fairyCfg = resolveFairyConfig(opts);

  if (legalMoves.length === 0 && !fairyCfg) return null;
  recordActiveBotConfig(
    bot.elo,
    bot.playStyle,
    fairyCfg ? fairyStockfish.getDeclaredEloBounds() : stockfish.getDeclaredEloBounds()
  );

  if (fairyCfg) {
    try {
      const { strength, movetime, depth, multipv } = botStrength(bot, fairyStockfish.getDeclaredEloBounds());
      const fairyFen = buildFairyFen(chess, opts);
      const legalCount = Math.max(1, legalMoves.length);
      const result = await fairyStockfish.search(
        {
          variant: fairyCfg.uciVariant,
          chess960: fairyCfg.chess960,
          fen: fairyFen,
          movetime,
          depth,
          strength,
          multipv: multipv > 1 ? Math.min(multipv, legalCount) : 1
        },
        'bot'
      );
      const picked = pickBotMoveFromMultiPv(
        chess,
        legalMoves,
        result,
        bot,
        opts?.variant === 'crazyhouse' || Boolean(fairyCfg.chess960),
        opts
      );
      if (picked) {
        return legalPlainMove(fen, picked, opts);
      }
    } catch {
      // fall through
    }
  }

  if (legalMoves.length === 0) return null;

  if (canUseStockfish19(chess, opts)) {
    try {
      if (bot.blunderRate > 0 && Math.random() < bot.blunderRate) {
        return await request<PlainMove | null>('search', {
          op: 'aiMove',
          position: snapshotPosition(chess),
          bot: { ...bot, blunderRate: 1 }
        });
      }
      const { strength, movetime, depth, multipv } = botStrength(bot, stockfish.getDeclaredEloBounds());
      const result = await stockfish.search(
        {
          ...stockfishPosition(chess),
          movetime,
          depth,
          strength,
          multipv: multipv > 1 ? Math.min(multipv, legalMoves.length) : 1
        },
        'bot'
      );

      const picked = pickBotMoveFromMultiPv(chess, legalMoves, result, bot, false, opts);
      return legalPlainMove(fen, picked ?? result.bestmove);
    } catch {
      // fall through to the built-in engine
    }
  }
  if (opts?.variant && CUSTOM_ENGINE_VARIANTS.includes(opts.variant)) {
    try {
      const cState = chessToCustomState(chess, opts.variant, opts);
      const customMove = await request<CustomMove | null>('search', {
        op: 'customAIMove',
        state: cState,
        bot: { elo: bot.elo, blunderRate: bot.blunderRate, playStyle: bot.playStyle }
      });
      if (customMove) {
        const from = coordsToSquare(customMove.fromRow, customMove.fromCol, cState.grid.length);
        const to = coordsToSquare(customMove.toRow, customMove.toCol, cState.grid.length);
        return legalPlainMove(fen, `${from}${to}${customMove.promotion ?? ''}`, opts);
      }
    } catch {
      // fall through
    }
  }
  return request('search', { op: 'aiMove', position: snapshotPosition(chess), bot });
}

export async function engineSearch(
  chess: Chess,
  maxDepth: number,
  timeLimitMs: number,
  options: { quiescenceDepth?: number; withReasons?: boolean } & EngineOptions = {}
): Promise<SearchResult> {
  const fen = chess.fen();
  const termScore = terminalVariantScore(chess, options);
  if (termScore !== null) {
    return { score: termScore, bestMove: null, reasons: [], depth: 1 };
  }

  const fairyCfg = resolveFairyConfig(options);
  if (fairyCfg) {
    try {
      const result = await fairyStockfish.search(
        {
          variant: fairyCfg.uciVariant,
          chess960: fairyCfg.chess960,
          fen: buildFairyFen(chess, options),
          movetime: timeLimitMs
        },
        'hint'
      );
      const bestMove = result.bestmove ? legalPlainMove(fen, result.bestmove, options) : null;
      const score = result.lines[0]
        ? whiteCp(result.lines[0], chess.turn())
        : quickVariantStaticEval(chess, options.variant ?? 'standard', options);
      const depth = result.lines[0]?.depth;
      const reasons =
        options.withReasons && bestMove && !bestMove.san.includes('@')
          ? (await request<string[][]>('analysis', { op: 'reasons', items: [{ fen, move: bestMove, score }] }))[0] ?? []
          : bestMove?.san.includes('@')
            ? [`Crazyhouse reserve drop ${bestMove.san} (${formatEvaluation(score)})`]
            : [];
      return { score, bestMove, reasons, depth };
    } catch {
      // fall through
    }
  }

  if (canUseStockfish19(chess, options) && chess.moves().length > 0) {
    try {
      const result = await stockfish.search({ ...stockfishPosition(chess), movetime: timeLimitMs }, 'hint');
      const bestMove = legalPlainMove(fen, result.bestmove);
      const score = result.lines[0] ? whiteCp(result.lines[0], chess.turn()) : quickVariantStaticEval(chess, 'standard');
      const depth = result.lines[0]?.depth;
      const reasons = options.withReasons
        ? (await request<string[][]>('analysis', { op: 'reasons', items: [{ fen, move: bestMove, score }] }))[0] ?? []
        : [];
      return { score, bestMove, reasons, depth };
    } catch {
      // fall through
    }
  }

  if (options.variant && CUSTOM_ENGINE_VARIANTS.includes(options.variant)) {
    try {
      const cState = chessToCustomState(chess, options.variant, options);
      const cRes = await request<CustomSearchResult>('search', {
        op: 'customSearch',
        state: cState,
        maxDepth: Math.min(4, maxDepth),
        timeLimitMs,
        count: 1
      });
      const bestMove = cRes.bestMove
        ? legalPlainMove(
            fen,
            `${coordsToSquare(cRes.bestMove.fromRow, cRes.bestMove.fromCol, cState.grid.length)}${coordsToSquare(cRes.bestMove.toRow, cRes.bestMove.toCol, cState.grid.length)}${cRes.bestMove.promotion ?? ''}`,
            options
          )
        : null;
      return {
        score: clampCentipawns(cRes.score),
        bestMove,
        reasons: options.withReasons && bestMove ? [`Recommends ${bestMove.san} (${formatEvaluation(cRes.score)})`] : [],
        depth: cRes.depth
      };
    } catch {
      // fall through
    }
  }

  return request('search', {
    op: 'search',
    position: snapshotPosition(chess),
    maxDepth,
    timeLimitMs,
    quiescenceDepth: options.quiescenceDepth,
    withReasons: options.withReasons
  });
}

export async function engineTopLines(
  fen: string,
  depth: number,
  count: number,
  timeLimitMs: number,
  opts?: EngineOptions
): Promise<EngineLine[]> {
  const board = loadChessLenient(fen);
  const preferred = opts?.preferredEngine ?? 'auto';
  const forceBuiltin = preferred === 'builtin';
  const forceStockfish = preferred === 'stockfish19';
  const fairyCfg = forceBuiltin || forceStockfish ? null : resolveFairyConfig(opts);

  if (!forceBuiltin && fairyCfg) {
    try {
      const result = await fairyStockfish.search(
        {
          variant: fairyCfg.uciVariant,
          chess960: fairyCfg.chess960,
          fen: buildFairyFen(board, opts),
          movetime: timeLimitMs,
          multipv: Math.max(1, count)
        },
        'topLines'
      );
      const turn = board.turn();
      const raw = result.lines
        .filter(l => l.pv.length > 0)
        .map(l => {
          const first = parseUci(l.pv[0]);
          const scoreCp = whiteCp(l, turn);
          const pvSan = pvToSan(fen, l.pv, 4, opts?.variant);
          return { first, scoreCp, pvSan, depth: l.depth, nps: l.nps };
        })
        .filter(l => l.pvSan.length > 0);
      if (raw.length > 0) {
        const reasons = await request<string[][]>('analysis', {
          op: 'reasons',
          items: raw.map(l => ({ fen, move: l.first, score: l.scoreCp }))
        });
        return raw.map((l, i) => ({
          san: l.pvSan[0],
          from: l.first.from as EngineLine['from'],
          to: l.first.to as EngineLine['to'],
          promotion: l.first.promotion,
          pvSan: l.pvSan,
          scoreCp: l.scoreCp,
          formattedEval: formatEvaluation(l.scoreCp),
          reasons: reasons[i] ?? [],
          depth: l.depth,
          nps: l.nps
        }));
      }
    } catch {
      // fall through
    }
  }

  if (board.moves().length === 0) return [];
  if (!forceBuiltin && preferred !== 'fairy' && canUseStockfish19(board, opts)) {
    try {
      const result = await stockfish.search(
        { fen: sanitizeFen(fen), movetime: timeLimitMs, multipv: Math.min(count, board.moves().length) },
        'topLines'
      );
      const turn = board.turn();
      const raw = result.lines
        .filter(l => l.pv.length > 0)
        .map(l => {
          const first = parseUci(l.pv[0]);
          const scoreCp = whiteCp(l, turn);
          return { first, scoreCp, pvSan: pvToSan(fen, l.pv, 4), depth: l.depth, nps: l.nps };
        })
        .filter(l => l.pvSan.length > 0);
      if (raw.length === 0) throw new Error('no lines');
      const reasons = await request<string[][]>('analysis', {
        op: 'reasons',
        items: raw.map(l => ({ fen, move: l.first, score: l.scoreCp }))
      });
      return raw.map((l, i) => ({
        san: l.pvSan[0],
        from: l.first.from as EngineLine['from'],
        to: l.first.to as EngineLine['to'],
        promotion: l.first.promotion,
        pvSan: l.pvSan,
        scoreCp: l.scoreCp,
        formattedEval: formatEvaluation(l.scoreCp),
        reasons: reasons[i] ?? [],
        depth: l.depth,
        nps: l.nps
      }));
    } catch {
      // fall through
    }
  }

  if (opts?.variant && CUSTOM_ENGINE_VARIANTS.includes(opts.variant)) {
    try {
      const cState = chessToCustomState(board, opts.variant, opts);
      const cRes = await request<CustomSearchResult>('search', {
        op: 'customSearch',
        state: cState,
        maxDepth: Math.min(4, depth),
        timeLimitMs,
        count
      });
      return cRes.lines.map(l => {
        const clamped = clampCentipawns(l.scoreCp);
        return {
          san: l.san,
          from: l.from as Square,
          to: l.to as Square,
          promotion: l.move.promotion,
          pvSan: l.pvSan,
          scoreCp: clamped,
          formattedEval: formatEvaluation(clamped),
          reasons: l.pvSan.length > 1 ? [`PV: ${l.pvSan.join(' ')}`] : [],
          depth: l.depth
        };
      });
    } catch {
      // fall through
    }
  }

  return request('search', { op: 'topLines', fen, depth, count, timeLimitMs });
}

export async function engineAnalyzeMove(
  fenBefore: string,
  move: MoveInput,
  budgetMs: number,
  plyIndex: number,
  opts?: EngineOptions,
  dropSan?: string
): Promise<AnalyzeMoveResult> {
  const before = loadChessLenient(fenBefore);
  const fairyCfg = resolveFairyConfig(opts);

  if (fairyCfg) {
    try {
      return await uciGradeMove(fenBefore, move, plyIndex, Math.max(LIVE_GRADE_MS, budgetMs), opts, dropSan);
    } catch {
      // fall through
    }
  }

  if (canUseStockfish19(before, opts) && !dropSan) {
    try {
      return await uciGradeMove(fenBefore, move, plyIndex, LIVE_GRADE_MS, opts);
    } catch {
      // fall through
    }
  }

  if (dropSan) {
    const dropped = applyCrazyhouseDropToChess(before, dropSan, opts?.pockets);
    const turn = before.turn();
    const evalBefore = quickVariantStaticEval(before, 'crazyhouse', opts);
    const evalAfter = dropped
      ? quickVariantStaticEval(dropped.chess, 'crazyhouse', { ...opts, pockets: dropped.pockets })
      : evalBefore;
    const classified = classifyAndFormatMove({
      gameContext: { variant: 'crazyhouse' },
      color: turn,
      san: dropSan,
      bestMoveSan: dropSan,
      evalBeforeCp: evalBefore,
      evalAfterCp: evalAfter,
      legalMoveCount: Math.max(1, before.moves().length),
      isBookMove: false,
      isBestMove: true,
      plyIndex,
      variantStateShift: Boolean(dropped && (dropped.chess.inCheck() || dropped.chess.isCheckmate()))
    });
    return {
      classification: classified.classificationKey,
      evalBefore,
      evalAfter,
      expectedPointsBefore: classified.expectedPointsBefore,
      expectedPointsAfter: classified.expectedPointsAfter,
      epl: classified.epl,
      legalMoveCount: classified.legalMoveCount,
      isBookMove: false,
      reason: classified.reason,
      moveAccuracy: calculateSingleMoveAccuracy(evalBefore, evalAfter, turn, true, classified.classificationKey),
      bestMoveSan: dropSan,
      bestMoveFrom: move.from as Square,
      bestMoveTo: move.to as Square,
      pvSan: [dropSan],
      commentary: classified.reason,
      reasons: dropped ? [classified.reason, `Drops reserve piece onto ${dropped.to}`] : [classified.reason],
      isSacrifice: false
    };
  }

  if (opts?.variant && CUSTOM_ENGINE_VARIANTS.includes(opts.variant)) {
    try {
      const cState = chessToCustomState(before, opts.variant, opts);
      const legal = cState ? fairyUciToCustomMove(cState, toUci(move), opts.variant) : null;
      if (legal) {
        const q = await request<CustomMoveQualityResult>('analysis', {
          op: 'customAnalyzeMove',
          stateBefore: cState,
          move: legal,
          budgetMs,
          variant: opts.variant
        });
        return {
          classification: q.classification,
          evalBefore: clampCentipawns(q.evalBefore),
          evalAfter: clampCentipawns(q.evalAfter),
          expectedPointsBefore: q.expectedPointsBefore,
          expectedPointsAfter: q.expectedPointsAfter,
          epl: q.epl,
          legalMoveCount: q.legalMoveCount,
          reason: q.reason,
          moveAccuracy: q.moveAccuracy,
          bestMoveSan: q.bestMoveSan,
          bestMoveFrom: q.bestMoveFrom as Square,
          bestMoveTo: q.bestMoveTo as Square,
          pvSan: q.pvSan,
          commentary: q.commentary,
          reasons: q.reasons,
          depth: q.depth,
          isSacrifice: false
        };
      }
    } catch {
      // fall through
    }
  }

  return request('analysis', {
    op: 'analyzeMove',
    fenBefore,
    move,
    budgetMs,
    plyIndex,
    variant: opts?.variant,
    isBookMove: opts?.isBookMove
  });
}

// ---------------------------------------------------------------------------
// Public API (Custom Grid & Bespoke Rule Variants)
// ---------------------------------------------------------------------------

function pickCustomMoveFromMultiPv(
  state: CustomGameState,
  variantId: VariantId,
  result: UciSearchResult,
  bot?: { elo: number; blunderRate: number; playStyle?: BotPlayStyle },
  opts?: { seed?: number; rng?: () => number }
): CustomMove | null {
  if (!result.bestmove) return null;
  const fallback = fairyUciToCustomMove(state, result.bestmove, variantId);
  if (!bot) return fallback;
  const profile = getEloProfile(bot.elo);
  if (profile.useFullStrength || result.lines.length <= 1) return fallback;

  const turn = state.turn;
  const candidates: EloMoveCandidate[] = [];
  const moveByUci = new Map<string, CustomMove>();
  const seen = new Set<string>();

  for (const line of result.lines) {
    const uci = line.pv?.[0];
    if (!uci || seen.has(uci)) continue;
    const decoded = fairyUciToCustomMove(state, uci, variantId);
    if (!decoded) continue;
    seen.add(uci);
    moveByUci.set(uci, decoded);
    const lineWhiteCp = whiteCp(line, turn);
    candidates.push({
      uci,
      cp: turn === 'w' ? lineWhiteCp : -lineWhiteCp,
      mate: line.mate,
      expectedPoints: centipawnsToExpectedPoints(lineWhiteCp, turn)
    });
  }

  if (candidates.length === 0) return fallback;
  const picked = selectMoveWithEloAndPlaystyle({
    candidates,
    targetElo: bot.elo,
    playStyle: bot.playStyle || 'balanced',
    seed: opts?.seed,
    rng: opts?.rng
  });
  return (picked && moveByUci.get(picked)) || fallback;
}

export async function engineGetCustomAIMove(
  state: CustomGameState,
  bot?: { elo: number; blunderRate: number; playStyle?: BotPlayStyle },
  variantId?: VariantId
): Promise<CustomMove | null> {
  if (bot) recordActiveBotConfig(bot.elo, bot.playStyle, fairyStockfish.getDeclaredEloBounds());
  const fairyCfg = variantId ? getFairyUciVariantConfig(variantId) : null;
  if (fairyCfg && variantId && !fairyStockfish.isUnavailable && fairyStockfish.supportsUciVariant(fairyCfg.uciVariant)) {
    try {
      const resolved = bot ? resolveEloStrength(bot.elo, fairyStockfish.getDeclaredEloBounds()) : null;
      const strength: UciStrength = resolved?.strength ?? { kind: 'full' as const };
      const movetime = resolved ? Math.min(450, Math.max(100, resolved.profile.movetimeMs)) : 280;
      const useMultiPv = Boolean(resolved && resolved.multipv > 1);
      const result = await fairyStockfish.search(
        {
          variant: fairyCfg.uciVariant,
          fen: customGameStateToFairyFen(state, variantId),
          movetime,
          strength,
          multipv: useMultiPv ? Math.max(2, resolved!.multipv) : 1
        },
        'bot'
      );
      const picked = pickCustomMoveFromMultiPv(state, variantId, result, bot);
      if (picked) return picked;
    } catch {
      // fall through to upgraded iterative-deepening custom search
    }
  }
  return request('search', {
    op: 'customAIMove',
    state,
    bot: bot ? { elo: bot.elo, blunderRate: bot.blunderRate, playStyle: bot.playStyle } : undefined
  });
}

export async function engineSearchCustom(
  state: CustomGameState,
  variantId?: VariantId,
  maxDepth: number = 4,
  timeLimitMs: number = 220,
  count: number = 1
): Promise<CustomSearchResult> {
  if (state.winner) {
    return { score: evaluateCustomState(state), bestMove: null, depth: 1, lines: [] };
  }
  const height = state.grid.length;
  const fairyCfg = variantId ? getFairyUciVariantConfig(variantId) : null;
  if (fairyCfg && variantId && !fairyStockfish.isUnavailable && fairyStockfish.supportsUciVariant(fairyCfg.uciVariant)) {
    try {
      const fen = customGameStateToFairyFen(state, variantId);
      const res = await fairyStockfish.search(
        {
          variant: fairyCfg.uciVariant,
          fen,
          movetime: timeLimitMs,
          multipv: Math.max(1, count)
        },
        count > 1 ? 'topLines' : 'hint'
      );
      const lines = res.lines
        .map(line => {
          const firstUci = line.pv[0];
          const decoded = firstUci ? fairyUciToCustomMove(state, firstUci, variantId) : null;
          if (!decoded) return null;
          const pvSan: string[] = [decoded.san];
          let probe = executeCustomMove(state, decoded);
          for (const uci of line.pv.slice(1, 4)) {
            const nextMove = fairyUciToCustomMove(probe, uci, variantId);
            if (!nextMove) break;
            pvSan.push(nextMove.san);
            probe = executeCustomMove(probe, nextMove);
          }
          return {
            move: decoded,
            san: decoded.san,
            from: `${String.fromCharCode(97 + decoded.fromCol)}${height - decoded.fromRow}`,
            to: `${String.fromCharCode(97 + decoded.toCol)}${height - decoded.toRow}`,
            scoreCp: whiteCp(line, state.turn),
            pvSan,
            depth: line.depth || 1
          };
        })
        .filter((l): l is NonNullable<typeof l> => l !== null);

      if (lines.length > 0) {
        return {
          score: lines[0].scoreCp,
          bestMove: lines[0].move,
          depth: lines[0].depth,
          lines
        };
      }
    } catch {
      // fall through
    }
  }
  return request<CustomSearchResult>('search', {
    op: 'customSearch',
    state,
    maxDepth,
    timeLimitMs,
    count
  });
}

export async function engineAnalyzeCustomMove(
  stateBefore: CustomGameState,
  move: CustomMove,
  budgetMs: number = 140,
  variantId?: VariantId
): Promise<CustomMoveQualityResult> {
  const fairyCfg = variantId ? getFairyUciVariantConfig(variantId) : null;
  if (fairyCfg && variantId && !fairyStockfish.isUnavailable && fairyStockfish.supportsUciVariant(fairyCfg.uciVariant)) {
    try {
        const searchBefore = await engineSearchCustom(stateBefore, variantId, 4, budgetMs, 2);
        const bestLine = searchBefore.lines[0];
        if (bestLine) {
          const secondBestScore = searchBefore.lines[1]?.scoreCp ?? bestLine.scoreCp;
          const bestMove = bestLine.move;
          const bestScore = bestLine.scoreCp;
          const stateAfter = executeCustomMove(stateBefore, move);
          const isBest =
            bestMove.fromRow === move.fromRow &&
            bestMove.fromCol === move.fromCol &&
            bestMove.toRow === move.toRow &&
            bestMove.toCol === move.toCol;
          let evalAfter: number;
          if (stateAfter.winner) {
            evalAfter = evaluateCustomState(stateAfter);
          } else if (isBest) {
            evalAfter = advanceMateAfterMove(bestScore, stateBefore.turn);
          } else {
            const afterSearch = await engineSearchCustom(stateAfter, variantId, 3, Math.max(90, budgetMs), 1);
            evalAfter = afterSearch.score;
          }
          const isAntichess = Boolean(stateBefore.config.rules.mandatoryCaptures);
          const effectiveVariant = isAntichess ? 'antichess' : variantId;
          const variantStateShift =
            stateAfter.winner === stateBefore.turn ||
            Boolean(
              stateBefore.config.rules.winConditions.threeCheck &&
                (stateAfter.whiteChecks > stateBefore.whiteChecks || stateAfter.blackChecks > stateBefore.blackChecks)
            ) ||
            Boolean(stateBefore.config.rules.winConditions.centerHill && move.piece.type === 'k');
          const classified = classifyAndFormatMove({
            gameContext: { variant: effectiveVariant },
            color: stateBefore.turn,
            san: move.san,
            bestMoveSan: bestLine.san,
            evalBeforeCp: bestScore,
            evalAfterCp: evalAfter,
            secondBestEvalCp: secondBestScore,
            legalMoveCount: Math.max(1, searchBefore.lines.length),
            isBookMove: false,
            isBestMove: isBest,
            variantStateShift
          });
          const classification = classified.classificationKey;
          const moveAccuracy = calculateSingleMoveAccuracy(bestScore, evalAfter, stateBefore.turn, isBest, classification);
          const evalStr = formatEvaluation(evalAfter);
          return {
            classification,
            evalBefore: bestScore,
            evalAfter,
            expectedPointsBefore: classified.expectedPointsBefore,
            expectedPointsAfter: classified.expectedPointsAfter,
            epl: classified.epl,
            legalMoveCount: classified.legalMoveCount,
            reason: classified.reason,
            moveAccuracy,
            bestMoveSan: bestLine.san,
            bestMoveFrom: bestLine.from,
            bestMoveTo: bestLine.to,
            pvSan: bestLine.pvSan,
            commentary: classified.reason,
            reasons: [
              classified.reason,
              isBest ? `Matches Fairy-Stockfish best move (${evalStr})` : `Engine preferred ${bestLine.san}`
            ],
            depth: searchBefore.depth
          };
        }
    } catch {
      // fall through
    }
  }
  return request<CustomMoveQualityResult>('analysis', {
    op: 'customAnalyzeMove',
    stateBefore,
    move,
    budgetMs,
    variant: variantId
  });
}

// ---------------------------------------------------------------------------
// Full-Game Review (Standard, 8x8 Variants, and Custom-Grid Variants)
// ---------------------------------------------------------------------------

/**
 * Full-game review across Standard, Fairy-Stockfish 8x8 variants (including Crazyhouse drops),
 * and custom-grid variants.
 */
export async function engineAnalyzeCompletedGame(
  moves: MoveAnalysis[],
  startFen?: string,
  reviewMovetimeMs: number = REVIEW_GRADE_MS,
  forceRegrade = false,
  shouldCancel?: () => boolean,
  options?: { variant?: VariantId; startCustomConfig?: CustomVariantConfig }
): Promise<MoveAnalysis[]> {
  const variant = options?.variant ?? 'standard';
  const isCustomGrid =
    Boolean(options?.startCustomConfig) || CUSTOM_ENGINE_VARIANTS.includes(variant);

  // 1. Custom-grid & bespoke rule variants
  if (isCustomGrid) {
    const startCfg = options?.startCustomConfig;
    let state = replayCustomHistory(startCfg, variant, [], 0);
    const fairyCfg = getFairyUciVariantConfig(variant);
    const useFairyDirect =
      Boolean(fairyCfg) && !fairyStockfish.isUnavailable && fairyStockfish.supportsUciVariant(fairyCfg!.uciVariant);

    if (useFairyDirect) {
      try {
        const enriched: MoveAnalysis[] = [];
        const height = state.grid.length;
        for (let i = 0; i < moves.length; i++) {
          if (shouldCancel?.()) return enriched;
          const item = moves[i];
          const nextState = replayCustomHistory(startCfg, variant, moves, i + 1);
          const matched = nextState.history[nextState.history.length - 1];
          if (!matched) {
            enriched.push(item);
            continue;
          }
          const alreadyRich =
            typeof item.moveAccuracy === 'number' &&
            typeof item.expectedPointsAfter === 'number' &&
            Boolean(item.reason) &&
            Boolean(item.bestMoveSan) &&
            Boolean(item.commentary) &&
            (item.pvSan?.length ?? 0) > 0;
          if (alreadyRich && !forceRegrade) {
            enriched.push(item);
            state = nextState;
            continue;
          }
          const q = await engineAnalyzeCustomMove(state, matched, Math.max(120, reviewMovetimeMs), variant);
          enriched.push({
            ...item,
            from: `${String.fromCharCode(97 + matched.fromCol)}${height - matched.fromRow}`,
            to: `${String.fromCharCode(97 + matched.toCol)}${height - matched.toRow}`,
            classification: q.classification,
            evalBefore: q.evalBefore,
            evalAfter: q.evalAfter,
            expectedPointsBefore: q.expectedPointsBefore,
            expectedPointsAfter: q.expectedPointsAfter,
            epl: q.epl,
            legalMoveCount: q.legalMoveCount,
            reason: q.reason,
            moveAccuracy: q.moveAccuracy,
            bestMoveSan: q.bestMoveSan,
            bestMoveFrom: q.bestMoveFrom,
            bestMoveTo: q.bestMoveTo,
            pvSan: q.pvSan,
            commentary: q.commentary
          });
          state = nextState;
        }
        return enriched;
      } catch {
        // fall back to built-in iterative-deepening worker
      }
    }

    return request<MoveAnalysis[]>('analysis', {
      op: 'customCompletedGame',
      moves,
      variant,
      startCustomConfig: startCfg,
      budgetMs: Math.max(100, reviewMovetimeMs)
    });
  }

  // 2. 8x8 variants (Crazyhouse, KotH, Three-Check, Atomic, Horde, Antichess, Racing Kings, Chess960) & Standard
  const defStartFen = startFen || CHESS_VARIANTS.find(v => v.id === variant)?.startFen;
  const startBoard = loadChessLenient(defStartFen);
  const engineOpts: EngineOptions = { variant, allowStockfish: true };
  const useFairy = Boolean(resolveFairyConfig(engineOpts));
  const useSf19 = canUseStockfish19(startBoard, engineOpts);

  if (useFairy || useSf19) {
    try {
      const enriched: MoveAnalysis[] = [];
      let replaySnap = replayVariantHistory(defStartFen, variant, moves, 0);
      const sanPrefix: string[] = [];

      for (let i = 0; i < moves.length; i++) {
        if (shouldCancel?.()) return enriched;
        const item = moves[i];
        sanPrefix.push(item.san);
        const isBookMove = !defStartFen && variant === 'standard' && isSanSequenceInOpeningBook(sanPrefix);
        const prevEnriched = i > 0 ? enriched[i - 1] : undefined;
        const oppBlundered = Boolean(
          prevEnriched && (prevEnriched.classification === 'blunder' || prevEnriched.classification === 'mistake')
        );

        const fenBefore = replaySnap.chess.fen();
        const optsAtPly: EngineOptions = {
          variant,
          allowStockfish: true,
          pockets: replaySnap.pockets,
          whiteChecks: replaySnap.whiteChecks,
          blackChecks: replaySnap.blackChecks,
          isBookMove,
          missedOpportunityForMover: oppBlundered && (prevEnriched?.epl ?? 0) >= 0.25 ? true : undefined
        };
        const isDrop = isCrazyhouseDropNotation(item.san);
        const dropInfo = isDrop ? parseCrazyhouseDropNotation(item.san) : null;
        const moveInput: MoveInput = dropInfo
          ? { from: dropInfo.piece.toUpperCase(), to: dropInfo.to }
          : { from: item.from, to: item.to, promotion: item.promotion };

        const alreadyRich =
          typeof item.moveAccuracy === 'number' &&
          typeof item.expectedPointsAfter === 'number' &&
          Boolean(item.reason) &&
          Boolean(item.bestMoveSan) &&
          Boolean(item.commentary) &&
          (item.pvSan?.length ?? 0) > 0;

        if (alreadyRich && !forceRegrade) {
          enriched.push(item);
        } else {
          const q = await uciGradeMove(
            fenBefore,
            moveInput,
            i,
            Math.max(LIVE_GRADE_MS, reviewMovetimeMs),
            optsAtPly,
            isDrop ? item.san : undefined
          );
          enriched.push({
            ...item,
            classification: q.classification,
            evalBefore: q.evalBefore,
            evalAfter: q.evalAfter,
            expectedPointsBefore: q.expectedPointsBefore,
            expectedPointsAfter: q.expectedPointsAfter,
            epl: q.epl,
            legalMoveCount: q.legalMoveCount,
            isBookMove: q.isBookMove,
            reason: q.reason,
            moveAccuracy: q.moveAccuracy,
            bestMoveSan: q.bestMoveSan,
            bestMoveFrom: q.bestMoveFrom,
            bestMoveTo: q.bestMoveTo,
            pvSan: q.pvSan,
            commentary: q.commentary
          });
        }

        replaySnap = replayVariantHistory(defStartFen, variant, moves, i + 1);
      }
      return enriched;
    } catch {
      // fall through to the built-in engine
    }
  }

  return request('analysis', { op: 'completedGame', moves, startFen: defStartFen, variant });
}
