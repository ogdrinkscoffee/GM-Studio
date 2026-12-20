import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import confetti from 'canvas-confetti';
import {
  Bot,
  CheckCircle2,
  Clock,
  Flame,
  RotateCcw,
  Swords,
  Trophy,
  X,
  Zap
} from 'lucide-react';
import { ChessBoard, getBoardMaxWidthPx } from './ChessBoard';
import {
  MobileActionBar,
  MobileActionItem,
  MobileBoardTopBar,
  useImmersiveBoardMode
} from './MobileNativeUI';
import { useAppTheme } from '../context/ThemeContext';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { computeLockedBoardOffsetPx, useViewportInfo } from '../hooks/useViewportTier';
import { PUZZLE_DATABASE } from '../engine/puzzles';
import { recordPuzzleSolvedToday } from '../engine/dailyPuzzleStreak';
import { Puzzle } from '../types/chess';
import { sounds } from '../utils/sound';
import { Skeleton } from './ui/Skeleton';

type BattlePhase = 'SETUP' | 'PLAYING' | 'FINISHED';
type BattleDurationSec = 90 | 180;
type RivalTierId = 'club' | 'tactician' | 'master';

interface RivalTier {
  id: RivalTierId;
  name: string;
  elo: number;
  solveIntervalMs: number;
  tagline: string;
}

const RIVAL_TIERS: RivalTier[] = [
  {
    id: 'club',
    name: 'Club Bot',
    elo: 1200,
    solveIntervalMs: 11200,
    tagline: 'Steady pace (~5 puzzles/min). Great warm-up race.'
  },
  {
    id: 'tactician',
    name: 'Tactician Bot',
    elo: 1600,
    solveIntervalMs: 7600,
    tagline: 'Sharp mid-speed calculator (~8 puzzles/min).'
  },
  {
    id: 'master',
    name: 'Master Bot',
    elo: 2050,
    solveIntervalMs: 5200,
    tagline: 'Relentless speed-tactician (~11+ puzzles/min).'
  }
];

interface BattleStats {
  wins: number;
  losses: number;
  ties: number;
  bestScore: number;
}

const BATTLE_STATS_KEY = 'gm_puzzle_battle_stats_v1';

function loadBattleStats(): BattleStats {
  try {
    const raw = localStorage.getItem(BATTLE_STATS_KEY);
    if (!raw) return { wins: 0, losses: 0, ties: 0, bestScore: 0 };
    const parsed = JSON.parse(raw);
    return {
      wins: Number(parsed?.wins) || 0,
      losses: Number(parsed?.losses) || 0,
      ties: Number(parsed?.ties) || 0,
      bestScore: Number(parsed?.bestScore) || 0
    };
  } catch {
    return { wins: 0, losses: 0, ties: 0, bestScore: 0 };
  }
}

