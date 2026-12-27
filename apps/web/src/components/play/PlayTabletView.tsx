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
 * Isolated Tablet Play layout (768px – 1199px).
 * Zero-scroll 100dvh two-zone studio grid:
 *  - Left/Center: Compact match header, Top Player plate, Vertical EvalBar + 8px-snapped Square Board, Bottom Player plate
 *  - Right Docked Utility Column: Action toolbar + Moves / Coach & Rules tabs + FEN/PGN footer
 */
export const PlayTabletView: React.FC<PlaySharedViewProps> = props => {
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
    evalGapPx: 10,
    platesAndGapsHeightPx: hasSecondaryBanner ? 164 : 110,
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
      className="gm-stage flex-1 min-h-0 flex flex-col w-full px-4 py-1.5 gap-2 overflow-hidden"
      style={{ color: theme.textPrimary }}
    >
      <PlayMatchHeaderBar shared={props} compactLabels />
      <PlayResumeMatchBanner shared={props} compact />
      <PlayCustomCalibrationBars shared={props} />

      {/* Side-by-side Tablet Studio Grid across all 768px–1199px widths */}
      <div className="flex-1 min-h-0 flex items-stretch gap-3 overflow-hidden">
        {/* Left/Center Board Column */}
        <div
          ref={boardStageRef}
          className="flex-1 min-w-0 h-full min-h-0 flex flex-col items-center justify-center gap-1.5 overflow-hidden"
        >
          {/* Top Opponent Bar flush-aligned to [EvalBar + Board] width */}
          {renderOpponentPlate(false, totalClusterWidthPx)}

          {/* Vertical Eval Bar + Exact-Sized Square Chessboard */}
          <div
            className="flex items-stretch justify-center shrink-0"
            style={{
              width: `${totalClusterWidthPx}px`,
              gap: evalHidden ? '0px' : '10px'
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

          {/* Bottom Player Bar flush-aligned to [EvalBar + Board] width */}
          {renderPlayerPlate(false, totalClusterWidthPx)}

          {/* Contextual Play Strips (Confirm Move, Crazyhouse Pocket, Notation, Premoves) */}
          <PlayContextualBoardBanners shared={props} maxWidthPx={totalClusterWidthPx} />
        </div>

        {/* Right Docked Utility Column */}
        <aside
          aria-label="Tablet Match Controls & Notation"
          className="gm-panel w-[256px] min-[900px]:w-[296px] min-[1060px]:w-[328px] shrink-0 h-full min-h-0 flex flex-col rounded-xl border overflow-hidden"
          style={{
            backgroundColor: theme.cardHex,
            borderColor: theme.cardBorderHex
          }}
        >
          <PlayActionToolbar shared={props} compact />

          {/* Editorial Underline Switcher */}
          <div
            role="tablist"
            aria-label="Tablet workspace panels"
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
              className="gm-club-interactive py-2.5 px-2 text-xs font-semibold whitespace-nowrap cursor-pointer flex items-center justify-center gap-1 border-b-2 -mb-px"
              style={
                rightTab === 'moves'
                  ? { color: theme.textPrimary, borderBottomColor: theme.accentHex }
                  : { color: theme.textSecondary, borderBottomColor: 'transparent' }
              }
            >
              <span>Moves ({analyzedMoves.length})</span>
              {liveEvalAllowed && liveAccWhite !== null && (
                <span className="hidden min-[960px]:inline font-mono text-[10px] tabular-nums" style={{ color: theme.textMutedHex }}>
                  · {liveAccWhite}%
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={rightTab === 'coach'}
              onClick={() => setRightTab('coach')}
              className="gm-club-interactive relative py-2.5 px-2 text-xs font-semibold whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5 border-b-2 -mb-px"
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
                  ? 'Sparring'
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

          {rightTab === 'moves' ? (
            <>
              <PlayMovesLedgerBody shared={props} />
              {liveEvalAllowed && liveAccWhite !== null && (
                <div
                  className="px-3 py-1 border-t text-[11px] font-mono tabular-nums flex items-center justify-between shrink-0"
                  style={{ borderColor: theme.cardBorderHex, color: theme.textSecondary }}
                >
                  <span>Accuracy</span>
                  <span>
                    W {liveAccWhite}%{liveAccBlack !== null ? ` · B ${liveAccBlack}%` : ''}
                  </span>
                </div>
              )}
              <PlayFenPgnFooter shared={props} />
            </>
          ) : (
            <>
              <PlayCoachRulesPanel shared={props} />
              <PlayFenPgnFooter shared={props} />
            </>
          )}
        </aside>
      </div>

      <PlayModals shared={props} />
    </div>
  );
};
