import React, { useRef } from 'react';
import { EvalBar } from '../EvalBar';
import { PlaySharedViewProps } from './playSharedTypes';
import { useBoardContainerSize } from './useBoardContainerSize';
import {
  PlayActionToolbar,
  PlayCoachRulesPanel,
  PlayContextualBoardBanners,
  PlayCustomCalibrationBars,
  PlayFenPgnFooter,
  PlayMatchHeaderBar,
  PlayModals,
  PlayMovesLedgerBody,
  PlayResumeMatchBanner,
  PlaySparringRetryCard
} from './PlayStudioParts';

/**
 * Isolated PC Desktop Play layout (>= 1200px).
 * Zero-scroll 100dvh two-column studio arena:
 *  - Left/Center Board Column: Match Setup header, Top Player bar + Vertical EvalBar + 8px-snapped Square Board + Bottom Player bar (all flush-aligned, zero dead gaps)
 *  - Right Studio Rail (360px–392px, full height): Action Toolbar -> Moves / Coach & Rules tabs -> Scrollable Body -> Anchored FEN / Copy PGN Footer
 */
export const PlayDesktopView: React.FC<PlaySharedViewProps> = props => {
  const {
    viewRef,
    theme,
    settings,
    hideBoardPlating,
    rightTab,
    setRightTab,
    opponentMode,
    activeCoach,
    coachLesson,
    sparringMode,
    liveTipsEnabled,
    liveEvalAllowed,
    liveCoachTip,
    pendingSparringRetry,
    activeCustomConfig,
    selectedVariant,
    isCustomMode,
    customState,
    gameOverResult,
    reviewPly,
    premoveQueue,
    isVsAI,
    pendingHumanMove,
    inlineCoachVisible,
    evalHidden,
    displayedEvalScore,
    displayedEvalDepth,
    displayedGameOverResult,
    effectiveIsFlipped,
    isEvaluating,
    analyzedMoves,
    liveAccWhite,
    liveAccBlack,
    renderOpponentPlate,
    renderPlayerPlate,
    renderBoardElement
  } = props;

  const boardStageRef = useRef<HTMLDivElement | null>(null);

  const gridCols = activeCustomConfig?.boardWidth ?? 8;
  const gridRows = activeCustomConfig?.boardHeight ?? 8;
  const hasSecondaryBanner = Boolean(
    pendingHumanMove ||
      (selectedVariant === 'crazyhouse' && !isCustomMode && !gameOverResult && reviewPly === null) ||
      Boolean(isCustomMode && customState?.config.rules.allowDrops && customState.pockets && !gameOverResult && reviewPly === null) ||
      Boolean(settings.notationInput) ||
      inlineCoachVisible ||
      (premoveQueue.length > 0 && isVsAI)
  );

  const { boardWidthPx, totalClusterWidthPx } = useBoardContainerSize({
    containerRef: boardStageRef,
    gridCols,
    gridRows,
    evalHidden,
    evalBarWidthPx: 32,
    evalGapPx: 12,
    platesAndGapsHeightPx: hasSecondaryBanner ? 172 : 114,
    boardSizeSetting: settings.boardSize,
    hideBoardPlating,
    enabled: true
  });

  const hasCoachAlert = Boolean(
    pendingSparringRetry ||
      (liveTipsEnabled && liveEvalAllowed && liveCoachTip) ||
      (opponentMode === 'coach' && coachLesson)
  );

  return (
    <div
      ref={viewRef}
      className="gm-stage flex-1 min-h-0 flex flex-col w-full max-w-[1440px] mx-auto px-6 py-2 gap-2 overflow-hidden"
      style={{ color: theme.textPrimary }}
    >
      <PlayMatchHeaderBar shared={props} />
      <PlayResumeMatchBanner shared={props} />
      <PlayCustomCalibrationBars shared={props} />

      {/* Main Two-Column Desktop Arena */}
      <div className="flex-1 min-h-0 flex items-stretch justify-center gap-6 overflow-hidden">
        {/* Center/Left Board Column — tightly stacked with zero dead vertical gaps */}
        <div
          ref={boardStageRef}
          className="flex-1 min-w-0 h-full min-h-0 flex flex-col items-center justify-center gap-2 overflow-hidden"
        >
          {/* Top Player Bar matched edge-to-edge with [EvalBar + ChessBoard] */}
          {renderOpponentPlate(false, totalClusterWidthPx)}

          {/* Vertical Eval Bar + Dynamically 8px-Snapped Square Chessboard */}
          <div
            className="flex items-stretch justify-center shrink-0"
            style={{
              width: `${totalClusterWidthPx}px`,
              gap: evalHidden ? '0px' : '12px'
            }}
          >
            {!evalHidden && settings.evalBarPosition === 'left' && (
              <EvalBar
                scoreCp={displayedEvalScore}
                isFlipped={effectiveIsFlipped}
                isEvaluating={isEvaluating}
                engineDepth={displayedEvalDepth}
                gameOverResult={displayedGameOverResult}
                position="left"
              />
            )}

            {renderBoardElement(false, undefined, boardWidthPx)}

            {!evalHidden && settings.evalBarPosition === 'right' && (
              <EvalBar
                scoreCp={displayedEvalScore}
                isFlipped={effectiveIsFlipped}
                isEvaluating={isEvaluating}
                engineDepth={displayedEvalDepth}
                gameOverResult={displayedGameOverResult}
                position="right"
              />
            )}
          </div>

          {/* Bottom Player Bar matched edge-to-edge with [EvalBar + ChessBoard] */}
          {renderPlayerPlate(false, totalClusterWidthPx)}

          {/* Contextual Play Strips (Confirm Move, Crazyhouse Pocket, Notation, Premoves) */}
          <PlayContextualBoardBanners shared={props} maxWidthPx={totalClusterWidthPx} />
        </div>

        {/* Full-Height Right-Hand Studio Rail */}
        <aside
          aria-label="Desktop Match Telemetry & Controls"
          className="gm-panel w-[360px] min-[1440px]:w-[392px] shrink-0 h-full min-h-0 flex flex-col rounded-xl border overflow-hidden"
          style={{
            backgroundColor: theme.cardHex,
            borderColor: theme.cardBorderHex
          }}
        >
          {/* Top Action Toolbar */}
          <PlayActionToolbar shared={props} />

          {/* Editorial Underline Moves / Coach & Rules Switcher */}
          <div
            role="tablist"
            aria-label="Studio utility panels"
            className="grid grid-cols-2 border-b shrink-0"
            style={{
              backgroundColor: theme.cardHex,
              borderColor: theme.cardBorderHex
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === 'moves'}
              onClick={() => setRightTab('moves')}
              className="gm-club-interactive py-2.5 px-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5 border-b-2 -mb-px"
              style={
                rightTab === 'moves'
                  ? { color: theme.textPrimary, borderBottomColor: theme.accentHex }
                  : { color: theme.textSecondary, borderBottomColor: 'transparent' }
              }
            >
              <span>Moves ({analyzedMoves.length})</span>
              {liveEvalAllowed && liveAccWhite !== null && (
                <span className="font-mono text-[10px] tabular-nums" style={{ color: theme.textMutedHex }}>
                  · {liveAccWhite}%
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={rightTab === 'coach'}
              onClick={() => setRightTab('coach')}
              className="gm-club-interactive relative py-2.5 px-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5 border-b-2 -mb-px"
              style={
                rightTab === 'coach'
                  ? { color: theme.textPrimary, borderBottomColor: theme.accentHex }
                  : { color: theme.textSecondary, borderBottomColor: 'transparent' }
              }
            >
              <span className="truncate">
                {opponentMode === 'coach'
                  ? `Coach ${activeCoach.name}`
                  : sparringMode
                  ? 'Sparring & Tips'
                  : 'Coach & Rules'}
              </span>
              {hasCoachAlert && rightTab !== 'coach' && (
                <span
                  className="font-mono text-[10px] font-semibold shrink-0"
                  style={{ color: pendingSparringRetry ? 'var(--status-warn-fg)' : theme.accentHex }}
                >
                  · New
                </span>
              )}
            </button>
          </div>

          <PlaySparringRetryCard shared={props} />

          {/* Full-Height Scrollable Center Panel */}
          {rightTab === 'moves' ? (
            <>
              <PlayMovesLedgerBody shared={props} />
              {liveEvalAllowed && liveAccWhite !== null && (
                <div
                  className="px-3.5 py-1.5 border-t text-[11px] font-mono tabular-nums flex items-center justify-between shrink-0"
                  style={{ borderColor: theme.cardBorderHex, color: theme.textSecondary }}
                >
                  <span>Live Accuracy</span>
                  <span>
                    W {liveAccWhite}%{liveAccBlack !== null ? ` · B ${liveAccBlack}%` : ''}
                  </span>
                </div>
              )}
            </>
          ) : (
            <PlayCoachRulesPanel shared={props} />
          )}

          {/* Pinned Bottom FEN / Copy PGN Footer Bar */}
          <PlayFenPgnFooter shared={props} />
        </aside>
      </div>

      <PlayModals shared={props} />
    </div>
  );
};
