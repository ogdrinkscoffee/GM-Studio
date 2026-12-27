import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Chess, Square } from 'chess.js';
import {
  VariantId,
  PieceColor,
  PieceType,
  MoveAnalysis,
  GameHistoryItem,
  UserSettings,
  CustomVariantConfig,
  OpponentMode,
  CoachId
} from '../types/chess';
import { QuickPlayRequest } from './AppViewProps';
import {
  AI_BOT_PROFILES,
  BotProfile,
  formatEvaluation,
  GameOverResult,
  calculateAccuracyFromMoves,
  getThreatenedSquares,
  computeHumanThinkDelayMs
} from '../engine/chessEngine';
import {
  AdaptivePosture,
  loadDefeatedBots,
  recordDefeatedBot,
  resolveAdaptiveBot
} from '../engine/adaptiveBot';
import {
  formatCoachMoveVoice,
  getCoachDefinition,
  isCoachBotId,
  pickCoachOpeningMove
} from '../engine/coaches';
import { PROGRESS_EVENT } from '../engine/progressEvents';
import { hasOpenModalDialog, resolvePlayViewShortcut } from '../engine/keyboardShortcuts';
import { buildClientLocalMoveExplanation } from '../engine/localCoach';
import { engineAnalyzeCustomMove, engineAnalyzeMove, engineGetAIMove, engineGetCustomAIMove, engineSearch, engineSearchCustom, resetEngineWorkers, warmUpEngine } from '../engine/engineClient';
import { isEngineWorkerError } from '../engine/engineGuard';
import { AutomaticDrawReason, ClaimableDrawReason, evaluateDrawState } from '../engine/drawRules';
import { readErrorFromResponse } from '../utils/problemDetails';
import {
  CHESS_VARIANTS,
  checkKingOfTheHillWin,
  checkRacingKingsWin,
  STOCKFISH_VARIANTS,
  generateChess960Fen,
  generateTranscendentalFen
} from '../engine/variants';
import {
  CustomGameState,
  CUSTOM_ENGINE_VARIANTS,
  getAllLegalMoves,
  executeCustomMove,
  getCustomAIMove,
  evaluateCustomState,
  findKingPosition,
  isKingInCheck,
  variantToCustomConfig,
  coordsToSquare,
  createCustomGameState,
  chooseSmartDuckPos
} from '../engine/customVariantEngine';
import { loadChessLenient, quickVariantStaticEval, replayCustomHistory, replayVariantHistory } from '../engine/variantReplay';
import { ChessBoard, CustomBoardMoveTarget, QueuedPremove, TapAnnotationTool } from './ChessBoard';
import { CLASSIFICATION_META } from './MoveClassificationBadge';
import { ChessPieceIcon } from './ChessPieces';
import { BotCharacterAvatar } from './BotCharacterAvatar';
import { sounds } from '../utils/sound';
import { useAppTheme, useBoardRuntime } from '../context/ThemeContext';
import { AccountAvatar } from './GoogleAvatar';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { computeLockedBoardOffsetPx, useViewportInfo } from '../hooks/useViewportTier';
import {
  TickerMoveItem,
  useImmersiveBoardMode,
  useMobileShell
} from './MobileNativeUI';
import { detectOpening, getOpeningContinuations, isSanSequenceInOpeningBook } from '../engine/openings';
import { LocalAuthUser } from '../services/localAuthService';
import { OnlinePlayerPublic } from '../engine/onlineClassic';
import {
  AssistPreset,
  DropPieceType,
  LiveCoachLesson,
  OPENING_STARTERS,
  PendingHumanMove,
  PlaySharedViewProps,
  SparringRetryPrompt,
  TIME_PRESETS
} from './play/playSharedTypes';
import { PlayMobileView } from './play/PlayMobileView';
import { PlayTabletView } from './play/PlayTabletView';
import { PlayDesktopView } from './play/PlayDesktopView';
import {
  PersistedActiveMatch,
  loadActiveMatchSnapshot,
  resolveBoardFlippedForMatch,
  useActiveMatchPersistence
} from '../hooks/useActiveMatchPersistence';

function formatAutoDrawReason(reason: AutomaticDrawReason | null): string {
  switch (reason) {
    case 'stalemate':
      return 'stalemate';
    case 'insufficient_material':
      return 'draw (insufficient material)';
    case 'fivefold_repetition':
      return 'draw (fivefold repetition)';
    case 'seventyfive_move':
      return 'draw (75-move rule)';
    default:
      return 'draw';
  }
}

function formatClaimableDrawNotice(reasons: ClaimableDrawReason[]): string {
  const label = reasons.includes('threefold_repetition')
    ? 'threefold repetition'
    : '50-move rule';
  return `Draw claimable (${label}) — click Draw to claim.`;
}

function isMandatoryChessGameOver(board: Chess): boolean {
  if (board.isCheckmate()) return true;
  return evaluateDrawState(board).isAutomaticDraw;
}

interface PlayViewProps {
  initialVariant?: VariantId;
  customVariantConfig?: CustomVariantConfig | null;
  settings: UserSettings;
  playerRapidElo?: number;
  recentGames?: GameHistoryItem[];
  botChallengeRequest?: {
    botId: string;
    posture?: AdaptivePosture;
    mode?: OpponentMode;
    key: number;
  } | null;
  quickPlayRequest?: QuickPlayRequest | null;
  initialFenRequest?: { fen: string; key: number } | null;
  onSaveGame: (game: GameHistoryItem) => void;
  onRunGameReview: (game: GameHistoryItem) => void;
  onUpdateSettings?: (newSettings: UserSettings) => void;
  onEditVariantRules?: (config: CustomVariantConfig) => void;
  authUser?: LocalAuthUser | null;
  publicProfile?: OnlinePlayerPublic | null;
  onOpenAuthModal?: () => void;
  initialOpponentMode?: OpponentMode;
}

