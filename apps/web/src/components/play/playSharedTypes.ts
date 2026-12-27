import React from 'react';
import { Chess, Square } from 'chess.js';
import {
  CustomVariantConfig,
  GameHistoryItem,
  MoveAnalysis,
  OpponentMode,
  PieceColor,
  PieceType,
  UserSettings,
  VariantDefinition,
  VariantId
} from '../../types/chess';
import { AdaptiveBotResolution, AdaptivePosture } from '../../engine/adaptiveBot';
import { CoachDefinition } from '../../engine/coaches';
import { CustomGameState } from '../../engine/customVariantEngine';
import { CustomBoardMoveTarget, QueuedPremove, TapAnnotationTool } from '../ChessBoard';
import { TickerMoveItem } from '../MobileNativeUI';
import { BotProfile, GameOverResult } from '../../engine/chessEngine';
import { AppThemeConfig } from '../../theme/themes';
import { OpeningInfo } from '../../engine/openings';
import { PersistedActiveMatch } from '../../hooks/useActiveMatchPersistence';

export interface TimePreset {
  id: string;
  label: string;
  seconds: number;
  increment: number;
  unlimited?: boolean;
}

export const TIME_PRESETS: TimePreset[] = [
  { id: 'bullet_1_0', label: 'Bullet 1 + 0', seconds: 60, increment: 0 },
  { id: 'bullet_2_1', label: 'Bullet 2 + 1', seconds: 120, increment: 1 },
  { id: 'blitz_3_0', label: 'Blitz 3 + 0', seconds: 180, increment: 0 },
  { id: 'blitz_3_2', label: 'Blitz 3 + 2', seconds: 180, increment: 2 },
  { id: 'blitz_5_0', label: 'Blitz 5 + 0', seconds: 300, increment: 0 },
  { id: 'rapid_10_0', label: 'Rapid 10 + 0', seconds: 600, increment: 0 },
  { id: 'rapid_15_10', label: 'Rapid 15 + 10', seconds: 900, increment: 10 },
  { id: 'timeless', label: '∞ Timeless', seconds: 0, increment: 0, unlimited: true }
];

export interface OpeningStarter {
  id: string;
  label: string;
  moves: string[];
}

