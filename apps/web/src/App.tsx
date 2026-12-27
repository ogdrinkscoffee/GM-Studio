import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { animate } from 'motion/react';
import {
  UserProfile,
  GameHistoryItem,
  UserSettings,
  VariantId,
  CustomVariantConfig,
  OpponentMode,
  CoachId
} from './types/chess';
import type { LegalTab } from './components/LegalModal';
import { SearchActionTarget } from './engine/globalSearch';
import { hasOpenModalDialog, resolveGlobalNavigationShortcut } from './engine/keyboardShortcuts';
import { setEngineRuntimeOptions, warmUpEngine } from './engine/engineClient';
import { OPEN_DLC_SETTINGS_EVENT } from './core/dlc/dlcManager';
import { configureStudioDlcPlatform } from './core/dlc/nativeDlcDriver';
import {
  ACHIEVEMENTS_KEY,
  AchievementDef,
  PROGRESS_EVENT,
  buildAchievementContext,
  evaluateAchievements,
  loadUnlockDates,
  saveUnlockDates
} from './engine/achievements';
import { ENDGAME_PROGRESS_KEY } from './engine/endgameDrills';
import { OPENING_PROGRESS_KEY } from './engine/openingRepertoire';
import { DAILY_STREAK_STORAGE_KEY, VISION_BEST_STORAGE_KEY } from './engine/dailyPuzzleStreak';
import { COURSES_PROGRESS_KEY } from './engine/courseMeta';
import { PUZZLE_GLICKO2_STORAGE_KEY, loadPuzzleGlicko2State } from './engine/puzzleMeta';
import { AdaptivePosture, DEFEATED_BOTS_STORAGE_KEY } from './engine/adaptiveBot';
import { DASHBOARD_SEEN_RATINGS_KEY } from './components/DashboardView';
import { variantToCustomConfig, CUSTOM_ENGINE_VARIANTS } from './engine/customVariantEngine';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { getAppTheme, normalizeThemeSettings } from './theme/themes';
import { ThemeProvider } from './context/ThemeContext';
import {
  LocalAuthUser,
  buildLocalPublicProfile,
  getActiveLocalSession
} from './services/localAuthService';
import {
  CLOUD_SYNC_META_KEY,
  loadSyncStatusMeta,
  saveSyncStatusMeta
} from './services/syncMeta';
import { CLOUD_MERGED_UID_KEY } from './engine/cloudSyncMerge';
import {
  SRS_CARDS_STORAGE_KEY,
  ensureSrsCardsSyncedFromMatches
} from './engine/spacedRepetition';
import { OnlinePlayerPublic } from './engine/onlineClassic';
import {
  CookieConsentRecord,
  resolveInitialCookieConsent,
  saveCookieConsent
} from './components/CookieConsentBanner';
import { parseStartupUrlIntent } from './utils/urlIntent';
import type { AuthFlowResult } from './components/AuthModal';
import {
  AnalyzeSection,
  AppTab,
  AppViewProps,
  LearnSection,
  PlaySection,
  PuzzlesSection,
  QuickPlayRequest
} from './components/AppViewProps';
import { DesktopView } from './components/DesktopView';
import { OfflineSyncBanner } from './components/OfflineSyncBanner';
import { AndroidUpdateBanner } from './components/AndroidUpdateBanner';
import { TournamentMatchLaunch } from './components/TournamentView';
import { isOfflineAndroidApkRuntime, syncAndroidSystemBars } from './utils/androidBridge';
import {
  clearMatchesStorage,
  loadMatchesFromStorage,
  readLegacyMatchesSync,
  saveMatchesToStorage
} from './utils/matchStorage';
import {
  StorageIssueEvent,
  broadcastCrossTabUpdate,
  clearLastStorageIssue,
  reconcileMatchesSnapshot,
  reconcileProfileSnapshot,
  safeLocalStorageSet,
  subscribeCrossTabUpdates,
  subscribeStorageIssues
} from './utils/asyncStorage';

const DEFAULT_SETTINGS: UserSettings = {
  appTheme: 'studio_charcoal',
  colorMode: 'dark',
  boardTheme: 'basic',
  basicClassicBoardId: 'wood',
  boardGradient: false,
  matchBoardToPieces: false,
  customBoards: [],
  pieceSet: 'basic_cburnett',
  kingFinial: 'crescent',
  activeCoachId: 'coach_mateo',
  themeMigratedCarbonVolt: true,
  themeMigratedObsidian: true,
  themeMigratedInkVermilion: true,
  themeMigratedStudioCharcoal: true,
  soundEnabled: true,
  soundVolume: 0.6,
  soundPack: 'classic',
  moveImpactFx: 'subtle',
  hapticsEnabled: true,
  batterySaver: false,
  motionPreset: 'subtle',
  wallpaperEffect: 'auto',
  wallpaperIntensity: 65,
  enable3dTilt: true,
  enableParallax: true,
  enableFilmGrain: true,
  evalBarPosition: 'left',
  boardSize: 100,
  showLiveEval: true,
  showCoordinates: 'inside',
  showBestMoveArrow: true,
  autoQueenMigratedOff: true,
  autoQueen: false,
  moveInputMethod: 'both',
  keyboardControl: false,
  notationInput: false,
  autoFlipLocal2P: false,
  premoveMode: 'infinite',
  aiThinkingMode: 'human',
  highlightLegalMoves: true,
  confirmMove: false,
  inlineCoachHints: true,
  engineMaxDepth: 16,
};

const SEED_PROFILE: UserProfile = {
  id: 'user-gm-1',
  username: 'GrandmasterPilot',
  title: 'NM',
  avatarSeed: 'n',
  ratings: {
    bullet: 1220,
    blitz: 1340,
    rapid: 1450,
    puzzles: 1520,
    variants: 1380
  },
  ratingHistory: {
    bullet: [
      { date: '2026-10-01', elo: 1180 },
      { date: '2026-10-15', elo: 1205 },
      { date: '2026-11-01', elo: 1220 }
    ],
    blitz: [
      { date: '2026-10-01', elo: 1280 },
      { date: '2026-10-18', elo: 1315 },
      { date: '2026-11-05', elo: 1340 }
    ],
    rapid: [
      { date: '2026-10-01', elo: 1380 },
      { date: '2026-10-12', elo: 1410 },
      { date: '2026-10-25', elo: 1435 },
      { date: '2026-11-10', elo: 1450 }
    ],
    puzzles: [
      { date: '2026-10-01', elo: 1420 },
      { date: '2026-10-20', elo: 1480 },
      { date: '2026-11-08', elo: 1520 }
    ],
    variants: [
      { date: '2026-10-05', elo: 1300 },
      { date: '2026-11-02', elo: 1380 }
    ]
  },
  stats: {
    gamesPlayed: 24,
    wins: 16,
    draws: 3,
    losses: 5,
    puzzlesSolved: 48,
    puzzlesAttempted: 52,
    highestRating: 1520,
    currentStreak: 5,
    puzzleRd: 140,
    puzzleVolatility: 0.06
  },
  settings: DEFAULT_SETTINGS
};

