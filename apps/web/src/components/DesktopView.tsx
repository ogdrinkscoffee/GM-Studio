import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  Home,
  Swords,
  Compass,
  Trophy,
  Brain,
  BarChart3,
  Settings,
  BatteryCharging,
  WifiOff,
  GraduationCap,
  Keyboard,
  Menu,
  X,
  BookOpen,
  AlertTriangle,
  BookMarked,
  Crown,
  Activity,
  Layers,
  Microscope,
  PenTool,
  Crosshair,
  Cpu,
  Users,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldAlert,
  MoreHorizontal,
  LogIn,
  ChevronRight
} from 'lucide-react';
import { COURSE_LIBRARY_COUNT } from '../engine/courseMeta';
import {
  AnalyzeSection,
  AppTab,
  AppViewProps,
  LearnSection,
  PlaySection,
  PuzzlesSection
} from './AppViewProps';
import { HomeView } from './HomeView';
import { HorizontalScrollRow } from './HorizontalScrollRow';
const PlayView = lazy(() => import('./PlayView').then(m => ({ default: m.PlayView })));
const VariantsView = lazy(() => import('./VariantsView').then(m => ({ default: m.VariantsView })));
const TournamentView = lazy(() => import('./TournamentView').then(m => ({ default: m.TournamentView })));
const EngineMatch = lazy(() => import('./EngineMatch').then(m => ({ default: m.EngineMatch })));
const PuzzlesView = lazy(() => import('./PuzzlesView').then(m => ({ default: m.PuzzlesView })));
const PuzzleBattleView = lazy(() => import('./PuzzleBattleView').then(m => ({ default: m.PuzzleBattleView })));
const VisionTrainer = lazy(() => import('./VisionTrainer').then(m => ({ default: m.VisionTrainer })));
const SoloChessView = lazy(() => import('./SoloChessView').then(m => ({ default: m.SoloChessView })));
const CoachView = lazy(() => import('./CoachView').then(m => ({ default: m.CoachView })));
const GuessTheMoveView = lazy(() => import('./GuessTheMoveView').then(m => ({ default: m.GuessTheMoveView })));
const OpeningTrainer = lazy(() => import('./OpeningTrainer').then(m => ({ default: m.OpeningTrainer })));
const TrapTrainer = lazy(() => import('./TrapTrainer').then(m => ({ default: m.TrapTrainer })));
const StudiesView = lazy(() => import('./StudiesView').then(m => ({ default: m.StudiesView })));
const EndgameDrills = lazy(() => import('./EndgameDrills').then(m => ({ default: m.EndgameDrills })));
const DashboardView = lazy(() => import('./DashboardView').then(m => ({ default: m.DashboardView })));
const BlunderBusterView = lazy(() => import('./BlunderBusterView').then(m => ({ default: m.BlunderBusterView })));
const Scouting360View = lazy(() => import('./Scouting360View').then(m => ({ default: m.Scouting360View })));
const GameReviewView = lazy(() => import('./GameReviewView').then(m => ({ default: m.GameReviewView })));
const BatchAnalyzerView = lazy(() => import('./BatchAnalyzerView').then(m => ({ default: m.BatchAnalyzerView })));
const AnalysisBoard = lazy(() => import('./AnalysisBoard').then(m => ({ default: m.AnalysisBoard })));
const PositionEditor = lazy(() => import('./PositionEditor').then(m => ({ default: m.PositionEditor })));
const CoursesView = lazy(() => import('./CoursesView').then(m => ({ default: m.CoursesView })));
const KeyboardShortcutsModal = lazy(() =>
  import('./KeyboardShortcutsModal').then(m => ({ default: m.KeyboardShortcutsModal }))
);
import { AchievementToast } from './Achievements';
const SettingsModal = lazy(() => import('./SettingsModal').then(m => ({ default: m.SettingsModal })));
const LegalModal = lazy(() => import('./LegalModal').then(m => ({ default: m.LegalModal })));
const AuthModal = lazy(() => import('./AuthModal').then(m => ({ default: m.AuthModal })));
import { AccountAvatar } from './GoogleAvatar';
import { CookieConsentBanner } from './CookieConsentBanner';
import { BrandLogo } from './BrandLogo';
import { useSpatialEntrance, useSpatialMotion } from '../hooks/useSpatialMotion';
import { useViewportInfo } from '../hooks/useViewportTier';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { MobileBottomSheet, MobileShellProvider, useMobileShell } from './MobileNativeUI';
import { ChessStudioSkeleton } from './ui/Skeleton';
import { GlobalSearch } from './GlobalSearch';
import { PWAInstallButton } from './PWAInstallButton';
import { AmbientWallpaper } from './ui/AmbientWallpaper';

const PRIMARY_NAV_ITEMS: { id: AppTab; label: string; icon: React.ReactNode }[] = [
  { id: 'home', label: 'Home', icon: <Home className="w-[18px] h-[18px] min-[1200px]:w-4 min-[1200px]:h-4 shrink-0" /> },
  { id: 'play', label: 'Play', icon: <Swords className="w-[18px] h-[18px] min-[1200px]:w-4 min-[1200px]:h-4 shrink-0" /> },
  { id: 'puzzles', label: 'Puzzles', icon: <Trophy className="w-[18px] h-[18px] min-[1200px]:w-4 min-[1200px]:h-4 shrink-0" /> },
  { id: 'learn', label: 'Learn', icon: <GraduationCap className="w-[18px] h-[18px] min-[1200px]:w-4 min-[1200px]:h-4 shrink-0" /> },
  { id: 'analyze', label: 'Analyze', icon: <BarChart3 className="w-[18px] h-[18px] min-[1200px]:w-4 min-[1200px]:h-4 shrink-0" /> },
  { id: 'courses', label: 'Courses', icon: <BookOpen className="w-[18px] h-[18px] min-[1200px]:w-4 min-[1200px]:h-4 shrink-0" /> }
];

export const DesktopView: React.FC<AppViewProps> = props => {
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);

  return (
    <MobileShellProvider
      openMoreSheet={() => setMoreSheetOpen(true)}
      navigateHome={() => props.onSelectNavTab('home')}
    >
      <DesktopViewInner
        {...props}
        moreSheetOpen={moreSheetOpen}
        setMoreSheetOpen={setMoreSheetOpen}
      />
    </MobileShellProvider>
  );
};

