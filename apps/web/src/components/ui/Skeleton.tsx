import React, { useEffect, useState } from 'react';
import { AppTab } from '../AppViewProps';

export function useDelayedLoading(isLoading: boolean, delayMs = 100): boolean {
  const [visible, setVisible] = useState(() => (delayMs <= 0 ? isLoading : false));

  useEffect(() => {
    if (!isLoading) {
      setVisible(false);
      return;
    }
    if (delayMs <= 0) {
      setVisible(true);
      return;
    }
    const timer = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [isLoading, delayMs]);

  return visible;
}

export interface SkeletonProps {
  className?: string;
  width?: number | string;
  height?: number | string;
  rounded?: 'none' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';
  variant?: 'shimmer' | 'pulse' | 'static';
  style?: React.CSSProperties;
}

const ROUNDED_MAP: Record<NonNullable<SkeletonProps['rounded']>, string> = {
  none: 'rounded-none',
  sm: 'rounded-sm',
  md: 'rounded-md',
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  '2xl': 'rounded-2xl',
  full: 'rounded-full'
};

export const Skeleton: React.FC<SkeletonProps> = ({
  className = '',
  width,
  height,
  rounded = 'md',
  variant = 'shimmer',
  style
}) => {
  const variantClass =
    variant === 'static'
      ? 'gm-skeleton-static'
      : variant === 'pulse'
      ? 'gm-skeleton-pulse'
      : 'gm-skeleton';

  return (
    <span
      aria-hidden="true"
      className={`block shrink-0 ${variantClass} ${ROUNDED_MAP[rounded]} ${className}`}
      style={{
        width,
        height,
        ...style
      }}
    />
  );
};

export interface SkeletonTextProps {
  lines?: number;
  lastLineWidth?: string;
  lineHeight?: number | string;
  gap?: number | string;
  className?: string;
}

export const SkeletonText: React.FC<SkeletonTextProps> = ({
  lines = 3,
  lastLineWidth = '64%',
  lineHeight = 12,
  gap = 8,
  className = ''
}) => {
  const count = Math.max(1, lines);
  return (
    <div
      aria-hidden="true"
      className={`flex flex-col ${className}`}
      style={{ gap }}
    >
      {Array.from({ length: count }).map((_, idx) => {
        const isLast = count > 1 && idx === count - 1;
        return (
          <Skeleton
            key={idx}
            height={lineHeight}
            width={isLast ? lastLineWidth : '100%'}
            rounded="sm"
          />
        );
      })}
    </div>
  );
};

export interface SkeletonCardProps {
  className?: string;
  lines?: number;
  showHeader?: boolean;
  children?: React.ReactNode;
}

export const SkeletonCard: React.FC<SkeletonCardProps> = ({
  className = '',
  lines = 3,
  showHeader = true,
  children
}) => (
  <div
    aria-hidden="true"
    className={`rounded-xl border p-3.5 space-y-3 ${className}`}
    style={{
      backgroundColor: 'var(--gm-card-2)',
      borderColor: 'var(--gm-border)'
    }}
  >
    {showHeader && (
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <Skeleton width={28} height={28} rounded="lg" />
          <Skeleton height={13} width="46%" rounded="sm" />
        </div>
        <Skeleton width={52} height={12} rounded="sm" />
      </div>
    )}
    {children ?? <SkeletonText lines={lines} />}
  </div>
);

export interface SkeletonRowProps {
  className?: string;
  compact?: boolean;
  hasTrailing?: boolean;
}

export const SkeletonRow: React.FC<SkeletonRowProps> = ({
  className = '',
  compact = false,
  hasTrailing = true
}) => (
  <div
    aria-hidden="true"
    className={`flex items-center justify-between gap-3 rounded-xl border px-3 ${
      compact ? 'min-h-[42px] py-2' : 'min-h-[52px] py-2.5'
    } ${className}`}
    style={{
      backgroundColor: 'var(--gm-card-2)',
      borderColor: 'var(--gm-border)'
    }}
  >
    <div className="flex items-center gap-2.5 flex-1 min-w-0">
      <Skeleton width={compact ? 24 : 30} height={compact ? 24 : 30} rounded="lg" />
      <div className="flex-1 min-w-0 space-y-1.5">
        <Skeleton height={12} width="58%" rounded="sm" />
        {!compact && <Skeleton height={10} width="38%" rounded="sm" />}
      </div>
    </div>
    {hasTrailing && <Skeleton width={54} height={20} rounded="md" />}
  </div>
);

export const EvalBarSkeleton: React.FC<{ horizontal?: boolean; className?: string }> = ({
  horizontal = false,
  className = ''
}) => (
  <div
    aria-hidden="true"
    className={`relative overflow-hidden rounded-md border shrink-0 ${
      horizontal
        ? 'h-[22px] w-full'
        : 'min-h-[200px] w-[30px] sm:w-[32px] self-stretch'
    } ${className}`}
    style={{
      backgroundColor: 'var(--gm-card-2)',
      borderColor: 'var(--gm-border)'
    }}
  >
    <span className="gm-skeleton block w-full h-full" />
  </div>
);

export const MoveListSkeleton: React.FC<{ rows?: number; className?: string }> = ({
  rows = 6,
  className = ''
}) => (
  <div
    aria-busy="true"
    aria-label="Loading move list"
    className={`rounded-xl border p-3 space-y-2 ${className}`}
    style={{
      backgroundColor: 'var(--gm-card)',
      borderColor: 'var(--gm-border)'
    }}
  >
    <div aria-hidden="true" className="flex items-center justify-between gap-2 pb-1">
      <Skeleton width="38%" height={12} rounded="sm" />
      <Skeleton width={48} height={12} rounded="sm" />
    </div>
    {Array.from({ length: rows }).map((_, idx) => (
      <div aria-hidden="true" key={idx} className="grid grid-cols-[26px_1fr_1fr] items-center gap-2">
        <Skeleton height={11} width="100%" rounded="sm" />
        <Skeleton height={22} width="88%" rounded="md" />
        <Skeleton height={22} width="82%" rounded="md" />
      </div>
    ))}
  </div>
);

export const CoachCardSkeleton: React.FC<{ lines?: number; label?: string; className?: string }> = ({
  lines = 3,
  label = 'Generating coach breakdown',
  className = ''
}) => (
  <div
    aria-busy="true"
    aria-label={label}
    className={`rounded-xl border p-3.5 space-y-2.5 ${className}`}
    style={{
      backgroundColor: 'var(--gm-card-2)',
      borderColor: 'var(--gm-border)'
    }}
  >
    <div aria-hidden="true" className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <Skeleton width={22} height={22} rounded="md" />
        <Skeleton width="52%" height={13} rounded="sm" />
      </div>
      <Skeleton width={60} height={11} rounded="sm" />
    </div>
    <SkeletonText lines={lines} lineHeight={11} gap={7} />
  </div>
);

export const ListItemSkeleton: React.FC<{
  count?: number;
  compact?: boolean;
  label?: string;
  className?: string;
}> = ({ count = 4, compact = false, label = 'Loading items', className = '' }) => (
  <div aria-busy="true" aria-label={label} className={`space-y-2 ${className}`}>
    {Array.from({ length: count }).map((_, idx) => (
      <SkeletonRow key={idx} compact={compact} />
    ))}
  </div>
);

export const ModalContentSkeleton: React.FC<{
  rows?: number;
  label?: string;
  className?: string;
}> = ({ rows = 3, label = 'Loading dialog details', className = '' }) => (
  <div aria-busy="true" aria-label={label} className={`space-y-3 ${className}`}>
    <div aria-hidden="true" className="space-y-1.5">
      <Skeleton width="56%" height={14} rounded="sm" />
      <Skeleton width="84%" height={11} rounded="sm" />
    </div>
    <ListItemSkeleton count={rows} compact />
  </div>
);

export const BoardWorkspaceSkeleton: React.FC<{ label?: string; showSubNav?: boolean }> = ({
  label = 'Loading chess workspace',
  showSubNav = true
}) => (
  <div
    aria-busy="true"
    aria-label={label}
    className="flex-1 min-h-0 w-full flex flex-col overflow-hidden"
  >
    {/* Phone layout (<768px): matches MobileBoardTopBar + EvalBar + Ticker + Plates + Board + ActionBar */}
    <div
      aria-hidden="true"
      className="flex md:hidden flex-1 min-h-0 w-full flex-col justify-between overflow-hidden"
    >
      <div
        className="h-[56px] shrink-0 px-3 border-b flex items-center justify-between gap-2"
        style={{ backgroundColor: 'var(--gm-card)', borderColor: 'var(--gm-border)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <Skeleton width={28} height={28} rounded="lg" />
          <div className="flex-1 min-w-0 space-y-1.5">
            <Skeleton width="52%" height={12} rounded="sm" />
            <Skeleton width="38%" height={10} rounded="sm" />
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Skeleton width={32} height={32} rounded="lg" />
          <Skeleton width={32} height={32} rounded="lg" />
        </div>
      </div>

      <div className="w-full px-2 pt-1 pb-0.5 shrink-0">
        <EvalBarSkeleton horizontal />
      </div>

      <div
        className="h-[44px] shrink-0 px-2.5 border-b flex items-center justify-between gap-2"
        style={{ backgroundColor: 'var(--gm-card)', borderColor: 'var(--gm-border)' }}
      >
        <Skeleton width="48%" height={12} rounded="sm" />
        <div className="flex items-center gap-1.5 shrink-0">
          <Skeleton width={28} height={28} rounded="md" />
          <Skeleton width={28} height={28} rounded="md" />
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col justify-center py-1 gap-1.5 overflow-hidden">
        <div className="h-[48px] px-3 flex items-center justify-between gap-2 border-y shrink-0" style={{ backgroundColor: 'var(--gm-card)', borderColor: 'var(--gm-border)' }}>
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Skeleton width={28} height={28} rounded="lg" />
            <Skeleton width="40%" height={12} rounded="sm" />
          </div>
          <Skeleton width={64} height={28} rounded="lg" />
        </div>

        <div className="w-full max-w-[min(100vw,calc(100dvh-304px))] aspect-square mx-auto shrink-0">
          <Skeleton className="w-full h-full" rounded="none" />
        </div>

        <div className="h-[48px] px-3 flex items-center justify-between gap-2 border-y shrink-0" style={{ backgroundColor: 'var(--gm-card)', borderColor: 'var(--gm-border)' }}>
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Skeleton width={28} height={28} rounded="lg" />
            <Skeleton width="34%" height={12} rounded="sm" />
          </div>
          <Skeleton width={64} height={28} rounded="lg" />
        </div>
      </div>

      <div
        className="h-[54px] shrink-0 px-3 border-t grid grid-cols-4 gap-3 items-center"
        style={{ backgroundColor: 'var(--gm-card)', borderColor: 'var(--gm-border)' }}
      >
        <Skeleton width="100%" height={32} rounded="xl" />
        <Skeleton width="100%" height={32} rounded="xl" />
        <Skeleton width="100%" height={32} rounded="xl" />
        <Skeleton width="100%" height={32} rounded="xl" />
      </div>
    </div>

    {/* Tablet & Desktop layout (>=768px): matches vertical EvalBar + square board + right rail */}
    <div
      aria-hidden="true"
      className="hidden md:flex flex-1 min-h-0 w-full max-w-[1440px] mx-auto px-4 lg:px-6 py-2.5 flex-col gap-3 overflow-hidden"
    >
      {showSubNav && (
        <div
          className="h-11 w-full rounded-xl border p-1.5 flex items-center gap-2 shrink-0"
          style={{
            backgroundColor: 'var(--gm-card)',
            borderColor: 'var(--gm-border)'
          }}
        >
          <Skeleton width={96} height={28} rounded="lg" />
          <Skeleton width={104} height={28} rounded="lg" />
          <Skeleton width={88} height={28} rounded="lg" />
          <Skeleton width={96} height={28} rounded="lg" />
        </div>
      )}

      <div className="flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px] gap-4 lg:gap-5 items-stretch">
        <div className="flex flex-col items-center justify-center gap-2 min-h-0">
          <div className="w-full max-w-[min(100%,calc(100dvh-210px))] flex items-stretch gap-2.5">
            <EvalBarSkeleton />
            <div
              className="flex-1 min-w-0 aspect-square rounded-2xl border p-2"
              style={{
                backgroundColor: 'var(--gm-card)',
                borderColor: 'var(--gm-border)'
              }}
            >
              <Skeleton className="w-full h-full" rounded="xl" />
            </div>
          </div>
        </div>

        <div className="space-y-3 min-h-0 overflow-hidden">
          <SkeletonCard lines={2} />
          <MoveListSkeleton rows={6} />
        </div>
      </div>
    </div>
  </div>
);

export const CardsWorkspaceSkeleton: React.FC<{
  label?: string;
  count?: number;
  showSubNav?: boolean;
}> = ({ label = 'Loading studio section', count = 6, showSubNav = true }) => (
  <div
    aria-busy="true"
    aria-label={label}
    className="flex-1 min-h-0 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 space-y-4 overflow-hidden"
  >
    {showSubNav && (
      <div
        aria-hidden="true"
        className="h-11 w-full rounded-xl border p-1.5 flex items-center gap-2"
        style={{
          backgroundColor: 'var(--gm-card)',
          borderColor: 'var(--gm-border)'
        }}
      >
        <Skeleton width={110} height={28} rounded="lg" />
        <Skeleton width={110} height={28} rounded="lg" />
        <Skeleton width={92} height={28} rounded="lg" />
      </div>
    )}
    <div aria-hidden="true" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
      {Array.from({ length: count }).map((_, idx) => (
        <SkeletonCard key={idx} lines={3} />
      ))}
    </div>
  </div>
);

export type StudioSkeletonKind = 'board' | 'cards';

export function resolveStudioSkeletonKind(
  activeTab: AppTab,
  sections?: {
    playSection?: string;
    puzzlesSection?: string;
    learnSection?: string;
    analyzeSection?: string;
  }
): StudioSkeletonKind {
  if (activeTab === 'courses') return 'cards';
  if (activeTab === 'play') {
    if (sections?.playSection === 'variants' || sections?.playSection === 'tournaments') {
      return 'cards';
    }
    return 'board';
  }
  if (activeTab === 'puzzles') {
    return 'board';
  }
  if (activeTab === 'learn') {
    if (sections?.learnSection === 'coaches') return 'cards';
    return 'board';
  }
  if (activeTab === 'analyze') {
    if (
      sections?.analyzeSection === 'overview' ||
      sections?.analyzeSection === 'blunders' ||
      sections?.analyzeSection === 'scouting' ||
      sections?.analyzeSection === 'batch'
    ) {
      return 'cards';
    }
    return 'board';
  }
  return 'board';
}

export const ChessStudioSkeleton: React.FC<{
  activeTab: AppTab;
  playSection?: string;
  puzzlesSection?: string;
  learnSection?: string;
  analyzeSection?: string;
  showSubNav?: boolean;
}> = ({ activeTab, playSection, puzzlesSection, learnSection, analyzeSection, showSubNav }) => {
  const kind = resolveStudioSkeletonKind(activeTab, {
    playSection,
    puzzlesSection,
    learnSection,
    analyzeSection
  });
  const effectiveShowSubNav = showSubNav ?? activeTab !== 'courses';
  return kind === 'cards' ? (
    <CardsWorkspaceSkeleton
      label={`Loading ${activeTab} workspace`}
      showSubNav={effectiveShowSubNav}
    />
  ) : (
    <BoardWorkspaceSkeleton
      label={`Loading ${activeTab} board workspace`}
      showSubNav={effectiveShowSubNav}
    />
  );
};
