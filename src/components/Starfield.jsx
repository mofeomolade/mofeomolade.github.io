import { useEffect, useRef } from 'react';

/**
 * Tasteful Alien X deep-space starfield with delta-time drift and subtle depth-weighted
 * mouse parallax. Throttled to ~36 FPS with 1.5x DPR cap so star motion stays silky across
 * high-refresh displays while using minimal CPU/GPU.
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
    const FRAME_MS = 27; // ~36 FPS

    // Subtle damped pointer parallax (depth-weighted per star)
    let targetPx = 0;
    let targetPy = 0;
    let smoothPx = 0;
    let smoothPy = 0;

    let seed = 10102026;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const buildStars = () => {
      const count = Math.min(110, Math.max(58, Math.floor((width * height) / 16500)));
      stars = Array.from({ length: count }, (_, i) => {
        const isEmerald = i % 27 === 0;
        const isBright = i % 18 === 0;
        const depth = isBright ? 0.72 + rand() * 0.28 : 0.24 + rand() * 0.56;
        return {
          x: rand() * width,
          y: rand() * height,
          r: isBright ? 1.15 + rand() * 0.45 : 0.45 + rand() * 0.7,
          baseAlpha: isBright ? 0.55 + rand() * 0.25 : 0.14 + rand() * 0.34,
          phase: rand() * Math.PI * 2,
          speed: 0.4 + rand() * 0.7,
          // Velocity in px/sec for refresh-rate-independent drift
          vx: (rand() - 0.5) * 3.0 * depth,
          vy: (-1.0 - rand() * 2.2) * depth,
          depth,
          emerald: isEmerald,
          bright: isBright,
        };
      });
    };

    const draw = (t, dt) => {
      ctx.clearRect(0, 0, width, height);
      const sec = t * 0.001;

      if (!reducedMotion && dt > 0) {
        const k = 1 - Math.exp(-dt * 4.5);
        smoothPx += (targetPx - smoothPx) * k;
        smoothPy += (targetPy - smoothPy) * k;
      }

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        if (!reducedMotion && dt > 0) {
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          if (s.x < -14) s.x = width + 14;
          else if (s.x > width + 14) s.x = -14;
          if (s.y < -14) s.y = height + 14;
          else if (s.y > height + 14) s.y = -14;
        }

        const px = s.x + smoothPx * s.depth * 11;
        const py = s.y + smoothPy * s.depth * 11;
        const twinkle = reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(sec * s.speed + s.phase);
        const alpha = s.baseAlpha * twinkle;

        ctx.fillStyle = s.emerald ? '#5cff7a' : '#ecf2f8';
        ctx.globalAlpha = s.emerald ? alpha * 0.82 : alpha;

        if (s.r < 0.85) {
          const d = s.r * 2;
          ctx.fillRect(px - s.r, py - s.r, d, d);
        } else {
          ctx.beginPath();
          ctx.arc(px, py, s.r, 0, Math.PI * 2);
          ctx.fill();
        }

        if (s.bright) {
          ctx.fillStyle = s.emerald ? '#5cff7a' : '#dce8f5';
          ctx.globalAlpha = alpha * (s.emerald ? 0.18 : 0.12);
          ctx.beginPath();
          ctx.arc(px, py, s.r * 3.1, 0, Math.PI * 2);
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
      draw(performance.now(), 0);
    };

    const loop = (t) => {
      rafId = requestAnimationFrame(loop);
      if (document.body.style.overflow === 'hidden') {
        lastDraw = t;
        return;
      }
      if (lastDraw && t - lastDraw < FRAME_MS) return;
      const dt = lastDraw ? Math.min(0.06, Math.max(0, (t - lastDraw) * 0.001)) : 0;
      lastDraw = t;
      draw(t, dt);
    };

    const onPointerMove = (e) => {
      if (reducedMotion || width <= 0 || height <= 0) return;
      targetPx = (e.clientX / width - 0.5) * -2;
      targetPy = (e.clientY / height - 0.5) * -2;
    };

    const onPointerLeave = () => {
      targetPx = 0;
      targetPy = 0;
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
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibility);
    if (!reducedMotion) {
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onPointerLeave);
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
