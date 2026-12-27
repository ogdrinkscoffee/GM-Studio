import React, { useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  AlertTriangle,
  BarChart2,
  Check,
  ChevronRight,
  Cpu,
  FileUp,
  Layers,
  Play,
  ShieldAlert,
  Square as StopIcon
} from 'lucide-react';
import { Skeleton } from './ui/Skeleton';
import { GameHistoryItem, MoveAnalysis } from '../types/chess';
import { useAppTheme } from '../context/ThemeContext';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { auditSavedGamesSequentially } from '../engine/batchAudit';
import { extractBlunderDrills } from '../engine/blunderBuster';
import { ensureSrsCardsSyncedFromMatches } from '../engine/spacedRepetition';
import { classifyBlunderMotif } from '../engine/scouting360';
import { detectOpening } from '../engine/openings';
import { getVariantDisplayName } from '../engine/variants';

interface BatchAnalyzerViewProps {
  matches: GameHistoryItem[];
  onUpdateMatch?: (updatedGame: GameHistoryItem) => void;
  onImportAnalyzedGames?: (newGames: GameHistoryItem[]) => void;
  onReviewGame: (game: GameHistoryItem) => void;
  onOpenBlunderBuster?: () => void;
}

function splitMultiPgn(raw: string): string[] {
  const cleaned = raw.trim();
  if (!cleaned) return [];
  const chunks = cleaned.split(/\n\s*\n(?=\[Event\s)/g).map(s => s.trim()).filter(Boolean);
  if (chunks.length > 1) return chunks;
  return [cleaned];
}

function parsePgnGame(pgnText: string, index: number): GameHistoryItem | null {
  try {
    const chess = new Chess();
    chess.loadPgn(pgnText);
    const headers = chess.header();
    const hist = chess.history({ verbose: true });
    if (hist.length === 0) return null;

    const resultRaw = headers.Result;
    const result: GameHistoryItem['result'] =
      resultRaw === '1-0' || resultRaw === '0-1' || resultRaw === '1/2-1/2' ? resultRaw : '1/2-1/2';

    const moves: MoveAnalysis[] = hist.map(h => ({
      san: h.san,
      from: h.from,
      to: h.to,
      promotion: h.promotion,
      classification: 'good',
      evalBefore: 0,
      evalAfter: 0
    }));

    return {
      id: `batch-${Date.now()}-${index}`,
      date: headers.Date?.replace(/\./g, '-') || new Date().toISOString().split('T')[0],
      variant: 'standard',
      playerColor: 'w',
      opponentName: headers.Black || headers.White || `PGN Game #${index + 1}`,
      opponentElo: Number(headers.BlackElo || headers.WhiteElo || 1500) || 1500,
      timeControl: (headers.TimeControl || 'Rapid 10 + 0').replace(/(\d+)\+(\d+)/g, '$1 + $2'),
      result,
      reason: result === '1/2-1/2' ? 'stalemate' : 'checkmate',
      movesCount: Math.ceil(hist.length / 2),
      pgn: chess.pgn(),
      analyzedMoves: moves
    };
  } catch {
    return null;
  }
}

/** Chessis-style Multi-Game Batch PGN Analyzer with Opening Mistake & Blunder Motif reports. */
export const BatchAnalyzerView: React.FC<BatchAnalyzerViewProps> = ({
  matches,
  onUpdateMatch,
  onImportAnalyzedGames,
  onReviewGame,
  onOpenBlunderBuster
}) => {
  const { theme } = useAppTheme();
  const viewRef = useSpatialView<HTMLDivElement>();

  const standardMatches = useMemo(
    () => matches.filter(m => (m.analyzedMoves && m.analyzedMoves.length > 0) || Boolean(m.pgn)),
    [matches]
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(() => standardMatches.slice(0, 4).map(m => m.id));
  const [pgnInput, setPgnInput] = useState('');
  const [pgnStatus, setPgnStatus] = useState<string | null>(null);
  const [depthMs, setDepthMs] = useState<number>(110);
  const [isRunning, setIsRunning] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const cancelRef = useRef(false);

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleParseBatchPgn = () => {
    const chunks = splitMultiPgn(pgnInput);
    const parsed = chunks
      .map((c, idx) => parsePgnGame(c, idx))
      .filter((g): g is GameHistoryItem => g !== null);

    if (parsed.length === 0) {
      setPgnStatus('Could not parse valid standard chess games from that PGN text.');
      return;
    }

    onImportAnalyzedGames?.(parsed);
    setSelectedIds(prev => [...parsed.map(g => g.id), ...prev]);
    setPgnInput('');
    setPgnStatus(`Loaded ${parsed.length} ${parsed.length === 1 ? 'game' : 'games'} into your batch queue.`);
  };

  const runBatchAnalysis = async () => {
    const queue = standardMatches.filter(m => selectedIds.includes(m.id));
    if (queue.length === 0 || isRunning) return;

    cancelRef.current = false;
    setIsRunning(true);
    setProgressText(`Starting batch evaluation across ${queue.length} games…`);

    const audited = await auditSavedGamesSequentially(queue, onUpdateMatch, {
      depthMs,
      isCancelled: () => cancelRef.current,
      onProgress: ({ currentIndex, totalCount, game }) => {
        setProgressText(`Analyzing game ${currentIndex + 1} of ${totalCount}: vs ${game.opponentName}…`);
      }
    });

    let addedCards = 0;
    if (!cancelRef.current && audited.length > 0) {
      addedCards = ensureSrsCardsSyncedFromMatches(audited).newlyAdded;
    }

    setIsRunning(false);
    setProgressText(
      cancelRef.current
        ? 'Batch analysis paused.'
        : addedCards > 0
        ? `Completed batch audit (${audited.length} games) · Added ${addedCards} SM-2 mistake drills.`
        : `Completed batch analysis for ${audited.length} games.`
    );
  };

  // Aggregate Chessis metrics over currently selected games
  const selectedGames = useMemo(
    () => standardMatches.filter(m => selectedIds.includes(m.id)),
    [standardMatches, selectedIds]
  );

  const batchMistakeDrillsCount = useMemo(
    () => extractBlunderDrills(selectedGames, { includeMistakes: true, minWinDropPct: 12 }).length,
    [selectedGames]
  );

  const summary = useMemo(() => {
    const accs: number[] = [];
    let blunders = 0;
    let mistakes = 0;
    let inaccuracies = 0;
    let brilliants = 0;
    const motifs = new Map<string, number>();
    const openings = new Map<
      string,
      { eco: string; name: string; count: number; accSum: number; firstMistakePly: number | null; firstMistakeSan: string | null }
    >();

    for (const g of selectedGames) {
      if (typeof g.playerAccuracy === 'number') accs.push(g.playerAccuracy);
      const moves = g.analyzedMoves ?? [];
      if (moves.length === 0) continue;

      const det = detectOpening(moves.slice(0, 14).map(m => m.san)) ?? { eco: 'A00', name: 'Irregular Line' };
      const opKey = `${det.eco}-${det.name}`;
      const op = openings.get(opKey) ?? {
        eco: det.eco,
        name: det.name,
        count: 0,
        accSum: 0,
        firstMistakePly: null,
        firstMistakeSan: null
      };
      op.count += 1;
      op.accSum += g.playerAccuracy ?? 80;

      moves.forEach((m, idx) => {
        const mine = (idx % 2 === 0) === (g.playerColor === 'w');
        if (!mine) return;
        if (m.classification === 'blunder') {
          blunders += 1;
          const motif = classifyBlunderMotif(m);
          motifs.set(motif, (motifs.get(motif) ?? 0) + 1);
        } else if (m.classification === 'mistake') {
          mistakes += 1;
          const motif = classifyBlunderMotif(m);
          motifs.set(motif, (motifs.get(motif) ?? 0) + 1);
        } else if (m.classification === 'inaccuracy') {
          inaccuracies += 1;
        } else if (m.classification === 'brilliant' || m.classification === 'great') {
          brilliants += 1;
        }

        if (
          idx < 16 &&
          (m.classification === 'mistake' || m.classification === 'blunder') &&
          (op.firstMistakePly === null || idx + 1 < op.firstMistakePly)
        ) {
          op.firstMistakePly = idx + 1;
          op.firstMistakeSan = m.san;
        }
      });

      openings.set(opKey, op);
    }

    const avgAcc = accs.length > 0 ? Number((accs.reduce((a, b) => a + b, 0) / accs.length).toFixed(1)) : 0;
    return {
      avgAcc,
      blunders,
      mistakes,
      inaccuracies,
      brilliants,
      motifs: [...motifs.entries()].map(([motif, count]) => ({ motif, count })).sort((a, b) => b.count - a.count),
      openings: [...openings.values()].sort((a, b) => b.count - a.count)
    };
  }, [selectedGames]);

  return (
    <div ref={viewRef} className="gm-stage flex flex-col gap-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Batch Queue & Multi-PGN Importer */}
        <section
          aria-label="Batch Game Queue"
          className="lg:col-span-5 rounded-xl p-5 flex flex-col gap-4"
          style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}
        >
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider" style={{ color: theme.accentHex }}>
              <Layers className="w-4 h-4" />
              <span>Chessis Batch Analyzer</span>
            </div>
            <h2 className="font-display text-lg font-bold mt-0.5" style={{ color: theme.textPrimary }}>
              Multi-Game PGN &amp; Repertoire Audit
            </h2>
            <p className="text-xs mt-0.5" style={{ color: theme.textMutedHex }}>
              Select saved games or paste multi-game PGNs to find opening errors and recurring blunder motifs.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs font-semibold" style={{ color: theme.textSecondary }}>
              <span>Depth budget</span>
              <select
                value={depthMs}
                onChange={e => setDepthMs(Number(e.target.value))}
                disabled={isRunning}
                className="px-2.5 py-1.5 rounded-lg border text-xs font-mono"
                style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }}
              >
                <option value={70}>Fast (70ms/ply)</option>
                <option value={110}>Balanced (110ms/ply)</option>
                <option value={220}>Deep (220ms/ply)</option>
              </select>
            </label>

            {isRunning ? (
              <button
                type="button"
                onClick={() => {
                  cancelRef.current = true;
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: '#f43f5e', color: '#ffffff' }}
              >
                <StopIcon className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={runBatchAnalysis}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition hover:opacity-90 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                <Play className="w-3.5 h-3.5" />
                <span>Analyze ({selectedIds.length})</span>
              </button>
            )}
          </div>

          {progressText && (
            <div
              role="status"
              aria-busy={isRunning}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-semibold"
              style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.accentHex }}
            >
              <div className="flex items-center gap-2 min-w-0">
                {isRunning && <Skeleton className="w-3.5 h-3.5 rounded-sm shrink-0" />}
                <span className="truncate">{progressText}</span>
              </div>
              {!isRunning && batchMistakeDrillsCount > 0 && onOpenBlunderBuster && (
                <button
                  type="button"
                  onClick={onOpenBlunderBuster}
                  className="text-[11px] font-bold hover:underline shrink-0 cursor-pointer whitespace-nowrap"
                  style={{ color: '#fb7185' }}
                >
                  Drill {batchMistakeDrillsCount} Mistakes →
                </button>
              )}
            </div>
          )}

          {/* Game Checkboxes */}
          <div className="max-h-60 overflow-y-auto flex flex-col gap-1.5">
            {standardMatches.map(g => {
              const checked = selectedIds.includes(g.id);
              return (
                <div
                  key={g.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs"
                  style={{
                    backgroundColor: checked ? `${theme.accentHex}12` : theme.cardSecondaryHex,
                    borderColor: checked ? `${theme.accentHex}55` : theme.cardBorderHex
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggleSelect(g.id)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <span
                      className="w-4 h-4 rounded-sm border flex items-center justify-center shrink-0"
                      style={{
                        borderColor: checked ? theme.accentHex : theme.cardBorderHex,
                        backgroundColor: checked ? theme.accentHex : 'transparent',
                        color: theme.accentTextHex
                      }}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold truncate" style={{ color: theme.textPrimary }}>
                        vs {g.opponentName} · {g.result}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                        {g.variant !== 'standard' ? `${getVariantDisplayName(g.variant)} · ` : ''}
                        {g.date} · {g.playerAccuracy ? `${g.playerAccuracy.toFixed(1)}%` : 'Unscanned'}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onReviewGame(g)}
                    className="text-[11px] font-bold hover:underline shrink-0 cursor-pointer whitespace-nowrap"
                    style={{ color: theme.accentHex }}
                  >
                    Review
                  </button>
                </div>
              );
            })}
          </div>

          {/* Multi-Game PGN Drop Box */}
          <div className="pt-3 border-t space-y-2" style={{ borderColor: theme.cardBorderHex }}>
            <label className="text-xs font-bold flex items-center gap-1.5" style={{ color: theme.textSecondary }}>
              <FileUp className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
              <span>Paste Multiple PGNs (Chess.com / Lichess Export)</span>
            </label>
            <textarea
              rows={3}
              value={pgnInput}
              onChange={e => setPgnInput(e.target.value)}
              placeholder="[Event &quot;Blitz&quot;]&#10;1. e4 e5 ...&#10;&#10;[Event &quot;Rapid&quot;]&#10;1. d4 d5 ..."
              className="w-full p-2.5 rounded-lg border text-[11px] font-mono focus:outline-none"
              style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }}
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px]" style={{ color: theme.textMutedHex }}>
                {pgnStatus || 'Separate multi-game files with [Event ...] headers'}
              </span>
              <button
                type="button"
                onClick={handleParseBatchPgn}
                className="px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer whitespace-nowrap"
                style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary, backgroundColor: theme.cardSecondaryHex }}
              >
                Add to Batch
              </button>
            </div>
          </div>
        </section>

        {/* Right: Aggregate Metrics, First Opening Mistakes & Blunder Motifs */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Batch Accuracy', val: `${summary.avgAcc}%`, color: theme.accentHex },
              { label: 'Brilliancies', val: String(summary.brilliants), color: '#10b981' },
              { label: 'Mistakes', val: String(summary.mistakes), color: '#f59e0b' },
              { label: 'Blunders', val: String(summary.blunders), color: '#f43f5e' }
            ].map(kpi => (
              <div
                key={kpi.label}
                className="rounded-xl p-4"
                style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}
              >
                <div className="text-[11px] font-semibold" style={{ color: theme.textMutedHex }}>
                  {kpi.label}
                </div>
                <div className="font-mono text-2xl font-extrabold tabular-nums mt-1" style={{ color: kpi.color }}>
                  {kpi.val}
                </div>
              </div>
            ))}
          </div>

          {/* First Opening Mistake Detector */}
          <section
            aria-label="Opening Repertoire Audit"
            className="rounded-xl p-5 flex flex-col gap-3"
            style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold flex items-center gap-2" style={{ color: theme.textPrimary }}>
                <BarChart2 className="w-4 h-4" style={{ color: theme.accentHex }} />
                First Opening Mistake Detector
              </h3>
              <span className="text-[11px] font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                {summary.openings.length} {summary.openings.length === 1 ? 'opening' : 'openings'}
              </span>
            </div>

            {summary.openings.length === 0 ? (
              <div className="text-xs py-4" style={{ color: theme.textMutedHex }}>
                Select or analyze games with moves to map where opening accuracy first drops.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: theme.cardBorderHex }}>
                {summary.openings.map(op => (
                  <div
                    key={`${op.eco}-${op.name}`}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                    style={{ borderColor: `${theme.cardBorderHex}66` }}
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate" style={{ color: theme.textPrimary }}>
                        <span className="font-mono mr-1.5" style={{ color: theme.accentHex }}>{op.eco}</span>
                        {op.name}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums mt-0.5" style={{ color: theme.textMutedHex }}>
                        {op.count} {op.count === 1 ? 'game' : 'games'} · Avg accuracy {Math.round(op.accSum / op.count)}%
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs font-bold shrink-0">
                      {op.firstMistakePly ? (
                        <span style={{ color: '#f97316' }}>
                          First slip ply {op.firstMistakePly} ({op.firstMistakeSan})
                        </span>
                      ) : (
                        <span style={{ color: '#10b981' }}>Clean theory survival</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Why Blunder? Motif Frequency */}
          <section
            aria-label="Why Blunder Motifs"
            className="rounded-xl p-5 flex flex-col gap-3"
            style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}
          >
            <h3 className="font-display text-base font-bold flex items-center gap-2" style={{ color: theme.textPrimary }}>
              <AlertTriangle className="w-4 h-4 text-orange-400" />
              Why Blunder? Motif Distribution
            </h3>

            {summary.motifs.length === 0 ? (
              <div className="text-xs py-3 flex items-center gap-2" style={{ color: theme.textMutedHex }}>
                <Cpu className="w-4 h-4" />
                <span>Run batch analysis on your selected games to surface recurring tactical error motifs.</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {summary.motifs.map(item => {
                  const pct = Math.min(100, Math.round((item.count / Math.max(1, summary.blunders + summary.mistakes)) * 100));
                  return (
                    <div key={item.motif} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold" style={{ color: theme.textPrimary }}>{item.motif}</span>
                        <span className="font-mono tabular-nums font-bold" style={{ color: theme.accentHex }}>
                          {item.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: theme.cardSecondaryHex }}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: '#f97316' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {(batchMistakeDrillsCount > 0 || selectedGames[0]) && (
              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                {batchMistakeDrillsCount > 0 && onOpenBlunderBuster ? (
                  <button
                    type="button"
                    onClick={onOpenBlunderBuster}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition hover:opacity-90 cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: 'rgba(244,63,94,0.12)',
                      borderColor: 'rgba(244,63,94,0.35)',
                      color: '#fb7185'
                    }}
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>Drill Extracted Mistakes ({batchMistakeDrillsCount}) →</span>
                  </button>
                ) : (
                  <span />
                )}
                {selectedGames[0] && (
                  <button
                    type="button"
                    onClick={() => onReviewGame(selectedGames[0])}
                    className="min-h-[44px] inline-flex items-center gap-1 text-xs font-bold hover:underline cursor-pointer"
                    style={{ color: theme.accentHex }}
                  >
                    <span>Inspect Top Selected Game</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
