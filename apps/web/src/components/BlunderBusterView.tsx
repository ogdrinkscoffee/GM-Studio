import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Eye,
  Lightbulb,
  RotateCcw,
  ShieldAlert,
  Sparkles
} from 'lucide-react';
import { ChessBoard, getBoardMaxWidthPx } from './ChessBoard';
import { ListItemSkeleton, Skeleton } from './ui/Skeleton';
import { useAppTheme } from '../context/ThemeContext';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { computeLockedBoardOffsetPx, useViewportInfo } from '../hooks/useViewportTier';
import {
  BlunderDrill,
  extractBlunderDrills,
  loadBustedBlunderIds,
  saveBustedBlunderId
} from '../engine/blunderBuster';
import { auditSavedGamesSequentially, isGameUnreviewed } from '../engine/batchAudit';
import { GameHistoryItem } from '../types/chess';
import { sounds } from '../utils/sound';
import { HorizontalScrollRow } from './HorizontalScrollRow';
import { PROGRESS_EVENT } from '../engine/progressEvents';

type DrillFilter = 'all' | 'blunder' | 'missed_win' | 'pending';

interface BlunderBusterViewProps {
  matches: GameHistoryItem[];
  onUpdateMatch?: (updatedGame: GameHistoryItem) => void;
  onOpenDailyReviewQueue?: () => void;
}

