import {
  UserProfile,
  GameHistoryItem,
  UserSettings,
  VariantId,
  CustomVariantConfig,
  AppThemeId,
  OpponentMode,
  CoachId
} from '../types/chess';
import { LocalAuthUser } from '../services/localAuthService';
import { LegalTab } from './LegalModal';
import { SearchActionTarget } from '../engine/globalSearch';
import { AchievementDef, AchievementStatus } from '../engine/achievements';
import { AdaptivePosture } from '../engine/adaptiveBot';
import { AppThemeConfig } from '../theme/themes';
import { OnlinePlayerPublic } from '../engine/onlineClassic';
import type { AuthFlowResult } from './AuthModal';
import { CookieConsentRecord } from './CookieConsentBanner';
import { TournamentMatchLaunch } from './TournamentView';

export type AppTab = 'home' | 'play' | 'puzzles' | 'learn' | 'analyze' | 'courses';

export type PlaySection = 'arena' | 'local_2p' | 'variants' | 'tournaments' | 'engines';
export type PuzzlesSection = 'tactics' | 'battle' | 'vision' | 'solo';
export type LearnSection = 'coaches' | 'guess_gm' | 'openings' | 'traps' | 'studies' | 'endgames';
export type AnalyzeSection = 'overview' | 'blunders' | 'scouting' | 'review' | 'batch' | 'board' | 'editor';

export interface QuickPlayRequest {
  presetId: string;
  mode: OpponentMode;
  variant?: VariantId;
  botId?: string;
  tournamentLaunch?: TournamentMatchLaunch;
  key: number;
}

export interface AppViewProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onSelectNavTab: (tab: AppTab) => void;

  playSection: PlaySection;
  onSelectPlaySection: (section: PlaySection) => void;
  puzzlesSection: PuzzlesSection;
  onSelectPuzzlesSection: (section: PuzzlesSection) => void;
  learnSection: LearnSection;
  onSelectLearnSection: (section: LearnSection) => void;
  analyzeSection: AnalyzeSection;
  onSelectAnalyzeSection: (section: AnalyzeSection) => void;

  activeVariant: VariantId;
  activeCustomVariant: CustomVariantConfig | null;
  variantsSubTab: 'catalog' | 'custom';
  studioSeedConfig: CustomVariantConfig | null;
  onSelectVariantToPlay: (variantId: VariantId) => void;
  onPlayCustomInArena: (config: CustomVariantConfig) => void;
  onEditVariantRules: (config: CustomVariantConfig) => void;

  quickPlayRequest: QuickPlayRequest | null;
  onQuickPlay: (req: Omit<QuickPlayRequest, 'key'>) => void;
  lastTournamentResult: {
    tournamentId: string;
    outcome: 'win' | 'draw' | 'loss';
    berserk: boolean;
    opponentBotId: string;
    key: number;
  } | null;

  initialPlayFenRequest: { fen: string; key: number } | null;
  onPlayFromFen: (fen: string) => void;

  selectedCourseBookId?: string | null;
  onConsumeSelectedCourseBook?: () => void;
  onOpenCourseBook?: (bookId?: string) => void;

  onOpenVisionTrainer: () => void;

  selectedReviewGame: GameHistoryItem | null;
  recommendedPuzzleTheme?: string;
  onStartRecommendedPuzzles: (themeName: string) => void;
  dailyPuzzleRequestKey: number;
  onOpenDailyPuzzle: () => void;
  dailyReviewQueueRequestKey?: number;
  onOpenDailyReviewQueue?: () => void;
  openingLineRequest?: { lineId: string; contextLabel?: string; key: number } | null;
  onPracticeOpeningLine?: (lineId: string, contextLabel?: string) => void;

  botChallengeRequest: {
    botId: string;
    posture?: AdaptivePosture;
    mode?: OpponentMode;
    key: number;
  } | null;
  onChallengeAdaptiveBot: (posture: AdaptivePosture, mode: OpponentMode, coachId?: CoachId) => void;
  onSelectCoach?: (coachId: CoachId) => void;

  profile: UserProfile;
  matches: GameHistoryItem[];
  currentAppTheme: AppThemeConfig;
  isLightMode: boolean;
  displayHeaderRapidElo: number;
  isOnline: boolean;

  achievementStatuses: AchievementStatus[];
  activeToast: AchievementDef | null;
  onDismissToast: () => void;

  isSettingsOpen: boolean;
  settingsInitialTab?: 'customization' | 'gameplay' | 'sync' | 'dlc';
  onOpenSettings: (tab?: 'customization' | 'gameplay' | 'sync' | 'dlc') => void;
  onCloseSettings: () => void;

  isShortcutsOpen: boolean;
  onOpenShortcuts: () => void;
  onCloseShortcuts: () => void;

  isLegalModalOpen: boolean;
  legalInitialTab: LegalTab;
  onOpenLegalModal: (tab?: LegalTab) => void;
  onCloseLegalModal: () => void;

  authUser: LocalAuthUser | null;
  publicProfile: OnlinePlayerPublic | null;
  defaultSettings: UserSettings;
  seedProfile: UserProfile;
  isAuthModalOpen: boolean;
  authModalFocusDelete: boolean;
  onOpenAuthModal: (focusDelete?: boolean) => void;
  onCloseAuthModal: () => void;
  onPublicProfileUpdated: (profile: OnlinePlayerPublic) => void;
  onAuthFlowCompleted: (result: AuthFlowResult) => Promise<void>;
  onSignedOut: () => void;
  onAccountDeleted: () => void;

  cookieConsent: CookieConsentRecord | null;
  isCookieBannerOpen: boolean;
  onSelectCookieConsent: (choice: 'all' | 'essential') => void;
  onReopenCookieBanner: () => void;
  onCloseCookieBanner: () => void;

  onSaveGame: (newGame: GameHistoryItem) => void;
  onUpdateMatch: (updatedGame: GameHistoryItem) => void;
  onBatchImportGames: (newGames: GameHistoryItem[]) => void;
  onRunGameReview: (game: GameHistoryItem) => void;
  onImportGame: (game: GameHistoryItem) => void;
  onUpdatePuzzleElo: (
    newElo: number,
    solved?: boolean,
    glicko?: { rd: number; volatility: number }
  ) => void;
  onUpdateSettings: (newSettings: UserSettings) => void;
  onToggleColorMode: () => void;
  onSelectAppTheme: (themeId: AppThemeId) => void;
  onToggleShortcutSetting: (key: 'keyboardControl' | 'notationInput', value: boolean) => void;
  onUpdateProfile: (patch: { username?: string; title?: string }) => void;
  onRestoreDataPayload: (payload: unknown) => void;
  onResetLocalData: () => void;
  onGlobalHelpAction: (target: SearchActionTarget) => void;
}
