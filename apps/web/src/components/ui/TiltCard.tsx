import React, { useEffect, useRef } from 'react';
import { useAppTheme } from '../../context/ThemeContext';
import { useResolvedMotion } from '../../hooks/useSpatialMotion';

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  /** Maximum tilt deflection override in degrees (defaults to resolved motion preset). */
  maxTiltDeg?: number;
}

/**
 * Aceternity 3d-card inspired perspective wrapper with a crisp 1px
 * cursor-tracking hairline highlight and subtle surface spotlight sweep.
 * Animates strictly `transform` & `opacity` via a delta-normalized 60/120fps
 * rAF loop, and hard-disables to static when Motion Quality is Off, Battery
 * Saver is on, or Tilt is disabled.
 */
export const TiltCard: React.FC<TiltCardProps> = ({
  children,
  className = '',
  style,
  disabled = false,
  maxTiltDeg
}) => {
  const { theme, settings, effectiveMotion } = useAppTheme();
  const motion = useResolvedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const borderSheenRef = useRef<HTMLDivElement>(null);
  const surfaceSheenRef = useRef<HTMLDivElement>(null);

  const active =
    !disabled &&
    motion.enabled &&
    motion.supportsFinePointer &&
    settings.enable3dTilt !== false;

  const limitDeg = maxTiltDeg ?? motion.tiltMaxDeg;
  const targetScaleActive = effectiveMotion === 'full' ? 1.014 : 1.006;

  useEffect(() => {
    const el = cardRef.current;
    if (!el || !active || limitDeg <= 0) {
      if (el) el.style.transform = '';
      if (borderSheenRef.current) borderSheenRef.current.style.opacity = '0';
      if (surfaceSheenRef.current) surfaceSheenRef.current.style.opacity = '0';
      return;
    }

    let raf = 0;
    let lastTs = 0;
    let curRx = 0;
    let curRy = 0;
    let curScale = 1;
    let curMx = 50;
    let curMy = 50;
    let curOpacity = 0;

    let tgtRx = 0;
    let tgtRy = 0;
    let tgtScale = 1;
    let tgtMx = 50;
    let tgtMy = 50;
    let tgtOpacity = 0;
    let cachedRect: DOMRect | null = null;

    const tick = (now: number) => {
      raf = 0;
      const dt = lastTs > 0 ? Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000)) : 1 / 60;
      lastTs = now;
      const alpha = 1 - Math.exp(-15 * dt);

      curRx += (tgtRx - curRx) * alpha;
      curRy += (tgtRy - curRy) * alpha;
      curScale += (tgtScale - curScale) * alpha;
      curMx += (tgtMx - curMx) * alpha;
      curMy += (tgtMy - curMy) * alpha;
      curOpacity += (tgtOpacity - curOpacity) * alpha;

      const settled =
        Math.abs(tgtRx - curRx) < 0.015 &&
        Math.abs(tgtRy - curRy) < 0.015 &&
        Math.abs(tgtScale - curScale) < 0.0008 &&
        Math.abs(tgtOpacity - curOpacity) < 0.01;

      if (settled) {
        curRx = tgtRx;
        curRy = tgtRy;
        curScale = tgtScale;
        curMx = tgtMx;
        curMy = tgtMy;
        curOpacity = tgtOpacity;
      }

      if (curRx === 0 && curRy === 0 && curScale === 1) {
        el.style.transform = '';
      } else {
        el.style.transform = `perspective(1000px) rotateX(${curRx.toFixed(3)}deg) rotateY(${curRy.toFixed(3)}deg) scale3d(${curScale.toFixed(4)}, ${curScale.toFixed(4)}, 1)`;
      }

      const mxStr = `${curMx.toFixed(1)}%`;
      const myStr = `${curMy.toFixed(1)}%`;
      if (borderSheenRef.current) {
        borderSheenRef.current.style.opacity = curOpacity.toFixed(3);
        borderSheenRef.current.style.setProperty('--tilt-mx', mxStr);
        borderSheenRef.current.style.setProperty('--tilt-my', myStr);
      }
      if (surfaceSheenRef.current) {
        surfaceSheenRef.current.style.opacity = (curOpacity * (effectiveMotion === 'full' ? 0.16 : 0.09)).toFixed(3);
        surfaceSheenRef.current.style.setProperty('--tilt-mx', mxStr);
        surfaceSheenRef.current.style.setProperty('--tilt-my', myStr);
      }

      if (!settled) {
        raf = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
    };

    const start = () => {
      if (raf === 0) raf = requestAnimationFrame(tick);
    };

    const invalidateRect = () => {
      cachedRect = null;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const rect = cachedRect ?? (cachedRect = el.getBoundingClientRect());
      if (rect.width === 0 || rect.height === 0) return;
      const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      tgtRy = (px - 0.5) * 2 * limitDeg;
      tgtRx = (0.5 - py) * 2 * limitDeg;
      tgtScale = targetScaleActive;
      tgtMx = px * 100;
      tgtMy = py * 100;
      tgtOpacity = 1;
      start();
    };

    const onPointerLeave = () => {
      cachedRect = null;
      tgtRx = 0;
      tgtRy = 0;
      tgtScale = 1;
      tgtOpacity = 0;
      start();
    };

    el.addEventListener('pointermove', onPointerMove, { passive: true });
    el.addEventListener('pointerleave', onPointerLeave);
    el.addEventListener('pointercancel', onPointerLeave);
    window.addEventListener('resize', invalidateRect, { passive: true });
    window.addEventListener('scroll', invalidateRect, { passive: true, capture: true });

    return () => {
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerleave', onPointerLeave);
      el.removeEventListener('pointercancel', onPointerLeave);
      window.removeEventListener('resize', invalidateRect);
      window.removeEventListener('scroll', invalidateRect, { capture: true });
      if (raf) cancelAnimationFrame(raf);
      el.style.transform = '';
      if (borderSheenRef.current) borderSheenRef.current.style.opacity = '0';
      if (surfaceSheenRef.current) surfaceSheenRef.current.style.opacity = '0';
    };
  }, [active, limitDeg, targetScaleActive, effectiveMotion]);

  return (
    <div
      ref={cardRef}
      className={`relative ${active ? 'will-change-transform' : ''} ${className}`}
      style={style}
    >
      {children}
      {active && (
        <>
          <div
            ref={surfaceSheenRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit]"
            style={{
              opacity: 0,
              background: `radial-gradient(320px circle at var(--tilt-mx, 50%) var(--tilt-my, 50%), ${theme.accentHex}, ${theme.accent2Hex} 45%, transparent 76%)`
            }}
          />
          <div
            ref={borderSheenRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit] p-[1px]"
            style={{
              opacity: 0,
              background: `radial-gradient(240px circle at var(--tilt-mx, 50%) var(--tilt-my, 50%), ${theme.accentHex}, ${theme.accent2Hex} 42%, transparent 74%)`,
              WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
              WebkitMaskComposite: 'xor',
              mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
              maskComposite: 'exclude'
            }}
          />
        </>
      )}
    </div>
  );
};
