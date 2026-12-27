import React, { useEffect, useRef } from 'react';
import { useAppTheme } from '../../context/ThemeContext';
import { useResolvedMotion } from '../../hooks/useSpatialMotion';
import type { AppThemeConfig } from '../../theme/themes';
import type { AppThemeId, MotionPresetId, WallpaperEffectId } from '../../types/chess';

export const DEFAULT_WALLPAPER_BY_THEME: Record<AppThemeId, Exclude<WallpaperEffectId, 'auto'>> = {
  studio_charcoal: 'aurora',
  lichess_obsidian: 'grain',
  emerald_studio: 'aurora',
  royal_velvet: 'beams',
  abyssal_slate: 'aurora',
  ink_vermilion: 'grain',
  nordic_moss: 'aurora',
  smoked_onyx: 'beams',
  honeycomb: 'caustics',
  coral_reef: 'caustics',
  liquid_chrome: 'beams',
  carbon_volt: 'grid',
  cosmic_nebula: 'starfield',
  blueprint: 'grid'
};

const MATTE_THEMES = new Set<AppThemeId>(['studio_charcoal', 'lichess_obsidian']);

const GRAIN_SVG_URL = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="2" stitchTiles="stitch"/></filter><rect width="160" height="160" filter="url(#n)" opacity="0.88"/></svg>'
)}")`;

const GRID_MASK =
  'radial-gradient(ellipse 84% 78% at 50% 48%, rgba(0,0,0,0.96) 0%, rgba(0,0,0,0.52) 60%, transparent 94%)';

export function resolveWallpaperEffect(
  themeId: AppThemeId,
  configured?: WallpaperEffectId
): Exclude<WallpaperEffectId, 'auto'> {
  if (!configured || configured === 'auto') {
    return DEFAULT_WALLPAPER_BY_THEME[themeId] ?? 'aurora';
  }
  return configured;
}

export interface WallpaperLayersProps {
  theme: AppThemeConfig;
  effect?: WallpaperEffectId;
  intensityPercent?: number;
  enableFilmGrain?: boolean;
  effectiveMotion: MotionPresetId;
  compact?: boolean;
}

/**
 * Shared GPU-composited wallpaper layer renderer used both by the full-screen
 * AmbientWallpaper backdrop and the live preview inside SettingsModal.
 */
