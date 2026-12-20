import { useEffect, useState } from 'react';

export type ViewportTier = 'phone' | 'tablet' | 'desktop';
export type TabletOrientation = 'portrait' | 'landscape';

export interface ViewportInfo {
  tier: ViewportTier;
  width: number;
  height: number;
  isPhone: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  tabletOrientation: TabletOrientation;
  isTabletLandscape: boolean;
  isTabletPortrait: boolean;
}

export function resolveViewportTier(width: number): ViewportTier {
  if (width < 768) return 'phone';
  if (width < 1200) return 'tablet';
  return 'desktop';
}

export function resolveTabletOrientation(width: number, height: number): TabletOrientation {
  return width >= height ? 'landscape' : 'portrait';
}

/**
 * Calculates a safe vertical chrome offset in pixels for `100dvh`-locked board
 * workspaces on phones and tablets so the square chessboard fits alongside
 * top bar, player clocks, move ticker, and bottom action controls without
 * overflowing vertically.
 */
export function computeLockedBoardOffsetPx(
  tier: ViewportTier,
  viewportHeight: number,
  options: {
    hasEvalBar?: boolean;
    hasSecondaryBanner?: boolean;
    tabletLandscape?: boolean;
    hasNoPlating?: boolean;
  } = {}
): number {
  const {
    hasEvalBar = false,
    hasSecondaryBanner = false,
    tabletLandscape = false,
    hasNoPlating = false
  } = options;

  if (tier === 'phone') {
    // 56px top bar + ~98px taller player/opponent bars + 36px transparent ticker + 56px bottom bar
    const baseChrome = (viewportHeight < 700 ? 240 : 256) - (hasNoPlating ? 8 : 0);
    const evalReserve = hasEvalBar ? 24 : 0;
    const bannerReserve = hasSecondaryBanner ? 34 : 0;
    return baseChrome + evalReserve + bannerReserve;
  }

  if (tier === 'tablet') {
    if (tabletLandscape) {
      // Top subnav + upgraded player bars + ticker/controls + breathing room in side-by-side split
      return 154 + (hasSecondaryBanner ? 28 : 0) - (hasNoPlating ? 8 : 0);
    }
    // Tablet portrait: top subnav + split pane reserved below board
    const base = (viewportHeight < 920 ? 336 : 366) - (hasNoPlating ? 10 : 0);
    return base + (hasSecondaryBanner ? 32 : 0);
  }

  return 210;
}

function readViewportInfo(): ViewportInfo {
  if (typeof window === 'undefined') {
    return {
      tier: 'desktop',
      width: 1280,
      height: 800,
      isPhone: false,
      isTablet: false,
      isDesktop: true,
      tabletOrientation: 'landscape',
      isTabletLandscape: false,
      isTabletPortrait: false
    };
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const tier = resolveViewportTier(width);
  const tabletOrientation = resolveTabletOrientation(width, height);
  return {
    tier,
    width,
    height,
    isPhone: tier === 'phone',
    isTablet: tier === 'tablet',
    isDesktop: tier === 'desktop',
    tabletOrientation,
    isTabletLandscape: tier === 'tablet' && tabletOrientation === 'landscape',
    isTabletPortrait: tier === 'tablet' && tabletOrientation === 'portrait'
  };
}

/**
 * Tracks the three-tier layout breakpoint:
 * - 'phone'   (< 768px): isolated native mobile 100dvh board screens & bottom dock
 * - 'tablet'  (768px – 1199px): compact 72px vertical navigation rail + locked split screens
 * - 'desktop' (>= 1200px): collapsible primary sidebar + full-height desktop studio
 */
export function useViewportInfo(): ViewportInfo {
  const [info, setInfo] = useState<ViewportInfo>(readViewportInfo);

  useEffect(() => {
    const sync = () => {
      const next = readViewportInfo();
      setInfo(prev =>
        prev.width === next.width && prev.height === next.height && prev.tier === next.tier
          ? prev
          : next
      );
    };
    sync();
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
    };
  }, []);

  return info;
}

export function useViewportTier(): ViewportTier {
  return useViewportInfo().tier;
}
