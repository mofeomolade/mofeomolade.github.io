import { useEffect, useRef } from 'react';

/**
 * Tasteful Alien X deep-space starfield.
 * Renders crisp pinpoint stars gently drifting in pure obsidian void — calm,
 * non-distracting, and automatically pauses when reduced motion is enabled or tab is hidden.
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

    // Deterministic pseudo-random so the constellation feels intentional and balanced
    let seed = 10102026;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const buildStars = () => {
      const count = Math.min(130, Math.max(65, Math.floor((width * height) / 14500)));
      stars = Array.from({ length: count }, (_, i) => {
        const isEmerald = i % 29 === 0; // rare, whisper-subtle green star
        const isBright = i % 19 === 0;
        return {
          x: rand() * width,
          y: rand() * height,
          r: isBright ? 1.15 + rand() * 0.5 : 0.45 + rand() * 0.75,
          baseAlpha: isBright ? 0.55 + rand() * 0.25 : 0.14 + rand() * 0.34,
          phase: rand() * Math.PI * 2,
          speed: 0.35 + rand() * 0.65,
          vx: (rand() - 0.5) * 0.045,
          vy: -0.015 - rand() * 0.04,
          emerald: isEmerald,
          bright: isBright,
        };
      });
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildStars();
      draw(0);
    };

    const draw = (t) => {
      ctx.clearRect(0, 0, width, height);
      const sec = t * 0.001;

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

        if (s.emerald) {
          ctx.fillStyle = `rgba(92, 255, 122, ${alpha * 0.78})`;
        } else {
          ctx.fillStyle = `rgba(236, 242, 248, ${alpha})`;
        }

        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();

        // Subtle starlight halo only on the rarest bright stars (Alien X celestial sparkle)
        if (s.bright) {
          const haloAlpha = alpha * (s.emerald ? 0.16 : 0.12);
          ctx.fillStyle = s.emerald
            ? `rgba(92, 255, 122, ${haloAlpha})`
            : `rgba(220, 232, 245, ${haloAlpha})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 3.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const loop = (t) => {
      draw(t);
      rafId = requestAnimationFrame(loop);
    };

    const onVisibility = () => {
      if (reducedMotion) return;
      if (document.hidden) {
        cancelAnimationFrame(rafId);
      } else {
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
