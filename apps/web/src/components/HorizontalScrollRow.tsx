import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface HorizontalScrollRowProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Accessible label when rendered as a navigation/tablist strip */
  ariaLabel?: string;
  /** Optional ARIA role (e.g. 'tablist', 'group', 'toolbar') */
  role?: React.AriaRole;
  /** Active element selector or key change trigger to auto-scroll active item into view */
  activeKey?: string | number | boolean | null;
  /** Extra classes applied to the outer container */
  containerClassName?: string;
  /** Show subtle chevron buttons on hover/focus when content overflows */
  showChevrons?: boolean;
  /** Background color hex used to tint soft edge fade gradients */
  fadeColor?: string;
  /** Optional semantic element wrapper */
  as?: 'div' | 'nav';
}

/**
 * Single-row horizontal scroll strip with:
 * - Zero wrapping (`flex flex-nowrap`) and unclipped focus rings (`py-1 px-0.5`)
 * - Vertical mouse-wheel → horizontal scroll mapping (`preventDefault()` only when scroll moves)
 * - Soft left/right overflow fade masks & optional hover chevron nudges
 * - Pointer drag scrolling & auto-`scrollIntoView` for the active chip
 */
export const HorizontalScrollRow: React.FC<HorizontalScrollRowProps> = ({
  children,
  className = '',
  containerClassName = '',
  ariaLabel,
  role,
  activeKey,
  showChevrons = true,
  fadeColor,
  as = 'div',
  style,
  ...rest
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ active: boolean; startX: number; scrollLeft: number; moved: boolean }>({
    active: false,
    startX: 0,
    scrollLeft: 0,
    moved: false
  });

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateOverflow = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 1);
    setCanScrollRight(maxScroll - el.scrollLeft > 1);
  }, []);

  useEffect(() => {
    updateOverflow();
    const el = scrollerRef.current;
    if (!el) return;

    const handleScroll = () => updateOverflow();
    el.addEventListener('scroll', handleScroll, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateOverflow);
      ro.observe(el);
      if (el.firstElementChild) {
        ro.observe(el.firstElementChild);
      }
    }
    window.addEventListener('resize', updateOverflow);

    return () => {
      el.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', updateOverflow);
      ro?.disconnect();
    };
  }, [updateOverflow]);

  // Keep active item visible inside the single row without scrolling the outer page
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const activeEl = el.querySelector<HTMLElement>(
      '[aria-selected="true"], [aria-current="page"], [aria-current="true"], [aria-pressed="true"], [data-active="true"]'
    );
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
    }
  }, [activeKey]);

  // Map vertical wheel scrolling to horizontal scrolling only when the strip actually overflows
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 1) return;
      const next = Math.max(0, Math.min(maxScroll, el.scrollLeft + e.deltaY));
      if (next !== el.scrollLeft) {
        e.preventDefault();
        el.scrollLeft = next;
      }
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    const el = scrollerRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 1) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      scrollLeft: el.scrollLeft,
      moved: false
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active) return;
    const el = scrollerRef.current;
    if (!el) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) > 4) drag.moved = true;
    if (drag.moved) {
      el.scrollLeft = drag.scrollLeft - dx;
    }
  };

  const endDrag = () => {
    dragStateRef.current.active = false;
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragStateRef.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      dragStateRef.current.moved = false;
    }
  };

  const nudge = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(160, Math.round(el.clientWidth * 0.65)), behavior: 'smooth' });
  };

  const fadeBg = fadeColor ?? 'var(--gm-card, var(--bg-color, #0f172a))';
  const InnerTag = as;

  return (
    <div className={`relative group/scroll min-w-0 max-w-full ${containerClassName}`}>
      {canScrollLeft && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-7 z-10 rounded-l-lg"
          style={{ background: `linear-gradient(to right, ${fadeBg}, transparent)` }}
        />
      )}
      {canScrollRight && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-7 z-10 rounded-r-lg"
          style={{ background: `linear-gradient(to left, ${fadeBg}, transparent)` }}
        />
      )}

      {showChevrons && canScrollLeft && (
        <button
          type="button"
          onClick={() => nudge(-1)}
          aria-label="Scroll left"
          tabIndex={-1}
          className="hidden sm:flex items-center justify-center absolute left-0.5 top-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded-full border shadow-sm opacity-0 group-hover/scroll:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
          style={{
            backgroundColor: fadeBg,
            borderColor: 'var(--gm-border, rgba(148,163,184,0.3))',
            color: 'var(--gm-text, #f8fafc)'
          }}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      )}
      {showChevrons && canScrollRight && (
        <button
          type="button"
          onClick={() => nudge(1)}
          aria-label="Scroll right"
          tabIndex={-1}
          className="hidden sm:flex items-center justify-center absolute right-0.5 top-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded-full border shadow-sm opacity-0 group-hover/scroll:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
          style={{
            backgroundColor: fadeBg,
            borderColor: 'var(--gm-border, rgba(148,163,184,0.3))',
            color: 'var(--gm-text, #f8fafc)'
          }}
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      )}

      <InnerTag
        ref={scrollerRef as React.RefObject<any>}
        aria-label={ariaLabel}
        role={role}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
        onClickCapture={handleClickCapture}
        style={style}
        className={`flex flex-nowrap items-center gap-1.5 overflow-x-auto scrollbar-none py-1 px-0.5 min-w-0 max-w-full [&>*]:shrink-0 [&>*]:whitespace-nowrap ${className}`}
        {...rest}
      >
        {children}
      </InnerTag>
    </div>
  );
};

export default HorizontalScrollRow;
