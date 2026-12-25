import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Cpu,
  RefreshCw,
  XCircle
} from 'lucide-react';
import {
  MAIA3_ELO_BANDS,
  MAIA3_MIN_RECOMMENDED_RAM_GB,
  MaiaEloBand,
  MaiaInferenceResult
} from '../core/human-ai/humanModelAdapter';
import { SubsystemSnapshot, studioSubsystemStore } from '../core/types/subsystem';
import { useAppTheme } from '../context/ThemeContext';
import { DlcPackBanner } from './DlcPackBanner';
import {
  InlineRefreshHairline,
  SyncRegion,
  useSubsystemLoadingState
} from './ui/Skeleton';

export interface StockfishLineSummary {
  multiPv: number;
  scoreLabel: string;
  depth: number;
  nps: number;
  pvSan: string;
}

interface EngineVsMaiaPanelProps {
  /** Objective Stockfish 19 search lines (up to MultiPV 5). */
  stockfishLines?: StockfishLineSummary[];
  /** Default MultiPV clamped to [1, 5]. */
  multiPv?: number;
  onMultiPvChange?: (value: number) => void;
  /** Optional real Maia-3 79M inference result from HumanModelAdapter. */
  maiaResult?: MaiaInferenceResult | null;
  onLoadMaia?: (eloSelf: MaiaEloBand, eloOpponent: MaiaEloBand, temperature: number) => void | Promise<void>;
  onOpenDiagnostics?: () => void;
}

function clampMultiPv(value: number): number {
  if (!Number.isFinite(value)) return 3;
  return Math.max(1, Math.min(5, Math.round(value)));
}

function formatNps(nps: number): string {
  if (nps >= 1_000_000) return `${(nps / 1_000_000).toFixed(2)}M`;
  if (nps >= 1_000) return `${Math.round(nps / 1_000)}k`;
  return String(Math.round(nps));
}

