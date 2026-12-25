import { ChessRulesAdapter } from '../rules/chessRulesAdapter';
import { verifySha256 } from '../security/archiveGuards';
import { SubsystemStore, studioSubsystemStore } from '../types/subsystem';

/**
 * Clean-room Maia-3 79M ONNX HumanModelAdapter:
 * - Lazy on-demand load with explicit RAM guard (never silent mock/random fallback)
 * - Execution provider selection: webgpu | directml | nnapi | wasm | cpu
 * - 18×8×8 Float32 board-to-tensor encoder
 * - Strict legal-move masking through ChessRulesAdapter before returning policy/WDL
 * - Explicitly labeled as human-style move prediction (WDL head), distinct from Stockfish search
 */

export type OnnxExecutionProvider = 'webgpu' | 'directml' | 'nnapi' | 'wasm' | 'cpu';

export const MAIA3_MIN_RECOMMENDED_RAM_GB = 2.0;
export const MAIA3_ELO_BANDS = [1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000] as const;
export type MaiaEloBand = (typeof MAIA3_ELO_BANDS)[number];

export interface MaiaPredictionCandidate {
  uci: string;
  san: string;
  humanProbability: number;
}

export interface MaiaWdlPrediction {
  win: number;
  draw: number;
  loss: number;
}

export interface MaiaInferenceResult {
  sourceLabel: 'Maia-3 79M Human Prediction (WDL)';
  eloSelf: MaiaEloBand;
  eloOpponent: MaiaEloBand;
  temperature: number;
  executionProvider: OnnxExecutionProvider;
  candidates: MaiaPredictionCandidate[];
  wdl: MaiaWdlPrediction;
}

export interface OnnxSessionRunner {
  provider: OnnxExecutionProvider;
  run(
    inputPlanes: Float32Array,
    eloSelf: MaiaEloBand,
    eloOpponent: MaiaEloBand
  ): Promise<{ logits: Float32Array; moveKeys: readonly string[]; wdl: MaiaWdlPrediction }>;
  dispose(): void;
}

const PIECE_PLANES: Record<string, number> = {
  P: 0,
  N: 1,
  B: 2,
  R: 3,
  Q: 4,
  K: 5,
  p: 6,
  n: 7,
  b: 8,
  r: 9,
  q: 10,
  k: 11
};

/**
 * Encode a standard chess FEN into 18×8×8 (1,152) Float32 planes:
 * 0–5 White pieces, 6–11 Black pieces, 12 side to move,
 * 13–16 castling rights (K/Q/k/q), 17 en-passant target square.
 */
export function encodeFenToTensorPlanes(fen: string): Float32Array {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 4) throw new Error('Invalid FEN for Maia-3 tensor encoding');

  const planes = new Float32Array(18 * 64);
  const ranks = parts[0].split('/');
  if (ranks.length !== 8) throw new Error('Maia-3 requires an 8×8 chess board FEN');

  for (let r = 0; r < 8; r += 1) {
    let file = 0;
    for (const ch of ranks[r]) {
      if (ch >= '1' && ch <= '8') {
        file += Number(ch);
      } else {
        const plane = PIECE_PLANES[ch];
        if (plane === undefined) {
          throw new Error(`Unsupported piece symbol "${ch}" for Maia-3 tensor`);
        }
        const sqIndex = (7 - r) * 8 + file;
        planes[plane * 64 + sqIndex] = 1.0;
        file += 1;
      }
    }
    if (file !== 8) throw new Error(`Malformed rank width in FEN row ${r}`);
  }

  if (parts[1] === 'w') {
    planes.fill(1.0, 12 * 64, 13 * 64);
  }
  const castling = parts[2];
  if (castling.includes('K')) planes.fill(1.0, 13 * 64, 14 * 64);
  if (castling.includes('Q')) planes.fill(1.0, 14 * 64, 15 * 64);
  if (castling.includes('k')) planes.fill(1.0, 15 * 64, 16 * 64);
  if (castling.includes('q')) planes.fill(1.0, 16 * 64, 17 * 64);

  if (parts[3] !== '-' && /^[a-h][36]$/.test(parts[3])) {
    const f = parts[3].charCodeAt(0) - 97;
    const rankNum = Number(parts[3][1]) - 1;
    planes[17 * 64 + rankNum * 8 + f] = 1.0;
  }

  return planes;
}

/**
 * Strictly mask ONNX policy logits against legal moves from ChessRulesAdapter,
 * then apply numerically stable temperature-scaled softmax.
 */
export function maskAndCalibratePolicy(
  fen: string,
  moveKeys: readonly string[],
  logits: ArrayLike<number>,
  temperature = 1.0
): MaiaPredictionCandidate[] {
  const rules = new ChessRulesAdapter(fen);
  const legalMap = new Map(rules.listLegalMoves().map(m => [m.uci, m.san]));
  const safeTemp = Math.max(0.15, Math.min(3.0, Number.isFinite(temperature) ? temperature : 1.0));

  const legalItems: Array<{ uci: string; san: string; scaled: number }> = [];
  for (let i = 0; i < moveKeys.length && i < logits.length; i += 1) {
    const uci = moveKeys[i].trim().toLowerCase();
    const san = legalMap.get(uci);
    if (!san) continue;
    const rawLogit = Number(logits[i]);
    if (!Number.isFinite(rawLogit)) continue;
    legalItems.push({ uci, san, scaled: rawLogit / safeTemp });
  }

  if (legalItems.length === 0) return [];

  const maxLogit = Math.max(...legalItems.map(x => x.scaled));
  const exps = legalItems.map(x => Math.exp(x.scaled - maxLogit));
  const sum = exps.reduce((a, b) => a + b, 0);

  return legalItems
    .map((item, idx) => ({
      uci: item.uci,
      san: item.san,
      humanProbability: sum > 0 ? exps[idx] / sum : 0
    }))
    .sort((a, b) => b.humanProbability - a.humanProbability);
}

