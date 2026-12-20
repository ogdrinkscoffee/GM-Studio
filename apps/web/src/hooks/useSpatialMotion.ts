import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import gsap from 'gsap';
import { useAppTheme } from '../context/ThemeContext';

/**
 * 2026 spatial motion primitives.
 *
 * Every cursor-driven effect below writes only GPU-composited channels:
 * `transform` (GSAP quickTo) or the individual `translate` property (magnetic
 * pull). Nothing here touches width, height, top, left or box-shadow inside a
 * pointer loop.
 */

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function mediaPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * Spatial motion is allowed unless the OS asks for reduced motion or the user
 * enabled Battery Saver in Studio settings.
 */
export function useSpatialMotion(batterySaver = false): boolean {
  const [reduced, setReduced] = useState<boolean>(mediaPrefersReducedMotion);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(REDUCED_MOTION_QUERY);
    const onChange = () => setReduced(mq.matches);
    setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return !reduced && !batterySaver;
}

/**
 * Cursor-tracking magnetic pull for every `[data-magnetic]` descendant of the
 * given container. Uses a single rAF spring that writes the composited
 * `translate` property, so it composes with (and never overwrites) the 3D
 * `transform` bevel/lift of the button it belongs to.
 */
export function useMagneticGroup<T extends HTMLElement>(
  ref: RefObject<T | null>,
  disabled = false,
  strength = 7
): void {
  useEffect(() => {
    const root = ref.current;
    if (!root || disabled) return;

    type Magnet = { x: number; y: number; tx: number; ty: number; el: HTMLElement; rect: DOMRect | null };
    const magnets = new Map<HTMLElement, Magnet>();
    let frame = 0;
    let tracking: HTMLElement | null = null;

    const magnetFor = (el: HTMLElement): Magnet => {
      let entry = magnets.get(el);
      if (!entry) {
        entry = { x: 0, y: 0, tx: 0, ty: 0, el, rect: null };
        magnets.set(el, entry);
      }
      return entry;
    };

    const invalidateRects = () => {
      magnets.forEach(m => {
        m.rect = null;
      });
    };

    const tick = () => {
      frame = 0;
      let running = false;
      magnets.forEach((m, el) => {
        if (m.x === m.tx && m.y === m.ty) {
          if (m.x === 0 && m.y === 0 && el !== tracking) {
            m.el.style.translate = '';
            magnets.delete(el);
          }
          return;
        }
        m.x += (m.tx - m.x) * 0.2;
        m.y += (m.ty - m.y) * 0.2;
        if (Math.abs(m.tx - m.x) < 0.08 && Math.abs(m.ty - m.y) < 0.08) {
          m.x = m.tx;
          m.y = m.ty;
        } else {
          running = true;
        }
        m.el.style.translate = `${m.x.toFixed(2)}px ${m.y.toFixed(2)}px`;
        if (m.x === 0 && m.y === 0 && el !== tracking) {
          m.el.style.translate = '';
          magnets.delete(el);
        }
      });
      if (running) frame = requestAnimationFrame(tick);
    };

    const start = () => {
      if (frame === 0) frame = requestAnimationFrame(tick);
    };

    const release = () => {
      magnets.forEach(m => {
        m.tx = 0;
        m.ty = 0;
        m.rect = null;
      });
      start();
    };

    const onPointerMove = (event: PointerEvent) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-magnetic]') ?? null;
      if (target !== tracking) {
        if (tracking) {
          const previous = magnets.get(tracking);
          if (previous) {
            previous.tx = 0;
            previous.ty = 0;
            previous.rect = null;
          }
        }
        tracking = target;
        start();
      }
      if (!target) return;
      const magnet = magnetFor(target);
      const rect = magnet.rect ?? (magnet.rect = target.getBoundingClientRect());
      if (rect.width === 0 || rect.height === 0) return;
      magnet.tx = ((event.clientX - rect.left) / rect.width - 0.5) * strength * 2;
      magnet.ty = ((event.clientY - rect.top) / rect.height - 0.5) * strength * 1.35;
      start();
    };

    const onPointerLeave = () => {
      tracking = null;
      release();
    };

    root.addEventListener('pointermove', onPointerMove, { passive: true });
    root.addEventListener('pointerleave', onPointerLeave);
    root.addEventListener('pointercancel', onPointerLeave);
    window.addEventListener('resize', invalidateRects, { passive: true });
    window.addEventListener('scroll', invalidateRects, { passive: true, capture: true });

    return () => {
      root.removeEventListener('pointermove', onPointerMove);
      root.removeEventListener('pointerleave', onPointerLeave);
      root.removeEventListener('pointercancel', onPointerLeave);
      window.removeEventListener('resize', invalidateRects);
      window.removeEventListener('scroll', invalidateRects, { capture: true });
      if (frame) cancelAnimationFrame(frame);
      magnets.forEach(m => {
        m.el.style.translate = '';
      });
      magnets.clear();
    };
  }, [ref, disabled, strength]);
}

interface EntranceOptions {
  disabled?: boolean;
  /** Attribute selector for the staggered nodes. */
  selector?: string;
  stagger?: number;
  distance?: number;
}

/**
 * Choreographed load entrance: opacity + translateY + rotateX on a Power3.out
 * curve, staggered down the DOM. Currently-tweened targets are skipped so a
 * pointer interaction can never fight the intro.
 */
export function useSpatialEntrance<T extends HTMLElement>(options: EntranceOptions = {}) {
  const { disabled = false, selector = '[data-gm-enter]', stagger = 0.055, distance = 24 } = options;
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || disabled) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>(selector));
    if (targets.length === 0) return;

    const tween = gsap.fromTo(
      targets,
      { opacity: 0, y: distance, rotationX: -8 },
      {
        opacity: 1,
        y: 0,
        rotationX: 0,
        duration: 0.85,
        ease: 'power3.out',
        stagger,
        overwrite: false,
        clearProps: 'opacity,transform'
      }
    );

    return () => {
      tween.kill();
      targets.forEach(node => {
        node.style.removeProperty('opacity');
        node.style.removeProperty('transform');
      });
    };
  }, [disabled, selector, stagger, distance]);

  return ref;
}

/**
 * One call to give a whole view the spatial treatment: a perspective stage,
 * the staggered load entrance and the magnetic pull for `[data-magnetic]`
 * controls — all gated on reduced-motion / Battery Saver. Attach the
 * returned ref to the view's root element and add `gm-stage` to its class.
 */
export function useSpatialView<T extends HTMLElement>(options: Omit<EntranceOptions, 'disabled'> = {}) {
  const { settings } = useAppTheme();
  const motion = useSpatialMotion(Boolean(settings.batterySaver));
  const ref = useSpatialEntrance<T>({ ...options, disabled: !motion });
  useMagneticGroup(ref, !motion);
  return ref;
}
