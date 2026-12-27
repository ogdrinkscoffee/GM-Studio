import React, { useRef } from 'react';
import { PieceColor, GameHistoryItem, CoachId } from '../../types/chess';
import { calculateAccuracyFromMoves, createCustomBotProfile } from '../../engine/chessEngine';
import { isCoachBotId } from '../../engine/coaches';
import { ChessPieceIcon } from '../ChessPieces';
import { EvalBar } from '../EvalBar';
import { MoveClassificationBadge } from '../MoveClassificationBadge';
import { BotRosterModal } from '../BotRosterModal';
import {
  HorizontalMoveTicker,
  MobileActionBar,
  MobileBoardTopBar,
  MobileBottomSheet
} from '../MobileNativeUI';
import {
  ArrowUpDown,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
  GraduationCap,
  Handshake,
  Lightbulb,
  MoreHorizontal,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Undo2,
  X
} from 'lucide-react';
import { PlaySharedViewProps } from './playSharedTypes';
import { useBoardContainerSize } from './useBoardContainerSize';
import { CoachCardSkeleton } from '../ui/Skeleton';
import {
  PlayGroupedSetupPanel,
  PlayResumeMatchBanner,
  VariantPickerRadioModal
} from './PlayStudioParts';

/**
 * Isolated, frozen Mobile Play layout (< 768px).
 * Kept 1:1 verbatim from the finalized phone viewport implementation.
 */
