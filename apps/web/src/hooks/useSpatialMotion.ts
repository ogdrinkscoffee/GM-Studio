import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import gsap from 'gsap';
import { useAppTheme } from '../context/ThemeContext';
import type { MotionPresetId } from '../types/chess';

/**
 * 60/120fps delta-normalized spatial motion primitives.
 *
 * Every cursor-driven effect writes only GPU-composited channels (`transform`,
 * `translate`, `opacity`) and uses exponential smoothing scaled by frame delta
 * (`1 - exp(-speed * dt)`) so 60Hz, 120Hz, and 144Hz displays move identically.
 */

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function mediaPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * Spatial motion is allowed unless the OS asks for reduced motion, the user
 * enabled Battery Saver, or Motion Quality is set to 'off'.
 */
export function useSpatialMotion(batterySaver = false, presetOverride?: MotionPresetId): boolean {
  const [reduced, setReduced] = useState<boolean>(mediaPrefersReducedMotion);
  const { effectiveMotion } = useAppTheme();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(REDUCED_MOTION_QUERY);
    const onChange = () => setReduced(mq.matches);
    setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolved = presetOverride ?? effectiveMotion;
  return !reduced && !batterySaver && resolved !== 'off';
}

export interface ResolvedMotionState {
  enabled: boolean;
  preset: MotionPresetId;
  tiltMaxDeg: number;
  parallaxMaxPx: number;
  supportsFinePointer: boolean;
}

export function useResolvedMotion(): ResolvedMotionState {
  const { effectiveMotion } = useAppTheme();
  const [finePointer, setFinePointer] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return !window.matchMedia('(pointer: coarse)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(pointer: coarse)');
    const sync = () => setFinePointer(!mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const enabled = effectiveMotion !== 'off';
  return {
    enabled,
    preset: effectiveMotion,
    tiltMaxDeg: effectiveMotion === 'full' ? 5.5 : effectiveMotion === 'subtle' ? 2.8 : 0,
    parallaxMaxPx: effectiveMotion === 'full' ? 14 : effectiveMotion === 'subtle' ? 6 : 0,
    supportsFinePointer: finePointer
  };
}

/**
 * Delta-normalized cursor magnetic pull for every `[data-magnetic]` descendant.
 * Writes individual `translate` CSS property so it composes cleanly with `transform`.
 */
export function useMagneticGroup<T extends HTMLElement>(
  ref: RefObject<T | null>,
  disabled = false,
  strength = 6
): void {
  useEffect(() => {
    const root = ref.current;
    if (!root || disabled) return;

    type Magnet = { x: number; y: number; tx: number; ty: number; el: HTMLElement; rect: DOMRect | null };
    const magnets = new Map<HTMLElement, Magnet>();
    let frame = 0;
    let lastTs = 0;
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

    const tick = (now: number) => {
      frame = 0;
      const dt = lastTs > 0 ? Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000)) : 1 / 60;
      lastTs = now;
      // Exponential smoothing equivalent to ~0.2 per 60fps frame (speed ~14/s)
      const alpha = 1 - Math.exp(-14 * dt);

      let running = false;
      magnets.forEach((m, el) => {
        if (m.x === m.tx && m.y === m.ty) {
          if (m.x === 0 && m.y === 0 && el !== tracking) {
            m.el.style.translate = '';
            magnets.delete(el);
          }
          return;
        }
        m.x += (m.tx - m.x) * alpha;
        m.y += (m.ty - m.y) * alpha;
        if (Math.abs(m.tx - m.x) < 0.06 && Math.abs(m.ty - m.y) < 0.06) {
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
      if (running) {
        frame = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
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
      if (event.pointerType === 'touch') return;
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
  selector?: string;
  stagger?: number;
  distance?: number;
}

/**
 * Choreographed Bento/view load entrance scaled cleanly by Motion Quality preset.
 */
export function useSpatialEntrance<T extends HTMLElement>(options: EntranceOptions = {}) {
  const { effectiveMotion } = useAppTheme();
  const isFull = effectiveMotion === 'full';
  const {
    disabled = effectiveMotion === 'off',
    selector = '[data-gm-enter]',
    stagger = isFull ? 0.05 : 0.035,
    distance = isFull ? 20 : 10
  } = options;
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || disabled) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>(selector));
    if (targets.length === 0) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        targets,
        { opacity: 0, y: distance, rotationX: isFull ? -5 : 0 },
        {
          opacity: 1,
          y: 0,
          rotationX: 0,
          duration: isFull ? 0.65 : 0.42,
          ease: 'power3.out',
          stagger,
          overwrite: false,
          clearProps: 'opacity,transform'
        }
      );
    }, root);

    return () => {
      ctx.revert();
    };
  }, [disabled, selector, stagger, distance, isFull]);

  return ref;
}

/**
 * Combines delta-normalized staggered entrance and cursor magnetic controls
 * respecting reduced-motion, Battery Saver, and Motion Quality settings.
 */
export function useSpatialView<T extends HTMLElement>(options: Omit<EntranceOptions, 'disabled'> = {}) {
  const { settings, effectiveMotion } = useAppTheme();
  const motion = useSpatialMotion(Boolean(settings.batterySaver), effectiveMotion);
  const ref = useSpatialEntrance<T>({ ...options, disabled: !motion });
  useMagneticGroup(ref, !motion, effectiveMotion === 'full' ? 7 : 4);
  return ref;
}