const SEED_MATCHES: GameHistoryItem[] = [
  {
    id: 'seed-game-1',
    date: '2026-11-10',
    variant: 'standard',
    playerColor: 'w',
    opponentName: 'Viktor (Intermediate)',
    opponentElo: 1400,
    timeControl: 'Rapid 10 + 0',
    result: '1-0',
    reason: 'checkmate',
    movesCount: 28,
    pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ 7. Bd2 Bxd2+ 8. Nbxd2 d5 9. exd5 Nxd5 10. Qb3 Nce7 11. O-O O-O 12. Rfe1 c6 13. Ne4 Nb6 14. Bd3 Ned5 15. Nc5 Rb8 16. a4 Bg4 17. Ne5 Bh5 18. a5 Nc8 19. Ncd7 Nd6 20. Nxb8 Qxb8 21. Nd7 Qd8 22. Nxf8 Qxf8 23. Bc4 Nf6 24. d5 c5 25. Re5 Bg6 26. Rae1 h6 27. Bd3 Bxd3 28. Qxd3 c4',
    accuracyWhite: 91.4,
    accuracyBlack: 79.2,
    playerAccuracy: 91.4,
    blundersCount: 0,
    analyzedMoves: [
      { san: 'e4', from: 'e2', to: 'e4', classification: 'book', evalBefore: 10, evalAfter: 15 },
      { san: 'e5', from: 'e7', to: 'e5', classification: 'book', evalBefore: 15, evalAfter: 12 },
      { san: 'Nf3', from: 'g1', to: 'f3', classification: 'book', evalBefore: 12, evalAfter: 20 },
      { san: 'Nc6', from: 'b8', to: 'c6', classification: 'book', evalBefore: 20, evalAfter: 18 },
      { san: 'Bc4', from: 'f1', to: 'c4', classification: 'book', evalBefore: 18, evalAfter: 22 },
      { san: 'Bc5', from: 'f8', to: 'c5', classification: 'book', evalBefore: 22, evalAfter: 20 },
      { san: 'c3', from: 'c2', to: 'c3', classification: 'best', evalBefore: 20, evalAfter: 35 },
      { san: 'Nf6', from: 'g8', to: 'f6', classification: 'good', evalBefore: 35, evalAfter: 30 },
      { san: 'd4', from: 'd2', to: 'd4', classification: 'best', evalBefore: 30, evalAfter: 45 },
      { san: 'exd4', from: 'e5', to: 'd4', classification: 'good', evalBefore: 45, evalAfter: 40 },
      { san: 'cxd4', from: 'c3', to: 'd4', classification: 'best', evalBefore: 40, evalAfter: 55 },
      { san: 'Bb4+', from: 'c5', to: 'b4', classification: 'inaccuracy', evalBefore: 55, evalAfter: 80, bestMoveSan: 'Bb6', bestMoveFrom: 'c5', bestMoveTo: 'b6' },
      { san: 'Bd2', from: 'c1', to: 'd2', classification: 'great', evalBefore: 80, evalAfter: 95 },
      { san: 'Bxd2+', from: 'b4', to: 'd2', classification: 'good', evalBefore: 95, evalAfter: 90 },
      { san: 'Nbxd2', from: 'b1', to: 'd2', classification: 'best', evalBefore: 90, evalAfter: 110 },
      { san: 'd5', from: 'd7', to: 'd5', classification: 'good', evalBefore: 110, evalAfter: 105 },
      { san: 'exd5', from: 'e4', to: 'd5', classification: 'best', evalBefore: 105, evalAfter: 130 },
      { san: 'Nxd5', from: 'f6', to: 'd5', classification: 'good', evalBefore: 130, evalAfter: 125 },
      { san: 'Qb3', from: 'd1', to: 'b3', classification: 'brilliant', evalBefore: 125, evalAfter: 240, bestMoveSan: 'Qb3' },
      { san: 'Nce7', from: 'c6', to: 'e7', classification: 'mistake', evalBefore: 240, evalAfter: 380, bestMoveSan: 'Ncb4' },
      { san: 'O-O', from: 'e1', to: 'g1', classification: 'best', evalBefore: 380, evalAfter: 420 },
      { san: 'O-O', from: 'e8', to: 'g8', classification: 'good', evalBefore: 420, evalAfter: 410 },
      { san: 'Rfe1', from: 'f1', to: 'e1', classification: 'best', evalBefore: 410, evalAfter: 470 },
      { san: 'c6', from: 'c7', to: 'c6', classification: 'good', evalBefore: 470, evalAfter: 460 },
      { san: 'Ne4', from: 'd2', to: 'e4', classification: 'great', evalBefore: 460, evalAfter: 530 }
    ]
  },
  {
    id: 'seed-game-2',
    date: '2026-11-08',
    variant: 'king_of_the_hill',
    playerColor: 'b',
    opponentName: 'Elena (Club Player)',
    opponentElo: 900,
    timeControl: 'Blitz 5 + 0',
    result: '0-1',
    reason: 'variant_goal',
    movesCount: 16,
    pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. d3 Nf6 5. Nc3 d6 6. Bg5 h6 7. Bh4 g5 8. Bg3 Bg4',
    accuracyWhite: 74.0,
    accuracyBlack: 88.0,
    playerAccuracy: 88.0,
    blundersCount: 1
  }
];