export const EngineVsMaiaPanel: React.FC<EngineVsMaiaPanelProps> = ({
  stockfishLines = [],
  multiPv = 3,
  onMultiPvChange,
  maiaResult = null,
  onLoadMaia,
  onOpenDiagnostics
}) => {
  const { theme } = useAppTheme();
  const [eloSelf, setEloSelf] = useState<MaiaEloBand>(1600);
  const [eloOpponent, setEloOpponent] = useState<MaiaEloBand>(1600);
  const [temperature, setTemperature] = useState<number>(1.0);
  const [loadingMaia, setLoadingMaia] = useState(false);
  const [engineSnap, setEngineSnap] = useState<SubsystemSnapshot>(() =>
    studioSubsystemStore.getSnapshot('engine')
  );
  const [maiaSnap, setMaiaSnap] = useState<SubsystemSnapshot>(() =>
    studioSubsystemStore.getSnapshot('humanModel')
  );

  useEffect(() => {
    return studioSubsystemStore.subscribe((all) => {
      setEngineSnap(all.engine);
      setMaiaSnap(all.humanModel);
    });
  }, []);

  const engineSync = useSubsystemLoadingState({
    state: engineSnap.state,
    hasCachedData: stockfishLines.length > 0,
    delayMs: 120,
    label: 'Stockfish 19 search'
  });

  const maiaSync = useSubsystemLoadingState({
    state: loadingMaia ? 'LOADING' : maiaSnap.state,
    isLoading: loadingMaia,
    hasCachedData: Boolean(maiaResult),
    delayMs: 120,
    label: 'Maia-3 79M neural prediction'
  });

  const clampedMultiPv = clampMultiPv(multiPv);
  const visibleLines = stockfishLines.slice(0, clampedMultiPv);

  const handleLoadClick = async () => {
    if (!onLoadMaia) return;
    setLoadingMaia(true);
    try {
      await onLoadMaia(eloSelf, eloOpponent, temperature);
    } finally {
      setLoadingMaia(false);
    }
  };

  const renderStateTag = (snap: SubsystemSnapshot) => {
    const isOk = snap.state === 'READY';
    const isErr = snap.state === 'ERROR';
    const color = isOk ? '#6ee7b7' : isErr ? '#fca5a5' : '#fcd34d';
    const Icon = isOk ? CheckCircle2 : isErr ? XCircle : AlertTriangle;
    return (
      <span
        className="inline-flex items-center gap-1 font-mono text-[10px] font-bold tracking-wide"
        style={{ color }}
      >
        <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{snap.state}</span>
      </span>
    );
  };

  return (
    <section
      aria-label="Stockfish 19 Search versus Maia-3 79M Human Prediction"
      className="grid grid-cols-1 md:grid-cols-2 gap-3"
    >
      {/* Objective Stockfish 19 Card */}
      <SyncRegion
        isBusy={engineSync.isBusy}
        liveMessage={engineSync.ariaLiveMessage}
        label="Stockfish 19 evaluation"
        className="rounded-[14px] border p-4 flex flex-col gap-3 min-h-[240px]"
        style={{
          backgroundColor: theme.cardHex || '#201F1C',
          borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)',
          color: theme.textPrimary || '#E6E4DF'
        }}
      >
        <InlineRefreshHairline active={engineSync.isBusy} reserveSpace label="Searching engine lines" />
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Cpu className="w-4 h-4 shrink-0" style={{ color: theme.accentHex || '#4E78C9' }} aria-hidden="true" />
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold leading-tight">
                Stockfish 19 Search
              </h3>
              <p className="text-[11px]" style={{ color: theme.textMutedHex || '#6E6B64' }}>
                Objective centipawn &amp; mate evaluation
              </p>
            </div>
          </div>
          {renderStateTag(engineSnap)}
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <label htmlFor="sf19-multipv-select" style={{ color: theme.textSecondary || '#9E9B93' }}>
            MultiPV Lines (max 5)
          </label>
          <select
            id="sf19-multipv-select"
            value={clampedMultiPv}
            onChange={(e) => onMultiPvChange?.(clampMultiPv(Number(e.target.value)))}
            className="px-2 py-1 rounded border font-mono tabular-nums text-[11px] focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: theme.cardSecondaryHex || '#262522',
              borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)',
              color: theme.textPrimary || '#E6E4DF'
            }}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>

        {visibleLines.length === 0 ? (
          <div
            className="p-3 rounded-lg border text-xs space-y-1.5"
            style={{
              backgroundColor: theme.cardSecondaryHex || '#262522',
              borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)',
              color: theme.textSecondary || '#9E9B93'
            }}
          >
            <p>{engineSnap.reason}</p>
            {onOpenDiagnostics && (
              <button
                type="button"
                onClick={onOpenDiagnostics}
                className="underline font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ color: theme.accentHex || '#4E78C9' }}
              >
                Inspect engine diagnostics
              </button>
            )}
          </div>
        ) : (
          <ol className="space-y-1.5">
            {visibleLines.map((line) => (
              <li
                key={line.multiPv}
                className="px-2.5 py-2 rounded-lg border flex items-baseline justify-between gap-3 text-xs"
                style={{
                  backgroundColor: theme.cardSecondaryHex || '#262522',
                  borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)'
                }}
              >
                <div className="min-w-0 truncate font-mono text-[11px]">
                  <span style={{ color: theme.textMutedHex || '#6E6B64' }}>#{line.multiPv} </span>
                  <span>{line.pvSan}</span>
                </div>
                <div className="shrink-0 font-mono tabular-nums text-[11px] flex items-center gap-2">
                  <span className="font-bold">{line.scoreLabel}</span>
                  <span style={{ color: theme.textMutedHex || '#6E6B64' }}>
                    d{line.depth} · {formatNps(line.nps)} nps
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </SyncRegion>

      {/* Distinct Maia-3 79M Human Prediction Card */}
      <SyncRegion
        isBusy={maiaSync.isBusy}
        liveMessage={maiaSync.ariaLiveMessage}
        label="Maia-3 79M human prediction"
        className="rounded-[14px] border p-4 flex flex-col gap-3 min-h-[240px]"
        style={{
          backgroundColor: theme.cardHex || '#201F1C',
          borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)',
          color: theme.textPrimary || '#E6E4DF'
        }}
      >
        <InlineRefreshHairline active={maiaSync.isBusy} reserveSpace label="Loading Maia-3 79M" />
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Brain className="w-4 h-4 shrink-0" style={{ color: '#fcd34d' }} aria-hidden="true" />
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold leading-tight">
                Maia-3 79M Human Prediction (WDL)
              </h3>
              <p className="text-[11px]" style={{ color: theme.textMutedHex || '#6E6B64' }}>
                Human move likelihood by Elo band — not engine truth
              </p>
            </div>
          </div>
          {renderStateTag(maiaSnap)}
        </div>

        <div className="grid grid-cols-3 gap-2 text-[11px]">
          <label className="flex flex-col gap-1">
            <span style={{ color: theme.textMutedHex || '#6E6B64' }}>Player Elo</span>
            <select
              value={eloSelf}
              onChange={(e) => setEloSelf(Number(e.target.value) as MaiaEloBand)}
              className="px-2 py-1 rounded border font-mono tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: theme.cardSecondaryHex || '#262522',
                borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)',
                color: theme.textPrimary || '#E6E4DF'
              }}
            >
              {MAIA3_ELO_BANDS.map((elo) => (
                <option key={elo} value={elo}>
                  {elo}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span style={{ color: theme.textMutedHex || '#6E6B64' }}>Opp Elo</span>
            <select
              value={eloOpponent}
              onChange={(e) => setEloOpponent(Number(e.target.value) as MaiaEloBand)}
              className="px-2 py-1 rounded border font-mono tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: theme.cardSecondaryHex || '#262522',
                borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)',
                color: theme.textPrimary || '#E6E4DF'
              }}
            >
              {MAIA3_ELO_BANDS.map((elo) => (
                <option key={elo} value={elo}>
                  {elo}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span style={{ color: theme.textMutedHex || '#6E6B64' }}>Temp</span>
            <input
              type="number"
              min={0.1}
              max={2.0}
              step={0.1}
              value={temperature}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v)) setTemperature(Math.max(0.1, Math.min(2.0, v)));
              }}
              className="px-2 py-1 rounded border font-mono tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: theme.cardSecondaryHex || '#262522',
                borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)',
                color: theme.textPrimary || '#E6E4DF'
              }}
            />
          </label>
        </div>

        {maiaResult ? (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-1.5 font-mono tabular-nums text-[11px] text-center">
              <div
                className="py-1.5 rounded border"
                style={{
                  backgroundColor: theme.cardSecondaryHex || '#262522',
                  borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)'
                }}
              >
                W {(maiaResult.wdl.win * 100).toFixed(1)}%
              </div>
              <div
                className="py-1.5 rounded border"
                style={{
                  backgroundColor: theme.cardSecondaryHex || '#262522',
                  borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)'
                }}
              >
                D {(maiaResult.wdl.draw * 100).toFixed(1)}%
              </div>
              <div
                className="py-1.5 rounded border"
                style={{
                  backgroundColor: theme.cardSecondaryHex || '#262522',
                  borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)'
                }}
              >
                L {(maiaResult.wdl.loss * 100).toFixed(1)}%
              </div>
            </div>
            <ul className="space-y-1">
              {maiaResult.candidates.slice(0, 5).map((cand) => (
                <li
                  key={cand.uci}
                  className="px-2.5 py-1.5 rounded border flex items-center justify-between text-xs font-mono tabular-nums"
                  style={{
                    backgroundColor: theme.cardSecondaryHex || '#262522',
                    borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)'
                  }}
                >
                  <span className="font-semibold">{cand.san}</span>
                  <span style={{ color: theme.textSecondary || '#9E9B93' }}>
                    {(cand.humanProbability * 100).toFixed(1)}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div
            className="p-3 rounded-lg border text-xs space-y-2"
            style={{
              backgroundColor: theme.cardSecondaryHex || '#262522',
              borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)',
              color: theme.textSecondary || '#9E9B93'
            }}
          >
            <DlcPackBanner packId="maia3_79m" compact />
            <p>{maiaSnap.reason}</p>
            <p className="text-[11px]" style={{ color: theme.textMutedHex || '#6E6B64' }}>
              Lazy load requires &ge; {MAIA3_MIN_RECOMMENDED_RAM_GB.toFixed(1)} GB RAM and staged maia3-79m.onnx (~316 MB).
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {onLoadMaia && (
                <button
                  type="button"
                  onClick={() => void handleLoadClick()}
                  disabled={loadingMaia}
                  className="px-2.5 py-1 rounded border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{
                    backgroundColor: theme.cardHex || '#201F1C',
                    borderColor: theme.accentHex || '#4E78C9',
                    color: theme.textPrimary || '#E6E4DF'
                  }}
                >
                  <RefreshCw
                    className={`w-3 h-3 ${loadingMaia ? 'motion-safe:animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{loadingMaia ? 'Loading…' : 'Load Maia-3 79M'}</span>
                </button>
              )}
              {onOpenDiagnostics && (
                <button
                  type="button"
                  onClick={onOpenDiagnostics}
                  className="underline text-[11px] font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{ color: theme.accentHex || '#4E78C9' }}
                >
                  View asset slot status
                </button>
              )}
            </div>
          </div>
        )}
      </SyncRegion>
    </section>
  );
};
