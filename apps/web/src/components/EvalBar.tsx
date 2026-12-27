import React from 'react';
import {
  GameOverResult,
  evalBarPercentFromCp,
  formatEvalBar,
  formatEvalLine
} from '../engine/chessEngine';
import { useAppTheme, useBoardRuntime } from '../context/ThemeContext';
import {
  EVAL_BAR_HORIZONTAL_FRAME_CLASSES,
  EVAL_BAR_VERTICAL_FRAME_CLASSES
} from './ui/Skeleton';
import { CountUp } from './ui/CountUp';

interface EvalBarProps {
  scoreCp: number;
  isFlipped: boolean;
  engineDepth?: number;
  isEvaluating?: boolean;
  position?: 'left' | 'right' | 'hidden';
  horizontal?: boolean;
  gameOverResult?: GameOverResult | null;
}

const WHITE_BG = '#ffffff';
const BLACK_BG = '#262421';
const WHITE_FG = '#262421';
const BLACK_FG = '#f5f5f4';

export const EvalBar: React.FC<EvalBarProps> = ({
  scoreCp,
  isFlipped,
  engineDepth,
  isEvaluating = false,
  position = 'left',
  horizontal = false,
  gameOverResult = null
}) => {
  const { theme, effectiveMotion } = useAppTheme();
  const runtime = useBoardRuntime();
  if (position === 'hidden') return null;

  const whitePercent = evalBarPercentFromCp(scoreCp, gameOverResult);
  const blackPercent = Number((100 - whitePercent).toFixed(2));
  const evalText = formatEvalBar(scoreCp, gameOverResult);
  const fullEvalText = formatEvalLine(scoreCp, gameOverResult);
  const isNumericEval = !gameOverResult && /^\d+(\.\d+)?$/.test(evalText);
  const evalNode = isNumericEval ? (
    <CountUp
      value={Number(evalText)}
      decimals={evalText.includes('.') ? 1 : 0}
      durationMs={260}
    />
  ) : (
    evalText
  );
  const isDrawResult = gameOverResult === '1/2-1/2';
  const showInWhite =
    !isDrawResult &&
    (gameOverResult === '1-0' || (gameOverResult !== '0-1' && scoreCp >= 0));
  const showInBlack =
    !isDrawResult &&
    (gameOverResult === '0-1' || (gameOverResult !== '1-0' && scoreCp < 0));

  const depthSuffix =
    typeof engineDepth === 'number' && engineDepth > 0 ? ` · Depth ${engineDepth}` : '';
  const tooltipText = `Evaluation: ${fullEvalText}${depthSuffix}${isEvaluating ? ' (analyzing)' : ''}`;
  const verticalFontClass = evalText.length >= 4 ? 'text-[9.5px]' : 'text-[10.5px]';
  const motionTransitionClass =
    runtime.batterySaver || effectiveMotion === 'off'
      ? ''
      : 'transition-transform duration-300 ease-out';

  const whiteSection = {
    percent: whitePercent,
    bg: WHITE_BG,
    fg: WHITE_FG,
    showText: showInWhite
  };
  const blackSection = {
    percent: blackPercent,
    bg: BLACK_BG,
    fg: BLACK_FG,
    showText: showInBlack
  };

  if (horizontal) {
    const leftSection = isFlipped ? blackSection : whiteSection;
    const rightSection = isFlipped ? whiteSection : blackSection;
    const leftScale = Math.max(0, Math.min(1, leftSection.percent / 100));

    return (
      <div
        className={EVAL_BAR_HORIZONTAL_FRAME_CLASSES}
        style={{
          border: `1px solid ${theme.cardBorderHex}`,
          backgroundColor: rightSection.bg
        }}
        title={tooltipText}
        aria-busy={isEvaluating || undefined}
        aria-label={`Evaluation bar: ${evalText}`}
      >
        {/* GPU-composited left advantage fill (no layout width recalculation) */}
        <div
          aria-hidden="true"
          className={`absolute inset-0 origin-left pointer-events-none ${motionTransitionClass}`}
          style={{
            backgroundColor: leftSection.bg,
            transform: `scaleX(${leftScale.toFixed(4)}) translateZ(0)`,
            willChange: 'transform'
          }}
        />

        {/* Crisp static score overlay anchored inside the winning half */}
        <div className="relative z-10 w-full flex items-center justify-between px-2 text-[10.5px] font-bold font-mono tabular-nums tracking-[-0.02em] leading-none pointer-events-none">
          <span className="whitespace-nowrap" style={{ color: leftSection.fg }}>
            {leftSection.showText ? evalNode : ''}
          </span>
          <span className="whitespace-nowrap" style={{ color: rightSection.fg }}>
            {rightSection.showText ? evalNode : ''}
          </span>
        </div>

        {/* Crisp 50% equilibrium hairline */}
        <div
          aria-hidden="true"
          className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[1px] pointer-events-none opacity-45 z-10"
          style={{ backgroundColor: '#9ca3af' }}
        />

        {isDrawResult && (
          <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 flex items-center justify-center z-20 pointer-events-none">
            <span
              className="px-1.5 py-0.5 rounded-sm font-mono tabular-nums text-[10px] font-bold leading-none border"
              style={{
                backgroundColor: '#3d3935',
                borderColor: 'rgba(255,255,255,0.22)',
                color: '#ffffff'
              }}
            >
              {evalText}
            </span>
          </div>
        )}

        {isEvaluating && (
          <div
            aria-hidden="true"
            className={`absolute inset-x-0 bottom-0 h-[2px] pointer-events-none opacity-85 z-20 ${
              runtime.batterySaver ? '' : 'gm-skeleton-hairline'
            }`}
            style={
              runtime.batterySaver
                ? { backgroundColor: 'var(--gm-accent)' }
                : undefined
            }
          />
        )}
      </div>
    );
  }

  const topSection = isFlipped ? whiteSection : blackSection;
  const bottomSection = isFlipped ? blackSection : whiteSection;
  const topScale = Math.max(0, Math.min(1, topSection.percent / 100));

  return (
    <div
      className={EVAL_BAR_VERTICAL_FRAME_CLASSES}
      style={{
        border: `1px solid ${theme.cardBorderHex}`,
        backgroundColor: bottomSection.bg
      }}
      title={tooltipText}
      aria-busy={isEvaluating || undefined}
      aria-label={`Evaluation bar: ${evalText}`}
    >
      {/* GPU-composited top advantage fill (no layout height recalculation) */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 origin-top pointer-events-none ${motionTransitionClass}`}
        style={{
          backgroundColor: topSection.bg,
          transform: `scaleY(${topScale.toFixed(4)}) translateZ(0)`,
          willChange: 'transform'
        }}
      />

      {/* Crisp static score overlay anchored to top/bottom */}
      <div
        className={`relative z-10 h-full w-full flex flex-col justify-between items-center py-1.5 px-0.5 ${verticalFontClass} font-bold font-mono tabular-nums tracking-[-0.03em] leading-none pointer-events-none`}
      >
        <span className="whitespace-nowrap" style={{ color: topSection.fg }}>
          {topSection.showText ? evalNode : ''}
        </span>
        <span className="whitespace-nowrap" style={{ color: bottomSection.fg }}>
          {bottomSection.showText ? evalNode : ''}
        </span>
      </div>

      {/* Crisp 50% equilibrium hairline */}
      <div
        aria-hidden="true"
        className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[1px] pointer-events-none opacity-45 z-10"
        style={{ backgroundColor: '#9ca3af' }}
      />

      {isDrawResult && (
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center justify-center z-20 pointer-events-none">
          <span
            className="px-0.5 py-0.5 rounded-sm font-mono tabular-nums text-[9.5px] font-bold leading-none border"
            style={{
              backgroundColor: '#3d3935',
              borderColor: 'rgba(255,255,255,0.22)',
              color: '#ffffff'
            }}
          >
            {evalText}
          </span>
        </div>
      )}

      {isEvaluating && (
        <div
          aria-hidden="true"
          className={`absolute inset-y-0 right-0 w-[2px] pointer-events-none opacity-85 z-20 ${
            runtime.batterySaver ? '' : 'gm-skeleton-hairline-vertical'
          }`}
          style={
            runtime.batterySaver
              ? { backgroundColor: 'var(--gm-accent)' }
              : undefined
          }
        />
      )}
    </div>
  );
};
