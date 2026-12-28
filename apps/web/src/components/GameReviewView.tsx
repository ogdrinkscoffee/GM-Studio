import React, { useState, useEffect, useMemo } from 'react';
import { GameHistoryItem, MoveAnalysis, MoveClassification } from '../types/chess';
import { Chess, Square } from 'chess.js';
import { ChessBoard, CustomBoardMoveTarget, getBoardMaxWidthPx } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { ChessPieceIcon } from './ChessPieces';
import {
  MoveClassificationBadge,
  CLASSIFICATION_META,
  CLASSIFICATION_ORDER
} from './MoveClassificationBadge';
import {
  evalBarPercentFromCp,
  formatEvaluation,
  formatGameAnalysisJsonReport,
  GameOverResult,
  winChanceFromCp,
  calculateAccuracyFromMoves,
  computeGamePhaseAccuracy,
  estimatePerformanceElo,
  getThreatenedSquares
} from '../engine/chessEngine';
import { hasOpenModalDialog, isEditableEventTarget } from '../engine/keyboardShortcuts';
import {
  coordsToSquare,
  CUSTOM_ENGINE_VARIANTS,
  CustomGameState,
  findKingPosition,
  getAllLegalMoves,
  isKingInCheck
} from '../engine/customVariantEngine';
import {
  applyCrazyhouseDropToChess,
  customGameStateToFairyFen,
  isCrazyhouseDropNotation,
  loadChessLenient,
  replayCustomHistory,
  replayVariantHistory
} from '../engine/variantReplay';
import { detectOpening } from '../engine/openings';
import { getVariantDisplayName } from '../engine/variants';
import { engineAnalyzeCompletedGame, resetEngineWorkers, warmUpEngine } from '../engine/engineClient';
import { computeAdaptiveReviewBudget, isEngineWorkerError } from '../engine/engineGuard';
import { buildClientLocalMoveExplanation } from '../engine/localCoach';
import { readErrorFromResponse } from '../utils/problemDetails';
import {
  ArrowLeft,
  Copy,
  Check,
  SkipBack,
  ChevronLeft,
  ChevronRight,
  SkipForward,
  Brain,
  Target,
  RotateCcw,
  Sparkles,
  Send,
  PlayCircle,
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Download,
  BarChart3,
  List,
  Pause,
  Play,
  ShieldAlert,
  X
} from 'lucide-react';
import { useAppTheme } from '../context/ThemeContext';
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
import {
  CoachCardSkeleton,
  InlineRefreshHairline,
  REVIEW_TIMELINE_FRAME_CLASSES,
  Skeleton,
  SyncRegion
} from './ui/Skeleton';
import { buildAnnotatedPgn, computeAverageCpl, downloadPgn } from '../engine/annotatedPgn';
import { getCoachDefinition } from '../engine/coaches';
import { loadCustomRepertoire } from '../engine/openingRepertoire';
import { engineTopLines } from '../engine/engineClient';
import {
  RefutationStep,
  buildRefutationSteps,
  findRepertoireDeviation
} from '../engine/postGameLoop';
import { extractBlunderDrills } from '../engine/blunderBuster';
import { ensureSrsCardsSyncedFromMatches } from '../engine/spacedRepetition';

interface GameReviewViewProps {
  game: GameHistoryItem;
  playerElo?: number;
  onBack: () => void;
  onSaveToVault?: () => void;
  onPracticeOpeningLine?: (lineId: string, contextLabel?: string) => void;
  onUpdateMatch?: (updatedGame: GameHistoryItem) => void;
  onOpenBlunderBuster?: (gameId?: string) => void;
}

interface CoachMoveDetail {
  headline: string;
  whyMoveWorkedOrFailed: string;
  bestMoveIdea: string;
  coachTip: string;
  source: 'gemini' | 'local';
}

function createChessFromFenSafe(fen?: string): Chess {
  return loadChessLenient(fen);
}