export const WallpaperLayers: React.FC<WallpaperLayersProps> = ({
  theme,
  effect = 'auto',
  intensityPercent = 65,
  enableFilmGrain = true,
  effectiveMotion,
  compact = false
}) => {
  const resolvedEffect = resolveWallpaperEffect(theme.id, effect);
  const rawIntensity =
    typeof intensityPercent === 'number' && Number.isFinite(intensityPercent)
      ? Math.max(0, Math.min(100, intensityPercent))
      : 65;

  const matteScale = MATTE_THEMES.has(theme.id) ? 0.78 : 1;
  const lightModeScale = theme.mode === 'light' ? 0.85 : 1;
  const motionScale = effectiveMotion === 'full' ? 1.15 : 1;
  const intensity = (rawIntensity / 100) * matteScale * lightModeScale * motionScale;

  const a1 = theme.accentHex;
  const a2 = theme.accent2Hex;
  const animateLayers = effectiveMotion !== 'off';
  const showGrain = enableFilmGrain !== false;
  const grainOpacity =
    (resolvedEffect === 'grain'
      ? theme.mode === 'light'
        ? 0.085
        : 0.115
      : theme.mode === 'light'
      ? 0.055
      : 0.08) *
    (0.45 + 0.55 * (rawIntensity / 100));

  return (
    <>
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          opacity: intensity > 0 ? 1 : 0,
          transition: effectiveMotion === 'off' ? 'none' : 'opacity 220ms ease'
        }}
      >
        {resolvedEffect === 'aurora' && (
          <>
            <div
              className={animateLayers ? 'gm-wall-aurora-a' : undefined}
              style={{
                position: 'absolute',
                inset: '-14% -12% auto -12%',
                height: '72%',
                opacity: Math.min(0.82, 0.72 * intensity),
                backgroundImage: `radial-gradient(ellipse 64% 60% at 22% 28%, ${a1}7a 0%, ${a1}2e 45%, transparent 76%)`
              }}
            />
            <div
              className={animateLayers ? 'gm-wall-aurora-b' : undefined}
              style={{
                position: 'absolute',
                inset: 'auto -12% -16% -12%',
                height: '72%',
                opacity: Math.min(0.78, 0.68 * intensity),
                backgroundImage: `radial-gradient(ellipse 66% 58% at 78% 72%, ${a2}74 0%, ${a2}2a 46%, transparent 78%)`
              }}
            />
          </>
        )}

        {resolvedEffect === 'beams' && (
          <>
            <div
              className={animateLayers ? 'gm-wall-beams' : undefined}
              style={{
                position: 'absolute',
                inset: '-20%',
                opacity: Math.min(0.74, 0.64 * intensity),
                backgroundImage: `linear-gradient(122deg, transparent 14%, ${a1}66 32%, transparent 46%, ${a2}58 64%, transparent 82%)`
              }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                opacity: Math.min(0.55, 0.45 * intensity),
                backgroundImage: `radial-gradient(ellipse 58% 48% at 78% 20%, ${a2}52 0%, transparent 72%)`
              }}
            />
          </>
        )}

        {resolvedEffect === 'grid' && (
          <div
            className={animateLayers ? 'gm-wall-grid' : undefined}
            style={{
              position: 'absolute',
              inset: '-32px',
              opacity: Math.min(0.78, 0.68 * intensity),
              backgroundImage: [
                `linear-gradient(to right, ${a1}54 1px, transparent 1px)`,
                `linear-gradient(to bottom, ${a2}44 1px, transparent 1px)`,
                `radial-gradient(ellipse 70% 60% at 50% 45%, ${a1}26 0%, transparent 72%)`
              ].join(', '),
              backgroundSize: compact ? '24px 24px, 24px 24px, 100% 100%' : '44px 44px, 44px 44px, 100% 100%',
              WebkitMaskImage: GRID_MASK,
              maskImage: GRID_MASK
            }}
          />
        )}

        {resolvedEffect === 'starfield' && (
          <>
            <div
              className={animateLayers ? 'gm-wall-starfield' : undefined}
              style={{
                position: 'absolute',
                inset: '-16px',
                opacity: Math.min(0.95, 0.85 * intensity),
                backgroundImage: [
                  `radial-gradient(1.6px 1.6px at 14% 22%, ${a1}f0 99%, transparent 100%)`,
                  `radial-gradient(1.4px 1.4px at 38% 12%, ${a2}eb 99%, transparent 100%)`,
                  `radial-gradient(1.8px 1.8px at 66% 28%, ${a1}e0 99%, transparent 100%)`,
                  `radial-gradient(1.4px 1.4px at 84% 58%, ${a2}eb 99%, transparent 100%)`,
                  `radial-gradient(1.6px 1.6px at 24% 76%, ${a2}d8 99%, transparent 100%)`,
                  `radial-gradient(1.3px 1.3px at 56% 84%, ${a1}d8 99%, transparent 100%)`,
                  `radial-gradient(1.2px 1.2px at 90% 18%, ${a1}c8 99%, transparent 100%)`
                ].join(', '),
                backgroundSize: compact ? '140px 140px' : '220px 220px'
              }}
            />
            <div
              className={animateLayers ? 'gm-wall-aurora-a' : undefined}
              style={{
                position: 'absolute',
                inset: 0,
                opacity: Math.min(0.58, 0.48 * intensity),
                backgroundImage: `radial-gradient(ellipse 68% 58% at 68% 26%, ${a2}5c 0%, transparent 74%)`
              }}
            />
          </>
        )}

        {resolvedEffect === 'caustics' && (
          <div
            className={animateLayers ? 'gm-wall-caustics' : undefined}
            style={{
              position: 'absolute',
              inset: '-12%',
              opacity: Math.min(0.76, 0.66 * intensity),
              backgroundImage: [
                `radial-gradient(ellipse 46% 36% at 28% 32%, ${a1}6c 0%, transparent 66%)`,
                `radial-gradient(ellipse 42% 38% at 72% 62%, ${a2}64 0%, transparent 68%)`,
                `radial-gradient(ellipse 38% 30% at 52% 48%, ${a1}48 0%, transparent 62%)`
              ].join(', ')
            }}
          />
        )}

        {resolvedEffect === 'grain' && (
          <div
            className={animateLayers ? 'gm-wall-aurora-a' : undefined}
            style={{
              position: 'absolute',
              inset: 0,
              opacity: Math.min(0.58, 0.48 * intensity),
              backgroundImage: `radial-gradient(ellipse 74% 60% at 50% 22%, ${a1}54 0%, ${a2}2c 48%, transparent 78%)`
            }}
          />
        )}
      </div>

      {/* Monochrome static SVG film grain texture */}
      {showGrain && (
        <div
          data-gm-film-grain="on"
          style={{
            position: 'absolute',
            inset: 0,
            opacity: grainOpacity,
            backgroundImage: GRAIN_SVG_URL,
            backgroundRepeat: 'repeat',
            backgroundSize: '160px 160px',
            mixBlendMode: theme.mode === 'light' ? 'multiply' : 'screen'
          }}
        />
      )}
    </>
  );
};

