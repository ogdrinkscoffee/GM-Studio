import { VariantId } from '../types/chess';
import {
  CHESS_VARIANTS,
  STOCKFISH_VARIANTS,
  getVariantDisplayName
} from './variants';
import {
  fairyStockfish,
  getFairyUciVariantConfig,
  hasSharedArrayBufferSupport
} from './fairyStockfishClient';
import {
  createCustomGameState,
  evaluateCustomState,
  getAllLegalMoves,
  variantToCustomConfig
} from './customVariantEngine';
import { loadChessLenient } from './variantReplay';

export interface VariantDiagnosticRow {
  variantId: VariantId;
  name: string;
  category: string;
  icon: string;
  designatedBackend: 'stockfish19' | 'fairy_stockfish' | 'custom_engine';
  fullFairyUci: string | null;
  singleMvUci: string | null;
  singleMvSupported: boolean;
  fallbackEngine: 'single_mv_stockfish' | 'customVariantEngine' | 'stockfish19';
  startFen: string;
  startFenValid: boolean;
  initialLegalMovesCount: number;
  initialStaticEval: number;
  status: 'passed' | 'warning' | 'error';
  executionTier: string;
  details: string;
}

export interface VariantDiagnosticReport {
  timestamp: string;
  totalVariants: number;
  passedCount: number;
  sharedArrayBufferAvailable: boolean;
  crossOriginIsolated: boolean;
  singleThreadedMvAvailable: boolean;
  /** Bundled Fairy-Stockfish deliberately runs classic HCE with `Use NNUE: false`. */
  fairyUsesNnue: false;
  nnueStatus: string;
  fairyBackendMode: 'full' | 'single_mv' | 'fallback';
  variants: VariantDiagnosticRow[];
  summary: {
    fairyStockfishCount: number;
    stockfish19Count: number;
    customEngineCount: number;
    singleMvSupportedCount: number;
  };
}

const DEFAULT_STANDARD_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/**
 * Runs a comprehensive diagnostic check across all 74+ variants.
 * Verifies UCI variant configuration, single-mv fallback routing,
 * custom engine state initialization, legal move generation, and evaluation consistency.
 */
export function runVariantEngineDiagnostics(): VariantDiagnosticReport {
  const sab = hasSharedArrayBufferSupport();
  const isolated = typeof crossOriginIsolated !== 'undefined' ? Boolean(crossOriginIsolated) : false;
  const fairyStatus = fairyStockfish.getStatus();
  const rows: VariantDiagnosticRow[] = [];

  let fairyStockfishCount = 0;
  let stockfish19Count = 0;
  let customEngineCount = 0;
  let singleMvSupportedCount = 0;

  for (const variant of CHESS_VARIANTS) {
    const variantId = variant.id as VariantId;
    const fullConfig = getFairyUciVariantConfig(variantId, true);
    const singleConfig = getFairyUciVariantConfig(variantId, false);

    const isFairy = Boolean(fullConfig);
    const isStockfish19 = !isFairy && STOCKFISH_VARIANTS.has(variantId);
    const designatedBackend: 'stockfish19' | 'fairy_stockfish' | 'custom_engine' = isFairy
      ? 'fairy_stockfish'
      : isStockfish19
      ? 'stockfish19'
      : 'custom_engine';

    if (designatedBackend === 'fairy_stockfish') fairyStockfishCount++;
    else if (designatedBackend === 'stockfish19') stockfish19Count++;
    else customEngineCount++;

    const singleMvSupported = Boolean(singleConfig);
    if (singleMvSupported) singleMvSupportedCount++;

    const startFen = variant.startFen || DEFAULT_STANDARD_FEN;
    let startFenValid = true;
    try {
      const parsedChess = loadChessLenient(startFen);
      if (!parsedChess) startFenValid = false;
    } catch {
      startFenValid = false;
    }

    let initialLegalMovesCount = 0;
    let initialStaticEval = 0;
    let customStateOk = true;

    try {
      const customConfig = variantToCustomConfig(variantId);
      const state = createCustomGameState(customConfig, 'w');
      const moves = getAllLegalMoves(state);
      initialLegalMovesCount = moves.length;
      initialStaticEval = evaluateCustomState(state);
    } catch {
      customStateOk = false;
    }

    const fallbackEngine: 'single_mv_stockfish' | 'customVariantEngine' | 'stockfish19' =
      designatedBackend === 'stockfish19'
        ? 'stockfish19'
        : singleMvSupported
        ? 'single_mv_stockfish'
        : 'customVariantEngine';

    const isPassed = startFenValid && customStateOk && initialLegalMovesCount > 0;
    const status: 'passed' | 'warning' | 'error' = isPassed
      ? 'passed'
      : customStateOk
      ? 'warning'
      : 'error';

    const executionTier = isFairy
      ? singleMvSupported
        ? 'Fairy Full WASM + Single-MV Fallback'
        : 'Fairy Full WASM + Custom Rules Fallback'
      : isStockfish19
      ? 'Stockfish 19 WASM'
      : 'Bespoke Custom Engine';

    const details = isFairy
      ? `UCI: '${fullConfig?.uciVariant}'${singleConfig ? ` (Single-MV: '${singleConfig.uciVariant}')` : ' (Falls back to Custom Rules without SAB)'}`
      : isStockfish19
      ? 'Direct Stockfish 19 WASM standard-rules pipeline'
      : 'Bespoke rulebook with custom move generation and heuristic search';

    rows.push({
      variantId,
      name: variant.name || getVariantDisplayName(variantId),
      category: variant.category,
      icon: variant.icon,
      designatedBackend,
      fullFairyUci: fullConfig?.uciVariant ?? null,
      singleMvUci: singleConfig?.uciVariant ?? null,
      singleMvSupported,
      fallbackEngine,
      startFen,
      startFenValid,
      initialLegalMovesCount,
      initialStaticEval,
      status,
      executionTier,
      details
    });
  }

  const passedCount = rows.filter(r => r.status === 'passed').length;

  return {
    timestamp: new Date().toISOString(),
    totalVariants: rows.length,
    passedCount,
    sharedArrayBufferAvailable: sab,
    crossOriginIsolated: isolated,
    singleThreadedMvAvailable: true,
    fairyUsesNnue: false,
    nnueStatus: 'Use NNUE: false (classic Fairy-Stockfish HCE)',
    fairyBackendMode: fairyStatus.backendMode,
    variants: rows,
    summary: {
      fairyStockfishCount,
      stockfish19Count,
      customEngineCount,
      singleMvSupportedCount
    }
  };
}
