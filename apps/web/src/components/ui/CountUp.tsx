import React, { useEffect, useRef, useState } from 'react';
import { useAppTheme } from '../../context/ThemeContext';

interface CountUpProps {
  value: number;
  decimals?: number;
  durationMs?: number;
  prefix?: string;
  suffix?: string;
  /** Render explicit '+' prefix for positive numbers. */
  showPlus?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * React Bits inspired numeric telemetry counter with strict `tabular-nums`,
 * 60/120fps requestAnimationFrame interpolation, and 0ms instant fallback under
 * Off motion preset, Battery Saver, or `prefers-reduced-motion: reduce`.
 */
export const CountUp: React.FC<CountUpProps> = ({
  value,
  decimals = 0,
  durationMs,
  prefix = '',
  suffix = '',
  showPlus = false,
  className = '',
  style
}) => {
  const { effectiveMotion } = useAppTheme();
  const safeTarget = Number.isFinite(value) ? value : 0;
  const resolvedDuration =
    effectiveMotion === 'off'
      ? 0
      : durationMs ?? (effectiveMotion === 'full' ? 520 : 340);

  const [displayValue, setDisplayValue] = useState<number>(safeTarget);
  const currentRef = useRef<number>(safeTarget);

  useEffect(() => {
    if (resolvedDuration <= 0 || currentRef.current === safeTarget) {
      currentRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    const from = currentRef.current;
    const delta = safeTarget - from;
    const startTs = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const elapsed = now - startTs;
      const t = Math.min(1, elapsed / resolvedDuration);
      // Smooth cubic ease-out tuned for crisp 60/120Hz settle
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from + delta * eased;
      currentRef.current = next;
      setDisplayValue(next);

      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        currentRef.current = safeTarget;
        setDisplayValue(safeTarget);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [safeTarget, resolvedDuration]);

  const rounded =
    decimals > 0
      ? displayValue.toFixed(decimals)
      : String(Math.round(displayValue));
  const signPrefix = showPlus && Math.round(displayValue) > 0 && !rounded.startsWith('+') ? '+' : '';

  return (
    <span className={`tabular-nums ${className}`} style={style}>
      {prefix}
      {signPrefix}
      {rounded}
      {suffix}
    </span>
  );
};