function saveBattleStats(next: BattleStats) {
  try {
    localStorage.setItem(BATTLE_STATS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function buildBattleDeck(): Puzzle[] {
  const sorted = [...PUZZLE_DATABASE].sort((a, b) => a.rating - b.rating);
  const deck: Puzzle[] = [];
  // Shuffle gently inside small rating windows so each race escalates smoothly with fresh boards
  for (let i = 0; i < sorted.length; i += 6) {
    const slice = sorted.slice(i, i + 6);
    for (let j = slice.length - 1; j > 0; j--) {
      const k = Math.floor(Math.random() * (j + 1));
      [slice[j], slice[k]] = [slice[k], slice[j]];
    }
    deck.push(...slice);
  }
  return deck;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

interface PuzzleBattleViewProps {
  onRatingChange?: (newElo: number, solved?: boolean) => void;
  userPuzzleElo?: number;
}

export const PuzzleBattleView: React.FC<PuzzleBattleViewProps> = ({
  onRatingChange,
  userPuzzleElo = 1200
}) => {
  const { theme, settings } = useAppTheme();
  const { isPhone, isTablet, isTabletLandscape, height: viewportHeight } = useViewportInfo();
  const viewRef = useSpatialView<HTMLDivElement>();
  const boardPlateMaxWidth = `${getBoardMaxWidthPx(settings.boardSize)}px`;

  const [phase, setPhase] = useState<BattlePhase>('SETUP');
  useImmersiveBoardMode(isPhone && phase !== 'SETUP');
  const [durationSec, setDurationSec] = useState<BattleDurationSec>(90);
  const [rivalId, setRivalId] = useState<RivalTierId>('tactician');
  const [stats, setStats] = useState<BattleStats>(() => loadBattleStats());

  const [deck, setDeck] = useState<Puzzle[]>(() => buildBattleDeck());
  const [deckIdx, setDeckIdx] = useState<number>(0);
  const [chess, setChess] = useState<Chess>(() => new Chess(deck[0].fen));
  const [moveIndex, setMoveIndex] = useState<number>(0);
  const [boardLocked, setBoardLocked] = useState<boolean>(false);

  const [secondsLeft, setSecondsLeft] = useState<number>(90);
  const [userScore, setUserScore] = useState<number>(0);
  const [rivalScore, setRivalScore] = useState<number>(0);
  const [strikes, setStrikes] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [bestStreak, setBestStreak] = useState<number>(0);
  const [lastFlash, setLastFlash] = useState<'correct' | 'wrong' | null>(null);
  const [endReason, setEndReason] = useState<'time' | 'strikes'>('time');

  const rival = useMemo(() => RIVAL_TIERS.find(r => r.id === rivalId) ?? RIVAL_TIERS[1], [rivalId]);
  const currentPuzzle = deck[deckIdx] ?? deck[0];

  const matchGenRef = useRef<number>(0);
  const timeoutRef = useRef<number | null>(null);
  const userScoreRef = useRef<number>(0);
  const rivalScoreRef = useRef<number>(0);
  const finishedRecordedRef = useRef<boolean>(false);

  userScoreRef.current = userScore;
  rivalScoreRef.current = rivalScore;

  const clearPendingTimeout = () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  useEffect(() => clearPendingTimeout, []);

  const finalizeMatch = (reason: 'time' | 'strikes', finalUserScore: number, finalRivalScore: number) => {
    if (finishedRecordedRef.current) return;
    finishedRecordedRef.current = true;
    clearPendingTimeout();
    setBoardLocked(true);
    setEndReason(reason);
    setPhase('FINISHED');

    const didWin = reason !== 'strikes' && finalUserScore > finalRivalScore;
    const isTie = reason !== 'strikes' && finalUserScore === finalRivalScore;

    const nextStats: BattleStats = {
      wins: stats.wins + (didWin ? 1 : 0),
      losses: stats.losses + (!didWin && !isTie ? 1 : 0),
      ties: stats.ties + (isTie ? 1 : 0),
      bestScore: Math.max(stats.bestScore, finalUserScore)
    };
    setStats(nextStats);
    saveBattleStats(nextStats);

    if (didWin) {
      sounds.playCheck();
      try {
        confetti({
          particleCount: 55,
          spread: 70,
          origin: { y: 0.65 },
          colors: ['#10b981', '#3b82f6', '#f59e0b']
        });
      } catch {
        // ignore confetti error
      }
    }
  };

  const startBattle = () => {
    clearPendingTimeout();
    matchGenRef.current += 1;
    finishedRecordedRef.current = false;

    const freshDeck = buildBattleDeck();
    setDeck(freshDeck);
    setDeckIdx(0);
    setChess(new Chess(freshDeck[0].fen));
    setMoveIndex(0);
    setBoardLocked(false);

    setSecondsLeft(durationSec);
    setUserScore(0);
    setRivalScore(0);
    userScoreRef.current = 0;
    rivalScoreRef.current = 0;
    setStrikes(0);
    setStreak(0);
    setBestStreak(0);
    setLastFlash(null);
    setEndReason('time');
    setPhase('PLAYING');
    sounds.playMove();
  };

  // Countdown clock during battle
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const id = window.setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          window.clearInterval(id);
          finalizeMatch('time', userScoreRef.current, rivalScoreRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Rival bot scoring cadence during battle
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const id = window.setInterval(() => {
      setRivalScore(prev => {
        const next = prev + 1;
        rivalScoreRef.current = next;
        return next;
      });
    }, rival.solveIntervalMs);
    return () => window.clearInterval(id);
  }, [phase, rival.solveIntervalMs]);

  const advanceToPuzzle = (nextIndex: number) => {
    const safeIdx = nextIndex % deck.length;
    const nextPuz = deck[safeIdx];
    setDeckIdx(safeIdx);
    setChess(new Chess(nextPuz.fen));
    setMoveIndex(0);
    setBoardLocked(false);
    setLastFlash(null);
  };

  const handleMove = ({ from, to, promotion }: { from: Square; to: Square; promotion?: string }) => {
    if (phase !== 'PLAYING' || boardLocked) return false;
    const expectedUci = currentPuzzle.moves[moveIndex];
    if (!expectedUci) return false;

    const nextBoard = new Chess(chess.fen());
    let mv;
    try {
      mv = nextBoard.move({ from, to, promotion: promotion || 'q' });
    } catch {
      return false;
    }
    if (!mv) return false;

    const expectedFrom = expectedUci.slice(0, 2);
    const expectedTo = expectedUci.slice(2, 4);
    const expectedPromo = expectedUci.length > 4 ? expectedUci[4] : undefined;
    const isExactMatch =
      from === expectedFrom &&
      to === expectedTo &&
      (!expectedPromo || (promotion || 'q') === expectedPromo);
    const isAltMate = nextBoard.isCheckmate();

    if (isExactMatch || isAltMate) {
      setChess(nextBoard);
      const nextMoveIdx = moveIndex + 1;
      const gen = matchGenRef.current;

      if (isAltMate || nextMoveIdx >= currentPuzzle.moves.length) {
        sounds.playCheck();
        setBoardLocked(true);
        setLastFlash('correct');
        const nextScore = userScore + 1;
        const nextStreak = streak + 1;
        setUserScore(nextScore);
        userScoreRef.current = nextScore;
        setStreak(nextStreak);
        setBestStreak(prev => Math.max(prev, nextStreak));
        recordPuzzleSolvedToday({ isDailyChallenge: false });
        onRatingChange?.(userPuzzleElo, true);

        timeoutRef.current = window.setTimeout(() => {
          if (gen !== matchGenRef.current) return;
          advanceToPuzzle(deckIdx + 1);
        }, 210);
      } else {
        sounds.playMove();
        setMoveIndex(nextMoveIdx);
        setBoardLocked(true);
        timeoutRef.current = window.setTimeout(() => {
          if (gen !== matchGenRef.current) return;
          const oppUci = currentPuzzle.moves[nextMoveIdx];
          const oppFrom = oppUci.slice(0, 2) as Square;
          const oppTo = oppUci.slice(2, 4) as Square;
          const oppPromo = oppUci.length > 4 ? oppUci[4] : undefined;
          const afterOpp = new Chess(nextBoard.fen());
          try {
            afterOpp.move({ from: oppFrom, to: oppTo, promotion: oppPromo });
          } catch {
            // fallback skip puzzle if malformed
            advanceToPuzzle(deckIdx + 1);
            return;
          }
          setChess(afterOpp);
          sounds.playMove();
          setMoveIndex(nextMoveIdx + 1);
          setBoardLocked(false);
        }, 220);
      }
      return true;
    }

    // Wrong move -> Strike
    sounds.playBlunder();
    setBoardLocked(true);
    setLastFlash('wrong');
    setStreak(0);
    const nextStrikes = strikes + 1;
    setStrikes(nextStrikes);
    const gen = matchGenRef.current;

    if (nextStrikes >= 3) {
      timeoutRef.current = window.setTimeout(() => {
        if (gen !== matchGenRef.current) return;
        finalizeMatch('strikes', userScoreRef.current, rivalScoreRef.current);
      }, 280);
    } else {
      timeoutRef.current = window.setTimeout(() => {
        if (gen !== matchGenRef.current) return;
        advanceToPuzzle(deckIdx + 1);
      }, 260);
    }
    return false;
  };

  const maxRaceLead = Math.max(8, userScore, rivalScore);
  const userBarPct = Math.min(100, Math.round((userScore / maxRaceLead) * 100));
  const rivalBarPct = Math.min(100, Math.round((rivalScore / maxRaceLead) * 100));
  const battleWon = endReason !== 'strikes' && userScore > rivalScore;
  const battleTie = endReason !== 'strikes' && userScore === rivalScore;

  if (isPhone && phase !== 'SETUP') {
    const phoneActions: MobileActionItem[] =
      phase === 'PLAYING'
        ? [
            {
              id: 'setup',
              label: 'Setup',
              icon: <Swords className="w-4 h-4" />,
              onClick: () => {
                clearPendingTimeout();
                setPhase('SETUP');
              }
            },
            {
              id: 'end-early',
              label: 'End Race',
              icon: <X className="w-4 h-4" />,
              tone: 'danger',
              onClick: () => finalizeMatch('time', userScore, rivalScore)
            }
          ]
        : [
            {
              id: 'rematch',
              label: 'Rematch',
              icon: <RotateCcw className="w-4 h-4" />,
              tone: 'accent',
              onClick: startBattle
            },
            {
              id: 'change-rival',
              label: 'Setup',
              icon: <Swords className="w-4 h-4" />,
              onClick: () => setPhase('SETUP')
            }
          ];

    return (
      <div
        ref={viewRef}
        className="h-[100dvh] w-full flex flex-col overflow-hidden select-none"
        style={{ backgroundColor: 'var(--gm-bg)', color: theme.textPrimary }}
      >
        <MobileBoardTopBar
          title="Puzzle Battle"
          subtitle={`#${deckIdx + 1} · Rated ${currentPuzzle.rating} · ${currentPuzzle.playerColor === 'w' ? 'White' : 'Black'} to move`}
          onBack={() => {
            clearPendingTimeout();
            setPhase('SETUP');
          }}
          backAriaLabel="Back to Battle Setup"
          rightContent={
            <div
              className="font-mono text-sm font-extrabold px-2.5 py-1 rounded-lg border tabular-nums mr-1"
              style={{
                backgroundColor: secondsLeft <= 15 && phase === 'PLAYING' ? 'rgba(244, 63, 94, 0.16)' : theme.cardSecondaryHex,
                borderColor: secondsLeft <= 15 && phase === 'PLAYING' ? 'rgba(244, 63, 94, 0.5)' : theme.cardBorderHex,
                color: secondsLeft <= 15 && phase === 'PLAYING' ? '#fb7185' : theme.textPrimary
              }}
            >
              {formatClock(secondsLeft)}
            </div>
          }
        />

        {/* Compact You vs Rival Race HUD */}
        <div
          className="px-2.5 py-1.5 border-b flex flex-col gap-1.5 shrink-0"
          style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider">You</span>
              <span className="font-mono text-base font-extrabold tabular-nums" style={{ color: theme.accentHex }}>
                {userScore}
              </span>
              <div className="flex items-center gap-0.5 ml-1" aria-label={`Strikes: ${strikes} of 3`}>
                {[0, 1, 2].map(i => (
                  <span
                    key={i}
                    className="w-4 h-4 rounded border flex items-center justify-center text-[9px] font-bold"
                    style={{
                      backgroundColor: i < strikes ? 'rgba(244, 63, 94, 0.2)' : theme.cardSecondaryHex,
                      borderColor: i < strikes ? 'rgba(244, 63, 94, 0.6)' : theme.cardBorderHex,
                      color: i < strikes ? '#fb7185' : theme.textMutedHex
                    }}
                  >
                    {i < strikes ? <X className="w-2.5 h-2.5" /> : '·'}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-mono text-base font-extrabold tabular-nums">{rivalScore}</span>
              <span className="text-[11px] font-bold flex items-center gap-1" style={{ color: theme.textSecondary }}>
                <Bot className="w-3.5 h-3.5" />
                <span>{rival.name}</span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 items-center">
            <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: theme.cardSecondaryHex }}>
              <div className="h-full transition-all duration-200" style={{ width: `${userBarPct}%`, backgroundColor: theme.accentHex }} />
            </div>
            <div className="h-1.5 rounded-full overflow-hidden flex justify-end" style={{ backgroundColor: theme.cardSecondaryHex }}>
              <div className="h-full transition-all duration-200" style={{ width: `${rivalBarPct}%`, backgroundColor: '#f59e0b' }} />
            </div>
          </div>
        </div>

        {/* Edge-to-edge Chessboard */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center">
          <ChessBoard
            chess={chess}
            isFlipped={currentPuzzle.playerColor === 'b'}
            disabled={phase !== 'PLAYING' || boardLocked}
            onMakeMove={handleMove}
            edgeToEdge
            maxViewportHeightOffsetPx={computeLockedBoardOffsetPx('phone', viewportHeight, {
              hasSecondaryBanner: true
            })}
          />
        </div>

        {/* Status / Verdict Strip */}
        <div
          className="px-3 py-1.5 border-t flex items-center justify-between gap-2 text-xs shrink-0"
          style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
        >
          {phase === 'FINISHED' ? (
            <>
              <span className="font-bold flex items-center gap-1.5 truncate">
                <Trophy className="w-3.5 h-3.5 shrink-0" style={{ color: battleWon ? '#34d399' : theme.accentHex }} />
                <span className="truncate">
                  {battleWon
                    ? `Victory ${userScore}–${rivalScore}!`
                    : battleTie
                    ? `Draw ${userScore}–${rivalScore}`
                    : endReason === 'strikes'
                    ? `Knocked out (${userScore}–${rivalScore})`
                    : `${rival.name} wins ${rivalScore}–${userScore}`}
                </span>
              </span>
              <span className="font-mono text-[11px] font-bold tabular-nums shrink-0" style={{ color: theme.accentHex }}>
                Streak {bestStreak}
              </span>
            </>
          ) : lastFlash === 'correct' ? (
            <span className="font-bold flex items-center gap-1.5 text-emerald-400" aria-busy="true">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Solved! Next tactic</span>
              <Skeleton className="w-10 h-2 rounded-sm shrink-0" />
            </span>
          ) : lastFlash === 'wrong' ? (
            <span className="font-bold flex items-center gap-1.5 text-rose-400">
              <X className="w-3.5 h-3.5 shrink-0" />
              <span>Strike {strikes}/3 — next tactic...</span>
            </span>
          ) : (
            <>
              <span className="flex items-center gap-1.5 font-semibold truncate">
                <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="tabular-nums">Combo {streak}</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums shrink-0" style={{ color: theme.textSecondary }}>
                {Math.ceil((currentPuzzle.moves.length - moveIndex) / 2)} move{Math.ceil((currentPuzzle.moves.length - moveIndex) / 2) === 1 ? '' : 's'} left
              </span>
            </>
          )}
        </div>

        <MobileActionBar items={phoneActions} />
      </div>
    );
  }

  return (
    <div ref={viewRef} className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex flex-col gap-4" style={{ color: theme.textPrimary }}>
      {phase === 'SETUP' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          <section
            className="md:col-span-7 rounded-2xl border p-5 flex flex-col gap-4"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold flex items-center gap-2">
                <Swords className="w-5 h-5" style={{ color: theme.accentHex }} />
                <span>Puzzle Battle · Speed Race</span>
              </h2>
              <p className="text-xs sm:text-sm mt-1" style={{ color: theme.textSecondary }}>
                Race head-to-head against an AI tactician. Solve faster, build a combo streak, and stay under 3 strikes.
              </p>
            </div>

            {/* Clock Format */}
            <div className="flex flex-col gap-2">
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                Match Clock
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {([90, 180] as BattleDurationSec[]).map(sec => {
                  const active = durationSec === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setDurationSec(sec)}
                      className="p-3 rounded-xl border text-left cursor-pointer transition flex items-center justify-between"
                      style={{
                        backgroundColor: active ? `${theme.accentHex}18` : theme.cardSecondaryHex,
                        borderColor: active ? theme.accentHex : theme.cardBorderHex
                      }}
                    >
                      <div>
                        <div className="font-bold text-sm">{sec === 90 ? '90s Blitz' : '3m Standard'}</div>
                        <div className="text-[11px]" style={{ color: theme.textSecondary }}>
                          {sec === 90 ? 'Sprint tactics' : 'Endurance race'}
                        </div>
                      </div>
                      <Clock className="w-4 h-4 shrink-0" style={{ color: active ? theme.accentHex : theme.textMutedHex }} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Rival Bot */}
            <div className="flex flex-col gap-2">
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                Choose Rival Bot
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {RIVAL_TIERS.map(tier => {
                  const active = rivalId === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => setRivalId(tier.id)}
                      className="p-3 rounded-xl border text-left cursor-pointer transition flex flex-col gap-1"
                      style={{
                        backgroundColor: active ? `${theme.accentHex}18` : theme.cardSecondaryHex,
                        borderColor: active ? theme.accentHex : theme.cardBorderHex
                      }}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs sm:text-sm">{tier.name}</span>
                        <span className="font-mono text-[11px] font-bold tabular-nums" style={{ color: theme.accentHex }}>
                          {tier.elo}
                        </span>
                      </div>
                      <div className="text-[11px] leading-snug" style={{ color: theme.textSecondary }}>
                        {tier.tagline}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={startBattle}
              className="gm-3d-btn inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl font-bold text-sm whitespace-nowrap shrink-0 cursor-pointer"
              style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
            >
              <Zap className="w-4 h-4" />
              <span>Start Puzzle Battle</span>
            </button>
          </section>

          {/* Lifetime Record Card */}
          <aside
            className="md:col-span-5 rounded-2xl border p-5 flex flex-col gap-4"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <div className="flex items-center gap-2 font-display font-extrabold text-sm">
              <Trophy className="w-4 h-4" style={{ color: theme.accentHex }} />
              <span>Your Battle Record</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 font-mono tabular-nums">
              <div className="p-3 rounded-xl" style={{ backgroundColor: theme.cardSecondaryHex }}>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                  Best Score
                </div>
                <div className="text-2xl font-extrabold mt-0.5" style={{ color: theme.accentHex }}>
                  {stats.bestScore}
                </div>
              </div>
              <div className="p-3 rounded-xl" style={{ backgroundColor: theme.cardSecondaryHex }}>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                  W / L / T
                </div>
                <div className="text-xl font-extrabold mt-0.5">
                  {stats.wins}-{stats.losses}-{stats.ties}
                </div>
              </div>
            </div>

            <ul className="text-xs space-y-1.5" style={{ color: theme.textSecondary }}>
              <li>• Puzzles start fast and climb in tactical difficulty with every solve.</li>
              <li>• 3 wrong moves immediately end your run by knockout.</li>
              <li>• Every solve inside Battle also counts toward your Daily Puzzle Streak.</li>
            </ul>
          </aside>
        </div>
      )}

      {phase !== 'SETUP' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-5 items-start">
          {/* Board Column */}
          <div className="md:col-span-7 flex flex-col items-center">
            <div className="w-full flex flex-col gap-2.5" style={{ maxWidth: boardPlateMaxWidth }}>
              {/* Live Versus Race HUD */}
              <div
                className="rounded-2xl border p-3 flex flex-col gap-2"
                style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider">You</span>
                    <span className="font-mono text-lg font-extrabold tabular-nums" style={{ color: theme.accentHex }}>
                      {userScore}
                    </span>
                    <div className="flex items-center gap-1 ml-1" aria-label={`Strikes: ${strikes} of 3`}>
                      {[0, 1, 2].map(i => (
                        <span
                          key={i}
                          className="w-5 h-5 rounded-md border flex items-center justify-center text-[10px] font-bold"
                          style={{
                            backgroundColor: i < strikes ? 'rgba(244, 63, 94, 0.2)' : theme.cardSecondaryHex,
                            borderColor: i < strikes ? 'rgba(244, 63, 94, 0.6)' : theme.cardBorderHex,
                            color: i < strikes ? '#fb7185' : theme.textMutedHex
                          }}
                        >
                          {i < strikes ? <X className="w-3 h-3" /> : '·'}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div
                    className="font-mono text-base sm:text-lg font-extrabold px-3 py-1 rounded-xl border tabular-nums"
                    style={{
                      backgroundColor: secondsLeft <= 15 && phase === 'PLAYING' ? 'rgba(244, 63, 94, 0.16)' : theme.cardSecondaryHex,
                      borderColor: secondsLeft <= 15 && phase === 'PLAYING' ? 'rgba(244, 63, 94, 0.5)' : theme.cardBorderHex,
                      color: secondsLeft <= 15 && phase === 'PLAYING' ? '#fb7185' : theme.textPrimary
                    }}
                  >
                    {formatClock(secondsLeft)}
                  </div>

                  <div className="flex items-center gap-2 text-right">
                    <span className="font-mono text-lg font-extrabold tabular-nums">
                      {rivalScore}
                    </span>
                    <span className="text-xs font-bold flex items-center gap-1" style={{ color: theme.textSecondary }}>
                      <Bot className="w-3.5 h-3.5" />
                      <span>{rival.name}</span>
                    </span>
                  </div>
                </div>

                {/* Head-to-head race meter */}
                <div className="grid grid-cols-2 gap-2 items-center">
                  <div className="h-2 rounded-md overflow-hidden" style={{ backgroundColor: theme.cardSecondaryHex }}>
                    <div
                      className="h-full transition-all duration-200"
                      style={{ width: `${userBarPct}%`, backgroundColor: theme.accentHex }}
                    />
                  </div>
                  <div className="h-2 rounded-md overflow-hidden flex justify-end" style={{ backgroundColor: theme.cardSecondaryHex }}>
                    <div
                      className="h-full transition-all duration-200"
                      style={{ width: `${rivalBarPct}%`, backgroundColor: '#f59e0b' }}
                    />
                  </div>
                </div>
              </div>

              <ChessBoard
                chess={chess}
                isFlipped={currentPuzzle.playerColor === 'b'}
                disabled={phase !== 'PLAYING' || boardLocked}
                onMakeMove={handleMove}
                maxViewportHeightOffsetPx={
                  isTablet
                    ? computeLockedBoardOffsetPx('tablet', viewportHeight, { tabletLandscape: isTabletLandscape })
                    : undefined
                }
              />
            </div>
          </div>

          {/* Right Status / Summary Column */}
          <div className="md:col-span-5 flex flex-col gap-3 md:max-h-[calc(100dvh-130px)] md:overflow-y-auto md:pr-1">
            {phase === 'PLAYING' && (
              <div
                className="rounded-2xl border p-4 flex flex-col gap-3"
                style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                    Puzzle #{deckIdx + 1} · {currentPuzzle.playerColor === 'w' ? 'White to Move' : 'Black to Move'}
                  </div>
                  <span className="font-mono text-xs font-bold tabular-nums" style={{ color: theme.accentHex }}>
                    Rated {currentPuzzle.rating}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl flex items-center gap-2" style={{ backgroundColor: theme.cardSecondaryHex }}>
                    <Flame className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-[10px] uppercase" style={{ color: theme.textMutedHex }}>Combo Streak</div>
                      <div className="font-mono font-extrabold text-sm tabular-nums">{streak}</div>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl flex items-center gap-2" style={{ backgroundColor: theme.cardSecondaryHex }}>
                    <Zap className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} />
                    <div>
                      <div className="text-[10px] uppercase" style={{ color: theme.textMutedHex }}>Moves Left</div>
                      <div className="font-mono font-extrabold text-sm tabular-nums">
                        {Math.ceil((currentPuzzle.moves.length - moveIndex) / 2)}
                      </div>
                    </div>
                  </div>
                </div>

                {lastFlash === 'correct' && (
                  <div className="p-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 bg-emerald-500/15 text-emerald-400" aria-busy="true">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Solved! Advancing</span>
                    </span>
                    <Skeleton className="w-14 h-2 rounded-sm shrink-0" />
                  </div>
                )}
                {lastFlash === 'wrong' && (
                  <div className="p-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-rose-500/15 text-rose-400">
                    <X className="w-4 h-4 shrink-0" />
                    <span>Strike {strikes}/3 — moving to next puzzle</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => finalizeMatch('time', userScore, rivalScore)}
                  className="mt-1 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: theme.cardSecondaryHex,
                    borderColor: theme.cardBorderHex,
                    color: theme.textSecondary
                  }}
                >
                  End Race Early
                </button>
              </div>
            )}

            {phase === 'FINISHED' && (
              <div
                className="rounded-2xl border p-5 flex flex-col gap-4"
                style={{
                  backgroundColor: battleWon ? 'rgba(16, 185, 129, 0.12)' : theme.cardHex,
                  borderColor: battleWon ? 'rgba(16, 185, 129, 0.5)' : theme.cardBorderHex
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-display text-lg font-extrabold flex items-center gap-2">
                    <Trophy className="w-5 h-5" style={{ color: battleWon ? '#34d399' : theme.accentHex }} />
                    <span>
                      {battleWon ? 'Victory!' : battleTie ? 'Dead Heat Tie!' : endReason === 'strikes' ? 'Knocked Out (3 Strikes)' : `${rival.name} Wins`}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-bold tabular-nums" style={{ color: theme.textMutedHex }}>
                    {endReason === 'strikes' ? '3/3 Strikes' : "Time's Up"}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 font-mono text-center tabular-nums">
                  <div className="p-3 rounded-xl" style={{ backgroundColor: theme.cardSecondaryHex }}>
                    <div className="text-[10px]" style={{ color: theme.textMutedHex }}>You</div>
                    <div className="text-xl font-extrabold" style={{ color: theme.accentHex }}>{userScore}</div>
                  </div>
                  <div className="p-3 rounded-xl" style={{ backgroundColor: theme.cardSecondaryHex }}>
                    <div className="text-[10px]" style={{ color: theme.textMutedHex }}>{rival.name}</div>
                    <div className="text-xl font-extrabold">{rivalScore}</div>
                  </div>
                  <div className="p-3 rounded-xl" style={{ backgroundColor: theme.cardSecondaryHex }}>
                    <div className="text-[10px]" style={{ color: theme.textMutedHex }}>Best Streak</div>
                    <div className="text-xl font-extrabold">{bestStreak}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={startBattle}
                    className="gm-3d-btn inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer flex-1"
                    style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Rematch</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhase('SETUP')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl border font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer flex-1"
                    style={{
                      backgroundColor: theme.cardSecondaryHex,
                      borderColor: theme.cardBorderHex,
                      color: theme.textPrimary
                    }}
                  >
                    <span>Change Rival</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
