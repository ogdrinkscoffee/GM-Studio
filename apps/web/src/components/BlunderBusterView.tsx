import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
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
import {
  SrsCard,
  SrsQuality,
  computeSrsDailySummary,
  loadSrsCards,
  previewNextIntervalLabel,
  saveSrsCards,
  scheduleSrsCard,
  syncSrsCardsWithMatches
} from '../engine/spacedRepetition';
import { auditSavedGamesSequentially, isGameUnreviewed } from '../engine/batchAudit';
import { GameHistoryItem } from '../types/chess';
import { sounds } from '../utils/sound';
import { HorizontalScrollRow } from './HorizontalScrollRow';
import { PROGRESS_EVENT } from '../engine/progressEvents';

type DrillFilter = 'this_game' | 'due' | 'all' | 'blunder' | 'missed_win' | 'mistake' | 'mastered';

interface BlunderBusterViewProps {
  matches: GameHistoryItem[];
  focusGameId?: string | null;
  onClearFocusGame?: () => void;
  onUpdateMatch?: (updatedGame: GameHistoryItem) => void;
  onOpenDailyReviewQueue?: () => void;
}

export const BlunderBusterView: React.FC<BlunderBusterViewProps> = ({
  matches,
  focusGameId = null,
  onClearFocusGame,
  onUpdateMatch,
  onOpenDailyReviewQueue
}) => {
  const { theme, settings } = useAppTheme();
  const { isPhone, isTablet, isTabletLandscape, height: viewportHeight } = useViewportInfo();
  const viewRef = useSpatialView<HTMLDivElement>();
  const configuredBoardPx = getBoardMaxWidthPx(settings.boardSize);
  const boardPlateMaxWidth = isPhone
    ? '100%'
    : isTablet
    ? `${configuredBoardPx}px`
    : `min(100%, min(${configuredBoardPx}px, max(240px, calc(100dvh - 210px))))`;

  const allDrills = useMemo(
    () => extractBlunderDrills(matches, { includeMistakes: true, minWinDropPct: 12 }),
    [matches]
  );
  const focusedGame = useMemo(
    () => (focusGameId ? matches.find(m => m.id === focusGameId) ?? null : null),
    [focusGameId, matches]
  );
  const focusedGameDrills = useMemo(
    () => (focusGameId ? allDrills.filter(d => d.gameId === focusGameId) : []),
    [allDrills, focusGameId]
  );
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
  const [srsCards, setSrsCards] = useState<SrsCard[]>(() => {
    const synced = syncSrsCardsWithMatches(loadSrsCards(), matches);
    if (synced.newlyAdded > 0) saveSrsCards(synced.cards);
    return synced.cards;
  });

  useEffect(() => {
    const synced = syncSrsCardsWithMatches(loadSrsCards(), matches);
    if (synced.newlyAdded > 0) {
      saveSrsCards(synced.cards);
    }
    setSrsCards(synced.cards);
  }, [matches]);

  useEffect(() => {
    const sync = () => {
      setBustedIds(loadBustedBlunderIds());
      setSrsCards(loadSrsCards());
    };
    window.addEventListener(PROGRESS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const cardByDrillId = useMemo(() => {
    const map = new Map<string, SrsCard>();
    for (const c of srsCards) {
      map.set(c.drillId, c);
    }
    return map;
  }, [srsCards]);

  const srsSummary = useMemo(() => computeSrsDailySummary(srsCards), [srsCards]);

  const [filter, setFilter] = useState<DrillFilter>(() => {
    if (focusGameId && allDrills.some(d => d.gameId === focusGameId)) return 'this_game';
    return srsSummary.dueNowCount > 0 ? 'due' : 'all';
  });
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (focusGameId) {
      const firstFromGame = allDrills.find(d => d.gameId === focusGameId);
      if (firstFromGame) return firstFromGame.id;
    }
    return allDrills[0]?.id ?? '';
  });
  const [showHint, setShowHint] = useState<boolean>(false);
  const [revealed, setRevealed] = useState<boolean>(false);
  const [attemptState, setAttemptState] = useState<'idle' | 'busted' | 'wrong'>('idle');
  const [ratedThisAttempt, setRatedThisAttempt] = useState<boolean>(false);
  const [lastWrongSan, setLastWrongSan] = useState<string | null>(null);
  const [boardChess, setBoardChess] = useState<Chess>(() => new Chess(allDrills[0]?.fen));

  useEffect(() => {
    if (focusGameId && focusedGameDrills.length > 0) {
      setFilter('this_game');
      const firstUndrilled =
        focusedGameDrills.find(d => !bustedIds.has(d.id)) ?? focusedGameDrills[0];
      if (firstUndrilled) setSelectedId(firstUndrilled.id);
    } else if (!focusGameId && filter === 'this_game') {
      setFilter(srsSummary.dueNowCount > 0 ? 'due' : 'all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusGameId, focusedGameDrills.length]);

  const nowMs = Date.now();
  const filteredDrills = useMemo(() => {
    return allDrills.filter(d => {
      if (filter === 'this_game') return Boolean(focusGameId && d.gameId === focusGameId);
      const card = cardByDrillId.get(d.id);
      if (filter === 'due') return !card || card.dueAtMs <= nowMs;
      if (filter === 'mastered') return Boolean(card && card.intervalDays >= 6 && card.repetitions >= 2);
      if (filter === 'blunder') return d.severity === 'blunder';
      if (filter === 'missed_win') return d.severity === 'missed_win';
      if (filter === 'mistake') return d.severity === 'mistake';
      return true;
    });
  }, [allDrills, filter, focusGameId, cardByDrillId, nowMs]);

  const activeDrill: BlunderDrill | undefined = useMemo(() => {
    if (allDrills.length === 0) return undefined;
    if (filteredDrills.length === 0) return undefined;
    const exact = filteredDrills.find(d => d.id === selectedId);
    if (exact) return exact;
    return filteredDrills[0];
  }, [filteredDrills, selectedId, allDrills]);

  const activeCard: SrsCard | undefined = useMemo(
    () => (activeDrill ? cardByDrillId.get(activeDrill.id) : undefined),
    [activeDrill, cardByDrillId]
  );

  useEffect(() => {
    if (activeDrill) {
      setSelectedId(activeDrill.id);
      setBoardChess(new Chess(activeDrill.fen));
      setShowHint(false);
      setRevealed(false);
      setAttemptState('idle');
      setRatedThisAttempt(false);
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
    setRatedThisAttempt(false);
    setLastWrongSan(null);
  };

  const applySrsRating = (drill: BlunderDrill, quality: SrsQuality, advanceAfter = false) => {
    const existing = cardByDrillId.get(drill.id);
    if (existing) {
      const updatedCard = scheduleSrsCard(existing, quality);
      const nextCards = srsCards.map(c => (c.id === updatedCard.id ? updatedCard : c));
      setSrsCards(nextCards);
      saveSrsCards(nextCards);
    }
    if (quality === 'good' || quality === 'easy' || quality === 'hard') {
      setBustedIds(saveBustedBlunderId(drill.id));
    }
    setRatedThisAttempt(true);

    if (advanceAfter) {
      const remaining = filteredDrills.filter(d => d.id !== drill.id);
      if (remaining.length > 0) {
        const idx = filteredDrills.findIndex(d => d.id === drill.id);
        const next = filteredDrills[idx + 1] ?? remaining[0];
        if (next) selectDrill(next);
      }
    }
  };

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
    if (!ratedThisAttempt) {
      if (attemptState === 'busted') {
        applySrsRating(activeDrill, 'good', true);
        return;
      }
      if (revealed) {
        applySrsRating(activeDrill, 'again', true);
        return;
      }
    }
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

  const formatDueBadge = (card?: SrsCard): string => {
    if (!card || card.repetitions === 0) return 'New';
    if (card.dueAtMs <= nowMs) return 'Due now';
    const days = Math.max(1, Math.round((card.dueAtMs - nowMs) / 86_400_000));
    return `${days}d`;
  };

  return (
    <div ref={viewRef} className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex flex-col gap-4" style={{ color: theme.textPrimary }}>
      {/* Header & SM-2 Spaced Repetition KPIs */}
      <section
        className="rounded-2xl border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
      >
        <div className="min-w-0">
          <h2 className="font-display text-base sm:text-lg font-extrabold flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 shrink-0" style={{ color: theme.accentHex }} />
            <span>Blunder Buster · Spaced Repetition Drills</span>
          </h2>
          <p className="text-xs mt-0.5" style={{ color: theme.textSecondary }}>
            {allDrills.length > 0
              ? `Auto-built ${allDrills.length} mistake & blunder drills (>12% Win% drop) across ${reviewedCount} reviewed games.`
              : unreviewedGames.length > 0
              ? `${unreviewedGames.length} saved ${unreviewedGames.length === 1 ? 'game has' : 'games have'} not been engine-audited yet.`
              : reviewedCount > 0
              ? `Clean record across ${reviewedCount} reviewed games — zero blunders or mistakes (>12% Win% drop) detected.`
              : 'Play or import standard games, then run Game Review or Batch Audit to auto-build personal drills.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onOpenDailyReviewQueue && (
            <button
              type="button"
              onClick={onOpenDailyReviewQueue}
              className="min-h-[44px] sm:min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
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
              className="min-h-[44px] sm:min-h-[40px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
            >
              <Cpu className="w-4 h-4" />
              <span>Auto-Audit ({Math.min(10, unreviewedGames.length)})</span>
            </button>
          )}

          <div
            className="grid grid-cols-3 gap-2.5 px-3 py-1.5 rounded-xl border font-mono tabular-nums text-center"
            style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
          >
            <div>
              <div className="text-[9px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                Due Today
              </div>
              <div className="text-sm font-extrabold" style={{ color: srsSummary.dueNowCount > 0 ? '#fbbf24' : '#10b981' }}>
                {srsSummary.dueNowCount}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                Reviewed
              </div>
              <div className="text-sm font-extrabold" style={{ color: theme.accentHex }}>
                {srsSummary.reviewedTodayCount}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                Mastered
              </div>
              <div className="text-sm font-extrabold text-emerald-400">
                {srsSummary.masteredCount}/{allDrills.length}
              </div>
            </div>
          </div>
        </div>
      </section>

      {focusGameId && focusedGameDrills.length > 0 && (
        <div
          data-testid="blunder-focus-game-banner"
          className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{
            backgroundColor: `${theme.accentHex}14`,
            borderColor: `${theme.accentHex}50`,
            color: theme.textPrimary
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} />
            <span className="truncate font-semibold">
              Reviewing vs. {focusedGame?.opponentName || 'Opponent'} ({focusedGameDrills.length}{' '}
              {focusedGameDrills.length === 1 ? 'drill' : 'drills'} synced to SRS)
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onClearFocusGame?.();
              setFilter(srsSummary.dueNowCount > 0 ? 'due' : 'all');
            }}
            data-testid="blunder-clear-focus-game"
            className="min-h-[34px] px-3 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: theme.cardHex,
              borderColor: theme.cardBorderHex,
              color: theme.textPrimary
            }}
          >
            Show All Games
          </button>
        </div>
      )}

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
          className="rounded-2xl border p-6 sm:p-8 text-center flex flex-col items-center gap-3"
          style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
        >
          {allDrills.length > 0 && filter === 'due' ? (
            <>
              <CheckCircle2 className="w-10 h-10 text-emerald-400" />
              <h3 className="font-display text-base font-bold">
                All Due Drills Cleared for Today!
              </h3>
              <p className="text-xs max-w-md" style={{ color: theme.textSecondary }}>
                You reviewed {srsSummary.reviewedTodayCount} card(s) and mastered {srsSummary.masteredCount} of {allDrills.length} total mistakes. Your SM-2 schedule will resurface tough positions before they fade.
              </p>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="mt-1 min-h-[44px] px-5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                <span>Browse All {allDrills.length} Drills</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <ShieldAlert className="w-9 h-9" style={{ color: theme.accentHex }} />
              <h3 className="font-display text-base font-bold">
                {allDrills.length > 0
                  ? 'No Drills Match This Filter'
                  : unreviewedGames.length > 0
                  ? 'Audit Saved Games to Auto-Build Drills'
                  : reviewedCount > 0
                  ? 'Zero Critical Mistakes (>12% Win% Drop) Found'
                  : 'No Analyzed Games in Archive Yet'}
              </h3>
              <p className="text-xs max-w-md" style={{ color: theme.textSecondary }}>
                {allDrills.length > 0
                  ? 'Switch filter tabs to view due, mastered, or all blunder positions.'
                  : unreviewedGames.length > 0
                  ? 'Blunder Buster uses real Stockfish Win% drop (>12%) checkpoints from your actual game history—never synthetic placeholders.'
                  : reviewedCount > 0
                  ? 'Strong accuracy! Play more games or import PGNs in Batch Audit to surface new training positions.'
                  : 'Finish a game against a bot or import PGNs in Batch Audit to auto-build your personal SM-2 mistake deck.'}
              </p>
              {allDrills.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="mt-1 min-h-[44px] px-5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  <span>Show All ({allDrills.length})</span>
                </button>
              ) : (
                unreviewedGames.length > 0 &&
                onUpdateMatch && (
                  <button
                    type="button"
                    onClick={runOneTapBatchAudit}
                    disabled={isAuditing}
                    aria-busy={isAuditing}
                    className="mt-1 min-h-[44px] px-5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                  >
                    <Cpu className="w-4 h-4" />
                    <span>Auto-Audit {Math.min(10, unreviewedGames.length)} Saved Games</span>
                  </button>
                )
              )}
            </>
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
                    : computeLockedBoardOffsetPx('desktop', viewportHeight)
                }
              />
            </div>
          </div>

          {/* Right: SM-2 Controls + Drill Queue */}
          <div className="md:col-span-5 flex flex-col gap-3 md:max-h-[calc(100dvh-130px)] md:overflow-y-auto md:pr-1">
            <div
              className="rounded-2xl border p-4 flex flex-col gap-3"
              style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: theme.accentHex }}>
                  {activeDrill.sideToMove === 'w' ? 'White to Move' : 'Black to Move'} · {severityLabel(activeDrill.severity)}
                </span>
                {activeCard && activeCard.intervalDays >= 6 ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Mastered ({activeCard.intervalDays}d)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono" style={{ color: theme.textMutedHex }}>
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>{formatDueBadge(activeCard)}</span>
                  </span>
                )}
              </div>

              {attemptState === 'busted' && (
                <div className="p-3 rounded-xl border bg-emerald-500/12 border-emerald-500/40 text-xs space-y-1">
                  <div className="font-bold text-emerald-400 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>Solved! Engine #1: {activeDrill.bestSan}</span>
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
                    Find the #1 engine move to clear this mistake — or toggle Hint Arrow.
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

              {/* SM-2 Recall Rating Bar */}
              {(attemptState === 'busted' || revealed) && activeCard && (
                <div
                  className="p-2.5 rounded-xl border space-y-2"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: `${theme.accentHex}45` }}
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider flex items-center justify-between" style={{ color: theme.textMutedHex }}>
                    <span>Schedule Next Recall (SM-2)</span>
                    {ratedThisAttempt && <span className="text-emerald-400">Saved</span>}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {([
                      { q: 'again' as SrsQuality, label: 'Again', tone: '#f43f5e' },
                      { q: 'hard' as SrsQuality, label: 'Hard', tone: '#f59e0b' },
                      { q: 'good' as SrsQuality, label: 'Good', tone: '#10b981' },
                      { q: 'easy' as SrsQuality, label: 'Easy', tone: theme.accentHex }
                    ]).map(btn => (
                      <button
                        key={btn.q}
                        type="button"
                        onClick={() => applySrsRating(activeDrill, btn.q, true)}
                        className="min-h-[44px] px-1.5 py-1.5 rounded-lg border flex flex-col items-center justify-center leading-tight cursor-pointer transition hover:opacity-90 active:scale-95"
                        style={{
                          backgroundColor: theme.cardHex,
                          borderColor: `${btn.tone}55`,
                          color: btn.tone
                        }}
                      >
                        <span className="text-[11px] font-extrabold">{btn.label}</span>
                        <span className="font-mono text-[10px] opacity-85">
                          {previewNextIntervalLabel(activeCard, btn.q)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={attemptState === 'busted' || revealed}
                  onClick={() => setShowHint(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[40px] rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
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
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[40px] rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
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
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[40px] rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[40px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ml-auto"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  <span>Next Drill</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Drill Queue & SM-2 Filters */}
            <div
              className="rounded-2xl border p-3.5 flex flex-col gap-2.5"
              style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
            >
              <HorizontalScrollRow
                ariaLabel="Mistake drill filter"
                activeKey={filter}
                fadeColor={theme.cardHex}
              >
                {(
                  [
                    ...(focusGameId && focusedGameDrills.length > 0
                      ? [{ id: 'this_game' as DrillFilter, label: `This Game (${focusedGameDrills.length})` }]
                      : []),
                    { id: 'due', label: `Due (${srsSummary.dueNowCount})` },
                    { id: 'all', label: `All (${allDrills.length})` },
                    { id: 'blunder', label: 'Blunders' },
                    { id: 'missed_win', label: 'Missed Wins' },
                    { id: 'mistake', label: 'Mistakes' },
                    { id: 'mastered', label: 'Mastered' }
                  ] as { id: DrillFilter; label: string }[]
                ).map(f => {
                  const active = filter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilter(f.id)}
                      className="px-3 py-1.5 min-h-[36px] rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition border"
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
                    No drills match this filter. Try switching to All.
                  </div>
                ) : (
                  filteredDrills.map(d => {
                    const isCurrent = d.id === activeDrill.id;
                    const card = cardByDrillId.get(d.id);
                    const isMastered = Boolean(card && card.intervalDays >= 6 && card.repetitions >= 2);
                    const isBusted = bustedIds.has(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => selectDrill(d)}
                        className="min-h-[48px] text-left p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2"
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
                        {isMastered ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <span
                            className="text-[10px] font-mono font-bold uppercase shrink-0"
                            style={{ color: card && card.dueAtMs <= nowMs ? '#fbbf24' : isBusted ? theme.accentHex : theme.textMutedHex }}
                          >
                            {formatDueBadge(card)}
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