export default function App() {
  const [startupIntent] = useState(() =>
    typeof window !== 'undefined'
      ? parseStartupUrlIntent(window.location.search)
      : parseStartupUrlIntent('')
  );

  const [activeTab, setActiveTab] = useState<AppTab>(startupIntent.initialTab);

  const [playSection, setPlaySection] = useState<PlaySection>('arena');
  const [puzzlesSection, setPuzzlesSection] = useState<PuzzlesSection>('tactics');
  const [learnSection, setLearnSection] = useState<LearnSection>('coaches');
  const [analyzeSection, setAnalyzeSection] = useState<AnalyzeSection>('overview');
  const [selectedCourseBookId, setSelectedCourseBookId] = useState<string | null>(null);

  const [activeVariant, setActiveVariant] = useState<VariantId>('standard');
  const [activeCustomVariant, setActiveCustomVariant] = useState<CustomVariantConfig | null>(null);
  const [variantsSubTab, setVariantsSubTab] = useState<'catalog' | 'custom'>('catalog');
  const [studioSeedConfig, setStudioSeedConfig] = useState<CustomVariantConfig | null>(null);
  const [quickPlayRequest, setQuickPlayRequest] = useState<QuickPlayRequest | null>(null);
  const [initialPlayFenRequest, setInitialPlayFenRequest] = useState<{ fen: string; key: number } | null>(null);

  const activeTournamentRef = useRef<TournamentMatchLaunch | null>(null);
  const [lastTournamentResult, setLastTournamentResult] = useState<{
    tournamentId: string;
    outcome: 'win' | 'draw' | 'loss';
    berserk: boolean;
    opponentBotId: string;
    key: number;
  } | null>(null);

  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [isLegalModalOpen, setIsLegalModalOpen] = useState<boolean>(() => Boolean(startupIntent.openLegalTab));
  const [legalInitialTab, setLegalInitialTab] = useState<LegalTab>(startupIntent.openLegalTab || 'privacy');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(startupIntent.openDeleteAccount);
  const [authModalFocusDelete, setAuthModalFocusDelete] = useState<boolean>(startupIntent.openDeleteAccount);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'customization' | 'gameplay' | 'dlc' | undefined>(undefined);
  const [selectedReviewGame, setSelectedReviewGame] = useState<GameHistoryItem | null>(SEED_MATCHES[0]);
  const [recommendedPuzzleTheme, setRecommendedPuzzleTheme] = useState<string | undefined>(undefined);
  const [dailyPuzzleRequestKey, setDailyPuzzleRequestKey] = useState<number>(0);
  const [dailyReviewQueueRequestKey, setDailyReviewQueueRequestKey] = useState<number>(0);
  const [openingLineRequest, setOpeningLineRequest] = useState<{
    lineId: string;
    contextLabel?: string;
    key: number;
  } | null>(null);
  const [botChallengeRequest, setBotChallengeRequest] = useState<{
    botId: string;
    posture?: AdaptivePosture;
    mode?: OpponentMode;
    key: number;
  } | null>(null);
  const isOnline = useOnlineStatus();

  const [authUser, setAuthUser] = useState<LocalAuthUser | null>(null);
  const [publicProfile, setPublicProfile] = useState<OnlinePlayerPublic | null>(null);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState<boolean>(false);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<{
    enabled: boolean;
    syncing: boolean;
    lastSyncedAtMs: number;
    error: string | null;
  }>(() => {
    const meta = loadSyncStatusMeta();
    return {
      enabled: false,
      syncing: false,
      lastSyncedAtMs: meta.lastSyncedAtMs,
      error: meta.lastError
    };
  });
  const [initialCookieState] = useState(() =>
    resolveInitialCookieConsent(isOfflineAndroidApkRuntime())
  );
  const [cookieConsent, setCookieConsent] = useState<CookieConsentRecord | null>(
    initialCookieState.record
  );
  const [isCookieBannerOpen, setIsCookieBannerOpen] = useState<boolean>(
    initialCookieState.shouldOpenBanner
  );

  const [profile, setProfile] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem('gm_chess_profile');
      if (saved) {
        const parsed = JSON.parse(saved) as UserProfile;
        const rawSettings = (parsed.settings || {}) as Partial<UserSettings>;
        const localGlicko =
          typeof parsed.stats?.puzzleRd === 'number' && typeof parsed.stats?.puzzleVolatility === 'number'
            ? null
            : loadPuzzleGlicko2State(parsed.ratings?.puzzles ?? 1500);
        return {
          ...parsed,
          stats: {
            ...parsed.stats,
            puzzleRd: parsed.stats?.puzzleRd ?? localGlicko?.rd ?? 350,
            puzzleVolatility: parsed.stats?.puzzleVolatility ?? localGlicko?.volatility ?? 0.06
          },
          settings: normalizeThemeSettings({
            ...DEFAULT_SETTINGS,
            ...rawSettings,
            themeMigratedCarbonVolt: rawSettings.themeMigratedCarbonVolt,
            themeMigratedObsidian: rawSettings.themeMigratedObsidian,
            themeMigratedInkVermilion: rawSettings.themeMigratedInkVermilion,
            themeMigratedStudioCharcoal: rawSettings.themeMigratedStudioCharcoal,
            autoQueenMigratedOff: rawSettings.autoQueenMigratedOff
          })
        };
      }
    } catch (err) {
      console.warn('[App] Failed to restore saved profile; falling back to seed profile:', err);
    }
    return SEED_PROFILE;
  });

  const [matches, setMatches] = useState<GameHistoryItem[]>(() => readLegacyMatchesSync(SEED_MATCHES));

  const profileRef = useRef<UserProfile>(profile);
  profileRef.current = profile;

  const matchesRef = useRef<GameHistoryItem[]>(matches);
  matchesRef.current = matches;

  const cloudSyncBusyRef = useRef<boolean>(false);
  const lastCloudSyncDigestRef = useRef<string>('');

  const matchesStorageReadyRef = useRef<boolean>(false);
  const matchesModifiedLocallyRef = useRef<boolean>(false);

  const currentAppTheme = getAppTheme(
    profile.settings.appTheme || 'studio_charcoal',
    profile.settings.colorMode || 'dark'
  );

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--gm-bg', currentAppTheme.bgHex);
    root.style.setProperty('--gm-header', currentAppTheme.headerHex);
    root.style.setProperty('--gm-card', currentAppTheme.cardHex);
    root.style.setProperty('--gm-card-2', currentAppTheme.cardSecondaryHex);
    root.style.setProperty('--gm-border', currentAppTheme.cardBorderHex);
    root.style.setProperty('--gm-accent', currentAppTheme.accentHex);
    root.style.setProperty('--gm-accent-text', currentAppTheme.accentTextHex);
    root.style.setProperty('--gm-text', currentAppTheme.textPrimary);
    root.style.setProperty('--gm-text-2', currentAppTheme.textSecondary);
    root.style.setProperty('--gm-muted', currentAppTheme.textMutedHex);
    root.style.setProperty('--gm-hover', currentAppTheme.surfaceHoverHex);
    root.style.setProperty('--gm-accent-2', currentAppTheme.accent2Hex);
    root.style.colorScheme = currentAppTheme.mode;

    document.body.style.backgroundColor = currentAppTheme.bgHex;
    document.body.style.color = currentAppTheme.textPrimary;
    syncAndroidSystemBars(currentAppTheme.bgHex, currentAppTheme.mode === 'light');
  }, [currentAppTheme]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'play') {
      if (botChallengeRequest) setBotChallengeRequest(null);
      if (quickPlayRequest) setQuickPlayRequest(null);
      if (initialPlayFenRequest) setInitialPlayFenRequest(null);
    }
  }, [activeTab, botChallengeRequest, quickPlayRequest, initialPlayFenRequest]);

  useEffect(() => {
    try {
      if (!localStorage.getItem(DASHBOARD_SEEN_RATINGS_KEY)) {
        localStorage.setItem(
          DASHBOARD_SEEN_RATINGS_KEY,
          JSON.stringify({
            bullet: profile.ratings.bullet,
            blitz: profile.ratings.blitz,
            rapid: profile.ratings.rapid,
            puzzles: profile.ratings.puzzles,
            variants: profile.ratings.variants,
            highestRating: profile.stats.highestRating
          })
        );
      }
    } catch (err) {
      console.warn('[App] Failed to persist initial profile rating snapshot:', err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [displayHeaderRapidElo, setDisplayHeaderRapidElo] = useState<number>(profile.ratings.rapid);
  const prevHeaderRapidEloRef = useRef<number>(profile.ratings.rapid);
  useEffect(() => {
    const startVal = prevHeaderRapidEloRef.current;
    const endVal = profile.ratings.rapid;
    prevHeaderRapidEloRef.current = endVal;
    const reduced =
      profile.settings.batterySaver ||
      profile.settings.motionPreset === 'off' ||
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduced || startVal === endVal) {
      setDisplayHeaderRapidElo(endVal);
      return;
    }
    const controls = animate(startVal, endVal, {
      duration: 0.85,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: latest => setDisplayHeaderRapidElo(Math.round(latest)),
      onComplete: () => setDisplayHeaderRapidElo(endVal)
    });
    return () => controls.stop();
  }, [profile.ratings.rapid, profile.settings.batterySaver, profile.settings.motionPreset]);

  useEffect(() => {
    const id = window.setTimeout(warmUpEngine, 1500);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 900px)') : null;
    const applyOptions = () => {
      setEngineRuntimeOptions({
        lowBattery: Boolean(profile.settings.batterySaver),
        isMobile: Boolean(mq?.matches)
      });
    };
    applyOptions();
    if (!mq) return;
    const onChange = () => applyOptions();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, [profile.settings.batterySaver]);

  const runCloudSync = useCallback(
    async (opts?: { force?: boolean; uidOverride?: string; displayNameOverride?: string | null; emailOverride?: string | null }) => {
      const uid = opts?.uidOverride || firebaseUid;
      if (!uid || cloudSyncBusyRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

      cloudSyncBusyRef.current = true;
      setCloudSyncStatus(prev => ({ ...prev, enabled: true, syncing: true, error: null }));
      try {
        const [{ syncAllStudioDataWithCloud }, { formatFirebaseSyncError }] = await Promise.all([
          import('./services/firebaseSyncService'),
          import('./services/firebaseClient')
        ]);
        try {
          const res = await syncAllStudioDataWithCloud({
            uid,
            googleDisplayName: opts?.displayNameOverride ?? authUser?.displayName ?? null,
            googleEmail: opts?.emailOverride ?? authUser?.email ?? null,
            localProfile: profileRef.current,
            localMatches: matchesRef.current,
            defaultSettings: DEFAULT_SETTINGS,
            strategy: 'merge'
          });

          suppressProfileBroadcastRef.current = true;
          setProfile({
            ...res.mergedProfile,
            settings: normalizeThemeSettings({
              ...DEFAULT_SETTINGS,
              ...res.mergedProfile.settings
            })
          });
          matchesModifiedLocallyRef.current = true;
          setMatches(res.mergedMatches);
          try {
            localStorage.setItem(CLOUD_MERGED_UID_KEY, uid);
          } catch {
            // ignore storage quota errors
          }
          lastCloudSyncDigestRef.current = `${res.mergedProfile.username}:${res.mergedProfile.stats.gamesPlayed}:${res.mergedProfile.stats.puzzlesAttempted}:${res.mergedMatches.length}:${res.mergedSrsCards.length}`;
          setCloudSyncStatus({
            enabled: true,
            syncing: false,
            lastSyncedAtMs: res.syncedAtMs,
            error: null
          });
        } catch (err) {
          const msg = formatFirebaseSyncError(err);
          saveSyncStatusMeta({ lastSyncedAtMs: loadSyncStatusMeta().lastSyncedAtMs, lastError: msg });
          setCloudSyncStatus(prev => ({
            ...prev,
            enabled: true,
            syncing: false,
            error: msg
          }));
        }
      } catch (loadErr) {
        console.warn('[App] Could not load cloud sync modules:', loadErr);
        setCloudSyncStatus(prev => ({
          ...prev,
          enabled: true,
          syncing: false,
          error: loadErr instanceof Error ? loadErr.message : 'Cloud sync module unavailable.'
        }));
      } finally {
        cloudSyncBusyRef.current = false;
      }
    },
    [firebaseUid, authUser?.displayName, authUser?.email]
  );

  const handleAuthFlowCompleted = useCallback(async (result: AuthFlowResult): Promise<void> => {
    setAuthUser(result.user);
    setPublicProfile(result.publicProfile);
    if (result.user.provider === 'firebase_google') {
      setFirebaseUid(result.user.uid);
      setCloudSyncStatus(prev => ({ ...prev, enabled: true, lastSyncedAtMs: Date.now(), error: null }));
    }
  }, []);

  const handleSignedOut = useCallback(() => {
    setAuthUser(null);
    setPublicProfile(null);
    setFirebaseUid(null);
    setCloudSyncStatus(prev => ({ ...prev, enabled: false, syncing: false, error: null }));
  }, []);

  useEffect(() => {
    let active = true;
    let unsubFirebase: (() => void) | undefined;

    void import('./services/firebaseClient')
      .then(({ subscribeFirebaseAuthState }) => {
        if (!active) return;
        unsubFirebase = subscribeFirebaseAuthState(({ authReady, user }) => {
          if (!active) return;
          setFirebaseAuthReady(authReady);
          if (user) {
            const fbUser: LocalAuthUser = {
              uid: user.uid,
              email: user.email || '',
              displayName: user.displayName || profileRef.current.username || 'GMPlayer',
              createdAt: user.metadata.creationTime ? Date.parse(user.metadata.creationTime) || Date.now() : Date.now(),
              provider: 'firebase_google'
            };
            setFirebaseUid(user.uid);
            setAuthUser(fbUser);
            setPublicProfile(
              buildLocalPublicProfile(fbUser, {
                ...profileRef.current,
                username: fbUser.displayName || profileRef.current.username
              })
            );
            setCloudSyncStatus(prev => ({ ...prev, enabled: true }));
            let mergedUid: string | null = null;
            try {
              mergedUid = localStorage.getItem(CLOUD_MERGED_UID_KEY);
            } catch {
              mergedUid = null;
            }
            if (mergedUid === user.uid) {
              void runCloudSync({
                uidOverride: user.uid,
                displayNameOverride: user.displayName,
                emailOverride: user.email
              });
            }
          } else {
            setFirebaseUid(null);
            setCloudSyncStatus(prev => ({ ...prev, enabled: false, syncing: false }));
            void getActiveLocalSession()
              .then(localUser => {
                if (!active) return;
                if (!localUser) {
                  setAuthUser(null);
                  setPublicProfile(null);
                  return;
                }
                const tagged: LocalAuthUser = { ...localUser, provider: 'local' };
                setAuthUser(tagged);
                setPublicProfile(
                  buildLocalPublicProfile(tagged, {
                    ...profileRef.current,
                    username: tagged.displayName || profileRef.current.username
                  })
                );
              })
              .catch(() => {
                if (!active) return;
                setAuthUser(null);
              });
          }
        });
      })
      .catch(err => {
        console.warn('[App] Deferred Firebase auth initialization failed:', err);
      });

    return () => {
      active = false;
      unsubFirebase?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let active = true;
    void loadMatchesFromStorage(SEED_MATCHES).then(storedMatches => {
      if (!active) return;
      matchesStorageReadyRef.current = true;
      if (!matchesModifiedLocallyRef.current) {
        setMatches(storedMatches);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const [storageIssue, setStorageIssue] = useState<StorageIssueEvent | null>(null);
  const suppressProfileBroadcastRef = useRef(false);
  const suppressMatchSaveRef = useRef(false);

  useEffect(() => {
    const res = safeLocalStorageSet('gm_chess_profile', JSON.stringify(profile));
    if (res.ok && !suppressProfileBroadcastRef.current) {
      broadcastCrossTabUpdate('profile', profile);
    }
    suppressProfileBroadcastRef.current = false;
  }, [profile]);

  useEffect(() => {
    const unsubIssues = subscribeStorageIssues(issue => {
      setStorageIssue(issue);
    });
    const unsubSync = subscribeCrossTabUpdates(msg => {
      if (msg.topic === 'profile' && msg.payload) {
        suppressProfileBroadcastRef.current = true;
        setProfile(prev => reconcileProfileSnapshot(prev, msg.payload as UserProfile));
      } else if (msg.topic === 'matches') {
        void loadMatchesFromStorage([]).then(incoming => {
          if (incoming.length > 0) {
            suppressMatchSaveRef.current = true;
            setMatches(prev => reconcileMatchesSnapshot(prev, incoming));
          }
        });
      }
    });
    return () => {
      unsubIssues();
      unsubSync();
    };
  }, []);

  useEffect(() => {
    if (suppressMatchSaveRef.current) {
      suppressMatchSaveRef.current = false;
      return;
    }
    if (!matchesStorageReadyRef.current && !matchesModifiedLocallyRef.current) return;
    void saveMatchesToStorage(matches);
  }, [matches]);

  // Auto-build SM-2 mistake drills whenever reviewed matches update
  useEffect(() => {
    ensureSrsCardsSyncedFromMatches(matches);
  }, [matches]);

  // Debounced cross-device cloud sync when signed in with verified Firebase Google Auth
  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUid) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const realCount = matches.filter(m => !m.id.startsWith('seed-') && !m.id.startsWith('seed_')).length;
    const analyzedSig = matches.slice(0, 8).map(m => `${m.id}:${m.analyzedMoves?.length ?? 0}`).join('|');
    const digest = `${profile.username}:${profile.stats.gamesPlayed}:${profile.stats.puzzlesAttempted}:${realCount}:${analyzedSig}`;
    if (digest === lastCloudSyncDigestRef.current) return;

    const timer = window.setTimeout(() => {
      void runCloudSync();
    }, 2800);
    return () => window.clearTimeout(timer);
  }, [firebaseAuthReady, firebaseUid, profile, matches, runCloudSync]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveGlobalNavigationShortcut(e, {
        modalOpen:
          isSettingsOpen ||
          isShortcutsOpen ||
          isLegalModalOpen ||
          isAuthModalOpen ||
          hasOpenModalDialog()
      });
      if (!action) return;

      if (action.type === 'toggle_shortcuts') {
        e.preventDefault();
        setIsSettingsOpen(false);
        setIsLegalModalOpen(false);
        setIsAuthModalOpen(false);
        setIsShortcutsOpen(prev => !prev);
      } else if (action.type === 'close_modal') {
        if (isAuthModalOpen) {
          e.preventDefault();
          setIsAuthModalOpen(false);
        } else if (isLegalModalOpen) {
          e.preventDefault();
          setIsLegalModalOpen(false);
        } else if (isShortcutsOpen) {
          e.preventDefault();
          setIsShortcutsOpen(false);
        } else if (isSettingsOpen) {
          e.preventDefault();
          setIsSettingsOpen(false);
        }
      } else if (action.type === 'open_settings') {
        e.preventDefault();
        setSettingsInitialTab(undefined);
        setIsSettingsOpen(true);
      } else if (action.type === 'toggle_color_mode') {
        e.preventDefault();
        setProfile(prev => ({
          ...prev,
          settings: {
            ...prev.settings,
            colorMode: prev.settings.colorMode === 'light' ? 'dark' : 'light'
          }
        }));
      } else if (action.type === 'switch_tab') {
        e.preventDefault();
        setActiveTab(action.tab);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSettingsOpen, isShortcutsOpen, isLegalModalOpen, isAuthModalOpen]);

  useEffect(() => {
    configureStudioDlcPlatform();
    const onOpenDlcSettings = () => {
      setSettingsInitialTab('dlc');
      setIsSettingsOpen(true);
    };
    window.addEventListener(OPEN_DLC_SETTINGS_EVENT, onOpenDlcSettings);
    return () => window.removeEventListener(OPEN_DLC_SETTINGS_EVENT, onOpenDlcSettings);
  }, []);

  useEffect(() => {
    window.__handleAndroidBack = () => {
      if (isAuthModalOpen) {
        setIsAuthModalOpen(false);
        return true;
      }
      if (isLegalModalOpen) {
        setIsLegalModalOpen(false);
        return true;
      }
      if (isShortcutsOpen) {
        setIsShortcutsOpen(false);
        return true;
      }
      if (isSettingsOpen) {
        setIsSettingsOpen(false);
        return true;
      }
      if (hasOpenModalDialog()) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return true;
      }
      if (activeTab !== 'home') {
        setActiveTab('home');
        return true;
      }
      return false;
    };
    return () => {
      delete window.__handleAndroidBack;
    };
  }, [
    activeTab,
    isAuthModalOpen,
    isLegalModalOpen,
    isShortcutsOpen,
    isSettingsOpen
  ]);

  const [progressTick, setProgressTick] = useState(0);
  const [unlockDates, setUnlockDates] = useState<Record<string, string>>(() => loadUnlockDates() ?? {});
  const [toastQueue, setToastQueue] = useState<AchievementDef[]>([]);

  useEffect(() => {
    const onProgress = () => setProgressTick(t => t + 1);
    window.addEventListener(PROGRESS_EVENT, onProgress);
    return () => window.removeEventListener(PROGRESS_EVENT, onProgress);
  }, []);

  const achievementStatuses = useMemo(
    () => evaluateAchievements(buildAchievementContext(profile, matches), unlockDates),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile, matches, unlockDates, progressTick]
  );

  useEffect(() => {
    const stored = loadUnlockDates();
    const isFirstRun = stored === null;
    const dates = { ...(stored ?? {}) };
    const newlyUnlocked = achievementStatuses.filter(s => s.unlocked && !dates[s.def.id]);
    if (newlyUnlocked.length === 0) {
      if (isFirstRun) saveUnlockDates(dates);
      return;
    }
    const today = new Date().toISOString().split('T')[0];
    newlyUnlocked.forEach(s => {
      dates[s.def.id] = today;
    });
    saveUnlockDates(dates);
    setUnlockDates(dates);
    if (!isFirstRun) setToastQueue(q => [...q, ...newlyUnlocked.map(s => s.def)]);
  }, [achievementStatuses]);

  const dismissToast = useCallback(() => setToastQueue(q => q.slice(1)), []);

  const handleSaveGame = (newGame: GameHistoryItem) => {
    matchesModifiedLocallyRef.current = true;
    setMatches(prev => [newGame, ...prev]);

    const isWin =
      (newGame.result === '1-0' && newGame.playerColor === 'w') ||
      (newGame.result === '0-1' && newGame.playerColor === 'b');
    const isDraw = newGame.result === '1/2-1/2';

    if (activeTournamentRef.current) {
      const pending = activeTournamentRef.current;
      activeTournamentRef.current = null;
      setLastTournamentResult({
        tournamentId: pending.tournamentId,
        outcome: isWin ? 'win' : isDraw ? 'draw' : 'loss',
        berserk: pending.berserk,
        opponentBotId: pending.opponentBotId,
        key: Date.now()
      });
    }

    setProfile(prev => {
      const nextStreak = isWin ? prev.stats.currentStreak + 1 : 0;
      const isUnrated =
        newGame.opponentName === 'Pass & Play (Local 2P)' ||
        newGame.opponentName.endsWith('(Coach)') ||
        /^timeless$/i.test(newGame.timeControl || '');

      if (isUnrated) {
        return {
          ...prev,
          stats: {
            ...prev.stats,
            gamesPlayed: prev.stats.gamesPlayed + 1,
            wins: isWin ? prev.stats.wins + 1 : prev.stats.wins,
            draws: isDraw ? prev.stats.draws + 1 : prev.stats.draws,
            losses: !isWin && !isDraw ? prev.stats.losses + 1 : prev.stats.losses,
            currentStreak: nextStreak
          }
        };
      }

      const bucket: 'bullet' | 'blitz' | 'rapid' | 'variants' =
        newGame.variant !== 'standard'
          ? 'variants'
          : /bullet/i.test(newGame.timeControl)
          ? 'bullet'
          : /blitz/i.test(newGame.timeControl)
          ? 'blitz'
          : 'rapid';

      const ratingGain = isWin ? 16 : isDraw ? 0 : -14;
      const nextBucketElo = Math.max(100, prev.ratings[bucket] + ratingGain);
      const today = new Date().toISOString().split('T')[0];

      return {
        ...prev,
        ratings: {
          ...prev.ratings,
          [bucket]: nextBucketElo,
        },
        ratingHistory: {
          ...prev.ratingHistory,
          [bucket]: [
            ...(prev.ratingHistory[bucket] || []),
            { date: today, elo: nextBucketElo }
          ]
        },
        stats: {
          ...prev.stats,
          gamesPlayed: prev.stats.gamesPlayed + 1,
          wins: isWin ? prev.stats.wins + 1 : prev.stats.wins,
          draws: isDraw ? prev.stats.draws + 1 : prev.stats.draws,
          losses: !isWin && !isDraw ? prev.stats.losses + 1 : prev.stats.losses,
          highestRating: Math.max(prev.stats.highestRating, nextBucketElo),
          currentStreak: nextStreak
        }
      };
    });
  };

  const handleUpdatePuzzleElo = (
    newElo: number,
    solved?: boolean,
    glicko?: { rd: number; volatility: number }
  ) => {
    setProfile(prev => {
      const gained = typeof solved === 'boolean' ? solved : newElo >= prev.ratings.puzzles;
      return {
        ...prev,
        ratings: { ...prev.ratings, puzzles: newElo },
        stats: {
          ...prev.stats,
          puzzlesAttempted: prev.stats.puzzlesAttempted + 1,
          puzzlesSolved: gained ? prev.stats.puzzlesSolved + 1 : prev.stats.puzzlesSolved,
          highestRating: Math.max(prev.stats.highestRating, newElo),
          ...(glicko ? { puzzleRd: glicko.rd, puzzleVolatility: glicko.volatility } : {})
        },
        ratingHistory: {
          ...prev.ratingHistory,
          puzzles: [
            ...prev.ratingHistory.puzzles,
            { date: new Date().toISOString().split('T')[0], elo: newElo }
          ]
        }
      };
    });
  };

  const handleResetLocalData = () => {
    try {
      const keys = [
        'gm_chess_profile',
        'gm_chess_matches',
        'chess_puzzle_review_queue_v1',
        'chess_puzzle_rush_best_v1',
        'gm_chess_custom_variants',
        'gm_studio_show_setup_controls',
        'gm_daily_puzzle_cache_v1',
        PUZZLE_GLICKO2_STORAGE_KEY,
        DASHBOARD_SEEN_RATINGS_KEY,
        DEFEATED_BOTS_STORAGE_KEY,
        ACHIEVEMENTS_KEY,
        ENDGAME_PROGRESS_KEY,
        OPENING_PROGRESS_KEY,
        DAILY_STREAK_STORAGE_KEY,
        VISION_BEST_STORAGE_KEY,
        COURSES_PROGRESS_KEY,
        SRS_CARDS_STORAGE_KEY,
        CLOUD_MERGED_UID_KEY,
        CLOUD_SYNC_META_KEY,
      ];
      for (const k of keys) localStorage.removeItem(k);
    } catch (err) {
      console.warn('[App] Failed to clear one or more local storage keys during reset:', err);
    }
    matchesStorageReadyRef.current = false;
    matchesModifiedLocallyRef.current = false;
    void clearMatchesStorage();
    setProfile(SEED_PROFILE);
    setMatches(SEED_MATCHES);
    setSelectedReviewGame(SEED_MATCHES[0]);
    setUnlockDates({});
    setToastQueue([]);
    window.dispatchEvent(new Event(PROGRESS_EVENT));
  };

  const handleSelectVariantToPlay = (variantId: VariantId) => {
    setActiveVariant(variantId);
    if (CUSTOM_ENGINE_VARIANTS.includes(variantId)) {
      setActiveCustomVariant(variantToCustomConfig(variantId));
    } else {
      setActiveCustomVariant(null);
    }
    setPlaySection('arena');
    setActiveTab('play');
  };

  const handlePlayCustomInArena = (config: CustomVariantConfig) => {
    setActiveCustomVariant(config);
    setActiveVariant('chaturanga');
    setPlaySection('arena');
    setActiveTab('play');
  };

  const handleEditVariantRules = (config: CustomVariantConfig) => {
    setStudioSeedConfig(config);
    setVariantsSubTab('custom');
    setPlaySection('variants');
    setActiveTab('play');
  };

  const handleImportGame = (game: GameHistoryItem) => {
    matchesModifiedLocallyRef.current = true;
    setMatches(prev => [game, ...prev]);
    setSelectedReviewGame(game);
    setAnalyzeSection('review');
    setActiveTab('analyze');
  };

  const handleRunGameReview = (game: GameHistoryItem) => {
    setSelectedReviewGame(game);
    setAnalyzeSection('review');
    setActiveTab('analyze');
  };

  const handleUpdateMatch = (updated: GameHistoryItem) => {
    matchesModifiedLocallyRef.current = true;
    setMatches(prev => prev.map(m => (m.id === updated.id ? updated : m)));
    if (selectedReviewGame?.id === updated.id) {
      setSelectedReviewGame(updated);
    }
  };

  const handleBatchImportGames = (newGames: GameHistoryItem[]) => {
    matchesModifiedLocallyRef.current = true;
    setMatches(prev => [...newGames, ...prev]);
  };

  const handleSelectCookieConsent = useCallback((choice: 'all' | 'essential') => {
    const record: CookieConsentRecord = {
      choice,
      functionalStorage: true,
      onlineFeatures: choice === 'all',
      updatedAt: new Date().toISOString()
    };
    saveCookieConsent(record);
    setCookieConsent(record);
    setIsCookieBannerOpen(false);
  }, []);

  const handleAccountDeleted = useCallback(() => {
    setAuthUser(null);
    setPublicProfile(null);
  }, []);

  const handleGlobalHelpAction = (target: SearchActionTarget) => {
    if (target.type === 'shortcuts') {
      setIsShortcutsOpen(true);
      return;
    }
    if (target.type === 'daily_puzzle') {
      setDailyPuzzleRequestKey(k => k + 1);
      setPuzzlesSection('tactics');
      setActiveTab('puzzles');
      return;
    }
    if (target.type === 'settings') {
      setSettingsInitialTab(target.tab);
      setIsSettingsOpen(true);
      return;
    }
    if (target.variantsSubTab) setVariantsSubTab(target.variantsSubTab);
    if (target.playSection) setPlaySection(target.playSection);
    if (target.puzzlesSection) setPuzzlesSection(target.puzzlesSection);
    if (target.learnSection) setLearnSection(target.learnSection);
    if (target.analyzeSection) setAnalyzeSection(target.analyzeSection);
    if (target.courseBookId) setSelectedCourseBookId(target.courseBookId);
    setActiveTab(target.tab);
  };

  const viewProps: AppViewProps = {
    activeTab,
    onSelectTab: setActiveTab,
    onSelectNavTab: tab => {
      if (tab === 'play' && playSection === 'variants') {
        setVariantsSubTab('catalog');
      }
      setActiveTab(tab);
    },
    playSection,
    onSelectPlaySection: setPlaySection,
    puzzlesSection,
    onSelectPuzzlesSection: setPuzzlesSection,
    learnSection,
    onSelectLearnSection: setLearnSection,
    analyzeSection,
    onSelectAnalyzeSection: setAnalyzeSection,
    activeVariant,
    activeCustomVariant,
    variantsSubTab,
    studioSeedConfig,
    onSelectVariantToPlay: handleSelectVariantToPlay,
    onPlayCustomInArena: handlePlayCustomInArena,
    onEditVariantRules: handleEditVariantRules,
    quickPlayRequest,
    onQuickPlay: req => {
      activeTournamentRef.current = req.tournamentLaunch ?? null;
      const nextVariant = req.variant || 'standard';
      setActiveVariant(nextVariant);
      if (CUSTOM_ENGINE_VARIANTS.includes(nextVariant)) {
        setActiveCustomVariant(variantToCustomConfig(nextVariant));
      } else {
        setActiveCustomVariant(null);
      }
      setQuickPlayRequest(prev => ({
        ...req,
        variant: nextVariant,
        key: (prev?.key ?? 0) + 1
      }));
      setPlaySection(req.mode === 'local_2p' ? 'local_2p' : 'arena');
      setActiveTab('play');
    },
    lastTournamentResult,
    initialPlayFenRequest,
    onPlayFromFen: (fen: string) => {
      setActiveVariant('standard');
      setActiveCustomVariant(null);
      setInitialPlayFenRequest(prev => ({ fen, key: (prev?.key ?? 0) + 1 }));
      setPlaySection('arena');
      setActiveTab('play');
    },
    selectedCourseBookId,
    onConsumeSelectedCourseBook: () => setSelectedCourseBookId(null),
    onOpenCourseBook: (bookId?: string) => {
      if (bookId) setSelectedCourseBookId(bookId);
      setActiveTab('courses');
    },
    onOpenVisionTrainer: () => {
      setPuzzlesSection('vision');
      setActiveTab('puzzles');
    },
    selectedReviewGame,
    recommendedPuzzleTheme,
    onStartRecommendedPuzzles: themeName => {
      setRecommendedPuzzleTheme(themeName);
      setPuzzlesSection('tactics');
      setActiveTab('puzzles');
    },
    dailyPuzzleRequestKey,
    onOpenDailyPuzzle: () => {
      setDailyPuzzleRequestKey(k => k + 1);
      setPuzzlesSection('tactics');
      setActiveTab('puzzles');
    },
    dailyReviewQueueRequestKey,
    onOpenDailyReviewQueue: () => {
      setDailyReviewQueueRequestKey(k => k + 1);
      setPuzzlesSection('tactics');
      setActiveTab('puzzles');
    },
    openingLineRequest,
    onPracticeOpeningLine: (lineId: string, contextLabel?: string) => {
      setOpeningLineRequest(prev => ({ lineId, contextLabel, key: (prev?.key ?? 0) + 1 }));
      setLearnSection('openings');
      setActiveTab('learn');
    },
    botChallengeRequest,
    onChallengeAdaptiveBot: (posture, mode, coachId) => {
      const chosenCoach = coachId || profile.settings.activeCoachId || 'coach_mateo';
      setProfile(prev => ({
        ...prev,
        settings: { ...prev.settings, activeCoachId: chosenCoach }
      }));
      setActiveVariant('standard');
      setActiveCustomVariant(null);
      setBotChallengeRequest(prev => ({
        botId: chosenCoach,
        posture,
        mode,
        key: (prev?.key ?? 0) + 1
      }));
      setPlaySection('arena');
      setActiveTab('play');
    },
    onSelectCoach: (coachId: CoachId) => {
      setProfile(prev => ({
        ...prev,
        settings: { ...prev.settings, activeCoachId: coachId }
      }));
    },
    profile,
    matches,
    currentAppTheme,
    displayHeaderRapidElo,
    isOnline,
    achievementStatuses,
    activeToast: toastQueue[0] ?? null,
    onDismissToast: dismissToast,
    isSettingsOpen,
    settingsInitialTab,
    onOpenSettings: tab => {
      setSettingsInitialTab(tab);
      setIsSettingsOpen(true);
    },
    onCloseSettings: () => setIsSettingsOpen(false),
    isShortcutsOpen,
    onOpenShortcuts: () => setIsShortcutsOpen(true),
    onCloseShortcuts: () => setIsShortcutsOpen(false),
    isLegalModalOpen,
    legalInitialTab,
    onOpenLegalModal: (tab = 'privacy') => {
      setLegalInitialTab(tab);
      setIsLegalModalOpen(true);
    },
    onCloseLegalModal: () => setIsLegalModalOpen(false),
    authUser,
    publicProfile,
    isAuthModalOpen,
    authModalFocusDelete,
    onOpenAuthModal: (focusDelete = false) => {
      setAuthModalFocusDelete(Boolean(focusDelete));
      setIsAuthModalOpen(true);
    },
    onCloseAuthModal: () => {
      setIsAuthModalOpen(false);
      setAuthModalFocusDelete(false);
      if (typeof window !== 'undefined' && window.location.search.includes('view=')) {
        const url = new URL(window.location.href);
        url.searchParams.delete('view');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    },
    onPublicProfileUpdated: setPublicProfile,
    onAuthFlowCompleted: handleAuthFlowCompleted,
    onSignedOut: handleSignedOut,
    onAccountDeleted: handleAccountDeleted,
    cloudSyncStatus,
    onTriggerCloudSyncNow: () => runCloudSync({ force: true }),
    cookieConsent,
    isCookieBannerOpen,
    onSelectCookieConsent: handleSelectCookieConsent,
    onCloseCookieBanner: () => setIsCookieBannerOpen(false),
    onSaveGame: handleSaveGame,
    onUpdateMatch: handleUpdateMatch,
    onBatchImportGames: handleBatchImportGames,
    onRunGameReview: handleRunGameReview,
    onImportGame: handleImportGame,
    onUpdatePuzzleElo: handleUpdatePuzzleElo,
    onUpdateSettings: newSettings =>
      setProfile(prev => ({ ...prev, settings: newSettings })),
    onToggleShortcutSetting: (key, value) =>
      setProfile(prev => ({
        ...prev,
        settings: { ...prev.settings, [key]: value }
      })),
    onUpdateProfile: patch =>
      setProfile(prev => ({
        ...prev,
        username: patch.username !== undefined ? patch.username : prev.username,
        title: patch.title !== undefined ? patch.title : prev.title
      })),
    onRestoreDataPayload: (payload: unknown) => {
      const p = payload as { profile?: UserProfile; matches?: GameHistoryItem[] } | null;
      if (p?.profile) {
        const rawSettings = (p.profile.settings || {}) as Partial<UserSettings>;
        setProfile({
          ...p.profile,
          settings: normalizeThemeSettings({
            ...DEFAULT_SETTINGS,
            ...rawSettings,
            themeMigratedCarbonVolt: rawSettings.themeMigratedCarbonVolt,
            themeMigratedObsidian: rawSettings.themeMigratedObsidian,
            themeMigratedInkVermilion: rawSettings.themeMigratedInkVermilion,
            themeMigratedStudioCharcoal: rawSettings.themeMigratedStudioCharcoal,
            autoQueenMigratedOff: rawSettings.autoQueenMigratedOff
          })
        });
      }
      if (p?.matches) {
        matchesModifiedLocallyRef.current = true;
        setMatches(p.matches);
      }
    },
    onResetLocalData: handleResetLocalData,
    onGlobalHelpAction: handleGlobalHelpAction
  };

  return (
    <ThemeProvider settings={profile.settings}>
      {storageIssue && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-[90] max-w-sm rounded-xl border px-3.5 py-2.5 shadow-lg flex items-start gap-2.5 text-xs"
          style={{
            backgroundColor: 'var(--gm-card)',
            borderColor: 'color-mix(in srgb, #f43f5e 45%, var(--gm-border))',
            color: 'var(--gm-text)'
          }}
        >
          <div className="flex-1 leading-snug">
            <div className="font-bold text-rose-500">
              {storageIssue.quotaExceeded ? 'Storage Quota Exceeded' : 'Storage Save Issue'}
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: 'var(--gm-text-2)' }}>{storageIssue.message}</div>
          </div>
          <button
            type="button"
            onClick={() => {
              clearLastStorageIssue();
              setStorageIssue(null);
            }}
            className="px-2 py-0.5 rounded border border-rose-400/40 text-[11px] font-bold hover:opacity-80 cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
      <OfflineSyncBanner
        onRetryPending={() => {
          void runCloudSync({ force: true });
        }}
        onReviewConflict={() => {
          setIsSettingsOpen(true);
        }}
      />
      <DesktopView {...viewProps} />
      <AndroidUpdateBanner />
    </ThemeProvider>
  );
}
