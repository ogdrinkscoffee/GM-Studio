import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Cpu,
  Dumbbell,
  Eye,
  GraduationCap,
  Lightbulb,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  Sparkles,
  Swords,
  Trophy,
  Undo2,
  X,
  List,
  Pause
} from 'lucide-react';
import { Skeleton } from './ui/Skeleton';
import {
  COURSE_LIBRARY,
  CourseBook,
  CourseCategory,
  CourseChapter,
  CoursesProgressMap,
  buildCourseChapterTimeline,
  computeBookStats,
  getCourseChapterKey,
  isChapterDue,
  loadCoursesProgress,
  markChapterLearned,
  recordChapterImplementWin,
  recordChapterPractice
} from '../engine/courses';
import { BotProfile, createCustomBotProfile, formatEvaluation } from '../engine/chessEngine';
import { engineGetAIMove, engineSearch } from '../engine/engineClient';
import { getCoachDefinition } from '../engine/coaches';
import { PROGRESS_EVENT } from '../engine/progressEvents';
import { useAppTheme } from '../context/ThemeContext';
import { ChessBoard, getBoardMaxWidthPx } from './ChessBoard';
import { sounds } from '../utils/sound';
import { computeLockedBoardOffsetPx, useViewportInfo } from '../hooks/useViewportTier';
import {
  HorizontalMoveTicker,
  MobileActionBar,
  MobileBoardTopBar,
  MobileBottomSheet,
  TickerMoveItem,
  useImmersiveBoardMode
} from './MobileNativeUI';

type CourseFilter = 'All' | CourseCategory | 'Due Reviews';
type CourseMode = 'learn' | 'practice' | 'implement';

interface CoursesViewProps {
  initialBookId?: string | null;
  onConsumeInitialBook?: () => void;
}

const FILTER_TABS: CourseFilter[] = [
  'All',
  'Openings',
  'Tactics',
  'Strategy',
  'Endgames',
  'Classics',
  'Due Reviews'
];

const SPARRING_TIERS: { id: string; label: string; elo: number; blunderRate: number }[] = [
  { id: 'club', label: 'Club · 1400', elo: 1400, blunderRate: 0 },
  { id: 'strong', label: 'Master · 1750', elo: 1750, blunderRate: 0 },
  { id: 'gm', label: 'GM · 2150', elo: 2150, blunderRate: 0 }
];

function playMoveFx(san: string) {
  if (san.includes('#') || san.includes('+')) sounds.playCheck();
  else if (san.startsWith('O-O')) sounds.playCastle();
  else if (san.includes('x')) sounds.playCapture();
  else sounds.playMove();
}

function replayChapterUpTo(chapter: CourseChapter, plyCount: number): Chess {
  let chess: Chess;
  try {
    chess = new Chess(chapter.startFen);
  } catch {
    chess = new Chess();
  }
  const capped = Math.min(plyCount, chapter.moves.length);
  for (let i = 0; i < capped; i++) {
    try {
      chess.move(chapter.moves[i]);
    } catch {
      break;
    }
  }
  return chess;
}

function formatEvalText(whiteCp: number): string {
  return formatEvaluation(whiteCp);
}

