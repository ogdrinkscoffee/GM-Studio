import { useEffect, useLayoutEffect, useState, RefObject } from 'react';
import { getBoardMaxWidthPx } from '../ChessBoard';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface UseBoardContainerSizeOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  gridCols: number;
  gridRows: number;
  evalHidden: boolean;
  evalBarWidthPx?: number;
  evalGapPx?: number;
  platesAndGapsHeightPx: number;
  boardSizeSetting?: number;
  hideBoardPlating?: boolean;
  horizontalPaddingPx?: number;
  enabled: boolean;
}

export function useBoardContainerSize({
  containerRef,
  gridCols,
  gridRows,
  evalHidden,
  evalBarWidthPx = 32,
  evalGapPx = 10,
  platesAndGapsHeightPx,
  boardSizeSetting = 100,
  hideBoardPlating = false,
  horizontalPaddingPx = 4,
  enabled
}: UseBoardContainerSizeOptions) {
  const [containerRect, setContainerRect] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0
  });

  useIsomorphicLayoutEffect(() => {
    if (!enabled) return;
    const el = containerRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const nextW = Math.floor(rect.width);
      const nextH = Math.floor(rect.height);
      setContainerRect(prev =>
        prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }
      );
    };

    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }

    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [containerRef, enabled]);

  const evalExtraWidth = evalHidden ? 0 : evalBarWidthPx + evalGapPx;
  const safeCols = Math.max(3, gridCols || 8);
  const safeRows = Math.max(3, gridRows || 8);

  if (containerRect.width <= 0 || containerRect.height <= 0) {
    const fallbackPx = Math.floor(getBoardMaxWidthPx(boardSizeSetting) / safeCols) * safeCols;
    return {
      boardWidthPx: fallbackPx,
      boardHeightPx: Math.round(fallbackPx * (safeRows / safeCols)),
      totalClusterWidthPx: fallbackPx + evalExtraWidth
    };
  }

  const availW = Math.max(safeCols * 28, containerRect.width - evalExtraWidth - horizontalPaddingPx);
  const availH = Math.max(safeRows * 28, containerRect.height - platesAndGapsHeightPx - 4);
  const maxWidthByHeight = availH * (safeCols / safeRows);
  let rawBoardW = Math.min(availW, maxWidthByHeight);

  // Honor user boardSize setting when scaled below 100%, or allow generous expansion when >= 100%
  if (boardSizeSetting < 100) {
    const settingCap = getBoardMaxWidthPx(boardSizeSetting) * (hideBoardPlating ? 1.06 : 1);
    rawBoardW = Math.min(rawBoardW, settingCap);
  }

  const snappedW = Math.max(safeCols * 28, Math.floor(rawBoardW / safeCols) * safeCols);
  const snappedH = Math.round(snappedW * (safeRows / safeCols));

  return {
    boardWidthPx: snappedW,
    boardHeightPx: snappedH,
    totalClusterWidthPx: snappedW + evalExtraWidth
  };
}