export const GameReviewView: React.FC<GameReviewViewProps> = ({
  game,
  playerElo,
  onBack,
  onPracticeOpeningLine,
  onUpdateMatch,
  onOpenBlunderBuster
}) => {
  const { theme: currentTheme, pieceSet, settings: appSettings } = useAppTheme();
  const activeCoach = getCoachDefinition(appSettings.activeCoachId);
  const viewRef = useSpatialView<HTMLDivElement>();
  const {
    tier: viewportTier,
    height: viewportHeight,
    isPhone: isPhoneViewport,
    isTablet: isTabletViewport,
    isTabletLandscape
  } = useViewportInfo();
  const [reviewSheet, setReviewSheet] = useState<'none' | 'summary' | 'coach' | 'moves'>('none');
  const reviewDesktopOffset = 340;
  const configuredBoardPx = getBoardMaxWidthPx(appSettings.boardSize);
  const boardPlateMaxWidth = isPhoneViewport
    ? '100%'
    : isTabletViewport
    ? `${configuredBoardPx + 44}px`
    : `min(100%, calc(min(${configuredBoardPx}px, max(240px, 100dvh - ${reviewDesktopOffset}px)) + 44px))`;
  const [currentMoveIdx, setCurrentMoveIdx] = useState<number>(0);

  useImmersiveBoardMode(isPhoneViewport);
  const [copiedPgn, setCopiedPgn] = useState<boolean>(false);
  const [coachMode, setCoachMode] = useState<boolean>(true);
  const [retryActive, setRetryActive] = useState<boolean>(false);
  const [retryFeedback, setRetryFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [showPvPreview, setShowPvPreview] = useState<boolean>(false);
  const [refutationActive, setRefutationActive] = useState<boolean>(false);
  const [refutationSteps, setRefutationSteps] = useState<RefutationStep[]>([]);
  const [refutationCursor, setRefutationCursor] = useState<number>(0);
  const [refutationPlaying, setRefutationPlaying] = useState<boolean>(false);
  const [refutationExtending, setRefutationExtending] = useState<boolean>(false);
  const refutationTokenRef = React.useRef<number>(0);
  const adaptiveBudget = useMemo(
    () =>
      computeAdaptiveReviewBudget({
        isMobile: isPhoneViewport || isTabletViewport,
        lowBattery: Boolean(appSettings.batterySaver),
        deviceMemoryGb:
          typeof navigator !== 'undefined' && 'deviceMemory' in navigator
            ? Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory)
            : undefined
      }),
    [isPhoneViewport, isTabletViewport, appSettings.batterySaver]
  );
  const [reviewMs, setReviewMs] = useState<number>(adaptiveBudget.tier === 'desktop' ? 250 : 90);
  const [reviewDepthTouched, setReviewDepthTouched] = useState<boolean>(false);
  const effectiveReviewMs = reviewDepthTouched ? reviewMs : adaptiveBudget.movetimeMs;
  useEffect(() => {
    if (!reviewDepthTouched) {
      setReviewMs(adaptiveBudget.tier === 'desktop' ? 250 : 90);
    }
  }, [adaptiveBudget.tier, reviewDepthTouched]);
  const [isReviewing, setIsReviewing] = useState<boolean>(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewRetryTick, setReviewRetryTick] = useState<number>(0);
  const [pgnExported, setPgnExported] = useState<boolean>(false);
  const [jsonExported, setJsonExported] = useState<boolean>(false);

  // Per-move AI coach cache keyed by ply index + honest error reporting
  const [coachDetailsByPly, setCoachDetailsByPly] = useState<Record<number, CoachMoveDetail>>({});
  const [coachErrorByPly, setCoachErrorByPly] = useState<Record<number, string>>({});
  const [coachLoadingPly, setCoachLoadingPly] = useState<number | null>(null);
  const [coachQuestion, setCoachQuestion] = useState<string>('');
  const [lastQuestionByPly, setLastQuestionByPly] = useState<Record<number, string | undefined>>({});

  const isCustomGridGame =
    Boolean(game.startCustomConfig) || CUSTOM_ENGINE_VARIANTS.includes(game.variant);

  useEffect(() => {
    warmUpEngine(game.variant);
  }, [game.variant]);

  // Base move list per game (handles both pre-analyzed games and PGN-only seed games)
  const baseMoves = useMemo<MoveAnalysis[]>(() => {
    let base: MoveAnalysis[] = game.analyzedMoves ? [...game.analyzedMoves] : [];
    if (base.length === 0 && game.pgn && !isCustomGridGame) {
      const parser = createChessFromFenSafe(game.startFen);
      try {
        parser.loadPgn(game.pgn);
        const hist = parser.history({ verbose: true });
        base = hist.map(m => ({
          san: m.san,
          from: m.from,
          to: m.to,
          promotion: m.promotion,
          classification: 'good' as MoveClassification,
          evalBefore: 0,
          evalAfter: 0
        }));
      } catch {
        // Fallback token parser for variant PGNs (e.g. Crazyhouse @ drops)
        const body = game.pgn
          .replace(/\[[^\]]*\]/g, ' ')
          .replace(/\{[^}]*\}/g, ' ')
          .replace(/\d+\.\.\.|\d+\./g, ' ')
          .replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, ' ');
        const tokens = body.trim().split(/\s+/).filter(Boolean);
        if (tokens.length > 0) {
          const parsedTokens: MoveAnalysis[] = [];
          let snap = replayVariantHistory(game.startFen, game.variant, [], 0);
          for (const tok of tokens) {
            if (isCrazyhouseDropNotation(tok)) {
              const drop = applyCrazyhouseDropToChess(snap.chess, tok, snap.pockets);
              if (!drop) break;
              parsedTokens.push({
                san: drop.san,
                from: drop.piece.toUpperCase(),
                to: drop.to,
                classification: 'good',
                evalBefore: 0,
                evalAfter: 0
              });
              snap = replayVariantHistory(game.startFen, game.variant, parsedTokens, parsedTokens.length);
            } else {
              try {
                const mv = snap.chess.move(tok);
                parsedTokens.push({
                  san: mv.san,
                  from: mv.from,
                  to: mv.to,
                  promotion: mv.promotion,
                  classification: 'good',
                  evalBefore: 0,
                  evalAfter: 0
                });
                snap = replayVariantHistory(game.startFen, game.variant, parsedTokens, parsedTokens.length);
              } catch {
                break;
              }
            }
          }
          base = parsedTokens;
        }
      }
    }
    return base;
  }, [game, isCustomGridGame]);

  // Full-game enrichment runs via Stockfish 19, Fairy-Stockfish, or custom search across ALL variants
  const [enrichedMoves, setEnrichedMoves] = useState<MoveAnalysis[]>(baseMoves);
  useEffect(() => {
    let cancelled = false;
    setEnrichedMoves(baseMoves);
    if (baseMoves.length === 0) return;
    setIsReviewing(true);
    setReviewError(null);
    engineAnalyzeCompletedGame(
      baseMoves,
      game.startFen,
      effectiveReviewMs,
      reviewDepthTouched,
      () => cancelled,
      { variant: game.variant, startCustomConfig: game.startCustomConfig }
    )
      .then(result => {
        if (!cancelled) {
          setEnrichedMoves(result);
          setReviewError(null);
        }
      })
      .catch(err => {
        if (!cancelled) {
          setReviewError(
            isEngineWorkerError(err)
              ? err.message
              : err instanceof Error
                ? err.message
                : 'Game review engine failed — retry to restart workers.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsReviewing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [baseMoves, game.startFen, game.variant, game.startCustomConfig, effectiveReviewMs, reviewDepthTouched, reviewRetryTick]);

  useEffect(() => {
    refutationTokenRef.current += 1;
    setCurrentMoveIdx(0);
    setRetryActive(false);
    setRetryFeedback(null);
    setRefutationActive(false);
    setRefutationSteps([]);
    setRefutationCursor(0);
    setRefutationPlaying(false);
    setCoachDetailsByPly({});
    setCoachErrorByPly({});
    setLastQuestionByPly({});
  }, [game.id]);

  // Board state before `currentMoveIdx` and after `currentMoveIdx` (8x8 chess.js + Crazyhouse/variant mode)
  const { chessBefore, chessAfter, replayLastMove } = useMemo(() => {
    if (isCustomGridGame) {
      const empty = createChessFromFenSafe(game.startFen);
      return { chessBefore: empty, chessAfter: empty, replayLastMove: null };
    }
    const beforeSnap = replayVariantHistory(game.startFen, game.variant, enrichedMoves, currentMoveIdx);
    const afterSnap = replayVariantHistory(
      game.startFen,
      game.variant,
      enrichedMoves,
      Math.min(currentMoveIdx + 1, enrichedMoves.length)
    );
    return {
      chessBefore: beforeSnap.chess,
      chessAfter: afterSnap.chess,
      replayLastMove: afterSnap.lastMove
    };
  }, [enrichedMoves, currentMoveIdx, game.startFen, game.variant, isCustomGridGame]);

  // Custom-grid replay state when reviewing fairy/custom grid games
  const customReplay = useMemo<{
    stateBefore: CustomGameState | null;
    state: CustomGameState | null;
    lastMove: CustomBoardMoveTarget | null;
    checkSq: { row: number; col: number } | null;
  }>(() => {
    if (!isCustomGridGame) {
      return { stateBefore: null, state: null, lastMove: null, checkSq: null };
    }
    const stateBefore = replayCustomHistory(game.startCustomConfig, game.variant, enrichedMoves, currentMoveIdx);
    const limit = Math.min(currentMoveIdx + 1, enrichedMoves.length);
    const stateAfter = replayCustomHistory(game.startCustomConfig, game.variant, enrichedMoves, limit);
    const activeState = retryActive ? stateBefore : stateAfter;
    const lastPlayed = !retryActive ? activeState.history[activeState.history.length - 1] : undefined;
    const lastMove: CustomBoardMoveTarget | null = lastPlayed
      ? {
          fromRow: lastPlayed.fromRow,
          fromCol: lastPlayed.fromCol,
          toRow: lastPlayed.toRow,
          toCol: lastPlayed.toCol
        }
      : null;
    const inCheck = isKingInCheck(activeState.grid, activeState.turn, activeState.config.rules, activeState.duckPos);
    const checkSq = inCheck ? findKingPosition(activeState.grid, activeState.turn) : null;
    return { stateBefore, state: activeState, lastMove, checkSq };
  }, [isCustomGridGame, game.startCustomConfig, game.variant, enrichedMoves, currentMoveIdx, retryActive]);

  // Keyboard arrow + Home/End stepping
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableEventTarget(e.target) || hasOpenModalDialog()) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setRetryActive(false);
        setRetryFeedback(null);
        setShowPvPreview(false);
        setCurrentMoveIdx(prev => Math.max(0, prev - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setRetryActive(false);
        setRetryFeedback(null);
        setShowPvPreview(false);
        setCurrentMoveIdx(prev => Math.min(Math.max(0, enrichedMoves.length - 1), prev + 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setRetryActive(false);
        setRetryFeedback(null);
        setShowPvPreview(false);
        setCurrentMoveIdx(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setRetryActive(false);
        setRetryFeedback(null);
        setShowPvPreview(false);
        setCurrentMoveIdx(Math.max(0, enrichedMoves.length - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enrichedMoves.length]);

  const jumpToPly = (idx: number) => {
    refutationTokenRef.current += 1;
    const clamped = Math.max(0, Math.min(Math.max(0, enrichedMoves.length - 1), idx));
    setCurrentMoveIdx(clamped);
    setRetryActive(false);
    setRetryFeedback(null);
    setShowPvPreview(false);
    setRefutationActive(false);
    setRefutationSteps([]);
    setRefutationCursor(0);
    setRefutationPlaying(false);
  };

  const detectedOpening = useMemo(
    () => (isCustomGridGame ? null : detectOpening(enrichedMoves.map(m => m.san))),
    [enrichedMoves, isCustomGridGame]
  );

  const repertoireDeviation = useMemo(
    () =>
      isCustomGridGame
        ? null
        : findRepertoireDeviation({ ...game, analyzedMoves: enrichedMoves }, loadCustomRepertoire()),
    [game, enrichedMoves, isCustomGridGame]
  );
  const currentAnalysis: MoveAnalysis | undefined = enrichedMoves[currentMoveIdx];
  const evalScore = retryActive
    ? currentAnalysis?.evalBefore ?? 0
    : currentAnalysis?.evalAfter ?? 0;
  const finalGameResult: GameOverResult | null =
    game.result === '1-0' || game.result === '0-1' || game.result === '1/2-1/2'
      ? game.result
      : null;
  const viewingFinalPly =
    !retryActive && enrichedMoves.length > 0 && currentMoveIdx === enrichedMoves.length - 1;
  const evalGameOverResult: GameOverResult | null = viewingFinalPly ? finalGameResult : null;

  const accuracyWhite = useMemo(
    () => (enrichedMoves.length > 0 ? calculateAccuracyFromMoves(enrichedMoves, 'w') : game.accuracyWhite ?? 0),
    [enrichedMoves, game.accuracyWhite]
  );
  const accuracyBlack = useMemo(
    () => (enrichedMoves.length > 0 ? calculateAccuracyFromMoves(enrichedMoves, 'b') : game.accuracyBlack ?? 0),
    [enrichedMoves, game.accuracyBlack]
  );

  const whitePhaseAcc = useMemo(() => computeGamePhaseAccuracy(enrichedMoves, 'w'), [enrichedMoves]);
  const blackPhaseAcc = useMemo(() => computeGamePhaseAccuracy(enrichedMoves, 'b'), [enrichedMoves]);
  const whiteAcpl = useMemo(() => computeAverageCpl(enrichedMoves, 'w'), [enrichedMoves]);
  const blackAcpl = useMemo(() => computeAverageCpl(enrichedMoves, 'b'), [enrichedMoves]);

  const whiteResultScore: 1 | 0.5 | 0 = game.result === '1-0' ? 1 : game.result === '1/2-1/2' ? 0.5 : 0;
  const blackResultScore: 1 | 0.5 | 0 = game.result === '0-1' ? 1 : game.result === '1/2-1/2' ? 0.5 : 0;
  const whitePerfElo = estimatePerformanceElo(
    accuracyWhite,
    game.playerColor === 'w' ? game.opponentElo || 1200 : playerElo || 1400,
    whiteResultScore
  );
  const blackPerfElo = estimatePerformanceElo(
    accuracyBlack,
    game.playerColor === 'b' ? game.opponentElo || 1200 : playerElo || 1400,
    blackResultScore
  );

  // Key moments (brilliant, great, inaccuracy, mistake, blunder, missed_win)
  const keyMomentIndices = useMemo(() => {
    const important = new Set<MoveClassification>([
      'brilliant',
      'great',
      'inaccuracy',
      'mistake',
      'missed_win',
      'blunder'
    ]);
    return enrichedMoves
      .map((m, idx) => (important.has(m.classification) ? idx : -1))
      .filter(i => i >= 0);
  }, [enrichedMoves]);

  const prevKeyMoment = [...keyMomentIndices].reverse().find(i => i < currentMoveIdx);
  const nextKeyMoment = keyMomentIndices.find(i => i > currentMoveIdx);

  const countStats = (colorTurn: 'w' | 'b') => {
    const stats: Partial<Record<MoveClassification, number>> = {};
    enrichedMoves.forEach((m, idx) => {
      const isWhiteTurn = idx % 2 === 0;
      if ((isWhiteTurn && colorTurn === 'w') || (!isWhiteTurn && colorTurn === 'b')) {
        stats[m.classification] = (stats[m.classification] || 0) + 1;
      }
    });
    return stats;
  };

  const whiteStats = countStats('w');
  const blackStats = countStats('b');

  const gameMistakeDrillsCount = useMemo(() => {
    if (isCustomGridGame || game.variant !== 'standard' || enrichedMoves.length === 0) return 0;
    return extractBlunderDrills(
      [{ ...game, analyzedMoves: enrichedMoves }],
      { includeMistakes: true, minWinDropPct: 12 }
    ).length;
  }, [game, enrichedMoves, isCustomGridGame]);

  const syncedReviewSigRef = React.useRef<string>('');
  useEffect(() => {
    if (isReviewing || enrichedMoves.length === 0 || isCustomGridGame || game.variant !== 'standard') {
      return;
    }
    const hasEngineAnnotations = enrichedMoves.some(
      m => typeof m.bestMoveSan === 'string' && m.bestMoveSan.length > 0
    );
    if (!hasEngineAnnotations) return;

    const sig = `${game.id}:${enrichedMoves.length}:${accuracyWhite.toFixed(1)}:${accuracyBlack.toFixed(1)}`;
    if (syncedReviewSigRef.current === sig) return;
    syncedReviewSigRef.current = sig;

    const enrichedGame: GameHistoryItem = {
      ...game,
      analyzedMoves: enrichedMoves,
      accuracyWhite,
      accuracyBlack,
      playerAccuracy: game.playerColor === 'w' ? accuracyWhite : accuracyBlack
    };
    ensureSrsCardsSyncedFromMatches([enrichedGame]);

    const alreadyHadBestMoves = (game.analyzedMoves ?? []).some(
      m => typeof m.bestMoveSan === 'string' && m.bestMoveSan.length > 0
    );
    if (!alreadyHadBestMoves && onUpdateMatch) {
      onUpdateMatch(enrichedGame);
    }
  }, [
    isReviewing,
    enrichedMoves,
    game,
    isCustomGridGame,
    accuracyWhite,
    accuracyBlack,
    onUpdateMatch
  ]);

  const handleExportPgn = () => {
    const pgn = buildAnnotatedPgn({ ...game, analyzedMoves: enrichedMoves }, { opening: detectedOpening });
    downloadPgn(`grandmaster-review-${game.date}`, pgn);
    setPgnExported(true);
    window.setTimeout(() => setPgnExported(false), 2000);
  };

  const handleExportJson = () => {
    const report = formatGameAnalysisJsonReport(enrichedMoves, {
      variant: game.variant,
      startFen: game.startFen
    });
    const json = JSON.stringify(report, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `grandmaster-review-${game.date}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setJsonExported(true);
    window.setTimeout(() => setJsonExported(false), 2000);
  };

  const handleCopyPgn = async () => {
    try {
      await navigator.clipboard.writeText(game.pgn || enrichedMoves.map(m => m.san).join(' '));
      setCopiedPgn(true);
      setTimeout(() => setCopiedPgn(false), 2000);
    } catch {
      // ignore clipboard permission denial
    }
  };

  const handleRetryMove = (moveAttempt: { from: Square; to: Square; promotion?: string }) => {
    if (!currentAnalysis) return;
    if (!currentAnalysis.bestMoveFrom || !currentAnalysis.bestMoveTo) {
      setRetryFeedback({
        ok: false,
        text: 'Engine analysis for this move is still loading — try again in a moment.'
      });
      return;
    }
    if (
      moveAttempt.from === currentAnalysis.bestMoveFrom &&
      moveAttempt.to === currentAnalysis.bestMoveTo
    ) {
      setRetryFeedback({
        ok: true,
        text: `Exact best move! ${currentAnalysis.bestMoveSan} is the top engine choice here.`
      });
      setRetryActive(false);
    } else {
      setRetryFeedback({
        ok: false,
        text: `Not the top line — look for stronger central control or forcing tactical pressure (${currentAnalysis.bestMoveSan || 'engine move'} was best).`
      });
    }
  };

  const handleRetryCustomMove = (moveAttempt: CustomBoardMoveTarget) => {
    if (!currentAnalysis || !customReplay.stateBefore) return;
    if (!currentAnalysis.bestMoveFrom || !currentAnalysis.bestMoveTo) {
      setRetryFeedback({
        ok: false,
        text: 'Engine analysis for this move is still loading — try again in a moment.'
      });
      return;
    }
    const height = customReplay.stateBefore.grid.length;
    const attemptFrom = coordsToSquare(moveAttempt.fromRow, moveAttempt.fromCol, height);
    const attemptTo = coordsToSquare(moveAttempt.toRow, moveAttempt.toCol, height);
    if (attemptFrom === currentAnalysis.bestMoveFrom && attemptTo === currentAnalysis.bestMoveTo) {
      setRetryFeedback({
        ok: true,
        text: `Exact best move! ${currentAnalysis.bestMoveSan} is the top engine choice here.`
      });
      setRetryActive(false);
    } else {
      setRetryFeedback({
        ok: false,
        text: `Not the top line — look for a stronger continuation (${currentAnalysis.bestMoveSan || 'engine move'} was best).`
      });
    }
  };

  const buildExplainPayload = (customQ?: string) => {
    if (!currentAnalysis) return null;
    const threats = isCustomGridGame ? [] : getThreatenedSquares(chessAfter, chessAfter.turn());
    const fenBefore =
      isCustomGridGame && customReplay.stateBefore
        ? customGameStateToFairyFen(customReplay.stateBefore, game.variant)
        : chessBefore.fen();
    const fenAfter =
      isCustomGridGame && customReplay.state
        ? customGameStateToFairyFen(customReplay.state, game.variant)
        : chessAfter.fen();
    return {
      fenBefore,
      fenAfter,
      playedSan: currentAnalysis.san,
      bestSan: currentAnalysis.bestMoveSan || currentAnalysis.san,
      classification: currentAnalysis.classification,
      evalBeforeCp: currentAnalysis.evalBefore,
      evalAfterCp: currentAnalysis.evalAfter,
      moveAccuracy: currentAnalysis.moveAccuracy,
      pvSan: currentAnalysis.pvSan || [],
      threats,
      mode: 'review',
      userQuestion: customQ || undefined
    };
  };

  const handleAskCoachAboutMove = async (customQ?: string) => {
    const payload = buildExplainPayload(customQ);
    if (!payload) return;
    const ply = currentMoveIdx;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setCoachErrorByPly(prev => ({
        ...prev,
        [ply]: 'Offline — Cloud Coach requires an internet connection. Use Local Breakdown below.'
      }));
      return;
    }
    setCoachLoadingPly(ply);
    setLastQuestionByPly(prev => ({ ...prev, [ply]: customQ }));
    setCoachErrorByPly(prev => {
      const next = { ...prev };
      delete next[ply];
      return next;
    });
    try {
      const res = await fetch('/api/coach/explain-move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, coachId: activeCoach.id })
      });
      if (!res.ok) {
        const errDetail = await readErrorFromResponse(res, `Live AI Coach request failed (HTTP ${res.status}).`);
        setCoachErrorByPly(prev => ({
          ...prev,
          [ply]: errDetail
        }));
        return;
      }
      const data = await res.json().catch(() => ({}));
      setCoachDetailsByPly(prev => ({ ...prev, [ply]: data as CoachMoveDetail }));
    } catch {
      setCoachErrorByPly(prev => ({
        ...prev,
        [ply]: 'Unable to reach Coach API while offline.'
      }));
    } finally {
      setCoachLoadingPly(null);
    }
  };

  const handleUseOfflineBreakdown = (ply: number) => {
    const payload = buildExplainPayload(lastQuestionByPly[ply]);
    if (!payload) return;
    setCoachLoadingPly(ply);
    try {
      const data = buildClientLocalMoveExplanation({ ...payload, coachId: activeCoach.id });
      setCoachDetailsByPly(prev => ({ ...prev, [ply]: data }));
      setCoachErrorByPly(prev => {
        const next = { ...prev };
        delete next[ply];
        return next;
      });
    } finally {
      setCoachLoadingPly(null);
    }
  };

  const meta = currentAnalysis ? CLASSIFICATION_META[currentAnalysis.classification] : null;
  const activeCoachDetail = coachDetailsByPly[currentMoveIdx];
  const activeCoachError = coachErrorByPly[currentMoveIdx];
  const winBeforeWhite = currentAnalysis ? winChanceFromCp(currentAnalysis.evalBefore) : 50;
  const winAfterWhite = currentAnalysis ? winChanceFromCp(currentAnalysis.evalAfter) : 50;
  const moverIsWhite = currentMoveIdx % 2 === 0;
  const moverWinBefore = moverIsWhite ? winBeforeWhite : 100 - winBeforeWhite;
  const moverWinAfter = moverIsWhite ? winAfterWhite : 100 - winAfterWhite;

  const isCriticalError =
    Boolean(currentAnalysis) &&
    (currentAnalysis?.classification === 'inaccuracy' ||
      currentAnalysis?.classification === 'mistake' ||
      currentAnalysis?.classification === 'blunder' ||
      currentAnalysis?.classification === 'missed_win');

  useEffect(() => {
    if (!refutationActive || !refutationPlaying || refutationSteps.length === 0) return;
    const timer = window.setInterval(() => {
      setRefutationCursor(prev => {
        if (prev >= refutationSteps.length - 1) {
          setRefutationPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 950);
    return () => window.clearInterval(timer);
  }, [refutationActive, refutationPlaying, refutationSteps.length]);

  const handleToggleRefutation = () => {
    if (refutationActive) {
      refutationTokenRef.current += 1;
      setRefutationActive(false);
      setRefutationPlaying(false);
      setRefutationExtending(false);
      return;
    }
    if (!currentAnalysis || isCustomGridGame) return;
    const reqToken = ++refutationTokenRef.current;
    setRetryActive(false);
    setShowPvPreview(false);
    // Show opponent's punishment from chessAfter (after the blunder/mistake was played)
    const afterFen = chessAfter.fen();
    setRefutationActive(true);
    setRefutationCursor(0);
    setRefutationPlaying(false);
    setRefutationSteps([]);
    setRefutationExtending(true);
    // Seed instant single-step arrow using opponent's stored reply if any
    const nextMove = enrichedMoves[currentMoveIdx + 1];
    if (nextMove) {
      const quick = buildRefutationSteps({
        startFen: afterFen,
        fallbackFrom: nextMove.from,
        fallbackTo: nextMove.to,
        fallbackSan: nextMove.san,
        maxPlies: 1
      });
      if (quick.length > 0) setRefutationSteps(quick);
    }
    engineTopLines(afterFen, adaptiveBudget.depth, 1, adaptiveBudget.movetimeMs, { preferredEngine: 'auto' })
      .then(lines => {
        if (refutationTokenRef.current !== reqToken) return;
        const bestLine = lines[0];
        if (!bestLine) return;
        const built = buildRefutationSteps({
          startFen: afterFen,
          sanLine: bestLine.pvSan?.length ? bestLine.pvSan : [bestLine.san],
          fallbackFrom: bestLine.from,
          fallbackTo: bestLine.to,
          fallbackSan: bestLine.san,
          maxPlies: 5
        });
        if (built.length > 0) {
          setRefutationSteps(built);
          setRefutationCursor(0);
          setRefutationPlaying(built.length > 1);
        }
      })
      .catch(() => {
        // Keep seeded fallback arrow if engine is busy
      })
      .finally(() => {
        if (refutationTokenRef.current === reqToken) {
          setRefutationExtending(false);
        }
      });
  };

  const activeRefutationStep =
    refutationActive && refutationSteps.length > 0
      ? refutationSteps[Math.min(refutationCursor, refutationSteps.length - 1)]
      : null;

  const refutationArrow = activeRefutationStep
    ? [{ from: activeRefutationStep.from, to: activeRefutationStep.to, color: '#f43f5e', width: 2.6, opacity: 0.92 }]
    : undefined;

  // Preview board for PV continuation or Refutation playback (supports Crazyhouse @ drops)
  const displayedBoard = useMemo(() => {
    if (isCustomGridGame) return chessAfter;
    if (retryActive) return chessBefore;
    if (refutationActive && activeRefutationStep) {
      return createChessFromFenSafe(activeRefutationStep.fenAfter);
    }
    if (showPvPreview && currentAnalysis?.pvSan && currentAnalysis.pvSan.length > 0) {
      let pvBoard = createChessFromFenSafe(chessBefore.fen());
      for (const san of currentAnalysis.pvSan) {
        if (game.variant === 'crazyhouse' && isCrazyhouseDropNotation(san)) {
          const dropped = applyCrazyhouseDropToChess(pvBoard, san);
          if (!dropped) break;
          pvBoard = dropped.chess;
          continue;
        }
        try {
          pvBoard.move(san);
        } catch {
          break;
        }
      }
      return pvBoard;
    }
    return chessAfter;
  }, [isCustomGridGame, retryActive, refutationActive, activeRefutationStep, showPvPreview, currentAnalysis, chessBefore, chessAfter, game.variant]);

  const reviewTickerMoves: TickerMoveItem[] = useMemo(
    () =>
      enrichedMoves.map((m, idx) => ({
        plyIndex: idx,
        moveNumberLabel: idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}.` : undefined,
        san: m.san,
        classification: m.classification
      })),
    [enrichedMoves]
  );

  if (isPhoneViewport) {
    const phoneBoardOffset = computeLockedBoardOffsetPx('phone', viewportHeight, {
      hasEvalBar: true,
      hasSecondaryBanner: true
    });

    return (
      <div
        ref={viewRef}
        className="h-[100dvh] w-full flex flex-col justify-between overflow-hidden"
        style={{ color: 'var(--gm-text)' }}
      >
        <MobileBoardTopBar
          title="Game Review"
          subtitle={`W ${accuracyWhite.toFixed(0)}% · B ${accuracyBlack.toFixed(0)}%${detectedOpening ? ` · ${detectedOpening.eco}` : ''}`}
          onBack={onBack}
          backAriaLabel="Back to Archive"
          rightContent={
            <button
              type="button"
              onClick={() => setReviewSheet('summary')}
              aria-busy={isReviewing || undefined}
              className="min-h-[38px] px-2.5 rounded-xl border text-[11px] font-mono font-bold tabular-nums inline-flex items-center gap-1.5"
              style={{
                backgroundColor: 'var(--gm-card-2)',
                borderColor: 'var(--gm-border)',
                color: currentTheme.accentHex
              }}
            >
              {isReviewing ? <Skeleton width={14} height={14} rounded="full" /> : <BarChart3 className="w-3.5 h-3.5" />}
              <span>{isReviewing ? 'Scan' : 'Report'}</span>
            </button>
          }
        />

        {/* Horizontal Evaluation Bar (above move history) */}
        <div className="w-full px-2 pt-1 pb-0.5 shrink-0">
          <EvalBar scoreCp={evalScore} isFlipped={game.playerColor === 'b'} gameOverResult={evalGameOverResult} horizontal />
        </div>

        <HorizontalMoveTicker
          moves={reviewTickerMoves}
          activePlyIndex={currentMoveIdx}
          onSelectPly={idx => jumpToPly(idx)}
          onPrev={() => jumpToPly(currentMoveIdx - 1)}
          onNext={() => jumpToPly(currentMoveIdx + 1)}
          canPrev={currentMoveIdx > 0}
          canNext={currentMoveIdx < enrichedMoves.length - 1}
          onOpenMoveList={() => setReviewSheet('moves')}
          emptyLabel="No moves recorded in this game"
        />

        <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-1 py-0.5">

          {isCustomGridGame && customReplay.state ? (
            <ChessBoard
              isFlipped={game.playerColor === 'b'}
              customGrid={customReplay.state.grid}
              customTurn={customReplay.state.turn}
              customLegalMoves={retryActive ? getAllLegalMoves(customReplay.state) : undefined}
              customLastMove={customReplay.lastMove}
              customCheckSquare={customReplay.checkSq}
              customDuckPos={customReplay.state.duckPos}
              customShieldedPos={customReplay.state.shieldedPos}
              moveClassification={
                !retryActive && !showPvPreview && currentAnalysis && currentAnalysis.to && !currentAnalysis.to.includes(',')
                  ? {
                      square: currentAnalysis.to,
                      type: currentAnalysis.classification
                    }
                  : null
              }
              bestMoveArrow={
                !retryActive &&
                currentAnalysis?.bestMoveFrom &&
                currentAnalysis?.bestMoveTo &&
                (currentAnalysis.classification !== 'best' || showPvPreview)
                  ? {
                      from: currentAnalysis.bestMoveFrom,
                      to: currentAnalysis.bestMoveTo
                    }
                  : null
              }
              onCustomMove={handleRetryCustomMove}
              disabled={!retryActive}
              edgeToEdge
              maxViewportHeightOffsetPx={phoneBoardOffset}
            />
          ) : (
            <ChessBoard
              chess={displayedBoard}
              isFlipped={game.playerColor === 'b'}
              externalLastMove={replayLastMove}
              moveClassification={
                !retryActive && !showPvPreview && currentAnalysis
                  ? {
                      square: currentAnalysis.to as Square,
                      type: currentAnalysis.classification
                    }
                  : null
              }
              bestMoveArrow={
                !retryActive &&
                currentAnalysis?.bestMoveFrom &&
                currentAnalysis?.bestMoveTo &&
                (currentAnalysis.classification !== 'best' || showPvPreview)
                  ? {
                      from: currentAnalysis.bestMoveFrom as Square,
                      to: currentAnalysis.bestMoveTo as Square
                    }
                  : null
              }
              onMakeMove={handleRetryMove}
              disabled={!retryActive}
              edgeToEdge
              maxViewportHeightOffsetPx={phoneBoardOffset}
            />
          )}

          {/* Compact Move Verdict + Coach Strip */}
          {currentAnalysis && meta && (
            <div
              className="w-full px-2.5 min-h-[42px] py-1 border-y flex items-center justify-between gap-2 text-xs shrink-0"
              style={{ backgroundColor: 'var(--gm-card)', borderColor: 'var(--gm-border)' }}
            >
              <button
                type="button"
                onClick={() => setReviewSheet('coach')}
                className="flex items-center gap-2 min-w-0 flex-1 text-left"
              >
                <MoveClassificationBadge type={currentAnalysis.classification} size="sm" />
                <div className="min-w-0">
                  <div className="font-bold truncate">
                    {currentAnalysis.san}{' '}
                    <span className="font-normal text-[11px]" style={{ color: 'var(--gm-text-2)' }}>
                      · {activeCoachDetail?.headline || currentAnalysis.commentary || meta.label}
                    </span>
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                {isCriticalError && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowPvPreview(false);
                      setRetryFeedback(null);
                      setRetryActive(r => !r);
                    }}
                    className="min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold border"
                    style={
                      retryActive
                        ? { backgroundColor: currentTheme.accentHex, borderColor: currentTheme.accentHex, color: currentTheme.accentTextHex }
                        : { backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }
                    }
                  >
                    {retryActive ? 'Cancel' : 'Retry'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setReviewSheet('coach')}
                  className="min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold"
                  style={{ backgroundColor: `${currentTheme.accentHex}20`, color: currentTheme.accentHex }}
                >
                  Coach
                </button>
              </div>
            </div>
          )}

          {(retryActive || retryFeedback) && (
            <div
              className="w-full px-3 py-1 text-[11px] font-medium truncate shrink-0"
              style={{
                backgroundColor: retryFeedback
                  ? retryFeedback.ok
                    ? 'rgba(16,185,129,0.16)'
                    : 'rgba(245,158,11,0.16)'
                  : `${currentTheme.accentHex}16`,
                color: 'var(--gm-text)'
              }}
            >
              {retryFeedback ? retryFeedback.text : 'Retry active: play the better move on the board!'}
            </div>
          )}
        </div>

        <MobileActionBar
          items={[
            {
              id: 'summary',
              label: 'Report',
              icon: <BarChart3 className="w-4 h-4" />,
              onClick: () => setReviewSheet('summary'),
              active: reviewSheet === 'summary'
            },
            {
              id: 'coach',
              label: 'Coach',
              icon: <Brain className="w-4 h-4" />,
              onClick: () => setReviewSheet('coach'),
              active: reviewSheet === 'coach'
            },
            {
              id: 'prev',
              label: 'Prev',
              icon: <ChevronLeft className="w-4 h-4" />,
              disabled: currentMoveIdx === 0,
              onClick: () => jumpToPly(currentMoveIdx - 1)
            },
            {
              id: 'next',
              label: 'Next',
              icon: <ChevronRight className="w-4 h-4" />,
              disabled: currentMoveIdx >= enrichedMoves.length - 1,
              onClick: () => jumpToPly(currentMoveIdx + 1)
            },
            keyMomentIndices.length > 0
              ? {
                  id: 'key',
                  label: 'Key Move',
                  icon: <Sparkles className="w-4 h-4" />,
                  tone: 'accent',
                  onClick: () => {
                    const target = nextKeyMoment ?? keyMomentIndices[0];
                    if (target !== undefined) jumpToPly(target);
                  }
                }
              : {
                  id: 'moves',
                  label: 'Moves',
                  icon: <List className="w-4 h-4" />,
                  onClick: () => setReviewSheet('moves'),
                  active: reviewSheet === 'moves'
                }
          ]}
        />

        {/* Summary & Eval Chart Sheet */}
        <MobileBottomSheet
          open={reviewSheet === 'summary'}
          onClose={() => setReviewSheet('none')}
          title="Game Report & Accuracy"
          subtitle={`${getVariantDisplayName(game.variant)} · ${game.date} · ${game.result}`}
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2.5 font-mono tabular-nums">
              <div className="p-3 rounded-xl border space-y-1" style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}>
                <div className="text-[10px] uppercase font-sans font-bold" style={{ color: 'var(--gm-muted)' }}>
                  {game.playerColor === 'w' ? 'You (White)' : game.opponentName}
                </div>
                <div className="text-xl font-extrabold" style={{ color: currentTheme.accentHex }}>
                  {accuracyWhite.toFixed(1)}%
                </div>
                <div className="text-[11px]" style={{ color: 'var(--gm-text-2)' }}>
                  Perf {whitePerfElo} · {whiteAcpl !== null ? `${whiteAcpl.toFixed(1)} ACPL` : '—'}
                </div>
              </div>
              <div className="p-3 rounded-xl border space-y-1" style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}>
                <div className="text-[10px] uppercase font-sans font-bold" style={{ color: 'var(--gm-muted)' }}>
                  {game.playerColor === 'b' ? 'You (Black)' : game.opponentName}
                </div>
                <div className="text-xl font-extrabold">{accuracyBlack.toFixed(1)}%</div>
                <div className="text-[11px]" style={{ color: 'var(--gm-text-2)' }}>
                  Perf {blackPerfElo} · {blackAcpl !== null ? `${blackAcpl.toFixed(1)} ACPL` : '—'}
                </div>
              </div>
            </div>

            {enrichedMoves.length > 1 && (
              <div className="p-3 rounded-xl border space-y-1.5" style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}>
                <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--gm-muted)' }}>
                  Evaluation Sparkline (Tap to jump)
                </div>
                <svg
                  viewBox={`0 0 ${Math.max(100, enrichedMoves.length * 14)} 64`}
                  className="w-full h-16 rounded-lg overflow-hidden"
                  style={{ backgroundColor: currentTheme.bgHex }}
                  preserveAspectRatio="none"
                >
                  {(() => {
                    const totalW = Math.max(100, enrichedMoves.length * 14);
                    const stepX = totalW / Math.max(1, enrichedMoves.length - 1);
                    const pts = enrichedMoves.map((m, idx) => {
                      const pct = evalBarPercentFromCp(
                        m.evalAfter,
                        idx === enrichedMoves.length - 1 ? finalGameResult : null
                      );
                      return {
                        x: idx * stepX,
                        y: 64 - (pct / 100) * 64,
                        idx
                      };
                    });
                    const poly = `0,64 ${pts.map(p => `${p.x},${p.y}`).join(' ')} ${totalW},64`;
                    const activeX = (currentMoveIdx / Math.max(1, enrichedMoves.length - 1)) * totalW;
                    return (
                      <>
                        <line x1="0" y1="32" x2={totalW} y2="32" stroke="#475569" strokeWidth="0.8" strokeDasharray="3 3" />
                        <polygon points={poly} fill="#f8fafc" fillOpacity="0.85" />
                        <line x1={activeX} y1="0" x2={activeX} y2="64" stroke={currentTheme.accentHex} strokeWidth="2" />
                        {pts.map(p => (
                          <rect
                            key={p.idx}
                            x={Math.max(0, p.x - stepX / 2)}
                            y={0}
                            width={stepX}
                            height={64}
                            fill="transparent"
                            onClick={() => {
                              jumpToPly(p.idx);
                              setReviewSheet('none');
                            }}
                          />
                        ))}
                      </>
                    );
                  })()}
                </svg>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--gm-muted)' }}>
                Move Quality (W / B)
              </div>
              {CLASSIFICATION_ORDER.map(type => {
                const typeMeta = CLASSIFICATION_META[type];
                const wCount = whiteStats[type] || 0;
                const bCount = blackStats[type] || 0;
                if (wCount === 0 && bCount === 0) return null;
                return (
                  <div
                    key={type}
                    className="flex items-center justify-between py-1.5 px-3 rounded-xl border"
                    style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}
                  >
                    <div className="flex items-center gap-2">
                      <MoveClassificationBadge type={type} size="sm" />
                      <span className="font-semibold">{typeMeta.label}</span>
                    </div>
                    <div className="font-mono font-bold tabular-nums">
                      {wCount} / {bCount}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleExportPgn}
                disabled={enrichedMoves.length === 0}
                className="min-h-[44px] px-2 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 border disabled:opacity-40 whitespace-nowrap"
                style={{ backgroundColor: `${currentTheme.accentHex}18`, borderColor: `${currentTheme.accentHex}45`, color: currentTheme.accentHex }}
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{pgnExported ? 'PGN Saved' : 'Export PGN'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                disabled={enrichedMoves.length === 0}
                data-testid="mobile-export-review-json"
                className="min-h-[44px] px-2 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 border disabled:opacity-40 whitespace-nowrap"
                style={{ backgroundColor: `${currentTheme.accentHex}18`, borderColor: `${currentTheme.accentHex}45`, color: currentTheme.accentHex }}
              >
                {jsonExported ? <Check className="w-4 h-4 shrink-0" /> : <Download className="w-4 h-4 shrink-0" />}
                <span>{jsonExported ? 'JSON Saved' : 'Export JSON'}</span>
              </button>
              <button
                type="button"
                onClick={handleCopyPgn}
                className="min-h-[44px] px-2 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 border whitespace-nowrap"
                style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}
              >
                {copiedPgn ? <Check className="w-4 h-4 text-emerald-400 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
                <span>{copiedPgn ? 'Copied' : 'Copy PGN'}</span>
              </button>
            </div>

            {gameMistakeDrillsCount > 0 && onOpenBlunderBuster && (
              <button
                type="button"
                onClick={() => {
                  setReviewSheet('none');
                  ensureSrsCardsSyncedFromMatches([{ ...game, analyzedMoves: enrichedMoves }]);
                  onOpenBlunderBuster(game.id);
                }}
                data-testid="review-drill-now-mobile"
                className="w-full min-h-[44px] px-3 rounded-xl font-bold text-xs flex items-center justify-between gap-2 border cursor-pointer"
                style={{
                  backgroundColor: 'rgba(244,63,94,0.12)',
                  borderColor: 'rgba(244,63,94,0.35)',
                  color: '#fb7185'
                }}
              >
                <span className="inline-flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{gameMistakeDrillsCount} Mistake {gameMistakeDrillsCount === 1 ? 'Drill' : 'Drills'} Queued in SRS</span>
                </span>
                <span className="whitespace-nowrap">Drill Now</span>
              </button>
            )}
          </div>
        </MobileBottomSheet>

        {/* Coach Breakdown Sheet */}
        <MobileBottomSheet
          open={reviewSheet === 'coach'}
          onClose={() => setReviewSheet('none')}
          title={`Coach ${activeCoach.name} · Move ${currentMoveIdx + 1}`}
          subtitle={currentAnalysis ? `${currentAnalysis.san} (${formatEvaluation(currentAnalysis.evalAfter, evalGameOverResult)})` : undefined}
        >
          {currentAnalysis && meta ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <MoveClassificationBadge type={currentAnalysis.classification} variant="chip" size="lg" showLabel />
                <span className="font-mono font-bold tabular-nums" style={{ color: currentTheme.accentHex }}>
                  {typeof currentAnalysis.moveAccuracy === 'number' ? `${currentAnalysis.moveAccuracy.toFixed(1)}% Acc` : '—'}
                </span>
              </div>

              <p className="leading-relaxed">
                {activeCoachDetail?.whyMoveWorkedOrFailed || currentAnalysis.reason || currentAnalysis.commentary || meta.shortDesc}
              </p>
              <p className="text-[10px]" style={{ color: 'var(--gm-muted)' }}>
                {activeCoachDetail?.source === 'gemini'
                  ? 'AI-generated coaching (Gemini) · Grounded in Stockfish evaluation'
                  : 'Automated engine & coaching heuristics · Grounded in Stockfish evaluation'}
              </p>

              {currentAnalysis.bestMoveSan && (
                <div className="p-3 rounded-xl border space-y-1.5" style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold" style={{ color: currentTheme.accentHex }}>
                      Best Move: <span className="font-mono">{currentAnalysis.bestMoveSan}</span>
                    </span>
                    {!isCustomGridGame && currentAnalysis.pvSan && currentAnalysis.pvSan.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setRetryActive(false);
                          setShowPvPreview(p => !p);
                          setReviewSheet('none');
                        }}
                        className="font-bold underline"
                        style={{ color: currentTheme.accentHex }}
                      >
                        {showPvPreview ? 'Back to Move' : 'Preview Line'}
                      </button>
                    )}
                  </div>
                  {activeCoachDetail?.bestMoveIdea && <p style={{ color: 'var(--gm-text-2)' }}>{activeCoachDetail.bestMoveIdea}</p>}
                  {currentAnalysis.pvSan && currentAnalysis.pvSan.length > 0 && (
                    <div className="font-mono text-[11px]" style={{ color: 'var(--gm-muted)' }}>
                      PV: {currentAnalysis.pvSan.join(' ')}
                    </div>
                  )}
                </div>
              )}

              {activeCoachError && (
                <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 space-y-2">
                  <p>{activeCoachError}</p>
                  <button
                    type="button"
                    onClick={() => handleUseOfflineBreakdown(currentMoveIdx)}
                    className="min-h-[36px] px-3 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-200 font-bold"
                  >
                    Use Local Breakdown
                  </button>
                </div>
              )}

              {coachLoadingPly === currentMoveIdx && !activeCoachDetail ? (
                <CoachCardSkeleton lines={2} label="Generating AI move insight" />
              ) : coachLoadingPly === currentMoveIdx ? (
                <InlineRefreshHairline active reserveSpace label="Refreshing AI move insight" />
              ) : null}

              <button
                type="button"
                disabled={coachLoadingPly === currentMoveIdx}
                aria-busy={coachLoadingPly === currentMoveIdx || undefined}
                onClick={() => handleAskCoachAboutMove()}
                className="w-full min-h-[44px] rounded-xl font-bold flex items-center justify-center gap-2 border disabled:opacity-55 whitespace-nowrap"
                style={{
                  backgroundColor: `${currentTheme.accentHex}18`,
                  borderColor: `${currentTheme.accentHex}45`,
                  color: currentTheme.accentHex
                }}
              >
                <Sparkles className="w-4 h-4" />
                <span>Explain Deeper with AI</span>
              </button>

              <form
                onSubmit={e => {
                  e.preventDefault();
                  const q = coachQuestion.trim();
                  if (!q) return;
                  setCoachQuestion('');
                  handleAskCoachAboutMove(q);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={coachQuestion}
                  onChange={e => setCoachQuestion(e.target.value)}
                  placeholder="Ask Coach about this move..."
                  className="flex-1 min-h-[42px] px-3 rounded-xl border text-xs"
                  style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}
                />
                <button
                  type="submit"
                  disabled={coachLoadingPly === currentMoveIdx || !coachQuestion.trim()}
                  className="w-11 h-11 rounded-xl flex items-center justify-center disabled:opacity-40"
                  style={{ backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }}
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          ) : null}
        </MobileBottomSheet>

        {/* Full Move List Sheet */}
        <MobileBottomSheet
          open={reviewSheet === 'moves'}
          onClose={() => setReviewSheet('none')}
          title="Move List"
          subtitle={`${enrichedMoves.length} ply`}
        >
          <div className="space-y-1 font-mono text-xs tabular-nums">
            {Array.from({ length: Math.ceil(enrichedMoves.length / 2) }).map((_, pairIdx) => {
              const wIdx = pairIdx * 2;
              const bIdx = pairIdx * 2 + 1;
              const wMove = enrichedMoves[wIdx];
              const bMove = enrichedMoves[bIdx];
              return (
                <div key={pairIdx} className="grid grid-cols-12 items-center gap-1 py-0.5">
                  <span className="col-span-2 font-bold" style={{ color: 'var(--gm-muted)' }}>
                    {pairIdx + 1}.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      jumpToPly(wIdx);
                      setReviewSheet('none');
                    }}
                    className="col-span-5 min-h-[38px] px-2 rounded-lg flex items-center gap-1.5 font-bold"
                    style={
                      currentMoveIdx === wIdx
                        ? { backgroundColor: `${currentTheme.accentHex}25`, color: currentTheme.accentHex }
                        : { backgroundColor: 'var(--gm-card-2)' }
                    }
                  >
                    {wMove && <MoveClassificationBadge type={wMove.classification} size="xs" />}
                    <span className="truncate">{wMove?.san}</span>
                  </button>
                  {bMove ? (
                    <button
                      type="button"
                      onClick={() => {
                        jumpToPly(bIdx);
                        setReviewSheet('none');
                      }}
                      className="col-span-5 min-h-[38px] px-2 rounded-lg flex items-center gap-1.5 font-bold"
                      style={
                        currentMoveIdx === bIdx
                          ? { backgroundColor: `${currentTheme.accentHex}25`, color: currentTheme.accentHex }
                          : { backgroundColor: 'var(--gm-card-2)' }
                      }
                    >
                      <MoveClassificationBadge type={bMove.classification} size="xs" />
                      <span className="truncate">{bMove.san}</span>
                    </button>
                  ) : (
                    <span className="col-span-5" />
                  )}
                </div>
              );
            })}
          </div>
        </MobileBottomSheet>
      </div>
    );
  }

  return (
    <div ref={viewRef} className="gm-stage w-full flex-1 min-h-0 flex flex-col gap-5 max-w-7xl mx-auto p-3 sm:p-5 md:overflow-hidden" style={{ color: currentTheme.textPrimary }}>
      {/* Top Header */}
      <div
        className="shrink-0 flex flex-wrap items-center justify-between gap-4 pb-4"
        style={{ borderBottom: `1px solid ${currentTheme.cardBorderHex}` }}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition hover:opacity-85 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: currentTheme.cardSecondaryHex,
              border: `1px solid ${currentTheme.cardBorderHex}`,
              color: currentTheme.textPrimary
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Archive</span>
          </button>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight" style={{ color: currentTheme.textPrimary }}>
              Game Review &amp; Coach Analysis
            </h1>
            <p className="text-xs mt-0.5 tabular-nums" style={{ color: currentTheme.textMutedHex }}>
              {getVariantDisplayName(game.variant)} · {game.date} · {game.result}
              {detectedOpening ? ` · ${detectedOpening.eco} ${detectedOpening.name}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Coach Mode Toggle */}
          <button
            type="button"
            onClick={() => setCoachMode(c => !c)}
            data-testid="toggle-review-coach-mode"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold border transition cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: coachMode ? currentTheme.accentHex : currentTheme.cardSecondaryHex,
              borderColor: coachMode ? currentTheme.accentHex : currentTheme.cardBorderHex,
              color: coachMode ? currentTheme.accentTextHex : currentTheme.textPrimary
            }}
          >
            <Brain className="w-3.5 h-3.5" />
            <span>{coachMode ? 'Coach Mode: On' : 'Coach Mode: Off'}</span>
          </button>

          <label
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border whitespace-nowrap"
            style={{
              backgroundColor: currentTheme.cardSecondaryHex,
              borderColor: currentTheme.cardBorderHex,
              color: currentTheme.textMutedHex
            }}
            title="Per-position think time used by the engine game report"
          >
            Review depth
            <select
              value={reviewMs}
              onChange={e => {
                setReviewMs(Number(e.target.value));
                setReviewDepthTouched(true);
              }}
              aria-label="Game report depth"
              className="bg-transparent font-bold text-[11px] focus:outline-none"
              style={{ color: currentTheme.textPrimary }}
            >
              <option value={90}>Fast</option>
              <option value={250}>Deep</option>
              <option value={600}>Maximum</option>
            </select>
          </label>

          <button
            type="button"
            onClick={handleExportPgn}
            disabled={enrichedMoves.length === 0}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40"
            style={{
              backgroundColor: `${currentTheme.accentHex}18`,
              border: `1px solid ${currentTheme.accentHex}45`,
              color: currentTheme.accentHex
            }}
            title="Download an annotated PGN with engine evaluations and move badges"
          >
            {pgnExported ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
            <span>{pgnExported ? 'PGN Saved' : 'Export PGN'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            disabled={enrichedMoves.length === 0}
            data-testid="export-review-json"
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40"
            style={{
              backgroundColor: `${currentTheme.accentHex}18`,
              border: `1px solid ${currentTheme.accentHex}45`,
              color: currentTheme.accentHex
            }}
            title="Download structured per-move Expected Points JSON analysis report"
          >
            {jsonExported ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
            <span>{jsonExported ? 'JSON Saved' : 'Export JSON'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyPgn}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: currentTheme.cardSecondaryHex,
              border: `1px solid ${currentTheme.cardBorderHex}`,
              color: currentTheme.textPrimary
            }}
          >
            {copiedPgn ? <Check className="w-3.5 h-3.5" style={{ color: '#059669' }} /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedPgn ? 'PGN Copied' : 'Copy PGN'}</span>
          </button>
          {reviewError && (
            <div role="alert" className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-500">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{reviewError}</span>
              <button
                type="button"
                onClick={() => {
                  resetEngineWorkers();
                  setReviewError(null);
                  setReviewRetryTick(n => n + 1);
                }}
                className="px-2 py-0.5 rounded border border-rose-500/40 font-bold cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Accuracy, Phase Accuracy & Game Rating Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* White Summary */}
        <div
          className="p-4 rounded-xl flex flex-col gap-3"
          style={{
            backgroundColor: currentTheme.cardHex,
            border: `1px solid ${currentTheme.cardBorderHex}`
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center p-1.5"
                style={{
                  backgroundColor: currentTheme.cardSecondaryHex,
                  border: `1px solid ${currentTheme.cardBorderHex}`
                }}
              >
                <ChessPieceIcon type="k" color="w" set={pieceSet} />
              </div>
              <div>
                <div className="font-semibold text-sm" style={{ color: currentTheme.textPrimary }}>
                  {game.playerColor === 'w' ? 'You (White)' : game.opponentName}
                </div>
                <div className="text-xs font-mono tabular-nums" style={{ color: currentTheme.textMutedHex }}>
                  Elo {game.playerColor === 'w' ? (playerElo ?? 1450) : game.opponentElo || 1250} · Game Rating {whitePerfElo}
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-bold font-mono tabular-nums" style={{ color: currentTheme.accentHex }}>
                {accuracyWhite.toFixed(1)}%
              </div>
              <div className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: currentTheme.textMutedHex }}>
                Accuracy
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums" style={{ color: currentTheme.textMutedHex }}>
            <span>Average centipawn loss</span>
            <strong style={{ color: currentTheme.textPrimary }}>
              {whiteAcpl !== null ? `${whiteAcpl.toFixed(1)} ACPL` : '—'}
            </strong>
          </div>

          <div
            className="grid grid-cols-3 gap-2 pt-2.5 border-t text-[11px] font-mono tabular-nums"
            style={{ borderColor: currentTheme.cardBorderHex }}
          >
            <div>
              <span style={{ color: currentTheme.textMutedHex }}>Opening </span>
              <strong style={{ color: currentTheme.textPrimary }}>
                {whitePhaseAcc.opening !== null ? `${whitePhaseAcc.opening}%` : '—'}
              </strong>
            </div>
            <div>
              <span style={{ color: currentTheme.textMutedHex }}>Midgame </span>
              <strong style={{ color: currentTheme.textPrimary }}>
                {whitePhaseAcc.middlegame !== null ? `${whitePhaseAcc.middlegame}%` : '—'}
              </strong>
            </div>
            <div>
              <span style={{ color: currentTheme.textMutedHex }}>Endgame </span>
              <strong style={{ color: currentTheme.textPrimary }}>
                {whitePhaseAcc.endgame !== null ? `${whitePhaseAcc.endgame}%` : '—'}
              </strong>
            </div>
          </div>
        </div>

        {/* Black Summary */}
        <div
          className="p-4 rounded-xl flex flex-col gap-3"
          style={{
            backgroundColor: currentTheme.cardHex,
            border: `1px solid ${currentTheme.cardBorderHex}`
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center p-1.5"
                style={{
                  backgroundColor: currentTheme.cardSecondaryHex,
                  border: `1px solid ${currentTheme.cardBorderHex}`
                }}
              >
                <ChessPieceIcon type="k" color="b" set={pieceSet} />
              </div>
              <div>
                <div className="font-semibold text-sm" style={{ color: currentTheme.textPrimary }}>
                  {game.playerColor === 'b' ? 'You (Black)' : game.opponentName}
                </div>
                <div className="text-xs font-mono tabular-nums" style={{ color: currentTheme.textMutedHex }}>
                  Elo {game.playerColor === 'b' ? (playerElo ?? 1450) : game.opponentElo || 1250} · Game Rating {blackPerfElo}
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-bold font-mono tabular-nums" style={{ color: currentTheme.textPrimary }}>
                {accuracyBlack.toFixed(1)}%
              </div>
              <div className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: currentTheme.textMutedHex }}>
                Accuracy
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums" style={{ color: currentTheme.textMutedHex }}>
            <span>Average centipawn loss</span>
            <strong style={{ color: currentTheme.textPrimary }}>
              {blackAcpl !== null ? `${blackAcpl.toFixed(1)} ACPL` : '—'}
            </strong>
          </div>

          <div
            className="grid grid-cols-3 gap-2 pt-2.5 border-t text-[11px] font-mono tabular-nums"
            style={{ borderColor: currentTheme.cardBorderHex }}
          >
            <div>
              <span style={{ color: currentTheme.textMutedHex }}>Opening </span>
              <strong style={{ color: currentTheme.textPrimary }}>
                {blackPhaseAcc.opening !== null ? `${blackPhaseAcc.opening}%` : '—'}
              </strong>
            </div>
            <div>
              <span style={{ color: currentTheme.textMutedHex }}>Midgame </span>
              <strong style={{ color: currentTheme.textPrimary }}>
                {blackPhaseAcc.middlegame !== null ? `${blackPhaseAcc.middlegame}%` : '—'}
              </strong>
            </div>
            <div>
              <span style={{ color: currentTheme.textMutedHex }}>Endgame </span>
              <strong style={{ color: currentTheme.textPrimary }}>
                {blackPhaseAcc.endgame !== null ? `${blackPhaseAcc.endgame}%` : '—'}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Main Review Layout */}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-5 items-stretch md:overflow-hidden">
        {/* Left: Board + Eval Bar + Clickable Advantage Timeline */}
        <div className="md:col-span-7 min-h-0 flex flex-col items-center md:justify-center gap-3 md:overflow-hidden">
          {isTabletViewport && (
            <div className="w-full flex flex-col gap-1.5" style={{ maxWidth: boardPlateMaxWidth }}>
              <EvalBar scoreCp={evalScore} isFlipped={game.playerColor === 'b'} gameOverResult={evalGameOverResult} horizontal />
              <div className="rounded-lg overflow-hidden border" style={{ borderColor: currentTheme.cardBorderHex }}>
                <HorizontalMoveTicker
                  moves={reviewTickerMoves}
                  activePlyIndex={currentMoveIdx}
                  onSelectPly={idx => jumpToPly(idx)}
                  onPrev={() => jumpToPly(currentMoveIdx - 1)}
                  onNext={() => jumpToPly(currentMoveIdx + 1)}
                  canPrev={currentMoveIdx > 0}
                  canNext={currentMoveIdx < enrichedMoves.length - 1}
                  emptyLabel="No moves recorded in this game"
                />
              </div>
            </div>
          )}
          <div className="flex items-center justify-center gap-3 w-full">
            {!isPhoneViewport && !isTabletViewport && <EvalBar scoreCp={evalScore} isFlipped={game.playerColor === 'b'} gameOverResult={evalGameOverResult} />}
            {isCustomGridGame && customReplay.state ? (
              <ChessBoard
                isFlipped={game.playerColor === 'b'}
                customGrid={customReplay.state.grid}
                customTurn={customReplay.state.turn}
                customLegalMoves={retryActive ? getAllLegalMoves(customReplay.state) : undefined}
                customLastMove={customReplay.lastMove}
                customCheckSquare={customReplay.checkSq}
                customDuckPos={customReplay.state.duckPos}
                customShieldedPos={customReplay.state.shieldedPos}
                moveClassification={
                  !retryActive && !showPvPreview && currentAnalysis && currentAnalysis.to && !currentAnalysis.to.includes(',')
                    ? {
                        square: currentAnalysis.to,
                        type: currentAnalysis.classification
                      }
                    : null
                }
                bestMoveArrow={
                  !retryActive &&
                  currentAnalysis?.bestMoveFrom &&
                  currentAnalysis?.bestMoveTo &&
                  (currentAnalysis.classification !== 'best' || showPvPreview)
                    ? {
                        from: currentAnalysis.bestMoveFrom,
                        to: currentAnalysis.bestMoveTo
                      }
                    : null
                }
                onCustomMove={handleRetryCustomMove}
                maxViewportHeightOffsetPx={
                  isTabletViewport
                    ? computeLockedBoardOffsetPx('tablet', viewportHeight, { tabletLandscape: isTabletLandscape })
                    : isPhoneViewport
                    ? computeLockedBoardOffsetPx('phone', viewportHeight)
                    : reviewDesktopOffset
                }
                disabled={!retryActive}
              />
            ) : (
              <ChessBoard
                chess={displayedBoard}
                isFlipped={game.playerColor === 'b'}
                externalLastMove={
                  refutationActive && activeRefutationStep
                    ? { from: activeRefutationStep.from, to: activeRefutationStep.to }
                    : replayLastMove
                }
                moveClassification={
                  !retryActive && !showPvPreview && !refutationActive && currentAnalysis
                    ? {
                        square: currentAnalysis.to as Square,
                        type: currentAnalysis.classification
                      }
                    : null
                }
                bestMoveArrow={
                  !retryActive &&
                  !refutationActive &&
                  currentAnalysis?.bestMoveFrom &&
                  currentAnalysis?.bestMoveTo &&
                  (currentAnalysis.classification !== 'best' || showPvPreview)
                    ? {
                        from: currentAnalysis.bestMoveFrom as Square,
                        to: currentAnalysis.bestMoveTo as Square
                      }
                    : null
                }
                multiPvArrows={refutationArrow}
                onMakeMove={handleRetryMove}
                maxViewportHeightOffsetPx={
                  isTabletViewport
                    ? computeLockedBoardOffsetPx('tablet', viewportHeight, { tabletLandscape: isTabletLandscape })
                    : isPhoneViewport
                    ? computeLockedBoardOffsetPx('phone', viewportHeight)
                    : reviewDesktopOffset
                }
                disabled={!retryActive}
              />
            )}
          </div>

          {/* Interactive Evaluation Timeline Chart (geometry pre-reserved during scan for zero CLS) */}
          {(enrichedMoves.length > 1 || isReviewing) && (
            <SyncRegion
              isBusy={isReviewing}
              label="Evaluation timeline"
              className={REVIEW_TIMELINE_FRAME_CLASSES}
              style={{
                maxWidth: boardPlateMaxWidth,
                backgroundColor: currentTheme.cardHex,
                borderColor: currentTheme.cardBorderHex
              }}
            >
              <div className="flex items-center justify-between mb-1.5 text-[11px]">
                <span className="font-bold uppercase tracking-wider" style={{ color: currentTheme.textMutedHex }}>
                  Evaluation Timeline (Click move)
                </span>
                <span className="font-mono tabular-nums" style={{ color: currentTheme.accentHex }}>
                  Move {currentMoveIdx + 1}: {currentAnalysis?.san} ({formatEvaluation(evalScore, evalGameOverResult)})
                </span>
              </div>
              <svg
                viewBox={`0 0 ${Math.max(100, enrichedMoves.length * 14)} 64`}
                className="w-full h-16 cursor-pointer rounded-lg overflow-hidden"
                style={{ backgroundColor: currentTheme.bgHex }}
                preserveAspectRatio="none"
              >
                {(() => {
                  const totalW = Math.max(100, enrichedMoves.length * 14);
                  const stepX = totalW / Math.max(1, enrichedMoves.length - 1);
                  const pts = enrichedMoves.map((m, idx) => {
                    const winPct = evalBarPercentFromCp(
                      m.evalAfter,
                      idx === enrichedMoves.length - 1 ? finalGameResult : null
                    );
                    const y = 64 - (winPct / 100) * 64;
                    return { x: idx * stepX, y, idx, cls: m.classification };
                  });
                  const poly = `0,64 ${pts.map(p => `${p.x},${p.y}`).join(' ')} ${totalW},64`;
                  const activeX = (currentMoveIdx / Math.max(1, enrichedMoves.length - 1)) * totalW;
                  return (
                    <>
                      <line x1="0" y1="32" x2={totalW} y2="32" stroke="#475569" strokeWidth="0.8" strokeDasharray="3 3" />
                      <polygon points={poly} fill="#f8fafc" fillOpacity="0.85" />
                      <line x1={activeX} y1="0" x2={activeX} y2="64" stroke={currentTheme.accentHex} strokeWidth="2" />
                      {pts.map(p => {
                        const isSpecial =
                          p.cls === 'blunder' ||
                          p.cls === 'mistake' ||
                          p.cls === 'missed_win' ||
                          p.cls === 'brilliant';
                        return (
                          <g key={p.idx} onClick={() => jumpToPly(p.idx)}>
                            <rect
                              x={Math.max(0, p.x - stepX / 2)}
                              y={0}
                              width={stepX}
                              height={64}
                              fill="transparent"
                            />
                            {isSpecial && (
                              <circle
                                cx={p.x}
                                cy={p.y}
                                r="3.4"
                                fill={CLASSIFICATION_META[p.cls].hex}
                                stroke="#ffffff"
                                strokeWidth="1"
                              />
                            )}
                          </g>
                        );
                      })}
                    </>
                  );
                })()}
              </svg>
              {isReviewing && (
                <InlineRefreshHairline active reserveSpace={false} label="Computing evaluation timeline" className="mt-1" />
              )}
            </SyncRegion>
          )}
        </div>

        {/* Right Sidebar: Adaptive Coach Move Card + Stepper + Move Ledger + Breakdown */}
        <div className="md:col-span-5 min-h-0 flex flex-col gap-4 md:overflow-y-auto md:pr-1">
          {repertoireDeviation && (
            <div
              className="p-3.5 rounded-xl border flex flex-col gap-2 text-xs shrink-0"
              style={{
                backgroundColor:
                  repertoireDeviation.evaluation.verdict === 'mistake'
                    ? '#f43f5e14'
                    : repertoireDeviation.evaluation.verdict === 'inaccuracy'
                    ? '#f59e0b14'
                    : `${currentTheme.accentHex}12`,
                borderColor:
                  repertoireDeviation.evaluation.verdict === 'mistake'
                    ? '#f43f5e55'
                    : repertoireDeviation.evaluation.verdict === 'inaccuracy'
                    ? '#f59e0b55'
                    : `${currentTheme.accentHex}44`
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10px]" style={{ color: currentTheme.accentHex }}>
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  Repertoire Deviation · {repertoireDeviation.eco}
                </span>
                <span
                  className="font-mono text-[11px] font-semibold uppercase tracking-wide shrink-0"
                  style={{
                    color:
                      repertoireDeviation.evaluation.verdict === 'mistake'
                        ? 'var(--status-danger-fg)'
                        : repertoireDeviation.evaluation.verdict === 'inaccuracy'
                        ? 'var(--status-warn-fg)'
                        : currentTheme.accentHex
                  }}
                >
                  {repertoireDeviation.evaluation.verdict.replace('_', ' ')}
                </span>
              </div>
              <div className="leading-snug" style={{ color: currentTheme.textPrimary }}>
                Left <strong>{repertoireDeviation.lineName}</strong> on move{' '}
                <strong className="font-mono">{repertoireDeviation.moveNumber}</strong>: played{' '}
                <strong className="font-mono">{repertoireDeviation.playedSan}</strong> instead of{' '}
                <strong className="font-mono" style={{ color: currentTheme.accentHex }}>
                  {repertoireDeviation.expectedSan}
                </strong>
                {repertoireDeviation.evaluation.winLossPct > 0 && (
                  <span style={{ color: currentTheme.textMutedHex }}>
                    {' '}(−{repertoireDeviation.evaluation.winLossPct.toFixed(1)}% win)
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => jumpToPly(repertoireDeviation.deviationPly)}
                  className="px-2.5 py-1.5 rounded-lg border font-bold text-[11px] cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: currentTheme.cardSecondaryHex,
                    borderColor: currentTheme.cardBorderHex,
                    color: currentTheme.textPrimary
                  }}
                >
                  Jump to Move {repertoireDeviation.moveNumber}
                </button>
                {onPracticeOpeningLine && (
                  <button
                    type="button"
                    onClick={() =>
                      onPracticeOpeningLine(
                        repertoireDeviation.lineId,
                        `Practicing ${repertoireDeviation.lineName} (played ${repertoireDeviation.playedSan} instead of ${repertoireDeviation.expectedSan} on move ${repertoireDeviation.moveNumber})`
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: currentTheme.accentHex,
                      color: currentTheme.accentTextHex
                    }}
                  >
                    Practice Line
                  </button>
                )}
              </div>
            </div>
          )}

          {currentAnalysis && meta && (
            <div
              className="p-4 rounded-xl flex flex-col gap-3"
              style={{
                backgroundColor: currentTheme.cardHex,
                border: `1px solid ${currentTheme.cardBorderHex}`
              }}
            >
              {/* Move Header + Distinct Classification Badge */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <MoveClassificationBadge
                    type={currentAnalysis.classification}
                    variant="chip"
                    size="lg"
                    showLabel
                  />
                  <span className="text-2xl font-bold font-mono" style={{ color: currentTheme.textPrimary }}>
                    {currentAnalysis.san}
                  </span>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-xs font-bold" style={{ color: currentTheme.accentHex }}>
                    {typeof currentAnalysis.moveAccuracy === 'number'
                      ? `${currentAnalysis.moveAccuracy.toFixed(1)}% Acc`
                      : '—'}
                  </div>
                  <div className="text-[11px]" style={{ color: currentTheme.textMutedHex }}>
                    Eval {formatEvaluation(currentAnalysis.evalAfter, evalGameOverResult)} ·{' '}
                    {typeof currentAnalysis.expectedPointsAfter === 'number'
                      ? `EP ${currentAnalysis.expectedPointsAfter.toFixed(2)}`
                      : `Win ${moverWinAfter}%`}
                  </div>
                </div>
              </div>

              {/* Coach Mode Move Breakdown */}
              {coachMode ? (
                <div
                  className="p-3.5 rounded-lg flex flex-col gap-2.5 text-xs"
                  style={{
                    backgroundColor: currentTheme.cardSecondaryHex,
                    border: `1px solid ${currentTheme.cardBorderHex}`
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold" style={{ color: currentTheme.textPrimary }}>
                      <Brain className="w-4 h-4 shrink-0" style={{ color: currentTheme.accentHex }} />
                      <span>Coach {activeCoach.name} · Move {currentMoveIdx + 1}</span>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums" style={{ color: currentTheme.textMutedHex }}>
                      {typeof currentAnalysis.expectedPointsBefore === 'number' &&
                      typeof currentAnalysis.expectedPointsAfter === 'number'
                        ? `EP ${currentAnalysis.expectedPointsBefore.toFixed(2)} → ${currentAnalysis.expectedPointsAfter.toFixed(2)}`
                        : `Win% ${moverWinBefore}% → ${moverWinAfter}%`}
                    </span>
                  </div>

                  <p className="leading-relaxed" style={{ color: currentTheme.textPrimary }}>
                    {activeCoachDetail?.whyMoveWorkedOrFailed ||
                      currentAnalysis.reason ||
                      currentAnalysis.commentary ||
                      meta.shortDesc}
                  </p>

                  {currentAnalysis.bestMoveSan && (
                    <div
                      className="p-2.5 rounded-lg flex flex-col gap-1.5"
                      style={{
                        backgroundColor: currentTheme.cardHex,
                        border: `1px solid ${currentTheme.cardBorderHex}`
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold flex items-center gap-1.5" style={{ color: currentTheme.accentHex }}>
                          <Target className="w-3.5 h-3.5 shrink-0" />
                          Best Move: <strong className="font-mono">{currentAnalysis.bestMoveSan}</strong>
                        </span>
                        <div className="flex items-center gap-2">
                          {!isCustomGridGame && isCriticalError && (
                            <button
                              type="button"
                              onClick={handleToggleRefutation}
                              className="flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold hover:opacity-90 whitespace-nowrap cursor-pointer"
                              style={{
                                backgroundColor: refutationActive ? '#f43f5e24' : '#f43f5e14',
                                borderColor: '#f43f5e66',
                                color: '#fb7185'
                              }}
                            >
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>{refutationActive ? 'Hide Refutation' : 'Show Refutation'}</span>
                            </button>
                          )}
                          {!isCustomGridGame && currentAnalysis.pvSan && currentAnalysis.pvSan.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setRetryActive(false);
                                setRefutationActive(false);
                                setRefutationPlaying(false);
                                setShowPvPreview(p => !p);
                              }}
                              className="flex items-center gap-1 text-[11px] font-bold hover:opacity-80 whitespace-nowrap cursor-pointer"
                              style={{ color: currentTheme.accentHex }}
                            >
                              <PlayCircle className="w-3.5 h-3.5" />
                              <span>{showPvPreview ? 'Back to Move' : 'Preview Line'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {refutationActive && (
                        <div
                          className="rounded-lg p-2 border flex flex-col gap-1.5"
                          style={{ backgroundColor: '#f43f5e12', borderColor: '#f43f5e44' }}
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider" style={{ color: '#fb7185' }}>
                            <span>
                              {refutationExtending && refutationSteps.length === 0
                                ? 'Computing punishment line…'
                                : `Refutation Line (${refutationSteps.length} ${refutationSteps.length === 1 ? 'ply' : 'plies'})`}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={refutationCursor <= 0 || refutationSteps.length === 0}
                                onClick={() => {
                                  setRefutationPlaying(false);
                                  setRefutationCursor(c => Math.max(0, c - 1));
                                }}
                                aria-label="Previous refutation ply"
                                className="p-1 rounded border disabled:opacity-30 cursor-pointer"
                                style={{ borderColor: '#f43f5e44', color: currentTheme.textPrimary }}
                              >
                                <ChevronLeft className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={refutationSteps.length <= 1}
                                onClick={() => {
                                  if (refutationCursor >= refutationSteps.length - 1) setRefutationCursor(0);
                                  setRefutationPlaying(p => !p);
                                }}
                                aria-label={refutationPlaying ? 'Pause refutation playback' : 'Play refutation line'}
                                className="p-1 rounded border disabled:opacity-30 cursor-pointer"
                                style={{ borderColor: '#f43f5e44', color: currentTheme.textPrimary }}
                              >
                                {refutationPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                              </button>
                              <button
                                type="button"
                                disabled={refutationCursor >= refutationSteps.length - 1 || refutationSteps.length === 0}
                                onClick={() => {
                                  setRefutationPlaying(false);
                                  setRefutationCursor(c => Math.min(refutationSteps.length - 1, c + 1));
                                }}
                                aria-label="Next refutation ply"
                                className="p-1 rounded border disabled:opacity-30 cursor-pointer"
                                style={{ borderColor: '#f43f5e44', color: currentTheme.textPrimary }}
                              >
                                <ChevronRight className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRefutationActive(false);
                                  setRefutationPlaying(false);
                                }}
                                aria-label="Close refutation preview"
                                className="p-1 rounded border cursor-pointer"
                                style={{ borderColor: '#f43f5e44', color: currentTheme.textPrimary }}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          {refutationSteps.length > 0 && (
                            <div className="flex flex-wrap gap-1 font-mono text-[11px]">
                              {refutationSteps.map((step, idx) => (
                                <button
                                  key={`${step.plyOffset}-${step.san}`}
                                  type="button"
                                  onClick={() => {
                                    setRefutationPlaying(false);
                                    setRefutationCursor(idx);
                                  }}
                                  className="px-1.5 py-0.5 rounded border cursor-pointer"
                                  style={
                                    idx === refutationCursor
                                      ? { backgroundColor: '#f43f5e', borderColor: '#f43f5e', color: '#fff' }
                                      : { backgroundColor: currentTheme.cardSecondaryHex, borderColor: currentTheme.cardBorderHex, color: currentTheme.textPrimary }
                                  }
                                >
                                  {step.san}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {activeCoachDetail?.bestMoveIdea && (
                        <p className="text-[11px] leading-relaxed" style={{ color: currentTheme.textSecondary }}>
                          {activeCoachDetail.bestMoveIdea}
                        </p>
                      )}
                      {currentAnalysis.pvSan && currentAnalysis.pvSan.length > 0 && (
                        <div className="text-[11px] font-mono" style={{ color: currentTheme.textMutedHex }}>
                          Follow-up: {currentAnalysis.pvSan.join(' ')}
                        </div>
                      )}
                    </div>
                  )}

                  {activeCoachDetail?.coachTip && (
                    <div className="text-[11px] leading-relaxed" style={{ color: currentTheme.textSecondary }}>
                      <strong style={{ color: currentTheme.textPrimary }}>Principle: </strong>
                      {activeCoachDetail.coachTip}
                    </div>
                  )}
                  <div className="text-[10px]" style={{ color: currentTheme.textMutedHex }}>
                    {activeCoachDetail?.source === 'gemini'
                      ? 'AI-generated coaching explanation (Gemini) · Verify variations on board'
                      : 'Automated chess coaching note · Grounded in Stockfish evaluation'}
                  </div>

                  {activeCoachError && (
                    <div className="p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 flex flex-col gap-2 text-[11px]">
                      <div className="flex items-start gap-1.5 text-amber-300 font-medium">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{activeCoachError}</span>
                      </div>
                      <div>
                        <button
                          type="button"
                          onClick={() => handleUseOfflineBreakdown(currentMoveIdx)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-amber-500/20 border border-amber-400/50 text-amber-200 hover:bg-amber-500/30 transition"
                        >
                          Use Local Breakdown
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Ask AI Coach Deeper / Retry Mistake Controls */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {isCriticalError && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowPvPreview(false);
                          setRetryFeedback(null);
                          setRetryActive(r => !r);
                        }}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition whitespace-nowrap"
                        style={{
                          backgroundColor: retryActive ? currentTheme.accentHex : currentTheme.cardHex,
                          borderColor: retryActive ? currentTheme.accentHex : currentTheme.cardBorderHex,
                          color: retryActive ? currentTheme.accentTextHex : currentTheme.textPrimary
                        }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{retryActive ? 'Cancel Retry' : 'Retry Mistake'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={coachLoadingPly === currentMoveIdx}
                      aria-busy={coachLoadingPly === currentMoveIdx || undefined}
                      onClick={() => handleAskCoachAboutMove()}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition hover:opacity-85 disabled:opacity-50 whitespace-nowrap"
                      style={{
                        backgroundColor: `${currentTheme.accentHex}15`,
                        borderColor: `${currentTheme.accentHex}45`,
                        color: currentTheme.accentHex
                      }}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {activeCoachDetail
                          ? 'Refresh Coach Insight'
                          : 'Explain Deeper with AI'}
                      </span>
                    </button>
                  </div>

                  {coachLoadingPly === currentMoveIdx && !activeCoachDetail ? (
                    <CoachCardSkeleton lines={2} label="Generating AI move insight" />
                  ) : coachLoadingPly === currentMoveIdx ? (
                    <InlineRefreshHairline active reserveSpace label="Refreshing AI move insight" />
                  ) : null}

                  {/* Custom Follow-up Question */}
                  <form
                    onSubmit={e => {
                      e.preventDefault();
                      const q = coachQuestion.trim();
                      if (!q) return;
                      setCoachQuestion('');
                      handleAskCoachAboutMove(q);
                    }}
                    className="flex gap-1.5 pt-1"
                  >
                    <input
                      type="text"
                      value={coachQuestion}
                      onChange={e => setCoachQuestion(e.target.value)}
                      placeholder="Ask Coach about this position..."
                      aria-label="Ask Coach about this move"
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border text-[11px] focus:outline-none"
                      style={{
                        backgroundColor: currentTheme.cardHex,
                        borderColor: currentTheme.cardBorderHex,
                        color: currentTheme.textPrimary
                      }}
                    />
                    <button
                      type="submit"
                      disabled={coachLoadingPly === currentMoveIdx || !coachQuestion.trim()}
                      aria-label="Send question to Coach"
                      className="px-2.5 py-1.5 rounded-lg font-bold text-[11px] disabled:opacity-40 transition"
                      style={{
                        backgroundColor: currentTheme.accentHex,
                        color: currentTheme.accentTextHex
                      }}
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              ) : (
                currentAnalysis.bestMoveSan &&
                currentAnalysis.classification !== 'best' &&
                currentAnalysis.classification !== 'brilliant' && (
                  <div
                    className="text-xs p-3 rounded-lg"
                    style={{
                      backgroundColor: currentTheme.cardSecondaryHex,
                      border: `1px solid ${currentTheme.cardBorderHex}`
                    }}
                  >
                    <div className="font-semibold mb-1" style={{ color: currentTheme.accentHex }}>
                      Best Move: <strong className="font-mono">{currentAnalysis.bestMoveSan}</strong>
                    </div>
                    <p className="text-[11px] leading-relaxed" style={{ color: currentTheme.textMutedHex }}>
                      {currentAnalysis.reason || currentAnalysis.commentary || meta.shortDesc}
                    </p>
                  </div>
                )
              )}

              {retryActive && (
                <div
                  className="text-xs font-medium p-2.5 rounded-lg"
                  style={{
                    backgroundColor: `${currentTheme.accentHex}15`,
                    border: `1px solid ${currentTheme.accentHex}40`,
                    color: currentTheme.textPrimary
                  }}
                >
                  Retry mode active: play the better move directly on the board!
                </div>
              )}

              {retryFeedback && (
                <div
                  className="text-xs font-medium p-2.5 rounded-lg"
                  style={{
                    backgroundColor: retryFeedback.ok ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
                    border: `1px solid ${retryFeedback.ok ? 'rgba(16, 185, 129, 0.4)' : 'rgba(245, 158, 11, 0.4)'}`,
                    color: currentTheme.textPrimary
                  }}
                >
                  {retryFeedback.text}
                </div>
              )}
            </div>
          )}

          {/* Stepper & Key Moments Controls */}
          <div
            className="flex flex-col gap-2 p-2.5 rounded-xl"
            style={{
              backgroundColor: currentTheme.cardHex,
              border: `1px solid ${currentTheme.cardBorderHex}`
            }}
          >
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => jumpToPly(0)}
                disabled={currentMoveIdx === 0}
                aria-label="First move"
                className="px-2.5 py-1.5 text-xs font-semibold rounded-lg disabled:opacity-40 transition flex items-center gap-1 cursor-pointer"
                style={{ backgroundColor: currentTheme.cardSecondaryHex, color: currentTheme.textPrimary }}
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => jumpToPly(currentMoveIdx - 1)}
                disabled={currentMoveIdx === 0}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg disabled:opacity-40 transition flex items-center gap-1 cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: currentTheme.cardSecondaryHex, color: currentTheme.textPrimary }}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <span className="text-xs font-mono tabular-nums px-2" style={{ color: currentTheme.textMutedHex }}>
                {currentMoveIdx + 1} / {Math.max(1, enrichedMoves.length)}
              </span>
              <button
                type="button"
                onClick={() => jumpToPly(currentMoveIdx + 1)}
                disabled={currentMoveIdx >= enrichedMoves.length - 1}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg disabled:opacity-40 transition flex items-center gap-1 cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: currentTheme.cardSecondaryHex, color: currentTheme.textPrimary }}
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => jumpToPly(enrichedMoves.length - 1)}
                disabled={currentMoveIdx >= enrichedMoves.length - 1}
                aria-label="Last move"
                className="px-2.5 py-1.5 text-xs font-semibold rounded-lg disabled:opacity-40 transition flex items-center gap-1 cursor-pointer"
                style={{ backgroundColor: currentTheme.cardSecondaryHex, color: currentTheme.textPrimary }}
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>

            {keyMomentIndices.length > 0 && (
              <div className="flex items-center justify-between gap-2 pt-2 border-t text-[11px]" style={{ borderColor: currentTheme.cardBorderHex }}>
                <button
                  type="button"
                  disabled={prevKeyMoment === undefined}
                  onClick={() => prevKeyMoment !== undefined && jumpToPly(prevKeyMoment)}
                  className="flex-1 py-1 px-2 rounded-lg font-semibold border disabled:opacity-35 transition whitespace-nowrap"
                  style={{
                    backgroundColor: currentTheme.cardSecondaryHex,
                    borderColor: currentTheme.cardBorderHex,
                    color: currentTheme.textPrimary
                  }}
                >
                  Prev Key Moment
                </button>
                <button
                  type="button"
                  disabled={nextKeyMoment === undefined}
                  onClick={() => nextKeyMoment !== undefined && jumpToPly(nextKeyMoment)}
                  className="flex-1 py-1 px-2 rounded-lg font-semibold border disabled:opacity-35 transition whitespace-nowrap"
                  style={{
                    backgroundColor: currentTheme.cardSecondaryHex,
                    borderColor: currentTheme.cardBorderHex,
                    color: currentTheme.accentHex
                  }}
                >
                  Next Key Moment ({keyMomentIndices.length})
                </button>
              </div>
            )}
          </div>

          {/* Clickable 2-Column Move List with Classification Icons */}
          <div
            className="p-4 rounded-xl flex flex-col gap-2"
            style={{
              backgroundColor: currentTheme.cardHex,
              border: `1px solid ${currentTheme.cardBorderHex}`
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: currentTheme.textMutedHex }}>
                Move List &amp; Evaluation Icons
              </h3>
              <span className="text-[11px] font-mono tabular-nums" style={{ color: currentTheme.textMutedHex }}>
                {enrichedMoves.length} ply
              </span>
            </div>
            <div className="max-h-48 overflow-y-auto space-y-0.5 pr-1 font-mono text-xs tabular-nums">
              {Array.from({ length: Math.ceil(enrichedMoves.length / 2) }).map((_, pairIdx) => {
                const wIdx = pairIdx * 2;
                const bIdx = pairIdx * 2 + 1;
                const wMove = enrichedMoves[wIdx];
                const bMove = enrichedMoves[bIdx];
                return (
                  <div
                    key={pairIdx}
                    className="grid grid-cols-12 items-center py-1 px-1.5 rounded"
                    style={{ backgroundColor: pairIdx % 2 === 1 ? currentTheme.surfaceHoverHex : 'transparent' }}
                  >
                    <span className="col-span-2 font-bold" style={{ color: currentTheme.textMutedHex }}>
                      {pairIdx + 1}.
                    </span>
                    <button
                      type="button"
                      onClick={() => jumpToPly(wIdx)}
                      className="col-span-5 flex items-center gap-1.5 text-left font-bold px-1.5 py-0.5 rounded transition"
                      style={{
                        backgroundColor: currentMoveIdx === wIdx ? `${currentTheme.accentHex}25` : 'transparent',
                        color: currentMoveIdx === wIdx ? currentTheme.accentHex : currentTheme.textPrimary
                      }}
                    >
                      {wMove && <MoveClassificationBadge type={wMove.classification} size="xs" />}
                      <span className="truncate">{wMove?.san}</span>
                    </button>
                    {bMove ? (
                      <button
                        type="button"
                        onClick={() => jumpToPly(bIdx)}
                        className="col-span-5 flex items-center gap-1.5 text-left font-bold px-1.5 py-0.5 rounded transition"
                        style={{
                          backgroundColor: currentMoveIdx === bIdx ? `${currentTheme.accentHex}25` : 'transparent',
                          color: currentMoveIdx === bIdx ? currentTheme.accentHex : currentTheme.textSecondary
                        }}
                      >
                        <MoveClassificationBadge type={bMove.classification} size="xs" />
                        <span className="truncate">{bMove.san}</span>
                      </button>
                    ) : (
                      <span className="col-span-5" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Classification Breakdown */}
          <div
            className="p-4 rounded-xl"
            style={{
              backgroundColor: currentTheme.cardHex,
              border: `1px solid ${currentTheme.cardBorderHex}`
            }}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: currentTheme.textMutedHex }}>
                Move Quality Breakdown
              </h3>
              <span className="text-[10px] font-mono uppercase" style={{ color: currentTheme.textMutedHex }}>
                W / B
              </span>
            </div>
            <div className="space-y-1.5 text-xs">
              {CLASSIFICATION_ORDER.map(type => {
                const typeMeta = CLASSIFICATION_META[type];
                const wCount = whiteStats[type] || 0;
                const bCount = blackStats[type] || 0;
                if (wCount === 0 && bCount === 0) return null;

                return (
                  <div
                    key={type}
                    className="flex items-center justify-between py-1.5 px-2.5 rounded-lg"
                    style={{ backgroundColor: currentTheme.cardSecondaryHex }}
                  >
                    <div className="flex items-center gap-2">
                      <MoveClassificationBadge type={type} size="sm" />
                      <span className="font-medium" style={{ color: currentTheme.textPrimary }}>
                        {typeMeta.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono font-bold tabular-nums text-xs">
                      <span style={{ color: currentTheme.textPrimary }}>{wCount}</span>
                      <span style={{ color: currentTheme.cardBorderHex }}>/</span>
                      <span style={{ color: currentTheme.textMutedHex }}>{bCount}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {gameMistakeDrillsCount > 0 && onOpenBlunderBuster && (
              <div className="mt-3 pt-3 border-t" style={{ borderColor: currentTheme.cardBorderHex }}>
                <button
                  type="button"
                  onClick={() => {
                    ensureSrsCardsSyncedFromMatches([{ ...game, analyzedMoves: enrichedMoves }]);
                    onOpenBlunderBuster(game.id);
                  }}
                  data-testid="review-drill-now-desktop"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 transition hover:opacity-90 cursor-pointer"
                  style={{
                    backgroundColor: 'rgba(244,63,94,0.12)',
                    borderColor: 'rgba(244,63,94,0.35)',
                    color: '#fb7185'
                  }}
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {gameMistakeDrillsCount} Mistake {gameMistakeDrillsCount === 1 ? 'Drill' : 'Drills'} Queued
                    </span>
                  </span>
                  <span className="shrink-0 whitespace-nowrap">Drill Mistakes</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
