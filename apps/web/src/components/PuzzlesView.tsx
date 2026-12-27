import React, { useState, useEffect, useRef, useMemo } from 'react';
import { HorizontalScrollRow } from './HorizontalScrollRow';
import {
  CoachCardSkeleton,
  InlineRefreshHairline,
  SyncRegion
} from './ui/Skeleton';
import { CountUp } from './ui/CountUp';
import { Chess, Square } from 'chess.js';
import confetti from 'canvas-confetti';
import { GameHistoryItem, Puzzle, PuzzleCategory, MoveClassification } from '../types/chess';
import {
  PUZZLE_DATABASE,
  PUZZLE_CATEGORIES,
  PUZZLE_TACTICAL_THEME_OPTIONS,
  PuzzleDifficultyBand,
  PuzzleTacticalTheme,
  Glicko2State,
  PuzzleEngineVerification,
  getFilteredPuzzle,
  getPuzzleRushSequence,
  normalizePuzzleCategory,
  normalizePuzzleTacticalTheme,
  loadPuzzleGlicko2State,
  savePuzzleGlicko2State,
  updateGlicko2PuzzleRating,
  verifyPuzzleWithEngine,
  fetchDailyLichessPuzzle
} from '../engine/puzzles';
import { decodeMoveReasons, evaluateBoard, formatEvaluation, MATE_SCORE_BASE } from '../engine/chessEngine';
import { classifyMove } from '../engine/moveClassifier';
import { ChessBoard, getBoardMaxWidthPx } from './ChessBoard';
import { DlcPackBanner } from './DlcPackBanner';
import { MoveClassificationBadge, CLASSIFICATION_META } from './MoveClassificationBadge';
import { hasOpenModalDialog, isEditableEventTarget } from '../engine/keyboardShortcuts';
import { buildClientLocalMoveExplanation } from '../engine/localCoach';
import { readErrorFromResponse } from '../utils/problemDetails';
import { sounds } from '../utils/sound';
import {
  Flame,
  Lightbulb,
  RotateCcw,
  ArrowRight,
  Trophy,
  Target,
  Zap,
  Layers,
  ChevronLeft,
  ChevronRight,
  SkipBack,
  SkipForward,
  Clock,
  Sparkles,
  Search,
  Calendar,
  Bot,
  Check,
  Repeat,
  SlidersHorizontal,
  Eye,
  Pause,
  Play,
  ExternalLink
} from 'lucide-react';
import { useAppTheme, useBoardRuntime } from '../context/ThemeContext';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { computeLockedBoardOffsetPx, useViewportInfo } from '../hooks/useViewportTier';
import {
  HorizontalMoveTicker,
  MobileActionBar,
  MobileBoardTopBar,
  MobileBottomSheet,
  TickerMoveItem,
  useImmersiveBoardMode
} from './MobileNativeUI';
import { getCachedDailyPuzzle } from '../engine/puzzles';
import {
  DAILY_STREAK_STORAGE_KEY,
  DailyStreakSummary,
  computeDailyPuzzleStreak,
  loadDailyPuzzleStreakState,
  recordPuzzleSolvedToday
} from '../engine/dailyPuzzleStreak';
import { PROGRESS_EVENT } from '../engine/progressEvents';
import {
  createPuzzleSession,
  getHintLevel,
  isFirstTryClean,
  puzzleSessionReducer,
  PuzzleSessionState
} from '../engine/puzzleSession';
import { serializePgnTree } from '../engine/pgnTree';
import {
  PUZZLE_STREAK_BEST_KEY,
  WOODPECKER_SETS,
  WoodpeckerProgress,
  WoodpeckerSetId,
  createDefaultWoodpeckerProgress,
  getPuzzleStreakNext,
  getWoodpeckerPuzzles,
  loadWoodpeckerProgress,
  saveWoodpeckerProgress
} from '../engine/woodpecker';
import { loadBustedBlunderIds, saveBustedBlunderId } from '../engine/blunderBuster';
import {
  UnifiedQueueFilter,
  UnifiedReviewQueueItem,
  buildUnifiedReviewQueue
} from '../engine/postGameLoop';

type PuzzleArenaMode = 'adaptive' | 'streak' | 'woodpecker' | 'rush' | 'review';
type RushVariant = '3min' | '5min' | 'survival';

const REVIEW_QUEUE_STORAGE_KEY = 'chess_puzzle_review_queue_v1';
const RUSH_BEST_STORAGE_KEY = 'chess_puzzle_rush_best_v1';

interface PuzzlesViewProps {
  userPuzzleElo: number;
  userPuzzleRd?: number;
  userPuzzleVolatility?: number;
  initialTheme?: string;
  initialDailyRequestKey?: number;
  initialReviewRequestKey?: number;
  matches?: GameHistoryItem[];
  onRatingChange: (
    newElo: number,
    solved?: boolean,
    glicko?: { rd: number; volatility: number }
  ) => void;
  onAnalyzeInAnalysisBoard?: (fen: string, pgn: string) => void;
  onReviewGameById?: (gameId: string) => void;
}