interface DesktopViewInnerProps extends AppViewProps {
  moreSheetOpen: boolean;
  setMoreSheetOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const DesktopViewInner: React.FC<DesktopViewInnerProps> = ({
  moreSheetOpen,
  setMoreSheetOpen,
  activeTab,
  onSelectTab,
  onSelectNavTab,
  playSection,
  onSelectPlaySection,
  puzzlesSection,
  onSelectPuzzlesSection,
  learnSection,
  onSelectLearnSection,
  analyzeSection,
  onSelectAnalyzeSection,
  activeVariant,
  activeCustomVariant,
  variantsSubTab,
  studioSeedConfig,
  onSelectVariantToPlay,
  onPlayCustomInArena,
  onEditVariantRules,
  quickPlayRequest,
  onQuickPlay,
  lastTournamentResult,
  initialPlayFenRequest,
  onPlayFromFen,
  selectedCourseBookId,
  onConsumeSelectedCourseBook,
  selectedReviewGame,
  recommendedPuzzleTheme,
  onStartRecommendedPuzzles,
  dailyPuzzleRequestKey,
  onOpenDailyPuzzle,
  dailyReviewQueueRequestKey,
  onOpenDailyReviewQueue,
  openingLineRequest,
  onPracticeOpeningLine,
  botChallengeRequest,
  onChallengeAdaptiveBot,
  onSelectCoach,
  profile,
  matches,
  currentAppTheme,
  isOnline,
  achievementStatuses,
  activeToast,
  onDismissToast,
  isSettingsOpen,
  settingsInitialTab,
  onOpenSettings,
  onCloseSettings,
  isShortcutsOpen,
  onOpenShortcuts,
  onCloseShortcuts,
  isLegalModalOpen,
  legalInitialTab,
  onOpenLegalModal,
  onCloseLegalModal,
  authUser,
  publicProfile,
  isAuthModalOpen,
  authModalFocusDelete,
  onOpenAuthModal,
  onCloseAuthModal,
  onPublicProfileUpdated,
  onAuthFlowCompleted,
  onSignedOut,
  onAccountDeleted,
  cloudSyncStatus,
  onTriggerCloudSyncNow,
  cookieConsent,
  isCookieBannerOpen,
  onSelectCookieConsent,
  onCloseCookieBanner,
  onSaveGame,
  onUpdateMatch,
  onBatchImportGames,
  onRunGameReview,
  onImportGame,
  onUpdatePuzzleElo,
  onUpdateSettings,
  onToggleShortcutSetting,
  onUpdateProfile,
  onRestoreDataPayload,
  onResetLocalData,
  onGlobalHelpAction
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);
  const { immersiveBoardActive } = useMobileShell();
  const { isInstalled: isInsideInstalledApp } = usePWAInstall();
  const { isPhone } = useViewportInfo();
  const hideChromeForBoard = isPhone && immersiveBoardActive;
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('gm_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [analysisBoardFenRequest, setAnalysisBoardFenRequest] = useState<{ fen: string; key: number } | null>(null);
  const [analysisBoardPgnRequest, setAnalysisBoardPgnRequest] = useState<{ pgn: string; key: number } | null>(null);
  const [blunderFocusGameId, setBlunderFocusGameId] = useState<string | null>(null);

  useEffect(() => {
    if (analyzeSection !== 'blunders') {
      setBlunderFocusGameId(null);
    }
  }, [analyzeSection]);
  const motion = useSpatialMotion(Boolean(profile.settings.batterySaver));
  const shellEntranceRef = useSpatialEntrance<HTMLDivElement>({
    disabled: !motion,
    selector: '[data-gm-shell-enter]',
    stagger: 0.04,
    distance: 18
  });

  const toggleSidebarCollapsed = (next: boolean) => {
    setSidebarCollapsed(next);
    try {
      localStorage.setItem('gm_sidebar_collapsed', next ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  };

  const handleNavClick = (tab: AppTab) => {
    onSelectNavTab(tab);
    setDrawerOpen(false);
    setMoreSheetOpen(false);
  };

  const renderSubNav = <T extends string>(
    label: string,
    items: { id: T; label: string; icon: React.ReactNode }[],
    current: T,
    onChange: (id: T) => void
  ) => (
    <div
      className={`${hideChromeForBoard ? 'hidden min-[768px]:block' : ''} max-w-[1440px] mx-auto w-full px-3 min-[768px]:px-4 min-[1200px]:px-6 pt-1.5 pb-0 shrink-0 border-b`}
      style={{ borderColor: currentAppTheme.cardBorderHex }}
    >
      <HorizontalScrollRow
        as="nav"
        ariaLabel={label}
        activeKey={current}
        fadeColor={currentAppTheme.bgHex}
        className="w-full max-w-full gap-1"
      >
        {items.map(item => {
          const active = item.id === current;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onChange(item.id)}
              className="gm-club-interactive relative inline-flex items-center gap-1.5 px-3 py-2.5 min-h-[40px] sm:min-h-[38px] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border-b-2 -mb-px"
              style={
                active
                  ? {
                      color: currentAppTheme.textPrimary,
                      borderBottomColor: currentAppTheme.accentHex
                    }
                  : {
                      color: currentAppTheme.textSecondary,
                      borderBottomColor: 'transparent'
                    }
              }
            >
              <span style={{ color: active ? currentAppTheme.accentHex : currentAppTheme.textMutedHex }}>
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </HorizontalScrollRow>
    </div>
  );



  const SidebarContent = (
    <div className="flex flex-col h-full justify-between p-3.5 gap-4">
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: currentAppTheme.cardBorderHex }}>
          <button
            type="button"
            data-gm-shell-enter
            onClick={() => handleNavClick('home')}
            className="flex items-center gap-2.5 cursor-pointer group select-none text-left focus:outline-none min-w-0"
          >
            <BrandLogo size={32} roundedClassName="rounded-lg" className="shrink-0" />
            <div className="min-w-0 leading-none">
              <div className="font-display font-bold text-sm tracking-tight truncate" style={{ color: currentAppTheme.textPrimary }}>
                Grandmaster
              </div>
              <div className="font-mono text-[10px] font-medium tracking-[0.14em] uppercase mt-1" style={{ color: currentAppTheme.textMutedHex }}>
                Studio
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => toggleSidebarCollapsed(true)}
            aria-label="Collapse navigation sidebar to icon rail"
            title="Collapse sidebar to icon rail"
            className="gm-3d-btn-surface gm-3d-compact hidden min-[1200px]:inline-flex items-center justify-center p-1.5 rounded-lg border cursor-pointer transition hover:opacity-85 shrink-0"
            style={{
              backgroundColor: currentAppTheme.cardSecondaryHex,
              borderColor: currentAppTheme.cardBorderHex,
              color: currentAppTheme.textSecondary
            }}
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation menu"
            className="gm-3d-btn-surface gm-3d-compact min-[1200px]:hidden p-1.5 rounded-lg border cursor-pointer"
            style={{
              backgroundColor: currentAppTheme.cardSecondaryHex,
              borderColor: currentAppTheme.cardBorderHex,
              color: currentAppTheme.textSecondary
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div data-gm-shell-enter>
          <GlobalSearch
            fullWidth
            popoverPlacement="palette"
            matches={matches}
            onSelectGame={onRunGameReview}
            onSelectVariant={onSelectVariantToPlay}
            onSelectCustomVariant={onPlayCustomInArena}
            onExecuteHelpAction={target => {
              setDrawerOpen(false);
              onGlobalHelpAction(target);
            }}
          />
        </div>

        {/* 6 Core Pillars Vertical Navigation */}
        <nav className="flex flex-col gap-0.5" aria-label="Main navigation">
          {PRIMARY_NAV_ITEMS.map(item => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-gm-shell-enter
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleNavClick(item.id)}
                className="gm-club-interactive relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-semibold cursor-pointer text-left whitespace-nowrap border"
                style={{
                  backgroundColor: isActive ? currentAppTheme.cardSecondaryHex : 'transparent',
                  borderColor: isActive ? currentAppTheme.cardBorderHex : 'transparent',
                  color: isActive ? currentAppTheme.textPrimary : currentAppTheme.textSecondary
                }}
              >
                <span style={{ color: isActive ? currentAppTheme.accentHex : currentAppTheme.textMutedHex }}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Rail: Account, Android APK Button, Theme & Utility Controls */}
      <div className="flex flex-col gap-2.5 pt-3 border-t" style={{ borderColor: currentAppTheme.cardBorderHex }}>
        {(profile.settings.batterySaver || !isOnline) && (
          <div data-gm-shell-enter className="flex items-center gap-1.5">
            {profile.settings.batterySaver && (
              <span
                className="flex items-center gap-1 text-[10px] font-semibold px-2 py-2 rounded-xl border shrink-0"
                style={{ color: currentAppTheme.accentHex, borderColor: currentAppTheme.cardBorderHex }}
                title="Battery Saver"
              >
                <BatteryCharging className="w-3 h-3" />
                <span>Eco</span>
              </span>
            )}
            {!isOnline && (
              <span
                className="flex items-center gap-1 text-[10px] font-mono text-amber-500 px-2 py-2 rounded-xl border shrink-0"
                style={{ borderColor: currentAppTheme.cardBorderHex }}
                title="Offline"
              >
                <WifiOff className="w-3 h-3" />
              </span>
            )}
          </div>
        )}

        <div data-gm-shell-enter className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              onOpenAuthModal();
            }}
            className="group/sync flex-1 min-w-0 min-h-[38px] flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border font-bold text-xs transition hover:opacity-90 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: authUser ? `${currentAppTheme.accentHex}16` : currentAppTheme.cardSecondaryHex,
              borderColor: authUser ? `${currentAppTheme.accentHex}55` : currentAppTheme.cardBorderHex,
              color: currentAppTheme.textPrimary
            }}
            title={
              authUser
                ? `${profile.username || publicProfile?.username || authUser.displayName || 'Account'} · ${
                    authUser.provider === 'firebase_google' ? 'Cloud Synced' : 'Offline Ready'
                  }`
                : 'Sign In'
            }
          >
            {authUser ? (
              <>
                <AccountAvatar
                  name={profile.username || publicProfile?.username || authUser.displayName}
                  email={authUser.email}
                  size={20}
                />
                <span className="truncate text-[11px]">
                  {profile.username || publicProfile?.username || authUser.displayName || 'Account'}
                </span>
              </>
            ) : (
              <>
                <LogIn className="w-3.5 h-3.5 shrink-0" style={{ color: currentAppTheme.accentHex }} />
                <span>Sign In</span>
              </>
            )}
          </button>

          {!isInsideInstalledApp && <PWAInstallButton variant="compact" />}
        </div>

          <div data-gm-shell-enter className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                onOpenShortcuts();
              }}
              aria-label="Keyboard shortcuts"
              className="gm-3d-btn-surface gm-3d-compact inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-bold transition hover:opacity-80 cursor-pointer"
              style={{
                backgroundColor: currentAppTheme.cardSecondaryHex,
                borderColor: currentAppTheme.cardBorderHex,
                color: currentAppTheme.textPrimary
              }}
              title="Keyboard Shortcuts (?)"
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span>Keys</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                onOpenSettings(undefined);
              }}
              aria-label="Open Studio Settings"
              className="gm-3d-btn-surface gm-3d-compact inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-bold transition hover:opacity-80 cursor-pointer"
              style={{
                backgroundColor: currentAppTheme.cardSecondaryHex,
                borderColor: currentAppTheme.cardBorderHex,
                color: currentAppTheme.textPrimary
              }}
              title="Studio Settings (,)"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
          </div>
        </div>
    </div>
  );

  const reviewTarget = selectedReviewGame ?? matches[0] ?? null;

  const isLockedPlayViewport =
    activeTab === 'play' && (playSection === 'arena' || playSection === 'local_2p');

  return (
    <div
      ref={shellEntranceRef}
      data-battery-saver={profile.settings.batterySaver ? 'true' : 'false'}
      className="relative isolate min-h-[100dvh] min-[768px]:h-[100dvh] flex overflow-x-hidden min-[768px]:overflow-hidden"
      style={{ color: 'var(--gm-text)' }}
    >
      <a href="#main-content" className="skip-to-content">
        Skip to main content
      </a>
      <AmbientWallpaper />

      {/* Desktop Left Navigation Sidebar (>=1200px): open by default, collapses to 72px icon rail */}
      {!sidebarCollapsed ? (
        <aside
          aria-label="Desktop Navigation Sidebar"
          className="hidden min-[1200px]:flex min-[1200px]:flex-col w-56 xl:w-60 shrink-0 h-full min-h-0 overflow-y-auto scrollbar-none border-r z-30"
          style={{
            backgroundColor: currentAppTheme.cardHex,
            borderColor: currentAppTheme.cardBorderHex
          }}
        >
          {SidebarContent}
        </aside>
      ) : (
        <aside
          aria-label="Desktop Collapsed Icon Rail"
          className="hidden min-[1200px]:flex flex-col items-center justify-between w-[72px] shrink-0 h-full min-h-0 overflow-y-auto scrollbar-none border-r z-30 py-3 px-1.5 select-none"
          style={{
            backgroundColor: currentAppTheme.cardHex,
            borderColor: currentAppTheme.cardBorderHex
          }}
        >
          <div className="flex flex-col items-center gap-2.5 w-full">
            <button
              type="button"
              onClick={() => handleNavClick('home')}
              title="Grandmaster Studio"
              aria-label="Grandmaster Studio Home"
              className="gm-lift p-1 rounded-xl cursor-pointer transition-transform hover:scale-105"
            >
              <BrandLogo size={36} roundedClassName="rounded-xl" />
            </button>

            <button
              type="button"
              onClick={() => toggleSidebarCollapsed(false)}
              aria-label="Expand navigation sidebar"
              title="Expand sidebar"
              className="w-full min-h-[34px] rounded-xl border flex items-center justify-center transition hover:opacity-85 cursor-pointer"
              style={{
                backgroundColor: currentAppTheme.cardSecondaryHex,
                borderColor: currentAppTheme.cardBorderHex,
                color: currentAppTheme.accentHex
              }}
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>

            <GlobalSearch
              iconOnly
              fullWidth
              popoverPlacement="palette"
              matches={matches}
              onSelectGame={onRunGameReview}
              onSelectVariant={onSelectVariantToPlay}
              onSelectCustomVariant={onPlayCustomInArena}
              onExecuteHelpAction={onGlobalHelpAction}
            />

            <nav className="flex flex-col gap-1 w-full" aria-label="Desktop primary navigation">
              {PRIMARY_NAV_ITEMS.map(item => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    title={item.label}
                    onClick={() => handleNavClick(item.id)}
                    className="gm-club-interactive relative w-full min-h-[48px] px-1 py-1.5 rounded-lg border flex flex-col items-center justify-center gap-1 text-[10px] font-semibold tracking-tight cursor-pointer"
                    style={{
                      backgroundColor: isActive ? currentAppTheme.cardSecondaryHex : 'transparent',
                      borderColor: isActive ? currentAppTheme.cardBorderHex : 'transparent',
                      color: isActive ? currentAppTheme.textPrimary : currentAppTheme.textSecondary
                    }}
                  >
                    <span style={{ color: isActive ? currentAppTheme.accentHex : currentAppTheme.textMutedHex }}>
                      {item.icon}
                    </span>
                    <span className="truncate max-w-full">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-col items-center gap-1.5 w-full pt-2.5 border-t" style={{ borderColor: currentAppTheme.cardBorderHex }}>
            <button
              type="button"
              onClick={() => onOpenAuthModal()}
              aria-label={authUser ? 'Account profile' : 'Sign in'}
              title={authUser ? (profile.username || publicProfile?.username || 'Account') : 'Sign In'}
              className="group/sync w-full min-h-[38px] px-1.5 rounded-xl border flex items-center justify-center gap-1.5 transition hover:opacity-85 cursor-pointer"
              style={{
                backgroundColor: authUser ? `${currentAppTheme.accentHex}16` : currentAppTheme.cardSecondaryHex,
                borderColor: authUser ? `${currentAppTheme.accentHex}55` : currentAppTheme.cardBorderHex,
                color: currentAppTheme.accentHex
              }}
            >
              {authUser ? (
                <>
                  <AccountAvatar
                    name={profile.username || publicProfile?.username || authUser.displayName}
                    email={authUser.email}
                    size={22}
                  />
                </>
              ) : (
                <LogIn className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onOpenSettings(undefined)}
              aria-label="Open Studio Settings"
              title="Studio Settings (,)"
              className="w-full min-h-[36px] rounded-xl border flex items-center justify-center transition hover:opacity-85 cursor-pointer"
              style={{
                backgroundColor: currentAppTheme.cardSecondaryHex,
                borderColor: currentAppTheme.cardBorderHex,
                color: currentAppTheme.textPrimary
              }}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </aside>
      )}

      {/* Tablet Compact Left Navigation Rail (768px–1199px) */}
      <aside
        aria-label="Tablet Navigation Rail"
        className="hidden min-[768px]:flex min-[1200px]:hidden flex-col items-center justify-between w-[72px] shrink-0 h-full min-h-0 overflow-y-auto scrollbar-none border-r z-30 py-3 px-1.5 select-none"
        style={{
          backgroundColor: currentAppTheme.cardHex,
          borderColor: currentAppTheme.cardBorderHex
        }}
      >
        <div className="flex flex-col items-center gap-3 w-full">
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            title="Grandmaster Studio"
            aria-label="Grandmaster Studio Home"
            className="gm-lift p-1 rounded-xl cursor-pointer transition-transform hover:scale-105"
          >
            <BrandLogo size={38} roundedClassName="rounded-xl" />
          </button>

          <GlobalSearch
            iconOnly
            fullWidth
            popoverPlacement="palette"
            matches={matches}
            onSelectGame={onRunGameReview}
            onSelectVariant={onSelectVariantToPlay}
            onSelectCustomVariant={onPlayCustomInArena}
            onExecuteHelpAction={onGlobalHelpAction}
          />

          <nav className="flex flex-col gap-1 w-full" aria-label="Tablet primary navigation">
            {PRIMARY_NAV_ITEMS.map(item => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleNavClick(item.id)}
                  className="gm-club-interactive relative w-full min-h-[52px] px-1 py-1.5 rounded-lg border flex flex-col items-center justify-center gap-1 text-[10px] font-semibold tracking-tight cursor-pointer"
                  style={{
                    backgroundColor: isActive ? currentAppTheme.cardSecondaryHex : 'transparent',
                    borderColor: isActive ? currentAppTheme.cardBorderHex : 'transparent',
                    color: isActive ? currentAppTheme.textPrimary : currentAppTheme.textSecondary
                  }}
                >
                  <span style={{ color: isActive ? currentAppTheme.accentHex : currentAppTheme.textMutedHex }}>
                    {item.icon}
                  </span>
                  <span className="truncate max-w-full">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-1.5 w-full pt-2.5 border-t" style={{ borderColor: currentAppTheme.cardBorderHex }}>
          <button
            type="button"
            onClick={() => onOpenAuthModal()}
            aria-label={authUser ? 'Account profile' : 'Sign in'}
            title={authUser ? (profile.username || publicProfile?.username || 'Account') : 'Sign In'}
            className="group/sync w-full min-h-[40px] px-1.5 rounded-xl border flex items-center justify-center gap-1.5 transition hover:opacity-85 cursor-pointer"
            style={{
              backgroundColor: authUser ? `${currentAppTheme.accentHex}16` : currentAppTheme.cardSecondaryHex,
              borderColor: authUser ? `${currentAppTheme.accentHex}55` : currentAppTheme.cardBorderHex,
              color: currentAppTheme.accentHex
            }}
          >
            {authUser ? (
              <>
                <AccountAvatar
                  name={profile.username || publicProfile?.username || authUser.displayName}
                  email={authUser.email}
                  size={22}
                />
              </>
            ) : (
              <LogIn className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenSettings(undefined)}
            aria-label="Open Studio Settings"
            title="Studio Settings (,)"
            className="w-full min-h-[38px] rounded-xl border flex items-center justify-center transition hover:opacity-85 cursor-pointer"
            style={{
              backgroundColor: currentAppTheme.cardSecondaryHex,
              borderColor: currentAppTheme.cardBorderHex,
              color: currentAppTheme.textPrimary
            }}
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open full studio menu"
            title="Studio Menu"
            className="w-full min-h-[38px] rounded-xl border flex items-center justify-center gap-1 text-[10px] font-bold transition hover:opacity-85 cursor-pointer"
            style={{
              backgroundColor: currentAppTheme.cardSecondaryHex,
              borderColor: currentAppTheme.cardBorderHex,
              color: currentAppTheme.textSecondary
            }}
          >
            <Menu className="w-4 h-4" style={{ color: currentAppTheme.accentHex }} />
          </button>
        </div>
      </aside>

      {/* Tablet Slide-Over Drawer (<1200px) */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Studio Navigation Menu"
          className="fixed inset-0 z-50 min-[1200px]:hidden bg-black/65 backdrop-blur-xs flex"
          onMouseDown={e => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside
            className="w-64 max-w-[82vw] h-full border-r shadow-2xl"
            style={{
              backgroundColor: currentAppTheme.cardHex,
              borderColor: currentAppTheme.cardBorderHex
            }}
          >
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Right Content Shell — viewport-locked across all desktop/tablet modes */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col min-[768px]:h-[100dvh] min-[768px]:overflow-hidden">
        {/* Clean Phone Header (<768px, hidden during active 100dvh board workspaces) */}
        {!hideChromeForBoard && (
          <header
            className="min-[768px]:hidden flex items-center justify-between gap-2 px-3 py-2 border-b"
            style={{
              backgroundColor: currentAppTheme.cardHex,
              borderColor: currentAppTheme.cardBorderHex
            }}
          >
            <button
              type="button"
              onClick={() => handleNavClick('home')}
              className="flex items-center gap-2 min-w-0 cursor-pointer text-left"
            >
              <BrandLogo size={30} roundedClassName="rounded-lg" />
              <div className="min-w-0 leading-none">
                <div className="font-display font-bold text-sm tracking-tight truncate" style={{ color: currentAppTheme.textPrimary }}>
                  Grandmaster
                </div>
                <div className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] truncate mt-0.5" style={{ color: currentAppTheme.textMutedHex }}>
                  Studio
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <GlobalSearch
                iconOnly
                popoverPlacement="palette"
                matches={matches}
                onSelectGame={onRunGameReview}
                onSelectVariant={onSelectVariantToPlay}
                onSelectCustomVariant={onPlayCustomInArena}
                onExecuteHelpAction={onGlobalHelpAction}
              />

              <button
                type="button"
                onClick={() => onOpenAuthModal()}
                aria-label={authUser ? 'Account and profile settings' : 'Sign in'}
                className="min-h-[44px] px-2.5 rounded-xl border font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition hover:opacity-90 whitespace-nowrap shrink-0"
                style={
                  authUser
                    ? {
                        backgroundColor: `${currentAppTheme.accentHex}16`,
                        borderColor: `${currentAppTheme.accentHex}55`,
                        color: currentAppTheme.textPrimary
                      }
                    : {
                        backgroundColor: currentAppTheme.accentHex,
                        borderColor: currentAppTheme.accentHex,
                        color: currentAppTheme.accentTextHex
                      }
                }
              >
                {authUser ? (
                  <>
                    <AccountAvatar
                      name={profile.username || publicProfile?.username || authUser.displayName}
                      email={authUser.email}
                      size={22}
                    />
                    <span className="max-w-[84px] truncate">
                      {profile.username || publicProfile?.username || authUser.displayName || 'Profile'}
                    </span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-3.5 h-3.5 shrink-0" />
                    <span>Sign In</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onOpenSettings(undefined)}
                aria-label="Open Studio Settings"
                className="min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center cursor-pointer gm-club-interactive hover:opacity-85 shrink-0"
                style={{
                  backgroundColor: currentAppTheme.cardSecondaryHex,
                  borderColor: currentAppTheme.cardBorderHex,
                  color: currentAppTheme.textSecondary
                }}
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </header>
        )}

        {/* Main Workspace (outer window stays locked on desktop; each workspace owns internal scroll) */}
        <main
          id="main-content"
          tabIndex={-1}
          className={
            hideChromeForBoard
              ? 'flex-1 min-h-0 flex flex-col pb-0 min-[768px]:overflow-hidden focus:outline-none'
              : activeTab === 'home'
              ? 'flex-1 min-h-0 flex flex-col pb-0 min-[768px]:overflow-hidden focus:outline-none'
              : 'flex-1 min-h-0 flex flex-col pb-4 min-[768px]:pb-0 min-[768px]:overflow-hidden focus:outline-none'
          }
        >
          <div key={activeTab} className="gm-view-enter flex-1 min-h-0 flex flex-col">
          {activeTab === 'home' && (
            <div className="flex-1 min-h-0 overflow-y-auto">
              <HomeView
                profile={profile}
                matches={matches}
                authUser={authUser}
                publicProfile={publicProfile}
                onOpenAuthModal={onOpenAuthModal}
                onQuickPlay={onQuickPlay}
                onSelectTab={onSelectNavTab}
                onOpenPlaySection={section => {
                  onSelectPlaySection(section);
                  onSelectTab('play');
                }}
                onOpenPuzzlesSection={section => {
                  onSelectPuzzlesSection(section);
                  onSelectTab('puzzles');
                }}
                onOpenLearnSection={section => {
                  onSelectLearnSection(section);
                  onSelectTab('learn');
                }}
                onOpenAnalyzeSection={section => {
                  onSelectAnalyzeSection(section);
                  onSelectTab('analyze');
                }}
                onOpenDailyPuzzle={onOpenDailyPuzzle}
                onReviewGame={onRunGameReview}
                onPracticeOpeningLine={onPracticeOpeningLine}
                onChallengeAdaptiveBot={onChallengeAdaptiveBot}
              />
            </div>
          )}

          {activeTab === 'play' && (
            <div className={`flex-1 min-h-0 flex flex-col min-[768px]:overflow-hidden${isLockedPlayViewport ? '' : ''}`}>
              {renderSubNav<PlaySection>(
                'Play Hub Sections',
                [
                  { id: 'local_2p', label: 'Pass & Play', icon: <Users className="w-3.5 h-3.5" /> },
                  { id: 'arena', label: 'Bots & AI', icon: <Swords className="w-3.5 h-3.5" /> },
                  { id: 'variants', label: 'Variants', icon: <Compass className="w-3.5 h-3.5" /> },
                  { id: 'tournaments', label: 'Tournaments', icon: <Trophy className="w-3.5 h-3.5" /> },
                  { id: 'engines', label: 'Engines', icon: <Cpu className="w-3.5 h-3.5" /> }
                ],
                playSection,
                next => {
                  onSelectPlaySection(next);
                }
              )}

              <Suspense
                fallback={
                  <ChessStudioSkeleton
                    activeTab="play"
                    playSection={playSection}
                    showSubNav={false}
                  />
                }
              >
              {(playSection === 'arena' || playSection === 'local_2p') && (
                <PlayView
                  key={playSection}
                  initialOpponentMode={playSection === 'local_2p' ? 'local_2p' : 'ai'}
                  initialVariant={activeVariant}
                  customVariantConfig={activeCustomVariant}
                  settings={profile.settings}
                  playerRapidElo={profile.ratings.rapid}
                  recentGames={matches}
                  botChallengeRequest={botChallengeRequest}
                  quickPlayRequest={quickPlayRequest}
                  initialFenRequest={initialPlayFenRequest}
                  authUser={authUser}
                  publicProfile={publicProfile}
                  onOpenAuthModal={onOpenAuthModal}
                  onSaveGame={onSaveGame}
                  onRunGameReview={onRunGameReview}
                  onUpdateSettings={onUpdateSettings}
                  onEditVariantRules={onEditVariantRules}
                />
              )}

              {playSection === 'variants' && (
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <VariantsView
                    initialSubTab={variantsSubTab}
                    initialCustomConfig={studioSeedConfig}
                    onSelectVariant={onSelectVariantToPlay}
                    onPlayCustomInArena={onPlayCustomInArena}
                  />
                </div>
              )}

              {playSection === 'tournaments' && (
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3">
                    <TournamentView
                      username={profile.username}
                      userRapidElo={profile.ratings.rapid}
                      lastFinishedTournamentResult={lastTournamentResult}
                      onStartRoundMatch={req => {
                        onQuickPlay(req);
                        onSelectPlaySection('arena');
                      }}
                    />
                  </div>
                </div>
              )}

              {playSection === 'engines' && (
                <div className="flex-1 min-h-0 flex flex-col min-[768px]:overflow-y-auto">
                  <EngineMatch />
                </div>
              )}
              </Suspense>
            </div>
          )}

          {activeTab === 'puzzles' && (
            <div className="flex-1 min-h-0 flex flex-col min-[768px]:overflow-hidden">
              {renderSubNav<PuzzlesSection>(
                'Puzzles Hub Sections',
                [
                  { id: 'tactics', label: 'Tactics & Rush', icon: <Trophy className="w-3.5 h-3.5" /> },
                  { id: 'battle', label: 'Puzzle Battle', icon: <Swords className="w-3.5 h-3.5" /> },
                  { id: 'vision', label: 'Vision & Blindfold', icon: <Crosshair className="w-3.5 h-3.5" /> },
                  { id: 'solo', label: 'Solo Chess', icon: <Crown className="w-3.5 h-3.5" /> }
                ],
                puzzlesSection,
                onSelectPuzzlesSection
              )}

              <Suspense
                fallback={
                  <ChessStudioSkeleton
                    activeTab="puzzles"
                    puzzlesSection={puzzlesSection}
                    showSubNav={false}
                  />
                }
              >
              {puzzlesSection === 'tactics' && (
                <div className="flex-1 min-h-0 flex flex-col min-[768px]:overflow-y-auto">
                  <PuzzlesView
                    userPuzzleElo={profile.ratings.puzzles}
                    userPuzzleRd={profile.stats.puzzleRd}
                    userPuzzleVolatility={profile.stats.puzzleVolatility}
                    initialTheme={recommendedPuzzleTheme}
                    initialDailyRequestKey={dailyPuzzleRequestKey}
                    initialReviewRequestKey={dailyReviewQueueRequestKey}
                    matches={matches}
                    onRatingChange={onUpdatePuzzleElo}
                    onReviewGameById={gameId => {
                      const target = matches.find(m => m.id === gameId);
                      if (target) onRunGameReview(target);
                    }}
                    onAnalyzeInAnalysisBoard={(fen, pgn) => {
                      setAnalysisBoardFenRequest(prev => ({ fen, key: (prev?.key ?? 0) + 1 }));
                      setAnalysisBoardPgnRequest(prev => ({ pgn, key: (prev?.key ?? 0) + 1 }));
                      onSelectAnalyzeSection('board');
                      onSelectTab('analyze');
                    }}
                  />
                </div>
              )}

              {puzzlesSection === 'battle' && (
                <div className="flex-1 min-h-0 flex flex-col min-[768px]:overflow-y-auto">
                  <PuzzleBattleView
                    userPuzzleElo={profile.ratings.puzzles}
                    onRatingChange={onUpdatePuzzleElo}
                  />
                </div>
              )}

              {puzzlesSection === 'vision' && (
                <div className="flex-1 min-h-0 flex flex-col overflow-y-auto lg:overflow-hidden">
                  <div className="w-full flex-1 min-h-0 flex flex-col max-w-7xl mx-auto px-3 sm:px-6 py-3">
                    <VisionTrainer />
                  </div>
                </div>
              )}

              {puzzlesSection === 'solo' && (
                <div className="flex-1 min-h-0 flex flex-col min-[768px]:overflow-hidden">
                  <SoloChessView />
                </div>
              )}
              </Suspense>
            </div>
          )}

          {activeTab === 'learn' && (
            <div className="flex-1 min-h-0 flex flex-col min-[768px]:overflow-hidden">
              {renderSubNav<LearnSection>(
                'Learn Hub Sections',
                [
                  { id: 'coaches', label: 'Coaches', icon: <Brain className="w-3.5 h-3.5" /> },
                  { id: 'guess_gm', label: 'Guess GM', icon: <Crown className="w-3.5 h-3.5" /> },
                  { id: 'openings', label: 'Openings', icon: <BookOpen className="w-3.5 h-3.5" /> },
                  { id: 'traps', label: 'Traps', icon: <AlertTriangle className="w-3.5 h-3.5" /> },
                  { id: 'studies', label: 'Studies', icon: <BookMarked className="w-3.5 h-3.5" /> },
                  { id: 'endgames', label: 'Endgames', icon: <GraduationCap className="w-3.5 h-3.5" /> }
                ],
                learnSection,
                onSelectLearnSection
              )}

              <Suspense
                fallback={
                  <ChessStudioSkeleton
                    activeTab="learn"
                    learnSection={learnSection}
                    showSubNav={false}
                  />
                }
              >
              {learnSection === 'coaches' && (
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <CoachView
                    profile={profile}
                    recentGames={matches}
                    onStartRecommendedPuzzles={onStartRecommendedPuzzles}
                    onChallengeAdaptiveBot={onChallengeAdaptiveBot}
                    onSelectCoach={onSelectCoach}
                  />
                </div>
              )}

              {learnSection === 'guess_gm' && (
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3">
                    <GuessTheMoveView />
                  </div>
                </div>
              )}

              {learnSection === 'openings' && (
                <div className="flex-1 min-h-0 flex flex-col overflow-y-auto min-[768px]:overflow-hidden">
                  <div className="w-full flex-1 min-h-0 flex flex-col max-w-7xl mx-auto px-3 sm:px-6 py-3">
                    <OpeningTrainer initialLineRequest={openingLineRequest} />
                  </div>
                </div>
              )}

              {learnSection === 'traps' && (
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3">
                    <TrapTrainer />
                  </div>
                </div>
              )}

              {learnSection === 'studies' && (
                <div className="flex-1 min-h-0 flex flex-col overflow-y-auto lg:overflow-hidden">
                  <div className="w-full flex-1 min-h-0 flex flex-col max-w-7xl mx-auto px-3 sm:px-6 py-3">
                    <StudiesView />
                  </div>
                </div>
              )}

              {learnSection === 'endgames' && (
                <div className="flex-1 min-h-0 flex flex-col overflow-y-auto min-[768px]:overflow-hidden">
                  <div className="w-full flex-1 min-h-0 flex flex-col max-w-7xl mx-auto px-3 sm:px-6 py-3">
                    <EndgameDrills />
                  </div>
                </div>
              )}
              </Suspense>
            </div>
          )}

          {activeTab === 'analyze' && (
            <div className="flex-1 min-h-0 flex flex-col min-[768px]:overflow-hidden">
              {renderSubNav<AnalyzeSection>(
                'Analyze Hub Sections',
                [
                  { id: 'overview', label: 'Overview', icon: <BarChart3 className="w-3.5 h-3.5" /> },
                  { id: 'blunders', label: 'Blunder Buster', icon: <ShieldAlert className="w-3.5 h-3.5" /> },
                  { id: 'scouting', label: 'Scouting', icon: <Activity className="w-3.5 h-3.5" /> },
                  { id: 'review', label: 'Review', icon: <Microscope className="w-3.5 h-3.5" /> },
                  { id: 'batch', label: 'Batch Audit', icon: <Layers className="w-3.5 h-3.5" /> },
                  { id: 'board', label: 'Analysis', icon: <Compass className="w-3.5 h-3.5" /> },
                  { id: 'editor', label: 'Position Editor', icon: <PenTool className="w-3.5 h-3.5" /> }
                ],
                analyzeSection,
                onSelectAnalyzeSection
              )}

              <Suspense
                fallback={
                  <ChessStudioSkeleton
                    activeTab="analyze"
                    analyzeSection={analyzeSection}
                    showSubNav={false}
                  />
                }
              >
              {analyzeSection === 'overview' && (
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <DashboardView
                    profile={profile}
                    matches={matches}
                    onReviewGame={onRunGameReview}
                    onUpdateMatch={onUpdateMatch}
                    onPlayNewGame={() => {
                      onSelectPlaySection('arena');
                      onSelectTab('play');
                    }}
                    onImportGame={onImportGame}
                    onOpenPuzzles={() => {
                      onSelectPuzzlesSection('tactics');
                      onSelectTab('puzzles');
                    }}
                    onOpenDailyPuzzle={onOpenDailyPuzzle}
                    onOpenVisionTrainer={() => {
                      onSelectPuzzlesSection('vision');
                      onSelectTab('puzzles');
                    }}
                    achievements={achievementStatuses}
                  />
                </div>
              )}

              {analyzeSection === 'blunders' && (
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <BlunderBusterView
                    matches={matches}
                    focusGameId={blunderFocusGameId}
                    onClearFocusGame={() => setBlunderFocusGameId(null)}
                    onUpdateMatch={onUpdateMatch}
                    onOpenDailyReviewQueue={onOpenDailyReviewQueue}
                  />
                </div>
              )}

              {analyzeSection === 'scouting' && (
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3">
                    <Scouting360View
                      profile={profile}
                      matches={matches}
                      onUpdateMatch={onUpdateMatch}
                      onOpenEndgames={() => {
                        onSelectLearnSection('endgames');
                        onSelectTab('learn');
                      }}
                      onOpenOpenings={() => {
                        onSelectLearnSection('openings');
                        onSelectTab('learn');
                      }}
                      onOpenPuzzles={themeName => onStartRecommendedPuzzles(themeName ?? 'fork')}
                    />
                  </div>
                </div>
              )}

              {analyzeSection === 'review' && reviewTarget && (
                <div className="flex-1 min-h-0 flex flex-col overflow-y-auto min-[768px]:overflow-hidden">
                  <GameReviewView
                    game={reviewTarget}
                    playerElo={profile.ratings.rapid}
                    onBack={() => onSelectAnalyzeSection('overview')}
                    onPracticeOpeningLine={onPracticeOpeningLine}
                    onUpdateMatch={onUpdateMatch}
                    onOpenBlunderBuster={gameId => {
                      setBlunderFocusGameId(gameId ?? null);
                      onSelectAnalyzeSection('blunders');
                    }}
                  />
                </div>
              )}

              {analyzeSection === 'batch' && (
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3">
                    <BatchAnalyzerView
                      matches={matches}
                      onUpdateMatch={onUpdateMatch}
                      onImportAnalyzedGames={onBatchImportGames}
                      onReviewGame={onRunGameReview}
                      onOpenBlunderBuster={() => {
                        setBlunderFocusGameId(null);
                        onSelectAnalyzeSection('blunders');
                      }}
                    />
                  </div>
                </div>
              )}

              {analyzeSection === 'board' && (
                <div className="flex-1 min-h-0 flex flex-col overflow-y-auto min-[768px]:overflow-hidden">
                  <div className="w-full flex-1 min-h-0 flex flex-col max-w-7xl mx-auto px-0 sm:px-6 py-0 sm:py-3">
                    <AnalysisBoard
                      initialFenRequest={analysisBoardFenRequest}
                      initialPgnRequest={analysisBoardPgnRequest}
                      onPlayFromFen={onPlayFromFen}
                      matches={matches}
                    />
                  </div>
                </div>
              )}

              {analyzeSection === 'editor' && (
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3">
                    <PositionEditor
                      onAnalyzeFen={fen => {
                        setAnalysisBoardFenRequest(prev => ({ fen, key: (prev?.key ?? 0) + 1 }));
                        onSelectAnalyzeSection('board');
                      }}
                      onPlayFromFen={onPlayFromFen}
                    />
                  </div>
                </div>
              )}
              </Suspense>
            </div>
          )}

          {activeTab === 'courses' && (
            <div className="flex-1 min-h-0 overflow-y-auto">
              <Suspense fallback={<ChessStudioSkeleton activeTab="courses" showSubNav={false} />}>
                <CoursesView
                  initialBookId={selectedCourseBookId}
                  onConsumeInitialBook={onConsumeSelectedCourseBook}
                />
              </Suspense>
            </div>
          )}
          </div>
        </main>

      </div>

      {/* Fixed Phone 5-Tab Bottom Navigation Bar (<768px; hidden during active 100dvh board workspaces) */}
      {!hideChromeForBoard && (
        <nav
          aria-label="Mobile Bottom Navigation"
          className="min-[768px]:hidden fixed bottom-0 inset-x-0 z-30 min-h-[64px] pb-[env(safe-area-inset-bottom,0px)] backdrop-blur-md grid grid-cols-5 items-center border-t"
          style={{
            backgroundColor: 'var(--gm-header)',
            borderColor: currentAppTheme.cardBorderHex
          }}
        >
          {[
            { id: 'home' as const, label: 'Home', icon: <Home className="w-[18px] h-[18px] shrink-0" /> },
            { id: 'play' as const, label: 'Play', icon: <Swords className="w-[18px] h-[18px] shrink-0" /> },
            { id: 'puzzles' as const, label: 'Puzzles', icon: <Trophy className="w-[18px] h-[18px] shrink-0" /> },
            { id: 'learn' as const, label: 'Learn', icon: <GraduationCap className="w-[18px] h-[18px] shrink-0" /> }
          ].map(item => {
            const isActive = !moreSheetOpen && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleNavClick(item.id)}
                className="gm-club-interactive relative min-h-[56px] h-full px-1 py-1.5 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold tracking-tight whitespace-nowrap cursor-pointer border-t-2 -mt-px"
                style={{
                  color: isActive ? currentAppTheme.textPrimary : currentAppTheme.textMutedHex,
                  borderTopColor: isActive ? currentAppTheme.accentHex : 'transparent'
                }}
              >
                <span style={{ color: isActive ? currentAppTheme.accentHex : currentAppTheme.textMutedHex }}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            aria-expanded={moreSheetOpen}
            onClick={() => setMoreSheetOpen(true)}
            className="gm-club-interactive relative min-h-[56px] h-full px-1 py-1.5 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold tracking-tight whitespace-nowrap cursor-pointer border-t-2 -mt-px"
            style={{
              color:
                moreSheetOpen || activeTab === 'analyze' || activeTab === 'courses'
                  ? currentAppTheme.textPrimary
                  : currentAppTheme.textMutedHex,
              borderTopColor:
                moreSheetOpen || activeTab === 'analyze' || activeTab === 'courses'
                  ? currentAppTheme.accentHex
                  : 'transparent'
            }}
          >
            <span
              style={{
                color:
                  moreSheetOpen || activeTab === 'analyze' || activeTab === 'courses'
                    ? currentAppTheme.accentHex
                    : currentAppTheme.textMutedHex
              }}
            >
              <MoreHorizontal className="w-[18px] h-[18px] shrink-0" />
            </span>
            <span>More</span>
          </button>
        </nav>
      )}

      {/* Mobile "More" Hub Sheet: Full-Width Account Identity Card + 3 Grouped Vertical Lists */}
      <MobileBottomSheet
        open={moreSheetOpen}
        onClose={() => setMoreSheetOpen(false)}
        hideHeader
        ariaLabel="Studio navigation and tools"
      >
        <div className="space-y-4">
          {/* Full-Width Account Identity Card (zero username truncation) */}
          <div
            className="rounded-2xl p-4 flex flex-col gap-3"
            style={{
              backgroundColor: currentAppTheme.cardHex,
              color: currentAppTheme.textPrimary
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {authUser ? (
                  <AccountAvatar
                    name={profile.username || publicProfile?.username || authUser.displayName}
                    email={authUser.email}
                    size={42}
                  />
                ) : (
                  <div
                    className="w-[42px] h-[42px] rounded-full flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: currentAppTheme.accentTintHex || currentAppTheme.cardSecondaryHex,
                      color: currentAppTheme.accentHex
                    }}
                  >
                    <Crown className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-display font-extrabold text-sm leading-tight">
                      {profile.username || publicProfile?.username || authUser?.displayName || 'Grandmaster'}
                    </span>
                    {profile.title && (
                      <span
                        className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor: currentAppTheme.accentTintHex || currentAppTheme.cardSecondaryHex,
                          color: currentAppTheme.accentHex
                        }}
                      >
                        {profile.title}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-[11px]" style={{ color: currentAppTheme.textSecondary }}>
                    <span className="font-mono font-semibold tabular-nums">
                      Rapid {profile.ratings?.rapid ?? 1450}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMoreSheetOpen(false);
                  onOpenAuthModal();
                }}
                className="min-h-[44px] px-3.5 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform cursor-pointer"
                style={{
                  backgroundColor: authUser ? (currentAppTheme.accentTintHex || currentAppTheme.cardSecondaryHex) : currentAppTheme.accentHex,
                  color: authUser ? currentAppTheme.textPrimary : currentAppTheme.accentTextHex
                }}
              >
                {!authUser && <LogIn className="w-3.5 h-3.5 shrink-0" />}
                <span>{authUser ? 'Account' : 'Sign In'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMoreSheetOpen(false);
                  onSelectNavTab('home');
                }}
                className="min-h-[44px] px-3 rounded-xl flex items-center justify-center gap-2 text-xs font-bold active:scale-[0.98] transition-transform cursor-pointer"
                style={{
                  backgroundColor: currentAppTheme.cardSecondaryHex,
                  color: currentAppTheme.textPrimary
                }}
              >
                <Home className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.accentHex }} />
                <span>Home Hub</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreSheetOpen(false);
                  onOpenSettings(undefined);
                }}
                className="min-h-[44px] px-3 rounded-xl flex items-center justify-center gap-2 text-xs font-bold active:scale-[0.98] transition-transform cursor-pointer"
                style={{
                  backgroundColor: currentAppTheme.cardSecondaryHex,
                  color: currentAppTheme.textPrimary
                }}
              >
                <Settings className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />
                <span>Settings</span>
              </button>
            </div>
          </div>

          {/* 3 Grouped Vertical Lists Covering All 17 Modules */}
          {[
            {
              group: 'Play & Compete',
              items: [
                {
                  label: 'Bots & AI',
                  sub: 'Calibrated characters, Coaches & Fairy Elo',
                  icon: <Swords className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectPlaySection('arena');
                    onSelectNavTab('play');
                  }
                },
                {
                  label: 'Variants',
                  sub: '76 variants & Custom 4×4–12×12 Studio',
                  icon: <Compass className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectPlaySection('variants');
                    onSelectTab('play');
                  }
                },
                {
                  label: 'Tournaments',
                  sub: 'Elo-calibrated Swiss & Arena events',
                  icon: <Trophy className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectPlaySection('tournaments');
                    onSelectTab('play');
                  }
                },
                {
                  label: 'Engines',
                  sub: 'Stockfish 19 vs Fairy-Stockfish arena',
                  icon: <Cpu className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectPlaySection('engines');
                    onSelectNavTab('play');
                  }
                }
              ]
            },
            {
              group: 'Train & Learn',
              items: [
                {
                  label: 'Puzzles',
                  sub: 'Stockfish-verified tactics & Glicko-2 rating',
                  icon: <Trophy className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectPuzzlesSection('tactics');
                    onSelectNavTab('puzzles');
                  }
                },
                {
                  label: 'Solo Chess',
                  sub: 'Capture-only puzzles · 2 captures per piece',
                  icon: <Crown className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectPuzzlesSection('solo');
                    onSelectNavTab('puzzles');
                  }
                },
                {
                  label: 'Learn & Coaches',
                  sub: 'Interactive sparring tutors & lessons',
                  icon: <GraduationCap className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectLearnSection('coaches');
                    onSelectNavTab('learn');
                  }
                },
                {
                  label: `Courses (${COURSE_LIBRARY_COUNT})`,
                  sub: 'Annotated master classics & spaced recall',
                  icon: <BookOpen className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => onSelectTab('courses')
                },
                {
                  label: 'Openings',
                  sub: 'ECO book trees & live explorer',
                  icon: <BookMarked className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectLearnSection('openings');
                    onSelectTab('learn');
                  }
                },
                {
                  label: 'Endgames',
                  sub: 'Engine-verified conversion drills',
                  icon: <GraduationCap className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectLearnSection('endgames');
                    onSelectTab('learn');
                  }
                }
              ]
            },
            {
              group: 'Analyze & Studio',
              items: [
                {
                  label: 'Stats & Archive',
                  sub: 'Rating progression & game history',
                  icon: <BarChart3 className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectAnalyzeSection('overview');
                    onSelectTab('analyze');
                  }
                },
                {
                  label: 'Game Review',
                  sub: 'Win% curve, Brilliant !! & move review',
                  icon: <Microscope className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectAnalyzeSection('review');
                    onSelectTab('analyze');
                  }
                },
                {
                  label: 'Analysis Board',
                  sub: 'MultiPV 3 arrows, telemetry & engine switcher',
                  icon: <Compass className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectAnalyzeSection('board');
                    onSelectTab('analyze');
                  }
                },
                {
                  label: 'Blunder Buster',
                  sub: 'Refute real mistakes from your games',
                  icon: <ShieldAlert className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectAnalyzeSection('blunders');
                    onSelectTab('analyze');
                  }
                },
                {
                  label: '360 Scouting',
                  sub: 'Phase accuracy, ECO & blunder telemetry',
                  icon: <Activity className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectAnalyzeSection('scouting');
                    onSelectTab('analyze');
                  }
                },
                {
                  label: 'Batch Audit',
                  sub: 'Sequential multi-game Stockfish review',
                  icon: <Layers className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectAnalyzeSection('batch');
                    onSelectTab('analyze');
                  }
                },
                {
                  label: 'Position Editor',
                  sub: 'FEN setup & instant engine probe',
                  icon: <PenTool className="w-4 h-4 shrink-0" style={{ color: currentAppTheme.textSecondary }} />,
                  action: () => {
                    onSelectAnalyzeSection('editor');
                    onSelectTab('analyze');
                  }
                }
              ]
            }
          ].map(section => (
            <section key={section.group} className="space-y-1.5">
              <div
                className="px-1 text-[11px] font-bold uppercase tracking-wider"
                style={{ color: currentAppTheme.textMutedHex }}
              >
                {section.group}
              </div>
              <div
                className="rounded-2xl overflow-hidden divide-y"
                style={{
                  backgroundColor: currentAppTheme.cardHex
                }}
              >
                {section.items.map(item => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      setMoreSheetOpen(false);
                      item.action();
                    }}
                    className="w-full min-h-[50px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left active:opacity-80 transition cursor-pointer"
                    style={{
                      borderColor: currentAppTheme.cardBorderHex,
                      color: currentAppTheme.textPrimary
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: currentAppTheme.cardSecondaryHex }}
                      >
                        {item.icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold leading-tight">{item.label}</div>
                        <div className="text-[11px] leading-tight mt-0.5 truncate" style={{ color: currentAppTheme.textMutedHex }}>
                          {item.sub}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0 opacity-60" style={{ color: currentAppTheme.textMutedHex }} />
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </MobileBottomSheet>



      <AchievementToast
        achievement={activeToast}
        onDismiss={onDismissToast}
        onOpen={() => {
          onDismissToast();
          onSelectAnalyzeSection('overview');
          onSelectTab('analyze');
        }}
      />

      <Suspense fallback={null}>
        {isSettingsOpen && (
          <SettingsModal
            isOpen={isSettingsOpen}
            initialTab={settingsInitialTab}
            onClose={onCloseSettings}
            settings={profile.settings}
            onSaveSettings={onUpdateSettings}
            fullDataPayload={{ profile, matches }}
            onRestoreDataPayload={onRestoreDataPayload}
            onResetLocalData={onResetLocalData}
            onOpenLegalModal={tab => {
              onCloseSettings();
              onOpenLegalModal(tab);
            }}
          />
        )}

        {isShortcutsOpen && (
          <KeyboardShortcutsModal
            isOpen={isShortcutsOpen}
            onClose={onCloseShortcuts}
            keyboardControl={Boolean(profile.settings.keyboardControl)}
            notationInput={Boolean(profile.settings.notationInput)}
            onToggleSetting={onToggleShortcutSetting}
          />
        )}

        {isLegalModalOpen && (
          <LegalModal
            isOpen={isLegalModalOpen}
            initialTab={legalInitialTab}
            onClose={onCloseLegalModal}
            onOpenAccountModal={focusDelete => onOpenAuthModal(focusDelete)}
            cookieConsent={cookieConsent}
            onSelectCookieConsent={onSelectCookieConsent}
          />
        )}

        {isAuthModalOpen && (
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={onCloseAuthModal}
            authUser={authUser}
            publicProfile={publicProfile}
            profile={profile}
            matches={matches}
            onOpenLegal={onOpenLegalModal}
            onAccountDeleted={onAccountDeleted}
            onSignedOut={onSignedOut}
            onPublicProfileUpdated={onPublicProfileUpdated}
            onAuthFlowCompleted={onAuthFlowCompleted}
            onUpdateProfile={onUpdateProfile}
            onRestoreDataPayload={onRestoreDataPayload}
            cloudSyncStatus={cloudSyncStatus}
            onTriggerCloudSyncNow={onTriggerCloudSyncNow}
            initialFocusDelete={authModalFocusDelete}
          />
        )}
      </Suspense>

      <CookieConsentBanner
        isOpen={isCookieBannerOpen}
        currentConsent={cookieConsent}
        onSelectConsent={onSelectCookieConsent}
        onOpenLegal={onOpenLegalModal}
        onClose={onCloseCookieBanner}
      />
    </div>
  );
};
