import React, { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, List, Menu, X } from 'lucide-react';
import { MoveClassification } from '../types/chess';
import { MoveClassificationBadge } from './MoveClassificationBadge';

/* ============================================================================
 * Mobile Shell Context (Coordinates immersive 100dvh board screens on phones
 * so global 5-tab navigation yields cleanly to contextual in-game action bars)
 * ============================================================================ */

interface MobileShellContextValue {
  immersiveBoardActive: boolean;
  setImmersiveOwner: (ownerId: string, active: boolean) => void;
  openMoreSheet: () => void;
  navigateHome: () => void;
}

const noop = () => {};

const MobileShellContext = createContext<MobileShellContextValue>({
  immersiveBoardActive: false,
  setImmersiveOwner: noop,
  openMoreSheet: noop,
  navigateHome: noop
});

export const MobileShellProvider: React.FC<{
  openMoreSheet: () => void;
  navigateHome: () => void;
  children: React.ReactNode;
}> = ({ openMoreSheet, navigateHome, children }) => {
  const ownersRef = useRef<Set<string>>(new Set());
  const [immersiveBoardActive, setImmersiveBoardActive] = useState(false);

  const setImmersiveOwner = useCallback((ownerId: string, active: boolean) => {
    const owners = ownersRef.current;
    const had = owners.has(ownerId);
    if (active && !had) {
      owners.add(ownerId);
      setImmersiveBoardActive(owners.size > 0);
    } else if (!active && had) {
      owners.delete(ownerId);
      setImmersiveBoardActive(owners.size > 0);
    }
  }, []);

  const value = useMemo(
    () => ({
      immersiveBoardActive,
      setImmersiveOwner,
      openMoreSheet,
      navigateHome
    }),
    [immersiveBoardActive, setImmersiveOwner, openMoreSheet, navigateHome]
  );

  return <MobileShellContext.Provider value={value}>{children}</MobileShellContext.Provider>;
};

export function useMobileShell(): MobileShellContextValue {
  return useContext(MobileShellContext);
}

/**
 * Registers the calling view as an active phone board workspace.
 * When `enabled` is true (typically `isPhoneViewport && isActiveBoardState`),
 * DesktopView hides the mobile top brand header, sub-nav chips, and global
 * 5-tab bar so the workspace owns the full 100dvh viewport.
 */
export function useImmersiveBoardMode(enabled: boolean): void {
  const ownerId = useId();
  const { setImmersiveOwner } = useMobileShell();

  useEffect(() => {
    setImmersiveOwner(ownerId, enabled);
    return () => setImmersiveOwner(ownerId, false);
  }, [ownerId, enabled, setImmersiveOwner]);
}

/* ============================================================================
 * MobileBoardTopBar (56px refined native header for phone board workspaces)
 * ============================================================================ */

export interface MobileBoardTopBarProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  onBack?: () => void;
  backAriaLabel?: string;
  backIcon?: 'back' | 'menu';
  onTitleClick?: () => void;
  rightContent?: React.ReactNode;
}