export const PuzzlesView: React.FC<PuzzlesViewProps> = ({
  userPuzzleElo,
  userPuzzleRd,
  userPuzzleVolatility,
  initialTheme,
  initialDailyRequestKey,
  initialReviewRequestKey,
  matches = [],
  onRatingChange,
  onAnalyzeInAnalysisBoard,
  onReviewGameById
}) => {
  const { theme: currentTheme, settings: appSettings } = useAppTheme();
  const { hideBoardPlating } = useBoardRuntime();
  const viewRef = useSpatialView<HTMLDivElement>();
  const {
    tier: viewportTier,
    height: viewportHeight,
    isPhone: isPhoneViewport,
    isTablet: isTabletViewport,
    isTabletLandscape
  } = useViewportInfo();
  const [puzzleSheet, setPuzzleSheet] = useState<'none' | 'modes' | 'daily'>('none');
  const [manualFlip, setManualFlip] = useState<boolean>(false);
  const baseBoardMaxPx = getBoardMaxWidthPx(appSettings.boardSize);
  const effectiveMaxBoardPx =
    hideBoardPlating && (appSettings.boardSize || 100) <= 100
      ? Math.round(baseBoardMaxPx * 1.08)
      : baseBoardMaxPx;
  const puzzlesDesktopOffset = 190;
  const boardPlateMaxWidth = isPhoneViewport
    ? '100%'
    : isTabletViewport
    ? `${effectiveMaxBoardPx}px`
    : `min(100%, min(${effectiveMaxBoardPx}px, max(240px, calc(100dvh - ${puzzlesDesktopOffset}px))))`;

  // Persistent Spaced Review Queue (Chessable MoveTrainer style)
  const [reviewQueueIds, setReviewQueueIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(REVIEW_QUEUE_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as string[]) : ['puz-12', 'puz-23'];
    } catch {
      return ['puz-12', 'puz-23'];
    }
  });
  const [bustedBlunderIds, setBustedBlunderIds] = useState<Set<string>>(() => loadBustedBlunderIds());
  const [queueFilter, setQueueFilter] = useState<UnifiedQueueFilter>('all');
  const lastReviewRequestRef = useRef<number>(0);

  const unifiedReview = useMemo(
    () =>
      buildUnifiedReviewQueue({
        puzzleQueueIds: reviewQueueIds,
        matches,
        solvedBlunderIds: bustedBlunderIds,
        puzzleLabelResolver: id => PUZZLE_DATABASE.find(p => p.id === id)?.theme || 'Missed Tactic'
      }),
    [reviewQueueIds, matches, bustedBlunderIds]
  );

  const filteredUnifiedItems = useMemo(() => {
    if (queueFilter === 'puzzles') return unifiedReview.items.filter(i => i.kind === 'puzzle');
    if (queueFilter === 'blunders') return unifiedReview.items.filter(i => i.kind === 'blunder');
    return unifiedReview.items;
  }, [unifiedReview.items, queueFilter]);

  const queueItemToPuzzle = (item: UnifiedReviewQueueItem): Puzzle | null => {
    if (item.kind === 'puzzle') {
      return PUZZLE_DATABASE.find(p => p.id === item.puzzleId) || null;
    }
    const b = item.blunder;
    return {
      id: `blunder:${b.id}`,
      fen: b.fen,
      moves: [`${b.bestFrom}${b.bestTo}${b.bestPromotion ?? ''}`],
      rating: Math.max(800, Math.round(userPuzzleElo)),
      theme: `Game Blunder · ${b.playedSan}`,
      description: `Move ${b.moveNumber} ${b.sourceLabel}: Find the refutation instead of ${b.playedSan} (−${b.winLossPct.toFixed(1)}% win).`,
      playerColor: b.sideToMove
    };
  };

  // Persistent Rush Best
  const [rushBest, setRushBest] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(RUSH_BEST_STORAGE_KEY);
      return saved ? Number(saved) || 0 : 0;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(REVIEW_QUEUE_STORAGE_KEY, JSON.stringify(reviewQueueIds));
    } catch {
      // ignore storage errors
    }
  }, [reviewQueueIds]);

  const [mode, setMode] = useState<PuzzleArenaMode>('adaptive');
  const [selectedTacticalTheme, setSelectedTacticalTheme] = useState<PuzzleTacticalTheme>(() =>
    normalizePuzzleTacticalTheme(initialTheme)
  );
  const [selectedCategory, setSelectedCategory] = useState<PuzzleCategory>(() =>
    normalizePuzzleTacticalTheme(initialTheme) === 'all'
      ? normalizePuzzleCategory(initialTheme)
      : 'All Themes'
  );
  const [difficultyBand, setDifficultyBand] = useState<PuzzleDifficultyBand>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loadingDaily, setLoadingDaily] = useState<boolean>(false);
  const [dailyError, setDailyError] = useState<string | null>(null);
  const [isDailyActive, setIsDailyActive] = useState<boolean>(() => Boolean(initialDailyRequestKey && initialDailyRequestKey > 0));
  const [dailyStreak, setDailyStreak] = useState<DailyStreakSummary>(() =>
    computeDailyPuzzleStreak(loadDailyPuzzleStreakState())
  );
  const lastDailyRequestRef = useRef<number>(0);

  useImmersiveBoardMode(isPhoneViewport);

  useEffect(() => {
    const syncStreak = () => {
      setDailyStreak(computeDailyPuzzleStreak(loadDailyPuzzleStreakState()));
      setBustedBlunderIds(loadBustedBlunderIds());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === DAILY_STREAK_STORAGE_KEY) {
        setDailyStreak(computeDailyPuzzleStreak(loadDailyPuzzleStreakState()));
      }
      setBustedBlunderIds(loadBustedBlunderIds());
    };
    window.addEventListener(PROGRESS_EVENT, syncStreak);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, syncStreak);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const streakMilestones = useMemo(() => {
    const cur = dailyStreak.currentStreak;
    const weeklySolved = dailyStreak.last7Days.filter(d => d.solved).length;
    const targetDays = cur < 7 ? 7 : cur < 14 ? 14 : cur < 30 ? 30 : cur < 60 ? 60 : 100;
    const progressPct = Math.min(100, Math.round((cur / targetDays) * 100));
    const weeklyPct = Math.min(100, Math.round((weeklySolved / 7) * 100));
    return { targetDays, progressPct, weeklySolved, weeklyPct };
  }, [dailyStreak]);

  useEffect(() => {
    if (initialTheme) {
      const normalizedTheme = normalizePuzzleTacticalTheme(initialTheme);
      setSelectedTacticalTheme(normalizedTheme);
      setSelectedCategory(
        normalizedTheme === 'all' ? normalizePuzzleCategory(initialTheme) : 'All Themes'
      );
      setMode('adaptive');
      setIsDailyActive(false);
    }
  }, [initialTheme]);

  const [solvedIds, setSolvedIds] = useState<string[]>([]);
  const [currentPuzzle, setCurrentPuzzle] = useState<Puzzle>(() =>
    initialDailyRequestKey && initialDailyRequestKey > 0
      ? getCachedDailyPuzzle()
      : getFilteredPuzzle(
          userPuzzleElo,
          normalizePuzzleTacticalTheme(initialTheme) === 'all'
            ? normalizePuzzleCategory(initialTheme)
            : 'All Themes',
          'all',
          [],
          undefined,
          '',
          normalizePuzzleTacticalTheme(initialTheme)
        )
  );
  const [chess, setChess] = useState<Chess>(() => new Chess(currentPuzzle.fen));
  const [moveIndex, setMoveIndex] = useState<number>(0);
  const [status, setStatus] = useState<'solving' | 'solved' | 'failed'>('solving');
  const [streak, setStreak] = useState<number>(0);
  const [hintLevel, setHintLevel] = useState<number>(0);
  const [ratingDelta, setRatingDelta] = useState<number | null>(null);
  const [glickoState, setGlickoState] = useState<Glicko2State>(() =>
    loadPuzzleGlicko2State(userPuzzleElo, userPuzzleRd, userPuzzleVolatility)
  );
  useEffect(() => {
    setGlickoState(prev => {
      const nextRd =
        typeof userPuzzleRd === 'number' && Number.isFinite(userPuzzleRd)
          ? Math.max(45, Math.min(350, userPuzzleRd))
          : prev.rd;
      const nextVol =
        typeof userPuzzleVolatility === 'number' && Number.isFinite(userPuzzleVolatility)
          ? Math.max(0.01, Math.min(0.12, userPuzzleVolatility))
          : prev.volatility;
      if (prev.rating === userPuzzleElo && prev.rd === nextRd && prev.volatility === nextVol) {
        return prev;
      }
      return {
        ...prev,
        rating: userPuzzleElo,
        rd: nextRd,
        volatility: nextVol
      };
    });
  }, [userPuzzleElo, userPuzzleRd, userPuzzleVolatility]);
  const [puzzleVerification, setPuzzleVerification] = useState<PuzzleEngineVerification | null>(null);

  // Puzzle Rush (Chess.com 3:00 Blitz, 5:00 Endurance, and untimed Survival) states
  const [rushVariant, setRushVariant] = useState<RushVariant>('3min');
  const [rushActive, setRushActive] = useState<boolean>(false);
  const [rushFinished, setRushFinished] = useState<boolean>(false);
  const [rushSecondsLeft, setRushSecondsLeft] = useState<number>(180);
  const [rushStrikes, setRushStrikes] = useState<number>(0);
  const [rushScore, setRushScore] = useState<number>(0);
  const [rushSequence, setRushSequence] = useState<Puzzle[]>(() => getPuzzleRushSequence());
  const [rushIndex, setRushIndex] = useState<number>(0);
  const rushTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Puzzle Streak (Lichess sudden-death endless climb)
  const [streakRunScore, setStreakRunScore] = useState<number>(0);
  const [streakFinished, setStreakFinished] = useState<boolean>(false);
  const [streakUsedIds, setStreakUsedIds] = useState<string[]>([]);
  const [streakBest, setStreakBest] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(PUZZLE_STREAK_BEST_KEY);
      return saved ? Number(saved) || 0 : 0;
    } catch {
      return 0;
    }
  });

  // Woodpecker Method (Cycles 1–7 fixed deck repetition)
  const [wpSetId, setWpSetId] = useState<WoodpeckerSetId>('starter30');
  const [wpProgressMap, setWpProgressMap] = useState<Record<WoodpeckerSetId, WoodpeckerProgress>>(() =>
    loadWoodpeckerProgress()
  );
  const [wpCycleFinished, setWpCycleFinished] = useState<boolean>(false);
  const [wpElapsedSec, setWpElapsedSec] = useState<number>(0);
  const wpActiveProgress = wpProgressMap[wpSetId];
  const wpDeck = useMemo(() => getWoodpeckerPuzzles(wpSetId), [wpSetId]);

  // Post-solve / Post-fail Interactive Solution Replay & Move Classification Badges
  const [replayPly, setReplayPly] = useState<number | null>(null);
  const [boardBadge, setBoardBadge] = useState<{ square: Square; type: MoveClassification } | null>(null);
  const [session, setSession] = useState<PuzzleSessionState>(() =>
    createPuzzleSession({
      puzzleId: currentPuzzle.id,
      initialFen: currentPuzzle.fen,
      moves: currentPuzzle.moves,
      playerColor: currentPuzzle.playerColor
    })
  );
  const sessionRef = useRef<PuzzleSessionState>(session);
  const mistakeRecordedRef = useRef(false);
  const applySession = (next: PuzzleSessionState) => {
    sessionRef.current = next;
    setSession(next);
    if (next.status === 'playing_solution' || next.status === 'failed_revealed') {
      setReplayPly(next.playbackPly);
    } else {
      setReplayPly(null);
    }
  };
  const [autoNext, setAutoNext] = useState<boolean>(false);
  const [coachNote, setCoachNote] = useState<{
    headline: string;
    whyMoveWorkedOrFailed: string;
    bestMoveIdea: string;
    coachTip: string;
    source: 'gemini' | 'local';
  } | null>(null);
  const [loadingCoachNote, setLoadingCoachNote] = useState<boolean>(false);
  const [coachNoteError, setCoachNoteError] = useState<string | null>(null);
  const [loadingCoachOffline, setLoadingCoachOffline] = useState<boolean>(false);

  const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const puzzleGenRef = useRef<number>(0);

  const clearPendingTimeouts = () => {
    for (const id of timeoutsRef.current) clearTimeout(id);
    timeoutsRef.current = [];
  };

  const scheduleTimeout = (fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timeoutsRef.current = timeoutsRef.current.filter(t => t !== id);
      fn();
    }, ms);
    timeoutsRef.current.push(id);
  };

  useEffect(() => () => clearPendingTimeouts(), []);

  useEffect(() => {
    clearPendingTimeouts();
    const freshSession = createPuzzleSession({
      puzzleId: currentPuzzle.id,
      initialFen: currentPuzzle.fen,
      moves: currentPuzzle.moves,
      playerColor: currentPuzzle.playerColor
    });
    sessionRef.current = freshSession;
    setSession(freshSession);
    mistakeRecordedRef.current = false;
    const newChess = new Chess(currentPuzzle.fen);
    setChess(newChess);
    setMoveIndex(0);
    setStatus('solving');
    setHintLevel(0);
    setRatingDelta(null);
    setReplayPly(null);
    setBoardBadge(null);
    setCoachNote(null);
    setLoadingCoachNote(false);
    setCoachNoteError(null);
    setLoadingCoachOffline(false);
    setManualFlip(false);
    setPuzzleVerification(null);

    let cancelled = false;
    verifyPuzzleWithEngine(currentPuzzle).then((res) => {
      if (!cancelled) {
        setPuzzleVerification(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentPuzzle]);

  // Puzzle Rush countdown timer (paused/omitted in Survival mode)
  useEffect(() => {
    if (mode !== 'rush' || rushVariant === 'survival' || !rushActive || rushFinished) {
      if (rushTimerRef.current) clearInterval(rushTimerRef.current);
      return;
    }

    rushTimerRef.current = setInterval(() => {
      setRushSecondsLeft(prev => {
        if (prev <= 1) {
          setRushActive(false);
          setRushFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (rushTimerRef.current) clearInterval(rushTimerRef.current);
    };
  }, [mode, rushVariant, rushActive, rushFinished]);

  useEffect(() => {
    if (rushScore > rushBest) {
      setRushBest(rushScore);
      try {
        localStorage.setItem(RUSH_BEST_STORAGE_KEY, String(rushScore));
      } catch {
        // ignore
      }
    }
  }, [rushScore, rushBest]);

  useEffect(() => {
    if (streakRunScore > streakBest) {
      setStreakBest(streakRunScore);
      try {
        localStorage.setItem(PUZZLE_STREAK_BEST_KEY, String(streakRunScore));
      } catch {
        // ignore
      }
    }
  }, [streakRunScore, streakBest]);

  useEffect(() => {
    saveWoodpeckerProgress(wpProgressMap);
  }, [wpProgressMap]);

  useEffect(() => {
    if (mode !== 'woodpecker' || wpCycleFinished) return;
    const updateElapsed = () => {
      setWpElapsedSec(Math.max(0, Math.floor((Date.now() - wpActiveProgress.startedAtMs) / 1000)));
    };
    updateElapsed();
    const id = setInterval(updateElapsed, 1000);
    return () => clearInterval(id);
  }, [mode, wpCycleFinished, wpActiveProgress.startedAtMs]);

  const startRushRun = (overrideVariant?: RushVariant) => {
    clearPendingTimeouts();
    puzzleGenRef.current += 1;
    setIsDailyActive(false);
    const activeRushVariant = overrideVariant || rushVariant;
    setRushVariant(activeRushVariant);
    const seq = getPuzzleRushSequence();
    setRushSequence(seq);
    setRushIndex(0);
    setRushScore(0);
    setRushStrikes(0);
    setRushSecondsLeft(activeRushVariant === '5min' ? 300 : activeRushVariant === '3min' ? 180 : 0);
    setRushFinished(false);
    setRushActive(true);
    setStreakFinished(false);
    setWpCycleFinished(false);
    setMode('rush');
    setCurrentPuzzle(seq[0]);
  };

  const startStreakRun = () => {
    clearPendingTimeouts();
    puzzleGenRef.current += 1;
    setIsDailyActive(false);
    setRushActive(false);
    setRushFinished(false);
    setWpCycleFinished(false);
    const first = getPuzzleStreakNext(0, []);
    setStreakRunScore(0);
    setStreakFinished(false);
    setStreakUsedIds([first.id]);
    setMode('streak');
    setCurrentPuzzle(first);
  };

  const openWoodpeckerSet = (nextSetId: WoodpeckerSetId = wpSetId, resetCycle = false) => {
    clearPendingTimeouts();
    puzzleGenRef.current += 1;
    setIsDailyActive(false);
    setRushActive(false);
    setRushFinished(false);
    setStreakFinished(false);
    setWpSetId(nextSetId);
    const deck = getWoodpeckerPuzzles(nextSetId);
    setWpProgressMap(prev => {
      const existing = prev[nextSetId];
      if (!resetCycle && existing.index < deck.length) {
        return prev;
      }
      const nextCycleNum = resetCycle
        ? Math.min(7, existing.currentCycle + (existing.index >= deck.length ? 1 : 0))
        : existing.currentCycle;
      return {
        ...prev,
        [nextSetId]: {
          ...existing,
          currentCycle: nextCycleNum,
          index: 0,
          correctCount: 0,
          startedAtMs: Date.now(),
        },
      };
    });
    const curIdx = resetCycle ? 0 : Math.min(wpProgressMap[nextSetId].index, Math.max(0, deck.length - 1));
    setWpCycleFinished(false);
    setMode('woodpecker');
    setCurrentPuzzle(deck[curIdx] || deck[0]);
  };

  const resetWoodpeckerAll = (targetSetId: WoodpeckerSetId = wpSetId) => {
    clearPendingTimeouts();
    puzzleGenRef.current += 1;
    const deck = getWoodpeckerPuzzles(targetSetId);
    setWpProgressMap(prev => ({
      ...prev,
      [targetSetId]: createDefaultWoodpeckerProgress(targetSetId),
    }));
    setWpCycleFinished(false);
    setMode('woodpecker');
    setCurrentPuzzle(deck[0]);
  };

  const switchMode = (nextMode: PuzzleArenaMode) => {
    clearPendingTimeouts();
    puzzleGenRef.current += 1;
    setMode(nextMode);
    setIsDailyActive(false);
    setRushActive(false);
    setRushFinished(false);
    setStreakFinished(false);
    setWpCycleFinished(false);

    if (nextMode === 'rush') {
      startRushRun();
      return;
    }

    if (nextMode === 'streak') {
      startStreakRun();
      return;
    }

    if (nextMode === 'woodpecker') {
      openWoodpeckerSet(wpSetId, false);
      return;
    }

    if (nextMode === 'review') {
      const firstItem = filteredUnifiedItems[0] ?? unifiedReview.items[0];
      const nextPuz = firstItem ? queueItemToPuzzle(firstItem) : null;
      if (nextPuz) {
        setCurrentPuzzle(nextPuz);
      } else {
        setCurrentPuzzle(PUZZLE_DATABASE[0]);
      }
      return;
    }

    setCurrentPuzzle(
      getFilteredPuzzle(
        userPuzzleElo,
        selectedCategory,
        difficultyBand,
        solvedIds,
        undefined,
        searchQuery,
        selectedTacticalTheme
      )
    );
  };

  useEffect(() => {
    if (!initialReviewRequestKey || initialReviewRequestKey === lastReviewRequestRef.current) return;
    lastReviewRequestRef.current = initialReviewRequestKey;
    switchMode('review');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialReviewRequestKey]);

  const handleCategoryChange = (cat: PuzzleCategory) => {
    clearPendingTimeouts();
    puzzleGenRef.current += 1;
    setIsDailyActive(false);
    setSelectedCategory(cat);
    const nextTheme = cat === 'All Themes' ? selectedTacticalTheme : 'all';
    if (cat !== 'All Themes' && selectedTacticalTheme !== 'all') {
      setSelectedTacticalTheme('all');
    }
    if (mode === 'adaptive') {
      setCurrentPuzzle(
        getFilteredPuzzle(
          userPuzzleElo,
          cat,
          difficultyBand,
          solvedIds,
          currentPuzzle.id,
          searchQuery,
          nextTheme
        )
      );
    }
  };

  const handleTacticalThemeChange = (themeFilter: PuzzleTacticalTheme) => {
    clearPendingTimeouts();
    puzzleGenRef.current += 1;
    setIsDailyActive(false);
    setSelectedTacticalTheme(themeFilter);
    const nextCategory = themeFilter === 'all' ? selectedCategory : 'All Themes';
    if (themeFilter !== 'all' && selectedCategory !== 'All Themes') {
      setSelectedCategory('All Themes');
    }
    if (mode === 'adaptive') {
      setCurrentPuzzle(
        getFilteredPuzzle(
          userPuzzleElo,
          nextCategory,
          difficultyBand,
          solvedIds,
          currentPuzzle.id,
          searchQuery,
          themeFilter
        )
      );
    }
  };

  const handleDifficultyChange = (band: PuzzleDifficultyBand) => {
    clearPendingTimeouts();
    puzzleGenRef.current += 1;
    setIsDailyActive(false);
    setDifficultyBand(band);
    if (mode === 'adaptive') {
      setCurrentPuzzle(
        getFilteredPuzzle(
          userPuzzleElo,
          selectedCategory,
          band,
          solvedIds,
          currentPuzzle.id,
          searchQuery,
          selectedTacticalTheme
        )
      );
    }
  };

  const handleSearchChange = (q: string) => {
    clearPendingTimeouts();
    puzzleGenRef.current += 1;
    setIsDailyActive(false);
    setSearchQuery(q);
    if (mode === 'adaptive') {
      setCurrentPuzzle(
        getFilteredPuzzle(
          userPuzzleElo,
          selectedCategory,
          difficultyBand,
          solvedIds,
          currentPuzzle.id,
          q,
          selectedTacticalTheme
        )
      );
    }
  };

  const handleLoadDailyChallenge = async () => {
    clearPendingTimeouts();
    const gen = ++puzzleGenRef.current;
    setLoadingDaily(true);
    setDailyError(null);
    setIsDailyActive(true);
    setMode('adaptive');
    setRushActive(false);
    setRushFinished(false);
    const cached = getCachedDailyPuzzle();
    setCurrentPuzzle(prev => (prev.id === cached.id && prev.fen === cached.fen ? prev : cached));
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setDailyError('Offline — showing your cached Daily Challenge. Reconnect to fetch today’s Lichess puzzle.');
      setLoadingDaily(false);
      return;
    }
    try {
      const daily = await fetchDailyLichessPuzzle();
      if (gen !== puzzleGenRef.current) return;
      setCurrentPuzzle(prev => (prev.id === daily.id && prev.fen === daily.fen ? prev : daily));
      setDailyError(null);
    } catch {
      if (gen === puzzleGenRef.current) {
        setDailyError('Could not reach Lichess — showing your cached Daily Challenge instead.');
      }
    } finally {
      if (gen === puzzleGenRef.current) {
        setLoadingDaily(false);
      }
    }
  };

  useEffect(() => {
    if (initialDailyRequestKey && initialDailyRequestKey > 0 && initialDailyRequestKey !== lastDailyRequestRef.current) {
      lastDailyRequestRef.current = initialDailyRequestKey;
      handleLoadDailyChallenge();
    }
  }, [initialDailyRequestKey]);

  const isLegacyArenaMode = mode === 'rush' || mode === 'streak' || mode === 'woodpecker';

  const playSoundForSessionMove = (prevFen: string, next: PuzzleSessionState) => {
    if (!next.lastMove) return;
    try {
      const probe = new Chess(prevFen);
      const promoSource = next.solutionUci[next.lastMove.ply] || '';
      const promotion = promoSource.length > 4 ? promoSource[4] : undefined;
      const played = probe.move({
        from: next.lastMove.from as Square,
        to: next.lastMove.to as Square,
        promotion
      });
      if (probe.isCheckmate()) {
        sounds.playCheckmate();
      } else if (probe.inCheck()) {
        sounds.playCheck();
      } else if (played?.captured) {
        sounds.playCapture(played.captured);
      } else {
        sounds.playMove();
      }
    } catch {
      sounds.playMove();
    }
  };

  const handleSessionPlayerMove = (from: Square, to: Square, promotion = 'q') => {
    let cur = sessionRef.current;
    if (cur.status === 'wrong_move_feedback') {
      clearPendingTimeouts();
      cur = puzzleSessionReducer(cur, { type: 'RETRY_CHECKPOINT' });
      applySession(cur);
      setBoardBadge(null);
    }
    if (cur.status !== 'awaiting_player') return;
    const next = puzzleSessionReducer(cur, { type: 'PLAYER_MOVE', from, to, promotion });
    if (next === cur) return;
    setBoardBadge(null);

    if (next.status === 'wrong_move_feedback') {
      sounds.playBlunder();
      applySession(next);
      setBoardBadge({ square: to, type: 'blunder' });
      // Add missed puzzle into Chessable-style Spaced Review Queue (skip game blunders already stored natively)
      if (!currentPuzzle.id.startsWith('blunder:')) {
        setReviewQueueIds(prev =>
          prev.includes(currentPuzzle.id) ? prev : [...prev, currentPuzzle.id]
        );
      }
      if (!mistakeRecordedRef.current) {
        mistakeRecordedRef.current = true;
        const { nextState, delta } = updateGlicko2PuzzleRating(glickoState, currentPuzzle.rating, false);
        setGlickoState(nextState);
        savePuzzleGlicko2State(nextState);
        setRatingDelta(delta);
        onRatingChange(nextState.rating, false, { rd: nextState.rd, volatility: nextState.volatility });
        setStreak(0);
      }
      const token = next.pendingReplyToken;
      scheduleTimeout(() => {
        const latest = sessionRef.current;
        if (latest.pendingReplyToken !== token || latest.status !== 'wrong_move_feedback') return;
        applySession(puzzleSessionReducer(latest, { type: 'SNAPBACK', token }));
        setBoardBadge(null);
      }, 650);
      return;
    }

    if (next.status === 'opponent_replying') {
      applySession(next);
      const playedClass: MoveClassification =
        solutionStates.steps[next.lastMove?.ply ?? 0]?.classification || 'best';
      if (next.lastMove) {
        setBoardBadge({ square: next.lastMove.to as Square, type: playedClass });
      }
      sounds.playMove();
      const token = next.pendingReplyToken;
      const prevFen = next.currentFen;
      const puzzleId = currentPuzzle.id;
      scheduleTimeout(() => {
        const latest = sessionRef.current;
        if (latest.pendingReplyToken !== token || latest.status !== 'opponent_replying') return;
        if (latest.puzzleId !== puzzleId) return;
        const replied = puzzleSessionReducer(latest, { type: 'OPPONENT_REPLY', token });
        if (replied === latest) return;
        applySession(replied);
        playSoundForSessionMove(prevFen, replied);
        setBoardBadge(null);
      }, 280);
      return;
    }

    if (next.status === 'solved') {
      applySession(next);
      sounds.playPuzzleSuccess();
      const lastPly = next.lastMove?.ply ?? Math.max(0, next.checkpointPly - 1);
      setBoardBadge({ square: to, type: solutionStates.steps[lastPly]?.classification || 'best' });
      setSolvedIds(prev => (prev.includes(currentPuzzle.id) ? prev : [...prev, currentPuzzle.id]));
      if (isFirstTryClean(next)) {
        const { nextState, delta } = updateGlicko2PuzzleRating(glickoState, currentPuzzle.rating, true);
        setGlickoState(nextState);
        savePuzzleGlicko2State(nextState);
        setRatingDelta(delta);
        onRatingChange(nextState.rating, true, { rd: nextState.rd, volatility: nextState.volatility });
        setStreak(prev => prev + 1);
        const nextDailyState = recordPuzzleSolvedToday({ isDailyChallenge: isDailyActive });
        setDailyStreak(computeDailyPuzzleStreak(nextDailyState));
        if (currentPuzzle.id.startsWith('blunder:')) {
          const blunderId = currentPuzzle.id.slice('blunder:'.length);
          setBustedBlunderIds(saveBustedBlunderId(blunderId));
        } else {
          setReviewQueueIds(prev => prev.filter(id => id !== currentPuzzle.id));
        }
        try {
          confetti({
            particleCount: 45,
            spread: 60,
            origin: { y: 0.7 },
            colors: ['#10b981', '#3b82f6', '#f59e0b']
          });
        } catch {
          // confetti is decorative
        }
      }
    }
  };

  const handleMakeMove = ({
    from,
    to,
    promotion = 'q'
  }: {
    from: Square;
    to: Square;
    promotion?: string;
  }) => {
    if (status !== 'solving') return;
    if (isLegacyArenaMode) {
      if (mode === 'rush' && (!rushActive || rushFinished)) return;
      if (mode === 'streak' && streakFinished) return;
      if (mode === 'woodpecker' && wpCycleFinished) return;
    } else {
      handleSessionPlayerMove(from, to, promotion);
      return;
    }

    const advanceWoodpecker = (wasCorrect: boolean) => {
      const nextIdx = wpActiveProgress.index + 1;
      const nextCorrect = wpActiveProgress.correctCount + (wasCorrect ? 1 : 0);
      const total = wpDeck.length;
      if (nextIdx >= total) {
        const elapsed = Math.max(1, Math.floor((Date.now() - wpActiveProgress.startedAtMs) / 1000));
        const accuracyPct = Math.round((nextCorrect / Math.max(1, total)) * 100);
        setWpProgressMap(prev => {
          const cur = prev[wpSetId];
          return {
            ...prev,
            [wpSetId]: {
              ...cur,
              index: total,
              correctCount: nextCorrect,
              completedCycles: [
                ...cur.completedCycles,
                {
                  cycle: cur.currentCycle,
                  elapsedSec: elapsed,
                  accuracyPct,
                  solvedCount: nextCorrect,
                  totalCount: total,
                  completedAt: new Date().toISOString(),
                },
              ],
            },
          };
        });
        setWpCycleFinished(true);
        setStatus(wasCorrect ? 'solved' : 'failed');
        return;
      }

      setWpProgressMap(prev => ({
        ...prev,
        [wpSetId]: {
          ...prev[wpSetId],
          index: nextIdx,
          correctCount: nextCorrect,
        },
      }));
      const gen = puzzleGenRef.current;
      scheduleTimeout(() => {
        if (gen !== puzzleGenRef.current) return;
        setCurrentPuzzle(wpDeck[nextIdx]);
      }, 240);
    };

    const uciAttempt = `${from}${to}`;
    const expectedMove = currentPuzzle.moves[moveIndex];
    const expectedPromo = expectedMove.length > 4 ? expectedMove[4] : promotion;

    if (uciAttempt.toLowerCase() === expectedMove.toLowerCase().slice(0, 4)) {
      const nextChess = new Chess(chess.fen());
      nextChess.move({ from, to, promotion: expectedPromo });
      const stepClass: MoveClassification = solutionStates.steps[moveIndex]?.classification || 'best';
      setChess(nextChess);
      setBoardBadge({ square: to, type: stepClass });
      sounds.playMove();

      const nextMoveIndex = moveIndex + 1;
      if (nextMoveIndex >= currentPuzzle.moves.length) {
        if (mode === 'rush') {
          sounds.playPuzzleSuccess();
          setRushScore(s => s + 1);
          const updated = recordPuzzleSolvedToday({ isDailyChallenge: false });
          setDailyStreak(computeDailyPuzzleStreak(updated));
          const nextIdx = rushIndex + 1;
          if (nextIdx >= rushSequence.length) {
            setRushActive(false);
            setRushFinished(true);
            setStatus('solved');
          } else {
            const gen = puzzleGenRef.current;
            setRushIndex(nextIdx);
            scheduleTimeout(() => {
              if (gen !== puzzleGenRef.current) return;
              setCurrentPuzzle(rushSequence[nextIdx]);
            }, 220);
          }
          return;
        }

        if (mode === 'streak') {
          sounds.playPuzzleSuccess();
          const nextCount = streakRunScore + 1;
          setStreakRunScore(nextCount);
          const updated = recordPuzzleSolvedToday({ isDailyChallenge: false });
          setDailyStreak(computeDailyPuzzleStreak(updated));
          const nextPuz = getPuzzleStreakNext(nextCount, streakUsedIds);
          setStreakUsedIds(prev => [...prev, nextPuz.id]);
          const gen = puzzleGenRef.current;
          scheduleTimeout(() => {
            if (gen !== puzzleGenRef.current) return;
            setCurrentPuzzle(nextPuz);
          }, 240);
          return;
        }

        if (mode === 'woodpecker') {
          sounds.playPuzzleSuccess();
          const updated = recordPuzzleSolvedToday({ isDailyChallenge: false });
          setDailyStreak(computeDailyPuzzleStreak(updated));
          advanceWoodpecker(true);
          return;
        }

        setStatus('solved');
        sounds.playPuzzleSuccess();
        const { nextState, delta } = updateGlicko2PuzzleRating(glickoState, currentPuzzle.rating, true);
        setGlickoState(nextState);
        savePuzzleGlicko2State(nextState);
        setRatingDelta(delta);
        onRatingChange(nextState.rating, true, { rd: nextState.rd, volatility: nextState.volatility });
        setStreak(prev => prev + 1);
        setSolvedIds(prev => (prev.includes(currentPuzzle.id) ? prev : [...prev, currentPuzzle.id]));
        const nextDailyState = recordPuzzleSolvedToday({ isDailyChallenge: isDailyActive });
        setDailyStreak(computeDailyPuzzleStreak(nextDailyState));

        // Spaced Review: clean solve without hint removes puzzle from review deck!
        if (hintLevel === 0) {
          setReviewQueueIds(prev => prev.filter(id => id !== currentPuzzle.id));
        }

        try {
          confetti({
            particleCount: 45,
            spread: 60,
            origin: { y: 0.7 },
            colors: ['#10b981', '#3b82f6', '#f59e0b']
          });
        } catch {
          // ignore
        }
      } else {
        const gen = puzzleGenRef.current;
        setMoveIndex(nextMoveIndex);
        scheduleTimeout(() => {
          if (gen !== puzzleGenRef.current) return;
          const oppUci = currentPuzzle.moves[nextMoveIndex];
          const oppFrom = oppUci.slice(0, 2) as Square;
          const oppTo = oppUci.slice(2, 4) as Square;
          const oppPromo = oppUci.length > 4 ? oppUci[4] : undefined;
          const oppChess = new Chess(nextChess.fen());
          oppChess.move({ from: oppFrom, to: oppTo, promotion: oppPromo });
          setChess(oppChess);
          setBoardBadge(null);
          sounds.playMove();
          setMoveIndex(nextMoveIndex + 1);
        }, 280);
      }
    } else {
      sounds.playBlunder();
      setBoardBadge({ square: to, type: 'blunder' });

      // Add missed puzzle into Chessable-style Spaced Review Queue
      setReviewQueueIds(prev =>
        prev.includes(currentPuzzle.id) ? prev : [...prev, currentPuzzle.id]
      );

      if (mode === 'rush') {
        const nextStrikes = rushStrikes + 1;
        setRushStrikes(nextStrikes);
        if (nextStrikes >= 3) {
          setRushActive(false);
          setRushFinished(true);
          setStatus('failed');
        } else {
          const nextIdx = rushIndex + 1;
          if (nextIdx >= rushSequence.length) {
            setRushActive(false);
            setRushFinished(true);
          } else {
            const gen = puzzleGenRef.current;
            setRushIndex(nextIdx);
            scheduleTimeout(() => {
              if (gen !== puzzleGenRef.current) return;
              setCurrentPuzzle(rushSequence[nextIdx]);
            }, 220);
          }
        }
        return;
      }

      if (mode === 'streak') {
        setStreakFinished(true);
        setStatus('failed');
        return;
      }

      if (mode === 'woodpecker') {
        advanceWoodpecker(false);
        return;
      }

      setStatus('failed');
      const { nextState, delta } = updateGlicko2PuzzleRating(glickoState, currentPuzzle.rating, false);
      setGlickoState(nextState);
      savePuzzleGlicko2State(nextState);
      setRatingDelta(delta);
      onRatingChange(nextState.rating, false, { rd: nextState.rd, volatility: nextState.volatility });
      setStreak(0);
    }
  };

  const handleNextPuzzle = () => {
    clearPendingTimeouts();
    puzzleGenRef.current += 1;
    setIsDailyActive(false);
    if (mode === 'review') {
      const currentKey = currentPuzzle.id.startsWith('blunder:') ? currentPuzzle.id : `puzzle:${currentPuzzle.id}`;
      const remaining = filteredUnifiedItems.filter(item => item.id !== currentKey);
      const nextCandidate = remaining[0] ?? filteredUnifiedItems[0] ?? unifiedReview.items[0];
      const nextPuz = nextCandidate ? queueItemToPuzzle(nextCandidate) : null;
      if (nextPuz) {
        setCurrentPuzzle(nextPuz);
        return;
      }
      setMode('adaptive');
    }

    const nextPuz = getFilteredPuzzle(
      userPuzzleElo,
      selectedCategory,
      difficultyBand,
      solvedIds,
      currentPuzzle.id,
      searchQuery,
      selectedTacticalTheme
    );
    setCurrentPuzzle(nextPuz);
  };

  const handleRestartPuzzle = () => {
    clearPendingTimeouts();
    puzzleGenRef.current += 1;
    if (!isLegacyArenaMode && sessionRef.current.puzzleId === currentPuzzle.id) {
      applySession(puzzleSessionReducer(sessionRef.current, { type: 'RESTART_PUZZLE' }));
    }
    mistakeRecordedRef.current = false;
    setChess(new Chess(currentPuzzle.fen));
    setMoveIndex(0);
    setStatus('solving');
    setHintLevel(0);
    setRatingDelta(null);
    setReplayPly(null);
    setBoardBadge(null);
    setCoachNote(null);
    setCoachNoteError(null);
  };

  const handleRetryCheckpoint = () => {
    if (isLegacyArenaMode || sessionRef.current.puzzleId !== currentPuzzle.id) {
      handleRestartPuzzle();
      return;
    }
    clearPendingTimeouts();
    puzzleGenRef.current += 1;
    const next = puzzleSessionReducer(sessionRef.current, { type: 'RETRY_CHECKPOINT' });
    applySession(next);
    setHintLevel(getHintLevel(next));
    setBoardBadge(null);
    setReplayPly(null);
    setCoachNote(null);
    setCoachNoteError(null);
  };

  const handleRetry = handleRetryCheckpoint;

  const handleHint = () => {
    if (status !== 'solving' || mode === 'rush' || mode === 'streak') return;
    if (isLegacyArenaMode) {
      setHintLevel(prev => Math.min(2, prev + 1));
      return;
    }
    const cur = sessionRef.current;
    if (cur.status !== 'awaiting_player' && cur.status !== 'wrong_move_feedback') return;
    clearPendingTimeouts();
    const next = puzzleSessionReducer(cur, { type: 'HINT' });
    applySession(next);
    setHintLevel(getHintLevel(next));
    setBoardBadge(null);
  };

  const handleStartSolution = () => {
    clearPendingTimeouts();
    puzzleGenRef.current += 1;
    let cur = sessionRef.current;
    if (cur.puzzleId !== currentPuzzle.id || isLegacyArenaMode) {
      cur = createPuzzleSession({
        puzzleId: currentPuzzle.id,
        initialFen: currentPuzzle.fen,
        moves: currentPuzzle.moves,
        playerColor: currentPuzzle.playerColor
      });
    }
    if (cur.status === 'solved') {
      cur = puzzleSessionReducer(cur, { type: 'RESTART_PUZZLE' });
    }
    if (cur.status === 'playing_solution' || cur.status === 'failed_revealed') {
      applySession(
        puzzleSessionReducer(cur, {
          type: 'PLAYBACK_REPLAY',
          fromPly: isLegacyArenaMode ? 0 : cur.checkpointPly
        })
      );
    } else {
      applySession(puzzleSessionReducer(cur, { type: 'START_SOLUTION' }));
    }
    setHintLevel(0);
    setBoardBadge(null);
  };

  const handleTogglePlaybackPause = () => {
    const cur = sessionRef.current;
    if (cur.status !== 'playing_solution') return;
    applySession(
      puzzleSessionReducer(cur, { type: cur.playbackPlaying ? 'PLAYBACK_PAUSE' : 'PLAYBACK_RESUME' })
    );
  };

  const handleReplaySolution = (fromStart: boolean) => {
    clearPendingTimeouts();
    const cur = sessionRef.current;
    if (cur.status !== 'playing_solution' && cur.status !== 'failed_revealed') return;
    applySession(
      puzzleSessionReducer(cur, { type: 'PLAYBACK_REPLAY', fromPly: fromStart ? 0 : cur.checkpointPly })
    );
    setBoardBadge(null);
  };

  const handleAnalyzeInBoard = () => {
    if (!onAnalyzeInAnalysisBoard) return;
    const cur = sessionRef.current;
    const moves = cur.solutionSan.map((san, idx) => {
      const uci = cur.solutionUci[idx] || '';
      return {
        id: `puzzle-solution-${idx}`,
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
        san
      };
    });
    const pgn = serializePgnTree({
      headers: { Event: 'GM Studio Puzzle Solution', White: 'Puzzle', Black: 'Solution' },
      startFen: cur.initialFen,
      result: '*',
      moves
    });
    clearPendingTimeouts();
    onAnalyzeInAnalysisBoard(cur.initialFen, pgn);
  };

  // Interactive Post-Puzzle Solution Stepper with per-move classifications
  const solutionStates = useMemo(() => {
    const startBoard = new Chess(currentPuzzle.fen);
    const steps: {
      chess: Chess;
      san: string;
      from: Square;
      to: Square;
      classification: MoveClassification;
    }[] = [];
    const cursor = new Chess(currentPuzzle.fen);
    const PIECE_WTS: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

    for (let idx = 0; idx < currentPuzzle.moves.length; idx++) {
      const uci = currentPuzzle.moves[idx];
      const from = uci.slice(0, 2) as Square;
      const to = uci.slice(2, 4) as Square;
      const promotion = uci.length > 4 ? uci[4] : undefined;
      const legalMoveCount = cursor.moves().length;
      const evalBefore = evaluateBoard(cursor);
      const move = cursor.move({ from, to, promotion });
      if (move) {
        const oppColor = move.color === 'w' ? 'b' : 'w';
        const movedVal = PIECE_WTS[move.piece] || 0;
        const capVal = move.captured ? PIECE_WTS[move.captured] || 0 : 0;
        const riskyDrop =
          movedVal >= 3 &&
          cursor.attackers(to, oppColor).length > cursor.attackers(to, move.color).length;
        const isSac = (Boolean(move.captured) && movedVal > capVal + 1) || riskyDrop;
        const evalAfter = cursor.isCheckmate()
          ? move.color === 'w'
            ? MATE_SCORE_BASE
            : -MATE_SCORE_BASE
          : evaluateBoard(cursor);

        // Canonical classifier: identical labels to Game Review / Analysis / Play.
        const classification: MoveClassification = classifyMove(
          evalBefore,
          evalAfter,
          move.color,
          true,
          isSac,
          {
            legalMoveCount,
            plyIndex: idx,
            isBookMove: false,
            san: move.san,
            bestMoveSan: move.san,
            variantStateShift: cursor.isCheckmate()
          }
        );

        steps.push({ chess: new Chess(cursor.fen()), san: move.san, from, to, classification });
      }
    }
    return { startBoard, steps };
  }, [currentPuzzle]);

  // Auto-advance timer when enabled in adaptive mode
  useEffect(() => {
    if (!autoNext || status !== 'solved' || mode !== 'adaptive' || rushFinished) return;
    const t = setTimeout(() => {
      handleNextPuzzle();
    }, 1100);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoNext, status, mode, rushFinished, currentPuzzle.id]);

  // Compute plain-English tactical explanation for key first move
  const tacticalBreakdown = useMemo(() => {
    const startBoard = new Chess(currentPuzzle.fen);
    const firstUci = currentPuzzle.moves[0];
    if (!firstUci) return { reasons: [], evalLabel: '0.0', keySan: '', evalBeforeCp: 0, evalAfterCp: 0 };
    const evalBeforeCp = evaluateBoard(startBoard);
    const sim = new Chess(currentPuzzle.fen);
    const m = sim.move({
      from: firstUci.slice(0, 2) as Square,
      to: firstUci.slice(2, 4) as Square,
      promotion: firstUci.length > 4 ? firstUci[4] : undefined
    });
    if (!m) return { reasons: [], evalLabel: '0.0', keySan: '', evalBeforeCp, evalAfterCp: evalBeforeCp };
    const cp = evaluateBoard(sim);
    return {
      keySan: m.san,
      evalLabel: formatEvaluation(cp),
      evalBeforeCp,
      evalAfterCp: cp,
      reasons: decodeMoveReasons(startBoard, m, cp)
    };
  }, [currentPuzzle]);

  const handleAskCoachWhy = async () => {
    if (loadingCoachNote) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setCoachNoteError('Offline — Cloud Coach requires an internet connection. Use Local Breakdown instead.');
      return;
    }
    const gen = puzzleGenRef.current;
    setLoadingCoachNote(true);
    setCoachNoteError(null);
    try {
      const primaryClass: MoveClassification =
        status === 'failed'
          ? 'blunder'
          : solutionStates.steps[0]?.classification || 'great';
      const res = await fetch('/api/coach/explain-move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fenBefore: currentPuzzle.fen,
          fenAfter: solutionStates.steps[0]?.chess.fen(),
          playedSan: tacticalBreakdown.keySan,
          bestSan: tacticalBreakdown.keySan,
          classification: primaryClass,
          evalBeforeCp: tacticalBreakdown.evalBeforeCp,
          evalAfterCp: tacticalBreakdown.evalAfterCp,
          pvSan: solutionStates.steps.map(s => s.san),
          playerColor: currentPuzzle.playerColor,
          userQuestion: `Explain the tactical motif (${currentPuzzle.category || currentPuzzle.theme}) in this ${currentPuzzle.rating}-rated puzzle.`
        })
      });
      if (gen !== puzzleGenRef.current) return;
      if (res.ok) {
        const data = await res.json();
        setCoachNote(data);
      } else {
        const errDetail = await readErrorFromResponse(res, `Cloud Coach unavailable (HTTP ${res.status}).`);
        setCoachNoteError(errDetail);
      }
    } catch {
      if (gen === puzzleGenRef.current) {
        setCoachNoteError('Network error: could not reach Cloud Coach.');
      }
    } finally {
      if (gen === puzzleGenRef.current) {
        setLoadingCoachNote(false);
      }
    }
  };

  const handleUseLocalCoachBreakdown = async () => {
    if (loadingCoachOffline) return;
    const gen = puzzleGenRef.current;
    setLoadingCoachOffline(true);
    try {
      const primaryClass: MoveClassification =
        status === 'failed'
          ? 'blunder'
          : solutionStates.steps[0]?.classification || 'great';
      const localData = buildClientLocalMoveExplanation({
        playedSan: tacticalBreakdown.keySan,
        bestSan: tacticalBreakdown.keySan,
        classification: primaryClass,
        evalBeforeCp: tacticalBreakdown.evalBeforeCp,
        evalAfterCp: tacticalBreakdown.evalAfterCp,
        pvSan: solutionStates.steps.map(s => s.san)
      });
      if (gen !== puzzleGenRef.current) return;
      setCoachNote(localData);
      setCoachNoteError(null);
    } catch {
      if (gen === puzzleGenRef.current) {
        setCoachNote({
          headline: `${tacticalBreakdown.keySan} launches the ${currentPuzzle.theme || 'tactical'} sequence`,
          whyMoveWorkedOrFailed: tacticalBreakdown.reasons[0] || currentPuzzle.description,
          bestMoveIdea: `Winning continuation: ${solutionStates.steps.map(s => s.san).join(' ')}.`,
          coachTip: 'Always scan checks, captures, and undefended pieces before committing.',
          source: 'local'
        });
        setCoachNoteError(null);
      }
    } finally {
      if (gen === puzzleGenRef.current) {
        setLoadingCoachOffline(false);
      }
    }
  };

  const stepToPly = (targetPly: number) => {
    const cur = sessionRef.current;
    if (cur.status === 'playing_solution' || cur.status === 'failed_revealed') {
      const next = puzzleSessionReducer(cur, { type: 'PLAYBACK_SEEK', ply: targetPly });
      applySession(next);
      setBoardBadge(null);
      return;
    }
    const clamped = Math.max(0, Math.min(solutionStates.steps.length, targetPly));
    setReplayPly(clamped);
    if (clamped === 0) {
      setChess(new Chess(currentPuzzle.fen));
    } else {
      setChess(new Chess(solutionStates.steps[clamped - 1].chess.fen()));
    }
  };

  // Keyboard shortcuts for puzzle solving & post-solve solution stepping
  const puzzleKeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  puzzleKeyRef.current = (e: KeyboardEvent) => {
    if (isEditableEventTarget(e.target) || hasOpenModalDialog()) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const lower = e.key.toLowerCase();
    if (lower === 'h' && status === 'solving' && mode !== 'rush') {
      e.preventDefault();
      handleHint();
      return;
    }
    if (lower === 'r' && status === 'failed' && mode !== 'rush') {
      e.preventDefault();
      handleRetry();
      return;
    }
    if (lower === 'n' && (status === 'solved' || status === 'failed') && !rushFinished) {
      e.preventDefault();
      handleNextPuzzle();
      return;
    }

    if (status === 'solving' && sessionRef.current.status !== 'playing_solution') return;

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const cur = replayPly ?? solutionStates.steps.length;
      stepToPly(Math.max(0, cur - 1));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const cur = replayPly ?? 0;
      stepToPly(Math.min(solutionStates.steps.length, cur + 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      stepToPly(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      stepToPly(solutionStates.steps.length);
    }
  };

  useEffect(() => {
    const listener = (e: KeyboardEvent) => puzzleKeyRef.current(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const activeBoardBadge = useMemo(() => {
    if (replayPly !== null && replayPly > 0) {
      const step = solutionStates.steps[replayPly - 1];
      return step ? { square: step.to, type: step.classification } : null;
    }
    if (hintLevel === 1 && status === 'solving') {
      const hintPly = isLegacyArenaMode ? moveIndex : sessionRef.current.checkpointPly;
      const nextExpected = currentPuzzle.moves[hintPly];
      if (nextExpected) {
        return { square: nextExpected.slice(0, 2) as Square, type: 'best' as MoveClassification };
      }
    }
    return boardBadge;
  }, [replayPly, solutionStates.steps, boardBadge, hintLevel, status, isLegacyArenaMode, moveIndex, currentPuzzle.moves, session]);

  const getBoardArrow = () => {
    if (replayPly !== null && replayPly > 0) {
      const s = solutionStates.steps[replayPly - 1];
      return s ? { from: s.from, to: s.to } : null;
    }
    if (hintLevel < 2 || status !== 'solving') return null;
    const curStatus = sessionRef.current.status;
    if (!isLegacyArenaMode && curStatus !== 'awaiting_player' && curStatus !== 'wrong_move_feedback') {
      return null;
    }
    const hintPly = isLegacyArenaMode ? moveIndex : sessionRef.current.checkpointPly;
    const nextExpected = currentPuzzle.moves[hintPly];
    if (!nextExpected) return null;
    return {
      from: nextExpected.slice(0, 2) as Square,
      to: nextExpected.slice(2, 4) as Square
    };
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const isBoardFlipped = manualFlip
    ? currentPuzzle.playerColor === 'w'
    : currentPuzzle.playerColor === 'b';

  const puzzleTickerMoves: TickerMoveItem[] = useMemo(() => {
    const visibleSteps =
      status === 'solving'
        ? solutionStates.steps.slice(0, moveIndex)
        : solutionStates.steps;
    return visibleSteps.map((s, idx) => ({
      plyIndex: idx,
      moveNumberLabel: idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}.` : undefined,
      san: s.san,
      classification: s.classification
    }));
  }, [solutionStates.steps, status, moveIndex]);

  const activePuzzleTickerPly =
    status === 'solving'
      ? moveIndex - 1
      : (replayPly ?? solutionStates.steps.length) - 1;

  const isSolutionPlayback =
    session.status === 'playing_solution' || session.status === 'failed_revealed';
  const isCheckpointMode = !isLegacyArenaMode;
  const isWrongFeedback = isCheckpointMode && session.status === 'wrong_move_feedback';

  // Keep the displayed board / counters synced with the pure session state machine.
  useEffect(() => {
    if (
      isLegacyArenaMode &&
      session.status !== 'playing_solution' &&
      session.status !== 'failed_revealed'
    ) {
      return;
    }
    try {
      setChess(new Chess(session.currentFen));
    } catch {
      setChess(new Chess(currentPuzzle.fen));
    }
    setMoveIndex(session.currentPly);
    if (session.status === 'solved') setStatus('solved');
    else if (session.status === 'failed_revealed') setStatus('failed');
    else setStatus('solving');
  }, [session, currentPuzzle.fen, isLegacyArenaMode]);

  // In-board animated solution playback (single tracked interval, cleared on pause/end/switch/unmount).
  useEffect(() => {
    if (session.status !== 'playing_solution' || !session.playbackPlaying) return;
    const id = globalThis.setInterval(() => {
      const cur = sessionRef.current;
      if (cur.puzzleId !== currentPuzzle.id) return;
      if (cur.status !== 'playing_solution' || !cur.playbackPlaying) return;
      const next = puzzleSessionReducer(cur, { type: 'PLAYBACK_TICK' });
      if (next === cur) return;
      const prevFen = cur.currentFen;
      applySession(next);
      if (next.lastMove) {
        const cls: MoveClassification =
          solutionStates.steps[next.lastMove.ply]?.classification || 'best';
        setBoardBadge({ square: next.lastMove.to as Square, type: cls });
      }
      playSoundForSessionMove(prevFen, next);
    }, 800);
    return () => globalThis.clearInterval(id);
  }, [session.status, session.playbackPlaying, currentPuzzle.id, solutionStates.steps]);

  const solutionTransport = isSolutionPlayback ? (
    <div
      className="w-full max-w-[720px] mx-auto rounded-lg border p-2 flex flex-wrap items-center justify-center gap-1.5 text-[11px]"
      data-testid="puzzle-solution-transport"
      style={{
        backgroundColor: currentTheme.cardHex,
        borderColor: currentTheme.cardBorderHex,
        color: currentTheme.textPrimary
      }}
    >
      <button
        type="button"
        onClick={handleTogglePlaybackPause}
        aria-label={session.playbackPlaying ? 'Pause solution playback' : 'Resume solution playback'}
        className="min-h-[32px] px-2.5 rounded-md border font-bold inline-flex items-center gap-1"
        style={{
          backgroundColor: currentTheme.accentHex,
          borderColor: currentTheme.accentHex,
          color: currentTheme.accentTextHex
        }}
      >
        {session.playbackPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        {session.playbackPlaying ? 'Pause' : 'Resume'}
      </button>
      <button
        type="button"
        onClick={() => stepToPly(session.playbackPly - 1)}
        disabled={session.playbackPly <= 0}
        aria-label="Step solution back"
        className="min-h-[32px] px-2 rounded-md border disabled:opacity-40"
        style={{ backgroundColor: currentTheme.cardSecondaryHex, borderColor: currentTheme.cardBorderHex }}
      >
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>
      <span className="px-1.5 font-mono font-bold tabular-nums" data-testid="puzzle-playback-ply">
        {session.playbackPly}/{session.solutionUci.length}
      </span>
      <button
        type="button"
        onClick={() => stepToPly(session.playbackPly + 1)}
        disabled={session.playbackPly >= session.solutionUci.length}
        aria-label="Step solution forward"
        className="min-h-[32px] px-2 rounded-md border disabled:opacity-40"
        style={{ backgroundColor: currentTheme.cardSecondaryHex, borderColor: currentTheme.cardBorderHex }}
      >
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => handleReplaySolution(false)}
        className="min-h-[32px] px-2.5 rounded-md border font-bold inline-flex items-center gap-1"
        style={{ backgroundColor: currentTheme.cardSecondaryHex, borderColor: currentTheme.cardBorderHex }}
      >
        <RotateCcw className="w-3.5 h-3.5" />
        Replay
      </button>
      <button
        type="button"
        onClick={() => handleReplaySolution(true)}
        className="min-h-[32px] px-2.5 rounded-md border font-bold"
        style={{ backgroundColor: currentTheme.cardSecondaryHex, borderColor: currentTheme.cardBorderHex }}
      >
        From Start
      </button>
      <button
        type="button"
        onClick={handleAnalyzeInBoard}
        disabled={!onAnalyzeInAnalysisBoard}
        className="min-h-[32px] px-2.5 rounded-md border font-bold inline-flex items-center gap-1 disabled:opacity-40"
        style={{ backgroundColor: currentTheme.cardSecondaryHex, borderColor: currentTheme.cardBorderHex }}
      >
        <ExternalLink className="w-3.5 h-3.5" />
        Analyze in Analysis Board
      </button>
      <button
        type="button"
        onClick={handleNextPuzzle}
        className="min-h-[32px] px-2.5 rounded-md font-bold inline-flex items-center gap-1"
        style={{ backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }}
      >
        Next Puzzle <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  ) : null;

  if (isPhoneViewport) {
    const modeTitle =
      mode === 'rush'
        ? 'Puzzle Rush'
        : mode === 'streak'
        ? 'Puzzle Streak'
        : mode === 'woodpecker'
        ? 'Woodpecker'
        : mode === 'review'
        ? 'Spaced Review'
        : isDailyActive
        ? 'Daily Puzzle'
        : 'Rated Puzzles';

    const modeSubtitle =
      mode === 'rush'
        ? `${rushVariant === 'survival' ? 'Survival ∞' : formatTimer(rushSecondsLeft)} · Score ${rushScore} · ${rushStrikes}/3 ✕`
        : mode === 'streak'
        ? `Streak ${streakRunScore} · Best ${streakBest} · Puzzle ${currentPuzzle.rating}`
        : mode === 'woodpecker'
        ? `Cycle ${wpActiveProgress.currentCycle}/7 · #${Math.min(wpActiveProgress.index + 1, wpDeck.length)}/${wpDeck.length}`
        : `Elo ${userPuzzleElo} · ${currentPuzzle.category || currentPuzzle.theme}`;

    const phoneBoardOffset = computeLockedBoardOffsetPx('phone', viewportHeight, {
      hasSecondaryBanner: true,
      hasNoPlating: hideBoardPlating
    });

    const puzzleDoneOrStopped =
      status !== 'solving' ||
      (mode === 'rush' && rushFinished) ||
      (mode === 'streak' && streakFinished) ||
      (mode === 'woodpecker' && wpCycleFinished);

    const isWhiteTurn = currentPuzzle.playerColor === 'w';

    return (
      <div
        ref={viewRef}
        className="h-[100dvh] w-full flex flex-col justify-between overflow-hidden"
        style={{ color: 'var(--gm-text)' }}
      >
        <MobileBoardTopBar
          backIcon="menu"
          backAriaLabel="Open navigation menu"
          title={modeTitle}
          subtitle={modeSubtitle}
          onTitleClick={() => setPuzzleSheet('modes')}
          rightContent={
            <button
              type="button"
              onClick={() => setPuzzleSheet('daily')}
              className="min-h-[40px] px-2.5 rounded-xl border text-[11px] font-mono font-bold tabular-nums inline-flex items-center gap-1.5"
              style={{
                backgroundColor: 'var(--gm-card-2)',
                borderColor: dailyStreak.atRisk ? '#f9731688' : 'var(--gm-border)',
                color: dailyStreak.solvedToday ? currentTheme.accentHex : 'var(--gm-text)'
              }}
            >
              <Calendar className="w-3.5 h-3.5" style={{ color: currentTheme.accentHex }} />
              <span>{dailyStreak.currentStreak}d</span>
            </button>
          }
        />

        <div className="flex-1 min-h-0 flex flex-col items-center justify-start pt-1 gap-1">
          <HorizontalMoveTicker
            moves={puzzleTickerMoves}
            activePlyIndex={activePuzzleTickerPly}
            onSelectPly={idx => {
              if (status !== 'solving' || isSolutionPlayback) stepToPly(idx + 1);
            }}
            onPrev={() => {
              if (status !== 'solving' || isSolutionPlayback) stepToPly((replayPly ?? solutionStates.steps.length) - 1);
            }}
            onNext={() => {
              if (status !== 'solving' || isSolutionPlayback) stepToPly((replayPly ?? 0) + 1);
            }}
            canPrev={(status !== 'solving' || isSolutionPlayback) && (replayPly ?? solutionStates.steps.length) > 0}
            canNext={(status !== 'solving' || isSolutionPlayback) && (replayPly ?? solutionStates.steps.length) < solutionStates.steps.length}
            emptyLabel={
              isWhiteTurn
                ? 'White to move — find the best tactic'
                : 'Black to move — find the best tactic'
            }
          />

          {/* Compact Matte Turn + Target Strip */}
          <div
            className="w-full px-3 min-h-[42px] py-1 flex items-center justify-between gap-2 text-xs border-y shrink-0"
            style={{
              backgroundColor: currentTheme.cardHex,
              borderTopColor: currentTheme.cardBorderHex,
              borderRightColor: currentTheme.cardBorderHex,
              borderBottomColor: currentTheme.cardBorderHex,
              borderLeftWidth: '3px',
              borderLeftStyle: 'solid',
              borderLeftColor: currentTheme.accentHex,
              color: currentTheme.textPrimary
            }}
          >
            <div className="min-w-0 flex items-center gap-2.5">
              <span
                className="w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold shrink-0 border"
                style={{
                  backgroundColor: isWhiteTurn ? '#f0f0ef' : '#262421',
                  borderColor: currentTheme.cardBorderHex,
                  color: isWhiteTurn ? '#161512' : '#f0f0ef'
                }}
                aria-hidden="true"
              >
                {isWhiteTurn ? '♔' : '♚'}
              </span>
              <div className="min-w-0 flex flex-col leading-tight">
                <span className="font-bold text-[13px] truncate">
                  {isWhiteTurn ? 'White to move' : 'Black to move'}
                </span>
                <span
                  className="text-[10.5px] truncate"
                  style={{ color: currentTheme.textSecondary }}
                >
                  {currentPuzzle.theme}
                </span>
              </div>
            </div>
            <div
              className="px-2.5 py-1 rounded-md font-mono text-xs font-extrabold tabular-nums shrink-0 border"
              style={{
                backgroundColor: currentTheme.cardSecondaryHex,
                borderColor: currentTheme.cardBorderHex,
                color: currentTheme.accentHex
              }}
            >
              {ratingDelta !== null
                ? ratingDelta >= 0
                  ? `+${ratingDelta}`
                  : `${ratingDelta}`
                : `Elo ${currentPuzzle.rating}`}
            </div>
          </div>

          <ChessBoard
            chess={chess}
            isFlipped={isBoardFlipped}
            bestMoveArrow={getBoardArrow()}
            moveClassification={activeBoardBadge}
            onMakeMove={handleMakeMove}
            disabled={
              puzzleDoneOrStopped ||
              session.status === 'opponent_replying' ||
              session.status === 'playing_solution'
            }
            edgeToEdge
            maxViewportHeightOffsetPx={phoneBoardOffset}
          />

          {/* Bottom Matte Prompt / Verdict Bar */}
          <div
            className="w-full px-3 min-h-[44px] py-1.5 flex items-center justify-between gap-2 text-xs border-y shrink-0"
            style={{
              backgroundColor:
                status === 'solved'
                  ? `${currentTheme.accentHex}18`
                  : status === 'failed' || isWrongFeedback
                  ? 'rgba(244,63,94,0.14)'
                  : currentTheme.cardSecondaryHex,
              borderColor:
                status === 'solved'
                  ? `${currentTheme.accentHex}55`
                  : status === 'failed' || isWrongFeedback
                  ? 'rgba(244,63,94,0.45)'
                  : currentTheme.cardBorderHex,
              color: currentTheme.textPrimary
            }}
          >
            {mode === 'rush' && rushFinished ? (
              <>
                <span className="font-bold truncate">Rush Complete · Score {rushScore}</span>
                <button
                  type="button"
                  onClick={() => startRushRun()}
                  className="min-h-[34px] px-3 rounded-lg font-bold text-[11px] shrink-0"
                  style={{ backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }}
                >
                  Play Again
                </button>
              </>
            ) : mode === 'streak' && streakFinished ? (
              <>
                <span className="font-bold truncate">Streak Over · {streakRunScore} Solved</span>
                <button
                  type="button"
                  onClick={startStreakRun}
                  className="min-h-[34px] px-3 rounded-lg font-bold text-[11px] shrink-0"
                  style={{ backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }}
                >
                  New Streak
                </button>
              </>
            ) : status === 'solved' ? (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <MoveClassificationBadge
                    type={solutionStates.steps[solutionStates.steps.length - 1]?.classification || 'best'}
                    size="sm"
                  />
                  <span className="font-bold truncate" style={{ color: currentTheme.accentHex }}>
                    Solved! {tacticalBreakdown.keySan}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleStartSolution}
                    className="min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold"
                    style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex, color: currentTheme.textPrimary }}
                  >
                    Replay
                  </button>
                  <button
                    type="button"
                    onClick={handleNextPuzzle}
                    className="min-h-[34px] px-3 rounded-lg text-[11px] font-bold"
                    style={{ backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }}
                  >
                    Next
                  </button>
                </div>
              </>
            ) : status === 'failed' ? (
              <>
                <div className="flex items-center gap-2 min-w-0 text-rose-400">
                  <MoveClassificationBadge type={session.solutionRevealed && isCheckpointMode ? 'best' : 'blunder'} size="sm" />
                  <span className="font-bold truncate">
                    {session.solutionRevealed && isCheckpointMode
                      ? `Solution revealed · ${session.solutionSan[session.solutionSan.length - 1] || ''}`
                      : 'Try again or view solution'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold"
                    style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex, color: currentTheme.textPrimary }}
                  >
                    Retry
                  </button>
                  {isCheckpointMode ? (
                    <button
                      type="button"
                      onClick={handleRestartPuzzle}
                      className="min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold"
                      style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex, color: currentTheme.textPrimary }}
                    >
                      Restart
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStartSolution}
                      className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold"
                      style={{ backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }}
                    >
                      Solution
                    </button>
                  )}
                </div>
              </>
            ) : isWrongFeedback ? (
              <>
                <div className="flex items-center gap-2 min-w-0 text-rose-400">
                  <MoveClassificationBadge type="blunder" size="sm" />
                  <span className="font-bold truncate">Not quite — try again from this position</span>
                </div>
                <button
                  type="button"
                  onClick={handleRetryCheckpoint}
                  className="min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold shrink-0 text-rose-400"
                  style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}
                >
                  Retry from Checkpoint
                </button>
              </>
            ) : (
              <>
                <span
                  className="truncate font-semibold"
                  style={{ color: currentTheme.textSecondary }}
                >
                  {hintLevel > 0
                    ? hintLevel === 1
                      ? 'Hint: move the highlighted piece'
                      : 'Hint: follow the board arrow'
                    : mode === 'rush'
                    ? currentPuzzle.theme
                    : currentPuzzle.description}
                </span>
                <span
                  className="text-[11px] font-mono font-bold tabular-nums shrink-0 px-2 py-0.5 rounded-md border"
                  style={{
                    backgroundColor: currentTheme.cardHex,
                    borderColor: currentTheme.cardBorderHex,
                    color: currentTheme.textPrimary
                  }}
                >
                  {moveIndex}/{Math.max(1, Math.ceil(currentPuzzle.moves.length / 2))}
                </span>
              </>
            )}
          </div>

          {solutionTransport}
        </div>

        <MobileActionBar
          items={[
            {
              id: 'modes',
              label: 'Modes',
              icon: <SlidersHorizontal className="w-4 h-4" />,
              onClick: () => setPuzzleSheet('modes'),
              active: puzzleSheet === 'modes'
            },
            {
              id: 'hint',
              label: 'Hint',
              icon: <Lightbulb className="w-4 h-4" />,
              disabled:
                status !== 'solving' || mode === 'rush' || mode === 'streak' || isSolutionPlayback,
              onClick: handleHint
            },
            status === 'failed' && isCheckpointMode
              ? {
                  id: 'retry',
                  label: 'Retry',
                  icon: <RotateCcw className="w-4 h-4" />,
                  onClick: handleRetryCheckpoint
                }
              : {
                  id: 'flip',
                  label: 'Flip',
                  icon: <Repeat className="w-4 h-4" />,
                  onClick: () => setManualFlip(f => !f)
                },
            {
              id: 'solution',
              label: isSolutionPlayback ? 'Replay' : 'Solution',
              icon: <Eye className="w-4 h-4" />,
              onClick: handleStartSolution,
              active: isSolutionPlayback
            },
            {
              id: 'next',
              label: 'Next',
              icon: <ArrowRight className="w-4 h-4" />,
              tone: status === 'solved' ? 'accent' : 'default',
              onClick: () => {
                if (mode === 'rush' && rushFinished) startRushRun();
                else if (mode === 'streak' && streakFinished) startStreakRun();
                else handleNextPuzzle();
              }
            }
          ]}
        />

        {/* Modes & Filter Sheet */}
        <MobileBottomSheet
          open={puzzleSheet === 'modes'}
          onClose={() => setPuzzleSheet('none')}
          title="Puzzle Modes & Filters"
          subtitle={`${PUZZLE_DATABASE.length.toLocaleString()} puzzles · Elo ${userPuzzleElo}`}
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'adaptive', label: 'Adaptive Rated', icon: <Target className="w-4 h-4" /> },
                  { id: 'rush', label: 'Puzzle Rush', icon: <Zap className="w-4 h-4" /> },
                  { id: 'streak', label: 'Puzzle Streak', icon: <Flame className="w-4 h-4" /> },
                  { id: 'woodpecker', label: 'Woodpecker', icon: <Repeat className="w-4 h-4" /> },
                  { id: 'review', label: `Daily Review (${unifiedReview.totalCount})`, icon: <Layers className="w-4 h-4" /> }
                ] as const
              ).map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    switchMode(m.id);
                    setPuzzleSheet('none');
                  }}
                  className="min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center gap-2"
                  style={
                    mode === m.id
                      ? { backgroundColor: currentTheme.accentHex, borderColor: currentTheme.accentHex, color: currentTheme.accentTextHex }
                      : { backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }
                  }
                >
                  {m.icon}
                  <span className="truncate">{m.label}</span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  handleLoadDailyChallenge();
                  setPuzzleSheet('none');
                }}
                disabled={loadingDaily}
                className="min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center gap-2"
                style={{
                  backgroundColor: isDailyActive ? `${currentTheme.accentHex}20` : 'var(--gm-card-2)',
                  borderColor: isDailyActive ? currentTheme.accentHex : 'var(--gm-border)',
                  color: currentTheme.accentHex
                }}
              >
                <Calendar className="w-4 h-4" />
                <span>{dailyStreak.dailyChallengeSolvedToday ? 'Daily ✓' : 'Daily Puzzle'}</span>
              </button>
            </div>



            {mode === 'rush' && (
              <div className="p-3 rounded-xl border space-y-2" style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}>
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--gm-muted)' }}>
                  Rush Format
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: '3min', label: '3:00' },
                    { id: '5min', label: '5:00' },
                    { id: 'survival', label: 'Survival' }
                  ] as const).map(fmt => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => {
                        startRushRun(fmt.id);
                        setPuzzleSheet('none');
                      }}
                      className="min-h-[40px] rounded-lg text-xs font-bold"
                      style={
                        rushVariant === fmt.id
                          ? { backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }
                          : { backgroundColor: 'var(--gm-card)', border: '1px solid var(--gm-border)' }
                      }
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mode === 'woodpecker' && (
              <div className="p-3 rounded-xl border space-y-2" style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}>
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--gm-muted)' }}>
                  Woodpecker Set
                </div>
                <HorizontalScrollRow ariaLabel="Woodpecker sets" activeKey={wpSetId} fadeColor="var(--gm-card)">
                  {WOODPECKER_SETS.map(set => (
                    <button
                      key={set.id}
                      type="button"
                      aria-pressed={wpSetId === set.id}
                      onClick={() => {
                        openWoodpeckerSet(set.id, false);
                        setPuzzleSheet('none');
                      }}
                      className="min-h-[38px] px-3 rounded-lg border text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer"
                      style={
                        wpSetId === set.id
                          ? { backgroundColor: currentTheme.accentHex, borderColor: currentTheme.accentHex, color: currentTheme.accentTextHex }
                          : { backgroundColor: 'var(--gm-card)', borderColor: 'var(--gm-border)' }
                      }
                    >
                      {set.title}
                    </button>
                  ))}
                </HorizontalScrollRow>
              </div>
            )}

            {mode === 'adaptive' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => handleSearchChange(e.target.value)}
                    placeholder="Search motif or opening..."
                    aria-label="Search puzzles by motif"
                    className="flex-1 min-h-[44px] px-3 rounded-xl border text-xs"
                    style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}
                  />
                  <select
                    value={difficultyBand}
                    onChange={e => handleDifficultyChange(e.target.value as PuzzleDifficultyBand)}
                    aria-label="Filter puzzle difficulty"
                    className="min-h-[44px] px-2.5 rounded-xl border text-xs font-semibold"
                    style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}
                  >
                    <option value="all">All</option>
                    <option value="beginner">&lt;1000</option>
                    <option value="intermediate">1000–1599</option>
                    <option value="advanced">1600–2199</option>
                    <option value="master">2200+</option>
                  </select>
                </div>

                <label className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold shrink-0" style={{ color: 'var(--gm-muted)' }}>
                    Tactical Theme
                  </span>
                  <select
                    value={selectedTacticalTheme}
                    onChange={e => {
                      handleTacticalThemeChange(e.target.value as PuzzleTacticalTheme);
                      setPuzzleSheet('none');
                    }}
                    aria-label="Filter puzzle tactical theme"
                    className="flex-1 min-h-[44px] px-3 rounded-xl border text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--gm-card-2)',
                      borderColor: selectedTacticalTheme !== 'all' ? currentTheme.accentHex : 'var(--gm-border)'
                    }}
                  >
                    {PUZZLE_TACTICAL_THEME_OPTIONS.map(opt => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label} ({opt.count})
                      </option>
                    ))}
                  </select>
                </label>

                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--gm-muted)' }}>
                    Tactical Motifs
                  </div>
                  <HorizontalScrollRow ariaLabel="Puzzle categories" activeKey={selectedCategory} fadeColor="var(--gm-card)">
                    {PUZZLE_CATEGORIES.map(cat => {
                      const active = selectedCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            handleCategoryChange(cat);
                            setPuzzleSheet('none');
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg border text-[11px] font-semibold shrink-0 whitespace-nowrap cursor-pointer"
                          style={
                            active
                              ? { backgroundColor: `${currentTheme.accentHex}22`, borderColor: currentTheme.accentHex, color: currentTheme.accentHex }
                              : { backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)', color: 'var(--gm-text-2)' }
                          }
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </HorizontalScrollRow>
                </div>
              </div>
            )}
          </div>
        </MobileBottomSheet>

        {/* Daily Streak & Stats Sheet */}
        <MobileBottomSheet
          open={puzzleSheet === 'daily'}
          onClose={() => setPuzzleSheet('none')}
          title="Daily Streak & Records"
          subtitle={`${dailyStreak.currentStreak}d active · Best ${dailyStreak.bestStreak}d`}
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-2 font-mono text-center tabular-nums">
              <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}>
                <div className="text-[10px] uppercase" style={{ color: 'var(--gm-muted)' }}>Rating</div>
                <div className="text-base font-extrabold mt-0.5"><CountUp value={userPuzzleElo} /></div>
              </div>
              <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}>
                <div className="text-[10px] uppercase" style={{ color: 'var(--gm-muted)' }}>Rush Best</div>
                <div className="text-base font-extrabold mt-0.5" style={{ color: currentTheme.accentHex }}>{rushBest}</div>
              </div>
              <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}>
                <div className="text-[10px] uppercase" style={{ color: 'var(--gm-muted)' }}>Streak Best</div>
                <div className="text-base font-extrabold mt-0.5 text-orange-400">{streakBest}</div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-1">
              {dailyStreak.last7Days.map(day => (
                <div
                  key={day.dateKey}
                  className="flex-1 h-12 rounded-xl border flex flex-col items-center justify-center text-[10px] font-mono font-bold"
                  style={{
                    backgroundColor: day.solved ? `${currentTheme.accentHex}22` : 'var(--gm-card-2)',
                    borderColor: day.solved ? currentTheme.accentHex : 'var(--gm-border)',
                    color: day.solved ? currentTheme.accentHex : 'var(--gm-muted)'
                  }}
                >
                  <span>{day.isToday ? 'Today' : day.label}</span>
                  <span className="mt-1">{day.solved ? '✓' : '·'}</span>
                </div>
              ))}
            </div>
          </div>
        </MobileBottomSheet>
      </div>
    );
  }

  return (
    <div ref={viewRef} className="gm-stage flex flex-col gap-5 max-w-6xl mx-auto px-3 sm:px-6 py-4" style={{ color: currentTheme.textPrimary }}>
      <DlcPackBanner packId="puzzles_full" />
      {/* Header + Telemetry */}
      <div
        data-gm-enter
        className="gm-panel flex flex-wrap items-center justify-between gap-4 p-5 rounded-xl border"
        style={{
          backgroundColor: currentTheme.cardHex,
          borderColor: currentTheme.cardBorderHex
        }}
      >
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight" style={{ color: currentTheme.textPrimary }}>
            Tactical Training & Puzzle Rush
          </h1>
          <p className="text-xs sm:text-sm mt-0.5 tabular-nums" style={{ color: currentTheme.textSecondary }}>
            {PUZZLE_DATABASE.length.toLocaleString()} Stockfish MultiPV-2 verified puzzles · Glicko-2 (RD ±{Math.round(glickoState.rd)})
            {puzzleVerification?.verified && puzzleVerification.source === 'stockfish'
              ? ` · SF Checked (${puzzleVerification.mateIn ? `#${puzzleVerification.mateIn}` : `+${(puzzleVerification.bestScoreCp / 100).toFixed(1)}`})`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-4 font-mono text-xs font-bold tabular-nums">
          <div className="flex items-center gap-1.5" title={`Glicko-2 Rating ${userPuzzleElo} · RD ±${Math.round(glickoState.rd)} · σ ${glickoState.volatility.toFixed(3)}`}>
            <Trophy className="w-4 h-4 text-amber-500" />
            <span style={{ color: currentTheme.textMutedHex }}>Glicko-2</span>
            <span className="text-sm" style={{ color: currentTheme.textPrimary }}><CountUp value={userPuzzleElo} /></span>
          </div>
          <span style={{ color: currentTheme.cardBorderHex }}>|</span>
          <div
            className="flex items-center gap-1.5"
            title={
              dailyStreak.solvedToday
                ? `Solved today · Best daily streak: ${dailyStreak.bestStreak} days`
                : 'Solve at least 1 puzzle today to extend your daily streak'
            }
          >
            <Calendar className="w-4 h-4 text-emerald-500" />
            <span style={{ color: currentTheme.textMutedHex }}>Daily</span>
            <span className="text-sm" style={{ color: dailyStreak.solvedToday ? '#10b981' : currentTheme.textPrimary }}>
              {dailyStreak.currentStreak}d
            </span>
          </div>
          <span style={{ color: currentTheme.cardBorderHex }}>|</span>
          <div className="flex items-center gap-1.5" title="Consecutive solves in this session">
            <Flame className="w-4 h-4 text-orange-500" />
            <span style={{ color: currentTheme.textMutedHex }}>Session</span>
            <span className="text-sm text-orange-500">{streak}</span>
          </div>
          <span style={{ color: currentTheme.cardBorderHex }}>|</span>
          <div className="flex items-center gap-1.5">
            <Zap className="w-4 h-4" style={{ color: currentTheme.accentHex }} />
            <span style={{ color: currentTheme.textMutedHex }}>Rush Best</span>
            <span className="text-sm" style={{ color: currentTheme.accentHex }}>{rushBest}</span>
          </div>
        </div>
      </div>

      {/* Daily Puzzle Streak & Weekly Milestone Tracker (linked to DAILY_STREAK_STORAGE_KEY) */}
      <section
        aria-label="Daily Puzzle Streak Tracker"
        data-testid="daily-streak-tracker"
        className="gm-panel rounded-xl p-4 border flex flex-col gap-3.5"
        style={{
          backgroundColor: currentTheme.cardHex,
          borderColor: dailyStreak.atRisk ? '#f9731666' : currentTheme.cardBorderHex
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 shrink-0" style={{ color: currentTheme.accentHex }} />
                <span className="font-display font-bold text-sm" style={{ color: currentTheme.textPrimary }}>
                  Daily Puzzle Streak
                </span>
                <span className="text-xs font-mono font-bold tabular-nums" style={{ color: currentTheme.accentHex }}>
                  {dailyStreak.currentStreak}d active
                </span>
                <span className="text-xs font-mono tabular-nums" style={{ color: currentTheme.textMutedHex }}>
                  · Best {dailyStreak.bestStreak}d · {dailyStreak.totalActiveDays} total
                </span>
              </div>
              <span
                className="text-[11px] font-mono font-semibold"
                style={{
                  color: dailyStreak.solvedToday
                    ? currentTheme.accentHex
                    : dailyStreak.atRisk
                    ? '#f97316'
                    : currentTheme.textSecondary
                }}
              >
                {dailyStreak.solvedToday
                  ? 'Solved today · Streak secured'
                  : dailyStreak.atRisk
                  ? `At risk · Solve 1 puzzle today to protect ${dailyStreak.currentStreak}d`
                  : `Weekly milestone · ${streakMilestones.weeklySolved}/7 days this week`}
              </span>
            </div>

            {/* Visual Weekly Milestone Progress Bar */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span style={{ color: currentTheme.textSecondary }}>
                  Milestone Goal: {dailyStreak.currentStreak}/{streakMilestones.targetDays} days ({streakMilestones.progressPct}%)
                </span>
                <span style={{ color: currentTheme.textMutedHex }}>
                  7-Day Cadence: {streakMilestones.weeklySolved}/7
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Daily puzzle streak milestone progress"
                aria-valuemin={0}
                aria-valuemax={streakMilestones.targetDays}
                aria-valuenow={Math.min(dailyStreak.currentStreak, streakMilestones.targetDays)}
                className="w-full h-2.5 rounded-full overflow-hidden"
                style={{
                  backgroundColor: currentTheme.cardSecondaryHex,
                  border: `1px solid ${currentTheme.cardBorderHex}`
                }}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(dailyStreak.currentStreak > 0 ? 6 : 0, streakMilestones.progressPct)}%`,
                    backgroundColor: dailyStreak.atRisk ? '#f97316' : currentTheme.accentHex
                  }}
                />
              </div>
            </div>
          </div>

          {/* 7-Day Activity Strip */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {dailyStreak.last7Days.map(day => (
              <div
                key={day.dateKey}
                title={`${day.dateKey}${day.solved ? ' · Solved' : ' · Not solved yet'}`}
                className="flex flex-col items-center justify-center w-10 h-11 rounded-lg border text-[10px] font-mono font-bold transition"
                style={{
                  backgroundColor: day.solved ? `${currentTheme.accentHex}22` : currentTheme.cardSecondaryHex,
                  borderColor: day.solved
                    ? currentTheme.accentHex
                    : day.isToday
                    ? '#f9731688'
                    : currentTheme.cardBorderHex,
                  color: day.solved ? currentTheme.accentHex : day.isToday ? currentTheme.textPrimary : currentTheme.textMutedHex
                }}
              >
                <span className="leading-none">{day.isToday ? 'Today' : day.label}</span>
                <span className="mt-1 flex items-center justify-center h-3.5">
                  {day.solved ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  ) : (
                    <span
                      className="w-2 h-2 rounded-full opacity-45"
                      style={{ backgroundColor: day.isToday ? '#f97316' : currentTheme.textMutedHex }}
                    />
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Mode Switcher + Theme Filters */}
      <div
        className="gm-panel rounded-xl p-3.5 border flex flex-col gap-3"
        style={{
          backgroundColor: currentTheme.cardHex,
          borderColor: currentTheme.cardBorderHex
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Mode Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <HorizontalScrollRow
              ariaLabel="Puzzle modes"
              activeKey={mode}
              fadeColor={currentTheme.cardSecondaryHex}
              className="p-1 rounded-lg border"
              style={{
                backgroundColor: currentTheme.cardSecondaryHex,
                borderColor: currentTheme.cardBorderHex
              }}
            >
              <button
                type="button"
                onClick={() => switchMode('adaptive')}
                className={`${mode === 'adaptive' ? 'gm-3d-btn gm-3d-compact' : ''} flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap shrink-0`}
                style={{
                  backgroundColor: mode === 'adaptive' ? currentTheme.accentHex : 'transparent',
                  color: mode === 'adaptive' ? currentTheme.accentTextHex : currentTheme.textSecondary
                }}
              >
                <Target className="w-3.5 h-3.5" />
                <span>Adaptive Rated</span>
              </button>

              <button
                type="button"
                onClick={() => switchMode('streak')}
                className={`${mode === 'streak' ? 'gm-3d-btn gm-3d-compact' : ''} flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap shrink-0`}
                style={{
                  backgroundColor: mode === 'streak' ? currentTheme.accentHex : 'transparent',
                  color: mode === 'streak' ? currentTheme.accentTextHex : currentTheme.textSecondary
                }}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>Puzzle Streak</span>
              </button>

              <button
                type="button"
                onClick={() => switchMode('woodpecker')}
                className={`${mode === 'woodpecker' ? 'gm-3d-btn gm-3d-compact' : ''} flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap shrink-0`}
                style={{
                  backgroundColor: mode === 'woodpecker' ? currentTheme.accentHex : 'transparent',
                  color: mode === 'woodpecker' ? currentTheme.accentTextHex : currentTheme.textSecondary
                }}
              >
                <Repeat className="w-3.5 h-3.5" />
                <span>Woodpecker</span>
              </button>

              <button
                type="button"
                onClick={() => switchMode('rush')}
                className={`${mode === 'rush' ? 'gm-3d-btn gm-3d-compact' : ''} flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap shrink-0`}
                style={{
                  backgroundColor: mode === 'rush' ? currentTheme.accentHex : 'transparent',
                  color: mode === 'rush' ? currentTheme.accentTextHex : currentTheme.textSecondary
                }}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Puzzle Rush</span>
              </button>

              <button
                type="button"
                onClick={() => switchMode('review')}
                className={`${mode === 'review' ? 'gm-3d-btn gm-3d-compact' : ''} flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap shrink-0`}
                style={{
                  backgroundColor: mode === 'review' ? currentTheme.accentHex : 'transparent',
                  color: mode === 'review' ? currentTheme.accentTextHex : currentTheme.textSecondary
                }}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Daily Review ({unifiedReview.totalCount})</span>
              </button>
            </HorizontalScrollRow>

            <button
              type="button"
              onClick={handleLoadDailyChallenge}
              disabled={loadingDaily}
              aria-busy={loadingDaily}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-bold transition hover:opacity-85 disabled:opacity-50 whitespace-nowrap"
              style={{
                backgroundColor: isDailyActive ? `${currentTheme.accentHex}20` : currentTheme.cardSecondaryHex,
                borderColor: isDailyActive ? currentTheme.accentHex : currentTheme.cardBorderHex,
                color: currentTheme.accentHex
              }}
            >
              {dailyStreak.dailyChallengeSolvedToday ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Calendar className="w-3.5 h-3.5" />
              )}
              <span>
                {dailyStreak.dailyChallengeSolvedToday ? 'Daily Challenge ✓' : 'Daily Challenge'}
              </span>
            </button>
          </div>

          <InlineRefreshHairline active={loadingDaily} reserveSpace label="Fetching daily challenge" />
          {dailyError && !loadingDaily && (
            <div role="alert" className="text-[11px] font-medium px-2.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300">
              {dailyError}
            </div>
          )}

          {/* Search, Theme & Difficulty Band Filters */}
          {mode === 'adaptive' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: currentTheme.textMutedHex }} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => handleSearchChange(e.target.value)}
                  placeholder="Search motif or opening..."
                  aria-label="Search puzzles by motif"
                  className="pl-8 pr-2.5 py-1.5 rounded-lg border text-xs w-44 sm:w-52 focus:outline-none"
                  style={{
                    backgroundColor: currentTheme.cardSecondaryHex,
                    borderColor: currentTheme.cardBorderHex,
                    color: currentTheme.textPrimary
                  }}
                />
              </div>

              <label className="flex items-center gap-2 text-xs">
                <span className="font-semibold" style={{ color: currentTheme.textSecondary }}>Theme</span>
                <select
                  value={selectedTacticalTheme}
                  onChange={e => handleTacticalThemeChange(e.target.value as PuzzleTacticalTheme)}
                  aria-label="Filter puzzle tactical theme"
                  className="px-2.5 py-1.5 rounded-lg border font-semibold text-xs focus:outline-none cursor-pointer"
                  style={{
                    backgroundColor: currentTheme.cardSecondaryHex,
                    borderColor:
                      selectedTacticalTheme !== 'all'
                        ? currentTheme.accentHex
                        : currentTheme.cardBorderHex,
                    color: currentTheme.textPrimary
                  }}
                >
                  {PUZZLE_TACTICAL_THEME_OPTIONS.map(opt => (
                    <option key={opt.id} value={opt.id} style={{ backgroundColor: currentTheme.cardHex }}>
                      {opt.label} ({opt.count})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-2 text-xs">
                <span className="font-semibold" style={{ color: currentTheme.textSecondary }}>Level</span>
                <select
                  value={difficultyBand}
                  onChange={e => handleDifficultyChange(e.target.value as PuzzleDifficultyBand)}
                  aria-label="Filter puzzle difficulty"
                  className="px-2.5 py-1.5 rounded-lg border font-semibold text-xs focus:outline-none cursor-pointer"
                  style={{
                    backgroundColor: currentTheme.cardSecondaryHex,
                    borderColor: currentTheme.cardBorderHex,
                    color: currentTheme.textPrimary
                  }}
                >
                  <option value="all" style={{ backgroundColor: currentTheme.cardHex }}>All Ratings ({PUZZLE_DATABASE.length})</option>
                  <option value="beginner" style={{ backgroundColor: currentTheme.cardHex }}>Beginner (&lt;1000)</option>
                  <option value="intermediate" style={{ backgroundColor: currentTheme.cardHex }}>Intermediate (1000–1599)</option>
                  <option value="advanced" style={{ backgroundColor: currentTheme.cardHex }}>Advanced (1600–2199)</option>
                  <option value="master" style={{ backgroundColor: currentTheme.cardHex }}>Master (2200+)</option>
                </select>
              </label>
            </div>
          )}
        </div>

        {/* Tactical Motif Filter */}
        {mode === 'adaptive' && (
          <HorizontalScrollRow
            ariaLabel="Tactical motif filter"
            activeKey={selectedCategory}
            fadeColor={currentTheme.cardHex}
            className="pt-2 border-t"
            style={{ borderColor: currentTheme.cardBorderHex }}
          >
            {PUZZLE_CATEGORIES.map(cat => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleCategoryChange(cat)}
                  className="px-2.5 py-1 rounded-md border text-[11px] font-semibold transition hover:opacity-85 shrink-0 whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: active ? `${currentTheme.accentHex}20` : currentTheme.cardSecondaryHex,
                    borderColor: active ? currentTheme.accentHex : currentTheme.cardBorderHex,
                    color: active ? currentTheme.accentHex : currentTheme.textSecondary
                  }}
                >
                  {cat}
                </button>
              );
            })}
          </HorizontalScrollRow>
        )}

        {/* Puzzle Streak HUD Strip */}
        {mode === 'streak' && (
          <div
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs font-mono font-bold tabular-nums"
            style={{
              backgroundColor: currentTheme.cardSecondaryHex,
              borderColor: streakFinished ? '#f43f5e' : currentTheme.accentHex
            }}
          >
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-orange-500" />
                <span>Streak: <span style={{ color: currentTheme.accentHex }}>{streakRunScore}</span></span>
              </span>
              <span style={{ color: currentTheme.textSecondary }}>
                Best: <span style={{ color: currentTheme.textPrimary }}>{streakBest}</span>
              </span>
              <span style={{ color: currentTheme.textMutedHex }}>
                Sudden Death · Climbing Elo ({Math.min(2600, 600 + streakRunScore * 45)})
              </span>
            </div>
            <button
              type="button"
              onClick={startStreakRun}
              className="px-3 py-1.5 rounded-md font-sans font-bold text-xs transition hover:opacity-90 whitespace-nowrap shrink-0"
              style={{ backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }}
            >
              Restart Streak
            </button>
          </div>
        )}

        {/* Woodpecker Method HUD Strip */}
        {mode === 'woodpecker' && (
          <div
            className="flex flex-col gap-2.5 px-4 py-3 rounded-lg border text-xs"
            style={{
              backgroundColor: currentTheme.cardSecondaryHex,
              borderColor: wpCycleFinished ? '#10b981' : currentTheme.accentHex
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <HorizontalScrollRow ariaLabel="Woodpecker set selector" activeKey={wpSetId} fadeColor={currentTheme.cardSecondaryHex} containerClassName="flex-1 min-w-0">
                {WOODPECKER_SETS.map(set => (
                  <button
                    key={set.id}
                    type="button"
                    aria-pressed={wpSetId === set.id}
                    onClick={() => openWoodpeckerSet(set.id, false)}
                    className="px-2.5 py-1.5 rounded-md border text-[11px] font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: wpSetId === set.id ? currentTheme.accentHex : currentTheme.cardHex,
                      borderColor: wpSetId === set.id ? currentTheme.accentHex : currentTheme.cardBorderHex,
                      color: wpSetId === set.id ? currentTheme.accentTextHex : currentTheme.textPrimary
                    }}
                  >
                    {set.title}
                  </button>
                ))}
              </HorizontalScrollRow>
              <div className="flex flex-wrap items-center gap-4 font-mono font-bold tabular-nums">
                <span style={{ color: currentTheme.accentHex }}>
                  Cycle {wpActiveProgress.currentCycle} / 7
                </span>
                <span style={{ color: currentTheme.textPrimary }}>
                  {Math.min(wpActiveProgress.index + (wpCycleFinished ? 0 : 1), wpDeck.length)} / {wpDeck.length}
                </span>
                <span className="flex items-center gap-1" style={{ color: currentTheme.textSecondary }}>
                  <Clock className="w-3.5 h-3.5" />
                  {formatTimer(wpElapsedSec)}
                </span>
                <button
                  type="button"
                  onClick={() => resetWoodpeckerAll(wpSetId)}
                  className="px-2.5 py-1 rounded border font-sans text-[11px] font-semibold hover:opacity-85 whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: currentTheme.cardHex,
                    borderColor: currentTheme.cardBorderHex,
                    color: currentTheme.textSecondary
                  }}
                >
                  Reset Deck
                </button>
              </div>
            </div>

            <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: currentTheme.cardHex }}>
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${Math.round((wpActiveProgress.index / Math.max(1, wpDeck.length)) * 100)}%`,
                  backgroundColor: currentTheme.accentHex
                }}
              />
            </div>

            {wpActiveProgress.completedCycles.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums" style={{ color: currentTheme.textSecondary }}>
                <span className="font-sans font-semibold" style={{ color: currentTheme.textPrimary }}>Cycle History:</span>
                {wpActiveProgress.completedCycles.slice(-4).map((c, idx) => (
                  <span key={`${c.cycle}-${idx}`}>
                    C{c.cycle}: {formatTimer(c.elapsedSec)} · {c.accuracyPct}%
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Puzzle Rush HUD Strip + Format Switcher */}
        {mode === 'rush' && (
          <div
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs font-mono font-bold tabular-nums"
            style={{
              backgroundColor: currentTheme.cardSecondaryHex,
              borderColor: rushFinished ? '#f43f5e' : currentTheme.accentHex
            }}
          >
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5">
                <Clock
                  className="w-4 h-4"
                  style={{
                    color:
                      rushVariant === 'survival'
                        ? currentTheme.accentHex
                        : rushSecondsLeft <= 30
                        ? '#f43f5e'
                        : currentTheme.accentHex
                  }}
                />
                <span
                  style={{
                    color:
                      rushVariant !== 'survival' && rushSecondsLeft <= 30
                        ? '#f43f5e'
                        : currentTheme.textPrimary
                  }}
                >
                  {rushVariant === 'survival' ? 'Survival ∞' : formatTimer(rushSecondsLeft)}
                </span>
              </span>
              <span>
                Score: <span style={{ color: currentTheme.accentHex }}>{rushScore}</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span>Strikes:</span>
                {[0, 1, 2].map(idx => (
                  <span
                    key={idx}
                    className="inline-flex w-4 h-4 items-center justify-center rounded border text-[10px]"
                    style={{
                      backgroundColor: idx < rushStrikes ? '#f43f5e25' : currentTheme.cardHex,
                      borderColor: idx < rushStrikes ? '#f43f5e' : currentTheme.cardBorderHex,
                      color: idx < rushStrikes ? '#f43f5e' : currentTheme.textMutedHex
                    }}
                  >
                    {idx < rushStrikes ? 'X' : '·'}
                  </span>
                ))}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-sans">
              <div
                className="flex items-center gap-1 p-0.5 rounded-md border"
                style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}
              >
                {([
                  { id: '3min', label: '3:00' },
                  { id: '5min', label: '5:00' },
                  { id: 'survival', label: 'Survival' }
                ] as const).map(fmt => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => startRushRun(fmt.id)}
                    className="px-2 py-1 rounded text-[11px] font-bold transition whitespace-nowrap"
                    style={{
                      backgroundColor: rushVariant === fmt.id ? currentTheme.accentHex : 'transparent',
                      color: rushVariant === fmt.id ? currentTheme.accentTextHex : currentTheme.textSecondary
                    }}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => startRushRun()}
                className="px-3 py-1.5 rounded-md font-bold text-xs transition hover:opacity-90 whitespace-nowrap"
                style={{
                  backgroundColor: currentTheme.accentHex,
                  color: currentTheme.accentTextHex
                }}
              >
                Restart
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Board & Tactical Panel */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-5 items-start">
        <div className="md:col-span-7 flex flex-col items-center gap-2">
          {isTabletViewport && (
            <div className="w-full" style={{ maxWidth: boardPlateMaxWidth }}>
              <HorizontalMoveTicker
                moves={puzzleTickerMoves}
                activePlyIndex={activePuzzleTickerPly}
                onSelectPly={idx => {
                  if (status !== 'solving') stepToPly(idx + 1);
                }}
                onPrev={() => {
                  if (status !== 'solving') stepToPly((replayPly ?? solutionStates.steps.length) - 1);
                }}
                onNext={() => {
                  if (status !== 'solving') stepToPly((replayPly ?? 0) + 1);
                }}
                canPrev={status !== 'solving' && (replayPly ?? solutionStates.steps.length) > 0}
                canNext={status !== 'solving' && (replayPly ?? solutionStates.steps.length) < solutionStates.steps.length}
                emptyLabel={
                  currentPuzzle.playerColor === 'w'
                    ? 'White to move — find the best tactic'
                    : 'Black to move — find the best tactic'
                }
              />
            </div>
          )}

          {(() => {
            const isWhiteTurn = currentPuzzle.playerColor === 'w';
            return (
              <div
                className="w-full flex items-center justify-between px-3.5 py-2 min-h-[44px] rounded-lg border text-xs font-semibold"
                style={{
                  maxWidth: boardPlateMaxWidth,
                  backgroundColor: currentTheme.cardHex,
                  borderTopColor: currentTheme.cardBorderHex,
                  borderRightColor: currentTheme.cardBorderHex,
                  borderBottomColor: currentTheme.cardBorderHex,
                  borderLeftWidth: '3px',
                  borderLeftStyle: 'solid',
                  borderLeftColor: currentTheme.accentHex,
                  color: currentTheme.textPrimary
                }}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold shrink-0 border"
                    style={{
                      backgroundColor: isWhiteTurn ? '#f0f0ef' : '#262421',
                      borderColor: currentTheme.cardBorderHex,
                      color: isWhiteTurn ? '#161512' : '#f0f0ef'
                    }}
                    aria-hidden="true"
                  >
                    {isWhiteTurn ? '♔' : '♚'}
                  </span>
                  <span className="font-bold text-[13px] truncate">
                    {isWhiteTurn ? 'White to move' : 'Black to move'}
                  </span>
                </span>
                <span
                  className="px-2.5 py-1 rounded-md font-mono font-bold tabular-nums border shrink-0"
                  style={{
                    backgroundColor: currentTheme.cardSecondaryHex,
                    borderColor: currentTheme.cardBorderHex,
                    color: currentTheme.accentHex
                  }}
                >
                  Target Elo {currentPuzzle.rating}
                </span>
              </div>
            );
          })()}

          <ChessBoard
            chess={chess}
            isFlipped={isBoardFlipped}
            bestMoveArrow={getBoardArrow()}
            moveClassification={activeBoardBadge}
            onMakeMove={handleMakeMove}
            maxViewportHeightOffsetPx={
              isTabletViewport
                ? computeLockedBoardOffsetPx('tablet', viewportHeight, {
                    tabletLandscape: isTabletLandscape,
                    hasSecondaryBanner: true,
                    hasNoPlating: hideBoardPlating
                  })
                : isPhoneViewport
              ? computeLockedBoardOffsetPx('phone', viewportHeight, {
                  hasSecondaryBanner: true,
                  hasNoPlating: hideBoardPlating
                })
              : puzzlesDesktopOffset
            }
            disabled={
              status !== 'solving' ||
              session.status === 'opponent_replying' ||
              session.status === 'playing_solution' ||
              (mode === 'rush' && rushFinished) ||
              (mode === 'streak' && streakFinished) ||
              (mode === 'woodpecker' && wpCycleFinished)
            }
          />

          {isWrongFeedback && (
            <div className="w-full max-w-[560px] mx-auto mt-2 p-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-400 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-bold min-w-0">
                <MoveClassificationBadge type="blunder" size="sm" />
                <span className="truncate">Not quite — try again from this position</span>
              </span>
              <button
                type="button"
                onClick={handleRetryCheckpoint}
                className="px-2.5 py-1.5 rounded-md border text-[11px] font-bold shrink-0"
                style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex, color: currentTheme.textPrimary }}
              >
                Retry from Checkpoint
              </button>
            </div>
          )}

          {solutionTransport}
        </div>

        <div
          className={`md:col-span-5 flex flex-col gap-3 ${
            viewportTier === 'tablet' ? 'md:max-h-[calc(100dvh-180px)] md:overflow-y-auto md:pr-1' : ''
          }`}
        >


          <div
            className="rounded-xl p-5 border flex flex-col gap-4"
            style={{
              backgroundColor: currentTheme.cardHex,
              borderColor: currentTheme.cardBorderHex
            }}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: currentTheme.accentHex }}>
                  {currentPuzzle.category || currentPuzzle.theme}
                </span>
                <span className="text-[11px] font-mono tabular-nums" style={{ color: currentTheme.textMutedHex }}>
                  {currentPuzzle.moves.length} ply line
                </span>
              </div>
              <h2 className="font-display text-lg font-bold mt-1" style={{ color: currentTheme.textPrimary }}>
                {mode === 'rush' ? currentPuzzle.theme : currentPuzzle.description}
              </h2>
              {mode === 'review' && (() => {
                const activeBlunder = currentPuzzle.id.startsWith('blunder:')
                  ? unifiedReview.items.find(i => i.kind === 'blunder' && i.id === currentPuzzle.id)
                  : null;
                return (
                  <div className="mt-2 flex flex-col gap-2">
                    <HorizontalScrollRow ariaLabel="Daily review source filter" activeKey={queueFilter} fadeColor={currentTheme.cardHex}>
                      {([
                        { id: 'all', label: `All (${unifiedReview.totalCount})` },
                        { id: 'puzzles', label: `Puzzles (${unifiedReview.puzzleCount})` },
                        { id: 'blunders', label: `My Blunders (${unifiedReview.blunderCount})` }
                      ] as const).map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          aria-pressed={queueFilter === tab.id}
                          onClick={() => {
                            setQueueFilter(tab.id);
                            const pool =
                              tab.id === 'puzzles'
                                ? unifiedReview.items.filter(i => i.kind === 'puzzle')
                                : tab.id === 'blunders'
                                ? unifiedReview.items.filter(i => i.kind === 'blunder')
                                : unifiedReview.items;
                            const firstPuz = pool[0] ? queueItemToPuzzle(pool[0]) : null;
                            if (firstPuz) setCurrentPuzzle(firstPuz);
                          }}
                          className="px-2.5 py-1 rounded-md border text-[11px] font-bold shrink-0 whitespace-nowrap cursor-pointer"
                          style={
                            queueFilter === tab.id
                              ? { backgroundColor: currentTheme.accentHex, borderColor: currentTheme.accentHex, color: currentTheme.accentTextHex }
                              : { backgroundColor: currentTheme.cardSecondaryHex, borderColor: currentTheme.cardBorderHex, color: currentTheme.textSecondary }
                          }
                        >
                          {tab.label}
                        </button>
                      ))}
                    </HorizontalScrollRow>
                    <p className="text-[11px]" style={{ color: currentTheme.textSecondary }}>
                      {unifiedReview.totalCount === 0
                        ? 'Queue clear! Every missed puzzle and reviewed blunder has been solved.'
                        : currentPuzzle.id.startsWith('blunder:')
                        ? 'Game Blunder: Solve cleanly to mark it busted across both Puzzles and Blunder Buster.'
                        : 'Missed Tactic: Solve without hints to graduate this motif from your daily review deck.'}
                    </p>
                    {activeBlunder && activeBlunder.kind === 'blunder' && onReviewGameById && (
                      <button
                        type="button"
                        onClick={() => onReviewGameById(activeBlunder.blunder.gameId)}
                        className="self-start px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer"
                        style={{
                          backgroundColor: currentTheme.cardSecondaryHex,
                          borderColor: currentTheme.cardBorderHex,
                          color: currentTheme.accentHex
                        }}
                      >
                        Open Game in Review
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>

            {mode === 'streak' && streakFinished && (
              <div
                className="p-4 rounded-lg border flex flex-col gap-2"
                style={{
                  backgroundColor: `${currentTheme.accentHex}15`,
                  borderColor: currentTheme.accentHex
                }}
              >
                <div className="font-display font-bold text-base" style={{ color: currentTheme.textPrimary }}>
                  Puzzle Streak Complete — {streakRunScore} Solved
                </div>
                <p className="text-xs tabular-nums" style={{ color: currentTheme.textSecondary }}>
                  Personal Streak Best: {streakBest}. This missed puzzle was added to your Spaced Review deck.
                </p>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={startStreakRun}
                    className="gm-3d-btn flex-1 py-2 rounded-lg text-xs font-bold whitespace-nowrap"
                    style={{ backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }}
                  >
                    Play Streak Again
                  </button>
                  {reviewQueueIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => switchMode('review')}
                      className="gm-3d-btn-surface flex-1 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap"
                      style={{
                        backgroundColor: currentTheme.cardSecondaryHex,
                        borderColor: currentTheme.cardBorderHex,
                        color: currentTheme.textPrimary
                      }}
                    >
                      Review Missed ({reviewQueueIds.length})
                    </button>
                  )}
                </div>
              </div>
            )}

            {mode === 'woodpecker' && wpCycleFinished && (() => {
              const latest = wpActiveProgress.completedCycles[wpActiveProgress.completedCycles.length - 1];
              const prevCycle = wpActiveProgress.completedCycles.length > 1
                ? wpActiveProgress.completedCycles[wpActiveProgress.completedCycles.length - 2]
                : null;
              return (
                <div
                  className="p-4 rounded-lg border flex flex-col gap-2"
                  style={{
                    backgroundColor: '#10b98115',
                    borderColor: '#10b981'
                  }}
                >
                  <div className="font-display font-bold text-base" style={{ color: currentTheme.textPrimary }}>
                    Cycle {latest?.cycle ?? wpActiveProgress.currentCycle} Complete
                  </div>
                  <p className="text-xs tabular-nums" style={{ color: currentTheme.textSecondary }}>
                    Time: {formatTimer(latest?.elapsedSec ?? wpElapsedSec)} · Accuracy: {latest?.accuracyPct ?? 100}% ({latest?.solvedCount}/{latest?.totalCount})
                    {prevCycle ? ` · Previous Cycle: ${formatTimer(prevCycle.elapsedSec)} (${prevCycle.accuracyPct}%)` : ''}
                  </p>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openWoodpeckerSet(wpSetId, true)}
                      className="gm-3d-btn flex-1 py-2 rounded-lg text-xs font-bold whitespace-nowrap"
                      style={{ backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }}
                    >
                      {wpActiveProgress.currentCycle < 7 ? `Start Cycle ${wpActiveProgress.currentCycle + 1}` : 'Repeat Master Cycle'}
                    </button>
                  </div>
                </div>
              );
            })()}

            {mode === 'rush' && rushFinished && (
              <div
                className="p-4 rounded-lg border flex flex-col gap-2"
                style={{
                  backgroundColor: `${currentTheme.accentHex}15`,
                  borderColor: currentTheme.accentHex
                }}
              >
                <div className="font-display font-bold text-base" style={{ color: currentTheme.textPrimary }}>
                  Puzzle Rush Complete — Score {rushScore}
                </div>
                <p className="text-xs" style={{ color: currentTheme.textSecondary }}>
                  Personal Best: {rushBest}. Missed puzzles have been added to your Spaced Review deck!
                </p>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => startRushRun()}
                    className="gm-3d-btn flex-1 py-2 rounded-lg text-xs font-bold"
                    style={{ backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }}
                  >
                    Play Rush Again
                  </button>
                  {reviewQueueIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => switchMode('review')}
                      className="gm-3d-btn-surface flex-1 py-2 rounded-lg text-xs font-semibold border"
                      style={{
                        backgroundColor: currentTheme.cardSecondaryHex,
                        borderColor: currentTheme.cardBorderHex,
                        color: currentTheme.textPrimary
                      }}
                    >
                      Review Missed ({reviewQueueIds.length})
                    </button>
                  )}
                </div>
              </div>
            )}

            {status === 'solved' && !rushFinished && !streakFinished && !wpCycleFinished && (() => {
              const solveClass = solutionStates.steps[solutionStates.steps.length - 1]?.classification || 'best';
              const meta = CLASSIFICATION_META[solveClass];
              return (
                <div
                  className="p-4 rounded-lg border flex items-center justify-between"
                  style={{
                    backgroundColor: `${meta.hex}15`,
                    borderColor: `${meta.hex}45`,
                    color: meta.hex
                  }}
                >
                  <div className="flex items-center gap-3">
                    <MoveClassificationBadge type={solveClass} size="lg" />
                    <div>
                      <div className="font-bold text-sm" style={{ color: currentTheme.textPrimary }}>
                        {meta.label} — Solved cleanly
                      </div>
                      <div className="text-xs" style={{ color: currentTheme.textSecondary }}>
                        {mode === 'review' && hintLevel === 0
                          ? 'Graduated from your Spaced Review deck.'
                          : autoNext && mode === 'adaptive'
                          ? 'Auto-advancing to next puzzle…'
                          : 'Tactical motif completed.'}
                      </div>
                    </div>
                  </div>
                  {ratingDelta !== null && (
                    <span className="font-mono font-bold text-lg tabular-nums">
                      +{ratingDelta}
                    </span>
                  )}
                </div>
              );
            })()}

            {status === 'failed' && !rushFinished && !streakFinished && !wpCycleFinished && (
              <div className="p-4 rounded-lg bg-rose-500/10 border border-rose-500/35 text-rose-500 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <MoveClassificationBadge type={session.solutionRevealed && isCheckpointMode ? 'best' : 'blunder'} size="lg" />
                  <div>
                    <div className="font-bold text-sm">
                      {session.solutionRevealed && isCheckpointMode
                        ? 'Solution revealed on the board'
                        : 'Blunder — Incorrect Move'}
                    </div>
                    <div className="text-xs opacity-85">
                      {session.solutionRevealed && isCheckpointMode
                        ? 'Review the line on the board, then retry from your checkpoint or restart.'
                        : 'Added to your Spaced Review deck for later mastery.'}
                    </div>
                  </div>
                </div>
                {ratingDelta !== null && (
                  <span className="font-mono font-bold text-lg tabular-nums">
                    {ratingDelta}
                  </span>
                )}
              </div>
            )}

            {isWrongFeedback && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/35 text-rose-400 text-xs font-semibold flex items-center gap-2">
                <MoveClassificationBadge type="blunder" size="sm" />
                <span>
                  Not quite — your progress is held at checkpoint ply {session.checkpointPly}. Retrying from here automatically.
                </span>
              </div>
            )}

            {/* Post-Solve / Post-Fail Interactive Solution Stepper + Decode Why + Coach Why */}
            {(status === 'solved' || status === 'failed') && (
              <div
                className="p-3.5 rounded-lg border flex flex-col gap-3"
                style={{
                  backgroundColor: currentTheme.cardSecondaryHex,
                  borderColor: currentTheme.cardBorderHex
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: currentTheme.accentHex }}>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Solution · {tacticalBreakdown.keySan} ({tacticalBreakdown.evalLabel})</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleAskCoachWhy}
                    disabled={loadingCoachNote}
                    aria-busy={loadingCoachNote}
                    className="flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-bold transition hover:opacity-85 disabled:opacity-50 whitespace-nowrap"
                    style={{
                      backgroundColor: currentTheme.cardHex,
                      borderColor: `${currentTheme.accentHex}50`,
                      color: currentTheme.accentHex
                    }}
                  >
                    <Bot className="w-3 h-3" />
                    <span>Ask Coach Why</span>
                  </button>
                </div>

                <ul className="space-y-1 text-xs" style={{ color: currentTheme.textPrimary }}>
                  {tacticalBreakdown.reasons.map((r, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span style={{ color: currentTheme.accentHex }}>·</span>
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>

                {coachNoteError && (
                  <div className="p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs space-y-2">
                    <p style={{ color: currentTheme.textPrimary }}>{coachNoteError}</p>
                    <button
                      type="button"
                      onClick={handleUseLocalCoachBreakdown}
                      disabled={loadingCoachOffline}
                      aria-busy={loadingCoachOffline}
                      className="px-2.5 py-1 rounded-md border font-bold text-[11px] transition hover:opacity-85 disabled:opacity-50 whitespace-nowrap"
                      style={{
                        backgroundColor: currentTheme.cardHex,
                        borderColor: currentTheme.cardBorderHex,
                        color: currentTheme.accentHex
                      }}
                    >
                      Use Local Breakdown
                    </button>
                  </div>
                )}

                <SyncRegion
                  isBusy={loadingCoachNote || loadingCoachOffline}
                  label="Puzzle coach explanation"
                  className="space-y-1.5"
                >
                  {(loadingCoachNote || loadingCoachOffline) && (
                    <InlineRefreshHairline active reserveSpace label="Generating coach note" />
                  )}
                  {(loadingCoachNote || loadingCoachOffline) && !coachNote && (
                    <CoachCardSkeleton />
                  )}
                </SyncRegion>

                {coachNote && (
                  <div
                    className="p-2.5 rounded-lg border text-xs space-y-1"
                    style={{
                      backgroundColor: currentTheme.cardHex,
                      borderColor: `${currentTheme.accentHex}45`
                    }}
                  >
                    <div className="font-bold flex items-center gap-1.5" style={{ color: currentTheme.accentHex }}>
                      <Bot className="w-3.5 h-3.5" />
                      <span>{coachNote.headline}</span>
                    </div>
                    <p style={{ color: currentTheme.textPrimary }}>{coachNote.whyMoveWorkedOrFailed}</p>
                    <p className="text-[11px]" style={{ color: currentTheme.textSecondary }}>
                      <span className="font-semibold">Idea: </span>{coachNote.bestMoveIdea}
                    </p>
                    <p className="text-[10px]" style={{ color: currentTheme.textMutedHex }}>
                      {coachNote.source === 'gemini'
                        ? 'AI-generated explanation (Gemini) · Tactical line verified against solution'
                        : 'Local chess heuristics · Tactical line verified against solution'}
                    </p>
                  </div>
                )}

                {/* Interactive Line Stepper with Move Classification Badges */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: currentTheme.cardBorderHex }}>
                  <HorizontalScrollRow
                    ariaLabel="Solution steps"
                    activeKey={replayPly}
                    fadeColor={currentTheme.cardSecondaryHex}
                    containerClassName="flex-1 min-w-0"
                    className="gap-1 font-mono text-[11px] py-0.5"
                  >
                    {solutionStates.steps.map((s, idx) => (
                      <button
                        key={idx}
                        type="button"
                        aria-pressed={replayPly === idx + 1}
                        onClick={() => stepToPly(idx + 1)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-bold transition shrink-0 whitespace-nowrap cursor-pointer"
                        style={{
                          backgroundColor: replayPly === idx + 1 ? currentTheme.accentHex : currentTheme.cardHex,
                          borderColor: replayPly === idx + 1 ? currentTheme.accentHex : currentTheme.cardBorderHex,
                          color: replayPly === idx + 1 ? currentTheme.accentTextHex : currentTheme.textPrimary
                        }}
                      >
                        <MoveClassificationBadge type={s.classification} size="xs" />
                        <span>{s.san}</span>
                      </button>
                    ))}
                  </HorizontalScrollRow>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => stepToPly(0)}
                      aria-label="Reset puzzle board"
                      className="p-1 rounded border hover:opacity-80"
                      style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepToPly((replayPly ?? solutionStates.steps.length) - 1)}
                      aria-label="Previous solution move"
                      className="p-1 rounded border hover:opacity-80"
                      style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepToPly((replayPly ?? 0) + 1)}
                      aria-label="Next solution move"
                      className="p-1 rounded border hover:opacity-80"
                      style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepToPly(solutionStates.steps.length)}
                      aria-label="Final solution position"
                      className="p-1 rounded border hover:opacity-80"
                      style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {hintLevel > 0 && status === 'solving' && (
              <div
                className="p-3 rounded-lg border text-xs flex items-start gap-2"
                style={{
                  backgroundColor: currentTheme.cardSecondaryHex,
                  borderColor: currentTheme.cardBorderHex,
                  color: currentTheme.textPrimary
                }}
              >
                <Target className="w-4 h-4 shrink-0 mt-0.5" style={{ color: currentTheme.accentHex }} />
                <span>
                  {hintLevel === 1
                    ? 'Focus on the highlighted piece to launch the forcing sequence.'
                    : 'Follow the engine arrow on the board to complete the tactic.'}
                </span>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-3 border-t" style={{ borderColor: currentTheme.cardBorderHex }}>
              {mode === 'adaptive' && (
                <label className="flex items-center justify-between text-xs py-1 cursor-pointer">
                  <span className="font-medium" style={{ color: currentTheme.textSecondary }}>
                    Auto-Next on Clean Solve
                  </span>
                  <input
                    type="checkbox"
                    aria-label="Auto-Next on Clean Solve"
                    checked={autoNext}
                    onChange={e => setAutoNext(e.target.checked)}
                    className="w-4 h-4 rounded cursor-pointer"
                    style={{ accentColor: currentTheme.accentHex }}
                  />
                </label>
              )}

              {status === 'solving' && mode !== 'rush' && mode !== 'streak' && (
                <button
                  type="button"
                  onClick={handleHint}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-semibold border transition hover:opacity-85"
                  style={{
                    backgroundColor: currentTheme.cardSecondaryHex,
                    color: currentTheme.textPrimary,
                    borderColor: currentTheme.cardBorderHex
                  }}
                >
                  <Lightbulb className="w-4 h-4 text-amber-500" />
                  <span>{hintLevel === 0 ? 'Reveal Piece Hint' : hintLevel === 1 ? 'Show Solution Move' : 'Hint Active'}</span>
                </button>
              )}

              {status === 'failed' && isCheckpointMode && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleRetryCheckpoint}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-semibold border transition hover:opacity-85"
                    style={{
                      backgroundColor: currentTheme.cardSecondaryHex,
                      color: currentTheme.textPrimary,
                      borderColor: currentTheme.cardBorderHex
                    }}
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>{session.checkpointPly > 0 ? 'Retry Checkpoint' : 'Retry Puzzle'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRestartPuzzle}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-semibold border transition hover:opacity-85"
                    style={{
                      backgroundColor: currentTheme.cardSecondaryHex,
                      color: currentTheme.textPrimary,
                      borderColor: currentTheme.cardBorderHex
                    }}
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Restart Puzzle</span>
                  </button>
                </div>
              )}

              {(status === 'solved' || status === 'failed') && (mode === 'adaptive' || mode === 'review') && (
                <button
                  type="button"
                  onClick={handleNextPuzzle}
                  className="gm-3d-btn w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition hover:opacity-90"
                  style={{
                    backgroundColor: currentTheme.accentHex,
                    color: currentTheme.accentTextHex
                  }}
                >
                  <span>{mode === 'review' ? 'Next Review Puzzle' : 'Next Adaptive Puzzle'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
