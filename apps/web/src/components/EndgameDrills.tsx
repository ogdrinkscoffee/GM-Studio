import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { Award, Check, ChevronRight, Database, Flag, Lightbulb, Play, RotateCcw, Star, Target, X } from 'lucide-react';
import { ChessBoard, getBoardMaxWidthPx } from './ChessBoard';
import {
  InlineRefreshHairline,
  ListItemSkeleton,
  Skeleton,
  SyncRegion
} from './ui/Skeleton';
import { useAppTheme } from '../context/ThemeContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { computeLockedBoardOffsetPx, useViewportInfo } from '../hooks/useViewportTier';
import { sounds } from '../utils/sound';
import { formatEvaluation, MATE_SCORE_BASE } from '../engine/chessEngine';
import { engineGetAIMove, engineSearch } from '../engine/engineClient';
import {
  DRILL_OPPONENT,
  DrillOutcome,
  DrillProgress,
  ENDGAME_DRILLS,
  EndgameDrill,
  EndgameTier,
  evaluateDrill,
  loadDrillProgress,
  saveDrillProgress,
  starsFor
} from '../engine/endgameDrills';

interface PlayedMove {
  from: string;
  to: string;
  promotion?: string;
}

const MIN_REPLY_DELAY_MS = 300;
const TIER_ORDER: EndgameTier[] = ['Foundations', 'Technical Endings', 'Master Conversions'];

function replay(fen: string, moves: PlayedMove[]): Chess {
  const board = new Chess(fen);
  for (const m of moves) board.move(m);
  return board;
}

function playSound(san: string) {
  if (san.includes('#') || san.includes('+')) sounds.playCheck();
  else if (san.includes('=')) sounds.playPromote();
  else if (san.includes('x')) sounds.playCapture();
  else sounds.playMove();
}

const GOAL_LABEL: Record<EndgameDrill['goal'], string> = {
  mate: 'Checkmate',
  promote: 'Promote the pawn',
  draw: 'Hold the draw'
};

const DIFFICULTY_COLOR: Record<EndgameDrill['difficulty'], string> = {
  Basic: '#10b981',
  Intermediate: '#f59e0b',
  Advanced: '#f43f5e'
};

const TIER_SHORT_LABEL: Record<EndgameTier, string> = {
  Foundations: 'Foundations',
  'Technical Endings': 'Technical',
  'Master Conversions': 'Master'
};

interface TablebaseMoveEntry {
  uci: string;
  san: string;
  category: string;
  dtz: number | null;
  dtm: number | null;
}

interface TablebaseResponse {
  category: string;
  dtz: number | null;
  dtm: number | null;
  moves: TablebaseMoveEntry[];
}

const tablebaseCache = new Map<string, TablebaseResponse>();

function countBoardPieces(board: Chess): number {
  return board.board().flat().filter(Boolean).length;
}