export const MobileBoardTopBar: React.FC<MobileBoardTopBarProps> = ({
  title,
  subtitle,
  onBack,
  backAriaLabel = 'Open menu or go back',
  backIcon = 'back',
  onTitleClick,
  rightContent
}) => {
  const { openMoreSheet, navigateHome } = useMobileShell();
  const handleBack = onBack || (backIcon === 'menu' ? openMoreSheet : navigateHome);

  return (
    <header
      className="min-[768px]:hidden w-full max-w-full overflow-x-hidden min-h-[48px] py-1 shrink-0 px-2 flex items-center justify-between gap-2 border-b select-none"
      style={{
        backgroundColor: 'var(--gm-card)',
        borderColor: 'var(--gm-border)',
        color: 'var(--gm-text)'
      }}
    >
      <button
        type="button"
        onClick={handleBack}
        aria-label={backAriaLabel}
        className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 active:scale-95 transition-transform"
        style={{ color: 'var(--gm-text)' }}
      >
        {backIcon === 'menu' ? <Menu className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
      </button>

      {onTitleClick ? (
        <button
          type="button"
          onClick={onTitleClick}
          className="flex-1 min-w-0 h-12 px-1.5 rounded-xl flex flex-col items-start justify-center text-left active:opacity-80"
        >
          <div className="w-full truncate text-[14px] font-display font-extrabold tracking-tight leading-tight flex items-center gap-1.5">
            {title}
          </div>
          {subtitle && (
            <div
              className="w-full truncate text-[11px] font-semibold leading-tight mt-0.5 tabular-nums opacity-90"
              style={{ color: 'var(--gm-text-2)' }}
            >
              {subtitle}
            </div>
          )}
        </button>
      ) : (
        <div className="flex-1 min-w-0 px-1.5 flex flex-col items-start justify-center">
          <div className="w-full truncate text-[14px] font-display font-extrabold tracking-tight leading-tight flex items-center gap-1.5">
            {title}
          </div>
          {subtitle && (
            <div
              className="w-full truncate text-[11px] font-semibold leading-tight mt-0.5 tabular-nums opacity-90"
              style={{ color: 'var(--gm-text-2)' }}
            >
              {subtitle}
            </div>
          )}
        </div>
      )}

      {rightContent && <div className="flex items-center gap-1 shrink-0">{rightContent}</div>}
    </header>
  );
};

/* ============================================================================
 * HorizontalMoveTicker (Transparent, line-free scrollable ply bar + < > ≡)
 * ============================================================================ */

export interface TickerMoveItem {
  plyIndex: number; // 0-based index into moves list
  moveNumberLabel?: string; // e.g., "1." for white moves or "1..." for first black move
  san: string;
  classification?: MoveClassification;
}

export interface HorizontalMoveTickerProps {
  moves: TickerMoveItem[];
  activePlyIndex: number; // -1 means starting position / before ply 0
  onSelectPly: (plyIndex: number) => void;
  onPrev?: () => void;
  onNext?: () => void;
  canPrev?: boolean;
  canNext?: boolean;
  onOpenMoveList?: () => void;
  emptyLabel?: string;
  className?: string;
}

export const HorizontalMoveTicker: React.FC<HorizontalMoveTickerProps> = ({
  moves,
  activePlyIndex,
  onSelectPly,
  onPrev,
  onNext,
  canPrev,
  canNext,
  onOpenMoveList,
  emptyLabel = 'Starting position',
  className = ''
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const activeItemRef = useRef<HTMLButtonElement | null>(null);
  const prevMovesLengthRef = useRef<number>(moves.length);

  useEffect(() => {
    const isNewMoveAdded = moves.length > prevMovesLengthRef.current;
    prevMovesLengthRef.current = moves.length;
    const isAtLatest = moves.length > 0 && activePlyIndex >= moves.length - 1;

    const alignTicker = (behavior: ScrollBehavior) => {
      const container = scrollRef.current;
      if (!container) return;

      if (isAtLatest || isNewMoveAdded) {
        const maxLeft = Math.max(0, container.scrollWidth - container.clientWidth);
        container.scrollTo({ left: maxLeft, behavior });
      } else if (activePlyIndex < 0) {
        container.scrollTo({ left: 0, behavior });
      } else if (activeItemRef.current) {
        activeItemRef.current.scrollIntoView({
          behavior,
          block: 'nearest',
          inline: 'center'
        });
      }
    };

    // Double-rAF waits for mobile WebView layout & newly rendered badges before measuring scrollWidth
    let raf1 = 0;
    let raf2 = 0;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        alignTicker('smooth');
        // Ensure flush final position after smooth scroll / dynamic badge settle on Android WebView
        if (isAtLatest || isNewMoveAdded) {
          settleTimer = setTimeout(() => {
            alignTicker('auto');
          }, 220);
        }
      });
    });

    const container = scrollRef.current;
    let observer: ResizeObserver | null = null;
    if (container && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        if (isAtLatest) {
          const maxLeft = Math.max(0, container.scrollWidth - container.clientWidth);
          container.scrollTo({ left: maxLeft, behavior: 'auto' });
        }
      });
      observer.observe(container);
    }

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (settleTimer) clearTimeout(settleTimer);
      observer?.disconnect();
    };
  }, [activePlyIndex, moves.length]);

  const prevDisabled = canPrev !== undefined ? !canPrev : activePlyIndex < 0;
  const nextDisabled = canNext !== undefined ? !canNext : activePlyIndex >= moves.length - 1;

  return (
    <div
      className={`min-h-[42px] shrink-0 px-2 flex items-center gap-1.5 border-b ${className}`}
      style={{
        backgroundColor: 'var(--gm-card)',
        borderColor: 'var(--gm-border)',
        color: 'var(--gm-text)'
      }}
    >
      <div
        ref={scrollRef}
        className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto scrollbar-none snap-x snap-mandatory scroll-pl-2 scroll-pr-3 py-0.5"
      >
        {moves.length === 0 ? (
          <span
            className="text-[11px] font-mono px-2 whitespace-nowrap opacity-65 leading-tight tabular-nums"
            style={{ color: 'var(--gm-muted)' }}
          >
            {emptyLabel}
          </span>
        ) : (
          <>
            <span aria-hidden="true" className="shrink-0 w-0.5" />
            {moves.map(item => {
              const isActive = item.plyIndex === activePlyIndex;
              return (
                <button
                  key={item.plyIndex}
                  ref={isActive ? activeItemRef : undefined}
                  type="button"
                  onClick={() => onSelectPly(item.plyIndex)}
                  className="snap-end shrink-0 min-h-[36px] px-2 rounded-md text-[12px] font-mono font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap tabular-nums leading-tight"
                  style={{
                    backgroundColor: isActive ? 'var(--gm-accent)' : 'transparent',
                    color: isActive ? 'var(--gm-accent-text)' : 'var(--gm-text)'
                  }}
                >
                  {item.moveNumberLabel && (
                    <span
                      className="text-[11px] font-medium opacity-75"
                      style={{
                        color: isActive ? 'var(--gm-accent-text)' : 'var(--gm-muted)'
                      }}
                    >
                      {item.moveNumberLabel}
                    </span>
                  )}
                  <span>{item.san}</span>
                  {item.classification && (
                    <MoveClassificationBadge type={item.classification} variant="inline" size="xs" />
                  )}
                </button>
              );
            })}
            {/* Explicit non-collapsing trailing buffer prevents active pill slicing on Android WebView */}
            <span aria-hidden="true" className="snap-end shrink-0 w-2.5" />
          </>
        )}
      </div>

      <div
        className="flex items-center shrink-0 gap-0.5 pl-1 border-l"
        style={{ borderColor: 'var(--gm-border)' }}
      >
        {onPrev && (
          <button
            type="button"
            onClick={onPrev}
            disabled={prevDisabled}
            aria-label="Previous move"
            className="w-11 h-11 rounded-lg flex items-center justify-center disabled:opacity-30 active:scale-95 transition-transform hover:opacity-80"
            style={{ color: 'var(--gm-text)' }}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
        {onNext && (
          <button
            type="button"
            onClick={onNext}
            disabled={nextDisabled}
            aria-label="Next move"
            className="w-11 h-11 rounded-lg flex items-center justify-center disabled:opacity-30 active:scale-95 transition-transform hover:opacity-80"
            style={{ color: 'var(--gm-text)' }}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
        {onOpenMoveList && (
          <button
            type="button"
            onClick={onOpenMoveList}
            aria-label="Open full move list"
            className="w-11 h-11 rounded-lg flex items-center justify-center active:scale-95 transition-transform hover:opacity-80"
            style={{ color: 'var(--gm-text-2)' }}
          >
            <List className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * MobileActionBar (Contextual 54px bottom control dock during active board views)
 * ============================================================================ */

export interface MobileActionItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  badgeDot?: boolean;
  tone?: 'default' | 'accent' | 'danger';
}

export const MobileActionBar: React.FC<{
  items: MobileActionItem[];
  className?: string;
  compactIconsOnly?: boolean;
}> = ({ items, className = '', compactIconsOnly = false }) => {
  return (
    <nav
      aria-label="Match Controls"
      className={`min-[768px]:hidden w-full max-w-full overflow-x-hidden shrink-0 px-2 pt-1 pb-[max(env(safe-area-inset-bottom,0px),6px)] grid gap-1 border-t ${className}`}
      style={{
        gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))`,
        backgroundColor: 'var(--gm-card)',
        borderColor: 'var(--gm-border)',
        color: 'var(--gm-text)'
      }}
    >
      {items.map(item => {
        const color =
          item.tone === 'danger'
            ? '#f87171'
            : item.active || item.tone === 'accent'
            ? 'var(--gm-accent)'
            : 'var(--gm-text-2)';
        return (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            disabled={item.disabled}
            aria-label={item.label}
            title={item.label}
            className="relative min-w-[44px] min-h-[44px] px-1 rounded-2xl flex flex-col items-center justify-center gap-0.5 disabled:opacity-35 active:scale-95 transition-all cursor-pointer"
            style={{
              color,
              backgroundColor: item.active ? 'var(--gm-accent-2, var(--gm-hover))' : 'transparent'
            }}
          >
            <span className="relative flex items-center justify-center w-5 h-5">
              {item.icon}
              {item.badgeDot && (
                <span
                  className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full ring-2"
                  style={{
                    backgroundColor: 'var(--gm-accent)',
                    ['--tw-ring-color' as string]: 'var(--gm-card)'
                  }}
                />
              )}
            </span>
            {!compactIconsOnly && (
              <span className="text-[10px] font-semibold tracking-tight leading-tight truncate max-w-full py-0.5">
                {item.label}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
};

/* ============================================================================
 * MobileBottomSheet (Native slide-up drawer for Setup, Coach, Moves, Chat)
 * ============================================================================ */

export interface MobileBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  headerRight?: React.ReactNode;
  hideHeader?: boolean;
  ariaLabel?: string;
  children: React.ReactNode;
}

export const MobileBottomSheet: React.FC<MobileBottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  headerRight,
  hideHeader = false,
  ariaLabel,
  children
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const showHeader = !hideHeader && Boolean(title || subtitle || headerRight);
  const resolvedAriaLabel =
    ariaLabel || (typeof title === 'string' && title.trim() ? title : 'Options sheet');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] gm-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={resolvedAriaLabel}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-[24px] sm:rounded-2xl shadow-2xl flex flex-col max-h-[85dvh] overflow-hidden animate-modal-reveal"
        style={{
          backgroundColor: 'var(--gm-card-2)',
          color: 'var(--gm-text)'
        }}
        onClick={e => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-3 pb-1.5 shrink-0">
          <span
            aria-hidden="true"
            className="w-8 h-1 rounded-full"
            style={{ backgroundColor: 'var(--gm-border)' }}
          />
        </div>
        {showHeader && (
          <div
            className="px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
            style={{ borderColor: 'var(--gm-border)' }}
          >
            <div className="min-w-0">
              {title && (
                <h3 className="text-sm sm:text-base font-display font-extrabold truncate leading-tight">
                  {title}
                </h3>
              )}
              {subtitle && (
                <p className="text-[11px] font-medium truncate mt-0.5 leading-tight" style={{ color: 'var(--gm-text-2)' }}>
                  {subtitle}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {headerRight}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close sheet"
                className="w-11 h-11 rounded-xl flex items-center justify-center hover:opacity-80 active:scale-95 transition-transform cursor-pointer"
                style={{ backgroundColor: 'var(--gm-card)', color: 'var(--gm-text-2)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        <div className="flex-1 overflow-y-auto px-4 py-3 pb-[max(env(safe-area-inset-bottom,0px),18px)]">
          {children}
        </div>
      </div>
    </div>
  );
};