export const OPENING_STARTERS: OpeningStarter[] = [
  { id: 'default', label: 'Standard Start', moves: [] },
  { id: 'italian', label: 'Italian Game (C50)', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'] },
  { id: 'sicilian_najdorf', label: 'Sicilian Najdorf (B90)', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'] },
  { id: 'ruy_lopez', label: 'Ruy Lopez (C70)', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'] },
  { id: 'queens_gambit', label: "Queen's Gambit (D06)", moves: ['d4', 'd5', 'c4', 'e6'] },
  { id: 'london', label: 'London System (D02)', moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3'] },
  { id: 'kings_indian', label: "King's Indian (E60)", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7'] },
  { id: 'french', label: 'French Defense (C11)', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3'] }
];

export type AssistPreset = 'coach' | 'standard' | 'challenge' | 'custom';

export interface LiveCoachLesson {
  ply: number;
  san: string;
  mover: 'player' | 'ai';
  classification: MoveAnalysis['classification'];
  moveAccuracy: number;
  bestMoveSan: string;
  bestMoveFrom: Square;
  bestMoveTo: Square;
  pvSan: string[];
  evalLabel: string;
  commentary: string;
  opponentIntent?: string;
  opponentReplyNote?: string;
  threats: string[];
  fenBefore: string;
  evalBeforeCp: number;
  evalAfterCp: number;
  aiDeepNote?: {
    headline: string;
    whyMoveWorkedOrFailed: string;
    bestMoveIdea: string;
    coachTip: string;
    source: 'gemini' | 'local';
  } | null;
}

export interface SparringRetryPrompt {
  playedSan: string;
  classification: MoveAnalysis['classification'];
  moveAccuracy: number;
  evalLossCp: number;
  bestMoveSan: string;
  bestMoveFrom: Square;
  bestMoveTo: Square;
  pvSan: string[];
  reason: string;
  fenAfter: string;
}

export type PendingHumanMove =
  | {
      kind: 'standard';
      from: Square;
      to: Square;
      promotion?: string;
      san: string;
    }
  | {
      kind: 'custom';
      moveTarget: CustomBoardMoveTarget;
      fromAlg: string;
      toAlg: string;
      san: string;
    };

export type DropPieceType = 'p' | 'n' | 'b' | 'r' | 'q';

export interface PlaySharedViewProps {
  viewRef: React.RefObject<HTMLDivElement | null>;
  theme: AppThemeConfig;
  settings: UserSettings;
  onUpdateSettings?: (newSettings: UserSettings) => void;
  hideBoardPlating: boolean;

  // Navigation & Sheets
  openMoreSheet: () => void;
  mobileSheet: 'none' | 'setup' | 'coach' | 'moves' | 'match';
  setMobileSheet: React.Dispatch<React.SetStateAction<'none' | 'setup' | 'coach' | 'moves' | 'match'>>;
  showSetupModal: boolean;
  setShowSetupModal: React.Dispatch<React.SetStateAction<boolean>>;
  showVariantModal: boolean;
  setShowVariantModal: React.Dispatch<React.SetStateAction<boolean>>;
  rightTab: 'moves' | 'coach';
  setRightTab: React.Dispatch<React.SetStateAction<'moves' | 'coach'>>;

  // Mode, Opponent, Variant & Opening
  opponentMode: OpponentMode;
  setOpponentMode: React.Dispatch<React.SetStateAction<OpponentMode>>;
  isVsAI: boolean;
  effectiveBot: BotProfile;
  selectedBot: BotProfile;
  setSelectedBot: React.Dispatch<React.SetStateAction<BotProfile>>;
  rawSelectedBotRef: React.MutableRefObject<BotProfile>;
  selectedBotRef: React.MutableRefObject<BotProfile>;
  showCharacterModal: boolean;
  setShowCharacterModal: React.Dispatch<React.SetStateAction<boolean>>;
  showCustomElo: boolean;
  setShowCustomElo: React.Dispatch<React.SetStateAction<boolean>>;
  customEloInput: number;
  setCustomEloInput: React.Dispatch<React.SetStateAction<number>>;
  adaptiveResolution: AdaptiveBotResolution;
  adaptivePosture: AdaptivePosture;
  setAdaptivePosture: React.Dispatch<React.SetStateAction<AdaptivePosture>>;
  adaptivePostureRef: React.MutableRefObject<AdaptivePosture>;
  playerRapidElo: number;
  recentGames: GameHistoryItem[];
  defeatedBotIds: string[];

  selectedVariant: VariantId;
  variantDef: VariantDefinition;
  activeCustomConfig: CustomVariantConfig | null;
  activeTitle: string;
  isCustomMode: boolean;
  customState: CustomGameState | null;
  chess: Chess;
  startFenForReplay: string;
  detectedOpening: OpeningInfo | null;
  openingId: string;
  handleSelectOpeningStarter: (id: string) => void;

  // Color, Flip & Zen
  sidePreference: 'w' | 'b' | 'random';
  setSidePreference: React.Dispatch<React.SetStateAction<'w' | 'b' | 'random'>>;
  playerColor: PieceColor;
  setPlayerColor: React.Dispatch<React.SetStateAction<PieceColor>>;
  setIsFlipped: React.Dispatch<React.SetStateAction<boolean>>;
  effectiveIsFlipped: boolean;
  activeTurn: PieceColor;
  zenMode: boolean;
  setZenMode: React.Dispatch<React.SetStateAction<boolean>>;

  // Dropdown menus
  showPlayModeMenu: boolean;
  setShowPlayModeMenu: React.Dispatch<React.SetStateAction<boolean>>;
  playModeMenuRef: React.RefObject<HTMLDivElement | null>;
  showTimeMenu: boolean;
  setShowTimeMenu: React.Dispatch<React.SetStateAction<boolean>>;
  timeMenuRef: React.RefObject<HTMLDivElement | null>;
  showAssistsMenu: boolean;
  setShowAssistsMenu: React.Dispatch<React.SetStateAction<boolean>>;
  assistsMenuRef: React.RefObject<HTMLDivElement | null>;

  // Time Controls
  selectedPresetId: string;
  timeControlName: string;
  initialTimeSec: number;
  incrementSec: number;
  isTimeless: boolean;
  clockRunning: boolean;
  clockPaused: boolean;
  setClockPaused: React.Dispatch<React.SetStateAction<boolean>>;
  applyTimePreset: (presetId: string) => void;
  showCustomTime: boolean;
  setShowCustomTime: React.Dispatch<React.SetStateAction<boolean>>;
  customMinutesInput: number;
  setCustomMinutesInput: React.Dispatch<React.SetStateAction<number>>;
  customIncInput: number;
  setCustomIncInput: React.Dispatch<React.SetStateAction<number>>;
  applyCustomTime: () => void;

  // Eval & Moves
  evalHidden: boolean;
  liveEvalAllowed: boolean;
  displayedEvalScore: number;
  displayedEvalDepth?: number;
  displayedGameOverResult: GameOverResult | null;
  isEvaluating: boolean;
  analyzedMoves: MoveAnalysis[];
  tickerMoves: TickerMoveItem[];
  reviewPly: number | null;
  setReviewPly: React.Dispatch<React.SetStateAction<number | null>>;
  liveAccWhite: number | null;
  liveAccBlack: number | null;

  // Board & Plate Renderers
  renderOpponentPlate: (compactEdge?: boolean, overrideWidthPx?: number) => React.ReactNode;
  renderPlayerPlate: (compactEdge?: boolean, overrideWidthPx?: number) => React.ReactNode;
  renderBoardElement: (edgeToEdgeMode: boolean, offsetPx?: number, exactSizePx?: number) => React.ReactNode;
  phoneLockedBoardOffsetPx: number;

  // Assists, Coaching & Sparring
  assistPreset: AssistPreset;
  applyAssistPreset: (preset: 'coach' | 'standard' | 'challenge') => void;
  setAssistPreset: React.Dispatch<React.SetStateAction<AssistPreset>>;
  hintsEnabled: boolean;
  setHintsEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  undosEnabled: boolean;
  setUndosEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  liveTipsEnabled: boolean;
  setLiveTipsEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  showThreats: boolean;
  setShowThreats: React.Dispatch<React.SetStateAction<boolean>>;
  sparringMode: boolean;
  setSparringMode: React.Dispatch<React.SetStateAction<boolean>>;

  hintText: string | null;
  setHintText: React.Dispatch<React.SetStateAction<string | null>>;
  setHintArrow: React.Dispatch<React.SetStateAction<{ from: string; to: string } | null>>;
  inlineCoachVisible: boolean;
  inlineCoachMessage: string;
  setInlineHintDismissed: React.Dispatch<React.SetStateAction<boolean>>;
  tapAnnotationTool: TapAnnotationTool;
  setTapAnnotationTool: React.Dispatch<React.SetStateAction<TapAnnotationTool>>;

  activeCoach: CoachDefinition;
  coachLesson: LiveCoachLesson | null;
  liveCoachTip: { title: string; body: string; tone: 'good' | 'info' | 'warn' } | null;
  setLiveCoachTip: React.Dispatch<React.SetStateAction<{ title: string; body: string; tone: 'good' | 'info' | 'warn' } | null>>;
  loadingCoachDeep: boolean;
  coachDeepError: string | null;
  loadingCoachOffline: boolean;
  coachHintStep: number;
  threatenedSquares: Square[];

  pendingSparringRetry: SparringRetryPrompt | null;
  lastSparringGrade: {
    san: string;
    classification: MoveAnalysis['classification'];
    moveAccuracy: number;
    evalLabel: string;
  } | null;

  // Contextual Play Strips (Confirm, Crazyhouse, Premoves, Notation)
  pendingHumanMove: PendingHumanMove | null;
  setPendingHumanMove: React.Dispatch<React.SetStateAction<PendingHumanMove | null>>;
  confirmPendingHumanMove: () => void;
  crazyhousePocket: { w: DropPieceType[]; b: DropPieceType[] };
  selectedDropPiece: DropPieceType | null;
  setSelectedDropPiece: React.Dispatch<React.SetStateAction<DropPieceType | null>>;
  selectedCustomDropPiece: PieceType | null;
  setSelectedCustomDropPiece: React.Dispatch<React.SetStateAction<PieceType | null>>;
  premoveQueue: QueuedPremove[];
  handleUndoLastPremove: () => void;
  handleCancelPremoves: () => void;

  notationText: string;
  setNotationText: React.Dispatch<React.SetStateAction<string>>;
  notationError: string | null;
  setNotationError: React.Dispatch<React.SetStateAction<string | null>>;
  notationSuggestions: string[];
  notationInputRef: React.RefObject<HTMLInputElement | null>;
  isPlacingDuck: boolean;
  executeNotationMove: (text: string) => void;

  // FEN & PGN
  showFenTools: boolean;
  setShowFenTools: React.Dispatch<React.SetStateAction<boolean>>;
  fenInput: string;
  setFenInput: React.Dispatch<React.SetStateAction<string>>;
  fenStatus: string | null;
  setFenStatus: React.Dispatch<React.SetStateAction<string | null>>;
  copiedFen: boolean;
  copiedPgn: boolean;
  handleCopyPgn: () => void;
  handleCopyFen: () => void;
  handleLoadFen: (e: React.FormEvent) => void;
  buildMoveTextFromList: (moves: MoveAnalysis[]) => string;

  // Actions
  startNewGame: (
    variantId?: VariantId,
    forcedCustom?: CustomVariantConfig | null,
    forcedColor?: PieceColor,
    forcedOpeningId?: string,
    forcedOpponentMode?: OpponentMode,
    forcedInitialTimeSec?: number
  ) => void;
  handleGetHint: () => void;
  handleTakeback: () => void;
  handleRequestDraw: () => void;
  finishGame: (result: '1-0' | '0-1' | '1/2-1/2', reason: string) => void;
  handleSparringRetryMove: () => void;
  handleSparringPlayOn: () => void;
  handleAskCoachDeepLive: () => void;
  handleUseLocalDeepLive: () => void;
  handleCoachStepHint: () => void;

  gameOverResult: { result: '1-0' | '0-1' | '1/2-1/2'; reason: string } | null;
  setGameOverResult: React.Dispatch<React.SetStateAction<{ result: '1-0' | '0-1' | '1/2-1/2'; reason: string } | null>>;
  onRunGameReview: (game: GameHistoryItem) => void;

  // Crash Recovery Resume Banner
  pendingResumeMatch: PersistedActiveMatch | null;
  handleResumePendingMatch: () => void;
  handleDiscardPendingMatch: () => void;
}