export const PlayMobileView: React.FC<PlaySharedViewProps> = props => {
  const {
    viewRef,
    theme,
    settings,
    onUpdateSettings,
    openMoreSheet,
    mobileSheet,
    setMobileSheet,
    opponentMode,
    isVsAI,
    effectiveBot,
    selectedBot,
    setSelectedBot,
    rawSelectedBotRef,
    selectedBotRef,
    showCharacterModal,
    setShowCharacterModal,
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
    sidePreference,
    setSidePreference,
    playerColor,
    setPlayerColor,
    setIsFlipped,
    effectiveIsFlipped,
    activeTurn,
    timeControlName,
    isTimeless,
    clockRunning,
    clockPaused,
    setClockPaused,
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
    hintsEnabled,
    undosEnabled,
    liveTipsEnabled,
    showThreats,
    hintText,
    inlineCoachVisible,
    inlineCoachMessage,
    setInlineHintDismissed,
    activeCoach,
    coachLesson,
    liveCoachTip,
    loadingCoachDeep,
    threatenedSquares,
    pendingSparringRetry,
    pendingHumanMove,
    setPendingHumanMove,
    confirmPendingHumanMove,
    crazyhousePocket,
    selectedDropPiece,
    setSelectedDropPiece,
    selectedCustomDropPiece,
    setSelectedCustomDropPiece,
    premoveQueue,
    handleCancelPremoves,
    fenInput,
    setFenInput,
    fenStatus,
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
    gameOverResult,
    setGameOverResult,
    onRunGameReview
  } = props;

  const boardStageRef = useRef<HTMLDivElement | null>(null);
  const gridCols = activeCustomConfig?.boardWidth ?? 8;
  const gridRows = activeCustomConfig?.boardHeight ?? 8;
  const hasContextualStrip = Boolean(
    pendingHumanMove ||
      pendingSparringRetry ||
      (selectedVariant === 'crazyhouse' && !isCustomMode && !gameOverResult && reviewPly === null) ||
      Boolean(
        isCustomMode &&
          customState?.config.rules.allowDrops &&
          customState.pockets &&
          !gameOverResult &&
          reviewPly === null
      ) ||
      (premoveQueue.length > 0 && isVsAI) ||
      inlineCoachVisible ||
      (hintText && hintsEnabled)
  );
  // Two 48px plates + 4px gaps + 2px top padding + optional 48px contextual strip (+4px gap)
  const { boardWidthPx: mobileBoardWidthPx } = useBoardContainerSize({
    containerRef: boardStageRef,
    gridCols,
    gridRows,
    evalHidden: true,
    platesAndGapsHeightPx: hasContextualStrip ? 162 : 110,
    boardSizeSetting: settings.boardSize,
    hideBoardPlating: props.hideBoardPlating,
    horizontalPaddingPx: 0,
    enabled: true
  });

  const activePlyNum = (reviewPly ?? analyzedMoves.length) - 1;
  const hasCoachAlert = Boolean(
    pendingSparringRetry ||
      (liveTipsEnabled && liveEvalAllowed && liveCoachTip) ||
      (opponentMode === 'coach' && coachLesson)
  );

  return (
    <div
      ref={viewRef}
      className="h-[100dvh] flex flex-col justify-between overflow-hidden select-none"
      style={{ color: theme.textPrimary }}
    >
      <MobileBoardTopBar
        backIcon="menu"
        backAriaLabel="Open navigation & tools"
        onBack={openMoreSheet}
        onTitleClick={() => setMobileSheet('setup')}
        title={
          <>
            <span className="truncate">
              {opponentMode === 'local_2p' ? 'Pass & Play' : effectiveBot.name}
            </span>
            {isVsAI && (
              <span
                className="font-mono text-[11px] font-bold shrink-0"
                style={{ color: effectiveBot.accentHex || theme.accentHex }}
              >
                {effectiveBot.elo}
              </span>
            )}
          </>
        }
        subtitle={`${timeControlName.replace(/(\d+)\+(\d+)/g, '$1 + $2')}${
          detectedOpening ? ` · ${detectedOpening.eco} ${detectedOpening.name}` : ` · ${activeTitle}`
        }`}
        rightContent={
          <>
            <button
              type="button"
              onClick={() => setMobileSheet(s => (s === 'setup' ? 'none' : 'setup'))}
              aria-label="Open Match Setup"
              className="w-11 h-11 rounded-xl flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
              style={{ color: mobileSheet === 'setup' ? theme.accentHex : theme.textSecondary }}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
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
              }}
              aria-label="New Game"
              className="w-11 h-11 rounded-xl flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
              style={{ color: theme.accentHex }}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMobileSheet(s => (s === 'match' ? 'none' : 'match'))}
              aria-label="Match Controls"
              className="w-11 h-11 rounded-xl flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
              style={{ color: mobileSheet === 'match' ? theme.accentHex : theme.textSecondary }}
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
          </>
        }
      />

      {/* Horizontal Evaluation Bar (above top/black bar when enabled) */}
      {!evalHidden && (
        <div className="w-full px-2 pt-1 pb-0.5 shrink-0">
          <EvalBar
            scoreCp={displayedEvalScore}
            isFlipped={effectiveIsFlipped}
            isEvaluating={isEvaluating}
            engineDepth={displayedEvalDepth}
            gameOverResult={displayedGameOverResult}
            position={settings.evalBarPosition}
            horizontal
          />
        </div>
      )}

      <PlayResumeMatchBanner shared={props} compact />

      {/* Horizontal SAN Move Ribbon above Opponent Strip (Lichess mobileV2 ergonomics) */}
      <HorizontalMoveTicker
        moves={tickerMoves}
        activePlyIndex={activePlyNum}
        emptyLabel={isCustomMode ? `${activeTitle} · 1. —` : `${activeTitle} · 1. —`}
        onSelectPly={ply => setReviewPly(ply + 1 >= analyzedMoves.length ? null : ply + 1)}
        onPrev={() => setReviewPly(Math.max(0, (reviewPly ?? analyzedMoves.length) - 1))}
        onNext={() => {
          const next = Math.min(analyzedMoves.length, (reviewPly ?? analyzedMoves.length) + 1);
          setReviewPly(next >= analyzedMoves.length ? null : next);
        }}
        canPrev={(reviewPly ?? analyzedMoves.length) > 0}
        canNext={reviewPly !== null && reviewPly < analyzedMoves.length}
        onOpenMoveList={() => setMobileSheet('moves')}
      />

      {/* Board Stage */}
      <div
        ref={boardStageRef}
        className="flex-1 min-h-0 flex flex-col justify-center py-0.5 gap-1 overflow-hidden"
      >
        {renderOpponentPlate(true)}

        <div className="w-full flex items-center justify-center shrink-0">
          {renderBoardElement(true, phoneLockedBoardOffsetPx, mobileBoardWidthPx)}
        </div>

        {renderPlayerPlate(true)}

        {/* Contextual 1-Line Strip (Move Confirmation / Sparring Retry / Crazyhouse Pocket / Premove / Inline Coach Hint) */}
        {pendingHumanMove ? (
          <div
            data-testid="mobile-confirm-move-bar"
            className="mx-2 px-2.5 py-1 rounded-xl border flex items-center justify-between gap-2 text-xs shrink-0 min-h-[48px]"
            style={{
              backgroundColor: 'rgba(245, 158, 11, 0.14)',
              borderColor: 'rgba(245, 158, 11, 0.55)'
            }}
          >
            <span className="truncate font-semibold">
              Confirm move: <strong className="font-mono">{pendingHumanMove.san}</strong>
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setPendingHumanMove(null)}
                className="min-h-[44px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1"
                style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }}
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
              <button
                type="button"
                onClick={confirmPendingHumanMove}
                className="min-h-[44px] px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                <Check className="w-3.5 h-3.5" />
                <span>Confirm</span>
              </button>
            </div>
          </div>
        ) : pendingSparringRetry ? (
          <div
            className="mx-2 px-2.5 py-1 rounded-xl border flex items-center justify-between gap-2 text-xs shrink-0 min-h-[48px]"
            style={{
              backgroundColor: 'rgba(230, 145, 44, 0.14)',
              borderColor: 'rgba(230, 145, 44, 0.5)'
            }}
          >
            <span className="truncate font-semibold">
              Mistake: <strong className="font-mono">{pendingSparringRetry.playedSan}</strong>
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleSparringRetryMove}
                className="min-h-[44px] px-3 rounded-lg text-[11px] font-bold"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                Retry
              </button>
              <button
                type="button"
                onClick={handleSparringPlayOn}
                className="min-h-[44px] px-3 rounded-lg border text-[11px] font-semibold"
                style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
              >
                Play On
              </button>
            </div>
          </div>
        ) : selectedVariant === 'crazyhouse' && !isCustomMode && !gameOverResult && reviewPly === null ? (
          <div
            className="mx-2 px-2.5 py-1 rounded-xl border flex items-center justify-between gap-2 text-xs shrink-0 min-h-[48px] overflow-x-auto scrollbar-none"
            style={{
              backgroundColor: theme.cardHex,
              borderColor: selectedDropPiece ? theme.accentHex : theme.cardBorderHex
            }}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider shrink-0" style={{ color: theme.textMutedHex }}>
              {selectedDropPiece ? `Drop ${selectedDropPiece.toUpperCase()}` : 'Pocket'}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {(['q', 'r', 'b', 'n', 'p'] as const).map(pt => {
                const turnColor = chess.turn();
                const canDropSide = opponentMode === 'local_2p' || turnColor === playerColor;
                const count = crazyhousePocket[turnColor].filter(p => p === pt).length;
                if (count === 0) return null;
                const isSel = selectedDropPiece === pt;
                return (
                  <button
                    key={pt}
                    type="button"
                    disabled={!canDropSide || isEvaluating}
                    onClick={() => setSelectedDropPiece(isSel ? null : pt)}
                    className="min-h-[44px] flex items-center gap-0.5 px-2 rounded border font-mono text-[11px] font-bold"
                    style={{
                      backgroundColor: isSel ? `${theme.accentHex}25` : theme.cardSecondaryHex,
                      borderColor: isSel ? theme.accentHex : theme.cardBorderHex
                    }}
                  >
                    <span className="w-4 h-4">
                      <ChessPieceIcon type={pt} color={turnColor} set={settings.pieceSet} />
                    </span>
                    <span>×{count}</span>
                  </button>
                );
              })}
              {crazyhousePocket[chess.turn()].length === 0 && (
                <span className="text-[10px]" style={{ color: theme.textMutedHex }}>
                  Empty
                </span>
              )}
            </div>
          </div>
        ) : isCustomMode && customState?.config.rules.allowDrops && customState.pockets && !gameOverResult && reviewPly === null ? (
          <div
            className="mx-2 px-2.5 py-1 rounded-xl border flex items-center justify-between gap-2 text-xs shrink-0 min-h-[48px] overflow-x-auto scrollbar-none"
            style={{
              backgroundColor: theme.cardHex,
              borderColor: selectedCustomDropPiece ? theme.accentHex : theme.cardBorderHex
            }}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider shrink-0" style={{ color: theme.textMutedHex }}>
              {selectedCustomDropPiece ? `Drop ${selectedCustomDropPiece.toUpperCase()}` : 'Reserve'}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {(() => {
                const turnColor = customState.turn;
                const canDropSide = opponentMode === 'local_2p' || turnColor === playerColor;
                const list = customState.pockets[turnColor] || [];
                const counts = new Map<string, number>();
                for (const pt of list) counts.set(pt, (counts.get(pt) || 0) + 1);
                if (counts.size === 0) {
                  return (
                    <span className="text-[10px]" style={{ color: theme.textMutedHex }}>
                      Empty
                    </span>
                  );
                }
                return Array.from(counts.entries()).map(([pt, count]) => {
                  const pieceCode = pt as NonNullable<typeof selectedCustomDropPiece>;
                  const isSel = selectedCustomDropPiece === pieceCode;
                  return (
                    <button
                      key={pt}
                      type="button"
                      disabled={!canDropSide || isEvaluating}
                      onClick={() => setSelectedCustomDropPiece(isSel ? null : pieceCode)}
                      className="min-h-[44px] flex items-center gap-0.5 px-2 rounded border font-mono text-[11px] font-bold"
                      style={{
                        backgroundColor: isSel ? `${theme.accentHex}25` : theme.cardSecondaryHex,
                        borderColor: isSel ? theme.accentHex : theme.cardBorderHex
                      }}
                    >
                      <span className="w-4 h-4">
                        <ChessPieceIcon type={pieceCode} color={turnColor} set={settings.pieceSet} />
                      </span>
                      <span>×{count}</span>
                    </button>
                  );
                });
              })()}
            </div>
          </div>
        ) : premoveQueue.length > 0 && isVsAI ? (
          <div
            className="mx-2 px-2.5 py-1 rounded-xl border flex items-center justify-between gap-2 text-xs shrink-0 min-h-[48px]"
            style={{
              backgroundColor: 'rgba(244, 63, 94, 0.14)',
              borderColor: 'rgba(244, 63, 94, 0.45)'
            }}
          >
            <span className="truncate font-mono text-[11px]">
              {premoveQueue.length} premove{premoveQueue.length > 1 ? 's' : ''}:{' '}
              {premoveQueue.map(p => `${p.from}→${p.to}`).join(' ')}
            </span>
            <button
              type="button"
              onClick={handleCancelPremoves}
              className="min-h-[44px] px-3 rounded bg-rose-500/20 text-rose-300 text-[11px] font-bold shrink-0"
            >
              Clear
            </button>
          </div>
        ) : inlineCoachVisible ? (
          <div
            data-testid="mobile-inline-coach-strip"
            className="mx-2 px-2.5 py-1 rounded-xl border flex items-center justify-between gap-2 text-[11px] font-medium shrink-0 min-h-[48px]"
            style={{
              backgroundColor: `${theme.accentHex}12`,
              borderColor: `${theme.accentHex}45`
            }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <GraduationCap className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} />
              <div className="min-w-0">
                <div className="truncate leading-tight">{inlineCoachMessage}</div>
                <div className="text-[9px] leading-tight opacity-75" style={{ color: theme.textMutedHex }}>
                  AI Coach · Live nudge
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {hintsEnabled && (
                <button
                  type="button"
                  onClick={handleGetHint}
                  className="min-h-[44px] px-2.5 rounded-lg text-[11px] font-bold"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  Nudge
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss coach hint"
                onClick={() => setInlineHintDismissed(true)}
                className="w-11 h-11 rounded-lg flex items-center justify-center opacity-75 hover:opacity-100"
                style={{ color: theme.textSecondary }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : hintText && hintsEnabled ? (
          <div
            className="mx-2 px-2.5 py-1 rounded-xl border flex items-center gap-2 text-[11px] font-medium truncate shrink-0 min-h-[44px]"
            style={{
              backgroundColor: `${theme.accentHex}14`,
              borderColor: `${theme.accentHex}45`
            }}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentHex }} />
            <span className="truncate">{hintText}</span>
          </div>
        ) : null}
      </div>

      {/* Material 3 Borderless 4-Icon In-Game Action Bar (Hint | Coach / Review | < Prev | > Next) */}
      <MobileActionBar
        compactIconsOnly
        items={[
          {
            id: 'hint',
            label: 'Hint',
            icon: <Sparkles className="w-5 h-5" />,
            disabled: !hintsEnabled || !!gameOverResult,
            tone: 'accent',
            onClick: handleGetHint
          },
          {
            id: 'coach',
            label: gameOverResult ? 'Review' : 'Coach',
            icon: <GraduationCap className="w-5 h-5" />,
            active: mobileSheet === 'coach',
            badgeDot: hasCoachAlert,
            onClick: () => {
              if (gameOverResult) {
                const accW = calculateAccuracyFromMoves(analyzedMoves, 'w');
                const accB = calculateAccuracyFromMoves(analyzedMoves, 'b');
                const pgnText = isCustomMode
                  ? buildMoveTextFromList(analyzedMoves)
                  : chess.history().length === analyzedMoves.length
                  ? chess.pgn()
                  : buildMoveTextFromList(analyzedMoves);
                const lastGame: GameHistoryItem = {
                  id: `game-${Date.now()}`,
                  date: new Date().toISOString().split('T')[0],
                  variant: selectedVariant,
                  playerColor,
                  opponentName:
                    opponentMode === 'local_2p'
                      ? 'Pass & Play (Local 2P)'
                      : opponentMode === 'coach'
                      ? `${selectedBot.name} (Coach)`
                      : selectedBot.name,
                  opponentElo: opponentMode === 'local_2p' ? 0 : selectedBot.elo,
                  timeControl: timeControlName,
                  result: gameOverResult.result,
                  reason: gameOverResult.reason as GameHistoryItem['reason'],
                  movesCount: analyzedMoves.length,
                  pgn: pgnText,
                  startFen: !isCustomMode ? startFenForReplay : undefined,
                  startCustomConfig: isCustomMode && activeCustomConfig ? activeCustomConfig : undefined,
                  accuracyWhite: accW,
                  accuracyBlack: accB,
                  playerAccuracy: playerColor === 'w' ? accW : accB,
                  blundersCount: analyzedMoves.filter(m => m.classification === 'blunder').length,
                  analyzedMoves
                };
                setGameOverResult(null);
                onRunGameReview(lastGame);
                return;
              }
              setMobileSheet(s => (s === 'coach' ? 'none' : 'coach'));
            }
          },
          {
            id: 'prev',
            label: 'Prev',
            icon: <ChevronLeft className="w-5 h-5" />,
            disabled: (reviewPly ?? analyzedMoves.length) <= 0,
            onClick: () => setReviewPly(Math.max(0, (reviewPly ?? analyzedMoves.length) - 1))
          },
          {
            id: 'next',
            label: 'Next',
            icon: <ChevronRight className="w-5 h-5" />,
            disabled: reviewPly === null || reviewPly >= analyzedMoves.length,
            onClick: () => {
              const next = Math.min(analyzedMoves.length, (reviewPly ?? analyzedMoves.length) + 1);
              setReviewPly(next >= analyzedMoves.length ? null : next);
            }
          }
        ]}
      />

      {/* Sheet 1: Lichess-Style Grouped Play Setup */}
      <MobileBottomSheet
        open={mobileSheet === 'setup'}
        onClose={() => setMobileSheet('none')}
        title="Play Setup"
        subtitle={`${effectiveBot.name} (${effectiveBot.elo}) · ${timeControlName.replace(/(\d+)\+(\d+)/g, '$1 + $2')}`}
      >
        <PlayGroupedSetupPanel
          shared={props}
          onDone={() => setMobileSheet('none')}
        />
      </MobileBottomSheet>

      {/* Sheet 2: Full Move List & PGN/FEN Tools */}
      <MobileBottomSheet
        open={mobileSheet === 'moves'}
        onClose={() => setMobileSheet('none')}
        title={`Moves (${analyzedMoves.length})`}
        subtitle={
          liveEvalAllowed && liveAccWhite !== null
            ? `Accuracy · White ${liveAccWhite}%${liveAccBlack !== null ? ` · Black ${liveAccBlack}%` : ''}`
            : activeTitle
        }
        headerRight={
          <button
            type="button"
            onClick={handleCopyPgn}
            disabled={analyzedMoves.length === 0}
            className="px-2.5 py-1.5 rounded-lg border text-xs font-bold disabled:opacity-40"
            style={{
              backgroundColor: theme.cardSecondaryHex,
              borderColor: theme.cardBorderHex,
              color: theme.accentHex
            }}
          >
            {copiedPgn ? 'Copied' : 'Copy PGN'}
          </button>
        }
      >
        <div className="space-y-3 font-mono text-xs tabular-nums">
          {analyzedMoves.length === 0 ? (
            <div className="py-8 text-center font-sans" style={{ color: theme.textMutedHex }}>
              No moves played yet.
            </div>
          ) : (
            <div className="space-y-0.5">
              {Array.from({ length: Math.ceil(analyzedMoves.length / 2) }).map((_, movePairIdx) => {
                const whiteIdx = movePairIdx * 2;
                const blackIdx = movePairIdx * 2 + 1;
                const whiteMove = analyzedMoves[whiteIdx];
                const blackMove = analyzedMoves[blackIdx];
                const activePly = reviewPly ?? analyzedMoves.length;
                return (
                  <div
                    key={movePairIdx}
                    className="flex items-center py-1 px-2 rounded-lg"
                    style={{ backgroundColor: movePairIdx % 2 === 1 ? theme.surfaceHoverHex : 'transparent' }}
                  >
                    <span className="w-8 font-bold" style={{ color: theme.textMutedHex }}>
                      {movePairIdx + 1}.
                    </span>
                    <button
                      type="button"
                      disabled={!whiteMove}
                      onClick={() => {
                        setReviewPly(whiteIdx + 1 >= analyzedMoves.length ? null : whiteIdx + 1);
                        setMobileSheet('none');
                      }}
                      className="flex-1 min-h-[36px] text-left font-bold px-2 rounded inline-flex items-center gap-1.5"
                      style={{
                        backgroundColor: activePly === whiteIdx + 1 ? `${theme.accentHex}25` : 'transparent',
                        color: activePly === whiteIdx + 1 ? theme.accentHex : theme.textPrimary
                      }}
                    >
                      {liveEvalAllowed && whiteMove && !whiteMove.pending && (
                        <MoveClassificationBadge type={whiteMove.classification} size="xs" />
                      )}
                      <span>{whiteMove?.san}</span>
                    </button>
                    {blackMove && (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewPly(blackIdx + 1 >= analyzedMoves.length ? null : blackIdx + 1);
                          setMobileSheet('none');
                        }}
                        className="flex-1 min-h-[36px] text-left font-bold px-2 rounded inline-flex items-center gap-1.5"
                        style={{
                          backgroundColor: activePly === blackIdx + 1 ? `${theme.accentHex}25` : 'transparent',
                          color: activePly === blackIdx + 1 ? theme.accentHex : theme.textSecondary
                        }}
                      >
                        {liveEvalAllowed && !blackMove.pending && (
                          <MoveClassificationBadge type={blackMove.classification} size="xs" />
                        )}
                        <span>{blackMove?.san}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {!isCustomMode && (
            <form
              onSubmit={handleLoadFen}
              className="p-2.5 rounded-xl border flex flex-col gap-2 font-sans"
              style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
            >
              <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                FEN Position
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={fenInput}
                  onChange={e => setFenInput(e.target.value)}
                  placeholder={chess.fen()}
                  className="flex-1 min-w-0 px-2.5 py-2 rounded-lg border font-mono text-[11px]"
                  style={{
                    backgroundColor: theme.cardHex,
                    borderColor: theme.cardBorderHex,
                    color: theme.textPrimary
                  }}
                />
                <button
                  type="button"
                  onClick={handleCopyFen}
                  className="min-h-[38px] px-2.5 rounded-lg border text-xs font-bold"
                  style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
                >
                  {copiedFen ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="submit"
                  className="min-h-[38px] px-3 rounded-lg text-xs font-bold"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  Load
                </button>
              </div>
              {fenStatus && <div className="text-[11px] font-semibold">{fenStatus}</div>}
            </form>
          )}
        </div>
      </MobileBottomSheet>

      {/* Sheet 3: Coach, Live Sparring & Rules */}
      <MobileBottomSheet
        open={mobileSheet === 'coach'}
        onClose={() => setMobileSheet('none')}
        title={opponentMode === 'coach' ? `Coach ${activeCoach.name}` : 'Coach & Insights'}
        subtitle={activeTitle}
      >
        <div className="space-y-3 text-xs">
          {opponentMode === 'coach' && !isCustomMode && (
            <div
              className="p-3.5 rounded-xl border space-y-2"
              style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
            >
              {!coachLesson ? (
                <>
                  <p className="font-semibold">{activeCoach.voiceGreeting}</p>
                  <p style={{ color: theme.textMutedHex }}>
                    {activeCoach.archetypeLabel} · {activeCoach.openingPreference}
                  </p>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MoveClassificationBadge type={coachLesson.classification} size="sm" showLabel />
                      <span className="font-mono font-bold">{coachLesson.san}</span>
                    </div>
                    <span className="font-mono" style={{ color: theme.textMutedHex }}>
                      Best: {coachLesson.bestMoveSan}
                    </span>
                  </div>
                  <p className="leading-relaxed">{coachLesson.commentary}</p>
                  {coachLesson.pvSan.length > 0 && (
                    <div className="font-mono text-[11px]" style={{ color: theme.textSecondary }}>
                      Line: {coachLesson.pvSan.join(' ')}
                    </div>
                  )}
                  {loadingCoachDeep && !coachLesson.aiDeepNote && (
                    <CoachCardSkeleton lines={2} label="Generating coach explanation" />
                  )}
                  <button
                    type="button"
                    onClick={handleAskCoachDeepLive}
                    disabled={loadingCoachDeep}
                    aria-busy={loadingCoachDeep || undefined}
                    className="min-h-[44px] px-3 rounded-xl border font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-55"
                    style={{
                      backgroundColor: theme.cardHex,
                      borderColor: `${theme.accentHex}55`,
                      color: theme.accentHex
                    }}
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>Ask Coach Why</span>
                  </button>
                  <p className="text-[10px]" style={{ color: theme.textMutedHex }}>
                    {coachLesson.aiDeepNote?.source === 'gemini'
                      ? 'AI-generated coaching (Gemini) · Grounded in Stockfish evaluation'
                      : 'Automated coaching & engine heuristics'}
                  </p>
                </>
              )}
            </div>
          )}

          {liveCoachTip && (
            <div
              className="p-3.5 rounded-xl border space-y-1"
              style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
            >
              <div className="font-bold flex items-center gap-1.5">
                <Lightbulb className="w-4 h-4 text-amber-400" />
                <span>{liveCoachTip.title}</span>
              </div>
              <p style={{ color: theme.textSecondary }}>{liveCoachTip.body}</p>
            </div>
          )}

          {threatenedSquares.length > 0 && showThreats && (
            <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs">
              Under attack: <strong className="font-mono">{threatenedSquares.join(', ')}</strong>
            </div>
          )}

          {(selectedVariant !== 'standard' || activeCustomConfig) && (
            <div
              className="p-3.5 rounded-xl border space-y-1.5"
              style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
            >
              <div className="font-bold">{activeTitle} Rules</div>
              {activeCustomConfig ? (
                <p style={{ color: theme.textSecondary }}>{activeCustomConfig.description}</p>
              ) : (
                <ul className="space-y-1" style={{ color: theme.textSecondary }}>
                  {variantDef.specialRules.map((r, i) => (
                    <li key={i}>· {r}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {!liveCoachTip && opponentMode !== 'coach' && selectedVariant === 'standard' && !activeCustomConfig && (
            <p className="py-4 text-center" style={{ color: theme.textMutedHex }}>
              Play moves or enable Live Sparring in Setup for real-time coaching feedback.
            </p>
          )}
        </div>
      </MobileBottomSheet>

      {/* Sheet 4: Match Actions (Undo, Flip, Pause, Draw, Resign, New Game) */}
      <MobileBottomSheet
        open={mobileSheet === 'match'}
        onClose={() => setMobileSheet('none')}
        title="Match Controls"
        subtitle={activeTitle}
      >
        <div className="grid grid-cols-5 gap-1.5 text-xs">
          <button
            type="button"
            disabled={!undosEnabled || !!gameOverResult || analyzedMoves.length === 0 || isEvaluating}
            onClick={() => {
              setMobileSheet('none');
              handleTakeback();
            }}
            className="min-h-[48px] px-1 rounded-xl flex flex-col items-center justify-center gap-1 font-bold disabled:opacity-40 cursor-pointer"
            style={{ backgroundColor: theme.cardHex, color: theme.textPrimary }}
          >
            <Undo2 className="w-4 h-4" style={{ color: theme.textSecondary }} />
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsFlipped(f => !f);
              setMobileSheet('none');
            }}
            className="min-h-[48px] px-1 rounded-xl flex flex-col items-center justify-center gap-1 font-bold cursor-pointer"
            style={{ backgroundColor: theme.cardHex, color: theme.textPrimary }}
          >
            <ArrowUpDown className="w-4 h-4" style={{ color: theme.accentHex }} />
            <span>Flip</span>
          </button>

          <button
            type="button"
            disabled={isTimeless || !clockRunning || !!gameOverResult}
            onClick={() => {
              setClockPaused(p => !p);
              setMobileSheet('none');
            }}
            className="min-h-[48px] px-1 rounded-xl flex flex-col items-center justify-center gap-1 font-bold disabled:opacity-40 cursor-pointer"
            style={{ backgroundColor: theme.cardHex, color: clockPaused ? theme.accentHex : theme.textPrimary }}
          >
            {clockPaused ? <Play className="w-4 h-4" style={{ color: theme.accentHex }} /> : <Pause className="w-4 h-4" />}
            <span>{clockPaused ? 'Resume' : 'Pause'}</span>
          </button>

          <button
            type="button"
            disabled={!!gameOverResult}
            onClick={handleRequestDraw}
            className="min-h-[48px] px-1 rounded-xl bg-amber-500/10 text-amber-400 flex flex-col items-center justify-center gap-1 font-bold disabled:opacity-40 cursor-pointer"
            title="Request Draw"
          >
            <Handshake className="w-4 h-4" />
            <span>Draw</span>
          </button>

          <button
            type="button"
            disabled={!!gameOverResult}
            onClick={() => {
              setMobileSheet('none');
              finishGame(
                (opponentMode === 'local_2p' ? activeTurn : playerColor) === 'w' ? '0-1' : '1-0',
                'resignation'
              );
            }}
            className="min-h-[48px] px-1 rounded-xl bg-rose-500/10 text-rose-400 flex flex-col items-center justify-center gap-1 font-bold disabled:opacity-40 cursor-pointer"
          >
            <Flag className="w-4 h-4" />
            <span>Resign</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileSheet('none');
              startNewGame(selectedVariant, activeCustomConfig, playerColor);
            }}
            className="min-h-[48px] px-3 rounded-xl col-span-5 flex items-center justify-center gap-2 font-bold cursor-pointer mt-1"
            style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
          >
            <RotateCcw className="w-4 h-4" />
            <span>Start Fresh Game</span>
          </button>
        </div>
      </MobileBottomSheet>

      {/* Modals still active in phone mode */}
      {gameOverResult && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className="border rounded-2xl max-w-md w-full p-5 shadow-2xl text-center flex flex-col items-center gap-3.5 animate-modal-reveal"
            style={{
              backgroundColor: theme.cardHex,
              borderColor: theme.cardBorderHex,
              color: theme.textPrimary
            }}
          >
            <div
              className="w-12 h-12 rounded-xl border flex items-center justify-center"
              style={{
                backgroundColor: `${theme.accentHex}18`,
                borderColor: `${theme.accentHex}40`,
                color: theme.accentHex
              }}
            >
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-display text-xl font-extrabold">
                {gameOverResult.result === '1-0'
                  ? opponentMode === 'local_2p'
                    ? 'Player 1 (White) Won'
                    : playerColor === 'w'
                    ? 'Victory'
                    : 'White Won'
                  : gameOverResult.result === '0-1'
                  ? opponentMode === 'local_2p'
                    ? 'Player 2 (Black) Won'
                    : playerColor === 'b'
                    ? 'Victory'
                    : 'Black Won'
                  : 'Drawn Match'}
              </h3>
              <p className="text-xs mt-1 capitalize" style={{ color: theme.textSecondary }}>
                {gameOverResult.reason} · {analyzedMoves.length} moves played
              </p>
            </div>
            <div className="w-full flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const accW = calculateAccuracyFromMoves(analyzedMoves, 'w');
                  const accB = calculateAccuracyFromMoves(analyzedMoves, 'b');
                  const pgnText = isCustomMode
                    ? buildMoveTextFromList(analyzedMoves)
                    : chess.history().length === analyzedMoves.length
                    ? chess.pgn()
                    : buildMoveTextFromList(analyzedMoves);
                  const lastGame: GameHistoryItem = {
                    id: `game-${Date.now()}`,
                    date: new Date().toISOString().split('T')[0],
                    variant: selectedVariant,
                    playerColor,
                    opponentName:
                      opponentMode === 'local_2p'
                        ? 'Pass & Play (Local 2P)'
                        : opponentMode === 'coach'
                        ? `${selectedBot.name} (Coach)`
                        : selectedBot.name,
                    opponentElo: opponentMode === 'local_2p' ? 0 : selectedBot.elo,
                    timeControl: timeControlName,
                    result: gameOverResult.result,
                    reason: gameOverResult.reason as GameHistoryItem['reason'],
                    movesCount: analyzedMoves.length,
                    pgn: pgnText,
                    startFen: !isCustomMode ? startFenForReplay : undefined,
                    startCustomConfig: isCustomMode && activeCustomConfig ? activeCustomConfig : undefined,
                    accuracyWhite: accW,
                    accuracyBlack: accB,
                    playerAccuracy: playerColor === 'w' ? accW : accB,
                    blundersCount: analyzedMoves.filter(m => m.classification === 'blunder').length,
                    analyzedMoves
                  };
                  setGameOverResult(null);
                  onRunGameReview(lastGame);
                }}
                className="w-full min-h-[44px] py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                <Sparkles className="w-4 h-4" />
                <span>Open Post-Game Analysis</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => startNewGame(selectedVariant, activeCustomConfig)}
                  className="min-h-[44px] py-2.5 rounded-xl border font-semibold text-xs"
                  style={{
                    backgroundColor: theme.cardSecondaryHex,
                    borderColor: theme.cardBorderHex,
                    color: theme.textPrimary
                  }}
                >
                  Play Again
                </button>
                {opponentMode !== 'local_2p' ? (
                  <button
                    type="button"
                    onClick={() => {
                      const swapped: PieceColor = playerColor === 'w' ? 'b' : 'w';
                      setSidePreference(swapped);
                      setPlayerColor(swapped);
                      setIsFlipped(swapped === 'b');
                      startNewGame(selectedVariant, activeCustomConfig, swapped);
                    }}
                    className="min-h-[44px] py-2.5 rounded-xl border font-semibold text-xs flex items-center justify-center gap-1"
                    style={{
                      backgroundColor: theme.cardSecondaryHex,
                      borderColor: theme.cardBorderHex,
                      color: theme.textPrimary
                    }}
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                    <span>Swap Colors</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setGameOverResult(null)}
                    className="min-h-[44px] py-2.5 rounded-xl border font-semibold text-xs"
                    style={{
                      backgroundColor: theme.cardSecondaryHex,
                      borderColor: theme.cardBorderHex
                    }}
                  >
                    Inspect Board
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <BotRosterModal
        isOpen={showCharacterModal && isVsAI}
        selectedBot={effectiveBot}
        customEloInput={customEloInput}
        sidePreference={sidePreference}
        adaptiveResolution={adaptiveResolution}
        adaptivePosture={adaptivePosture}
        playerRapidElo={playerRapidElo}
        recentGames={recentGames}
        defeatedBotIds={defeatedBotIds}
        onChangeCustomElo={elo => {
          setCustomEloInput(elo);
          if (selectedBot.isCustom) {
            const customBot = createCustomBotProfile(elo);
            rawSelectedBotRef.current = customBot;
            selectedBotRef.current = customBot;
            setSelectedBot(customBot);
          }
        }}
        onChangeAdaptivePosture={posture => {
          adaptivePostureRef.current = posture;
          setAdaptivePosture(posture);
        }}
        onSelectAndPlay={(chosenBot, chosenSide) => {
          rawSelectedBotRef.current = chosenBot;
          selectedBotRef.current = chosenBot;
          setSelectedBot(chosenBot);
          setShowCustomElo(Boolean(chosenBot.isCustom));
          if (isCoachBotId(chosenBot.id) && onUpdateSettings && chosenBot.id !== settings.activeCoachId) {
            onUpdateSettings({ ...settings, activeCoachId: chosenBot.id as CoachId });
          }
          setSidePreference(chosenSide);
          const resolved: PieceColor =
            chosenSide === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : chosenSide;
          setPlayerColor(resolved);
          setIsFlipped(opponentMode !== 'local_2p' && resolved === 'b');
          setShowCharacterModal(false);
          startNewGame(selectedVariant, activeCustomConfig, resolved, openingId, opponentMode);
        }}
        onClose={() => setShowCharacterModal(false)}
      />

      <VariantPickerRadioModal
        isOpen={props.showVariantModal}
        selectedVariant={selectedVariant}
        onSelectVariant={variantId => {
          props.setShowVariantModal(false);
          const resolved: PieceColor =
            isVsAI && sidePreference === 'random'
              ? Math.random() < 0.5
                ? 'w'
                : 'b'
              : playerColor;
          startNewGame(variantId, undefined, resolved, 'default', opponentMode);
        }}
        onClose={() => props.setShowVariantModal(false)}
        theme={theme}
      />
    </div>
  );
};
