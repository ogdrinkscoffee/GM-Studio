import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import confetti from 'canvas-confetti';
import { MoveImpactFxMode, PieceColor } from '../types/chess';

export interface BoardParticleHandle {
  emitCaptureBurst: (
    x: number,
    y: number,
    pieceType?: string,
    color?: PieceColor,
    options?: { squareSize?: number }
  ) => void;
  emitCheckmateShockwave: (
    x: number,
    y: number,
    options?: { squareSize?: number }
  ) => void;
  clear: () => void;
}

interface BoardParticleCanvasProps {
  impactMode?: MoveImpactFxMode;
  className?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  decay: number;
  rotation: number;
  vRot: number;
  kind: 'shard' | 'spark' | 'ring' | 'crown_spark';
  sides?: number;
  maxRadius?: number;
  currentRadius?: number;
}

const WHITE_SHARD_PALETTE = ['#ffffff', '#f8fafc', '#fef08a', '#f59e0b', '#e2e8f0'];
const BLACK_SHARD_PALETTE = ['#0f172a', '#1e293b', '#334155', '#f43f5e', '#fb7185'];
const CHECKMATE_PALETTE = ['#fbbf24', '#f59e0b', '#10b981', '#38bdf8', '#ffffff'];

export const BoardParticleCanvas = forwardRef<BoardParticleHandle, BoardParticleCanvasProps>(
  ({ impactMode = 'subtle', className = '' }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const particlesRef = useRef<Particle[]>([]);
    const animFrameRef = useRef<number | null>(null);

    const prefersReducedMotion = () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isEnabled = impactMode !== 'off';

    const renderFrame = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) {
        animFrameRef.current = null;
        return;
      }
      if (typeof document !== 'undefined' && document.hidden) {
        animFrameRef.current = null;
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        animFrameRef.current = null;
        return;
      }

      const dpr = dprRef.current;
      const logicalW = canvas.width / dpr;
      const logicalH = canvas.height / dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, logicalW, logicalH);

      const particles = particlesRef.current;
      if (particles.length === 0) {
        ctx.globalAlpha = 1;
        animFrameRef.current = null;
        return;
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];

        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.vy += 0.12; // gentle gravity
        p.rotation += p.vRot;
        p.alpha -= p.decay;

        if (p.kind === 'ring') {
          p.currentRadius = (p.currentRadius ?? 0) + (p.maxRadius ?? 40) * 0.08;
        }

        if (p.alpha <= 0.01) {
          // O(1) swap-pop removal avoids shifting the rest of the array
          const lastIdx = particles.length - 1;
          particles[i] = particles[lastIdx];
          particles.pop();
          continue;
        }

        const clampedAlpha = p.alpha < 0 ? 0 : p.alpha > 1 ? 1 : p.alpha;

        if (p.kind === 'ring') {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.globalAlpha = clampedAlpha;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.currentRadius ?? p.size, 0, Math.PI * 2);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, p.size * clampedAlpha);
          ctx.stroke();
        } else if (p.kind === 'spark' || p.kind === 'crown_spark') {
          // Dual concentric fill simulates soft glow without expensive per-particle shadowBlur
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = clampedAlpha * 0.28;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = clampedAlpha;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Shard (rotated triangle fragment) using direct transform instead of save/restore
          const cos = Math.cos(p.rotation) * dpr;
          const sin = Math.sin(p.rotation) * dpr;
          ctx.setTransform(cos, sin, -sin, cos, p.x * dpr, p.y * dpr);
          ctx.globalAlpha = clampedAlpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          const s = p.size;
          ctx.moveTo(-s, -s * 0.7);
          ctx.lineTo(s * 1.2, -s * 0.3);
          ctx.lineTo(s * 0.4, s * 0.9);
          ctx.closePath();
          ctx.fill();
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;

      if (particlesRef.current.length > 0) {
        animFrameRef.current = requestAnimationFrame(renderFrame);
      } else {
        animFrameRef.current = null;
      }
    }, []);

    const dprRef = useRef<number>(1);

    const startAnimationLoop = useCallback(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (animFrameRef.current === null) {
        animFrameRef.current = requestAnimationFrame(renderFrame);
      }
    }, [renderFrame]);

    // Handle high-DPI scaling (clamped to 2x) with RAF-coalesced ResizeObserver & visibility pause
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      let resizeRaf = 0;

      const resize = () => {
        resizeRaf = 0;
        const rect = canvas.getBoundingClientRect();
        const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
        dprRef.current = dpr;
        if (rect.width > 0 && rect.height > 0) {
          const nextW = Math.round(rect.width * dpr);
          const nextH = Math.round(rect.height * dpr);
          if (canvas.width !== nextW || canvas.height !== nextH) {
            canvas.width = nextW;
            canvas.height = nextH;
          }
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          }
        }
      };

      const scheduleResize = () => {
        if (!resizeRaf) resizeRaf = requestAnimationFrame(resize);
      };

      const onVisibilityChange = () => {
        if (document.hidden) {
          if (animFrameRef.current !== null) {
            cancelAnimationFrame(animFrameRef.current);
            animFrameRef.current = null;
          }
        } else if (particlesRef.current.length > 0) {
          startAnimationLoop();
        }
      };

      resize();
      let ro: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(scheduleResize);
        ro.observe(canvas);
      }
      window.addEventListener('resize', scheduleResize, { passive: true });
      document.addEventListener('visibilitychange', onVisibilityChange);
      return () => {
        if (resizeRaf) cancelAnimationFrame(resizeRaf);
        ro?.disconnect();
        window.removeEventListener('resize', scheduleResize);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        if (animFrameRef.current !== null) {
          cancelAnimationFrame(animFrameRef.current);
          animFrameRef.current = null;
        }
      };
    }, [startAnimationLoop]);

    useImperativeHandle(
      ref,
      () => ({
        emitCaptureBurst: (x, y, pieceType = 'p', color = 'b', options) => {
          if (!isEnabled || prefersReducedMotion()) return;
          const canvas = canvasRef.current;
          if (!canvas) return;

          const pt = pieceType.toLowerCase();
          const isQueen = pt === 'q' || pt === 'z';
          const isMajor = pt === 'r' || pt === 'c' || pt === 'a';
          const isMinor = pt === 'b' || pt === 'n' || pt === 'e' || pt === 'f' || pt === 'o' || pt === 'm';

          const intensityScale = impactMode === 'arcade' ? 1.4 : 0.85;
          const baseCount = isQueen ? 28 : isMajor ? 20 : isMinor ? 14 : 10;
          const shardCount = Math.round(baseCount * intensityScale);
          const sparkCount = Math.round((baseCount * 0.6) * intensityScale);

          const palette = color === 'w' ? WHITE_SHARD_PALETTE : BLACK_SHARD_PALETTE;
          const sqRadius = options?.squareSize ? options.squareSize * 0.45 : 32;

          const newParticles: Particle[] = [];

          // 1. Expanding shockwave ring
          newParticles.push({
            x,
            y,
            vx: 0,
            vy: 0,
            size: isQueen ? 3.5 : 2,
            color: isQueen ? '#fbbf24' : color === 'w' ? '#f8fafc' : '#f43f5e',
            alpha: 0.85,
            decay: 0.045,
            rotation: 0,
            vRot: 0,
            kind: 'ring',
            maxRadius: sqRadius * (isQueen ? 1.8 : 1.2),
            currentRadius: 6
          });

          if (isQueen || (isMajor && impactMode === 'arcade')) {
            newParticles.push({
              x,
              y,
              vx: 0,
              vy: 0,
              size: 1.5,
              color: '#38bdf8',
              alpha: 0.7,
              decay: 0.038,
              rotation: 0,
              vRot: 0,
              kind: 'ring',
              maxRadius: sqRadius * 2.2,
              currentRadius: 10
            });
          }

          // 2. Kinetic Shards
          for (let i = 0; i < shardCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 2.5 + Math.random() * (isQueen ? 8.5 : isMajor ? 6.5 : 4.5);
            newParticles.push({
              x: x + (Math.random() - 0.5) * 8,
              y: y + (Math.random() - 0.5) * 8,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 1.2,
              size: 2.5 + Math.random() * (isQueen ? 4.5 : 3.2),
              color: palette[Math.floor(Math.random() * palette.length)],
              alpha: 1.0,
              decay: 0.022 + Math.random() * 0.02,
              rotation: Math.random() * Math.PI * 2,
              vRot: (Math.random() - 0.5) * 0.35,
              kind: 'shard'
            });
          }

          // 3. Glowing Sparks
          for (let i = 0; i < sparkCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 4.0 + Math.random() * 7.0;
            newParticles.push({
              x,
              y,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 1.5,
              size: 1.2 + Math.random() * 2.2,
              color: isQueen ? '#fef08a' : palette[0],
              alpha: 0.95,
              decay: 0.03 + Math.random() * 0.025,
              rotation: 0,
              vRot: 0,
              kind: 'spark'
            });
          }

          particlesRef.current.push(...newParticles);
          startAnimationLoop();
        },

        emitCheckmateShockwave: (x, y, options) => {
          if (!isEnabled || prefersReducedMotion()) return;
          const canvas = canvasRef.current;
          if (!canvas) return;

          const sqRadius = options?.squareSize ? options.squareSize * 0.55 : 40;
          const newParticles: Particle[] = [];

          // Multi-stage golden shockwave rings
          for (let r = 0; r < 3; r++) {
            newParticles.push({
              x,
              y,
              vx: 0,
              vy: 0,
              size: 3.5 - r * 0.5,
              color: r === 0 ? '#fbbf24' : r === 1 ? '#10b981' : '#f59e0b',
              alpha: 0.95 - r * 0.15,
              decay: 0.025 - r * 0.004,
              rotation: 0,
              vRot: 0,
              kind: 'ring',
              maxRadius: sqRadius * (2.4 + r * 1.2),
              currentRadius: 8 + r * 12
            });
          }

          // 36 Crown Embers radiating outward
          for (let i = 0; i < 36; i++) {
            const angle = (i / 36) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
            const speed = 3.5 + Math.random() * 7.5;
            newParticles.push({
              x,
              y,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 1.0,
              size: 2.0 + Math.random() * 3.0,
              color: CHECKMATE_PALETTE[i % CHECKMATE_PALETTE.length],
              alpha: 1.0,
              decay: 0.018 + Math.random() * 0.015,
              rotation: 0,
              vRot: 0,
              kind: 'crown_spark'
            });
          }

          particlesRef.current.push(...newParticles);
          startAnimationLoop();

          // Celebratory victory confetti rain (high-gravity, elegant palette)
          try {
            const rect = canvas.getBoundingClientRect();
            const originX = (rect.left + x) / window.innerWidth;
            const originY = (rect.top + y) / window.innerHeight;

            confetti({
              particleCount: impactMode === 'arcade' ? 65 : 45,
              spread: 80,
              origin: {
                x: Math.max(0.1, Math.min(0.9, originX)),
                y: Math.max(0.1, Math.min(0.9, originY))
              },
              colors: ['#fbbf24', '#f59e0b', '#10b981', '#3b82f6', '#ec4899'],
              gravity: 1.1,
              ticks: 240
            });
          } catch {
            // ignore confetti in test environments
          }
        },

        clear: () => {
          particlesRef.current = [];
          const canvas = canvasRef.current;
          if (canvas) {
            const ctx = canvas.getContext('2d');
            if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
          }
          if (animFrameRef.current) {
            cancelAnimationFrame(animFrameRef.current);
            animFrameRef.current = null;
          }
        }
      }),
      [isEnabled, impactMode, startAnimationLoop]
    );

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`absolute inset-0 z-20 pointer-events-none w-full h-full ${className}`}
      />
    );
  }
);

BoardParticleCanvas.displayName = 'BoardParticleCanvas';