export const BlunderBusterView: React.FC<BlunderBusterViewProps> = ({
  matches,
  onUpdateMatch,
  onOpenDailyReviewQueue
}) => {
  const { theme, settings } = useAppTheme();
  const { isPhone, isTablet, isTabletLandscape, height: viewportHeight } = useViewportInfo();
  const viewRef = useSpatialView<HTMLDivElement>();
  const boardPlateMaxWidth = `${getBoardMaxWidthPx(settings.boardSize)}px`;

  const allDrills = useMemo(() => extractBlunderDrills(matches), [matches]);
  const unreviewedGames = useMemo(
    () => matches.filter(m => m.variant === 'standard' && !m.startCustomConfig && isGameUnreviewed(m)),
    [matches]
  );
  const reviewedCount = useMemo(
    () => matches.filter(m => m.variant === 'standard' && !m.startCustomConfig && !isGameUnreviewed(m)).length,
    [matches]
  );

  const [isAuditing, setIsAuditing] = useState(false);
  const [auditStatus, setAuditStatus] = useState<string | null>(null);
  const cancelAuditRef = useRef(false);

  const [bustedIds, setBustedIds] = useState<Set<string>>(() => loadBustedBlunderIds());
  useEffect(() => {
    const sync = () => setBustedIds(loadBustedBlunderIds());
    window.addEventListener(PROGRESS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  const [filter, setFilter] = useState<DrillFilter>('all');
  const [selectedId, setSelectedId] = useState<string>(allDrills[0]?.id ?? '');
  const [showHint, setShowHint] = useState<boolean>(false);
  const [revealed, setRevealed] = useState<boolean>(false);
  const [attemptState, setAttemptState] = useState<'idle' | 'busted' | 'wrong'>('idle');
  const [lastWrongSan, setLastWrongSan] = useState<string | null>(null);
  const [boardChess, setBoardChess] = useState<Chess>(() => new Chess(allDrills[0]?.fen));

  const filteredDrills = useMemo(() => {
    return allDrills.filter(d => {
      if (filter === 'pending') return !bustedIds.has(d.id);
      if (filter === 'blunder') return d.severity === 'blunder';
      if (filter === 'missed_win') return d.severity === 'missed_win';
      return true;
    });
  }, [allDrills, filter, bustedIds]);

  const activeDrill: BlunderDrill | undefined = useMemo(() => {
    if (allDrills.length === 0) return undefined;
    const exact = filteredDrills.find(d => d.id === selectedId);
    if (exact) return exact;
    return filteredDrills[0] ?? allDrills[0];
  }, [filteredDrills, selectedId, allDrills]);

  useEffect(() => {
    if (activeDrill) {
      setSelectedId(activeDrill.id);
      setBoardChess(new Chess(activeDrill.fen));
      setShowHint(false);
      setRevealed(false);
      setAttemptState('idle');
      setLastWrongSan(null);
    }
  }, [activeDrill?.id]);

  useEffect(() => {
    return () => {
      cancelAuditRef.current = true;
    };
  }, []);

  const runOneTapBatchAudit = async () => {
    if (isAuditing || unreviewedGames.length === 0) return;
    cancelAuditRef.current = false;
    setIsAuditing(true);
    setAuditStatus(`Scanning ${unreviewedGames.length} saved games with Stockfish…`);
    try {
      await auditSavedGamesSequentially(unreviewedGames.slice(0, 10), onUpdateMatch, {
        depthMs: 110,
        isCancelled: () => cancelAuditRef.current,
        onProgress: ({ currentIndex, totalCount, game }) => {
          setAuditStatus(`Reviewing game ${currentIndex + 1}/${totalCount} (vs ${game.opponentName})…`);
        }
      });
      setAuditStatus(null);
    } finally {
      setIsAuditing(false);
    }
  };

  const selectDrill = (drill: BlunderDrill) => {
    setSelectedId(drill.id);
    setBoardChess(new Chess(drill.fen));
    setShowHint(false);
    setRevealed(false);
    setAttemptState('idle');
    setLastWrongSan(null);
  };

  const bustedCount = useMemo(
    () => allDrills.filter(d => bustedIds.has(d.id)).length,
    [allDrills, bustedIds]
  );

  const handleMove = ({ from, to, promotion }: { from: Square; to: Square; promotion?: string }) => {
    if (!activeDrill || attemptState === 'busted' || revealed) return false;
    const probe = new Chess(activeDrill.fen);
    let mv;
    try {
      mv = probe.move({ from, to, promotion: promotion || activeDrill.bestPromotion || 'q' });
    } catch {
      return false;
    }
    if (!mv) return false;

    const matchesBest =
      mv.san === activeDrill.bestSan ||
      (from === activeDrill.bestFrom && to === activeDrill.bestTo) ||
      probe.isCheckmate();

    if (matchesBest) {
      sounds.playCheck();
      setBoardChess(probe);
      setAttemptState('busted');
      setShowHint(false);
      setLastWrongSan(null);
      setBustedIds(saveBustedBlunderId(activeDrill.id));
      return true;
    }

    sounds.playBlunder();
    setAttemptState('wrong');
    setLastWrongSan(mv.san);
    return false;
  };

  const handleRevealSolution = () => {
    if (!activeDrill) return;
    const solved = new Chess(activeDrill.fen);
    try {
      solved.move({
        from: activeDrill.bestFrom,
        to: activeDrill.bestTo,
        promotion: activeDrill.bestPromotion || 'q'
      });
      setBoardChess(solved);
    } catch {
      // keep board as is
    }
    setRevealed(true);
    setShowHint(true);
    sounds.playMove();
  };

  const handleNextDrill = () => {
    if (!activeDrill) return;
    const list = filteredDrills.length > 0 ? filteredDrills : allDrills;
    const idx = list.findIndex(d => d.id === activeDrill.id);
    const next = list[(idx + 1) % list.length];
    if (next) selectDrill(next);
  };

  const severityLabel = (sev: BlunderDrill['severity']) => {
    if (sev === 'missed_win') return 'Missed Win';
    if (sev === 'blunder') return 'Blunder ??';
    return 'Mistake ?';
  };

  return (
    <div ref={viewRef} className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex flex-col gap-4" style={{ color: theme.textPrimary }}>
      {/* Header & Progress Bar */}
      <section
        className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
      >
        <div>
          <h2 className="font-display text-base sm:text-lg font-extrabold flex items-center gap-2">
            <ShieldAlert className="w-5 h-5" style={{ color: theme.accentHex }} />
            <span>Blunder Buster · Fix Your Mistakes</span>
          </h2>
          <p className="text-xs mt-0.5" style={{ color: theme.textSecondary }}>
            {allDrills.length > 0
              ? `Extracted ${allDrills.length} real blunders (>25% Win% drop) across ${reviewedCount} reviewed games. Find the engine #1 refutation!`
              : unreviewedGames.length > 0
              ? `${unreviewedGames.length} saved ${unreviewedGames.length === 1 ? 'game has' : 'games have'} not been engine-audited yet.`
              : reviewedCount > 0
              ? `Clean record across ${reviewedCount} reviewed games — zero blunders (>25% Win% drop) detected.`
              : 'Play or import standard games, then run Game Review or Batch Audit to extract your personal blunders.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {onOpenDailyReviewQueue && (
            <button
              type="button"
              onClick={onOpenDailyReviewQueue}
              className="min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
            >
              <Sparkles className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
              <span>Daily Queue</span>
            </button>
          )}
          {unreviewedGames.length > 0 && onUpdateMatch && (
            <button
              type="button"
              onClick={runOneTapBatchAudit}
              disabled={isAuditing}
              aria-busy={isAuditing}
              className="min-h-[40px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
            >
              <Cpu className="w-4 h-4" />
              <span>1-Tap Batch Audit ({Math.min(10, unreviewedGames.length)})</span>
            </button>
          )}
          <div className="text-right">
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
              Blunders Busted
            </div>
            <div className="font-mono text-sm font-extrabold tabular-nums" style={{ color: theme.accentHex }}>
              {bustedCount} / {allDrills.length}
            </div>
          </div>
          <div className="w-24 h-2.5 rounded-md overflow-hidden" style={{ backgroundColor: theme.cardSecondaryHex }}>
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${allDrills.length > 0 ? Math.round((bustedCount / allDrills.length) * 100) : 0}%`,
                backgroundColor: theme.accentHex
              }}
            />
          </div>
        </div>
      </section>

      {auditStatus && (
        <div role="status" aria-busy={isAuditing} className="flex flex-col gap-2">
          <div
            className="rounded-xl border px-4 py-2.5 text-xs font-semibold flex items-center gap-2"
            style={{ backgroundColor: theme.cardHex, borderColor: `${theme.accentHex}55`, color: theme.accentHex }}
          >
            {isAuditing && <Skeleton className="w-3.5 h-3.5 rounded-sm shrink-0" />}
            <span>{auditStatus}</span>
          </div>
          {isAuditing && !activeDrill && <ListItemSkeleton count={2} compact />}
        </div>
      )}

      {!activeDrill ? (
        <div
          className="rounded-2xl border p-8 text-center flex flex-col items-center gap-3"
          style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
        >
          <ShieldAlert className="w-9 h-9" style={{ color: theme.accentHex }} />
          <h3 className="font-display text-base font-bold">
            {unreviewedGames.length > 0
              ? 'Audit Saved Games to Extract Real Blunders'
              : reviewedCount > 0
              ? 'No Blunders (>25% Win% Drop) Found'
              : 'No Analyzed Games in Archive Yet'}
          </h3>
          <p className="text-xs max-w-md" style={{ color: theme.textSecondary }}>
            {unreviewedGames.length > 0
              ? 'Blunder Buster uses real Stockfish Win% drop (>25%) checkpoints from your actual game history—never synthetic placeholders.'
              : reviewedCount > 0
              ? 'Great accuracy! Play more games or import PGNs in Batch Audit to surface new critical errors.'
              : 'Finish a game against a bot or import PGNs in Batch Audit to start training your real blunders.'}
          </p>
          {unreviewedGames.length > 0 && onUpdateMatch && (
            <button
              type="button"
              onClick={runOneTapBatchAudit}
              disabled={isAuditing}
              aria-busy={isAuditing}
              className="mt-1 min-h-[44px] px-5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
            >
              <Cpu className="w-4 h-4" />
              <span>Run 1-Tap Batch Audit ({Math.min(10, unreviewedGames.length)} Games)</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-5 items-start">
          {/* Left: Interactive Mistake Board */}
          <div className="md:col-span-7 flex flex-col items-center">
            <div className="w-full flex flex-col gap-2.5" style={{ maxWidth: boardPlateMaxWidth }}>
              <div
                className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="truncate">
                    <strong style={{ color: theme.textPrimary }}>{activeDrill.sourceLabel}</strong>
                    <span style={{ color: theme.textSecondary }}> · Move {activeDrill.moveNumber}: you played </span>
                    <strong className="font-mono text-rose-400">{activeDrill.playedSan}</strong>
                  </span>
                </div>
                <span className="font-mono text-[11px] font-bold tabular-nums shrink-0" style={{ color: '#fb7185' }}>
                  -{activeDrill.winLossPct.toFixed(1)}% Win%
                </span>
              </div>

              <ChessBoard
                chess={boardChess}
                isFlipped={activeDrill.sideToMove === 'b'}
                disabled={attemptState === 'busted' || revealed}
                onMakeMove={handleMove}
                bestMoveArrow={showHint ? { from: activeDrill.bestFrom, to: activeDrill.bestTo } : null}
                edgeToEdge={isPhone}
                maxViewportHeightOffsetPx={
                  isPhone
                    ? computeLockedBoardOffsetPx('phone', viewportHeight)
                    : isTablet
                    ? computeLockedBoardOffsetPx('tablet', viewportHeight, { tabletLandscape: isTabletLandscape })
                    : undefined
                }
              />
            </div>
          </div>

          {/* Right: Controls + Drill List */}
          <div className="md:col-span-5 flex flex-col gap-3 md:max-h-[calc(100dvh-130px)] md:overflow-y-auto md:pr-1">
            <div
              className="rounded-2xl border p-4 flex flex-col gap-3"
              style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: theme.accentHex }}>
                  {activeDrill.sideToMove === 'w' ? 'White to Move' : 'Black to Move'} · {severityLabel(activeDrill.severity)}
                </span>
                {bustedIds.has(activeDrill.id) && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Busted</span>
                  </span>
                )}
              </div>

              {attemptState === 'busted' && (
                <div className="p-3 rounded-xl border bg-emerald-500/12 border-emerald-500/40 text-xs">
                  <div className="font-bold text-emerald-400 flex items-center gap-1.5 mb-1">
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>Blunder Busted! Engine #1: {activeDrill.bestSan}</span>
                  </div>
                  <p style={{ color: theme.textSecondary }}>{activeDrill.explanation}</p>
                </div>
              )}

              {attemptState === 'wrong' && (
                <div className="p-3 rounded-xl border bg-rose-500/12 border-rose-500/40 text-xs">
                  <div className="font-bold text-rose-400 mb-0.5">
                    {lastWrongSan} isn’t the engine refutation
                  </div>
                  <p style={{ color: theme.textSecondary }}>
                    Find the #1 engine move to clear this blunder — or toggle Hint Arrow.
                  </p>
                </div>
              )}

              {revealed && attemptState !== 'busted' && (
                <div className="p-3 rounded-xl border text-xs" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
                  <div className="font-bold mb-1">
                    Engine #1: <span className="font-mono" style={{ color: theme.accentHex }}>{activeDrill.bestSan}</span>
                  </div>
                  <p style={{ color: theme.textSecondary }}>{activeDrill.explanation}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={attemptState === 'busted' || revealed}
                  onClick={() => setShowHint(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
                  style={{
                    backgroundColor: theme.cardSecondaryHex,
                    borderColor: theme.cardBorderHex,
                    color: theme.textPrimary
                  }}
                >
                  <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                  <span>Hint Arrow</span>
                </button>

                <button
                  type="button"
                  disabled={attemptState === 'busted' || revealed}
                  onClick={handleRevealSolution}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
                  style={{
                    backgroundColor: theme.cardSecondaryHex,
                    borderColor: theme.cardBorderHex,
                    color: theme.textPrimary
                  }}
                >
                  <Eye className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                  <span>Show Solution</span>
                </button>

                <button
                  type="button"
                  onClick={() => selectDrill(activeDrill)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: theme.cardSecondaryHex,
                    borderColor: theme.cardBorderHex,
                    color: theme.textSecondary
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>

                <button
                  type="button"
                  onClick={handleNextDrill}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ml-auto"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  <span>Next Blunder</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Blunder Queue & Filters */}
            <div
              className="rounded-2xl border p-3.5 flex flex-col gap-2.5"
              style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
            >
              <HorizontalScrollRow
                ariaLabel="Blunder drill filter"
                activeKey={filter}
                fadeColor={theme.cardHex}
              >
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'pending', label: 'Pending' },
                    { id: 'blunder', label: 'Blunders' },
                    { id: 'missed_win', label: 'Missed Wins' }
                  ] as { id: DrillFilter; label: string }[]
                ).map(f => {
                  const active = filter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setFilter(f.id);
                        const nextList = allDrills.filter(d => {
                          if (f.id === 'pending') return !bustedIds.has(d.id);
                          if (f.id === 'blunder') return d.severity === 'blunder';
                          if (f.id === 'missed_win') return d.severity === 'missed_win';
                          return true;
                        });
                        if (nextList.length > 0 && !nextList.some(d => d.id === activeDrill.id)) {
                          selectDrill(nextList[0]);
                        }
                      }}
                      className="px-2.5 py-1.5 min-h-[32px] rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition border"
                      style={
                        active
                          ? { backgroundColor: theme.accentHex, borderColor: theme.accentHex, color: theme.accentTextHex }
                          : { backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textSecondary }
                      }
                    >
                      {f.label}
                    </button>
                  );
                })}
              </HorizontalScrollRow>

              <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto pr-0.5">
                {filteredDrills.length === 0 ? (
                  <div className="p-4 text-center text-xs rounded-xl" style={{ backgroundColor: theme.cardSecondaryHex, color: theme.textSecondary }}>
                    No blunders match this filter. Try switching to All.
                  </div>
                ) : (
                  filteredDrills.map(d => {
                    const isCurrent = d.id === activeDrill.id;
                    const isSolved = bustedIds.has(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => selectDrill(d)}
                        className="text-left p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2"
                        style={{
                          backgroundColor: isCurrent ? `${theme.accentHex}18` : theme.cardSecondaryHex,
                          borderColor: isCurrent ? theme.accentHex : theme.cardBorderHex
                        }}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate" style={{ color: theme.textPrimary }}>
                            {d.sourceLabel}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums" style={{ color: theme.textSecondary }}>
                            Move {d.moveNumber}: played <span className="text-rose-400">{d.playedSan}</span> · -{d.winLossPct.toFixed(1)}% Win%
                          </div>
                        </div>
                        {isSolved ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <span className="text-[10px] font-bold uppercase shrink-0" style={{ color: theme.textMutedHex }}>
                            {d.severity === 'missed_win' ? 'Win' : '??'}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