export function selectExecutionProvider(capabilities: {
  platform: 'web' | 'windows' | 'android';
  hasWebGpu?: boolean;
  hasDirectMl?: boolean;
  hasNnapi?: boolean;
}): OnnxExecutionProvider {
  if (capabilities.platform === 'windows' && capabilities.hasDirectMl) return 'directml';
  if (capabilities.platform === 'android' && capabilities.hasNnapi) return 'nnapi';
  if (capabilities.platform === 'web' && capabilities.hasWebGpu) return 'webgpu';
  return capabilities.platform === 'web' ? 'wasm' : 'cpu';
}

export class HumanModelAdapter {
  private readonly store: SubsystemStore;
  private runner: OnnxSessionRunner | null = null;
  private loadFn: ((onProgress: (pct: number) => void) => Promise<OnnxSessionRunner>) | null;

  constructor(options: {
    store?: SubsystemStore;
    loadRunner?: (onProgress: (pct: number) => void) => Promise<OnnxSessionRunner>;
  } = {}) {
    this.store = options.store ?? studioSubsystemStore;
    this.loadFn = options.loadRunner ?? null;
  }

  async loadOnDemand(options: {
    deviceMemoryGb?: number | null;
    expectedSha256?: string;
    modelBytes?: Uint8Array;
  } = {}): Promise<void> {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
    const memGb = options.deviceMemoryGb ?? (typeof nav?.deviceMemory === 'number' ? nav.deviceMemory : null);

    if (memGb !== null && memGb < MAIA3_MIN_RECOMMENDED_RAM_GB) {
      const msg = `Detected ~${memGb} GB RAM (< ${MAIA3_MIN_RECOMMENDED_RAM_GB} GB required for Maia-3 79M).`;
      this.store.update('humanModel', {
        state: 'DEGRADED',
        mode: 'ram_guard_blocked',
        reason: msg,
        progress: null,
        error: {
          code: 'INSUFFICIENT_RAM',
          message: msg,
          retryable: true,
          hint: 'Close other apps/tabs or use Stockfish 19 sparring instead (no silent random fallback).'
        }
      });
      throw new Error(msg);
    }

    if (options.expectedSha256 && options.modelBytes) {
      const check = await verifySha256(options.modelBytes, options.expectedSha256);
      if (!check.ok) {
        const msg = check.error || 'Maia-3 SHA-256 verification failed.';
        this.store.update('humanModel', {
          state: 'ERROR',
          mode: 'checksum_failed',
          reason: msg,
          progress: null,
          error: {
            code: 'CHECKSUM_MISMATCH',
            message: msg,
            retryable: true
          }
        });
        throw new Error(msg);
      }
    }

    if (!this.loadFn) {
      const msg = 'maia3-79m.onnx (~316 MB, AGPL-3.0) is not staged locally.';
      this.store.update('humanModel', {
        state: 'DEGRADED',
        mode: 'asset_missing',
        reason: msg,
        progress: null,
        error: {
          code: 'MODEL_ASSET_MISSING',
          message: msg,
          retryable: true,
          hint: 'Stage maia3-79m.onnx using scripts/stage-maxed-assets.sh or .ps1.'
        }
      });
      throw new Error(msg);
    }

    this.store.update('humanModel', {
      state: 'LOADING',
      mode: 'loading_onnx',
      reason: 'Loading Maia-3 79M ONNX session on demand…',
      progress: 0,
      error: null
    });

    try {
      const runner = await this.loadFn(pct => {
        this.store.update('humanModel', {
          progress: Math.max(0, Math.min(100, Math.round(pct)))
        });
      });
      this.runner = runner;
      this.store.update('humanModel', {
        state: 'READY',
        mode: `onnx_${runner.provider}`,
        reason: `Maia-3 79M ready via ${runner.provider.toUpperCase()} execution provider.`,
        progress: 100,
        error: null,
        meta: { executionProvider: runner.provider, license: 'AGPL-3.0' }
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.store.update('humanModel', {
        state: 'ERROR',
        mode: 'load_failed',
        reason: msg,
        progress: null,
        error: {
          code: 'ONNX_LOAD_FAILED',
          message: msg,
          retryable: true,
          hint: 'Retry loading or check available device memory.'
        }
      });
      throw err instanceof Error ? err : new Error(msg);
    }
  }

  async predict(
    fen: string,
    eloSelf: MaiaEloBand,
    eloOpponent: MaiaEloBand,
    temperature = 1.0
  ): Promise<MaiaInferenceResult> {
    if (!this.runner) {
      throw new Error('Maia-3 79M is not loaded. Call loadOnDemand() first (zero silent fallback).');
    }
    const planes = encodeFenToTensorPlanes(fen);
    const raw = await this.runner.run(planes, eloSelf, eloOpponent);
    const candidates = maskAndCalibratePolicy(fen, raw.moveKeys, raw.logits, temperature);
    if (candidates.length === 0) {
      throw new Error('Maia-3 returned zero legal moves after strict legality masking.');
    }
    return {
      sourceLabel: 'Maia-3 79M Human Prediction (WDL)',
      eloSelf,
      eloOpponent,
      temperature,
      executionProvider: this.runner.provider,
      candidates,
      wdl: raw.wdl
    };
  }

  dispose(): void {
    this.runner?.dispose();
    this.runner = null;
    this.store.update('humanModel', {
      state: 'UNINITIALIZED',
      mode: 'disposed',
      reason: 'Maia-3 ONNX session released.',
      progress: null
    });
  }
}
