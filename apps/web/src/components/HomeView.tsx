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
  ArrowRight,
  BarChart3,
  Crosshair,
  Cpu,
  CheckCircle2,
  ChevronRight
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
import { useMagneticGroup, useSpatialEntrance, useSpatialMotion } from '../hooks/useSpatialMotion';
import { useViewportInfo } from '../hooks/useViewportTier';
import { TiltCard } from './ui/TiltCard';
import { CountUp } from './ui/CountUp';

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
  const isDark = theme.mode === 'dark';
  const boardTheme = resolveBoardTheme(settings);
  const motion = useSpatialMotion(Boolean(settings.batterySaver));
  const entranceRef = useSpatialEntrance<HTMLDivElement>({ disabled: !motion });
  useMagneticGroup(entranceRef, !motion, settings.motionPreset === 'full' ? 6 : 4);
  const resolveInk = (hex: string) =>
    isDark ? hex : `color-mix(in srgb, ${hex} 78%, #0f172a)`;
  const primaryBlueGradient = `linear-gradient(135deg, color-mix(in srgb, ${theme.accentHex} 92%, #7ea6f2) 0%, ${theme.accentHex} 48%, color-mix(in srgb, ${theme.accentHex} 76%, #172554) 100%)`;
  const primaryBlueBorder = `color-mix(in srgb, ${theme.accentHex} 68%, #ffffff)`;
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
  const dailyThemeLabel = formatPuzzleThemeLabel(dailyPuzzle.theme);
  const dailyToMoveLabel = dailyPuzzle.playerColor === 'b' ? 'Black to move' : 'White to move';

  const quickPairings = [
    {
      id: 'bullet_1_0',
      label: '1 + 0',
      sub: 'Bullet',
      accent: '#f59e0b',
      icon: <Zap className="w-3.5 h-3.5 shrink-0" />,
      primary: false,
      onClick: () => onQuickPlay({ presetId: 'bullet_1_0', mode: 'ai', variant: 'standard' })
    },
    {
      id: 'blitz_3_2',
      label: '3 + 2',
      sub: 'Blitz',
      accent: '#eab308',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
      primary: false,
      onClick: () => onQuickPlay({ presetId: 'blitz_3_2', mode: 'ai', variant: 'standard' })
    },
    {
      id: 'rapid_10_0',
      label: '10 + 0',
      sub: 'Rapid',
      accent: theme.accentHex,
      icon: <Swords className="w-3.5 h-3.5 shrink-0" />,
      primary: true,
      onClick: () => onQuickPlay({ presetId: 'rapid_10_0', mode: 'ai', variant: 'standard' })
    },
    {
      id: 'coach_spar',
      label: 'Coach',
      sub: 'Sparring',
      accent: '#60a5fa',
      icon: <GraduationCap className="w-3.5 h-3.5 shrink-0" />,
      primary: false,
      onClick: () => onQuickPlay({ presetId: 'blitz_5_0', mode: 'coach', variant: 'standard' })
    },
    {
      id: 'daily_puzzle',
      label: 'Daily',
      sub: 'Tactic',
      accent: '#38bdf8',
      icon: <Calendar className="w-3.5 h-3.5 shrink-0" />,
      primary: false,
      onClick: onOpenDailyPuzzle
    },
    {
      id: 'variants_catalog',
      label: String(CHESS_VARIANTS.length),
      sub: 'Variants',
      accent: '#22d3ee',
      icon: <Sparkles className="w-3.5 h-3.5 shrink-0" />,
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
      subtitle: 'Deep engine lines & evaluation',
      accent: '#10b981',
      icon: <Compass className="w-4 h-4 shrink-0" />,
      onClick: () => onOpenAnalyzeSection('board')
    },
    {
      title: 'Game Review',
      subtitle: 'Move accuracy & key turning points',
      accent: '#38bdf8',
      icon: <BarChart3 className="w-4 h-4 shrink-0" />,
      onClick: () => onOpenAnalyzeSection('review')
    },
    {
      title: 'Puzzle Battle',
      subtitle: 'Three-minute tactical rush',
      accent: '#f43f5e',
      icon: <Zap className="w-4 h-4 shrink-0" />,
      onClick: () => onOpenPuzzlesSection('battle')
    },
    {
      title: 'Vision Trainer',
      subtitle: 'Coordinate & blindfold speed',
      accent: '#14b8a6',
      icon: <Crosshair className="w-4 h-4 shrink-0" />,
      onClick: () => onOpenPuzzlesSection('vision')
    },
    {
      title: 'Courses',
      subtitle: 'Annotated master curriculum',
      accent: '#6366f1',
      icon: <BookOpen className="w-4 h-4 shrink-0" />,
      onClick: () => onSelectTab('courses')
    },
    {
      title: 'Openings',
      subtitle: 'ECO book & live continuations',
      accent: '#f59e0b',
      icon: <BookMarked className="w-4 h-4 shrink-0" />,
      onClick: () => onOpenLearnSection('openings')
    },
    {
      title: 'Endgame Drills',
      subtitle: 'Tablebase conversion technique',
      accent: '#22c55e',
      icon: <GraduationCap className="w-4 h-4 shrink-0" />,
      onClick: () => onOpenLearnSection('endgames')
    },
    {
      title: 'Blunder Buster',
      subtitle: 'Refute mistakes from your games',
      accent: '#fb7185',
      icon: <ShieldAlert className="w-4 h-4 shrink-0" />,
      onClick: () => onOpenAnalyzeSection('blunders')
    },
    {
      title: 'Tournaments',
      subtitle: 'Swiss & arena engine events',
      accent: '#eab308',
      icon: <Trophy className="w-4 h-4 shrink-0" />,
      onClick: () => onOpenPlaySection('tournaments')
    },
    {
      title: '360 Scouting',
      subtitle: 'Phase accuracy & habit radar',
      accent: '#f97316',
      icon: <Activity className="w-4 h-4 shrink-0" />,
      onClick: () => onOpenAnalyzeSection('scouting')
    },
    {
      title: 'Variants',
      subtitle: `${CHESS_VARIANTS.length} rulesets & custom board studio`,
      accent: '#06b6d4',
      icon: <Sparkles className="w-4 h-4 shrink-0" />,
      onClick: () => onOpenPlaySection('variants')
    },
    {
      title: 'Engines',
      subtitle: 'Stockfish & multi-engine arena',
      accent: '#a855f7',
      icon: <Cpu className="w-4 h-4 shrink-0" />,
      onClick: () => onOpenPlaySection('engines')
    }
  ];

  const progressRatio = Math.max(
    guidedPlan.completionPct,
    guidedPlan.completedCount === 0 ? 4 : guidedPlan.completionPct
  );

  return (
    <div
      ref={entranceRef}
      className="w-full px-3 sm:px-4 lg:px-4 pt-3 sm:pt-4 lg:py-3 pb-[calc(84px+env(safe-area-inset-bottom,0px))] min-[768px]:pb-6 lg:h-full flex-1 flex flex-col lg:min-h-0"
      style={{ color: theme.textPrimary }}
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_16rem] xl:grid-cols-[minmax(0,1fr)_17.5rem] 2xl:grid-cols-[minmax(0,1fr)_19rem] gap-3.5 lg:gap-3 items-stretch lg:flex-1 lg:min-h-0">
        {/* Left Main Column */}
        <div className="flex flex-col gap-3.5 lg:gap-2.5 min-w-0 lg:min-h-0">
          {/* 1. Hero Bento Row: Live Interactive Daily Puzzle Hero + Quick Pairings */}
          <section
            aria-label="Featured Daily Puzzle and Quick Pairing"
            className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:gap-2.5 items-stretch lg:flex-[1.2] lg:min-h-0"
          >
            {/* Live Daily Puzzle Hero */}
            <div data-gm-enter className="lg:col-span-7 flex flex-col min-w-0">
              <TiltCard
                className="flex-1 rounded-2xl border p-4 sm:p-5 lg:p-3.5 flex flex-col sm:flex-row items-center sm:items-stretch gap-3.5"
                style={{
                  background: `radial-gradient(ellipse 80% 90% at 8% 15%, color-mix(in srgb, ${theme.accentHex} ${isDark ? '14%' : '7%'}, transparent) 0%, transparent 65%), ${theme.cardHex}`,
                  borderColor: `color-mix(in srgb, ${theme.accentHex} ${isDark ? '22%' : '18%'}, ${theme.cardBorderHex})`
                }}
              >
                {/* Interactive Board Preview */}
                <button
                  type="button"
                  onClick={onOpenDailyPuzzle}
                  aria-label={`Open Daily Puzzle: ${dailyThemeLabel}, rating ${dailyPuzzle.rating}, ${dailyToMoveLabel}`}
                  className="group relative w-[184px] h-[184px] sm:w-[196px] sm:h-[196px] lg:w-[9.5rem] lg:h-[9.5rem] xl:w-[10.5rem] xl:h-[10.5rem] 2xl:w-[11.5rem] 2xl:h-[11.5rem] shrink-0 rounded-xl overflow-hidden border p-1 cursor-pointer gm-club-interactive self-center"
                  style={{
                    backgroundColor: theme.cardSecondaryHex,
                    borderColor: theme.cardBorderHex
                  }}
                >
                  {dailyPreviewSquares.length === 64 ? (
                    <div className="w-full h-full rounded-lg overflow-hidden grid grid-cols-8 grid-rows-8">
                      {dailyPreviewSquares.map(cell => (
                        <div
                          key={cell.sq}
                          className="flex items-center justify-center"
                          style={{
                            backgroundColor: cell.isLight ? boardTheme.lightHex : boardTheme.darkHex
                          }}
                        >
                          {cell.piece && (
                            <div className="w-[84%] h-[84%] transition-transform duration-150 group-hover:scale-[1.04]">
                              <ChessPieceIcon
                                type={cell.piece.type}
                                color={cell.piece.color}
                                set={pieceSet}
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div
                      className="w-full h-full rounded-lg flex items-center justify-center text-xs"
                      style={{ color: theme.textMutedHex }}
                    >
                      Daily Position
                    </div>
                  )}
                </button>

                {/* Editorial Copy & Action */}
                <div className="flex-1 min-w-0 flex flex-col justify-between text-center sm:text-left gap-3">
                  <div className="flex flex-col gap-1.5">
                    <div
                      className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums"
                      style={{ color: theme.textSecondary }}
                    >
                      <span style={{ color: theme.accentHex }} className="font-semibold">
                        Daily Puzzle
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        <CountUp value={dailyPuzzle.rating} /> Elo
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{dailyToMoveLabel}</span>
                    </div>

                    <h1
                      className="font-display text-2xl lg:text-[24px] 2xl:text-[28px] font-bold tracking-tight leading-[1.15]"
                      style={{ color: theme.textPrimary }}
                    >
                      {dailyThemeLabel}
                    </h1>

                    <p
                      className="text-[12.5px] xl:text-[13px] leading-snug max-w-[34ch] mx-auto sm:mx-0"
                      style={{ color: theme.textSecondary }}
                    >
                      {dailySummary.dailyChallengeSolvedToday
                        ? 'Today’s tactic is complete. Review the winning line or jump into your study plan.'
                        : 'Calculate the sharpest forcing sequence from today’s featured game position.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 pt-0.5">
                    <button
                      type="button"
                      data-magnetic="true"
                      onClick={onOpenDailyPuzzle}
                      className="gm-club-interactive min-h-[42px] px-4 xl:px-5 rounded-xl border font-semibold text-xs sm:text-[13px] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap hover:opacity-95 active:scale-[0.98]"
                      style={{
                        background: primaryBlueGradient,
                        borderColor: primaryBlueBorder,
                        color: '#ffffff',
                        boxShadow: `0 6px 20px -8px color-mix(in srgb, ${theme.accentHex} 75%, transparent)`
                      }}
                    >
                      <span>
                        {dailySummary.dailyChallengeSolvedToday ? 'Revisit Puzzle' : 'Solve Puzzle'}
                      </span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>

                    {dailySummary.currentStreak > 0 && (
                      <span
                        className="inline-flex items-center gap-1.5 text-xs font-mono font-medium tabular-nums"
                        style={{ color: theme.textSecondary }}
                      >
                        <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>
                          <CountUp value={dailySummary.currentStreak} suffix="d streak" />
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              </TiltCard>
            </div>

            {/* Quick Pairings Bento Panel */}
            <div data-gm-enter className="lg:col-span-5 flex flex-col min-w-0">
              <TiltCard
                className="flex-1 rounded-2xl border overflow-hidden flex flex-col"
                style={{
                  backgroundColor: theme.cardHex,
                  borderColor: theme.cardBorderHex
                }}
              >
                  <div
                    className="px-3.5 py-2 border-b flex items-center justify-between gap-2"
                    style={{ borderColor: theme.cardBorderHex }}
                  >
                    <h2
                      className="font-display text-sm font-semibold tracking-tight"
                      style={{ color: theme.textPrimary }}
                    >
                      Quick Pairing
                    </h2>
                    <button
                      type="button"
                      onClick={() => onOpenPlaySection('arena')}
                      className="text-[11px] font-medium hover:underline cursor-pointer whitespace-nowrap inline-flex items-center gap-0.5"
                      style={{ color: theme.textSecondary }}
                    >
                      <span>Bots &amp; Setup</span>
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </div>

                  <div className="flex-1 p-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5">
                    {quickPairings.map(tile => (
                      <button
                        key={tile.id}
                        type="button"
                        data-magnetic={tile.primary ? 'true' : undefined}
                        onClick={tile.onClick}
                        className="gm-club-interactive min-h-[54px] lg:min-h-[2.9rem] px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-1.5 text-left cursor-pointer hover:-translate-y-[1px] active:translate-y-0"
                        style={
                          tile.primary
                            ? {
                                background: primaryBlueGradient,
                                borderColor: primaryBlueBorder,
                                color: '#ffffff',
                                boxShadow: `0 6px 20px -10px color-mix(in srgb, ${theme.accentHex} 80%, transparent)`
                              }
                            : {
                                background: `radial-gradient(circle at 92% 50%, color-mix(in srgb, ${tile.accent} ${isDark ? '15%' : '8%'}, transparent) 0%, transparent 66%), ${theme.cardSecondaryHex}`,
                                borderColor: `color-mix(in srgb, ${tile.accent} ${isDark ? '22%' : '18%'}, ${theme.cardBorderHex})`,
                                color: theme.textPrimary
                              }
                        }
                      >
                        <div className="min-w-0 flex flex-col justify-center">
                          <span className="font-mono text-[13.5px] xl:text-[14.5px] font-bold tabular-nums leading-none tracking-tight whitespace-nowrap">
                            {tile.label}
                          </span>
                          <span
                            className="text-[9px] xl:text-[9.5px] font-semibold uppercase tracking-wider leading-tight mt-1 truncate"
                            style={{
                              color: tile.primary ? 'rgba(255,255,255,0.9)' : theme.textSecondary
                            }}
                          >
                            {tile.sub}
                          </span>
                        </div>
                        <span
                          className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0"
                          style={
                            tile.primary
                              ? {
                                  backgroundColor: 'rgba(255,255,255,0.16)',
                                  borderColor: 'rgba(255,255,255,0.3)',
                                  color: '#ffffff'
                                }
                              : {
                                  backgroundColor: `color-mix(in srgb, ${tile.accent} ${isDark ? '14%' : '10%'}, transparent)`,
                                  borderColor: `color-mix(in srgb, ${tile.accent} ${isDark ? '32%' : '26%'}, transparent)`,
                                  color: resolveInk(tile.accent)
                                }
                          }
                        >
                          {tile.icon}
                        </span>
                      </button>
                    ))}
                  </div>
                </TiltCard>
              </div>
            </section>

            {/* 2. Flat Ratings Ledger Strip (hairline dividers, unboxed deltas) */}
            <section
              data-gm-enter
              aria-label="Your Ratings"
              className="rounded-2xl border grid grid-cols-2 sm:grid-cols-4 overflow-hidden shrink-0"
              style={{
                backgroundColor: theme.cardHex,
                borderColor: theme.cardBorderHex
              }}
            >
              {ratingCells.map((r, index) => (
                <div
                  key={r.label}
                  className={`px-4 py-2 sm:py-2.5 flex flex-col items-start justify-center gap-0.5 ${
                    index > 0 ? 'sm:border-l' : ''
                  } ${index >= 2 ? 'border-t sm:border-t-0' : ''} ${
                    index % 2 === 1 ? 'border-l' : ''
                  }`}
                  style={{ borderColor: theme.cardBorderHex }}
                >
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: theme.textSecondary }}
                  >
                    {r.label}
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span
                      className="font-mono text-lg font-semibold tabular-nums leading-tight"
                      style={{ color: theme.textPrimary }}
                    >
                      <CountUp value={r.val} />
                    </span>
                    {r.delta && (
                      <span
                        className="font-mono text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor: `color-mix(in srgb, #10b981 ${isDark ? '18%' : '12%'}, transparent)`,
                          color: resolveInk('#10b981')
                        }}
                      >
                        {r.delta}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </section>

            {/* 3. Today's Guided Plan (Single surface with hairline row dividers — no nested boxes) */}
            <section
              data-gm-enter
              aria-label="Today's Guided Training Plan"
              className="rounded-2xl border overflow-hidden flex flex-col lg:flex-[1.15] lg:min-h-0"
              style={{
                backgroundColor: theme.cardHex,
                borderColor: theme.cardBorderHex
              }}
            >
              <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2
                  className="font-display text-sm sm:text-[15px] font-semibold tracking-tight truncate"
                  style={{ color: theme.textPrimary }}
                >
                  Today&apos;s Guided Plan
                </h2>
                <p
                  className="text-xs truncate mt-0.5"
                  style={{ color: theme.textSecondary }}
                >
                  Mistake drill · Daily tactic · Opening focus
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0 font-mono text-xs tabular-nums">
                <span
                  style={{
                    color:
                      guidedPlan.completedCount === guidedPlan.totalCount
                        ? 'var(--status-success-fg)'
                        : theme.textSecondary
                  }}
                >
                  {guidedPlan.completedCount} / {guidedPlan.totalCount} complete
                </span>
              </div>
            </div>

            <div
              className="h-[2px] w-full overflow-hidden"
              style={{ backgroundColor: theme.cardSecondaryHex }}
            >
              <div
                className="h-full transition-[width] duration-200"
                style={{
                  width: `${progressRatio}%`,
                  backgroundColor:
                    guidedPlan.completedCount === guidedPlan.totalCount
                      ? '#10b981'
                      : theme.accentHex
                }}
              />
            </div>

            <div className="divide-y flex-1 flex flex-col" style={{ borderColor: theme.cardBorderHex }}>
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

                const stepAccent =
                  step.id === 'mistakes' ? '#f43f5e' : step.id === 'daily_puzzle' ? '#38bdf8' : '#f59e0b';
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={handleStepClick}
                    className="gm-club-interactive group w-full min-h-[46px] lg:flex-1 px-4 py-2 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/[0.025]"
                    style={{ borderColor: theme.cardBorderHex }}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 font-mono text-xs font-bold"
                        style={
                          step.completed
                            ? {
                                backgroundColor: `color-mix(in srgb, #10b981 ${isDark ? '18%' : '12%'}, transparent)`,
                                borderColor: `color-mix(in srgb, #10b981 ${isDark ? '35%' : '28%'}, transparent)`,
                                color: resolveInk('#10b981')
                              }
                            : {
                                backgroundColor: `color-mix(in srgb, ${stepAccent} ${isDark ? '15%' : '10%'}, transparent)`,
                                borderColor: `color-mix(in srgb, ${stepAccent} ${isDark ? '32%' : '26%'}, transparent)`,
                                color: resolveInk(stepAccent)
                              }
                        }
                      >
                        {step.completed ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0 min-w-0">
                          <span
                            className="font-display text-[13px] sm:text-sm font-semibold truncate"
                            style={{ color: theme.textPrimary }}
                          >
                            {step.title}
                          </span>
                          <span
                            className="text-[11px] font-mono tabular-nums shrink-0 hidden sm:inline"
                            style={{
                              color: step.completed
                                ? 'var(--status-success-fg)'
                                : theme.textMutedHex
                            }}
                          >
                            · {step.badgeText}
                          </span>
                        </div>
                        <p
                          className="text-xs truncate mt-0.5"
                          style={{ color: theme.textSecondary }}
                        >
                          {step.subtitle}
                        </p>
                      </div>
                    </div>

                    <span
                      className="text-xs font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap gm-club-interactive group-hover:translate-x-0.5"
                      style={{
                        color: step.completed ? theme.textSecondary : theme.accentHex
                      }}
                    >
                      <span>{step.ctaLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Recent Games Ledger (editorial hairline rows, unboxed outcome text) */}
          <section
            data-gm-enter
            aria-label="Recent Games"
            className="rounded-2xl border overflow-hidden flex flex-col lg:flex-1"
            style={{
              backgroundColor: theme.cardHex,
              borderColor: theme.cardBorderHex
            }}
          >
            <div
              className="px-4 sm:px-5 py-2.5 border-b flex items-center justify-between gap-2"
              style={{ borderColor: theme.cardBorderHex }}
            >
              <div className="flex items-center gap-2">
                <History
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: resolveInk(theme.accentHex) }}
                />
                <h2
                  className="font-display text-sm sm:text-[15px] font-semibold tracking-tight"
                  style={{ color: theme.textPrimary }}
                >
                  Recent Games
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onOpenAnalyzeSection('overview')}
                className="text-xs font-medium hover:underline cursor-pointer whitespace-nowrap inline-flex items-center gap-0.5"
                style={{ color: theme.accentHex }}
              >
                <span>Archive ({matches.length})</span>
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>

            {recentMatches.length === 0 ? (
              <div
                className="flex-1 py-8 px-4 flex items-center justify-center text-center text-xs"
                style={{ color: theme.textSecondary }}
              >
                No games played yet. Choose a time control above to start your first match.
              </div>
            ) : (
              <div className="divide-y flex-1 flex flex-col" style={{ borderColor: theme.cardBorderHex }}>
                {recentMatches.map(game => {
                  const isWin =
                    (game.result === '1-0' && game.playerColor === 'w') ||
                    (game.result === '0-1' && game.playerColor === 'b');
                  const isDraw = game.result === '1/2-1/2';
                  const resultAccent = isWin ? '#10b981' : isDraw ? '#f59e0b' : '#f43f5e';
                  const resultLabel = isDraw ? '½–½' : game.result;
                  return (
                    <div
                      key={game.id}
                      className="gm-club-interactive min-h-[46px] lg:flex-1 px-4 sm:px-5 py-2 flex items-center justify-between gap-3 text-xs hover:bg-white/[0.02]"
                      style={{ borderColor: theme.cardBorderHex }}
                    >
                      <div className="min-w-0 flex-1 flex items-baseline gap-x-2 gap-y-0">
                        <span
                          className="font-semibold text-[13px] truncate"
                          style={{ color: theme.textPrimary }}
                        >
                          {game.opponentName}
                        </span>
                        <span
                          className="font-mono text-[11px] tabular-nums shrink-0"
                          style={{ color: theme.textMutedHex }}
                        >
                          · {game.opponentElo}
                        </span>
                        <span
                          className="hidden sm:inline font-mono text-[11px] truncate"
                          style={{ color: theme.textMutedHex }}
                        >
                          · {getVariantDisplayName(game.variant)}{' '}
                          {String(game.timeControl || '').replace(/(\d+)\+(\d+)/g, '$1 + $2')}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className="font-mono text-[11px] font-bold tabular-nums px-2 py-1 rounded-md border"
                          style={{
                            backgroundColor: `color-mix(in srgb, ${resultAccent} ${isDark ? '14%' : '10%'}, transparent)`,
                            borderColor: `color-mix(in srgb, ${resultAccent} ${isDark ? '34%' : '26%'}, transparent)`,
                            color: resolveInk(resultAccent)
                          }}
                        >
                          {resultLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => onReviewGame(game)}
                          className="gm-club-interactive min-h-[30px] px-3 rounded-lg border font-semibold text-xs inline-flex items-center justify-center gap-0.5 cursor-pointer whitespace-nowrap hover:opacity-90"
                          style={{
                            backgroundColor: `color-mix(in srgb, ${theme.accentHex} ${isDark ? '10%' : '7%'}, ${theme.cardSecondaryHex})`,
                            borderColor: `color-mix(in srgb, ${theme.accentHex} ${isDark ? '28%' : '22%'}, ${theme.cardBorderHex})`,
                            color: resolveInk(theme.accentHex)
                          }}
                        >
                          <span>Review</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Vertical Rail: Studio Modules (Always shown, individual tinted gradients & icon badges) */}
        <section
          data-gm-enter
          aria-label="Studio Tools"
          className="flex flex-col gap-2 lg:gap-1.5 min-w-0 lg:min-h-0"
        >
          <div className="min-h-[26px] w-full flex items-center justify-between px-1 py-0.5 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <Sparkles
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: resolveInk(theme.accentHex) }}
              />
              <span
                className="font-display text-[13px] font-bold tracking-tight whitespace-nowrap"
                style={{ color: theme.textPrimary }}
              >
                Studio Modules
              </span>
            </div>
            <span
              className="text-[10px] font-mono tabular-nums whitespace-nowrap"
              style={{ color: theme.textMutedHex }}
            >
              {bentoModules.length} tools
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:flex lg:flex-col gap-2.5 lg:gap-1 lg:flex-1 lg:min-h-0">
            {bentoModules.map(mod => (
              <button
                key={mod.title}
                type="button"
                onClick={mod.onClick}
                className="gm-club-interactive group min-h-[112px] lg:min-h-0 lg:flex-1 rounded-2xl lg:rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between lg:justify-start lg:gap-2.5 p-3.5 lg:px-2.5 lg:py-1 text-left cursor-pointer hover:-translate-y-[1px] active:translate-y-0"
                style={{
                  background: `radial-gradient(ellipse 96% 92% at 14% 12%, color-mix(in srgb, ${mod.accent} ${isDark ? '24%' : '13%'}, transparent) 0%, color-mix(in srgb, ${mod.accent} ${isDark ? '8%' : '4%'}, transparent) 46%, transparent 78%), linear-gradient(135deg, color-mix(in srgb, ${mod.accent} ${isDark ? '11%' : '6%'}, ${theme.cardHex}) 0%, ${theme.cardHex} 68%)`,
                  borderColor: `color-mix(in srgb, ${mod.accent} ${isDark ? '24%' : '20%'}, ${theme.cardBorderHex})`
                }}
              >
                <div className="flex items-center justify-between gap-2 w-full lg:w-auto lg:shrink-0">
                  <span
                    className="w-9 h-9 lg:w-7 lg:h-7 rounded-lg border flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${mod.accent} ${isDark ? '16%' : '11%'}, transparent)`,
                      borderColor: `color-mix(in srgb, ${mod.accent} ${isDark ? '34%' : '26%'}, transparent)`,
                      color: resolveInk(mod.accent)
                    }}
                  >
                    {mod.icon}
                  </span>
                  <ArrowUpRight
                    className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 gm-club-interactive shrink-0 lg:hidden"
                    style={{ color: resolveInk(mod.accent) }}
                  />
                </div>

                <div className="mt-3 lg:mt-0 flex flex-col gap-0.5 lg:gap-0 min-w-0 flex-1">
                  <span
                    className="font-display text-[12.5px] font-bold tracking-tight leading-snug lg:leading-tight truncate"
                    style={{ color: theme.textPrimary }}
                  >
                    {mod.title}
                  </span>
                  <span
                    className="text-[10.5px] leading-snug lg:leading-tight lg:truncate"
                    style={{ color: theme.textSecondary }}
                  >
                    {mod.subtitle}
                  </span>
                </div>

                <ArrowUpRight
                  className="hidden lg:block w-3.5 h-3.5 opacity-0 group-hover:opacity-100 gm-club-interactive shrink-0"
                  style={{ color: resolveInk(mod.accent) }}
                />
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
