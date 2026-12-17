import { useEffect, useRef } from 'react';

/**
 * Tasteful Alien X deep-space starfield.
 * Throttled to ~24 FPS with 1.5x DPR cap so slow-drifting stars stay visually silky
 * while using ~75% less CPU/GPU than an uncapped 60-144Hz canvas loop.
 */
export default function Starfield() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let stars = [];
    let rafId = 0;
    let lastDraw = 0;
    const FRAME_MS = 42; // ~24 FPS

    let seed = 10102026;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const buildStars = () => {
      const count = Math.min(105, Math.max(55, Math.floor((width * height) / 17000)));
      stars = Array.from({ length: count }, (_, i) => {
        const isEmerald = i % 29 === 0;
        const isBright = i % 19 === 0;
        return {
          x: rand() * width,
          y: rand() * height,
          r: isBright ? 1.15 + rand() * 0.45 : 0.45 + rand() * 0.7,
          baseAlpha: isBright ? 0.55 + rand() * 0.25 : 0.14 + rand() * 0.34,
          phase: rand() * Math.PI * 2,
          speed: 0.35 + rand() * 0.65,
          vx: (rand() - 0.5) * 0.11,
          vy: -0.04 - rand() * 0.09,
          emerald: isEmerald,
          bright: isBright,
        };
      });
    };

    const draw = (t) => {
      ctx.clearRect(0, 0, width, height);
      const sec = t * 0.001;

      // Batch by constant fillStyle + globalAlpha to avoid ~2,500 rgba() string allocations/sec
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        if (!reducedMotion) {
          s.x += s.vx;
          s.y += s.vy;
          if (s.x < -4) s.x = width + 4;
          else if (s.x > width + 4) s.x = -4;
          if (s.y < -4) s.y = height + 4;
          else if (s.y > height + 4) s.y = -4;
        }

        const twinkle = reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(sec * s.speed + s.phase);
        const alpha = s.baseAlpha * twinkle;

        ctx.fillStyle = s.emerald ? '#5cff7a' : '#ecf2f8';
        ctx.globalAlpha = s.emerald ? alpha * 0.78 : alpha;

        if (s.r < 0.85) {
          const d = s.r * 2;
          ctx.fillRect(s.x - s.r, s.y - s.r, d, d);
        } else {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }

        if (s.bright) {
          ctx.fillStyle = s.emerald ? '#5cff7a' : '#dce8f5';
          ctx.globalAlpha = alpha * (s.emerald ? 0.16 : 0.12);
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildStars();
      draw(performance.now());
    };

    const loop = (t) => {
      rafId = requestAnimationFrame(loop);
      if (t - lastDraw < FRAME_MS || document.body.style.overflow === 'hidden') return;
      lastDraw = t;
      draw(t);
    };

    const onVisibility = () => {
      if (reducedMotion) return;
      if (document.hidden) {
        cancelAnimationFrame(rafId);
      } else {
        lastDraw = 0;
        rafId = requestAnimationFrame(loop);
      }
    };

    resize();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    if (!reducedMotion) {
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none"
    />
  );
}
