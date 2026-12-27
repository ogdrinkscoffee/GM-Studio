import React, { useEffect, useMemo, useState } from 'react';
import { Chess, Square } from 'chess.js';
import {
  Swords,
  Clock,
  Flame,
  Calendar,
  BookOpen,
  BookMarked,
  History,
  Compass,
  Activity,
  GraduationCap,
  ShieldAlert,
  Trophy,
  Zap,
  Sparkles,
  ArrowUpRight,
  BarChart3,
  Crosshair,
  Cpu,
  CheckCircle2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { UserProfile, GameHistoryItem } from '../types/chess';
import {
  AnalyzeSection,
  AppTab,
  AppViewProps,
  LearnSection,
  PlaySection,
  PuzzlesSection,
  QuickPlayRequest
} from './AppViewProps';
import { LocalAuthUser } from '../services/localAuthService';
import { OnlinePlayerPublic } from '../engine/onlineClassic';
import { useAppTheme } from '../context/ThemeContext';
import { resolveBoardTheme } from '../theme/themes';
import { ChessPieceIcon } from './ChessPieces';
import { CHESS_VARIANTS, getVariantDisplayName } from '../engine/variants';
import {
  DEFAULT_DAILY_PUZZLE,
  formatPuzzleThemeLabel,
  readCachedDailyPuzzleFromStorage
} from '../engine/puzzleMeta';
import { computeDailyPuzzleStreak, loadDailyPuzzleStreakState } from '../engine/dailyPuzzleStreak';
import { buildGuidedDailyPlan } from '../engine/guidedPlan';
import { loadSrsCards, SrsCard } from '../engine/spacedRepetition';
import { PROGRESS_EVENT } from '../engine/progressEvents';
import { useSpatialEntrance, useSpatialMotion } from '../hooks/useSpatialMotion';
import { useViewportInfo } from '../hooks/useViewportTier';

const HOME_TOOLS_EXPANDED_KEY = 'gm_home_tools_expanded';

interface HomeViewProps {
  profile: UserProfile;
  matches: GameHistoryItem[];
  authUser?: LocalAuthUser | null;
  publicProfile?: OnlinePlayerPublic | null;
  onOpenAuthModal: () => void;
  onQuickPlay: (req: Omit<QuickPlayRequest, 'key'>) => void;
  onSelectTab: (tab: AppTab) => void;
  onOpenPlaySection: (section: PlaySection) => void;
  onOpenPuzzlesSection: (section: PuzzlesSection) => void;
  onOpenLearnSection: (section: LearnSection) => void;
  onOpenAnalyzeSection: (section: AnalyzeSection) => void;
  onOpenDailyPuzzle: () => void;
  onReviewGame: (game: GameHistoryItem) => void;
  onPracticeOpeningLine?: (lineId: string, contextLabel?: string) => void;
  onChallengeAdaptiveBot?: AppViewProps['onChallengeAdaptiveBot'];
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  matches,
  authUser: _authUser = null,
  publicProfile: _publicProfile = null,
  onOpenAuthModal: _onOpenAuthModal,
  onQuickPlay,
  onSelectTab,
  onOpenPlaySection,
  onOpenPuzzlesSection,
  onOpenLearnSection,
  onOpenAnalyzeSection,
  onOpenDailyPuzzle,
  onReviewGame,
  onPracticeOpeningLine,
  onChallengeAdaptiveBot
}) => {
  const { theme, pieceSet, settings } = useAppTheme();
  const boardTheme = resolveBoardTheme(settings);
  const motion = useSpatialMotion(Boolean(settings.batterySaver));
  const entranceRef = useSpatialEntrance<HTMLDivElement>({ disabled: !motion });
  const [dailyPuzzle, setDailyPuzzle] = useState(
    () => readCachedDailyPuzzleFromStorage() ?? DEFAULT_DAILY_PUZZLE
  );
  const [srsCards, setSrsCards] = useState<SrsCard[]>(() => loadSrsCards());
  const [planTick, setPlanTick] = useState(0);

  useEffect(() => {
    let active = true;
    import('../engine/puzzles')
      .then(async mod => {
        if (!active) return;
        const cached = mod.getCachedDailyPuzzle();
        if (active) setDailyPuzzle(cached);
        const fresh = await mod.fetchDailyLichessPuzzle();
        if (active) setDailyPuzzle(fresh);
      })
      .catch(() => {
        // local cached daily puzzle remains active
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const syncLocalProgress = () => {
      setSrsCards(loadSrsCards());
      setPlanTick(t => t + 1);
    };
    window.addEventListener(PROGRESS_EVENT, syncLocalProgress);
    window.addEventListener('storage', syncLocalProgress);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, syncLocalProgress);
      window.removeEventListener('storage', syncLocalProgress);
    };
  }, []);

  const dailySummary = useMemo(
    () => computeDailyPuzzleStreak(loadDailyPuzzleStreakState()),
    [planTick]
  );

  const dailyPreviewSquares = useMemo(() => {
    try {
      const board = new Chess(dailyPuzzle.fen);
      const ranks =
        dailyPuzzle.playerColor === 'b'
          ? ['1', '2', '3', '4', '5', '6', '7', '8']
          : ['8', '7', '6', '5', '4', '3', '2', '1'];
      const files =
        dailyPuzzle.playerColor === 'b'
          ? ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a']
          : ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
      return ranks.flatMap(r =>
        files.map(f => {
          const sq = `${f}${r}` as Square;
          const piece = board.get(sq);
          const fileIdx = f.charCodeAt(0) - 97;
          const rankIdx = Number(r) - 1;
          const darkSquare = (fileIdx + rankIdx) % 2 === 0;
          return {
            sq,
            isLight: !darkSquare,
            piece
          };
        })
      );
    } catch {
      return [];
    }
  }, [dailyPuzzle]);

  const { isPhone } = useViewportInfo();
  const [toolsExpanded, setToolsExpanded] = useState<boolean>(() => {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(HOME_TOOLS_EXPANDED_KEY);
      if (saved === 'true') return true;
      if (saved === 'false') return false;
    }
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 768;
    }
    return !isPhone;
  });

  const toggleToolsExpanded = () => {
    setToolsExpanded(prev => {
      const next = !prev;
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(HOME_TOOLS_EXPANDED_KEY, String(next));
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
  };

  const guidedPlan = useMemo(
    () =>
      buildGuidedDailyPlan({
        matches,
        srsCards,
        dailySolvedToday: dailySummary.dailyChallengeSolvedToday,
        dailyPuzzleRating: dailyPuzzle.rating,
        dailyStreak: dailySummary.currentStreak,
        activeCoachId: settings.activeCoachId
      }),
    [
      matches,
      srsCards,
      dailySummary.dailyChallengeSolvedToday,
      dailySummary.currentStreak,
      dailyPuzzle.rating,
      settings.activeCoachId,
      planTick
    ]
  );

  const recentMatches = matches.slice(0, isPhone ? 3 : 5);

  const quickPairings = [
    {
      id: 'bullet_1_0',
      label: '1 + 0',
      sub: 'BULLET',
      icon: <Zap className="w-3.5 h-3.5 shrink-0 text-amber-400" />,
      primary: false,
      onClick: () => onQuickPlay({ presetId: 'bullet_1_0', mode: 'ai', variant: 'standard' })
    },
    {
      id: 'blitz_3_2',
      label: '3 + 2',
      sub: 'BLITZ',
      icon: <Clock className="w-3.5 h-3.5 shrink-0 text-amber-400" />,
      primary: false,
      onClick: () => onQuickPlay({ presetId: 'blitz_3_2', mode: 'ai', variant: 'standard' })
    },
    {
      id: 'rapid_10_0',
      label: '10 + 0',
      sub: 'RAPID',
      icon: <Swords className="w-3.5 h-3.5 shrink-0 text-white" />,
      primary: true,
      onClick: () => onQuickPlay({ presetId: 'rapid_10_0', mode: 'ai', variant: 'standard' })
    },
    {
      id: 'coach_spar',
      label: 'Coach',
      sub: 'SPAR',
      icon: <GraduationCap className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentHex }} />,
      primary: false,
      onClick: () => onQuickPlay({ presetId: 'blitz_5_0', mode: 'coach', variant: 'standard' })
    },
    {
      id: 'daily_puzzle',
      label: 'Daily',
      sub: 'PUZZLE',
      icon: <Calendar className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentHex }} />,
      primary: false,
      onClick: onOpenDailyPuzzle
    },
    {
      id: 'variants_catalog',
      label: String(CHESS_VARIANTS.length),
      sub: 'VARIANTS',
      icon: <Sparkles className="w-3.5 h-3.5 shrink-0 text-sky-400" />,
      primary: false,
      onClick: () => onOpenPlaySection('variants')
    }
  ];

  const ratingCells = [
    { label: 'Bullet', val: profile.ratings.bullet },
    { label: 'Blitz', val: profile.ratings.blitz },
    { label: 'Rapid', val: profile.ratings.rapid, delta: '+12' },
    { label: 'Puzzles', val: profile.ratings.puzzles }
  ];

  const bentoModules = [
    {
      title: 'Analysis Board',
      subtitle: 'Deep Stockfish engine lines & eval',
      icon: <Compass className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0" />,
      accentColor: '#10b981',
      onClick: () => onOpenAnalyzeSection('board')
    },
    {
      title: 'Game Review',
      subtitle: 'Move accuracy & key mistakes',
      icon: <BarChart3 className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0" />,
      accentColor: '#38bdf8',
      onClick: () => onOpenAnalyzeSection('review')
    },
    {
      title: 'Puzzle Battle',
      subtitle: '3-minute speed tactical rush',
      icon: <Zap className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0" />,
      accentColor: '#f43f5e',
      onClick: () => onOpenPuzzlesSection('battle')
    },
    {
      title: 'Vision Trainer',
      subtitle: 'Square & coordinate navigation',
      icon: <Crosshair className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0" />,
      accentColor: '#06b6d4',
      onClick: () => onOpenPuzzlesSection('vision')
    },
    {
      title: 'Courses',
      subtitle: 'Interactive master curriculum',
      icon: <BookOpen className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0" />,
      accentColor: theme.accentHex,
      onClick: () => onSelectTab('courses')
    },
    {
      title: 'Openings',
      subtitle: 'Master book & continuations',
      icon: <BookMarked className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0" />,
      accentColor: '#f59e0b',
      onClick: () => onOpenLearnSection('openings')
    },
    {
      title: 'Endgame Drills',
      subtitle: 'Essential tablebase technique',
      icon: <GraduationCap className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0" />,
      accentColor: '#34d399',
      onClick: () => onOpenLearnSection('endgames')
    },
    {
      title: 'Blunder Buster',
      subtitle: 'Targeted mistake defense drills',
      icon: <ShieldAlert className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0" />,
      accentColor: '#fb7185',
      onClick: () => onOpenAnalyzeSection('blunders')
    },
    {
      title: 'Tournaments',
      subtitle: 'Round-robin engine arena',
      icon: <Trophy className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0" />,
      accentColor: '#eab308',
      onClick: () => onOpenPlaySection('tournaments')
    },
    {
      title: '360 Scouting',
      subtitle: 'Player habits & weakness radar',
      icon: <Activity className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0" />,
      accentColor: '#fb923c',
      onClick: () => onOpenAnalyzeSection('scouting')
    },
    {
      title: 'Variants',
      subtitle: `${CHESS_VARIANTS.length} rulesets & custom board builder`,
      icon: <Sparkles className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0" />,
      accentColor: '#38bdf8',
      onClick: () => onOpenPlaySection('variants')
    },
    {
      title: 'Engines',
      subtitle: 'Stockfish & engine arena tools',
      icon: <Cpu className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0" />,
      accentColor: '#a78bfa',
      onClick: () => onOpenPlaySection('engines')
    }
  ];

  return (
    <div
      ref={entranceRef}
      className="w-full max-w-5xl mx-auto px-3 sm:px-6 pt-0 pb-[calc(76px+env(safe-area-inset-bottom,0px))] min-[768px]:py-4 flex-1 flex flex-col"
      style={{ color: theme.textPrimary }}
    >
      <div className="flex flex-col gap-2 min-[768px]:gap-3">
        {/* 1. Compact Rating Summary Bar (~48px height) */}
        <section
          aria-label="Your Ratings"
          className="grid grid-cols-4 rounded-xl border py-2 px-3 my-2 text-center font-mono tabular-nums shadow-sm"
          style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
        >
          {ratingCells.map(r => (
            <div key={r.label} className="px-0.5 flex flex-col items-center justify-center leading-tight">
              <div
                className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider leading-tight"
                style={{ color: theme.textMutedHex }}
              >
                <span>{r.label}</span>
                {r.delta && (
                  <span className="inline-flex items-center text-[9px] px-1 rounded bg-emerald-500/20 text-emerald-400 font-extrabold leading-tight">
                    {r.delta}
                  </span>
                )}
              </div>
              <div className="text-[14px] min-[768px]:text-[15px] font-bold leading-tight mt-0.5 tabular-nums" style={{ color: theme.textPrimary }}>
                {r.val}
              </div>
            </div>
          ))}
        </section>

        {/* 2. Condensed 3x2 Quick-Start Tiles (~54px per tile) */}
        <section aria-label="Quick Pairing" className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {quickPairings.map(tile => (
            <button
              key={tile.id}
              type="button"
              onClick={tile.onClick}
              className="h-[54px] min-[768px]:h-[60px] py-2 px-3 rounded-xl border flex items-center justify-between gap-2 text-left transition-[transform,opacity,background-color,border-color] hover:scale-[1.01] active:scale-[0.98] cursor-pointer relative overflow-hidden shadow-sm"
              style={
                tile.primary
                  ? {
                      background: `linear-gradient(135deg, ${theme.accentHex}, color-mix(in srgb, ${theme.accentHex} 75%, #000))`,
                      borderColor: theme.accentHex,
                      color: theme.accentTextHex,
                      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2)'
                    }
                  : {
                      backgroundColor: theme.cardHex,
                      borderColor: theme.cardBorderHex,
                      color: theme.textPrimary
                    }
              }
            >
              <div className="min-w-0 flex flex-col justify-center">
                <span className="font-mono text-[16px] font-bold tabular-nums leading-none tracking-tight">
                  {tile.label}
                </span>
                <span
                  className="font-display text-[10px] font-bold uppercase tracking-wider leading-tight mt-0.5 truncate"
                  style={{ opacity: tile.primary ? 0.95 : 0.8 }}
                >
                  {tile.sub}
                </span>
              </div>
              <div
                className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: tile.primary ? 'rgba(0,0,0,0.16)' : theme.cardSecondaryHex,
                  borderColor: tile.primary ? 'rgba(255,255,255,0.2)' : theme.cardBorderHex
                }}
              >
                {tile.icon}
              </div>
            </button>
          ))}
        </section>

        {/* 3. Today's Guided Training Plan (Unified Coaching + Spaced Repetition Loop) */}
        <section
          aria-label="Today's Guided Training Plan"
          className="rounded-2xl p-3 sm:p-4 border flex flex-col gap-2.5 shadow-sm"
          style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: `${theme.accentHex}18`,
                  borderColor: `${theme.accentHex}38`,
                  color: theme.accentHex
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <h2
                  className="font-display text-xs sm:text-sm font-bold tracking-tight truncate"
                  style={{ color: theme.textPrimary }}
                >
                  Today&apos;s Guided Plan
                </h2>
                <p className="text-[11px] truncate" style={{ color: theme.textMutedHex }}>
                  Mistake drill · Daily tactic ({formatPuzzleThemeLabel(dailyPuzzle.theme)}) · Opening focus
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {dailySummary.currentStreak > 0 && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-mono font-bold text-orange-400 tabular-nums">
                  <Flame className="w-3.5 h-3.5" />
                  <span>{dailySummary.currentStreak}d</span>
                </span>
              )}
              <span
                className="text-[11px] font-mono font-bold tabular-nums px-2 py-0.5 rounded-md border"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: theme.cardBorderHex,
                  color: guidedPlan.completedCount === guidedPlan.totalCount ? '#10b981' : theme.accentHex
                }}
              >
                {guidedPlan.completedCount}/{guidedPlan.totalCount}
              </span>
            </div>
          </div>

          <div
            className="h-1.5 rounded-full overflow-hidden"
            style={{ backgroundColor: theme.cardSecondaryHex }}
          >
            <div
              className="h-full rounded-full transition-[width] duration-300"
              style={{
                width: `${Math.max(guidedPlan.completionPct, guidedPlan.completedCount === 0 ? 6 : guidedPlan.completionPct)}%`,
                backgroundColor: guidedPlan.completedCount === guidedPlan.totalCount ? '#10b981' : theme.accentHex
              }}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            {guidedPlan.steps.map((step, idx) => {
              const handleStepClick = () => {
                if (step.id === 'mistakes') {
                  if (guidedPlan.dueMistakeCount > 0) {
                    onOpenAnalyzeSection('blunders');
                  } else if (guidedPlan.unreviewedGamesCount > 0) {
                    onOpenAnalyzeSection('batch');
                  } else {
                    onOpenAnalyzeSection('blunders');
                  }
                  return;
                }
                if (step.id === 'daily_puzzle') {
                  onOpenDailyPuzzle();
                  return;
                }
                if (step.completed) {
                  if (onChallengeAdaptiveBot) {
                    onChallengeAdaptiveBot('auto', 'coach', settings.activeCoachId);
                  } else {
                    onQuickPlay({ presetId: 'blitz_5_0', mode: 'coach', variant: 'standard' });
                  }
                  return;
                }
                if (onPracticeOpeningLine) {
                  onPracticeOpeningLine(guidedPlan.focusLine.id, "Today's Guided Focus");
                } else {
                  onOpenLearnSection('openings');
                }
              };

              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={handleStepClick}
                  className="min-h-[54px] w-full px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2.5 text-left transition hover:opacity-95 active:scale-[0.99] cursor-pointer"
                  style={{
                    backgroundColor: step.completed ? 'rgba(16,185,129,0.08)' : theme.cardSecondaryHex,
                    borderColor: step.completed ? 'rgba(16,185,129,0.3)' : theme.cardBorderHex
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {step.id === 'daily_puzzle' && dailyPreviewSquares.length === 64 ? (
                      <div
                        className="w-10 h-10 shrink-0 rounded-lg overflow-hidden border grid grid-cols-8 grid-rows-8"
                        style={{ borderColor: theme.cardBorderHex }}
                        aria-hidden="true"
                      >
                        {dailyPreviewSquares.map(cell => (
                          <div
                            key={cell.sq}
                            className="flex items-center justify-center"
                            style={{ backgroundColor: cell.isLight ? boardTheme.lightHex : boardTheme.darkHex }}
                          >
                            {cell.piece && (
                              <div className="w-[82%] h-[82%]">
                                <ChessPieceIcon type={cell.piece.type} color={cell.piece.color} set={pieceSet} />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div
                        className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 font-mono text-xs font-bold"
                        style={{
                          backgroundColor: step.completed ? 'rgba(16,185,129,0.16)' : theme.cardHex,
                          borderColor: step.completed ? 'rgba(16,185,129,0.4)' : theme.cardBorderHex,
                          color: step.completed ? '#10b981' : theme.accentHex
                        }}
                      >
                        {step.completed ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="font-display text-xs sm:text-[13px] font-bold truncate"
                          style={{ color: theme.textPrimary }}
                        >
                          {step.title}
                        </span>
                        <span
                          className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 hidden sm:inline-block"
                          style={{
                            backgroundColor: theme.cardHex,
                            borderColor: theme.cardBorderHex,
                            color: step.completed ? '#10b981' : theme.textMutedHex
                          }}
                        >
                          {step.badgeText}
                        </span>
                      </div>
                      <p className="text-[11px] truncate mt-0.5" style={{ color: theme.textMutedHex }}>
                        {step.subtitle}
                      </p>
                    </div>
                  </div>

                  <span
                    className="min-h-[34px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center shrink-0 whitespace-nowrap"
                    style={{
                      backgroundColor: step.completed ? theme.cardHex : theme.accentHex,
                      color: step.completed ? theme.textPrimary : theme.accentTextHex,
                      border: step.completed ? `1px solid ${theme.cardBorderHex}` : 'none'
                    }}
                  >
                    {step.ctaLabel} →
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 4. Collapsible Studio Tools Grid (collapsed by default on phones, expanded on tablet/desktop) */}
        <section aria-label="Studio Tools" className="flex flex-col gap-2">
          <button
            type="button"
            onClick={toggleToolsExpanded}
            aria-expanded={toolsExpanded}
            className="min-h-[44px] w-full flex items-center justify-between px-3 py-2 rounded-xl border transition hover:opacity-90 cursor-pointer"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <div className="flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentHex }} />
              <span
                className="font-display text-xs font-bold uppercase tracking-wider"
                style={{ color: theme.textPrimary }}
              >
                Studio Tools
              </span>
              <span
                className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border tabular-nums"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.textMutedHex
                }}
              >
                {bentoModules.length}
              </span>
            </div>
            <div className="flex items-center gap-1 text-[11px] font-semibold" style={{ color: theme.accentHex }}>
              <span>{toolsExpanded ? 'Hide' : 'Show'}</span>
              {toolsExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </div>
          </button>

          {toolsExpanded && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-2.5">
              {bentoModules.map(mod => (
                <button
                  key={mod.title}
                  type="button"
                  onClick={mod.onClick}
                  className="group relative min-h-[44px] flex flex-col justify-between p-3 sm:p-3.5 rounded-2xl border text-left transition-[transform,opacity,background-color,border-color] duration-200 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer overflow-hidden shadow-sm"
                  style={{
                    backgroundColor: theme.cardHex,
                    borderColor: theme.cardBorderHex
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.borderColor = `${mod.accentColor}66`;
                    e.currentTarget.style.boxShadow = `0 10px 25px -8px ${mod.accentColor}25`;
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.borderColor = theme.cardBorderHex;
                    e.currentTarget.style.boxShadow = '';
                  }}
                >
                  {/* Ambient corner glow (clipped to rounded card bounds) */}
                  <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
                    <div
                      className="absolute -top-8 -right-8 w-20 h-20 sm:w-24 sm:h-24 rounded-full blur-2xl opacity-25 group-hover:opacity-60 transition-opacity duration-300"
                      style={{ backgroundColor: mod.accentColor }}
                    />
                  </div>

                  <div className="flex items-start justify-between gap-2 relative z-10">
                    <div
                      className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                      style={{
                        backgroundColor: `${mod.accentColor}18`,
                        borderColor: `${mod.accentColor}33`,
                        color: mod.accentColor
                      }}
                    >
                      {mod.icon}
                    </div>
                    <ArrowUpRight
                      className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-[transform,opacity] duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0"
                      style={{ color: mod.accentColor }}
                    />
                  </div>

                  <div className="mt-3 relative z-10 flex flex-col">
                    <span
                      className="font-display text-[13px] sm:text-sm font-bold tracking-tight leading-snug whitespace-normal"
                      style={{ color: theme.textPrimary }}
                    >
                      {mod.title}
                    </span>
                    <span
                      className="text-[11px] leading-tight text-neutral-400 mt-1 whitespace-normal"
                      style={{ color: theme.textMutedHex }}
                    >
                      {mod.subtitle}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* 5. Compact Recent Games Card (p-2.5, 36px rows: 3 on mobile, 5 on tablet/desktop) */}
        <section
          aria-label="Recent Games"
          className="rounded-xl p-2.5 border flex flex-col gap-1 shadow-sm"
          style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
        >
          <div className="flex items-center justify-between gap-2 px-0.5 pb-1">
            <div className="flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentHex }} />
              <h2 className="font-display text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textSecondary }}>
                Recent Games
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenAnalyzeSection('overview')}
              className="text-[11px] font-bold hover:underline cursor-pointer whitespace-nowrap"
              style={{ color: theme.accentHex }}
            >
              Archive ({matches.length}) →
            </button>
          </div>

          {recentMatches.length === 0 ? (
            <div className="py-4 text-center text-xs" style={{ color: theme.textMutedHex }}>
              No games played yet. Pick a time control above to begin.
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: theme.cardBorderHex }}>
              {recentMatches.map(game => {
                const isWin =
                  (game.result === '1-0' && game.playerColor === 'w') ||
                  (game.result === '0-1' && game.playerColor === 'b');
                const isDraw = game.result === '1/2-1/2';
                const resultColor = isWin ? '#10b981' : isDraw ? '#f59e0b' : '#f43f5e';
                return (
                  <div
                    key={game.id}
                    className="min-h-[44px] py-1 flex items-center justify-between gap-2 px-0.5 text-xs"
                    style={{ borderColor: theme.cardBorderHex }}
                  >
                    <div className="min-w-0 flex-1 flex items-center gap-1.5">
                      <span className="font-semibold text-xs truncate" style={{ color: theme.textPrimary }}>
                        {game.opponentName}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums shrink-0" style={{ color: theme.textMutedHex }}>
                        · {game.opponentElo}
                      </span>
                      <span className="hidden sm:inline font-mono text-[10px] truncate" style={{ color: theme.textMutedHex }}>
                        · {getVariantDisplayName(game.variant)} {String(game.timeControl || '').replace(/(\d+)\+(\d+)/g, '$1 + $2')}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className="px-1.5 py-0.5 rounded font-mono text-[11px] font-bold tabular-nums border leading-none"
                        style={{
                          backgroundColor: `${resultColor}15`,
                          borderColor: `${resultColor}40`,
                          color: resultColor
                        }}
                      >
                        {game.result}
                      </span>

                      <button
                        type="button"
                        onClick={() => onReviewGame(game)}
                        className="min-h-[36px] px-3 rounded-lg border font-semibold text-[11px] inline-flex items-center justify-center transition hover:opacity-85 cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: theme.cardSecondaryHex,
                          borderColor: theme.cardBorderHex,
                          color: theme.accentHex
                        }}
                      >
                        Review
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