export const PlayView: React.FC<PlayViewProps> = ({
  initialVariant = 'standard',
  customVariantConfig = null,
  settings,
  playerRapidElo = 1450,
  recentGames = [],
  botChallengeRequest = null,
  quickPlayRequest = null,
  initialFenRequest = null,
  onSaveGame,
  onRunGameReview,
  onUpdateSettings,
  authUser = null,
  publicProfile = null,
  onOpenAuthModal: _onOpenAuthModal,
  initialOpponentMode = 'ai'
}) => {
  const { theme } = useAppTheme();
  const { hideBoardPlating } = useBoardRuntime();
  const viewRef = useSpatialView<HTMLDivElement>();
  const { openMoreSheet } = useMobileShell();
  const {
    height: viewportHeight,
    isPhone: isPhoneViewport,
    isTablet: isTabletViewport
  } = useViewportInfo();
  const [mobileSheet, setMobileSheet] = useState<'none' | 'setup' | 'coach' | 'moves' | 'match'>('none');
  const [rightTab, setRightTab] = useState<'moves' | 'coach'>(() =>
    initialOpponentMode === 'coach' ? 'coach' : 'moves'
  );
  const [selectedVariant, setSelectedVariant] = useState<VariantId>(initialVariant);
  const [activeCustomConfig, setActiveCustomConfig] = useState<CustomVariantConfig | null>(() => {
    if (customVariantConfig) return customVariantConfig;
    if (CUSTOM_ENGINE_VARIANTS.includes(initialVariant)) {
      return variantToCustomConfig(initialVariant);
    }
    return null;
  });

  const [opponentMode, setOpponentMode] = useState<OpponentMode>(initialOpponentMode);
  const [selectedBot, setSelectedBot] = useState<BotProfile>(
    () => AI_BOT_PROFILES.find(b => b.id === 'bot_viktor') || AI_BOT_PROFILES[0]
  );
  const [adaptivePosture, setAdaptivePosture] = useState<AdaptivePosture>('auto');
  const [defeatedBotIds, setDefeatedBotIds] = useState<string[]>(() => loadDefeatedBots());
  const [showCustomElo, setShowCustomElo] = useState<boolean>(false);
  const [customEloInput, setCustomEloInput] = useState<number>(1250);
  const [sidePreference, setSidePreference] = useState<'w' | 'b' | 'random'>('w');
  const [playerColor, setPlayerColor] = useState<PieceColor>('w');
  const [isFlipped, setIsFlipped] = useState<boolean>(false);

  // Match assists & coach preferences
  const [assistPreset, setAssistPreset] = useState<AssistPreset>('standard');
  const [hintsEnabled, setHintsEnabled] = useState<boolean>(true);
  const [undosEnabled, setUndosEnabled] = useState<boolean>(true);
  const [liveTipsEnabled, setLiveTipsEnabled] = useState<boolean>(true);
  const [showThreats, setShowThreats] = useState<boolean>(false);
  const [showAssistsMenu, setShowAssistsMenu] = useState<boolean>(false);
  const [showPlayModeMenu, setShowPlayModeMenu] = useState<boolean>(false);
  const [showTimeMenu, setShowTimeMenu] = useState<boolean>(false);
  const [showCharacterModal, setShowCharacterModal] = useState<boolean>(false);
  const [showSetupModal, setShowSetupModal] = useState<boolean>(false);
  const [showVariantModal, setShowVariantModal] = useState<boolean>(false);
  const [zenMode, setZenMode] = useState<boolean>(false);
  const [liveCoachTip, setLiveCoachTip] = useState<{
    title: string;
    body: string;
    tone: 'good' | 'info' | 'warn';
  } | null>(null);
  const [coachLesson, setCoachLesson] = useState<LiveCoachLesson | null>(null);
  const [loadingCoachDeep, setLoadingCoachDeep] = useState<boolean>(false);
  const [coachDeepError, setCoachDeepError] = useState<string | null>(null);
  const [loadingCoachOffline, setLoadingCoachOffline] = useState<boolean>(false);
  const [coachHintStep, setCoachHintStep] = useState<number>(0);
  const [sparringMode, setSparringMode] = useState<boolean>(false);
  const [pendingSparringRetry, setPendingSparringRetry] = useState<SparringRetryPrompt | null>(null);
  const [lastSparringGrade, setLastSparringGrade] = useState<{
    san: string;
    classification: MoveAnalysis['classification'];
    moveAccuracy: number;
    evalLabel: string;
  } | null>(null);
  const assistsMenuRef = useRef<HTMLDivElement | null>(null);
  const playModeMenuRef = useRef<HTMLDivElement | null>(null);
  const timeMenuRef = useRef<HTMLDivElement | null>(null);

  // Time controls
  const [selectedPresetId, setSelectedPresetId] = useState<string>('rapid_10_0');
  const [isTimeless, setIsTimeless] = useState<boolean>(false);
  const [showCustomTime, setShowCustomTime] = useState<boolean>(false);
  const [customMinutesInput, setCustomMinutesInput] = useState<number>(7);
  const [customIncInput, setCustomIncInput] = useState<number>(3);
  const [timeControlName, setTimeControlName] = useState<string>('Rapid 10 + 0');
  const [initialTimeSec, setInitialTimeSec] = useState<number>(600);
  const [incrementSec, setIncrementSec] = useState<number>(0);

  const [whiteTime, setWhiteTime] = useState<number>(600);
  const [blackTime, setBlackTime] = useState<number>(600);
  const [clockRunning, setClockRunning] = useState<boolean>(false);
  const [clockPaused, setClockPaused] = useState<boolean>(false);

  const variantDef = CHESS_VARIANTS.find(v => v.id === selectedVariant) || CHESS_VARIANTS[0];

  const createInitialChess = (variant: VariantId) => {
    if (variant === 'chess960') {
      try {
        return new Chess(generateChess960Fen());
      } catch {
        return new Chess();
      }
    }
    if (variant === 'transcendental') {
      try {
        return new Chess(generateTranscendentalFen());
      } catch {
        return new Chess();
      }
    }
    const v = CHESS_VARIANTS.find(item => item.id === variant);
    if (v?.startFen) {
      try {
        return new Chess(v.startFen);
      } catch {
        return new Chess();
      }
    }
    return new Chess();
  };

  const [chess, setChess] = useState<Chess>(() => createInitialChess(selectedVariant));
  const [customState, setCustomState] = useState<CustomGameState | null>(() =>
    activeCustomConfig ? createCustomGameState(activeCustomConfig) : null
  );

  const [openingId, setOpeningId] = useState<string>('default');
  const [startFenForReplay, setStartFenForReplay] = useState<string>(() => createInitialChess(selectedVariant).fen());
  const [reviewPly, setReviewPly] = useState<number | null>(null);

  const [crazyhousePocket, setCrazyhousePocket] = useState<{ w: DropPieceType[]; b: DropPieceType[] }>({ w: [], b: [] });
  const crazyhousePocketRef = useRef<{ w: DropPieceType[]; b: DropPieceType[] }>({ w: [], b: [] });
  const [selectedDropPiece, setSelectedDropPiece] = useState<DropPieceType | null>(null);
  const [selectedCustomDropPiece, setSelectedCustomDropPiece] = useState<PieceType | null>(null);
  const standardFenStackRef = useRef<string[]>([]);
  const crazyhousePocketStackRef = useRef<{ w: DropPieceType[]; b: DropPieceType[] }[]>([]);
  const customHistoryStackRef = useRef<CustomGameState[]>([]);

  const [premoveQueue, setPremoveQueue] = useState<QueuedPremove[]>([]);
  const premoveQueueRef = useRef<QueuedPremove[]>([]);
  const updatePremoveQueue = (updater: QueuedPremove[] | ((prev: QueuedPremove[]) => QueuedPremove[])) => {
    const next = typeof updater === 'function' ? updater(premoveQueueRef.current) : updater;
    premoveQueueRef.current = next;
    setPremoveQueue(next);
  };

  const [evalScore, setEvalScore] = useState<number>(0);
  const [initialEvalScore, setInitialEvalScore] = useState<number>(0);
  const [evalDepth, setEvalDepth] = useState<number>(0);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [hintArrow, setHintArrow] = useState<{ from: string; to: string } | null>(null);
  const [hintText, setHintText] = useState<string | null>(null);
  const [pendingHumanMove, setPendingHumanMove] = useState<PendingHumanMove | null>(null);
  const [tapAnnotationTool, setTapAnnotationTool] = useState<TapAnnotationTool>('off');
  const [, setInlineHintDismissed] = useState<boolean>(false);

  const [checksWhite, setChecksWhite] = useState<number>(0);
  const [checksBlack, setChecksBlack] = useState<number>(0);
  const checksWhiteRef = useRef<number>(0);
  const checksBlackRef = useRef<number>(0);
  const [duckSquare, setDuckSquare] = useState<Square | null>(null);
  const [isPlacingDuck, setIsPlacingDuck] = useState<boolean>(false);

  const [analyzedMoves, setAnalyzedMoves] = useState<MoveAnalysis[]>([]);
  const [copiedPgn, setCopiedPgn] = useState<boolean>(false);
  const [copiedFen, setCopiedFen] = useState<boolean>(false);
  const [showFenTools, setShowFenTools] = useState<boolean>(false);
  const [fenInput, setFenInput] = useState<string>('');
  const [fenStatus, setFenStatus] = useState<string | null>(null);
  const [notationText, setNotationText] = useState<string>('');
  const [notationError, setNotationError] = useState<string | null>(null);
  const notationInputRef = useRef<HTMLInputElement | null>(null);
  const [gameOverResult, setGameOverResult] = useState<{
    result: '1-0' | '0-1' | '1/2-1/2';
    reason: string;
  } | null>(null);

  const [pendingResumeMatch, setPendingResumeMatch] = useState<PersistedActiveMatch | null>(
    () => loadActiveMatchSnapshot().match
  );

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const aiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const premoveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const duckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const matchGenRef = useRef<number>(0);

  const chessRef = useRef<Chess>(chess);
  chessRef.current = chess;
  const playerColorRef = useRef<PieceColor>(playerColor);
  playerColorRef.current = playerColor;
  const opponentModeRef = useRef<OpponentMode>(opponentMode);
  opponentModeRef.current = opponentMode;
  const selectedBotRef = useRef<BotProfile>(selectedBot);
  const evalScoreRef = useRef<number>(evalScore);
  evalScoreRef.current = evalScore;
  const selectedVariantRef = useRef<VariantId>(selectedVariant);
  selectedVariantRef.current = selectedVariant;
  const liveTipsEnabledRef = useRef<boolean>(liveTipsEnabled);
  liveTipsEnabledRef.current = liveTipsEnabled;
  const duckSquareRef = useRef<Square | null>(duckSquare);
  duckSquareRef.current = duckSquare;
  const gameOverRef = useRef(gameOverResult);
  gameOverRef.current = gameOverResult;
  const settingsRef = useRef<UserSettings>(settings);
  settingsRef.current = settings;
  const initialTimeSecRef = useRef<number>(initialTimeSec);
  initialTimeSecRef.current = initialTimeSec;
  const isTimelessRef = useRef<boolean>(isTimeless);
  isTimelessRef.current = isTimeless;
  const whiteTimeRef = useRef<number>(whiteTime);
  whiteTimeRef.current = whiteTime;
  const blackTimeRef = useRef<number>(blackTime);
  blackTimeRef.current = blackTime;
  const customStateRef = useRef<CustomGameState | null>(customState);
  customStateRef.current = customState;
  const analyzedMovesRef = useRef<MoveAnalysis[]>(analyzedMoves);
  analyzedMovesRef.current = analyzedMoves;
  const sparringModeRef = useRef<boolean>(sparringMode);
  sparringModeRef.current = sparringMode;
  const pendingSparringRetryRef = useRef<SparringRetryPrompt | null>(pendingSparringRetry);
  pendingSparringRetryRef.current = pendingSparringRetry;

  const rawSelectedBotRef = useRef<BotProfile>(selectedBot);
  rawSelectedBotRef.current = selectedBot;
  const adaptivePostureRef = useRef<AdaptivePosture>(adaptivePosture);
  adaptivePostureRef.current = adaptivePosture;

  const activeCoachId = settings.activeCoachId || 'coach_mateo';
  const activeCoach = getCoachDefinition(selectedBot.isAdaptive && isCoachBotId(selectedBot.id) ? selectedBot.id : activeCoachId);
  const activeCoachIdRef = useRef<CoachId>(activeCoach.id);
  activeCoachIdRef.current = activeCoach.id;

  const adaptiveResolution = useMemo(() => {
    const playerMoves = analyzedMoves.filter((_, idx) =>
      playerColor === 'w' ? idx % 2 === 0 : idx % 2 === 1
    );
    const recentPlayerMoveAccuracies = playerMoves
      .slice(-4)
      .map(m => m.moveAccuracy)
      .filter((v): v is number => typeof v === 'number');
    const playerBlundersInGame = playerMoves.filter(m => m.classification === 'blunder').length;
    const targetCoachId =
      selectedBot.isAdaptive && isCoachBotId(selectedBot.id)
        ? selectedBot.id
        : activeCoachId;
    return resolveAdaptiveBot({
      playerRapidElo,
      recentGames,
      posture: adaptivePosture,
      coachId: targetCoachId,
      inGameEvalCp: evalScore,
      playerColor,
      recentPlayerMoveAccuracies,
      playerBlundersInGame,
      movesPlayed: analyzedMoves.length
    });
  }, [playerRapidElo, recentGames, adaptivePosture, selectedBot, activeCoachId, evalScore, playerColor, analyzedMoves]);

  const effectiveBot: BotProfile = selectedBot.isAdaptive ? adaptiveResolution.bot : selectedBot;
  selectedBotRef.current = effectiveBot;
  const resolveLiveBotForMove = (): BotProfile => {
    const baseBot = rawSelectedBotRef.current;
    if (!baseBot.isAdaptive) return baseBot;
    const movesNow = analyzedMovesRef.current;
    const colorNow = playerColorRef.current;
    const playerMoves = movesNow.filter((_, idx) => (colorNow === 'w' ? idx % 2 === 0 : idx % 2 === 1));
    const recentAcc = playerMoves
      .slice(-4)
      .map(m => m.moveAccuracy)
      .filter((v): v is number => typeof v === 'number');
    const blunders = playerMoves.filter(m => m.classification === 'blunder').length;
    return resolveAdaptiveBot({
      playerRapidElo,
      recentGames,
      posture: adaptivePostureRef.current,
      coachId: isCoachBotId(baseBot.id) ? baseBot.id : activeCoachId,
      inGameEvalCp: evalScoreRef.current,
      playerColor: colorNow,
      recentPlayerMoveAccuracies: recentAcc,
      playerBlundersInGame: blunders,
      movesPlayed: movesNow.length
    }).bot;
  };
  // Background (Web Worker) move grading: provisional entry -> final analysis, plus in-flight jobs
  const finalizedAnalysesRef = useRef<WeakMap<MoveAnalysis, MoveAnalysis>>(new WeakMap());
  const pendingAnalysesRef = useRef<Set<Promise<void>>>(new Set());
  // Bumped whenever engine timers are cleared so in-flight bot searches are discarded
  const aiRequestTokenRef = useRef<number>(0);
  const hintRequestTokenRef = useRef<number>(0);

  const { persistNow, clearSavedMatch } = useActiveMatchPersistence({
    isMatchActive: () => {
      return !gameOverRef.current && analyzedMovesRef.current.length > 0;
    },
    buildSnapshot: () => {
      if (gameOverRef.current || analyzedMovesRef.current.length === 0) return null;
      return {
        variant: selectedVariantRef.current,
        opponentMode: opponentModeRef.current,
        botId: selectedBotRef.current?.id,
        playerColor: playerColorRef.current,
        startFen: startFenForReplay,
        currentFen: chessRef.current.fen(),
        moves: analyzedMovesRef.current,
        crazyhousePocket: crazyhousePocketRef.current,
        checksWhite: checksWhiteRef.current,
        checksBlack: checksBlackRef.current,
        duckSquare: duckSquareRef.current,
        customConfig: activeCustomConfig,
        customState: customStateRef.current,
        timeControlName,
        selectedPresetId,
        initialTimeSec: initialTimeSecRef.current,
        incrementSec,
        isTimeless: isTimelessRef.current,
        whiteTime: whiteTimeRef.current,
        blackTime: blackTimeRef.current
      };
    }
  });

  const handleResumePendingMatch = () => {
    if (!pendingResumeMatch) return;
    const pm = pendingResumeMatch;
    setPendingResumeMatch(null);
    matchGenRef.current += 1;
    clearEngineTimers();

    setSelectedVariant(pm.variant);
    selectedVariantRef.current = pm.variant;
    setOpponentMode(pm.opponentMode);
    opponentModeRef.current = pm.opponentMode;
    setPlayerColor(pm.playerColor);
    playerColorRef.current = pm.playerColor;
    setIsFlipped(resolveBoardFlippedForMatch(pm.opponentMode, pm.playerColor));
    setStartFenForReplay(pm.startFen);

    if (pm.botId) {
      const foundBot = AI_BOT_PROFILES.find(b => b.id === pm.botId);
      if (foundBot) {
        setSelectedBot(foundBot);
        selectedBotRef.current = foundBot;
      }
    }

    setGameOverResult(null);
    gameOverRef.current = null;
    setReviewPly(null);

    setTimeControlName(pm.timeControlName);
    setSelectedPresetId(pm.selectedPresetId);
    setInitialTimeSec(pm.initialTimeSec);
    initialTimeSecRef.current = pm.initialTimeSec;
    setIncrementSec(pm.incrementSec);
    setIsTimeless(pm.isTimeless);
    isTimelessRef.current = pm.isTimeless;
    setWhiteTime(pm.whiteTime);
    whiteTimeRef.current = pm.whiteTime;
    setBlackTime(pm.blackTime);
    blackTimeRef.current = pm.blackTime;
    setClockRunning(true);
    setClockPaused(false);

    if (pm.customConfig && pm.customState) {
      setActiveCustomConfig(pm.customConfig);
      setCustomState(pm.customState);
      customStateRef.current = pm.customState;
    } else {
      setActiveCustomConfig(null);
      setCustomState(null);
      customStateRef.current = null;
      const restoredChess = loadChessLenient(pm.currentFen || pm.startFen);
      setChess(restoredChess);
      chessRef.current = restoredChess;
    }

    if (pm.crazyhousePocket) {
      setCrazyhousePocket(pm.crazyhousePocket);
      crazyhousePocketRef.current = pm.crazyhousePocket;
    }
    if (typeof pm.checksWhite === 'number') {
      setChecksWhite(pm.checksWhite);
      checksWhiteRef.current = pm.checksWhite;
    }
    if (typeof pm.checksBlack === 'number') {
      setChecksBlack(pm.checksBlack);
      checksBlackRef.current = pm.checksBlack;
    }
    if (pm.duckSquare) {
      setDuckSquare(pm.duckSquare as Square);
      duckSquareRef.current = pm.duckSquare as Square;
    }

    analyzedMovesRef.current = pm.moves;
    setAnalyzedMoves(pm.moves);

    if (pm.opponentMode !== 'local_2p') {
      if (pm.customState) {
        if (pm.customState.turn !== pm.playerColor) {
          triggerCustomAIMove(pm.customState);
        }
      } else {
        const activeBoard = loadChessLenient(pm.currentFen || pm.startFen);
        if (activeBoard.turn() !== pm.playerColor) {
          triggerAIMove(activeBoard);
        }
      }
    }
  };

  const handleDiscardPendingMatch = () => {
    setPendingResumeMatch(null);
    clearSavedMatch();
  };

  // Route standard & multi-variant engines cleanly across Stockfish 19, Fairy-Stockfish, and built-in fallback
  const engineOpts = (overrides?: {
    pockets?: { w: DropPieceType[]; b: DropPieceType[] };
    whiteChecks?: number;
    blackChecks?: number;
    isBookMove?: boolean;
    missedOpportunityForMover?: boolean;
  }) => ({
    allowStockfish: STOCKFISH_VARIANTS.has(selectedVariantRef.current),
    variant: selectedVariantRef.current,
    pockets: overrides?.pockets ?? crazyhousePocketRef.current,
    whiteChecks: overrides?.whiteChecks ?? checksWhiteRef.current,
    blackChecks: overrides?.blackChecks ?? checksBlackRef.current,
    isBookMove: overrides?.isBookMove,
    missedOpportunityForMover: overrides?.missedOpportunityForMover
  });

  const clearEngineTimers = () => {
    aiRequestTokenRef.current += 1;
    hintRequestTokenRef.current += 1;
    if (aiTimerRef.current) {
      clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (premoveTimerRef.current) {
      clearTimeout(premoveTimerRef.current);
      premoveTimerRef.current = null;
    }
    if (duckTimerRef.current) {
      clearTimeout(duckTimerRef.current);
      duckTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearEngineTimers();
    };
  }, []);

  useEffect(() => {
    const syncDefeated = () => setDefeatedBotIds(loadDefeatedBots());
    window.addEventListener(PROGRESS_EVENT, syncDefeated);
    return () => window.removeEventListener(PROGRESS_EVENT, syncDefeated);
  }, []);

  useEffect(() => {
    if (!showAssistsMenu && !showPlayModeMenu && !showTimeMenu) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (showAssistsMenu && assistsMenuRef.current && !assistsMenuRef.current.contains(target)) {
        setShowAssistsMenu(false);
      }
      if (showPlayModeMenu && playModeMenuRef.current && !playModeMenuRef.current.contains(target)) {
        setShowPlayModeMenu(false);
      }
      if (showTimeMenu && timeMenuRef.current && !timeMenuRef.current.contains(target)) {
        setShowTimeMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showAssistsMenu, showPlayModeMenu, showTimeMenu]);

  // Sync if parent passes a new initialVariant or customVariantConfig
  useEffect(() => {
    if (customVariantConfig) {
      customHistoryStackRef.current = [];
      const freshCustom = createCustomGameState(customVariantConfig);
      setActiveCustomConfig(customVariantConfig);
      customStateRef.current = freshCustom;
      setCustomState(freshCustom);
      setSelectedVariant(initialVariant);
      setIsFlipped(resolveBoardFlippedForMatch(opponentModeRef.current, playerColorRef.current));
      resetSharedMatchState(initialTimeSec);
      if (opponentModeRef.current !== 'local_2p' && playerColorRef.current === 'b') {
        triggerCustomAIMove(freshCustom);
      }
    } else if (initialVariant !== selectedVariant || (!activeCustomConfig && CUSTOM_ENGINE_VARIANTS.includes(initialVariant))) {
      startNewGame(initialVariant);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialVariant, customVariantConfig]);

  // Launch a specific bot or coach (e.g. Adaptive Coach AI) requested from CoachView/Learn
  useEffect(() => {
    if (!botChallengeRequest) return;
    const lookupId =
      botChallengeRequest.botId === 'bot_adaptive_coach' ? activeCoachId : botChallengeRequest.botId;
    const requested = AI_BOT_PROFILES.find(b => b.id === lookupId) || AI_BOT_PROFILES[0];
    if (!requested) return;
    if (botChallengeRequest.posture) {
      adaptivePostureRef.current = botChallengeRequest.posture;
      setAdaptivePosture(botChallengeRequest.posture);
    }
    const targetMode: OpponentMode = botChallengeRequest.mode || 'coach';
    rawSelectedBotRef.current = requested;
    selectedBotRef.current = requested;
    setSelectedBot(requested);
    setShowCustomElo(false);
    setOpponentMode(targetMode);
    if (targetMode === 'coach') {
      applyAssistPreset('coach');
    }
    const resolvedColor: PieceColor =
      sidePreference === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : sidePreference;
    setPlayerColor(resolvedColor);
    setIsFlipped(resolvedColor === 'b');
    setShowCharacterModal(false);
    startNewGame('standard', null, resolvedColor, 'default', targetMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botChallengeRequest]);

  // Launch quick-play pairing requested from HomeView or TournamentView
  useEffect(() => {
    if (!quickPlayRequest) return;
    const targetMode: OpponentMode = quickPlayRequest.mode;
    if (targetMode === 'coach') {
      applyAssistPreset('coach');
    }
    if (quickPlayRequest.botId) {
      const requestedBot = AI_BOT_PROFILES.find(b => b.id === quickPlayRequest.botId);
      if (requestedBot) {
        rawSelectedBotRef.current = requestedBot;
        selectedBotRef.current = requestedBot;
        setSelectedBot(requestedBot);
        setShowCustomElo(false);
      }
    }
    const foundPreset = TIME_PRESETS.find(p => p.id === quickPlayRequest.presetId);
    const resolvedSecs = foundPreset ? foundPreset.seconds : initialTimeSecRef.current;
    if (foundPreset) {
      applyTimePreset(foundPreset.id);
      initialTimeSecRef.current = foundPreset.seconds;
    }
    const targetVariant: VariantId = quickPlayRequest.variant || 'standard';
    setOpponentMode(targetMode);
    if (targetMode === 'local_2p') {
      setShowCustomElo(false);
      setPlayerColor('w');
      setIsFlipped(false);
      startNewGame(targetVariant, null, 'w', 'default', 'local_2p', resolvedSecs);
    } else {
      if (targetMode === 'coach') {
        applyAssistPreset('coach');
      }
      const resolvedColor: PieceColor =
        sidePreference === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : sidePreference;
      setPlayerColor(resolvedColor);
      setIsFlipped(resolvedColor === 'b');
      startNewGame(targetVariant, null, resolvedColor, 'default', targetMode, resolvedSecs);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickPlayRequest]);

  // Launch custom position from PositionEditor or AnalysisBoard into Play Arena
  useEffect(() => {
    if (!initialFenRequest) return;
    try {
      const nextChess = new Chess(initialFenRequest.fen);
      selectedVariantRef.current = 'standard';
      setSelectedVariant('standard');
      setActiveCustomConfig(null);
      customStateRef.current = null;
      setCustomState(null);
      resetSharedMatchState(initialTimeSecRef.current);
      setStartFenForReplay(nextChess.fen());
      chessRef.current = nextChess;
      setChess(nextChess);
      setEvalScore(quickVariantStaticEval(nextChess, 'standard'));
      const desiredColor: PieceColor = opponentModeRef.current === 'local_2p' ? 'w' : nextChess.turn();
      playerColorRef.current = desiredColor;
      setPlayerColor(desiredColor);
      setIsFlipped(resolveBoardFlippedForMatch(opponentModeRef.current, desiredColor));
      setFenStatus('Custom position loaded');
    } catch {
      // ignore invalid fen request
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFenRequest]);

  const applyAssistPreset = (preset: 'coach' | 'standard' | 'challenge') => {
    setAssistPreset(preset);
    if (preset === 'coach') {
      setHintsEnabled(true);
      setUndosEnabled(true);
      setLiveTipsEnabled(true);
      setShowThreats(true);
      if (onUpdateSettings) {
        onUpdateSettings({
          ...settings,
          showLiveEval: true,
          evalBarPosition: settings.evalBarPosition === 'hidden' ? 'left' : settings.evalBarPosition,
          highlightLegalMoves: true
        });
      }
    } else if (preset === 'standard') {
      setHintsEnabled(true);
      setUndosEnabled(true);
      setLiveTipsEnabled(true);
      setShowThreats(false);
      if (onUpdateSettings) {
        onUpdateSettings({
          ...settings,
          showLiveEval: true,
          evalBarPosition: settings.evalBarPosition === 'hidden' ? 'left' : settings.evalBarPosition
        });
      }
    } else {
      setHintsEnabled(false);
      setUndosEnabled(false);
      setLiveTipsEnabled(false);
      setShowThreats(false);
      setHintArrow(null);
      setHintText(null);
      setLiveCoachTip(null);
      if (onUpdateSettings) {
        onUpdateSettings({ ...settings, showLiveEval: false, evalBarPosition: 'hidden' });
      }
    }
  };

  const resetSharedMatchState = (timeSec: number) => {
    clearEngineTimers();
    matchGenRef.current += 1;
    setWhiteTime(timeSec);
    setBlackTime(timeSec);
    setClockRunning(false);
    setClockPaused(false);
    analyzedMovesRef.current = [];
    setAnalyzedMoves([]);
    gameOverRef.current = null;
    setGameOverResult(null);
    setHintArrow(null);
    setHintText(null);
    setPendingHumanMove(null);
    setTapAnnotationTool('off');
    setInlineHintDismissed(false);
    setLiveCoachTip(null);
    setCoachLesson(null);
    setLoadingCoachDeep(false);
    setCoachDeepError(null);
    setLoadingCoachOffline(false);
    setCoachHintStep(0);
    setPendingSparringRetry(null);
    setLastSparringGrade(null);
    checksWhiteRef.current = 0;
    checksBlackRef.current = 0;
    setChecksWhite(0);
    setChecksBlack(0);
    duckSquareRef.current = null;
    setDuckSquare(null);
    setIsPlacingDuck(false);
    evalScoreRef.current = 0;
    setEvalScore(0);
    setInitialEvalScore(0);
    setEvalDepth(0);
    setIsEvaluating(false);
    setReviewPly(null);
    setNotationText('');
    setNotationError(null);
    setFenStatus(null);
    standardFenStackRef.current = [];
    crazyhousePocketStackRef.current = [];
    customHistoryStackRef.current = [];
    crazyhousePocketRef.current = { w: [], b: [] };
    setCrazyhousePocket({ w: [], b: [] });
    setSelectedDropPiece(null);
    setSelectedCustomDropPiece(null);
    updatePremoveQueue([]);
  };

  const startNewGame = (
    variantId = selectedVariant,
    forcedCustom?: CustomVariantConfig | null,
    forcedColor?: PieceColor,
    forcedOpeningId?: string,
    forcedOpponentMode?: OpponentMode,
    forcedInitialTimeSec?: number
  ) => {
    const nextColor = forcedColor || playerColor;
    const effectiveMode = forcedOpponentMode || opponentMode;
    const customCfg =
      forcedCustom !== undefined
        ? forcedCustom
        : CUSTOM_ENGINE_VARIANTS.includes(variantId)
        ? variantToCustomConfig(variantId)
        : null;

    selectedVariantRef.current = variantId;
    playerColorRef.current = nextColor;
    opponentModeRef.current = effectiveMode;

    setSelectedVariant(variantId);
    setPlayerColor(nextColor);
    setOpponentMode(effectiveMode);
    setIsFlipped(resolveBoardFlippedForMatch(effectiveMode, nextColor));
    setActiveCustomConfig(customCfg);
    resetSharedMatchState(forcedInitialTimeSec ?? initialTimeSec);
    clearSavedMatch();
    setPendingResumeMatch(null);
    warmUpEngine(variantId);
    const startGen = matchGenRef.current;

    if (customCfg) {
      const freshCustom = createCustomGameState(customCfg);
      customStateRef.current = freshCustom;
      setCustomState(freshCustom);
      const baseEval = evaluateCustomState(freshCustom);
      evalScoreRef.current = baseEval;
      setEvalScore(baseEval);
      setInitialEvalScore(baseEval);
      engineSearchCustom(freshCustom, variantId, 3, 180, 1)
        .then(res => {
          if (matchGenRef.current !== startGen || analyzedMovesRef.current.length > 0) return;
          evalScoreRef.current = res.score;
          setEvalScore(res.score);
          setInitialEvalScore(res.score);
          if (res.depth) setEvalDepth(res.depth);
        })
        .catch(() => {
          /* keep base eval */
        });
      if (effectiveMode !== 'local_2p' && nextColor === 'b') {
        triggerCustomAIMove(freshCustom);
      }
    } else {
      customStateRef.current = null;
      setCustomState(null);
      const freshChess = createInitialChess(variantId);
      setStartFenForReplay(freshChess.fen());

      const targetOpeningId =
        forcedOpeningId ?? (variantId === 'standard' ? openingId : 'default');
      const starter = OPENING_STARTERS.find(o => o.id === targetOpeningId);
      const seededMoves: MoveAnalysis[] = [];
      if (variantId === 'standard' && starter && starter.moves.length > 0) {
        for (const san of starter.moves) {
          const prevEval = quickVariantStaticEval(freshChess, variantId);
          const m = freshChess.move(san);
          if (!m) break;
          const afterEval = quickVariantStaticEval(freshChess, variantId);
          seededMoves.push({
            san: m.san,
            from: m.from,
            to: m.to,
            classification: 'book',
            evalBefore: prevEval,
            evalAfter: afterEval,
            moveAccuracy: 100
          });
        }
        analyzedMovesRef.current = seededMoves;
        setAnalyzedMoves(seededMoves);
        const seededEval = quickVariantStaticEval(freshChess, variantId);
        evalScoreRef.current = seededEval;
        setEvalScore(seededEval);
      } else if (variantId !== 'standard') {
        engineSearch(freshChess, 3, 200, {
          allowStockfish: STOCKFISH_VARIANTS.has(variantId),
          variant: variantId,
          pockets: { w: [], b: [] },
          whiteChecks: 0,
          blackChecks: 0
        })
          .then(res => {
            if (matchGenRef.current !== startGen || analyzedMovesRef.current.length > 0) return;
            evalScoreRef.current = res.score;
            setEvalScore(res.score);
            setInitialEvalScore(res.score);
            if (res.depth) setEvalDepth(res.depth);
          })
          .catch(() => {
            /* keep default 0 */
          });
      }

      chessRef.current = freshChess;
      setChess(freshChess);
      if (effectiveMode !== 'local_2p' && !freshChess.isGameOver() && freshChess.turn() !== nextColor) {
        triggerAIMove(freshChess);
      }
    }
  };

  const handleSelectOpeningStarter = (newOpeningId: string) => {
    setOpeningId(newOpeningId);
    startNewGame('standard', null, playerColor, newOpeningId);
  };

  const handleQueuePremove = (pm: QueuedPremove) => {
    const mode = settingsRef.current.premoveMode || 'infinite';
    if (mode === 'off') return;
    if (mode === '2') {
      updatePremoveQueue(prev => {
        if (prev.length < 2) return [...prev, pm];
        // Avoid leaving an orphaned dependent move when shifting at cap 2
        if (prev[1].from === prev[0].to || pm.from === prev[0].to) return [pm];
        return [prev[1], pm];
      });
    } else {
      updatePremoveQueue(prev => [...prev, pm]);
    }
    sounds.playPremove();
  };

  const handleUndoLastPremove = () => {
    if (premoveQueueRef.current.length > 0) {
      updatePremoveQueue(prev => prev.slice(0, -1));
    }
  };

  const handleCancelPremoves = () => {
    if (premoveQueueRef.current.length > 0) {
      updatePremoveQueue([]);
    }
  };

  const isCustomMode = !!customState;
  const activeTurn: PieceColor = customState ? customState.turn : chess.turn();

  // Clock countdown loop (pure tick; timeout side-effect handled below in dedicated effect)
  useEffect(() => {
    if (isTimeless || !clockRunning || clockPaused || gameOverResult) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      if (activeTurn === 'w') {
        setWhiteTime(prev => Math.max(0, prev - 1));
      } else {
        setBlackTime(prev => Math.max(0, prev - 1));
      }
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isTimeless, clockRunning, clockPaused, activeTurn, gameOverResult]);

  const handleTimeout = (loserColor: PieceColor) => {
    if (isTimelessRef.current) return;
    setClockRunning(false);
    const result = loserColor === 'w' ? '0-1' : '1-0';
    finishGame(result, 'timeout');
  };

  useEffect(() => {
    if (isTimeless || !clockRunning || clockPaused || gameOverResult) return;
    if (whiteTime === 0) {
      handleTimeout('w');
    } else if (blackTime === 0) {
      handleTimeout('b');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTimeless, clockRunning, clockPaused, whiteTime, blackTime, gameOverResult]);

  const applyTimePreset = (presetId: string) => {
    if (presetId === 'custom') {
      setSelectedPresetId('custom');
      setShowCustomTime(true);
      return;
    }
    const found = TIME_PRESETS.find(p => p.id === presetId);
    if (!found) return;
    const unlimited = Boolean(found.unlimited);
    setSelectedPresetId(found.id);
    setIsTimeless(unlimited);
    setShowCustomTime(false);
    setInitialTimeSec(found.seconds);
    setIncrementSec(found.increment);
    setTimeControlName(unlimited ? 'Timeless' : found.label);
    setWhiteTime(found.seconds);
    setBlackTime(found.seconds);
    setClockRunning(false);
    setClockPaused(false);
  };

  const applyCustomTime = () => {
    const rawMins = Number.isFinite(customMinutesInput) ? Math.round(customMinutesInput) : 5;
    const rawInc = Number.isFinite(customIncInput) ? Math.round(customIncInput) : 0;
    const mins = Math.max(0, Math.min(180, rawMins));
    let inc = Math.max(0, Math.min(60, rawInc));
    if (mins === 0 && inc === 0) {
      inc = 3;
      setCustomIncInput(3);
    }
    setCustomMinutesInput(mins);
    setCustomIncInput(inc);
    const secs = mins === 0 ? inc : mins * 60;
    setSelectedPresetId('custom');
    setIsTimeless(false);
    setInitialTimeSec(secs);
    setIncrementSec(inc);
    setTimeControlName(`Custom ${mins} + ${inc}`);
    setWhiteTime(secs);
    setBlackTime(secs);
    setClockRunning(false);
    setClockPaused(false);
    setShowCustomTime(false);
  };

  // Handle Custom / Fairy Variant Engine Move
  const handleCustomMove = (moveTarget: CustomBoardMoveTarget, bypassConfirm = false) => {
    if (!customState || customState.winner || gameOverResult || isPlacingDuck) return;

    const allLegal = getAllLegalMoves(customState);
    const matched = allLegal.find(
      m =>
        m.fromRow === moveTarget.fromRow &&
        m.fromCol === moveTarget.fromCol &&
        m.toRow === moveTarget.toRow &&
        m.toCol === moveTarget.toCol &&
        (!moveTarget.dropPiece || m.dropPiece === moveTarget.dropPiece) &&
        (!moveTarget.promotion || m.promotion === moveTarget.promotion)
    );
    if (!matched) return;

    const stateBefore = customState;
    const activeVariant = selectedVariantRef.current;
    const activeMode = opponentModeRef.current;
    const activePlayerColor = playerColorRef.current;
    const height = stateBefore.grid.length;
    const fromAlg =
      matched.fromRow < 0
        ? `${(matched.dropPiece || 'p').toUpperCase()}@`
        : coordsToSquare(matched.fromRow, matched.fromCol, height);
    const toAlg = coordsToSquare(matched.toRow, matched.toCol, height);

    if (
      settingsRef.current.confirmMove &&
      !bypassConfirm &&
      (activeMode === 'local_2p' || stateBefore.turn === activePlayerColor)
    ) {
      setPendingHumanMove({
        kind: 'custom',
        moveTarget: matched,
        fromAlg,
        toAlg,
        san: matched.san
      });
      return;
    }
    setPendingHumanMove(null);

    const evalBefore = evaluateCustomState(stateBefore);
    customHistoryStackRef.current.push(stateBefore);
    const nextState = executeCustomMove(stateBefore, matched);
    customStateRef.current = nextState;
    setCustomState(nextState);
    setSelectedCustomDropPiece(null);
    setReviewPly(null);

    if (!clockRunning) setClockRunning(true);
    if (incrementSec > 0) {
      if (stateBefore.turn === 'w') setWhiteTime(t => t + incrementSec);
      else setBlackTime(t => t + incrementSec);
    }

    if (matched.captured) sounds.playCapture(matched.captured.type, matched.captured.color);
    else sounds.playMove();

    const evalAfter = evaluateCustomState(nextState);
    if (nextState.winner) {
      const terminalEval =
        nextState.winner === 'w'
          ? 20000
          : nextState.winner === 'b'
          ? -20000
          : 0;
      evalScoreRef.current = terminalEval;
      setEvalScore(terminalEval);
    }

    const provisional: MoveAnalysis = {
      san: matched.san,
      from: fromAlg,
      to: toAlg,
      promotion: matched.promotion,
      classification: 'good',
      evalBefore,
      evalAfter,
      pending: true
    };
    const updatedCustomMoves = [...analyzedMovesRef.current, provisional];
    analyzedMovesRef.current = updatedCustomMoves;
    setAnalyzedMoves(updatedCustomMoves);
    setHintArrow(null);
    setHintText(null);
    persistNow();

    const showEvalNow = activeMode !== 'ai' || settingsRef.current.showLiveEval !== false;
    const applyCustomAnalysis = (analysis: MoveAnalysis) => {
      finalizedAnalysesRef.current.set(provisional, analysis);
      const idx = analyzedMovesRef.current.indexOf(provisional);
      if (idx === -1) return -1;
      const patched = [...analyzedMovesRef.current];
      patched[idx] = analysis;
      analyzedMovesRef.current = patched;
      setAnalyzedMoves(patched);
      return idx;
    };

    const customJob = engineAnalyzeCustomMove(stateBefore, matched, 160, activeVariant)
      .then(quality => {
        const analysis: MoveAnalysis = {
          san: matched.san,
          from: fromAlg,
          to: toAlg,
          promotion: matched.promotion,
          classification: quality.classification,
          evalBefore: quality.evalBefore,
          evalAfter: quality.evalAfter,
          expectedPointsBefore: quality.expectedPointsBefore,
          expectedPointsAfter: quality.expectedPointsAfter,
          epl: quality.epl,
          legalMoveCount: quality.legalMoveCount,
          reason: quality.reason,
          moveAccuracy: quality.moveAccuracy,
          bestMoveSan: quality.bestMoveSan,
          bestMoveFrom: quality.bestMoveFrom,
          bestMoveTo: quality.bestMoveTo,
          pvSan: quality.pvSan,
          commentary: quality.commentary
        };
        const idx = applyCustomAnalysis(analysis);
        if (idx === -1) return;
        const isLatest = idx === analyzedMovesRef.current.length - 1;
        if (isLatest) {
          evalScoreRef.current = quality.evalAfter;
          setEvalScore(quality.evalAfter);
          if (quality.depth) setEvalDepth(quality.depth);
        }
        if (
          liveTipsEnabledRef.current &&
          showEvalNow &&
          (activeMode === 'local_2p' || stateBefore.turn === activePlayerColor)
        ) {
          const sideLabel = activeMode === 'local_2p' ? (stateBefore.turn === 'w' ? 'White' : 'Black') : 'You';
          const meta = CLASSIFICATION_META[quality.classification];
          const tone: 'good' | 'info' | 'warn' =
            quality.classification === 'blunder' ||
            quality.classification === 'mistake' ||
            quality.classification === 'missed_win'
              ? 'warn'
              : quality.classification === 'brilliant' ||
                quality.classification === 'great' ||
                quality.classification === 'best' ||
                quality.classification === 'book'
              ? 'good'
              : 'info';
          setLiveCoachTip({
            title: `${sideLabel}: ${matched.san} · ${meta.label} (${quality.moveAccuracy}%)`,
            body: quality.reasons[0] || quality.commentary,
            tone
          });
        }
      })
      .catch(() => {
        applyCustomAnalysis({ ...provisional, pending: undefined });
      });
    pendingAnalysesRef.current.add(customJob);
    customJob.finally(() => pendingAnalysesRef.current.delete(customJob));

    if (nextState.winner) {
      const res = nextState.winner === 'w' ? '1-0' : nextState.winner === 'b' ? '0-1' : '1/2-1/2';
      finishGame(res, nextState.winReason || 'variant_goal');
      return;
    }

    if (nextState.config.rules.allowDuckPlacement && (opponentMode === 'local_2p' || nextState.turn !== playerColor)) {
      setIsPlacingDuck(true);
      return;
    }

    if (opponentMode !== 'local_2p' && nextState.turn !== playerColor) {
      triggerCustomAIMove(nextState);
    }
  };

  const handleCustomPlaceDuck = (pos: { row: number; col: number }) => {
    if (!customState) return;
    const updated: CustomGameState = { ...customState, duckPos: pos };
    customStateRef.current = updated;
    setCustomState(updated);
    setIsPlacingDuck(false);
    persistNow();
    if (opponentMode !== 'local_2p' && updated.turn !== playerColor && !updated.winner) {
      triggerCustomAIMove(updated);
    }
  };

  const triggerCustomAIMove = (stateSnapshot: CustomGameState) => {
    if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
    const gen = matchGenRef.current;
    setIsEvaluating(true);
    const thinkMode = settingsRef.current.aiThinkingMode || 'human';
    let delay = settingsRef.current.batterySaver ? 200 : 380;
    if (thinkMode === 'human' && !settingsRef.current.batterySaver) {
      const botRemainingSec = stateSnapshot.turn === 'w' ? whiteTimeRef.current : blackTimeRef.current;
      const initSec = initialTimeSecRef.current;
      if (initSec > 0 && botRemainingSec <= 8) {
        delay = 350 + Math.round(Math.random() * 350);
      } else {
        const pieceCount = stateSnapshot.grid.flat().filter(Boolean).length;
        const legalMovesCount = getAllLegalMoves(stateSnapshot).length;
        let base = 2800;
        if (stateSnapshot.history.length <= 4) {
          base = 2300;
        } else if (legalMovesCount >= 30 || pieceCount >= 24) {
          base = 3800;
        }
        delay = Math.round(Math.max(2000, Math.min(5000, base * (0.88 + Math.random() * 0.24))));
      }
    }
    // Variant bot searches in the engine worker / Fairy-Stockfish while think delay elapses
    aiRequestTokenRef.current += 1;
    const requestToken = aiRequestTokenRef.current;
    const liveBot = resolveLiveBotForMove();
    const activeVariant = selectedVariantRef.current;
    const aiMoveRequest = engineGetCustomAIMove(stateSnapshot, liveBot, activeVariant).catch(() =>
      getCustomAIMove(stateSnapshot, liveBot)
    );
    aiTimerRef.current = setTimeout(() => {
      aiTimerRef.current = null;
      aiMoveRequest.then(aiMove => {
      if (requestToken !== aiRequestTokenRef.current || gen !== matchGenRef.current || gameOverRef.current) {
        setIsEvaluating(false);
        return;
      }
      setIsEvaluating(false);
      if (!aiMove) {
        finishGame('1/2-1/2', 'stalemate');
        return;
      }

      const height = stateSnapshot.grid.length;
      const fromAlg =
        aiMove.fromRow < 0
          ? `${(aiMove.dropPiece || 'p').toUpperCase()}@`
          : coordsToSquare(aiMove.fromRow, aiMove.fromCol, height);
      const toAlg = coordsToSquare(aiMove.toRow, aiMove.toCol, height);
      const evalBefore = evaluateCustomState(stateSnapshot);
      customHistoryStackRef.current.push(stateSnapshot);
      let nextState = executeCustomMove(stateSnapshot, aiMove);

      if (nextState.config.rules.allowDuckPlacement && !nextState.winner) {
        const smartPos = chooseSmartDuckPos(nextState);
        if (smartPos) {
          nextState = {
            ...nextState,
            duckPos: smartPos
          };
        }
      }

      customStateRef.current = nextState;
      setCustomState(nextState);
      setReviewPly(null);
      if (aiMove.captured) sounds.playCapture(aiMove.captured.type, aiMove.captured.color);
      else sounds.playMove();

      const evalAfter = evaluateCustomState(nextState);
      if (nextState.winner) {
        const terminalEval =
          nextState.winner === 'w'
            ? 20000
            : nextState.winner === 'b'
            ? -20000
            : 0;
        evalScoreRef.current = terminalEval;
        setEvalScore(terminalEval);
      }
      setHintArrow(null);
      setHintText(null);

      const provisionalAi: MoveAnalysis = {
        san: aiMove.san,
        from: fromAlg,
        to: toAlg,
        promotion: aiMove.promotion,
        classification: 'good',
        evalBefore,
        evalAfter,
        pending: true
      };
      const updatedAiMoves = [...analyzedMovesRef.current, provisionalAi];
      analyzedMovesRef.current = updatedAiMoves;
      setAnalyzedMoves(updatedAiMoves);

      const applyAiCustomAnalysis = (analysis: MoveAnalysis) => {
        finalizedAnalysesRef.current.set(provisionalAi, analysis);
        const idx = analyzedMovesRef.current.indexOf(provisionalAi);
        if (idx === -1) return -1;
        const patched = [...analyzedMovesRef.current];
        patched[idx] = analysis;
        analyzedMovesRef.current = patched;
        setAnalyzedMoves(patched);
        return idx;
      };

      const aiGradeJob = engineAnalyzeCustomMove(stateSnapshot, aiMove, 140, activeVariant)
        .then(quality => {
          const analysis: MoveAnalysis = {
            san: aiMove.san,
            from: fromAlg,
            to: toAlg,
            promotion: aiMove.promotion,
            classification: quality.classification,
            evalBefore: quality.evalBefore,
            evalAfter: quality.evalAfter,
            expectedPointsBefore: quality.expectedPointsBefore,
            expectedPointsAfter: quality.expectedPointsAfter,
            epl: quality.epl,
            legalMoveCount: quality.legalMoveCount,
            reason: quality.reason,
            moveAccuracy: quality.moveAccuracy,
            bestMoveSan: quality.bestMoveSan,
            bestMoveFrom: quality.bestMoveFrom,
            bestMoveTo: quality.bestMoveTo,
            pvSan: quality.pvSan,
            commentary: quality.commentary
          };
          const idx = applyAiCustomAnalysis(analysis);
          if (idx === -1) return;
          if (idx === analyzedMovesRef.current.length - 1) {
            evalScoreRef.current = quality.evalAfter;
            setEvalScore(quality.evalAfter);
            if (quality.depth) setEvalDepth(quality.depth);
          }
        })
        .catch(() => {
          applyAiCustomAnalysis({ ...provisionalAi, pending: undefined });
        });
      pendingAnalysesRef.current.add(aiGradeJob);
      aiGradeJob.finally(() => pendingAnalysesRef.current.delete(aiGradeJob));

      if (nextState.winner) {
        const res = nextState.winner === 'w' ? '1-0' : nextState.winner === 'b' ? '0-1' : '1/2-1/2';
        finishGame(res, nextState.winReason || 'variant_goal');
      } else if (
        opponentModeRef.current !== 'local_2p' &&
        nextState.turn !== playerColorRef.current
      ) {
        triggerCustomAIMove(nextState);
      }
      });
    }, delay);
  };

  // Standard chess.js move handler
  const handleMakeMove = ({
    from,
    to,
    promotion = 'q',
    isPremoveExecution = false,
    bypassConfirm = false
  }: {
    from: Square;
    to: Square;
    promotion?: string;
    isPremoveExecution?: boolean;
    bypassConfirm?: boolean;
  }) => {
    if (gameOverRef.current || isPlacingDuck) return;
    const activeChess = chessRef.current;
    const activePlayerColor = playerColorRef.current;
    const activeMode = opponentModeRef.current;
    const activeVariant = selectedVariantRef.current;
    const plyIdx = analyzedMovesRef.current.length;

    if (
      settingsRef.current.confirmMove &&
      !bypassConfirm &&
      !isPremoveExecution &&
      (activeMode === 'local_2p' || activeChess.turn() === activePlayerColor)
    ) {
      try {
        const previewBoard = new Chess(activeChess.fen());
        const previewMove = previewBoard.move({ from, to, promotion });
        if (!previewMove) return;
        setPendingHumanMove({
          kind: 'standard',
          from,
          to,
          promotion,
          san: previewMove.san
        });
      } catch {
        // invalid preview move
      }
      return;
    }
    setPendingHumanMove(null);

    try {
      const fenBefore = activeChess.fen();
      const chessBefore = new Chess(fenBefore);
      const pocketsBefore = {
        w: [...crazyhousePocketRef.current.w],
        b: [...crazyhousePocketRef.current.b]
      };
      const checksWBefore = checksWhiteRef.current;
      const checksBBefore = checksBlackRef.current;

      const move = activeChess.move({ from, to, promotion });
      if (!move) return;

      standardFenStackRef.current.push(fenBefore);
      crazyhousePocketStackRef.current.push(pocketsBefore);

      if (activeVariant === 'crazyhouse' && move.captured) {
        const capType = move.captured as DropPieceType;
        const nextPocket = {
          w: [...pocketsBefore.w],
          b: [...pocketsBefore.b]
        };
        nextPocket[move.color].push(capType);
        crazyhousePocketRef.current = nextPocket;
        setCrazyhousePocket(nextPocket);
      }
      setSelectedDropPiece(null);

      setReviewPly(null);
      setCoachHintStep(0);
      setCoachDeepError(null);

      if (!clockRunning) setClockRunning(true);
      if (incrementSec > 0) {
        if (move.color === 'w') setWhiteTime(t => t + incrementSec);
        else setBlackTime(t => t + incrementSec);
      }

      if (isPremoveExecution) sounds.playPremove();
      else if (activeChess.isCheckmate()) sounds.playCheckmate();
      else if (activeChess.inCheck()) sounds.playCheck();
      else if (move.promotion) sounds.playPromote();
      else if (move.captured) sounds.playCapture(move.captured, move.color === 'w' ? 'b' : 'w');
      else if (move.flags.includes('k') || move.flags.includes('q')) sounds.playCastle();
      else sounds.playMove();

      // Grade the move in the engine worker / Fairy-Stockfish so the board never waits on search.
      const provisional: MoveAnalysis = {
        san: move.san,
        from: move.from,
        to: move.to,
        promotion: move.promotion,
        classification: 'good',
        evalBefore: quickVariantStaticEval(chessBefore, activeVariant, {
          pockets: pocketsBefore,
          whiteChecks: checksWBefore,
          blackChecks: checksBBefore
        }),
        evalAfter: quickVariantStaticEval(activeChess, activeVariant, {
          pockets: crazyhousePocketRef.current,
          whiteChecks: move.color === 'w' && activeChess.inCheck() ? checksWBefore + 1 : checksWBefore,
          blackChecks: move.color === 'b' && activeChess.inCheck() ? checksBBefore + 1 : checksBBefore
        }),
        pending: true
      };
      const updatedMoves = [...analyzedMovesRef.current, provisional];
      analyzedMovesRef.current = updatedMoves;
      setAnalyzedMoves(updatedMoves);
      setHintArrow(null);
      setHintText(null);
      persistNow();

      const showEvalNow = activeMode !== 'ai' || settingsRef.current.showLiveEval !== false;
      const threatsAfterMove = activeMode === 'coach' ? getThreatenedSquares(activeChess, activePlayerColor) : [];
      const jobGen = matchGenRef.current;
      const shouldInterceptSparring =
        sparringModeRef.current &&
        activeVariant === 'standard' &&
        activeMode !== 'local_2p' &&
        move.color === activePlayerColor &&
        !activeChess.isGameOver();

      const applyAnalysis = (analysis: MoveAnalysis) => {
        finalizedAnalysesRef.current.set(provisional, analysis);
        const idx = analyzedMovesRef.current.indexOf(provisional);
        if (idx === -1) return -1; // new game or taken back
        const patched = [...analyzedMovesRef.current];
        patched[idx] = analysis;
        analyzedMovesRef.current = patched;
        setAnalyzedMoves(patched);
        return idx;
      };

      const sanPrefixForBook = [...analyzedMovesRef.current.slice(0, plyIdx).map(m => m.san), move.san];
      const isStandardStartPos = (standardFenStackRef.current[0] || '').startsWith(
        'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'
      );
      const isLiveBookMove =
        activeVariant === 'standard' &&
        isStandardStartPos &&
        isSanSequenceInOpeningBook(sanPrefixForBook);
      const prevAnalyzed = plyIdx > 0 ? analyzedMovesRef.current[plyIdx - 1] : undefined;
      const oppLeftWinningShot = Boolean(
        prevAnalyzed &&
          (prevAnalyzed.classification === 'blunder' || prevAnalyzed.classification === 'mistake') &&
          (prevAnalyzed.epl ?? 0) >= 0.25
      );

      const analysisJob = engineAnalyzeMove(
        fenBefore,
        { from: move.from, to: move.to, promotion: move.promotion },
        32,
        plyIdx,
        engineOpts({
          pockets: pocketsBefore,
          whiteChecks: checksWBefore,
          blackChecks: checksBBefore,
          isBookMove: isLiveBookMove,
          missedOpportunityForMover: oppLeftWinningShot ? true : undefined
        })
      )
        .then(quality => {
          const analysis: MoveAnalysis = {
            san: move.san,
            from: move.from,
            to: move.to,
            promotion: move.promotion,
            classification: quality.classification,
            evalBefore: quality.evalBefore,
            evalAfter: quality.evalAfter,
            expectedPointsBefore: quality.expectedPointsBefore,
            expectedPointsAfter: quality.expectedPointsAfter,
            epl: quality.epl,
            legalMoveCount: quality.legalMoveCount,
            isBookMove: quality.isBookMove,
            reason: quality.reason,
            moveAccuracy: quality.moveAccuracy,
            bestMoveSan: quality.bestMoveSan,
            bestMoveFrom: quality.bestMoveFrom,
            bestMoveTo: quality.bestMoveTo,
            pvSan: quality.pvSan,
            commentary: quality.commentary
          };
          const idx = applyAnalysis(analysis);
          if (idx === -1) return;
          const isLatestMove = idx === analyzedMovesRef.current.length - 1;
          if (isLatestMove) {
            evalScoreRef.current = quality.evalAfter;
            setEvalScore(quality.evalAfter);
            if (quality.depth) setEvalDepth(quality.depth);
          }

          if (sparringModeRef.current && activeVariant === 'standard' && move.color === activePlayerColor) {
            setLastSparringGrade({
              san: move.san,
              classification: quality.classification,
              moveAccuracy: quality.moveAccuracy,
              evalLabel: formatEvaluation(quality.evalAfter)
            });
          }

          if (activeMode === 'coach') {
            const isPlayerMove = move.color === activePlayerColor;
            const oppReasons = !isPlayerMove ? quality.reasons : [];

            setCoachLesson(prev => {
              const prevWasPlayerSlip =
                prev &&
                prev.mover === 'player' &&
                (prev.classification === 'inaccuracy' ||
                  prev.classification === 'mistake' ||
                  prev.classification === 'missed_win' ||
                  prev.classification === 'blunder');

              if (!isPlayerMove && prevWasPlayerSlip && prev) {
                return {
                  ...prev,
                  evalLabel: formatEvaluation(quality.evalAfter),
                  threats: threatsAfterMove,
                  opponentReplyNote: `${selectedBotRef.current.name} replied ${move.san}: ${oppReasons[0] || 'Look closely at what changed.'}`
                };
              }

              return {
                ply: idx + 1,
                san: move.san,
                mover: isPlayerMove ? 'player' : 'ai',
                classification: quality.classification,
                moveAccuracy: quality.moveAccuracy,
                bestMoveSan: quality.bestMoveSan,
                bestMoveFrom: quality.bestMoveFrom,
                bestMoveTo: quality.bestMoveTo,
                pvSan: quality.pvSan,
                evalLabel: formatEvaluation(quality.evalAfter),
                commentary: formatCoachMoveVoice(
                  activeCoachIdRef.current,
                  quality.classification,
                  quality.commentary
                ),
                opponentIntent: oppReasons[0],
                threats: threatsAfterMove,
                fenBefore,
                evalBeforeCp: quality.evalBefore,
                evalAfterCp: quality.evalAfter,
                aiDeepNote: null
              };
            });
          }

          if (
            liveTipsEnabledRef.current &&
            showEvalNow &&
            activeMode !== 'coach' &&
            (activeMode === 'local_2p' || move.color === activePlayerColor)
          ) {
            const sideLabel = activeMode === 'local_2p' ? (move.color === 'w' ? 'White' : 'Black') : 'You';
            const meta = CLASSIFICATION_META[quality.classification];
            const tone: 'good' | 'info' | 'warn' =
              quality.classification === 'blunder' ||
              quality.classification === 'mistake' ||
              quality.classification === 'missed_win'
                ? 'warn'
                : quality.classification === 'brilliant' ||
                  quality.classification === 'great' ||
                  quality.classification === 'best' ||
                  quality.classification === 'book'
                ? 'good'
                : 'info';
            const rawTip = quality.reasons[0] || quality.commentary;
            setLiveCoachTip({
              title: `${sideLabel}: ${move.san} · ${meta.label} (${quality.moveAccuracy}%)`,
              body: isCoachBotId(selectedBotRef.current.id)
                ? formatCoachMoveVoice(selectedBotRef.current.id, quality.classification, rawTip)
                : rawTip,
              tone
            });
          }

          if (
            shouldInterceptSparring &&
            matchGenRef.current === jobGen &&
            !gameOverRef.current &&
            !chessRef.current.isGameOver() &&
            chessRef.current.turn() !== activePlayerColor
          ) {
            const evalLossCp =
              activePlayerColor === 'w'
                ? quality.evalBefore - quality.evalAfter
                : quality.evalAfter - quality.evalBefore;
            const isMistakeOrWorse =
              quality.classification === 'blunder' ||
              quality.classification === 'mistake' ||
              quality.classification === 'missed_win';
            if (isMistakeOrWorse && quality.bestMoveSan && quality.bestMoveSan !== move.san) {
              setPendingSparringRetry({
                playedSan: move.san,
                classification: quality.classification,
                moveAccuracy: quality.moveAccuracy,
                evalLossCp: Math.max(0, Math.round(evalLossCp)),
                bestMoveSan: quality.bestMoveSan,
                bestMoveFrom: quality.bestMoveFrom,
                bestMoveTo: quality.bestMoveTo,
                pvSan: quality.pvSan,
                reason: quality.reasons[0] || quality.commentary,
                fenAfter: activeChess.fen()
              });
            } else {
              triggerAIMove(chessRef.current);
            }
          }
        })
        .catch(() => {
          // Analysis unavailable: keep the move, just drop the "pending" marker
          applyAnalysis({ ...provisional, pending: undefined });
          if (
            shouldInterceptSparring &&
            matchGenRef.current === jobGen &&
            !gameOverRef.current &&
            !chessRef.current.isGameOver() &&
            chessRef.current.turn() !== activePlayerColor
          ) {
            triggerAIMove(chessRef.current);
          }
        });
      pendingAnalysesRef.current.add(analysisJob);
      analysisJob.finally(() => pendingAnalysesRef.current.delete(analysisJob));

      if (!showEvalNow) {
        setLiveCoachTip(null);
      }

      if (activeVariant === 'three_check' && activeChess.inCheck()) {
        if (move.color === 'w') {
          const nextCount = checksWhiteRef.current + 1;
          checksWhiteRef.current = nextCount;
          setChecksWhite(nextCount);
          if (nextCount >= 3) {
            finishGame('1-0', 'Three checks delivered! White wins.');
            return;
          }
        } else {
          const nextCount = checksBlackRef.current + 1;
          checksBlackRef.current = nextCount;
          setChecksBlack(nextCount);
          if (nextCount >= 3) {
            finishGame('0-1', 'Three checks delivered! Black wins.');
            return;
          }
        }
      }

      if (activeVariant === 'king_of_the_hill') {
        const kingWinner = checkKingOfTheHillWin(activeChess);
        if (kingWinner) {
          finishGame(kingWinner === 'w' ? '1-0' : '0-1', 'King reached center hill! Victory.');
          return;
        }
      }

      if (activeVariant === 'racing_kings') {
        const racingWinner = checkRacingKingsWin(activeChess);
        if (racingWinner) {
          finishGame(racingWinner === 'w' ? '1-0' : '0-1', 'King reached the 8th rank! Victory.');
          return;
        }
      }

      if (activeVariant === 'duck_chess' && (activeMode === 'local_2p' || move.color === activePlayerColor)) {
        setIsPlacingDuck(true);
      }

      if (activeChess.isCheckmate()) {
        updatePremoveQueue([]);
        const result = activeChess.turn() === 'w' ? '0-1' : '1-0';
        finishGame(result, 'checkmate');
        return;
      }
      const moveDrawState = evaluateDrawState(activeChess);
      if (moveDrawState.isAutomaticDraw) {
        updatePremoveQueue([]);
        finishGame('1/2-1/2', formatAutoDrawReason(moveDrawState.automaticReason));
        return;
      }
      if (moveDrawState.isClaimableDraw) {
        setHintText(formatClaimableDrawNotice(moveDrawState.claimableReasons));
      }

      if (
        !shouldInterceptSparring &&
        activeMode !== 'local_2p' &&
        activeChess.turn() !== activePlayerColor &&
        activeVariant !== 'duck_chess'
      ) {
        triggerAIMove(activeChess);
      }
    } catch {
      // Invalid move attempt
    }
  };

  const handleMakeMoveRef = useRef(handleMakeMove);
  handleMakeMoveRef.current = handleMakeMove;

  const handlePlaceDuck = (square: Square) => {
    duckSquareRef.current = square;
    setDuckSquare(square);
    setIsPlacingDuck(false);
    persistNow();
    if (opponentModeRef.current !== 'local_2p' && chessRef.current.turn() !== playerColorRef.current) {
      triggerAIMove(chessRef.current);
    }
  };

  const triggerAIMove = (currentBoard: Chess) => {
    if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
    if (premoveTimerRef.current) clearTimeout(premoveTimerRef.current);
    const gen = matchGenRef.current;
    setIsEvaluating(true);
    const thinkMode = settingsRef.current.aiThinkingMode || 'human';
    const liveBot = resolveLiveBotForMove();
    selectedBotRef.current = liveBot;
    let delay: number;
    if (thinkMode === 'instant' || settingsRef.current.batterySaver) {
      delay = settingsRef.current.batterySaver ? 180 : 380;
    } else {
      const botColor = currentBoard.turn() as PieceColor;
      const botRemainingSec = botColor === 'w' ? whiteTimeRef.current : blackTimeRef.current;
      delay = isTimelessRef.current
        ? computeHumanThinkDelayMs(currentBoard, liveBot, 600, 600)
        : computeHumanThinkDelayMs(
            currentBoard,
            liveBot,
            initialTimeSecRef.current,
            botRemainingSec
          );
    }

    // Coach signature repertoire & Noctie-style natural opening variety during early plies
    let openingBookMove: { from: string; to: string; promotion?: string } | null = null;
    if (
      isCoachBotId(liveBot.id) &&
      selectedVariantRef.current === 'standard' &&
      !customStateRef.current
    ) {
      openingBookMove = pickCoachOpeningMove(currentBoard, liveBot.id);
    }
    if (
      !openingBookMove &&
      sparringModeRef.current &&
      selectedVariantRef.current === 'standard' &&
      !customStateRef.current &&
      currentBoard.history().length < 10
    ) {
      const continuations = getOpeningContinuations(currentBoard.history()).slice(0, 3);
      if (continuations.length > 0) {
        const legalMap = new Map(currentBoard.moves({ verbose: true }).map(m => [m.san, m]));
        const weighted = continuations
          .map(c => ({ cont: c, move: legalMap.get(c.san) }))
          .filter((item): item is { cont: (typeof continuations)[number]; move: ReturnType<Chess['moves']>[number] & { from: Square; to: Square; promotion?: string } } => Boolean(item.move));
        if (weighted.length > 0) {
          const totalWeight = weighted.reduce((acc, w) => acc + Math.max(1, w.cont.sampleGames), 0);
          let roll = Math.random() * totalWeight;
          for (const item of weighted) {
            roll -= Math.max(1, item.cont.sampleGames);
            if (roll <= 0) {
              openingBookMove = {
                from: item.move.from,
                to: item.move.to,
                promotion: item.move.promotion
              };
              break;
            }
          }
          if (!openingBookMove) {
            openingBookMove = {
              from: weighted[0].move.from,
              to: weighted[0].move.to,
              promotion: weighted[0].move.promotion
            };
          }
        }
      }
    }

    // The bot searches in the engine worker while its human-like think delay elapses
    aiRequestTokenRef.current += 1;
    const requestToken = aiRequestTokenRef.current;
    const requestFen = currentBoard.fen();
    let botErrorMessage: string | null = null;
    const botMoveRequest = openingBookMove
      ? Promise.resolve(openingBookMove)
      : engineGetAIMove(currentBoard, liveBot, engineOpts()).catch(err => {
          botErrorMessage = isEngineWorkerError(err)
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Engine worker failed to compute a reply.';
          return null;
        });
    const effectiveDelay = delay;

    aiTimerRef.current = setTimeout(() => {
      aiTimerRef.current = null;
      botMoveRequest.then(botMove => {
      if (
        requestToken !== aiRequestTokenRef.current ||
        gen !== matchGenRef.current ||
        isMandatoryChessGameOver(currentBoard) ||
        gameOverRef.current ||
        currentBoard.fen() !== requestFen
      ) {
        setIsEvaluating(false);
        return;
      }
      setIsEvaluating(false);

      if (!botMove && botErrorMessage) {
        resetEngineWorkers();
        setHintText(`Engine error: ${botErrorMessage}`);
        return;
      }

      if (botMove) {
        handleMakeMoveRef.current({
          from: botMove.from as Square,
          to: botMove.to as Square,
          promotion: botMove.promotion
        });

        if (selectedVariantRef.current === 'duck_chess') {
          duckTimerRef.current = setTimeout(() => {
            duckTimerRef.current = null;
            if (gen !== matchGenRef.current || gameOverRef.current) return;
            const emptySquares: Square[] = [];
            const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
            for (let f = 0; f < 8; f++) {
              for (let r = 1; r <= 8; r++) {
                const sq = `${files[f]}${r}` as Square;
                if (!currentBoard.get(sq) && sq !== duckSquareRef.current) {
                  emptySquares.push(sq);
                }
              }
            }
            if (emptySquares.length > 0) {
              const randomSq = emptySquares[Math.floor(Math.random() * emptySquares.length)];
              duckSquareRef.current = randomSq;
              setDuckSquare(randomSq);
              setIsPlacingDuck(false);
            }
          }, 180);
        }

        // Execute next queued premove almost instantly (Chess.com feel) if still legal after AI responds
        const activeColor = playerColorRef.current;
        if (
          gen === matchGenRef.current &&
          !gameOverRef.current &&
          !isMandatoryChessGameOver(currentBoard) &&
          currentBoard.turn() === activeColor &&
          selectedVariantRef.current !== 'duck_chess' &&
          premoveQueueRef.current.length > 0
        ) {
          premoveTimerRef.current = setTimeout(() => {
            premoveTimerRef.current = null;
            const colorNow = playerColorRef.current;
            const queue = premoveQueueRef.current;
            if (
              gen !== matchGenRef.current ||
              gameOverRef.current ||
              queue.length === 0 ||
              isMandatoryChessGameOver(currentBoard) ||
              currentBoard.turn() !== colorNow
            ) {
              return;
            }
            const [nextPm, ...rest] = queue;
            const legalMatch = currentBoard
              .moves({ square: nextPm.from, verbose: true })
              .find(m => m.to === nextPm.to && (!m.promotion || m.promotion === (nextPm.promotion || 'q')));

            if (legalMatch && nextPm.to !== duckSquareRef.current) {
              updatePremoveQueue(rest);
              handleMakeMoveRef.current({
                from: nextPm.from,
                to: nextPm.to,
                promotion: nextPm.promotion || (legalMatch.promotion ? 'q' : undefined),
                isPremoveExecution: true
              });
            } else {
              // Cancel invalidated premove chain immediately
              updatePremoveQueue([]);
            }
          }, 25);
        }
      }
      });
    }, effectiveDelay);
  };

  const buildMoveTextFromList = (moves: MoveAnalysis[]) => {
    const parts: string[] = [];
    for (let i = 0; i < moves.length; i += 2) {
      const num = Math.floor(i / 2) + 1;
      const wSan = moves[i]?.san || '';
      const bSan = moves[i + 1]?.san;
      parts.push(bSan ? `${num}. ${wSan} ${bSan}` : `${num}. ${wSan}`);
    }
    return parts.join(' ');
  };

  const finishGame = (result: '1-0' | '0-1' | '1/2-1/2', reason: string) => {
    clearEngineTimers();
    clearSavedMatch();
    setPendingResumeMatch(null);
    setClockRunning(false);
    const overObj = { result, reason };
    gameOverRef.current = overObj;
    setGameOverResult(overObj);

    const activePlayerColor = playerColorRef.current;
    const activeMode = opponentModeRef.current;
    const activeBot = selectedBotRef.current;
    const activeVariant = selectedVariantRef.current;
    const activeChess = chessRef.current;
    const activeCustom = customStateRef.current;
    const inCustom = !!activeCustom;
    const movesAtFinish = analyzedMovesRef.current;
    const pgnAtFinish = inCustom
      ? buildMoveTextFromList(movesAtFinish)
      : activeChess.history().length === movesAtFinish.length
      ? activeChess.pgn()
      : buildMoveTextFromList(movesAtFinish);

    if (reason.toLowerCase().includes('checkmate')) {
      sounds.playCheckmate();
      if ((result === '1-0' && activePlayerColor === 'w') || (result === '0-1' && activePlayerColor === 'b')) {
        if (activeMode !== 'local_2p' && activeBot.id && !activeBot.isCustom) {
          setDefeatedBotIds(recordDefeatedBot(activeBot.id));
        }
      }
    } else if ((result === '1-0' && activePlayerColor === 'w') || (result === '0-1' && activePlayerColor === 'b')) {
      sounds.playVictory();
      if (activeMode !== 'local_2p' && activeBot.id && !activeBot.isCustom) {
        setDefeatedBotIds(recordDefeatedBot(activeBot.id));
      }
    }

    // Save once the engine worker has finished grading the final moves
    const saveRecord = () => {
      const movesSnapshot = movesAtFinish.map(m => finalizedAnalysesRef.current.get(m) ?? m);
      const accuracyW = calculateAccuracyFromMoves(movesSnapshot, 'w');
      const accuracyB = calculateAccuracyFromMoves(movesSnapshot, 'b');
      const blunders = movesSnapshot.filter(m => m.classification === 'blunder').length;

      const gameRecord: GameHistoryItem = {
        id: `game-${Date.now()}`,
        date: new Date().toISOString().split('T')[0],
        variant: activeVariant,
        playerColor: activePlayerColor,
        opponentName:
          activeMode === 'local_2p'
            ? 'Pass & Play (Local 2P)'
            : activeMode === 'coach'
            ? `${activeBot.name} (Coach)`
            : activeBot.name,
        opponentElo: activeMode === 'local_2p' ? 0 : activeBot.elo,
        timeControl: timeControlName,
        result,
        reason: reason as GameHistoryItem['reason'],
        movesCount: movesSnapshot.length,
        pgn: pgnAtFinish,
        startFen: !inCustom ? startFenForReplay : undefined,
        startCustomConfig: inCustom && activeCustom ? activeCustom.config : undefined,
        accuracyWhite: accuracyW,
        accuracyBlack: accuracyB,
        playerAccuracy: activePlayerColor === 'w' ? accuracyW : accuracyB,
        blundersCount: blunders,
        analyzedMoves: movesSnapshot
      };

      onSaveGame(gameRecord);
    };

    const inFlight = [...pendingAnalysesRef.current];
    if (inFlight.length > 0) {
      Promise.allSettled(inFlight).then(saveRecord);
    } else {
      saveRecord();
    }
  };

  const handleGetHint = () => {
    if (!hintsEnabled || !!gameOverResult) return;
    if (customState) {
      hintRequestTokenRef.current += 1;
      const token = hintRequestTokenRef.current;
      const stateAtRequest =
        reviewPly !== null
          ? replayCustomHistory(activeCustomConfig ?? customState.config, selectedVariant, customState.history, reviewPly)
          : customState;
      setHintText('Engine is thinking…');
      engineSearchCustom(stateAtRequest, selectedVariant, 4, 650, 1)
        .then(result => {
          if (token !== hintRequestTokenRef.current) return;
          const line = result.lines[0];
          if (line) {
            setHintArrow({ from: line.from, to: line.to });
            setHintText(`Engine recommends ${line.san} (${formatEvaluation(result.score)})`);
          } else {
            setHintText(null);
          }
        })
        .catch(() => {
          if (token === hintRequestTokenRef.current) setHintText(null);
        });
      return;
    }
    // Time-bounded search in the engine worker / Fairy-Stockfish
    hintRequestTokenRef.current += 1;
    const token = hintRequestTokenRef.current;
    const board =
      reviewPly !== null
        ? replayVariantHistory(startFenForReplay, selectedVariant, analyzedMoves, reviewPly).chess
        : chess;
    const fenAtRequest = board.fen();
    setHintText('Engine is thinking…');
    engineSearch(board, 4, 1200, engineOpts())
      .then(result => {
        if (token !== hintRequestTokenRef.current || board.fen() !== fenAtRequest) return;
        if (result.bestMove) {
          setHintArrow({ from: result.bestMove.from, to: result.bestMove.to });
          setHintText(`Engine recommends ${result.bestMove.san} (${formatEvaluation(result.score)})`);
        } else {
          setHintText(null);
        }
      })
      .catch(() => {
        if (token === hintRequestTokenRef.current) setHintText(null);
      });
  };

  const handleTakeback = () => {
    if (!undosEnabled || gameOverResult || isEvaluating) return;
    if (analyzedMoves.length === 0) return;

    clearEngineTimers();
    matchGenRef.current += 1;
    updatePremoveQueue([]);
    setPendingHumanMove(null);
    setReviewPly(null);
    setSelectedDropPiece(null);
    setSelectedCustomDropPiece(null);
    setIsPlacingDuck(false);

    if (isCustomMode && customState) {
      if (customHistoryStackRef.current.length === 0) return;
      const plyToUndo =
        opponentMode === 'local_2p'
          ? 1
          : customState.turn === playerColor && customHistoryStackRef.current.length >= 2
          ? 2
          : 1;
      let restored: CustomGameState | undefined;
      let undone = 0;
      for (let i = 0; i < plyToUndo; i++) {
        const popped = customHistoryStackRef.current.pop();
        if (popped) {
          restored = popped;
          undone++;
        }
      }
      if (!restored || undone === 0) return;
      customStateRef.current = restored;
      setCustomState(restored);
      const remaining = analyzedMoves.slice(0, Math.max(0, analyzedMoves.length - undone));
      analyzedMovesRef.current = remaining;
      setAnalyzedMoves(remaining);
      setHintArrow(null);
      setHintText(null);
      setCoachLesson(null);
      setCoachDeepError(null);
      setCoachHintStep(0);
      persistNow();
      const restoredEval =
        remaining.length > 0 ? remaining[remaining.length - 1].evalAfter : initialEvalScore;
      evalScoreRef.current = restoredEval;
      setEvalScore(restoredEval);
      setEvalDepth(0);
      return;
    }

    // Undo 1 ply in local 2-player mode, or undo AI reply + player move when awaiting player in AI mode
    const plyToUndo =
      opponentMode === 'local_2p'
        ? 1
        : chess.turn() === playerColor && analyzedMoves.length >= 2
        ? 2
        : 1;

    let undone = 0;
    if (selectedVariant === 'crazyhouse' && standardFenStackRef.current.length > 0) {
      let restoredFen: string | undefined;
      let restoredPocket: { w: DropPieceType[]; b: DropPieceType[] } | undefined;
      for (let i = 0; i < plyToUndo; i++) {
        const f = standardFenStackRef.current.pop();
        const p = crazyhousePocketStackRef.current.pop();
        if (f) {
          restoredFen = f;
          restoredPocket = p;
          undone++;
        }
      }
      if (undone === 0 || !restoredFen) return;
      let restoredBoard: Chess;
      try {
        restoredBoard = new Chess(restoredFen);
      } catch {
        restoredBoard = new Chess(restoredFen, { skipValidation: true });
      }
      chessRef.current = restoredBoard;
      setChess(restoredBoard);
      if (restoredPocket) {
        crazyhousePocketRef.current = restoredPocket;
        setCrazyhousePocket(restoredPocket);
      }
    } else {
      for (let i = 0; i < plyToUndo; i++) {
        if (chess.undo()) {
          undone++;
          standardFenStackRef.current.pop();
          crazyhousePocketStackRef.current.pop();
        }
      }
      if (undone === 0) return;
    }

    const remaining = analyzedMoves.slice(0, Math.max(0, analyzedMoves.length - undone));
    analyzedMovesRef.current = remaining;
    setAnalyzedMoves(remaining);
    setHintArrow(null);
    setHintText(null);
    setCoachLesson(null);
    setCoachDeepError(null);
    setCoachHintStep(0);
    setPendingSparringRetry(null);
    persistNow();
    const restoredEval =
      remaining.length > 0 ? remaining[remaining.length - 1].evalAfter : initialEvalScore;
    evalScoreRef.current = restoredEval;
    setEvalScore(restoredEval);
  };

  const handleSparringRetryMove = () => {
    if (!pendingSparringRetry || gameOverResult || isEvaluating) return;
    if (chessRef.current.undo()) {
      standardFenStackRef.current.pop();
      crazyhousePocketStackRef.current.pop();
      const remaining = analyzedMovesRef.current.slice(0, Math.max(0, analyzedMovesRef.current.length - 1));
      analyzedMovesRef.current = remaining;
      setAnalyzedMoves(remaining);
      setPendingSparringRetry(null);
      setHintArrow(null);
      setHintText(null);
      persistNow();
      const restoredEval =
        remaining.length > 0 ? remaining[remaining.length - 1].evalAfter : initialEvalScore;
      evalScoreRef.current = restoredEval;
      setEvalScore(restoredEval);
    }
  };

  const handleSparringPlayOn = () => {
    if (!pendingSparringRetry || gameOverResult) return;
    setPendingSparringRetry(null);
    setHintArrow(null);
    setHintText(null);
    if (
      opponentModeRef.current !== 'local_2p' &&
      !chessRef.current.isGameOver() &&
      chessRef.current.turn() !== playerColorRef.current
    ) {
      triggerAIMove(chessRef.current);
    }
  };

  const handleCrazyhouseDrop = (sq: Square) => {
    if (gameOverRef.current || isCustomMode || selectedVariantRef.current !== 'crazyhouse') return;
    if (!selectedDropPiece) return;
    const activeChess = chessRef.current;
    const side = activeChess.turn();
    if (opponentModeRef.current !== 'local_2p' && side !== playerColorRef.current) return;
    if (!crazyhousePocketRef.current[side].includes(selectedDropPiece)) return;
    if (activeChess.get(sq)) return;
    if (selectedDropPiece === 'p' && (sq[1] === '1' || sq[1] === '8')) return;

    const fenBefore = activeChess.fen();
    const parts = fenBefore.split(' ');
    const nextChess = new Chess(fenBefore, { skipValidation: true });
    nextChess.put({ type: selectedDropPiece, color: side }, sq);
    const placedFen = nextChess.fen().split(' ');
    const nextTurn: PieceColor = side === 'w' ? 'b' : 'w';
    const nextHalf = '0';
    const nextFull = side === 'b' ? String((parseInt(parts[5] || '1', 10) || 1) + 1) : parts[5] || '1';

    // Ensure dropping side does not leave its own king in check
    try {
      const checkSelfFen = [placedFen[0], side, parts[2] || '-', '-', nextHalf, parts[5] || '1'].join(' ');
      const selfBoard = new Chess(checkSelfFen, { skipValidation: true });
      if (selfBoard.inCheck()) {
        setNotationError('Cannot drop piece while leaving your king in check');
        return;
      }
    } catch {
      // ignore if custom start fen lacks a king
    }

    const finalFen = [placedFen[0], nextTurn, parts[2] || '-', '-', nextHalf, nextFull].join(' ');
    let droppedBoard: Chess;
    try {
      droppedBoard = new Chess(finalFen);
    } catch {
      droppedBoard = new Chess(finalFen, { skipValidation: true });
    }

    const pocketsBefore = {
      w: [...crazyhousePocketRef.current.w],
      b: [...crazyhousePocketRef.current.b]
    };
    const plyIdx = analyzedMovesRef.current.length;

    standardFenStackRef.current.push(fenBefore);
    crazyhousePocketStackRef.current.push(pocketsBefore);

    const dropPiece = selectedDropPiece;
    const nextPocket = {
      w: [...pocketsBefore.w],
      b: [...pocketsBefore.b]
    };
    const rmIdx = nextPocket[side].indexOf(dropPiece);
    if (rmIdx !== -1) nextPocket[side].splice(rmIdx, 1);
    crazyhousePocketRef.current = nextPocket;
    setCrazyhousePocket(nextPocket);
    setSelectedDropPiece(null);
    setNotationError(null);
    setReviewPly(null);
    setHintArrow(null);
    setHintText(null);

    chessRef.current = droppedBoard;
    setChess(droppedBoard);

    if (!clockRunning) setClockRunning(true);
    if (incrementSec > 0) {
      if (side === 'w') setWhiteTime(t => t + incrementSec);
      else setBlackTime(t => t + incrementSec);
    }

    if (droppedBoard.inCheck()) sounds.playCheck();
    else sounds.playMove();

    const dropLabel = dropPiece === 'p' ? '' : dropPiece.toUpperCase();
    const checkSuffix = droppedBoard.isCheckmate() ? '#' : droppedBoard.inCheck() ? '+' : '';
    const dropSan = `${dropLabel}@${sq}${checkSuffix}`;
    const evalBefore = quickVariantStaticEval(activeChess, 'crazyhouse', { pockets: pocketsBefore });
    const evalAfter = quickVariantStaticEval(droppedBoard, 'crazyhouse', { pockets: nextPocket });

    const provisionalDrop: MoveAnalysis = {
      san: dropSan,
      from: dropPiece.toUpperCase(),
      to: sq,
      classification: 'good',
      evalBefore,
      evalAfter,
      pending: true
    };
    const updated = [...analyzedMovesRef.current, provisionalDrop];
    analyzedMovesRef.current = updated;
    setAnalyzedMoves(updated);
    persistNow();

    const applyDropAnalysis = (analysis: MoveAnalysis) => {
      finalizedAnalysesRef.current.set(provisionalDrop, analysis);
      const idx = analyzedMovesRef.current.indexOf(provisionalDrop);
      if (idx === -1) return -1;
      const patched = [...analyzedMovesRef.current];
      patched[idx] = analysis;
      analyzedMovesRef.current = patched;
      setAnalyzedMoves(patched);
      return idx;
    };

    const dropJob = engineAnalyzeMove(
      fenBefore,
      { from: dropPiece.toUpperCase(), to: sq },
      120,
      plyIdx,
      engineOpts({ pockets: pocketsBefore }),
      dropSan
    )
      .then(quality => {
        const analysis: MoveAnalysis = {
          san: dropSan,
          from: dropPiece.toUpperCase(),
          to: sq,
          classification: quality.classification,
          evalBefore: quality.evalBefore,
          evalAfter: quality.evalAfter,
          expectedPointsBefore: quality.expectedPointsBefore,
          expectedPointsAfter: quality.expectedPointsAfter,
          epl: quality.epl,
          legalMoveCount: quality.legalMoveCount,
          isBookMove: false,
          reason: quality.reason,
          moveAccuracy: quality.moveAccuracy,
          bestMoveSan: quality.bestMoveSan,
          bestMoveFrom: quality.bestMoveFrom,
          bestMoveTo: quality.bestMoveTo,
          pvSan: quality.pvSan,
          commentary: quality.commentary
        };
        const idx = applyDropAnalysis(analysis);
        if (idx === -1) return;
        if (idx === analyzedMovesRef.current.length - 1) {
          evalScoreRef.current = quality.evalAfter;
          setEvalScore(quality.evalAfter);
          if (quality.depth) setEvalDepth(quality.depth);
        }
      })
      .catch(() => {
        applyDropAnalysis({ ...provisionalDrop, pending: undefined });
      });
    pendingAnalysesRef.current.add(dropJob);
    dropJob.finally(() => pendingAnalysesRef.current.delete(dropJob));

    if (droppedBoard.isCheckmate()) {
      updatePremoveQueue([]);
      finishGame(droppedBoard.turn() === 'w' ? '0-1' : '1-0', 'checkmate');
      return;
    }
    const dropDrawState = evaluateDrawState(droppedBoard);
    if (dropDrawState.isAutomaticDraw) {
      updatePremoveQueue([]);
      finishGame('1/2-1/2', formatAutoDrawReason(dropDrawState.automaticReason));
      return;
    }
    if (dropDrawState.isClaimableDraw) {
      setHintText(formatClaimableDrawNotice(dropDrawState.claimableReasons));
    }

    if (opponentModeRef.current !== 'local_2p' && droppedBoard.turn() !== playerColorRef.current) {
      triggerAIMove(droppedBoard);
    }
  };

  const handleCoachStepHint = () => {
    if (isCustomMode || !!gameOverResult || chess.turn() !== playerColor) return;
    hintRequestTokenRef.current += 1;
    const token = hintRequestTokenRef.current;
    const board = chess;
    const fenAtRequest = board.fen();
    const step = coachHintStep;
    engineSearch(board, 3, 150, { quiescenceDepth: 2, withReasons: true, ...engineOpts() })
      .then(result => {
        if (token !== hintRequestTokenRef.current || board.fen() !== fenAtRequest) return;
        const best = result.bestMove;
        if (!best) return;
        const reasons = result.reasons;
        if (step === 0) {
          setCoachHintStep(1);
          setHintArrow({ from: best.from as Square, to: best.from as Square });
          setHintText(`Coach Tip: Focus on your ${best.piece.toUpperCase()} on ${best.from} — ${reasons[0] || 'improves piece activity.'}`);
        } else {
          setCoachHintStep(2);
          setHintArrow({ from: best.from as Square, to: best.to as Square });
          setHintText(`Coach Best Move: ${best.san} (${formatEvaluation(result.score)}) — ${reasons[0] || 'maintains initiative.'}`);
        }
      })
      .catch(() => {
        /* hint unavailable */
      });
  };

  const handleAskCoachDeepLive = async () => {
    if (!coachLesson || loadingCoachDeep) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setCoachDeepError('Offline — Cloud Coach requires an internet connection. Use Local Breakdown below.');
      return;
    }
    setLoadingCoachDeep(true);
    setCoachDeepError(null);
    try {
      const res = await fetch('/api/coach/explain-move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fenBefore: coachLesson.fenBefore,
          playedSan: coachLesson.san,
          bestSan: coachLesson.bestMoveSan,
          classification: coachLesson.classification,
          evalBeforeCp: coachLesson.evalBeforeCp,
          evalAfterCp: coachLesson.evalAfterCp,
          moveAccuracy: coachLesson.moveAccuracy,
          pvSan: coachLesson.pvSan,
          threats: coachLesson.threats,
          mode: 'live_coach',
          coachId: activeCoach.id,
          playerColor
        })
      });
      if (res.ok) {
        const data = await res.json();
        setCoachLesson(prev => (prev ? { ...prev, aiDeepNote: data } : prev));
      } else {
        const errMessage = await readErrorFromResponse(res, 'Cloud Gemini coaching request failed.');
        setCoachDeepError(errMessage);
      }
    } catch {
      setCoachDeepError('Network unavailable. Check your connection or use Local Breakdown below.');
    } finally {
      setLoadingCoachDeep(false);
    }
  };

  const handleUseLocalDeepLive = () => {
    if (!coachLesson || loadingCoachOffline) return;
    setLoadingCoachOffline(true);
    setCoachDeepError(null);
    try {
      const localData = buildClientLocalMoveExplanation({
        playedSan: coachLesson.san,
        bestSan: coachLesson.bestMoveSan,
        classification: coachLesson.classification,
        evalBeforeCp: coachLesson.evalBeforeCp,
        evalAfterCp: coachLesson.evalAfterCp,
        moveAccuracy: coachLesson.moveAccuracy,
        pvSan: coachLesson.pvSan,
        threats: coachLesson.threats,
        coachId: activeCoach.id
      });
      setCoachLesson(prev => (prev ? { ...prev, aiDeepNote: localData } : prev));
    } finally {
      setLoadingCoachOffline(false);
    }
  };

  const handleCopyPgn = async () => {
    const pgnText = isCustomMode
      ? buildMoveTextFromList(analyzedMoves)
      : chess.history().length === analyzedMoves.length
      ? chess.pgn()
      : buildMoveTextFromList(analyzedMoves);
    if (!pgnText) return;
    try {
      await navigator.clipboard.writeText(pgnText);
      setCopiedPgn(true);
      setTimeout(() => setCopiedPgn(false), 1800);
    } catch {
      // clipboard permission unavailable
    }
  };

  const handleCopyFen = async () => {
    if (isCustomMode) return;
    try {
      await navigator.clipboard.writeText(chess.fen());
      setCopiedFen(true);
      setTimeout(() => setCopiedFen(false), 1800);
    } catch {
      // clipboard permission unavailable
    }
  };

  const handleLoadFen = (e: React.FormEvent) => {
    e.preventDefault();
    if (isCustomMode) return;
    const raw = fenInput.trim();
    if (!raw) return;
    try {
      const nextChess = new Chess(raw);
      resetSharedMatchState(initialTimeSec);
      setStartFenForReplay(nextChess.fen());
      chessRef.current = nextChess;
      setChess(nextChess);
      setEvalScore(
        quickVariantStaticEval(nextChess, selectedVariantRef.current, {
          pockets: crazyhousePocketRef.current,
          whiteChecks: checksWhiteRef.current,
          blackChecks: checksBlackRef.current
        })
      );
      setFenStatus('FEN loaded');
      setShowFenTools(false);
      if (opponentMode !== 'local_2p' && !nextChess.isGameOver() && nextChess.turn() !== playerColor) {
        triggerAIMove(nextChess);
      }
    } catch {
      setFenStatus('Invalid FEN string');
    }
  };

  const formatClock = (seconds: number) => {
    if (isTimeless) return '∞';
    const safeSec = Math.max(0, seconds);
    const mins = Math.floor(safeSec / 60);
    const secs = safeSec % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  // Compute legal moves for Custom / Chaturanga mode (memoized so clock ticks do not recompute or break board memo)
  const customLegalMoves = useMemo(
    () => (customState ? getAllLegalMoves(customState) : []),
    [customState]
  );

  const activeTitle = activeCustomConfig ? activeCustomConfig.name : variantDef.name;
  const detectedOpening = !isCustomMode ? detectOpening(analyzedMoves.map(m => m.san)) : null;

  // Material captured balance on standard chess.js board (derived dynamically from startFenForReplay)
  const materialSummary = (() => {
    if (isCustomMode) return { whiteCap: [] as string[], blackCap: [] as string[], whiteLead: 0, blackLead: 0 };
    const startCountsW: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    const startCountsB: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    const placement = (startFenForReplay || '').split(' ')[0] || '';
    for (const ch of placement) {
      if (ch === '/' || (ch >= '1' && ch <= '8')) continue;
      const lower = ch.toLowerCase();
      if (!(lower in startCountsW)) continue;
      if (ch === ch.toUpperCase()) startCountsW[lower] += 1;
      else startCountsB[lower] += 1;
    }
    const currentW: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    const currentB: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    for (const row of chess.board()) {
      for (const sq of row) {
        if (!sq || sq.type === 'k') continue;
        if (sq.color === 'w') currentW[sq.type] = (currentW[sq.type] || 0) + 1;
        else currentB[sq.type] = (currentB[sq.type] || 0) + 1;
      }
    }
    const weights: Record<string, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 };
    const order = ['q', 'r', 'b', 'n', 'p'];
    const whiteCap: string[] = [];
    const blackCap: string[] = [];
    let wPts = 0;
    let bPts = 0;
    for (const t of order) {
      wPts += (currentW[t] || 0) * weights[t];
      bPts += (currentB[t] || 0) * weights[t];
      const lostB = Math.max(0, startCountsB[t] - (currentB[t] || 0));
      const lostW = Math.max(0, startCountsW[t] - (currentW[t] || 0));
      for (let i = 0; i < lostB; i++) whiteCap.push(t);
      for (let i = 0; i < lostW; i++) blackCap.push(t);
    }
    return {
      whiteCap,
      blackCap,
      whiteLead: Math.max(0, wPts - bPts),
      blackLead: Math.max(0, bPts - wPts)
    };
  })();

  const fogVisibleSquares = useMemo<ReadonlySet<string> | undefined>(() => {
    if (selectedVariant !== 'fog_of_war' || isCustomMode || gameOverResult || reviewPly !== null) {
      return undefined;
    }
    const viewerColor: PieceColor = opponentMode === 'local_2p' ? activeTurn : playerColor;
    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const brd = chess.board();
    const visible = new Set<string>();
    const addSq = (r: number, c: number) => {
      if (r >= 0 && r < 8 && c >= 0 && c < 8) {
        visible.add(`${files[c]}${8 - r}`);
      }
    };
    const slide = (r: number, c: number, dr: number, dc: number) => {
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        addSq(nr, nc);
        if (brd[nr][nc]) break;
        nr += dr;
        nc += dc;
      }
    };

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = brd[r][c];
        if (!piece || piece.color !== viewerColor) continue;
        addSq(r, c);
        if (piece.type === 'p') {
          const dir = viewerColor === 'w' ? -1 : 1;
          const startRow = viewerColor === 'w' ? 6 : 1;
          if (r + dir >= 0 && r + dir < 8) {
            if (!brd[r + dir][c]) {
              addSq(r + dir, c);
              if (r === startRow && r + 2 * dir >= 0 && r + 2 * dir < 8 && !brd[r + 2 * dir][c]) {
                addSq(r + 2 * dir, c);
              }
            }
            if (c - 1 >= 0 && brd[r + dir][c - 1] && brd[r + dir][c - 1]!.color !== viewerColor) {
              addSq(r + dir, c - 1);
            }
            if (c + 1 < 8 && brd[r + dir][c + 1] && brd[r + dir][c + 1]!.color !== viewerColor) {
              addSq(r + dir, c + 1);
            }
          }
        } else if (piece.type === 'n') {
          for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
            addSq(r + dr, c + dc);
          }
        } else if (piece.type === 'k') {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (dr !== 0 || dc !== 0) addSq(r + dr, c + dc);
            }
          }
        } else if (piece.type === 'b' || piece.type === 'q') {
          slide(r, c, -1, -1);
          slide(r, c, -1, 1);
          slide(r, c, 1, -1);
          slide(r, c, 1, 1);
        }
        if (piece.type === 'r' || piece.type === 'q') {
          slide(r, c, -1, 0);
          slide(r, c, 1, 0);
          slide(r, c, 0, -1);
          slide(r, c, 0, 1);
        }
      }
    }
    return visible;
  }, [selectedVariant, isCustomMode, gameOverResult, reviewPly, opponentMode, activeTurn, playerColor, chess, analyzedMoves.length]);

  const crazyhouseDropTargets = useMemo<ReadonlySet<string> | null>(() => {
    if (
      selectedVariant !== 'crazyhouse' ||
      isCustomMode ||
      gameOverResult ||
      reviewPly !== null ||
      !selectedDropPiece
    ) {
      return null;
    }
    const turn = chess.turn();
    if (opponentMode !== 'local_2p' && turn !== playerColor) return null;
    if (!crazyhousePocket[turn].includes(selectedDropPiece)) return null;
    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const brd = chess.board();
    const targets = new Set<string>();
    for (let r = 0; r < 8; r++) {
      if (selectedDropPiece === 'p' && (r === 0 || r === 7)) continue;
      for (let c = 0; c < 8; c++) {
        if (!brd[r][c]) {
          targets.add(`${files[c]}${8 - r}`);
        }
      }
    }
    return targets;
  }, [selectedVariant, isCustomMode, gameOverResult, reviewPly, selectedDropPiece, chess, opponentMode, playerColor, crazyhousePocket, analyzedMoves.length]);

  const customDropTargets = useMemo<{ row: number; col: number }[] | null>(() => {
    if (
      !isCustomMode ||
      !customState ||
      !customState.config.rules.allowDrops ||
      !selectedCustomDropPiece ||
      gameOverResult ||
      customState.winner ||
      reviewPly !== null ||
      isPlacingDuck ||
      isEvaluating
    ) {
      return null;
    }
    if (opponentMode !== 'local_2p' && customState.turn !== playerColor) return null;
    const targets = customLegalMoves
      .filter(m => m.fromRow < 0 && m.dropPiece === selectedCustomDropPiece)
      .map(m => ({ row: m.toRow, col: m.toCol }));
    return targets.length > 0 ? targets : null;
  }, [
    isCustomMode,
    customState,
    selectedCustomDropPiece,
    gameOverResult,
    reviewPly,
    isPlacingDuck,
    isEvaluating,
    opponentMode,
    playerColor,
    customLegalMoves
  ]);

  const handleCustomDropClick = (pos: { row: number; col: number }) => {
    if (!customState || !selectedCustomDropPiece || customState.winner || gameOverResult || isPlacingDuck) return;
    if (opponentMode !== 'local_2p' && customState.turn !== playerColor) return;
    const match = customLegalMoves.find(
      m => m.fromRow < 0 && m.dropPiece === selectedCustomDropPiece && m.toRow === pos.row && m.toCol === pos.col
    );
    if (!match) return;
    setSelectedCustomDropPiece(null);
    handleCustomMove(match);
  };

  const effectiveIsFlipped =
    opponentMode === 'local_2p' && settings.autoFlipLocal2P ? activeTurn === 'b' : isFlipped;

  const bottomSideColor: PieceColor = effectiveIsFlipped ? 'b' : 'w';
  const topSideColor: PieceColor = bottomSideColor === 'w' ? 'b' : 'w';

  const oppCaptured = topSideColor === 'w' ? materialSummary.whiteCap : materialSummary.blackCap;
  const oppLead = topSideColor === 'w' ? materialSummary.whiteLead : materialSummary.blackLead;
  const plyCaptured = bottomSideColor === 'w' ? materialSummary.whiteCap : materialSummary.blackCap;
  const plyLead = bottomSideColor === 'w' ? materialSummary.whiteLead : materialSummary.blackLead;

  // Legal move suggestions for typed notation input bar
  const notationSuggestions = useMemo(() => {
    if (!settings.notationInput || gameOverResult || isPlacingDuck) return [] as string[];
    const q = notationText.trim().toLowerCase().replace(/^0-0-0$/, 'o-o-o').replace(/^0-0$/, 'o-o');
    if (customState) {
      const h = customState.grid.length;
      const legal = getAllLegalMoves(customState);
      const filtered = q
        ? legal.filter(m => {
            const coord = `${coordsToSquare(m.fromRow, m.fromCol, h)}${coordsToSquare(m.toRow, m.toCol, h)}`;
            return (
              m.san.toLowerCase().startsWith(q) ||
              m.san.replace(/[+#]/g, '').toLowerCase().startsWith(q) ||
              coord.toLowerCase().startsWith(q)
            );
          })
        : legal;
      return Array.from(new Set(filtered.map(m => m.san))).slice(0, 6);
    }

    if (opponentMode !== 'local_2p' && chess.turn() !== playerColor) return [] as string[];
    const legal = chess
      .moves({ verbose: true })
      .filter(m => !duckSquare || m.to !== duckSquare);
    const filtered = q
      ? legal.filter(
          m =>
            m.san.toLowerCase().startsWith(q) ||
            m.san.replace(/[+#]/g, '').toLowerCase().startsWith(q) ||
            `${m.from}${m.to}`.toLowerCase().startsWith(q)
        )
      : legal;
    return Array.from(new Set(filtered.map(m => m.san))).slice(0, 6);
  }, [
    settings.notationInput,
    notationText,
    gameOverResult,
    isPlacingDuck,
    customState,
    chess,
    analyzedMoves.length,
    duckSquare,
    opponentMode,
    playerColor
  ]);

  const executeNotationMove = (rawInput: string) => {
    const raw = rawInput.trim();
    if (!raw || gameOverResult) return;
    setNotationError(null);

    const normalized = raw
      .replace(/^0-0-0([+#]?)$/i, 'O-O-O$1')
      .replace(/^0-0([+#]?)$/i, 'O-O$1')
      .replace(/^o-o-o([+#]?)$/i, 'O-O-O$1')
      .replace(/^o-o([+#]?)$/i, 'O-O$1');
    const cleanNoCheck = normalized.replace(/[+#!?]+$/g, '');

    if (customState) {
      if (isPlacingDuck) {
        const sqMatch = cleanNoCheck.toLowerCase().match(/^([a-z])(\d{1,2})$/);
        if (sqMatch) {
          const h = customState.grid.length;
          const w = customState.grid[0]?.length || 8;
          const col = sqMatch[1].charCodeAt(0) - 97;
          const row = h - parseInt(sqMatch[2], 10);
          if (row >= 0 && row < h && col >= 0 && col < w && !customState.grid[row][col]) {
            handleCustomPlaceDuck({ row, col });
            setNotationText('');
            return;
          }
        }
        setNotationError(`Invalid duck square "${raw}"`);
        return;
      }

      const h = customState.grid.length;
      const legal = getAllLegalMoves(customState);
      const uciMatch = cleanNoCheck.toLowerCase().match(/^([a-z]\d{1,2})[-x]?([a-z]\d{1,2})(?:=?(\+?[a-z]))?$/);
      const matched =
        legal.find(m => m.san === normalized) ||
        legal.find(m => m.san.replace(/[+#]/g, '').toLowerCase() === cleanNoCheck.toLowerCase()) ||
        (uciMatch
          ? legal.find(
              m =>
                m.fromRow >= 0 &&
                coordsToSquare(m.fromRow, m.fromCol, h) === uciMatch[1] &&
                coordsToSquare(m.toRow, m.toCol, h) === uciMatch[2] &&
                (!uciMatch[3] || m.promotion === uciMatch[3])
            )
          : undefined);

      if (!matched) {
        setNotationError(`Illegal or unknown move "${raw}"`);
        return;
      }
      handleCustomMove(matched);
      setNotationText('');
      return;
    }

    // Standard 8x8 Duck Placement via coordinate
    if (isPlacingDuck) {
      const sqMatch = cleanNoCheck.toLowerCase().match(/^([a-h][1-8])$/);
      if (sqMatch) {
        const sq = sqMatch[1] as Square;
        if (!chess.get(sq) && sq !== duckSquare) {
          handlePlaceDuck(sq);
          setNotationText('');
          return;
        }
      }
      setNotationError(`Invalid duck square "${raw}" (e.g. d5)`);
      return;
    }

    // Standard 8x8 Premove via notation when waiting on AI
    if (opponentMode !== 'local_2p' && chess.turn() !== playerColor) {
      if ((settings.premoveMode || 'infinite') === 'off') {
        setNotationError('Enable premoves or wait for AI move');
        return;
      }
      const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
      const vMap: Record<string, { type: string; color: PieceColor }> = {};
      const brd = chess.board();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = brd[r][c];
          if (p) vMap[`${files[c]}${8 - r}`] = { type: p.type, color: p.color as PieceColor };
        }
      }
      for (const pm of premoveQueueRef.current) {
        const mv = vMap[pm.from];
        if (!mv) continue;
        delete vMap[pm.from];
        vMap[pm.to] = mv;
      }

      if (normalized === 'O-O' || normalized === 'O-O-O') {
        const backRank = playerColor === 'w' ? '1' : '8';
        const kingSq = `e${backRank}` as Square;
        const targetSq = (normalized === 'O-O' ? `g${backRank}` : `c${backRank}`) as Square;
        if (vMap[kingSq]?.type === 'k' && vMap[kingSq]?.color === playerColor) {
          handleQueuePremove({ from: kingSq, to: targetSq });
          setNotationText('');
          return;
        }
      }

      const coordMatch = cleanNoCheck.toLowerCase().match(/^([a-h][1-8])[-x]?([a-h][1-8])=?([qrbn])?$/);
      if (coordMatch) {
        const from = coordMatch[1] as Square;
        const to = coordMatch[2] as Square;
        const promo = coordMatch[3];
        if (vMap[from]?.color === playerColor && from !== to) {
          handleQueuePremove({ from, to, promotion: promo });
          setNotationText('');
          return;
        }
      }
      setNotationError(`Type coordinate premove like g1f3, e2e4, or O-O`);
      return;
    }

    // Active turn legal move matching (exact SAN -> case-insensitive SAN -> UCI coordinate)
    const verboseMoves = chess
      .moves({ verbose: true })
      .filter(m => !duckSquare || m.to !== duckSquare);
    const coordMatch = cleanNoCheck.toLowerCase().match(/^([a-h][1-8])[-x]?([a-h][1-8])=?([qrbn])?$/);
    const matchedMove =
      verboseMoves.find(m => m.san === normalized) ||
      verboseMoves.find(m => m.san.replace(/[+#]/g, '').toLowerCase() === cleanNoCheck.toLowerCase()) ||
      (coordMatch
        ? verboseMoves.find(
            m =>
              m.from === coordMatch[1] &&
              m.to === coordMatch[2] &&
              (!coordMatch[3] || m.promotion === coordMatch[3])
          )
        : undefined);

    if (!matchedMove) {
      setNotationError(`Illegal or unknown move "${raw}"`);
      return;
    }

    handleMakeMove({
      from: matchedMove.from,
      to: matchedMove.to,
      promotion: matchedMove.promotion || 'q'
    });
    setNotationText('');
  };

  const threatenedSquares = useMemo(() => {
    if (!showThreats || isCustomMode || !!gameOverResult || reviewPly !== null) return [];
    const target = opponentMode === 'local_2p' ? chess.turn() : playerColor;
    return getThreatenedSquares(chess, target);
  }, [showThreats, isCustomMode, gameOverResult, reviewPly, opponentMode, chess, playerColor, analyzedMoves.length]);

  const isVsAI = opponentMode === 'ai' || opponentMode === 'coach';
  useImmersiveBoardMode(isPhoneViewport);
  const isLiveEvalOffInAI = opponentMode === 'ai' && settings.showLiveEval === false && !gameOverResult;
  const liveEvalAllowed = !isLiveEvalOffInAI;
  const evalHidden = settings.evalBarPosition === 'hidden' || isLiveEvalOffInAI;

  const inlineCoachMessage = useMemo(() => {
    if (hintText && hintsEnabled) return hintText;
    if (opponentMode === 'coach' && coachLesson) {
      return coachLesson.mover === 'ai' && coachLesson.opponentIntent
        ? `${selectedBot.name}: ${coachLesson.opponentIntent}`
        : coachLesson.commentary;
    }
    if (liveCoachTip && liveTipsEnabled && liveEvalAllowed) {
      return `${liveCoachTip.title} — ${liveCoachTip.body}`;
    }
    return '';
  }, [hintText, hintsEnabled, opponentMode, coachLesson, selectedBot.name, liveCoachTip, liveTipsEnabled, liveEvalAllowed]);

  const handleRequestDraw = () => {
    if (gameOverResult) return;
    setMobileSheet('none');
    if (!isCustomMode) {
      const drawState = evaluateDrawState(chessRef.current);
      if (drawState.isAutomaticDraw) {
        finishGame('1/2-1/2', formatAutoDrawReason(drawState.automaticReason));
        return;
      }
      if (drawState.isClaimableDraw) {
        sounds.playMove();
        const reason = drawState.claimableReasons.includes('threefold_repetition')
          ? 'Draw claimed — threefold repetition'
          : 'Draw claimed — 50-move rule';
        finishGame('1/2-1/2', reason);
        return;
      }
    }
    if (opponentMode === 'local_2p') {
      finishGame('1/2-1/2', 'Draw agreement (Mutual consent)');
      return;
    }
    const evalCp = displayedEvalScore ?? 0;
    if (evalCp < -350) {
      setHintText(`${selectedBot.name} declines your draw offer (position is favorable for AI).`);
      setTimeout(() => setHintText(null), 4000);
    } else {
      sounds.playMove();
      finishGame('1/2-1/2', `Draw agreed with ${selectedBot.name}`);
    }
  };

  useEffect(() => {
    if (hintText || coachLesson?.ply || liveCoachTip?.title) {
      setInlineHintDismissed(false);
    }
  }, [hintText, coachLesson?.ply, liveCoachTip?.title]);

  const confirmPendingHumanMove = () => {
    if (!pendingHumanMove) return;
    const pending = pendingHumanMove;
    setPendingHumanMove(null);
    if (pending.kind === 'custom') {
      handleCustomMove(pending.moveTarget, true);
    } else {
      handleMakeMove({
        from: pending.from,
        to: pending.to,
        promotion: pending.promotion,
        bypassConfirm: true
      });
    }
  };

  const inlineCoachVisible = false;

  const phoneLockedBoardOffsetPx = computeLockedBoardOffsetPx('phone', viewportHeight, {
    hasEvalBar: !evalHidden,
    hasSecondaryBanner: Boolean(
      pendingHumanMove ||
        pendingSparringRetry ||
        (selectedVariant === 'crazyhouse' && !isCustomMode && !gameOverResult) ||
        Boolean(isCustomMode && customState?.config.rules.allowDrops && !gameOverResult) ||
        premoveQueue.length > 0 ||
        hintText ||
        inlineCoachVisible
    ),
    hasNoPlating: hideBoardPlating
  });

  const tickerMoves = useMemo<TickerMoveItem[]>(
    () =>
      analyzedMoves.map((m, idx) => ({
        plyIndex: idx,
        moveNumberLabel: idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}.` : undefined,
        san: m.san,
        classification:
          liveEvalAllowed && !m.pending ? m.classification : undefined
      })),
    [analyzedMoves, liveEvalAllowed]
  );

  const liveAccWhite = useMemo(
    () => (analyzedMoves.length > 0 ? calculateAccuracyFromMoves(analyzedMoves.filter(m => !m.pending), 'w') : null),
    [analyzedMoves]
  );
  const liveAccBlack = useMemo(
    () => (analyzedMoves.length > 0 ? calculateAccuracyFromMoves(analyzedMoves.filter(m => !m.pending), 'b') : null),
    [analyzedMoves]
  );

  const displayedEvalScore = useMemo(() => {
    if (reviewPly === null) return evalScore;
    if (reviewPly <= 0) return initialEvalScore;
    const m = analyzedMoves[Math.min(reviewPly, analyzedMoves.length) - 1];
    return m ? m.evalAfter : evalScore;
  }, [reviewPly, evalScore, initialEvalScore, analyzedMoves]);

  const displayedEvalDepth = evalDepth > 0 ? evalDepth : undefined;
  const displayedGameOverResult: GameOverResult | null =
    gameOverResult && (reviewPly === null || reviewPly >= analyzedMoves.length)
      ? gameOverResult.result
      : null;

  const boardMoveClassification = useMemo(() => {
    if (!liveEvalAllowed || premoveQueue.length > 0) return null;
    const ply = reviewPly ?? analyzedMoves.length;
    if (ply <= 0) return null;
    const m = analyzedMoves[ply - 1];
    if (!m || m.pending || !m.to) return null;
    return { square: m.to, type: m.classification };
  }, [liveEvalAllowed, premoveQueue.length, reviewPly, analyzedMoves]);

  const playShortcutRef = useRef<(e: KeyboardEvent) => void>(() => {});
  playShortcutRef.current = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && pendingHumanMove) {
      e.preventDefault();
      setPendingHumanMove(null);
      return;
    }
    const action = resolvePlayViewShortcut(e, {
      keyboardControl: Boolean(settings.keyboardControl),
      hasMoves: analyzedMoves.length > 0,
      modalOpen: showCharacterModal || hasOpenModalDialog()
    });
    if (!action) return;

    if (action.type === 'flip') {
      e.preventDefault();
      setIsFlipped(f => !f);
    } else if (action.type === 'hint') {
      if (hintsEnabled && !gameOverResult) {
        e.preventDefault();
        handleGetHint();
      }
    } else if (action.type === 'undo') {
      if (undosEnabled && !gameOverResult && analyzedMoves.length > 0 && !isEvaluating) {
        e.preventDefault();
        handleTakeback();
      }
    } else if (action.type === 'toggle_pause') {
      if (clockRunning && !gameOverResult) {
        e.preventDefault();
        setClockPaused(p => !p);
      }
    } else if (action.type === 'new_game') {
      e.preventDefault();
      const resolved: PieceColor =
        isVsAI && sidePreference === 'random'
          ? Math.random() < 0.5
            ? 'w'
            : 'b'
          : playerColor;
      if (isVsAI && sidePreference === 'random') {
        setPlayerColor(resolved);
        setIsFlipped(resolved === 'b');
      }
      startNewGame(selectedVariant, activeCustomConfig, resolved);
    } else if (action.type === 'focus_notation') {
      e.preventDefault();
      if (!settings.notationInput && onUpdateSettings) {
        onUpdateSettings({ ...settings, notationInput: true });
      }
      window.requestAnimationFrame(() => {
        notationInputRef.current?.focus();
      });
    } else if (action.type === 'toggle_zen') {
      e.preventDefault();
      setZenMode(z => !z);
    } else if (action.type === 'history_first') {
      e.preventDefault();
      setReviewPly(0);
    } else if (action.type === 'history_prev') {
      e.preventDefault();
      setReviewPly(Math.max(0, (reviewPly ?? analyzedMoves.length) - 1));
    } else if (action.type === 'history_next') {
      e.preventDefault();
      const next = Math.min(analyzedMoves.length, (reviewPly ?? analyzedMoves.length) + 1);
      setReviewPly(next >= analyzedMoves.length ? null : next);
    } else if (action.type === 'history_live') {
      e.preventDefault();
      setReviewPly(null);
    }
  };

  useEffect(() => {
    const listener = (e: KeyboardEvent) => playShortcutRef.current(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const renderSidePlate = (
    sideColor: PieceColor,
    captured: string[],
    lead: number,
    compactEdge = false,
    overrideWidthPx?: number
  ) => {
    const isWhiteSide = sideColor === 'w';
    const isTurnActive = activeTurn === sideColor && !gameOverResult;
    const isBotSide = isVsAI && sideColor !== playerColor;
    const displayName =
      opponentMode === 'local_2p'
        ? sideColor === 'w'
          ? 'Player 1'
          : 'Player 2'
        : isBotSide
        ? selectedBot.name
        : publicProfile?.username || authUser?.displayName || 'You';
    const subElo =
      opponentMode === 'local_2p'
        ? sideColor === 'w'
          ? 'White'
          : 'Black'
        : isBotSide
        ? `${effectiveBot.elo}`
        : `${playerRapidElo}`;
    const avatarPx = compactEdge ? 28 : 34;

    const plateBackground = theme.cardHex;
    const plateTextPrimary = theme.textPrimary;
    const plateTextSecondary = theme.textSecondary;
    const plateTextMuted = theme.textMutedHex;
    const plateIdleBorder = theme.cardBorderHex;
    const plateInactiveClockBg = theme.cardSecondaryHex;
    const plateInactiveClockBorder = theme.cardBorderHex;

    const checkCount =
      sideColor === 'w'
        ? customState
          ? customState.whiteChecks
          : checksWhite
        : customState
        ? customState.blackChecks
        : checksBlack;

    const isTopPlate = sideColor === topSideColor;
    const isBottomPlate = sideColor === bottomSideColor;
    const hasExactWidth = !compactEdge && typeof overrideWidthPx === 'number';

    return (
      <div
        className={`flex items-center justify-between gap-2.5 transition-colors duration-150 relative z-20 shrink-0 ${
          compactEdge
            ? 'w-full px-3 py-1.5 h-[48px]'
            : hasExactWidth
            ? 'px-3.5 py-1.5 h-[48px] rounded-xl'
            : 'w-full px-3.5 py-2 min-h-[54px] rounded-xl'
        }`}
        style={{
          ...(hasExactWidth ? { width: `${overrideWidthPx}px`, maxWidth: '100%' } : {}),
          backgroundColor: plateBackground,
          borderStyle: 'solid',
          borderTopWidth: compactEdge ? '1px' : '2px',
          borderRightWidth: compactEdge ? '0px' : '2px',
          borderBottomWidth: compactEdge ? '1px' : '2px',
          borderLeftWidth: '4px',
          borderTopColor: isTurnActive ? theme.accentHex : plateIdleBorder,
          borderRightColor: isTurnActive ? theme.accentHex : plateIdleBorder,
          borderBottomColor: isTurnActive ? theme.accentHex : plateIdleBorder,
          borderLeftColor: isWhiteSide ? '#EAE8E1' : '#55514b',
          boxShadow: !compactEdge && isTurnActive ? `inset 0 0 0 1px ${theme.accentHex}33` : 'none',
          height: '48px',
          ...(!compactEdge && !hasExactWidth && isTopPlate ? { marginTop: '-3px', marginBottom: '-5px' } : {}),
          ...(!compactEdge && !hasExactWidth && isBottomPlate ? { marginLeft: '0px', marginTop: '-5px' } : {})
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isBotSide ? (
            <div
              className="shrink-0 rounded-lg overflow-hidden border"
              style={{
                borderColor: isTurnActive ? theme.accentHex : plateIdleBorder
              }}
            >
              <BotCharacterAvatar
                botId={effectiveBot.id}
                elo={effectiveBot.elo}
                isLocal2P={false}
                size={avatarPx}
              />
            </div>
          ) : opponentMode !== 'local_2p' && authUser ? (
            <div
              className="shrink-0 rounded-full ring-1"
              style={{
                ['--tw-ring-color' as string]: isTurnActive
                  ? theme.accentHex
                  : plateIdleBorder
              }}
            >
              <AccountAvatar
                name={displayName}
                email={authUser.email}
                size={avatarPx}
              />
            </div>
          ) : (
            <div
              className="shrink-0 rounded-lg border flex items-center justify-center p-1"
              style={{
                width: avatarPx,
                height: avatarPx,
                backgroundColor: isWhiteSide ? '#F0EFEA' : '#12110F',
                borderColor: isTurnActive ? theme.accentHex : plateIdleBorder
              }}
            >
              <ChessPieceIcon
                type="k"
                color={sideColor}
                set={settings.pieceSet}
                kingFinial={settings.kingFinial}
              />
            </div>
          )}

          <div className="min-w-0 flex flex-col justify-center">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="font-display font-bold text-[13px] sm:text-sm tracking-tight truncate leading-tight"
                style={{ color: plateTextPrimary }}
              >
                {displayName}
              </span>
              <span
                className="font-mono text-[11px] font-bold tabular-nums shrink-0"
                style={{
                  color: isTurnActive ? plateTextSecondary : plateTextMuted
                }}
              >
                {subElo}
              </span>
            </div>

            {(captured.length > 0 ||
              selectedVariant === 'three_check' ||
              customState?.config.rules.winConditions.threeCheck ||
              isTurnActive) && (
              <div className="flex items-center gap-1 mt-0.5 min-h-[14px]">
                {captured.length > 0 ? (
                  <div className="flex items-center gap-0.5 shrink-0">
                    {captured.slice(0, compactEdge ? 6 : 8).map((pt, idx) => (
                      <div key={idx} className="w-3.5 h-3.5">
                        <ChessPieceIcon
                          type={pt as 'p' | 'n' | 'b' | 'r' | 'q'}
                          color={sideColor === 'w' ? 'b' : 'w'}
                          set={settings.pieceSet}
                        />
                      </div>
                    ))}
                    {lead > 0 && (
                      <span
                        className="text-[10px] font-mono font-bold ml-0.5 tabular-nums"
                        style={{ color: plateTextSecondary }}
                      >
                        +{lead}
                      </span>
                    )}
                  </div>
                ) : (
                  <span
                    className="text-[10px] font-semibold tracking-wide uppercase leading-none"
                    style={{
                      color: plateTextMuted
                    }}
                  >
                    {isTurnActive ? 'To move' : isWhiteSide ? 'White' : 'Black'}
                  </span>
                )}
                {(selectedVariant === 'three_check' || customState?.config.rules.winConditions.threeCheck) && (
                  <span
                    className="text-[10px] font-mono font-bold tabular-nums"
                    style={{ color: isWhiteSide ? '#b45309' : '#fbbf24' }}
                  >
                    · Checks {checkCount}/3
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div
          className="min-w-[78px] sm:min-w-[88px] px-3 sm:px-3.5 py-1.5 rounded-lg font-mono font-extrabold text-[14px] sm:text-base tabular-nums tracking-tight shrink-0 flex items-center justify-center gap-1.5 transition-colors duration-150 border"
          style={{
            backgroundColor: isTurnActive ? theme.accentHex : plateInactiveClockBg,
            color: isTurnActive ? theme.accentTextHex : plateTextSecondary,
            borderColor: isTurnActive ? theme.accentHex : plateInactiveClockBorder
          }}
        >
          {formatClock(sideColor === 'w' ? whiteTime : blackTime)}
        </div>
      </div>
    );
  };

  const renderOpponentPlate = (compactEdge = false, overrideWidthPx?: number) =>
    renderSidePlate(topSideColor, oppCaptured, oppLead, compactEdge, overrideWidthPx);

  const renderPlayerPlate = (compactEdge = false, overrideWidthPx?: number) =>
    renderSidePlate(bottomSideColor, plyCaptured, plyLead, compactEdge, overrideWidthPx);

  const stableBoardCallbacksRef = useRef({
    onCustomMove: handleCustomMove,
    onCustomDropClick: handleCustomDropClick,
    onCustomPlaceDuck: handleCustomPlaceDuck,
    onDropPiece: handleCrazyhouseDrop,
    onQueuePremove: handleQueuePremove,
    onCancelPremoves: handleCancelPremoves,
    onMakeMove: handleMakeMove,
    onPlaceDuck: handlePlaceDuck
  });
  stableBoardCallbacksRef.current = {
    onCustomMove: handleCustomMove,
    onCustomDropClick: handleCustomDropClick,
    onCustomPlaceDuck: handleCustomPlaceDuck,
    onDropPiece: handleCrazyhouseDrop,
    onQueuePremove: handleQueuePremove,
    onCancelPremoves: handleCancelPremoves,
    onMakeMove: handleMakeMove,
    onPlaceDuck: handlePlaceDuck
  };

  const stableOnCustomMove = useCallback(
    (moveTarget: CustomBoardMoveTarget, bypassConfirm?: boolean) =>
      stableBoardCallbacksRef.current.onCustomMove(moveTarget, bypassConfirm),
    []
  );
  const stableOnCustomDropClick = useCallback(
    (pos: { row: number; col: number }) =>
      stableBoardCallbacksRef.current.onCustomDropClick(pos),
    []
  );
  const stableOnCustomPlaceDuck = useCallback(
    (pos: { row: number; col: number }) =>
      stableBoardCallbacksRef.current.onCustomPlaceDuck(pos),
    []
  );
  const stableOnDropPiece = useCallback(
    (sq: Square) => stableBoardCallbacksRef.current.onDropPiece(sq),
    []
  );
  const stableOnQueuePremove = useCallback(
    (pm: QueuedPremove) => stableBoardCallbacksRef.current.onQueuePremove(pm),
    []
  );
  const stableOnCancelPremoves = useCallback(
    () => stableBoardCallbacksRef.current.onCancelPremoves(),
    []
  );
  const stableOnMakeMove = useCallback(
    (move: { from: Square; to: Square; promotion?: string }) =>
      stableBoardCallbacksRef.current.onMakeMove(move),
    []
  );
  const stableOnPlaceDuck = useCallback(
    (sq: Square) => stableBoardCallbacksRef.current.onPlaceDuck(sq),
    []
  );

  const emptyBoardListRef = useRef<never[]>([]);
  const customOverlayGrid = customState?.config.rules.gridChess ?? false;
  const customOverlayRiver = customState?.config.rules.riverBarrier ?? false;
  const customOverlayPalace = customState?.config.rules.palaceMode || 'none';
  const memoCustomBoardOverlays = useMemo(
    () => ({
      gridChess: customOverlayGrid,
      riverBarrier: customOverlayRiver,
      palaceMode: customOverlayPalace
    }),
    [customOverlayGrid, customOverlayRiver, customOverlayPalace]
  );

  const isInspectingMoveHistory = reviewPly !== null;
  const pendingHighlightKind = !isInspectingMoveHistory ? pendingHumanMove?.kind ?? null : null;
  const pendingHighlightFrom =
    pendingHighlightKind === 'standard'
      ? pendingHumanMove?.kind === 'standard'
        ? pendingHumanMove.from
        : null
      : pendingHighlightKind === 'custom'
      ? pendingHumanMove?.kind === 'custom'
        ? pendingHumanMove.fromAlg
        : null
      : null;
  const pendingHighlightTo =
    pendingHighlightKind === 'standard'
      ? pendingHumanMove?.kind === 'standard'
        ? pendingHumanMove.to
        : null
      : pendingHighlightKind === 'custom'
      ? pendingHumanMove?.kind === 'custom'
        ? pendingHumanMove.toAlg
        : null
      : null;
  const memoPendingMoveHighlight = useMemo(
    () =>
      pendingHighlightFrom && pendingHighlightTo
        ? { from: pendingHighlightFrom, to: pendingHighlightTo }
        : null,
    [pendingHighlightFrom, pendingHighlightTo]
  );

  const renderBoardElement = (edgeToEdgeMode: boolean, offsetPx?: number, exactSizePx?: number) => {
    const isInspectingHistory = isInspectingMoveHistory;

    if (customState) {
      const boardCustomState = isInspectingHistory
        ? replayCustomHistory(
            activeCustomConfig ?? customState.config,
            selectedVariant,
            customState.history,
            reviewPly!
          )
        : customState;
      const boardCustomLegal = isInspectingHistory ? emptyBoardListRef.current : customLegalMoves;
      const boardCustomLastMove =
        boardCustomState.history.length > 0
          ? boardCustomState.history[boardCustomState.history.length - 1]
          : null;
      const boardCustomCheck = isKingInCheck(
        boardCustomState.grid,
        boardCustomState.turn,
        boardCustomState.config.rules,
        boardCustomState.duckPos
      )
        ? findKingPosition(boardCustomState.grid, boardCustomState.turn)
        : null;

      return (
        <ChessBoard
          customGrid={boardCustomState.grid}
          customTurn={boardCustomState.turn}
          customLegalMoves={boardCustomLegal}
          customLastMove={boardCustomLastMove}
          customCheckSquare={boardCustomCheck}
          customDuckPos={boardCustomState.duckPos}
          customShieldedPos={boardCustomState.shieldedPos ?? null}
          customDropTargets={isInspectingHistory ? null : customDropTargets}
          customBoardOverlays={memoCustomBoardOverlays}
          bestMoveArrow={isInspectingHistory ? null : hintArrow}
          pendingMoveHighlight={memoPendingMoveHighlight}
          tapAnnotationTool={tapAnnotationTool}
          onTapAnnotationToolChange={setTapAnnotationTool}
          moveClassification={boardMoveClassification}
          isPlacingDuck={isInspectingHistory ? false : isPlacingDuck}
          isFlipped={effectiveIsFlipped}
          theme={settings.boardTheme}
          basicClassicBoardId={settings.basicClassicBoardId}
          pieceSet={settings.pieceSet}
          showCoordinates={settings.showCoordinates}
          onCustomMove={stableOnCustomMove}
          onCustomDropClick={stableOnCustomDropClick}
          onCustomPlaceDuck={stableOnCustomPlaceDuck}
          disabled={isInspectingHistory || isEvaluating || !!gameOverResult || !!customState.winner}
          maxViewportHeightOffsetPx={offsetPx}
          exactSizePx={exactSizePx}
          edgeToEdge={edgeToEdgeMode}
          isCheckmate={Boolean(boardCustomState.winner && boardCustomState.winReason?.toLowerCase().includes('checkmate'))}
        />
      );
    }

    const boardToRender = isInspectingHistory
      ? replayVariantHistory(startFenForReplay, selectedVariant, analyzedMoves, reviewPly!).chess
      : chess;
    return (
      <ChessBoard
        chess={boardToRender}
        isFlipped={effectiveIsFlipped}
        theme={settings.boardTheme}
        basicClassicBoardId={settings.basicClassicBoardId}
        pieceSet={settings.pieceSet}
        showCoordinates={settings.showCoordinates}
        bestMoveArrow={isInspectingHistory ? null : hintArrow}
        pendingMoveHighlight={memoPendingMoveHighlight}
        tapAnnotationTool={tapAnnotationTool}
        onTapAnnotationToolChange={setTapAnnotationTool}
        moveClassification={boardMoveClassification}
        threatenedSquares={isInspectingHistory || !liveEvalAllowed ? emptyBoardListRef.current : threatenedSquares}
        duckSquare={duckSquare}
        isPlacingDuck={isPlacingDuck}
        blindfold={selectedVariant === 'blindfold'}
        fogVisibleSquares={fogVisibleSquares}
        pendingDropTargets={crazyhouseDropTargets}
        onDropPiece={stableOnDropPiece}
        playerColor={opponentMode === 'local_2p' ? undefined : playerColor}
        premoveMode={
          opponentMode === 'local_2p' || isInspectingHistory || gameOverResult
            ? 'off'
            : settings.premoveMode || 'infinite'
        }
        premoves={opponentMode === 'local_2p' || isInspectingHistory ? emptyBoardListRef.current : premoveQueue}
        onQueuePremove={stableOnQueuePremove}
        onCancelPremoves={stableOnCancelPremoves}
        onMakeMove={stableOnMakeMove}
        onPlaceDuck={stableOnPlaceDuck}
        disabled={isInspectingHistory || isEvaluating || !!gameOverResult || !!pendingSparringRetry}
        maxViewportHeightOffsetPx={offsetPx}
        exactSizePx={exactSizePx}
        edgeToEdge={edgeToEdgeMode}
        isCheckmate={Boolean(gameOverResult?.reason?.toLowerCase().includes('checkmate') || (boardToRender && boardToRender.isCheckmate()))}
      />
    );
  };

  const sharedViewProps: PlaySharedViewProps = {
    viewRef,
    theme,
    settings,
    onUpdateSettings,
    hideBoardPlating,
    openMoreSheet,
    mobileSheet,
    setMobileSheet,
    showSetupModal,
    setShowSetupModal,
    showVariantModal,
    setShowVariantModal,
    rightTab,
    setRightTab,
    opponentMode,
    setOpponentMode,
    isVsAI,
    effectiveBot,
    selectedBot,
    setSelectedBot,
    rawSelectedBotRef,
    selectedBotRef,
    showCharacterModal,
    setShowCharacterModal,
    showCustomElo,
    setShowCustomElo,
    customEloInput,
    setCustomEloInput,
    adaptiveResolution,
    adaptivePosture,
    setAdaptivePosture,
    adaptivePostureRef,
    playerRapidElo,
    recentGames,
    defeatedBotIds,
    selectedVariant,
    variantDef,
    activeCustomConfig,
    activeTitle,
    isCustomMode,
    customState,
    chess,
    startFenForReplay,
    detectedOpening,
    openingId,
    handleSelectOpeningStarter,
    sidePreference,
    setSidePreference,
    playerColor,
    setPlayerColor,
    setIsFlipped,
    effectiveIsFlipped,
    activeTurn,
    zenMode,
    setZenMode,
    showPlayModeMenu,
    setShowPlayModeMenu,
    playModeMenuRef,
    showTimeMenu,
    setShowTimeMenu,
    timeMenuRef,
    showAssistsMenu,
    setShowAssistsMenu,
    assistsMenuRef,
    selectedPresetId,
    timeControlName,
    initialTimeSec,
    incrementSec,
    isTimeless,
    clockRunning,
    clockPaused,
    setClockPaused,
    applyTimePreset,
    showCustomTime,
    setShowCustomTime,
    customMinutesInput,
    setCustomMinutesInput,
    customIncInput,
    setCustomIncInput,
    applyCustomTime,
    evalHidden,
    liveEvalAllowed,
    displayedEvalScore,
    displayedEvalDepth,
    displayedGameOverResult,
    isEvaluating,
    analyzedMoves,
    tickerMoves,
    reviewPly,
    setReviewPly,
    liveAccWhite,
    liveAccBlack,
    renderOpponentPlate,
    renderPlayerPlate,
    renderBoardElement,
    phoneLockedBoardOffsetPx,
    assistPreset,
    applyAssistPreset,
    setAssistPreset,
    hintsEnabled,
    setHintsEnabled,
    undosEnabled,
    setUndosEnabled,
    liveTipsEnabled,
    setLiveTipsEnabled,
    showThreats,
    setShowThreats,
    sparringMode,
    setSparringMode,
    hintText,
    setHintText,
    setHintArrow,
    inlineCoachVisible,
    inlineCoachMessage,
    setInlineHintDismissed,
    tapAnnotationTool,
    setTapAnnotationTool,
    activeCoach,
    coachLesson,
    liveCoachTip,
    setLiveCoachTip,
    loadingCoachDeep,
    coachDeepError,
    loadingCoachOffline,
    coachHintStep,
    threatenedSquares,
    pendingSparringRetry,
    lastSparringGrade,
    pendingHumanMove,
    setPendingHumanMove,
    confirmPendingHumanMove,
    crazyhousePocket,
    selectedDropPiece,
    setSelectedDropPiece,
    selectedCustomDropPiece,
    setSelectedCustomDropPiece,
    premoveQueue,
    handleUndoLastPremove,
    handleCancelPremoves,
    notationText,
    setNotationText,
    notationError,
    setNotationError,
    notationSuggestions,
    notationInputRef,
    isPlacingDuck,
    executeNotationMove,
    showFenTools,
    setShowFenTools,
    fenInput,
    setFenInput,
    fenStatus,
    setFenStatus,
    copiedFen,
    copiedPgn,
    handleCopyPgn,
    handleCopyFen,
    handleLoadFen,
    buildMoveTextFromList,
    startNewGame,
    handleGetHint,
    handleTakeback,
    handleRequestDraw,
    finishGame,
    handleSparringRetryMove,
    handleSparringPlayOn,
    handleAskCoachDeepLive,
    handleUseLocalDeepLive,
    handleCoachStepHint,
    gameOverResult,
    setGameOverResult,
    onRunGameReview,
    pendingResumeMatch,
    handleResumePendingMatch,
    handleDiscardPendingMatch
  };

  if (isPhoneViewport) {
    return <PlayMobileView {...sharedViewProps} />;
  }

  if (isTabletViewport) {
    return <PlayTabletView {...sharedViewProps} />;
  }

  return <PlayDesktopView {...sharedViewProps} />;
};