export const EndgameDrills: React.FC = () => {
  const { theme, settings } = useAppTheme();
  const isOnline = useOnlineStatus();
  const { isPhone, isTablet, isTabletLandscape, height: viewportHeight } = useViewportInfo();
  const viewRef = useSpatialView<HTMLDivElement>();
  const [drillId, setDrillId] = useState(ENDGAME_DRILLS[0].id);
  const [tierFilter, setTierFilter] = useState<'all' | EndgameTier>('all');
  const [moves, setMoves] = useState<PlayedMove[]>([]);
  const [userMoves, setUserMoves] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hintArrow, setHintArrow] = useState<{ from: Square; to: Square } | null>(null);
  const [isThinking, setIsThinking] = useState(false);
  const [isHinting, setIsHinting] = useState(false);
  const [outcome, setOutcome] = useState<DrillOutcome>(null);
  const [earnedStars, setEarnedStars] = useState(0);
  const [progress, setProgress] = useState<Record<string, DrillProgress>>(() => loadDrillProgress());
  const [showTablebase, setShowTablebase] = useState(false);
  const [tablebaseData, setTablebaseData] = useState<TablebaseResponse | null>(null);
  const [tablebaseLoading, setTablebaseLoading] = useState(false);
  const [tablebaseError, setTablebaseError] = useState<string | null>(null);
  const [liveEvalCp, setLiveEvalCp] = useState<number | null>(null);
  // Incremented on every restart so late engine replies from an old attempt are ignored
  const attemptRef = useRef(0);

  const drill = ENDGAME_DRILLS.find(d => d.id === drillId) ?? ENDGAME_DRILLS[0];
  const board = useMemo(() => replay(drill.fen, moves), [drill, moves]);
  const currentFen = board.fen();
  const pieceCount = useMemo(() => countBoardPieces(board), [board]);
  const isUserTurn = !outcome && !isThinking && board.turn() === drill.side;

  const passportStats = useMemo(() => {
    const masteredCount = ENDGAME_DRILLS.filter(d => (progress[d.id]?.bestStars ?? 0) >= 1).length;
    const totalStars = ENDGAME_DRILLS.reduce((acc, d) => acc + (progress[d.id]?.bestStars ?? 0), 0);
    const maxStars = ENDGAME_DRILLS.length * 3;
    const byTier = TIER_ORDER.map(tier => {
      const items = ENDGAME_DRILLS.filter(d => d.tier === tier);
      const done = items.filter(d => (progress[d.id]?.bestStars ?? 0) >= 1).length;
      return { tier, total: items.length, done };
    });
    const nextUnmastered = ENDGAME_DRILLS.find(d => (progress[d.id]?.bestStars ?? 0) === 0) ?? null;
    return { masteredCount, totalStars, maxStars, byTier, nextUnmastered };
  }, [progress]);

  const visibleDrills = useMemo(
    () => (tierFilter === 'all' ? ENDGAME_DRILLS : ENDGAME_DRILLS.filter(d => d.tier === tierFilter)),
    [tierFilter]
  );

  useEffect(() => {
    if (!showTablebase || pieceCount > 7 || !isOnline || outcome) {
      setTablebaseData(null);
      setTablebaseLoading(false);
      setTablebaseError(null);
      return;
    }
    const cached = tablebaseCache.get(currentFen);
    if (cached) {
      setTablebaseData(cached);
      setTablebaseError(null);
      return;
    }
    let active = true;
    setTablebaseLoading(true);
    setTablebaseError(null);
    fetch(`https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(currentFen)}`, {
      signal: AbortSignal.timeout(4500)
    })
      .then(res => {
        if (!res.ok) throw new Error(`Tablebase service returned HTTP ${res.status}.`);
        return res.json() as Promise<TablebaseResponse>;
      })
      .then(data => {
        if (!active) return;
        tablebaseCache.set(currentFen, data);
        setTablebaseData(data);
        setTablebaseError(null);
      })
      .catch(err => {
        if (active) {
          setTablebaseData(null);
          setTablebaseError(
            err instanceof Error && err.message
              ? `Tablebase unavailable: ${err.message} Local Endgame Engine remains active.`
              : 'Tablebase service unreachable — local Endgame Engine remains active.'
          );
        }
      })
      .finally(() => {
        if (active) setTablebaseLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showTablebase, currentFen, pieceCount, isOnline, outcome]);

  // Live Stockfish position evaluation for endgame conversion feedback
  useEffect(() => {
    if (outcome) return;
    let active = true;
    const fenSnapshot = currentFen;
    engineSearch(new Chess(fenSnapshot), 6, 260)
      .then(res => {
        if (active) setLiveEvalCp(res.score);
      })
      .catch(() => {
        if (active) setLiveEvalCp(null);
      });
    return () => {
      active = false;
    };
  }, [currentFen, outcome]);

  const finish = (result: NonNullable<DrillOutcome>, movesMade: number) => {
    setOutcome(result);
    setHintArrow(null);
    if (result.status === 'success') {
      const stars = starsFor(drill, movesMade, hintsUsed);
      setEarnedStars(stars);
      sounds.playPuzzleSuccess();
      setProgress(prev => {
        const current = prev[drill.id] ?? { bestStars: 0, completions: 0 };
        const next = {
          ...prev,
          [drill.id]: { bestStars: Math.max(current.bestStars, stars), completions: current.completions + 1 }
        };
        saveDrillProgress(next);
        return next;
      });
    } else {
      sounds.playBlunder();
    }
  };

  /** Validate draw survival / promotion conversion against live engine & Syzygy evaluation. */
  const verifyAndResolveDrillOutcome = async (
    result: NonNullable<DrillOutcome>,
    after: Chess,
    movesMade: number,
    attemptId: number
  ) => {
    if (
      result.status === 'success' &&
      !after.isGameOver() &&
      (drill.goal === 'draw' || drill.goal === 'promote')
    ) {
      try {
        const check = await engineSearch(after, 6, 350);
        if (attemptId !== attemptRef.current) return;
        const userSign = drill.side === 'w' ? 1 : -1;
        const userScoreCp = check.score * userSign;
        setLiveEvalCp(check.score);

        if (drill.goal === 'promote') {
          if (userScoreCp < 500 && check.score * userSign < MATE_SCORE_BASE - 500) {
            finish(
              {
                status: 'failed',
                reason: `Promotion did not hold a winning advantage (${formatEvaluation(check.score)}).`
              },
              movesMade
            );
            return;
          }
        } else if (drill.goal === 'draw') {
          const tbCategory = tablebaseData?.category;
          const isTablebaseDraw = tbCategory === 'draw';
          if (!isTablebaseDraw && userScoreCp < -150) {
            finish(
              {
                status: 'failed',
                reason: `Position drifted into a loss (${formatEvaluation(check.score)}).`
              },
              movesMade
            );
            return;
          }
        }
      } catch {
        // Keep rule-based evaluation if engine check rejects
      }
    }
    if (attemptId === attemptRef.current) {
      finish(result, movesMade);
    }
  };

  const engineReply = (position: Chess, history: PlayedMove[], movesMade: number) => {
    const attempt = attemptRef.current;
    setIsThinking(true);
    const started = Date.now();
    engineGetAIMove(position, DRILL_OPPONENT)
      .then(reply => {
        const wait = Math.max(0, MIN_REPLY_DELAY_MS - (Date.now() - started));
        window.setTimeout(() => {
          if (attempt !== attemptRef.current) return;
          setIsThinking(false);
          if (!reply) return;
          const nextHistory = [...history, { from: reply.from, to: reply.to, promotion: reply.promotion }];
          const after = replay(drill.fen, nextHistory);
          playSound(reply.san);
          setMoves(nextHistory);
          const result = evaluateDrill(drill, after, movesMade, reply.promotion ? reply.color : null);
          if (result) void verifyAndResolveDrillOutcome(result, after, movesMade, attempt);
        }, wait);
      })
      .catch(() => {
        if (attempt === attemptRef.current) setIsThinking(false);
      });
  };

  const restart = () => {
    attemptRef.current += 1;
    setMoves([]);
    setUserMoves(0);
    setHintsUsed(0);
    setHintArrow(null);
    setIsThinking(false);
    setIsHinting(false);
    setOutcome(null);
    setEarnedStars(0);
    setLiveEvalCp(null);
    const start = new Chess(drill.fen);
    if (start.turn() !== drill.side) engineReply(start, [], 0);
  };

  useEffect(() => {
    restart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillId]);

  useEffect(() => () => {
    attemptRef.current += 1;
  }, []);

  const handleMove = ({ from, to, promotion }: { from: Square; to: Square; promotion?: string }) => {
    if (!isUserTurn) return false;
    let san: string;
    let promoted: string | undefined;
    try {
      const probe = new Chess(board.fen());
      const m = probe.move({ from, to, promotion: promotion || 'q' });
      san = m.san;
      promoted = m.promotion;
    } catch {
      return false;
    }
    const nextHistory = [...moves, { from, to, promotion: promoted }];
    const after = replay(drill.fen, nextHistory);
    const movesMade = userMoves + 1;
    const attempt = attemptRef.current;
    playSound(san);
    setMoves(nextHistory);
    setUserMoves(movesMade);
    setHintArrow(null);

    const result = evaluateDrill(drill, after, movesMade, promoted ? drill.side : null);
    if (result) void verifyAndResolveDrillOutcome(result, after, movesMade, attempt);
    else engineReply(after, nextHistory, movesMade);
    return true;
  };

  const requestHint = () => {
    if (!isUserTurn || isHinting) return;
    const attempt = attemptRef.current;
    const fenAtRequest = board.fen();
    setIsHinting(true);
    engineSearch(board, 6, 1200)
      .then(result => {
        if (attempt !== attemptRef.current || board.fen() !== fenAtRequest) return;
        if (result.bestMove) {
          setHintArrow({ from: result.bestMove.from as Square, to: result.bestMove.to as Square });
          setHintsUsed(h => h + 1);
        }
      })
      .catch(() => {
        /* hint unavailable */
      })
      .finally(() => {
        if (attempt === attemptRef.current) setIsHinting(false);
      });
  };

  const goToNext = () => {
    const idx = ENDGAME_DRILLS.findIndex(d => d.id === drill.id);
    setDrillId(ENDGAME_DRILLS[(idx + 1) % ENDGAME_DRILLS.length].id);
  };

  const configuredBoardPx = getBoardMaxWidthPx(settings.boardSize);
  const plateMaxWidth = isPhone
    ? '100%'
    : isTablet
    ? `${configuredBoardPx}px`
    : `min(100%, min(${configuredBoardPx}px, max(240px, calc(100dvh - 210px))))`;
  const counterText =
    drill.goal === 'draw'
      ? `Survive ${Math.min(userMoves, drill.surviveMoves ?? 0)}/${drill.surviveMoves}`
      : `Moves ${userMoves} · par ${drill.par}`;

  const renderStars = (count: number, size = 'w-3 h-3') => (
    <span className="inline-flex items-center gap-0.5" aria-label={`${count} of 3 stars`}>
      {[0, 1, 2].map(i => (
        <Star
          key={i}
          className={size}
          style={{ color: i < count ? '#f59e0b' : theme.textMutedHex }}
          fill={i < count ? '#f59e0b' : 'none'}
        />
      ))}
    </span>
  );

  return (
    <div ref={viewRef} className="gm-stage flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-5 items-stretch md:overflow-hidden">
      {/* Board */}
      <div className="md:col-span-7 min-h-0 flex flex-col items-center md:justify-center gap-2.5 md:overflow-hidden">
        <div
          className="gm-panel w-full flex items-center justify-between px-3.5 py-2 rounded-xl border text-xs font-semibold"
          style={{ maxWidth: plateMaxWidth, backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
        >
          <span className="flex items-center gap-1.5" style={{ color: theme.textPrimary }} aria-busy={isThinking} aria-live="polite">
            {isThinking && <Skeleton width={12} height={12} rounded="sm" />}
            {outcome ? (outcome.status === 'success' ? 'Drill complete' : 'Drill failed') : isThinking ? 'Engine is thinking…' : 'Your move'}
          </span>
          <span className="font-mono tabular-nums flex items-center gap-2" style={{ color: theme.accentHex }}>
            {liveEvalCp !== null && (
              <span
                className="px-1.5 py-0.5 rounded text-[11px] font-bold"
                style={{ backgroundColor: `${theme.accentHex}18`, color: theme.accentHex }}
              >
                {formatEvaluation(liveEvalCp)}
              </span>
            )}
            <span>{counterText}</span>
          </span>
        </div>
        <ChessBoard
          chess={board}
          isFlipped={drill.side === 'b'}
          playerColor={drill.side}
          premoveMode="off"
          bestMoveArrow={hintArrow}
          onMakeMove={handleMove}
          disabled={!isUserTurn}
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

      {/* Panel */}
      <div className="md:col-span-5 min-h-0 flex flex-col gap-3.5 md:overflow-y-auto md:pr-1">
        {/* Checkmate & Endgame Mastery Passport */}
        <div
          data-testid="endgame-passport-card"
          className="gm-panel rounded-xl p-3.5 flex flex-col gap-2.5"
          style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: theme.textSecondary }}>
              <Award className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} />
              <span>Endgame Passport</span>
            </span>
            <span className="font-mono text-xs font-bold tabular-nums whitespace-nowrap" style={{ color: theme.accentHex }}>
              {passportStats.masteredCount}/{ENDGAME_DRILLS.length} Mastered · {passportStats.totalStars}/{passportStats.maxStars} ★
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {passportStats.byTier.map(({ tier, total, done }) => {
              const pct = total > 0 ? Math.round((done / total) * 100) : 0;
              const isSelected = tierFilter === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setTierFilter(isSelected ? 'all' : tier)}
                  className="flex flex-col gap-1 p-2 rounded-lg border text-left transition hover:opacity-90 cursor-pointer"
                  style={{
                    backgroundColor: isSelected ? `${theme.accentHex}16` : theme.cardSecondaryHex,
                    borderColor: isSelected ? theme.accentHex : theme.cardBorderHex
                  }}
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                    <span className="truncate" style={{ color: isSelected ? theme.accentHex : theme.textPrimary }}>
                      {TIER_SHORT_LABEL[tier]}
                    </span>
                    <span className="font-mono tabular-nums shrink-0" style={{ color: theme.textSecondary }}>
                      {done}/{total}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-sm overflow-hidden" style={{ backgroundColor: theme.cardHex }}>
                    <div
                      className="h-full transition-all"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: done === total && total > 0 ? '#10b981' : theme.accentHex
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {passportStats.nextUnmastered && passportStats.nextUnmastered.id !== drill.id && (
            <button
              type="button"
              onClick={() => {
                setTierFilter('all');
                setDrillId(passportStats.nextUnmastered!.id);
              }}
              className="w-full inline-flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition hover:opacity-90 cursor-pointer"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: `${theme.accentHex}45`,
                color: theme.textPrimary
              }}
            >
              <span className="truncate">
                Next unmastered: <strong style={{ color: theme.accentHex }}>{passportStats.nextUnmastered.name}</strong>
              </span>
              <span className="inline-flex items-center gap-1 font-bold shrink-0 whitespace-nowrap" style={{ color: theme.accentHex }}>
                <Play className="w-3 h-3" />
                Train
              </span>
            </button>
          )}
        </div>

        {/* Active Drill Card */}
        <div data-gm-enter className="gm-panel rounded-xl p-4 flex flex-col gap-3" style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px] font-mono font-bold">
                <span style={{ color: DIFFICULTY_COLOR[drill.difficulty] }}>{drill.difficulty.toUpperCase()}</span>
                <span style={{ color: theme.textMutedHex }}>· {drill.tier.toUpperCase()}</span>
                <span style={{ color: theme.textMutedHex }}>· YOU PLAY {drill.side === 'w' ? 'WHITE' : 'BLACK'}</span>
              </div>
              <h2 className="font-display text-base font-bold leading-tight mt-0.5" style={{ color: theme.textPrimary }}>
                {drill.name}
              </h2>
            </div>
            {renderStars(progress[drill.id]?.bestStars ?? 0, 'w-4 h-4')}
          </div>

          <div
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold"
            style={{ backgroundColor: `${theme.accentHex}14`, color: theme.accentHex, border: `1px solid ${theme.accentHex}33` }}
          >
            <Target className="w-4 h-4 shrink-0" />
            <span>
              Goal: {GOAL_LABEL[drill.goal]}
              {drill.goal === 'draw' ? ` — survive ${drill.surviveMoves} moves` : ` — par ${drill.par} moves for ★★★`}
            </span>
          </div>

          <p className="text-xs leading-relaxed" style={{ color: theme.textSecondary }}>
            {drill.summary}
          </p>
          <ul className="flex flex-col gap-1">
            {drill.tips.map(tip => (
              <li key={tip} className="text-[11px] flex gap-1.5" style={{ color: theme.textMutedHex }}>
                <span style={{ color: theme.accentHex }}>•</span>
                {tip}
              </li>
            ))}
          </ul>

          {outcome && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-bold"
              style={{
                backgroundColor: outcome.status === 'success' ? '#10b98114' : '#f43f5e14',
                color: outcome.status === 'success' ? '#10b981' : '#f43f5e',
                border: `1px solid ${outcome.status === 'success' ? '#10b98144' : '#f43f5e44'}`
              }}
            >
              <span className="flex items-center gap-1.5">
                {outcome.status === 'success' ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
                {outcome.reason}
              </span>
              {outcome.status === 'success' && renderStars(earnedStars, 'w-3.5 h-3.5')}
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] font-mono" style={{ color: theme.textMutedHex }}>
            <span>Hints used: {hintsUsed} (−1★ each)</span>
            <span>Completed: {progress[drill.id]?.completions ?? 0}×</span>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={restart}
              className="gm-3d-btn-surface flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold border transition hover:opacity-80 cursor-pointer"
              style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary }}
            >
              <span className="gm-icon3d gm-icon-spin">
                <RotateCcw className="w-3.5 h-3.5" />
              </span>
              Restart
            </button>
            <button
              type="button"
              onClick={() => setShowTablebase(s => !s)}
              className="gm-3d-btn-surface flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold border transition hover:opacity-80 cursor-pointer whitespace-nowrap"
              style={
                showTablebase
                  ? { backgroundColor: `${theme.accentHex}1f`, borderColor: theme.accentHex, color: theme.accentHex }
                  : { borderColor: theme.cardBorderHex, color: theme.textPrimary }
              }
            >
              <Database className="w-3.5 h-3.5" />
              Tablebase
            </button>
            {!outcome ? (
              <button
                type="button"
                onClick={requestHint}
                disabled={!isUserTurn || isHinting}
                aria-busy={isHinting}
                className="gm-3d-btn-surface flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold border transition hover:opacity-80 disabled:opacity-40 cursor-pointer"
                style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary }}
              >
                <span className="gm-icon3d gm-icon-pulse">
                  <Lightbulb className="w-3.5 h-3.5" />
                </span>
                Hint
              </button>
            ) : (
              <button
                type="button"
                onClick={goToNext}
                className="gm-3d-btn flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition hover:opacity-90 cursor-pointer"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                Next drill
                <span className="gm-icon3d">
                  <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </button>
            )}
          </div>

          {showTablebase && (
            <div
              className="rounded-xl p-3 border flex flex-col gap-2 text-xs"
              style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold flex items-center gap-1.5" style={{ color: theme.accentHex }}>
                  <Database className="w-3.5 h-3.5" />
                  Syzygy Tablebase ({pieceCount} pieces)
                </span>
                {tablebaseData && (
                  <span className="font-mono font-bold uppercase" style={{ color: theme.textPrimary }}>
                    {tablebaseData.category}
                    {typeof tablebaseData.dtm === 'number'
                      ? ` · DTM ${Math.abs(tablebaseData.dtm)}`
                      : typeof tablebaseData.dtz === 'number'
                      ? ` · DTZ ${Math.abs(tablebaseData.dtz)}`
                      : ''}
                  </span>
                )}
              </div>

              {pieceCount > 7 ? (
                <div style={{ color: theme.textMutedHex }}>
                  Tablebases cover up to 7 pieces. Trade down or use Engine Hint above.
                </div>
              ) : !isOnline ? (
                <div style={{ color: theme.textMutedHex }}>
                  Tablebase server unreachable offline — local Endgame Engine remains active.
                </div>
              ) : tablebaseLoading ? (
                <SyncRegion isBusy label="Querying Syzygy tablebase" className="space-y-2">
                  <InlineRefreshHairline active reserveSpace label="Querying Syzygy tablebase" />
                  <ListItemSkeleton count={3} compact />
                </SyncRegion>
              ) : tablebaseError ? (
                <div role="alert" style={{ color: '#fb7185' }}>
                  {tablebaseError}
                </div>
              ) : !tablebaseData || tablebaseData.moves.length === 0 ? (
                <div style={{ color: theme.textMutedHex }}>No tablebase lines available for this state.</div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                  {tablebaseData.moves.slice(0, 8).map(tb => (
                    <button
                      key={tb.uci}
                      type="button"
                      disabled={!isUserTurn}
                      onClick={() =>
                        handleMove({
                          from: tb.uci.slice(0, 2) as Square,
                          to: tb.uci.slice(2, 4) as Square,
                          promotion: tb.uci.length > 4 ? tb.uci[4] : undefined
                        })
                      }
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-left transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
                    >
                      <span className="font-mono font-bold" style={{ color: theme.textPrimary }}>{tb.san}</span>
                      <span
                        className="font-mono text-[10px] font-bold uppercase"
                        style={{
                          color:
                            tb.category === 'loss'
                              ? '#10b981'
                              : tb.category === 'draw'
                              ? '#f59e0b'
                              : '#f43f5e'
                        }}
                      >
                        {tb.category === 'loss' ? 'Win' : tb.category === 'win' ? 'Loss' : tb.category}
                        {typeof tb.dtz === 'number' ? ` ${Math.abs(tb.dtz)}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Drill list with Tier Filter */}
        <div className="gm-panel rounded-xl p-2 flex flex-col gap-1.5" style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}>
          <div className="flex items-center gap-1 px-1 pt-0.5 overflow-x-auto">
            {([
              { id: 'all', label: `All (${ENDGAME_DRILLS.length})` },
              { id: 'Foundations', label: 'Foundations' },
              { id: 'Technical Endings', label: 'Technical' },
              { id: 'Master Conversions', label: 'Master' }
            ] as const).map(tab => {
              const active = tierFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTierFilter(tab.id)}
                  className="px-2 py-1 rounded-md text-[10px] font-bold whitespace-nowrap shrink-0 transition cursor-pointer"
                  style={
                    active
                      ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                      : { backgroundColor: theme.cardSecondaryHex, color: theme.textSecondary }
                  }
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-1 max-h-72 overflow-y-auto">
            {visibleDrills.map(d => {
              const selected = d.id === drill.id;
              const best = progress[d.id]?.bestStars ?? 0;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDrillId(d.id)}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition cursor-pointer"
                  style={{
                    backgroundColor: selected ? `${theme.accentHex}1f` : 'transparent',
                    border: `1px solid ${selected ? `${theme.accentHex}66` : 'transparent'}`
                  }}
                >
                  <span className="min-w-0 flex items-center gap-2">
                    {best >= 1 ? (
                      <Check className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <Flag className="w-3.5 h-3.5 shrink-0" style={{ color: DIFFICULTY_COLOR[d.difficulty] }} />
                    )}
                    <span className="min-w-0">
                      <span className="block text-xs font-bold truncate" style={{ color: selected ? theme.accentHex : theme.textPrimary }}>
                        {d.name}
                      </span>
                      <span className="block text-[10px] font-mono truncate" style={{ color: theme.textMutedHex }}>
                        {TIER_SHORT_LABEL[d.tier]} · {d.difficulty} · {GOAL_LABEL[d.goal]}
                      </span>
                    </span>
                  </span>
                  {renderStars(best)}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