/**
 * Pure CSS + GPU-composited (`transform` & `opacity` only) ambient wallpaper
 * with desktop cursor parallax and optional monochrome SVG film grain.
 * Hard-stops motion to 0ms static state under Motion Off, Battery Saver, or
 * OS `prefers-reduced-motion: reduce`. Zero `backdrop-filter` blur over canvas.
 */
export const AmbientWallpaper: React.FC = () => {
  const { theme, settings, effectiveMotion } = useAppTheme();
  const motion = useResolvedMotion();
  const parallaxRef = useRef<HTMLDivElement>(null);

  const rawIntensity =
    typeof settings.wallpaperIntensity === 'number' && Number.isFinite(settings.wallpaperIntensity)
      ? Math.max(0, Math.min(100, settings.wallpaperIntensity))
      : 65;

  const parallaxActive =
    motion.enabled &&
    motion.supportsFinePointer &&
    settings.enableParallax !== false &&
    rawIntensity > 0;

  useEffect(() => {
    const layer = parallaxRef.current;
    if (!layer) return;

    if (!parallaxActive || motion.parallaxMaxPx <= 0) {
      layer.style.transform = 'translate3d(0px, 0px, 0)';
      return;
    }

    let raf = 0;
    let lastTs = 0;
    let curX = 0;
    let curY = 0;
    let tgtX = 0;
    let tgtY = 0;
    const maxPx = motion.parallaxMaxPx;

    const tick = (now: number) => {
      raf = 0;
      const dt = lastTs > 0 ? Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000)) : 1 / 60;
      lastTs = now;
      const alpha = 1 - Math.exp(-8.5 * dt);

      curX += (tgtX - curX) * alpha;
      curY += (tgtY - curY) * alpha;

      const settled = Math.abs(tgtX - curX) < 0.04 && Math.abs(tgtY - curY) < 0.04;
      if (settled) {
        curX = tgtX;
        curY = tgtY;
      }

      layer.style.transform = `translate3d(${curX.toFixed(2)}px, ${curY.toFixed(2)}px, 0)`;

      if (!settled) {
        raf = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
    };

    const start = () => {
      if (raf === 0) raf = requestAnimationFrame(tick);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      const nx = (e.clientX / vw - 0.5) * 2;
      const ny = (e.clientY / vh - 0.5) * 2;
      tgtX = -nx * maxPx;
      tgtY = -ny * maxPx;
      start();
    };

    const onReset = () => {
      tgtX = 0;
      tgtY = 0;
      start();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onReset);
    window.addEventListener('blur', onReset);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onReset);
      window.removeEventListener('blur', onReset);
      if (raf) cancelAnimationFrame(raf);
      layer.style.transform = 'translate3d(0px, 0px, 0)';
    };
  }, [parallaxActive, motion.parallaxMaxPx]);

  return (
    <div
      aria-hidden="true"
      data-gm-wallpaper={resolveWallpaperEffect(theme.id, settings.wallpaperEffect)}
      className="fixed inset-0 -z-10 pointer-events-none overflow-hidden select-none"
      style={{
        backgroundColor: 'var(--bg-color)',
        backgroundImage: 'var(--bg-gradient)',
        transform: 'translateZ(0)'
      }}
    >
      {/* Oversized GPU parallax container prevents edge gaps during cursor shift */}
      <div
        ref={parallaxRef}
        className="absolute -inset-6 pointer-events-none"
        style={{
          willChange: parallaxActive ? 'transform' : 'auto'
        }}
      >
        <WallpaperLayers
          theme={theme}
          effect={settings.wallpaperEffect}
          intensityPercent={rawIntensity}
          enableFilmGrain={settings.enableFilmGrain}
          effectiveMotion={effectiveMotion}
        />
      </div>
    </div>
  );
};