export const CoursesView: React.FC<CoursesViewProps> = ({
  initialBookId,
  onConsumeInitialBook
}) => {
  const { theme, settings } = useAppTheme();
  const {
    tier: viewportTier,
    height: viewportHeight,
    isPhone: isPhoneViewport,
    isTablet: isTabletViewport,
    isTabletLandscape
  } = useViewportInfo();
  const configuredBoardPx = getBoardMaxWidthPx(settings.boardSize);
  const coursePlateMaxWidth = isPhoneViewport
    ? '100%'
    : isTabletViewport
    ? `${configuredBoardPx}px`
    : `min(100%, min(${configuredBoardPx}px, max(240px, calc(100dvh - 220px))))`;
  const [courseSheet, setCourseSheet] = useState<'none' | 'chapters' | 'mode' | 'lesson'>('none');
  const [progress, setProgress] = useState<CoursesProgressMap>(() => loadCoursesProgress());
  const [categoryFilter, setCategoryFilter] = useState<CourseFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBookId, setSelectedBookId] = useState<string | null>(initialBookId ?? null);
  const [selectedChapterIdx, setSelectedChapterIdx] = useState(0);
  const [mode, setMode] = useState<CourseMode>('learn');
  const [isFlipped, setIsFlipped] = useState(false);

  // Learn mode state
  const [learnPly, setLearnPly] = useState(0);
  const [showLearnArrow, setShowLearnArrow] = useState(true);
  const [autoPlaying, setAutoPlaying] = useState(false);

  // Practice (MoveTrainer SM-2) state
  const [practicePly, setPracticePly] = useState(0);
  const [practiceMistakes, setPracticeMistakes] = useState(0);
  const [practiceWrongTries, setPracticeWrongTries] = useState(0);
  const [practiceDone, setPracticeDone] = useState(false);
  const [practiceFeedback, setPracticeFeedback] = useState<{ tone: 'good' | 'warn' | 'info'; text: string }>({
    tone: 'info',
    text: 'Play the textbook move from memory.'
  });
  const [practiceHintArrow, setPracticeHintArrow] = useState<{ from: Square; to: Square } | null>(null);
  const practiceTimerRef = useRef<number | null>(null);
  const [practiceRunId, setPracticeRunId] = useState(0);

  // Implement (Live Thematic Sparring) state
  const [sparringTierId, setSparringTierId] = useState<string>('club');
  const [sparringFen, setSparringFen] = useState<string>(() => new Chess().fen());
  const [sparringHistory, setSparringHistory] = useState<string[]>([]);
  const [sparringThinking, setSparringThinking] = useState(false);
  const [sparringResult, setSparringResult] = useState<string | null>(null);
  const [sparringEvalCp, setSparringEvalCp] = useState<number>(0);
  const [sparringHintArrow, setSparringHintArrow] = useState<{ from: Square; to: Square } | null>(null);
  const [sparringStatusMsg, setSparringStatusMsg] = useState<string>('Apply the chapter idea against the engine.');
  const sparringSessionRef = useRef<number>(0);

  // Keep local progress synced when Vault reset or another tab updates it
  useEffect(() => {
    const sync = () => setProgress(loadCoursesProgress());
    window.addEventListener(PROGRESS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    if (initialBookId) {
      const exists = COURSE_LIBRARY.some(b => b.id === initialBookId);
      if (exists) {
        setSelectedBookId(initialBookId);
        setSelectedChapterIdx(0);
        setMode('learn');
      }
      onConsumeInitialBook?.();
    }
  }, [initialBookId, onConsumeInitialBook]);

  const activeBook: CourseBook | null = useMemo(
    () => (selectedBookId ? COURSE_LIBRARY.find(b => b.id === selectedBookId) ?? null : null),
    [selectedBookId]
  );

  const activeChapter: CourseChapter | null = useMemo(() => {
    if (!activeBook) return null;
    return activeBook.chapters[selectedChapterIdx] ?? activeBook.chapters[0] ?? null;
  }, [activeBook, selectedChapterIdx]);

  const timeline = useMemo(
    () => (activeChapter ? buildCourseChapterTimeline(activeChapter) : []),
    [activeChapter]
  );

  const activeCoach = useMemo(
    () => getCoachDefinition(settings.activeCoachId),
    [settings.activeCoachId]
  );

  useImmersiveBoardMode(isPhoneViewport && Boolean(activeBook && activeChapter));

  // Overall progress metrics across all books in COURSE_LIBRARY
  const overallMetrics = useMemo(() => {
    const now = Date.now();
    let totalChapters = 0;
    let learnedCount = 0;
    let masteredCount = 0;
    let dueCount = 0;
    let implementWins = 0;
    let booksStarted = 0;

    for (const book of COURSE_LIBRARY) {
      const stats = computeBookStats(book, progress, now);
      totalChapters += stats.totalChapters;
      learnedCount += stats.learnedCount;
      masteredCount += stats.masteredCount;
      dueCount += stats.dueCount;
      implementWins += stats.implementWins;
      if (stats.learnedCount > 0 || stats.masteredCount > 0 || stats.implementWins > 0) {
        booksStarted += 1;
      }
    }

    const masteryPct =
      totalChapters === 0 ? 0 : Math.min(100, Math.round(((learnedCount * 0.4 + masteredCount * 0.6) / totalChapters) * 100));

    return {
      totalBooks: COURSE_LIBRARY.length,
      totalChapters,
      learnedCount,
      masteredCount,
      dueCount,
      implementWins,
      booksStarted,
      masteryPct
    };
  }, [progress]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();
    return COURSE_LIBRARY.filter(book => {
      if (categoryFilter === 'Due Reviews') {
        const stats = computeBookStats(book, progress, now);
        if (stats.dueCount === 0) return false;
      } else if (categoryFilter !== 'All' && book.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        book.title,
        book.author,
        book.category,
        book.level,
        book.tagline,
        ...book.chapters.map(c => `${c.title} ${c.concept}`)
      ]
        .join(' ')
        .toLowerCase();
      return q.split(/\s+/).every(tok => haystack.includes(tok));
    });
  }, [categoryFilter, searchQuery, progress]);

  // Reset sub-state cleanly when chapter/book changes
  const initPractice = (ch: CourseChapter) => {
    if (practiceTimerRef.current) window.clearTimeout(practiceTimerRef.current);
    setPracticePly(0);
    setPracticeMistakes(0);
    setPracticeWrongTries(0);
    setPracticeDone(false);
    setPracticeHintArrow(null);
    setPracticeRunId(r => r + 1);
    setPracticeFeedback({
      tone: 'info',
      text: ch.studentColor === 'w' ? 'White to move — play the book continuation.' : 'Black to move — wait or play the key reply.'
    });
  };

  const initImplement = (ch: CourseChapter) => {
    sparringSessionRef.current += 1;
    const startPly = Math.min(ch.implementStartPly ?? 0, ch.moves.length);
    const startBoard = replayChapterUpTo(ch, startPly);
    setSparringFen(startBoard.fen());
    setSparringHistory(ch.moves.slice(0, startPly));
    setSparringResult(null);
    setSparringThinking(false);
    setSparringHintArrow(null);
    setSparringEvalCp(0);
    setSparringStatusMsg(
      startBoard.turn() === ch.studentColor
        ? `Your turn (${ch.studentColor === 'w' ? 'White' : 'Black'}). Apply "${ch.title}" against ${activeCoach.name}.`
        : `${activeCoach.name} is thinking from the thematic position...`
    );
  };

  useEffect(() => {
    if (!activeChapter) return;
    setIsFlipped(activeChapter.studentColor === 'b');
    setLearnPly(0);
    setAutoPlaying(false);
    initPractice(activeChapter);
    initImplement(activeChapter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBook?.id, activeChapter?.id]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      sparringSessionRef.current += 1;
      if (practiceTimerRef.current) window.clearTimeout(practiceTimerRef.current);
    };
  }, []);

  // Learn mode auto-stepper
  useEffect(() => {
    if (!autoPlaying || mode !== 'learn' || !activeChapter) return;
    if (learnPly >= timeline.length) {
      setAutoPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      const nextStep = timeline[learnPly];
      if (nextStep) playMoveFx(nextStep.san);
      setLearnPly(p => p + 1);
    }, 950);
    return () => window.clearTimeout(timer);
  }, [autoPlaying, mode, activeChapter, learnPly, timeline]);

  // Practice mode board & bot reply automation
  const practiceBoard = useMemo(
    () => (activeChapter ? replayChapterUpTo(activeChapter, practicePly) : new Chess()),
    [activeChapter, practicePly]
  );

  useEffect(() => {
    if (mode !== 'practice' || !activeBook || !activeChapter || practiceDone) return;
    if (practicePly >= timeline.length) {
      const clean = practiceMistakes === 0;
      const updated = recordChapterPractice(activeBook.id, activeChapter.id, clean);
      setProgress(updated);
      setPracticeDone(true);
      const rec = updated[getCourseChapterKey(activeBook.id, activeChapter.id)];
      setPracticeFeedback({
        tone: clean ? 'good' : 'info',
        text: clean
          ? `Clean recall! SM-2 scheduled next review in ${rec?.intervalDays ?? 1} day${rec?.intervalDays === 1 ? '' : 's'}.`
          : `Completed with ${practiceMistakes} mistake${practiceMistakes === 1 ? '' : 's'}. Scheduled for same-day review.`
      });
      sounds.playPuzzleSuccess();
      return;
    }

    if (practiceBoard.turn() !== activeChapter.studentColor) {
      practiceTimerRef.current = window.setTimeout(() => {
        practiceTimerRef.current = null;
        const nextStep = timeline[practicePly];
        if (!nextStep) return;
        playMoveFx(nextStep.san);
        setPracticePly(p => p + 1);
        setPracticeHintArrow(null);
        setPracticeFeedback({
          tone: 'info',
          text: `Book response: ${nextStep.san}. Your turn.`
        });
      }, 420);
      return () => {
        if (practiceTimerRef.current) window.clearTimeout(practiceTimerRef.current);
      };
    }
  }, [mode, activeBook, activeChapter, practiceDone, practicePly, timeline, practiceBoard, practiceMistakes, practiceRunId]);

  const handlePracticeMove = ({ from, to, promotion = 'q' }: { from: Square; to: Square; promotion?: string }) => {
    if (!activeChapter || practiceDone || practiceBoard.turn() !== activeChapter.studentColor) return false;
    const expectedStep = timeline[practicePly];
    if (!expectedStep) return false;

    let playedSan: string;
    try {
      const probe = new Chess(practiceBoard.fen());
      playedSan = probe.move({ from, to, promotion }).san;
    } catch {
      return false;
    }

    if (playedSan === expectedStep.san) {
      playMoveFx(playedSan);
      setPracticeWrongTries(0);
      setPracticeHintArrow(null);
      setPracticeFeedback({
        tone: 'good',
        text: `${playedSan} — exact book move.${expectedStep.note ? ` ${expectedStep.note}` : ''}`
      });
      setPracticePly(p => p + 1);
      return true;
    }

    sounds.playBlunder();
    if (practiceWrongTries === 0) setPracticeMistakes(m => m + 1);
    const nextTries = practiceWrongTries + 1;
    setPracticeWrongTries(nextTries);
    if (nextTries >= 2) {
      setPracticeHintArrow({ from: expectedStep.from, to: expectedStep.to });
      setPracticeFeedback({
        tone: 'warn',
        text: `${playedSan} differs from the book. Follow the arrow: ${expectedStep.san}.`
      });
    } else {
      setPracticeFeedback({
        tone: 'warn',
        text: `${playedSan} isn’t the author’s move here. Look for ${activeChapter.title.replace(/^\d+\.\s*/, '')}.`
      });
    }
    return false;
  };

  // Implement mode board & coach reply automation
  const sparringBoard = useMemo(() => {
    try {
      return new Chess(sparringFen);
    } catch {
      return new Chess();
    }
  }, [sparringFen]);

  const finishImplementMatch = (msg: string, won: boolean) => {
    setSparringResult(msg);
    setSparringStatusMsg(msg);
    if (won && activeBook && activeChapter) {
      const updated = recordChapterImplementWin(activeBook.id, activeChapter.id);
      setProgress(updated);
      sounds.playPuzzleSuccess();
    }
  };

  // Trigger AI move when it's opponent turn in Implement mode
  useEffect(() => {
    if (mode !== 'implement' || !activeBook || !activeChapter || sparringResult) return;
    if (sparringBoard.isGameOver()) {
      if (sparringBoard.isCheckmate()) {
        const winnerIsStudent = sparringBoard.turn() !== activeChapter.studentColor;
        finishImplementMatch(
          winnerIsStudent
            ? `Checkmate! You implemented ${activeBook.title} cleanly (+1 Implement Win).`
            : `${activeCoach.name} checkmated — reset and try a tighter defensive setup.`,
          winnerIsStudent
        );
      } else {
        finishImplementMatch('Game drawn by stalemate / repetition / insufficient material.', false);
      }
      return;
    }

    if (sparringBoard.turn() === activeChapter.studentColor) return;

    const mySession = sparringSessionRef.current;
    const tier = SPARRING_TIERS.find(t => t.id === sparringTierId) ?? SPARRING_TIERS[0];
    const calibrated = createCustomBotProfile(tier.elo);
    const bot: BotProfile = {
      ...calibrated,
      id: `course-sparring-${activeCoach.id}`,
      name: `${activeCoach.name} (${tier.label})`,
      title: 'GM',
      category: 'master',
      playStyle: activeCoach.preferredStyle,
      avatar: activeCoach.avatarCode,
      blunderRate: 0,
      description: activeCoach.tagline
    };

    setSparringThinking(true);
    const fenAtStart = sparringBoard.fen();
    const timer = window.setTimeout(async () => {
      try {
        const aiMove = await engineGetAIMove(new Chess(fenAtStart), bot);
        if (sparringSessionRef.current !== mySession || !aiMove) {
          setSparringThinking(false);
          return;
        }
        const nextBoard = new Chess(fenAtStart);
        const applied = nextBoard.move({
          from: aiMove.from,
          to: aiMove.to,
          promotion: aiMove.promotion
        });
        playMoveFx(applied.san);
        const nextFen = nextBoard.fen();
        setSparringFen(nextFen);
        setSparringHistory(prev => [...prev, applied.san]);
        setSparringStatusMsg(`${activeCoach.name} played ${applied.san}. Your turn.`);

        const evalRes = await engineSearch(new Chess(nextFen), 6, 180);
        if (sparringSessionRef.current === mySession) {
          setSparringEvalCp(evalRes.score);
        }
      } catch {
        // leave position unchanged on failure
      } finally {
        if (sparringSessionRef.current === mySession) {
          setSparringThinking(false);
        }
      }
    }, 340);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, sparringFen, sparringResult, sparringTierId, activeBook?.id, activeChapter?.id, activeCoach.id]);

  const handleImplementMove = ({ from, to, promotion = 'q' }: { from: Square; to: Square; promotion?: string }) => {
    if (!activeBook || !activeChapter || sparringThinking || sparringResult) return false;
    if (sparringBoard.turn() !== activeChapter.studentColor) return false;

    const mySession = sparringSessionRef.current;
    try {
      const nextBoard = new Chess(sparringBoard.fen());
      const applied = nextBoard.move({ from, to, promotion });
      playMoveFx(applied.san);
      const nextFen = nextBoard.fen();
      setSparringFen(nextFen);
      setSparringHistory(prev => [...prev, applied.san]);
      setSparringHintArrow(null);
      setSparringStatusMsg(`You played ${applied.san}.`);

      if (!nextBoard.isGameOver()) {
        void engineSearch(new Chess(nextFen), 6, 180)
          .then(res => {
            if (sparringSessionRef.current !== mySession) return;
            setSparringEvalCp(res.score);
          })
          .catch((err: unknown) => {
            console.warn('[CoursesView] Sparring eval request failed:', err);
          });
      }
      return true;
    } catch {
      return false;
    }
  };

  const handleImplementUndo = () => {
    if (!activeChapter || sparringThinking) return;
    const startPly = Math.min(activeChapter.implementStartPly ?? 0, activeChapter.moves.length);
    if (sparringHistory.length <= startPly) return;
    // Step back 2 plies (or down to startPly)
    const targetLen = Math.max(startPly, sparringHistory.length - 2);
    const trimmed = sparringHistory.slice(0, targetLen);
    let board: Chess;
    try {
      board = new Chess(activeChapter.startFen);
    } catch {
      board = new Chess();
    }
    for (const san of trimmed) {
      try {
        board.move(san);
      } catch {
        break;
      }
    }
    sparringSessionRef.current += 1;
    setSparringFen(board.fen());
    setSparringHistory(trimmed);
    setSparringResult(null);
    setSparringHintArrow(null);
    setSparringStatusMsg('Taken back to previous turn.');
  };

  const handleRequestImplementHint = async () => {
    if (sparringThinking || sparringResult) return;
    const mySession = sparringSessionRef.current;
    try {
      const res = await engineSearch(new Chess(sparringFen), 8, 260);
      if (sparringSessionRef.current !== mySession || !res.bestMove) return;
      setSparringHintArrow({ from: res.bestMove.from as Square, to: res.bestMove.to as Square });
      setSparringStatusMsg(`Idea: ${res.bestMove.san} (${formatEvalText(res.score)}).`);
    } catch {
      // ignore
    }
  };

  const handleClaimMasteryWin = () => {
    if (!activeBook || !activeChapter || sparringResult) return;
    const studentAdvCp = activeChapter.studentColor === 'w' ? sparringEvalCp : -sparringEvalCp;
    if (studentAdvCp >= 200) {
      finishImplementMatch(
        `Decisive advantage (${formatEvalText(sparringEvalCp)}) converted! +1 Implement Win recorded.`,
        true
      );
    } else {
      setSparringStatusMsg('Reach at least +2.0 pawn advantage (or checkmate) to claim a conversion win.');
    }
  };

  // ==================== CATALOG VIEW ====================
  if (!activeBook || !activeChapter) {
    return (
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 flex flex-col gap-5" style={{ color: theme.textPrimary }}>
        {/* Header & Overall Mastery Banner */}
        <section
          aria-label="Chess Courses Header"
          className="rounded-2xl border p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
          style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
        >
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider" style={{ color: theme.accentHex }}>
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Chessable-Style Repertoire &amp; Book Library</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight" style={{ color: theme.textPrimary }}>
              Courses · {COURSE_LIBRARY.length} Classic Books
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: theme.textSecondary }}>
              Study timeless chess classics step by step in <strong style={{ color: theme.textPrimary }}>Learn</strong>, lock lines into memory with SM-2 spaced repetition in <strong style={{ color: theme.textPrimary }}>Practice</strong>, and test ideas live in <strong style={{ color: theme.textPrimary }}>Implement</strong>.
            </p>
          </div>

          <div className="lg:w-96 shrink-0 flex flex-col gap-2.5 p-4 rounded-xl border" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
            <div className="flex items-center justify-between text-xs font-mono font-bold tabular-nums">
              <span style={{ color: theme.textSecondary }}>Library Mastery</span>
              <span style={{ color: theme.accentHex }}>{overallMetrics.masteryPct}%</span>
            </div>
            <div className="h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: theme.cardHex }}>
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(4, overallMetrics.masteryPct)}%`,
                  backgroundColor: theme.accentHex
                }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono tabular-nums">
              <div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                  Learned
                </div>
                <div className="text-sm font-extrabold" style={{ color: theme.textPrimary }}>
                  {overallMetrics.learnedCount}/{overallMetrics.totalChapters}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                  Due Now
                </div>
                <div className="text-sm font-extrabold text-amber-400">
                  {overallMetrics.dueCount}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                  Wins
                </div>
                <div className="text-sm font-extrabold text-emerald-400">
                  {overallMetrics.implementWins}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Category Tabs + Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Course Categories"
            className="flex items-center gap-1 p-1 rounded-xl border overflow-x-auto"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            {FILTER_TABS.map(tab => {
              const active = categoryFilter === tab;
              const label =
                tab === 'All'
                  ? `All (${COURSE_LIBRARY.length})`
                  : tab === 'Due Reviews'
                  ? `Due (${overallMetrics.dueCount})`
                  : tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(tab)}
                  className="px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
                  style={
                    active
                      ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                      : { color: theme.textSecondary }
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div
            className="flex items-center gap-2 px-3 py-2 rounded-xl border md:w-72"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <Search className="w-4 h-4 shrink-0" style={{ color: theme.textMutedHex }} />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search books, authors, motifs..."
              aria-label="Search chess courses"
              className="w-full min-w-0 bg-transparent text-xs focus:outline-none"
              style={{ color: theme.textPrimary }}
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear course search"
                onClick={() => setSearchQuery('')}
                className="cursor-pointer"
                style={{ color: theme.textMutedHex }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Book Grid */}
        {filteredBooks.length === 0 ? (
          <div
            className="rounded-2xl border p-10 text-center space-y-2"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <p className="text-sm font-bold" style={{ color: theme.textPrimary }}>
              No courses match your current filter.
            </p>
            <p className="text-xs" style={{ color: theme.textMutedHex }}>
              {categoryFilter === 'Due Reviews'
                ? 'You have no overdue SM-2 reviews right now. Practice any chapter to schedule future spaced repetition!'
                : 'Try clearing the search query or selecting All categories.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('All');
                setSearchQuery('');
              }}
              className="mt-2 inline-flex px-4 py-2 rounded-lg text-xs font-bold cursor-pointer"
              style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
            >
              Show All {COURSE_LIBRARY.length} Books
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" data-testid="courses-catalog-grid">
            {filteredBooks.map(book => {
              const stats = computeBookStats(book, progress);
              return (
                <article
                  key={book.id}
                  data-testid={`course-card-${book.id}`}
                  className="rounded-2xl border p-4 flex flex-col justify-between gap-4 transition hover:opacity-95"
                  style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
                >
                  <div className="space-y-2.5">
                    {/* Clean unboxed metadata kicker */}
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                      <div className="flex items-center gap-1.5 min-w-0 truncate" style={{ color: theme.textMutedHex }}>
                        <span
                          className="inline-block w-2 h-2 rounded-sm shrink-0"
                          style={{ backgroundColor: book.accentHex }}
                          aria-hidden="true"
                        />
                        <span className="font-bold" style={{ color: theme.textSecondary }}>
                          {book.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{book.level}</span>
                        <span aria-hidden="true">·</span>
                        <span>{book.year}</span>
                      </div>
                      {stats.dueCount > 0 && (
                        <span className="font-bold text-amber-400 shrink-0">
                          {stats.dueCount} due
                        </span>
                      )}
                    </div>

                    <div>
                      <h2 className="font-display text-base font-extrabold leading-snug" style={{ color: theme.textPrimary }}>
                        {book.title}
                      </h2>
                      <div className="text-xs font-semibold mt-0.5" style={{ color: theme.accentHex }}>
                        by {book.author}
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed" style={{ color: theme.textSecondary }}>
                      {book.tagline}
                    </p>
                  </div>

                  <div className="space-y-3 pt-2 border-t" style={{ borderColor: theme.cardBorderHex }}>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                        <span>
                          {stats.totalChapters} chapter{stats.totalChapters === 1 ? '' : 's'} · {stats.learnedCount} learned
                        </span>
                        <span className="font-bold" style={{ color: theme.textPrimary }}>
                          {stats.masteryPct}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: theme.cardSecondaryHex }}>
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${stats.masteryPct}%`,
                            backgroundColor: book.accentHex
                          }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBookId(book.id);
                          setSelectedChapterIdx(0);
                          setMode('learn');
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold transition hover:opacity-90 cursor-pointer whitespace-nowrap"
                        style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Learn</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBookId(book.id);
                          setSelectedChapterIdx(0);
                          setMode('practice');
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold transition hover:opacity-85 cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: theme.cardSecondaryHex,
                          borderColor: theme.cardBorderHex,
                          color: theme.textPrimary
                        }}
                      >
                        <Dumbbell className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Practice</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBookId(book.id);
                          setSelectedChapterIdx(0);
                          setMode('implement');
                        }}
                        aria-label={`Implement ${book.title} live`}
                        title="Implement vs Engine"
                        className="inline-flex items-center justify-center px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold transition hover:opacity-85 cursor-pointer shrink-0"
                        style={{
                          backgroundColor: theme.cardSecondaryHex,
                          borderColor: theme.cardBorderHex,
                          color: theme.textPrimary
                        }}
                      >
                        <Swords className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ==================== BOOK WORKSPACE VIEW ====================
  const chapterKey = getCourseChapterKey(activeBook.id, activeChapter.id);
  const chapterRecord = progress[chapterKey];
  const isLearned = Boolean(chapterRecord?.learned);
  const chapterDue = isChapterDue(chapterRecord);

  const learnBoard = replayChapterUpTo(activeChapter, learnPly);
  const learnNextStep = timeline[learnPly];
  const learnNoteText =
    learnPly > 0 && activeChapter.notes[learnPly - 1]
      ? activeChapter.notes[learnPly - 1]
      : activeChapter.concept;

  const activeModeBoard =
    mode === 'learn' ? learnBoard : mode === 'practice' ? practiceBoard : sparringBoard;

  const activeArrow =
    mode === 'learn'
      ? showLearnArrow && learnNextStep
        ? { from: learnNextStep.from, to: learnNextStep.to }
        : null
      : mode === 'practice'
      ? practiceHintArrow
      : sparringHintArrow;

  const handleBoardMove =
    mode === 'practice'
      ? handlePracticeMove
      : mode === 'implement'
      ? handleImplementMove
      : undefined;

  if (isPhoneViewport) {
    const tickerItems: TickerMoveItem[] =
      mode === 'implement'
        ? sparringHistory.map((san, idx) => ({
            plyIndex: idx,
            moveNumberLabel: idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}.` : undefined,
            san
          }))
        : (mode === 'practice' ? timeline.slice(0, practicePly) : timeline).map((step, idx) => ({
            plyIndex: idx,
            moveNumberLabel: idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}.` : undefined,
            san: step.san
          }));

    const activeTickerIdx =
      mode === 'learn'
        ? learnPly - 1
        : mode === 'practice'
        ? practicePly - 1
        : sparringHistory.length - 1;

    const phoneBoardOffset = computeLockedBoardOffsetPx('phone', viewportHeight, {
      hasSecondaryBanner: true
    });

    const compactPrompt =
      mode === 'learn'
        ? learnNoteText
        : mode === 'practice'
        ? practiceFeedback.text
        : sparringStatusMsg;

    return (
      <div
        className="h-[100dvh] w-full flex flex-col justify-between overflow-hidden"
        style={{ color: 'var(--gm-text)' }}
      >
        <MobileBoardTopBar
          title={activeBook.title}
          subtitle={`${activeChapter.title} · ${mode === 'learn' ? 'Learn' : mode === 'practice' ? 'Practice SM-2' : 'Implement'}`}
          onBack={() => {
            setAutoPlaying(false);
            setSelectedBookId(null);
          }}
          backAriaLabel={`Back to All ${COURSE_LIBRARY.length} Books`}
          onTitleClick={() => setCourseSheet('chapters')}
          rightContent={
            <button
              type="button"
              onClick={() => setCourseSheet('mode')}
              className="min-h-[38px] px-2.5 rounded-xl border text-[11px] font-bold"
              style={{
                backgroundColor: `${theme.accentHex}1f`,
                borderColor: `${theme.accentHex}55`,
                color: theme.accentHex
              }}
            >
              {mode === 'learn' ? 'Learn' : mode === 'practice' ? 'Practice' : 'Spar'}
            </button>
          }
        />

        <HorizontalMoveTicker
          moves={tickerItems}
          activePlyIndex={activeTickerIdx}
          onSelectPly={idx => {
            if (mode === 'learn') {
              setAutoPlaying(false);
              setLearnPly(idx + 1);
            }
          }}
          onPrev={
            mode === 'learn'
              ? () => {
                  setAutoPlaying(false);
                  setLearnPly(p => Math.max(0, p - 1));
                }
              : undefined
          }
          onNext={
            mode === 'learn'
              ? () => {
                  setAutoPlaying(false);
                  if (learnPly < timeline.length) {
                    const nextStep = timeline[learnPly];
                    if (nextStep) playMoveFx(nextStep.san);
                    setLearnPly(p => p + 1);
                  }
                }
              : undefined
          }
          canPrev={mode === 'learn' && learnPly > 0}
          canNext={mode === 'learn' && learnPly < timeline.length}
          onOpenMoveList={() => setCourseSheet('lesson')}
          emptyLabel={activeChapter.concept}
        />

        <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-1 py-0.5">
          {/* Compact Perspective & Status Line */}
          <div className="w-full px-3 h-7 flex items-center justify-between gap-2 text-[11px] font-mono shrink-0">
            <span style={{ color: 'var(--gm-text-2)' }}>
              Play as <strong style={{ color: 'var(--gm-text)' }}>{activeChapter.studentColor === 'w' ? 'White' : 'Black'}</strong>
              {isLearned ? ' · Learned ✓' : ''}
            </span>
            <div className="flex items-center gap-2">
              {mode === 'implement' && (
                <span className="font-bold tabular-nums" style={{ color: sparringEvalCp >= 0 ? '#10b981' : '#f43f5e' }}>
                  Eval {formatEvalText(sparringEvalCp)}
                </span>
              )}
              <button
                type="button"
                onClick={() => setIsFlipped(f => !f)}
                className="font-sans font-bold px-2 py-0.5 rounded border"
                style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}
              >
                Flip
              </button>
            </div>
          </div>

          <ChessBoard
            chess={activeModeBoard}
            isFlipped={isFlipped}
            bestMoveArrow={activeArrow}
            onMakeMove={handleBoardMove}
            disabled={mode === 'learn' || (mode === 'implement' && sparringThinking)}
            playerColor={activeChapter.studentColor}
            edgeToEdge
            maxViewportHeightOffsetPx={phoneBoardOffset}
          />

          {/* Compact Lesson / Drill / Sparring Strip */}
          <button
            type="button"
            onClick={() => setCourseSheet('lesson')}
            className="w-full px-3 min-h-[40px] py-1 border-y flex items-center justify-between gap-2 text-xs text-left shrink-0"
            style={{ backgroundColor: 'var(--gm-card)', borderColor: 'var(--gm-border)' }}
          >
            <span className="truncate font-medium" style={{ color: 'var(--gm-text)' }}>
              {compactPrompt}
            </span>
            <span className="text-[11px] font-bold shrink-0" style={{ color: theme.accentHex }}>
              Notes
            </span>
          </button>
        </div>

        <MobileActionBar
          items={[
            {
              id: 'chapters',
              label: 'Chapters',
              icon: <List className="w-4 h-4" />,
              onClick: () => setCourseSheet('chapters'),
              active: courseSheet === 'chapters'
            },
            {
              id: 'mode',
              label: 'Mode',
              icon: <BookOpen className="w-4 h-4" />,
              onClick: () => setCourseSheet('mode'),
              active: courseSheet === 'mode'
            },
            mode === 'learn'
              ? {
                  id: 'play',
                  label: autoPlaying ? 'Pause' : 'Auto',
                  icon: autoPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />,
                  tone: autoPlaying ? 'accent' : 'default',
                  onClick: () => setAutoPlaying(a => !a)
                }
              : mode === 'practice'
              ? {
                  id: 'hint',
                  label: 'Hint',
                  icon: <Lightbulb className="w-4 h-4" />,
                  disabled: practiceDone || practiceBoard.turn() !== activeChapter.studentColor,
                  onClick: () => {
                    const exp = timeline[practicePly];
                    if (exp && practiceBoard.turn() === activeChapter.studentColor && !practiceDone) {
                      setPracticeHintArrow({ from: exp.from, to: exp.to });
                      setPracticeFeedback({ tone: 'info', text: `Hint: move to ${exp.to} (${exp.san}).` });
                    }
                  }
                }
              : {
                  id: 'idea',
                  label: 'Idea',
                  icon: <Lightbulb className="w-4 h-4" />,
                  disabled: sparringThinking || Boolean(sparringResult),
                  onClick: handleRequestImplementHint
                },
            mode === 'learn'
              ? {
                  id: 'step',
                  label: 'Next',
                  icon: <ChevronRight className="w-4 h-4" />,
                  disabled: learnPly >= timeline.length,
                  onClick: () => {
                    setAutoPlaying(false);
                    if (learnPly < timeline.length) {
                      const nextStep = timeline[learnPly];
                      if (nextStep) playMoveFx(nextStep.san);
                      setLearnPly(p => p + 1);
                    }
                  }
                }
              : mode === 'practice'
              ? {
                  id: 'restart',
                  label: 'Restart',
                  icon: <RotateCcw className="w-4 h-4" />,
                  onClick: () => initPractice(activeChapter)
                }
              : {
                  id: 'undo',
                  label: 'Undo',
                  icon: <Undo2 className="w-4 h-4" />,
                  disabled: sparringThinking,
                  onClick: handleImplementUndo
                },
            {
              id: 'lesson',
              label: 'Lesson',
              icon: <GraduationCap className="w-4 h-4" />,
              onClick: () => setCourseSheet('lesson'),
              active: courseSheet === 'lesson'
            }
          ]}
        />

        {/* Chapters Sheet */}
        <MobileBottomSheet
          open={courseSheet === 'chapters'}
          onClose={() => setCourseSheet('none')}
          title="Chapters"
          subtitle={`${activeBook.title} · ${activeBook.chapters.length} chapters`}
        >
          <div className="space-y-1.5 text-xs">
            {activeBook.chapters.map((ch, idx) => {
              const active = idx === selectedChapterIdx;
              const rec = progress[getCourseChapterKey(activeBook.id, ch.id)];
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setSelectedChapterIdx(idx);
                    setCourseSheet('none');
                  }}
                  className="w-full min-h-[46px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2"
                  style={
                    active
                      ? { backgroundColor: `${theme.accentHex}1f`, borderColor: theme.accentHex }
                      : { backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }
                  }
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">{ch.title}</div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--gm-text-2)' }}>
                      {ch.concept}
                    </div>
                  </div>
                  {rec?.cleanRecalls ? <Check className="w-4 h-4 text-emerald-400 shrink-0" /> : null}
                </button>
              );
            })}
          </div>
        </MobileBottomSheet>

        {/* Study Mode Sheet */}
        <MobileBottomSheet
          open={courseSheet === 'mode'}
          onClose={() => setCourseSheet('none')}
          title="Study Mode"
          subtitle={activeChapter.title}
        >
          <div className="space-y-2.5 text-xs">
            {(
              [
                {
                  id: 'learn',
                  label: 'Learn Chapter',
                  desc: 'Step through annotated moves with arrows and coaching notes.',
                  icon: <BookOpen className="w-4 h-4" />
                },
                {
                  id: 'practice',
                  label: 'Practice (SM-2 Drill)',
                  desc: 'Play textbook moves from memory with spaced repetition.',
                  icon: <Dumbbell className="w-4 h-4" />
                },
                {
                  id: 'implement',
                  label: 'Implement Live',
                  desc: `Spar from the thematic position against ${activeCoach.name}.`,
                  icon: <Swords className="w-4 h-4" />
                }
              ] as const
            ).map(m => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setAutoPlaying(false);
                  setMode(m.id);
                  if (m.id === 'practice') initPractice(activeChapter);
                  if (m.id === 'implement') initImplement(activeChapter);
                  setCourseSheet('none');
                }}
                className="w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left flex items-start gap-3"
                style={
                  mode === m.id
                    ? { backgroundColor: theme.accentHex, borderColor: theme.accentHex, color: theme.accentTextHex }
                    : { backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }
                }
              >
                <span className="mt-0.5 shrink-0">{m.icon}</span>
                <div>
                  <div className="font-bold">{m.label}</div>
                  <div className="text-[11px] opacity-85 mt-0.5">{m.desc}</div>
                </div>
              </button>
            ))}
          </div>
        </MobileBottomSheet>

        {/* Lesson Commentary, Takeaway & Sparring Details Sheet */}
        <MobileBottomSheet
          open={courseSheet === 'lesson'}
          onClose={() => setCourseSheet('none')}
          title={activeChapter.title}
          subtitle={`${activeBook.author} · ${activeChapter.studentColor === 'w' ? 'White' : 'Black'}`}
          headerRight={
            <button
              type="button"
              onClick={() => setProgress(markChapterLearned(activeBook.id, activeChapter.id, !isLearned))}
              className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold"
              style={
                isLearned
                  ? { backgroundColor: '#10b98122', borderColor: '#10b981', color: '#10b981' }
                  : { backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }
              }
            >
              {isLearned ? 'Learned ✓' : 'Mark Learned'}
            </button>
          }
        >
          <div className="space-y-3 text-xs">
            <p className="text-sm leading-relaxed">{compactPrompt}</p>

            <div className="p-3 rounded-xl border space-y-1" style={{ backgroundColor: `${theme.accentHex}14`, borderColor: `${theme.accentHex}45` }}>
              <div className="text-[11px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: theme.accentHex }}>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Key Takeaway</span>
              </div>
              <p className="leading-relaxed">{activeChapter.takeaway}</p>
            </div>

            {mode === 'implement' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {SPARRING_TIERS.map(tier => (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => setSparringTierId(tier.id)}
                      className="min-h-[38px] rounded-xl text-[11px] font-bold border"
                      style={
                        sparringTierId === tier.id
                          ? { backgroundColor: theme.accentHex, borderColor: theme.accentHex, color: theme.accentTextHex }
                          : { backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }
                      }
                    >
                      {tier.label}
                    </button>
                  ))}
                </div>

                {!sparringResult && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClaimMasteryWin();
                      setCourseSheet('none');
                    }}
                    className="w-full min-h-[42px] rounded-xl font-bold flex items-center justify-center gap-2"
                    style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                  >
                    <Trophy className="w-4 h-4" />
                    <span>Claim +2.0 Win</span>
                  </button>
                )}
              </div>
            )}

            <div className="p-3 rounded-xl border flex items-center justify-between font-mono tabular-nums" style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}>
              <span>{chapterRecord?.cleanRecalls ?? 0} recalls · {chapterRecord?.implementWins ?? 0} wins</span>
              <span className="font-bold" style={{ color: theme.accentHex }}>
                {chapterDue ? 'Due' : chapterRecord?.intervalDays ? `${chapterRecord.intervalDays}d` : 'Ready'}
              </span>
            </div>
          </div>
        </MobileBottomSheet>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 flex flex-col gap-4" style={{ color: theme.textPrimary }}>
      {/* Top Book Header */}
      <div
        className="rounded-2xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
        style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              setAutoPlaying(false);
              setSelectedBookId(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold shrink-0 cursor-pointer hover:opacity-85 whitespace-nowrap"
            style={{
              backgroundColor: theme.cardSecondaryHex,
              borderColor: theme.cardBorderHex,
              color: theme.textPrimary
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All {COURSE_LIBRARY.length} Books</span>
          </button>

          <div className="min-w-0">
            <div className="text-[11px] font-mono truncate" style={{ color: theme.textMutedHex }}>
              {activeBook.category} · {activeBook.level} · {activeBook.author} ({activeBook.year})
            </div>
            <h1 className="font-display text-lg sm:text-xl font-black truncate" style={{ color: theme.textPrimary }}>
              {activeBook.title}
            </h1>
          </div>
        </div>

        {/* 3 Core Modes: Learn / Practice / Implement */}
        <div
          role="tablist"
          aria-label="Course Study Modes"
          className="flex items-center gap-1 p-1 rounded-xl border self-start md:self-auto"
          style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
        >
          {(
            [
              { id: 'learn', label: 'Learn', icon: <BookOpen className="w-3.5 h-3.5" /> },
              { id: 'practice', label: 'Practice (SM-2)', icon: <Dumbbell className="w-3.5 h-3.5" /> },
              { id: 'implement', label: 'Implement Live', icon: <Swords className="w-3.5 h-3.5" /> }
            ] as const
          ).map(m => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setAutoPlaying(false);
                  setMode(m.id);
                  if (m.id === 'practice') initPractice(activeChapter);
                  if (m.id === 'implement') initImplement(activeChapter);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer"
                style={
                  active
                    ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                    : { color: theme.textSecondary }
                }
              >
                {m.icon}
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chapter Selector Strip */}
      {activeBook.chapters.length > 1 && (
        <div
          className="rounded-xl border p-2 flex items-center gap-2 overflow-x-auto"
          style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
        >
          {activeBook.chapters.map((ch, idx) => {
            const active = idx === selectedChapterIdx;
            const rec = progress[getCourseChapterKey(activeBook.id, ch.id)];
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedChapterIdx(idx)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition"
                style={
                  active
                    ? { backgroundColor: `${theme.accentHex}22`, color: theme.accentHex, border: `1px solid ${theme.accentHex}` }
                    : { color: theme.textSecondary, border: '1px solid transparent' }
                }
              >
                {rec?.cleanRecalls ? <Check className="w-3 h-3 text-emerald-400 shrink-0" /> : null}
                <span>{ch.title}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main 2-Column Interactive Board + Coaching Workspace */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* Left: Board Stage */}
        <div
          className="md:col-span-6 rounded-2xl border p-4 flex flex-col items-center gap-3"
          style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
        >
              <div className="w-full flex items-center justify-between text-xs font-mono" style={{ maxWidth: coursePlateMaxWidth }}>
                <span style={{ color: theme.textSecondary }}>
                  Perspective: <strong style={{ color: theme.textPrimary }}>{activeChapter.studentColor === 'w' ? 'White' : 'Black'}</strong>
                </span>
                <div className="flex items-center gap-2">
                  {mode === 'implement' && (
                    <span
                      className="font-bold tabular-nums"
                      style={{ color: sparringEvalCp >= 0 ? '#10b981' : '#f43f5e' }}
                    >
                      Eval {formatEvalText(sparringEvalCp)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsFlipped(f => !f)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer hover:opacity-85"
                    style={{
                      backgroundColor: theme.cardSecondaryHex,
                      borderColor: theme.cardBorderHex,
                      color: theme.textPrimary
                    }}
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Flip</span>
                  </button>
                </div>
              </div>

              <div className="w-full" style={{ maxWidth: coursePlateMaxWidth }}>
                <ChessBoard
                  chess={activeModeBoard}
                  isFlipped={isFlipped}
                  bestMoveArrow={activeArrow}
                  onMakeMove={handleBoardMove}
                  disabled={mode === 'learn' || (mode === 'implement' && sparringThinking)}
                  playerColor={activeChapter.studentColor}
                  maxViewportHeightOffsetPx={
                    isTabletViewport
                      ? computeLockedBoardOffsetPx('tablet', viewportHeight, { tabletLandscape: isTabletLandscape })
                      : isPhoneViewport
                      ? computeLockedBoardOffsetPx('phone', viewportHeight)
                      : 220
                  }
                />
              </div>

          {/* Mode-Specific Controls Directly Under Board */}
          {mode === 'learn' && (
            <div className="w-full flex flex-wrap items-center justify-between gap-2" style={{ maxWidth: coursePlateMaxWidth }}>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Start of chapter"
                  onClick={() => {
                    setAutoPlaying(false);
                    setLearnPly(0);
                  }}
                  className="p-2 min-w-[40px] min-h-[40px] rounded-lg border flex items-center justify-center cursor-pointer"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                >
                  <ChevronsLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Previous move"
                  onClick={() => {
                    setAutoPlaying(false);
                    setLearnPly(p => Math.max(0, p - 1));
                  }}
                  className="p-2 min-w-[40px] min-h-[40px] rounded-lg border flex items-center justify-center cursor-pointer"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setAutoPlaying(a => !a)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-bold cursor-pointer"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{autoPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  aria-label="Next move"
                  onClick={() => {
                    setAutoPlaying(false);
                    if (learnPly < timeline.length) {
                      const nextStep = timeline[learnPly];
                      if (nextStep) playMoveFx(nextStep.san);
                      setLearnPly(p => p + 1);
                    }
                  }}
                  className="p-2 min-w-[40px] min-h-[40px] rounded-lg border flex items-center justify-center cursor-pointer"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="End of chapter"
                  onClick={() => {
                    setAutoPlaying(false);
                    setLearnPly(timeline.length);
                  }}
                  className="p-2 min-w-[40px] min-h-[40px] rounded-lg border flex items-center justify-center cursor-pointer"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                >
                  <ChevronsRight className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowLearnArrow(s => !s)}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: showLearnArrow ? `${theme.accentHex}1f` : theme.cardSecondaryHex,
                  borderColor: showLearnArrow ? theme.accentHex : theme.cardBorderHex,
                  color: showLearnArrow ? theme.accentHex : theme.textSecondary
                }}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Next Arrow</span>
              </button>
            </div>
          )}

          {mode === 'practice' && (
            <div className="w-full flex flex-wrap items-center justify-between gap-2" style={{ maxWidth: coursePlateMaxWidth }}>
              <button
                type="button"
                onClick={() => {
                  const exp = timeline[practicePly];
                  if (exp && practiceBoard.turn() === activeChapter.studentColor && !practiceDone) {
                    setPracticeHintArrow({ from: exp.from, to: exp.to });
                    setPracticeFeedback({ tone: 'info', text: `Hint: move to ${exp.to} (${exp.san}).` });
                  }
                }}
                disabled={practiceDone || practiceBoard.turn() !== activeChapter.studentColor}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border text-xs font-bold cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
              >
                <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                <span>Show Hint</span>
              </button>

              <button
                type="button"
                onClick={() => initPractice(activeChapter)}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border text-xs font-bold cursor-pointer"
                style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restart Drill</span>
              </button>
            </div>
          )}

          {mode === 'implement' && (
            <div className="w-full flex flex-wrap items-center justify-between gap-2" style={{ maxWidth: coursePlateMaxWidth }}>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleImplementUndo}
                  disabled={sparringThinking}
                  className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg border text-xs font-bold cursor-pointer disabled:opacity-45"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  onClick={handleRequestImplementHint}
                  disabled={sparringThinking || Boolean(sparringResult)}
                  className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg border text-xs font-bold cursor-pointer disabled:opacity-45"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                >
                  <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                  <span>Coach Idea</span>
                </button>
                <button
                  type="button"
                  onClick={() => initImplement(activeChapter)}
                  className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg border text-xs font-bold cursor-pointer"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              {!sparringResult && (
                <button
                  type="button"
                  onClick={handleClaimMasteryWin}
                  className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg text-xs font-bold cursor-pointer"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Claim +2.0 Win</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right: Commentary, Notation, SM-2 Status, or Implement Sparring Panel */}
        <div
          className={`md:col-span-6 flex flex-col gap-4 ${
            viewportTier === 'tablet' ? 'md:max-h-[calc(100dvh-180px)] md:overflow-y-auto md:pr-1' : ''
          }`}
        >
          {/* Chapter Objective Card */}
          <section
            className="rounded-2xl border p-5 space-y-3"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider" style={{ color: theme.accentHex }}>
                  Chapter Lesson
                </div>
                <h2 className="font-display text-lg font-extrabold mt-0.5" style={{ color: theme.textPrimary }}>
                  {activeChapter.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = markChapterLearned(activeBook.id, activeChapter.id, !isLearned);
                  setProgress(next);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-bold shrink-0 cursor-pointer whitespace-nowrap"
                style={
                  isLearned
                    ? { backgroundColor: '#10b98122', borderColor: '#10b981', color: '#10b981' }
                    : { backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }
                }
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isLearned ? 'Learned' : 'Mark Learned'}</span>
              </button>
            </div>

            {mode === 'learn' && (
              <>
                <p className="text-sm leading-relaxed" style={{ color: theme.textPrimary }}>
                  {learnNoteText}
                </p>

                {/* Interactive Notation Chips */}
                <div
                  className="p-3 rounded-xl border flex flex-wrap gap-1.5"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAutoPlaying(false);
                      setLearnPly(0);
                    }}
                    className="px-2 py-1 rounded text-xs font-mono font-bold cursor-pointer"
                    style={
                      learnPly === 0
                        ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                        : { color: theme.textMutedHex }
                    }
                  >
                    Start
                  </button>
                  {timeline.map((step, i) => {
                    const active = learnPly === i + 1;
                    return (
                      <button
                        key={`${step.ply}-${step.san}`}
                        type="button"
                        onClick={() => {
                          setAutoPlaying(false);
                          playMoveFx(step.san);
                          setLearnPly(i + 1);
                        }}
                        className="px-2 py-1 rounded text-xs font-mono font-bold cursor-pointer"
                        style={
                          active
                            ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                            : { color: theme.textPrimary }
                        }
                      >
                        {i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ` : ''}{step.san}
                      </button>
                    );
                  })}
                </div>

                <div
                  className="p-3.5 rounded-xl border space-y-1"
                  style={{ backgroundColor: `${theme.accentHex}12`, borderColor: `${theme.accentHex}40` }}
                >
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: theme.accentHex }}>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Key Takeaway</span>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: theme.textPrimary }}>
                    {activeChapter.takeaway}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setProgress(markChapterLearned(activeBook.id, activeChapter.id, true));
                      setMode('practice');
                      initPractice(activeChapter);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold cursor-pointer"
                    style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                  >
                    <Dumbbell className="w-3.5 h-3.5" />
                    <span>Practice This Line →</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('implement');
                      initImplement(activeChapter);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer"
                    style={{
                      backgroundColor: theme.cardSecondaryHex,
                      borderColor: theme.cardBorderHex,
                      color: theme.textPrimary
                    }}
                  >
                    <Swords className="w-3.5 h-3.5" />
                    <span>Implement vs Engine</span>
                  </button>
                </div>
              </>
            )}

            {mode === 'practice' && (
              <div className="space-y-3">
                <div
                  className="p-3.5 rounded-xl border text-xs leading-relaxed font-medium"
                  style={{
                    backgroundColor:
                      practiceFeedback.tone === 'good'
                        ? '#10b9811c'
                        : practiceFeedback.tone === 'warn'
                        ? '#f59e0b1c'
                        : theme.cardSecondaryHex,
                    borderColor:
                      practiceFeedback.tone === 'good'
                        ? '#10b98166'
                        : practiceFeedback.tone === 'warn'
                        ? '#f59e0b66'
                        : theme.cardBorderHex,
                    color: theme.textPrimary
                  }}
                >
                  {practiceFeedback.text}
                </div>

                <div className="grid grid-cols-3 gap-2 text-center font-mono tabular-nums p-3 rounded-xl border" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                      Progress
                    </div>
                    <div className="text-sm font-extrabold">
                      {Math.min(practicePly, timeline.length)}/{timeline.length}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                      SM-2 Streak
                    </div>
                    <div className="text-sm font-extrabold" style={{ color: theme.accentHex }}>
                      {chapterRecord?.streak ?? 0}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                      Next Review
                    </div>
                    <div className="text-sm font-extrabold">
                      {chapterDue ? 'Due Now' : chapterRecord?.intervalDays ? `${chapterRecord.intervalDays}d` : 'New'}
                    </div>
                  </div>
                </div>

                {practiceDone && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('implement');
                        initImplement(activeChapter);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold cursor-pointer"
                      style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                    >
                      <Swords className="w-3.5 h-3.5" />
                      <span>Implement Live Now →</span>
                    </button>
                    {selectedChapterIdx < activeBook.chapters.length - 1 && (
                      <button
                        type="button"
                        onClick={() => setSelectedChapterIdx(i => i + 1)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer"
                        style={{
                          backgroundColor: theme.cardSecondaryHex,
                          borderColor: theme.cardBorderHex,
                          color: theme.textPrimary
                        }}
                      >
                        <span>Next Chapter →</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {mode === 'implement' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: theme.textSecondary }}>
                    <GraduationCap className="w-4 h-4" style={{ color: theme.accentHex }} />
                    <span>Opponent: {activeCoach.name} ({activeCoach.archetypeLabel})</span>
                  </div>

                  <div className="flex items-center gap-1 p-1 rounded-lg border" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
                    {SPARRING_TIERS.map(tier => {
                      const active = sparringTierId === tier.id;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => setSparringTierId(tier.id)}
                          className="px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer whitespace-nowrap"
                          style={
                            active
                              ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                              : { color: theme.textSecondary }
                          }
                        >
                          {tier.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  aria-busy={sparringThinking}
                  className="p-3.5 rounded-xl border text-xs leading-relaxed flex items-center gap-2"
                  style={{
                    backgroundColor: sparringResult ? '#10b9811c' : theme.cardSecondaryHex,
                    borderColor: sparringResult ? '#10b98166' : theme.cardBorderHex,
                    color: theme.textPrimary
                  }}
                >
                  {sparringThinking ? <Skeleton className="w-3.5 h-3.5 rounded-sm shrink-0" /> : <Clock className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} />}
                  <span>{sparringStatusMsg}</span>
                </div>

                <div className="p-3 rounded-xl border text-xs font-mono" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textSecondary }}>
                  <div className="text-[10px] uppercase tracking-wider mb-1" style={{ color: theme.textMutedHex }}>
                    Sparring Moves ({sparringHistory.length} ply)
                  </div>
                  <div className="max-h-28 overflow-y-auto leading-relaxed">
                    {sparringHistory.length === 0
                      ? 'Make the opening thematic move on the board.'
                      : sparringHistory
                          .map((m, i) => (i % 2 === 0 ? `${Math.floor(i / 2) + 1}.${m}` : m))
                          .join(' ')}
                  </div>
                </div>

                <p className="text-xs leading-relaxed" style={{ color: theme.textMutedHex }}>
                  Goal: Apply <strong style={{ color: theme.textPrimary }}>{activeChapter.takeaway}</strong> in live play against {activeCoach.name}. Reach mate or +2.0 evaluation to score an Implement Win.
                </p>
              </div>
            )}
          </section>

          {/* SM-2 Progress Card */}
          <section
            className="rounded-2xl border p-4 flex items-center justify-between gap-4 text-xs"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <div className="space-y-0.5">
              <div className="font-bold" style={{ color: theme.textPrimary }}>
                Chapter Mastery Record
              </div>
              <div className="font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                {chapterRecord?.cleanRecalls ?? 0} clean recalls · {chapterRecord?.implementWins ?? 0} implement wins · EF {(chapterRecord?.easeFactor ?? 2.5).toFixed(2)}
              </div>
            </div>
            <div className="font-mono font-bold tabular-nums shrink-0" style={{ color: theme.accentHex }}>
              {chapterDue ? 'Review Due' : chapterRecord?.intervalDays ? `Every ${chapterRecord.intervalDays}d` : 'Ready'}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
