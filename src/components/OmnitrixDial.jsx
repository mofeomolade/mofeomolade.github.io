import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { OmnitrixIcon } from './icons';
import { bootState } from '../bootState';
import { useTransformNavigate } from '../hooks';
import { loadPcbCadViewer, loadProjectDetail, preloadImage } from '../utils';
import { prefetchCadProject } from './cad/cadLoader';

// Lazy-load Three.js + PcbHologram so initial First Paint downloads zero WebGL bundle!
const loadPcbHologram = () => import('./PcbHologram');
const loadStlCache = () => import('./stlCache');
const PcbHologram = lazy(loadPcbHologram);

/**
 * Classic Omnitrix-style Ben 10 alien silhouettes paired to each hardware project:
 * - actuator-controller  -> Four Arms (4-channel drive)
 * - pid-robot            -> XLR8 (high-speed wheeled balancing)
 * - buck-converter       -> Feedback (energy regulation & voltage feedback loop)
 * - battery-pack-boards  -> Buzzshock (living rechargeable battery cell)
 * - drivetrain           -> Cannonbolt (armored all-terrain rolling rover)
 */
function ProjectHoloIcon({ id, size = 38, className = '' }) {
  const silhouette = {
    width: size,
    height: size,
    viewBox: '0 0 64 64',
    fill: 'currentColor',
    stroke: 'none',
    shapeRendering: 'geometricPrecision',
    className,
    'aria-hidden': true,
  };

  switch (id) {
    case 'actuator-controller':
      // Four Arms — broad-shouldered 4-armed silhouette with forearm spikes & 2-toed stance
      return (
        <svg {...silhouette}>
          <path d="M32 6C35 6 36.2 7.6 36 10.5L36.5 11.5C42 12.2 47.4 13.8 50.2 16.5C52.2 18.4 53 21.3 52.8 24.4L55.4 22.8L54.6 26.5L56.8 26.2L54.8 29.5L56.2 30.2L52.6 34.8C53.2 37.2 53.8 39.2 53.4 40.8C53.6 42.4 52.8 43.9 51.6 44.2C50.4 44.5 49.6 43.6 49.4 42.3L48.8 43.1C48 43.4 47.2 42.5 47.4 41.2L48.3 39.2C49 36.4 48.8 32.8 47.2 28.5L47.2 23.8C46.4 24.8 45.6 26.6 45.2 29.5L45.2 33.4L46.5 34.5L45.2 37.5L45.2 40.6C45.6 42.4 45.5 44.8 44.8 45.8C43.9 46.8 42.8 46.2 42.4 44.8L41.8 44.3C41.2 44.2 40.8 43.2 41.2 41.8L41.8 39.8C42 36.2 41.4 32 40.2 28C39.2 30.4 38.6 32.8 38.6 34.8C39.2 36.4 39.6 37.8 39.4 39.2C40 41.5 40 43.4 39.5 45.2L38.8 46.8C39.8 48.8 39.8 51.2 38.4 53.2C40.4 54.4 42.4 55.6 42.8 57.1C43.1 58.3 41.8 59.1 40.4 58.4L38.4 57.1L38.1 58.9C37.4 59.8 35.4 59.5 34.5 58.2C33.8 57.1 33.9 55.2 34.4 52.8C35 50.2 35 47.2 34.4 42.2L32 37.6L29.6 42.2C29 47.2 29 50.2 29.6 52.8C30.1 55.2 30.2 57.1 29.5 58.2C28.6 59.5 26.6 59.8 25.9 58.9L25.6 57.1L23.6 58.4C22.2 59.1 20.9 58.3 21.2 57.1C21.6 55.6 23.6 54.4 25.6 53.2C24.2 51.2 24.2 48.8 25.2 46.8L24.5 45.2C24 43.4 24 41.5 24.6 39.2C24.4 37.8 24.8 36.4 25.4 34.8C25.4 32.8 24.8 30.4 23.8 28C22.6 32 22 36.2 22.2 39.8L22.8 41.8C23.2 43.2 22.8 44.2 22.2 44.3L21.6 44.8C21.2 46.2 20.1 46.8 19.2 45.8C18.5 44.8 18.4 42.4 18.8 40.6L18.8 37.5L17.5 34.5L18.8 33.4L18.8 29.5C18.4 26.6 17.6 24.8 16.8 23.8L16.8 28.5C15.2 32.8 15 36.4 15.7 39.2L16.6 41.2C16.8 42.5 16 43.4 15.2 43.1L14.6 42.3C14.4 43.6 13.6 44.5 12.4 44.2C11.2 43.9 10.4 42.4 10.6 40.8C10.2 39.2 10.8 37.2 11.4 34.8L7.8 30.2L9.2 29.5L7.2 26.2L9.4 26.5L8.6 22.8L11.2 24.4C11 21.3 11.8 18.4 13.8 16.5C16.6 13.8 22 12.2 27.5 11.5L28 10.5C27.8 7.6 29 6 32 6Z" />
        </svg>
      );

    case 'pid-robot':
      // XLR8 — aerodynamic speedster silhouette in mid-stride with 3 claws, back fin, tail & wheeled feet
      return (
        <svg {...silhouette}>
          <path d="M29.6 9.5C23.4 9.8 17.5 13.2 15.8 17.8C14.8 20.6 16.4 23.8 19.2 24.6L20.8 23.8C19.2 26.4 16.8 28.6 14.4 29.8C11.4 29.8 8.6 30.6 7.5 31.8C9.4 32 11.8 31.8 13.5 32.1C11.2 33.4 9.3 34.8 8.5 36C10.8 35.6 13.2 34.4 14.8 33.8C13.2 35.6 11.8 37.2 11.4 38.5C13.5 37.6 15.8 35.6 17.5 33.4C20.2 31.6 22.8 30.2 25.4 29.4L27.5 31.4C24.5 32.8 21.8 34.6 20.8 36.8C22 37.2 23.8 36.6 25.4 35.8C22.8 38.6 22 41.6 23.2 44.2C24.6 46.8 27.8 48.2 30.2 49.2C28.4 50.8 25.4 52.6 22.4 53.6C20.2 54.4 20.8 57.4 23.6 57.4C26.4 57.4 28.4 55.2 30.2 53.2C32.2 51.2 34.4 49.4 35.4 47.6C32.4 46.8 29.4 45.2 28.6 42.8C28.2 41.2 30.4 39.2 33.8 37.6C35.6 41.4 38.6 44.4 41.4 47.2C42.6 49.8 43.2 52.6 43.4 55.2C43.6 58.2 48.4 58.6 49.2 55.6C49.8 53.4 48 51.2 46.6 49.4C45.2 45.6 43.2 41.8 41.6 38.8C46.8 38.6 51.2 38.8 53.2 39.2C50.6 41.4 47.6 44.2 46 46.8C49.8 45.4 54.8 42.6 57.4 39.4C59.2 37 57.8 33.8 53.8 32.4C48.6 30.6 42.8 29.8 38.2 28.6C39.8 26.6 41.2 24.4 41 23C39.2 23.6 37.2 25.2 35.4 26.4C31.8 24.4 28.6 21.8 25.4 20.4C26.2 17.6 28.4 13.4 29.6 9.5Z" />
        </svg>
      );

    case 'buck-converter':
      // Feedback — Omniverse silhouette with sweeping antennae, massive plug fists & two-prong tail
      return (
        <svg {...silhouette}>
          <path
            fillRule="evenodd"
            d="M29.6 4.2C27.2 5 25.2 7.4 24.4 9.8L25 10.6L23.8 11.8C23.8 12.8 24.8 13.6 26.6 13.8L22.2 15.6C21.8 17.8 22.4 20.2 23.4 22.2L22.6 25.2L19 30.4L19.4 35.4L21 44L19.4 49.8L21.8 54.8L25.8 53.4L27.4 49.6L26 46.2L23.6 43.4L24.4 35.6L26.2 29.8L24.8 25.2L25.6 22.8L27.4 26.6L27.2 29.4L26.2 33.8L28.2 40.4L29.2 48.2L28.4 54.2L23.6 57.6L22 59.8L23.8 59.2L23.4 60.4L28.6 59.4L31 56.6L31.4 49.6L32.8 44.6L30.8 40L29.6 35.2C32.4 37.4 34.4 39.2 35.2 41.2L35.4 47.6L36.2 52.2L38.6 52.8L38.8 56.6L38.4 58.6L41.8 62L42.4 60L43.6 61.2L43.4 57.2L40.4 52.4L39 45L38.2 40.2L35.8 36.2L32.2 29.6L32.6 27.6L37.4 21.4L38.8 25.8L37.6 31.6L40.4 41.2L39.8 45.4L42.8 49.6L41.4 53.4L44.6 54.2L47.2 51.6L47.4 47.6L44.8 43L44.2 36L45.2 28.8L41.4 23.6L42 16.4L35.6 13.4L31.4 9.6C31 7.2 30.8 5.2 29.6 4.2ZM23.2 46.4L24.6 47.8L24 49.6L22.6 48.8L22.4 47Z"
          />
          <path d="M29.4 4.2C31.2 3 32.8 4.2 33.8 7.2L35.6 13.4L33.2 13.4L31.8 8.4C31.2 6.8 30.2 6.4 29.4 7.2Z" />
          <path d="M32.4 5.4L36.8 1.8C42.6 4.4 47.6 10.6 49.8 18.8C49 23 46.8 26.2 44.4 28.8L43.2 26.2C45 23.8 46.6 21.2 47.2 18.4C45.2 11.4 41.2 7 36.6 5L33.6 7.4Z" />
          <path d="M27.6 27.8L24.8 29.8L25.4 31.4L28 29.4Z" />
          <path d="M20.2 31.6L18.8 32L18.6 31.5L13 33.4L13.3 34.1L10 35.1L10.3 36L13.5 35L13.7 35.6L10.5 36.6L10.8 37.5L14 36.5L14.3 37.2L19.8 35.2L19.5 34.4L20.4 34Z" />
          <path d="M38.2 31.2L35.2 32.6L35.6 33.4L38.4 32L38.6 32.6L35.8 33.9L36.2 34.7L39 33.2Z" />
          <path d="M32.2 30.8C36.6 35.4 42.4 37.4 48 38.8C52 40 54.4 44.6 54 49.4C53.6 51.8 52.6 53.6 51.4 54.8L51.8 55.2L47.8 59.2L47.2 58.6L44.8 61L44.1 60.3L46.5 57.9L46 57.4L43.6 59.8L42.9 59.1L45.3 56.7L44.7 56.1L48.7 52.1L49.2 52.6C50.6 51.4 51.6 49.6 51.6 47.4C51.6 44 49.8 41.4 46.8 40.6C41.2 39.2 35.6 37.4 31.4 33.4Z" />
        </svg>
      );

    case 'battery-pack-boards':
      // Buzzshock — Omniverse silhouette (battery terminal cap, angular head & chin, shoulder/wrist bolts, 2-claw pincers & spike legs)
      return (
        <svg {...silhouette}>
          <path d="M25.4 5.8H38.6L40.4 9.6C43.8 9.8 47 10.4 49.6 11.2L49.2 15.6C48.4 19.6 47.2 22.8 46.2 25.2L48.6 29.2L45.2 31.2C47 32.2 48.6 33.6 49.8 35.4L48.8 37.6C49.8 40.6 50.2 43.2 49.8 45.2L50.8 46.2L49.8 48.4L48.8 48.4C48.4 50.2 47.6 51.8 46.4 52.8L46.4 49.4L44.6 51L44.8 47.2L44 41.6C42.2 45.8 40.4 50.4 38.6 54.4L36.2 59.4L36.4 52.8H29.6L25.6 59.2L25.4 51.4L23.4 41.6C21.2 43.6 19.8 46.2 19.6 49.2L19.4 51.6L17.4 49.8L17.2 54.2C15.4 52.6 14.4 50.4 14.2 48.4L12.6 48.2L12.4 45.4L14.2 44.6C13.8 41.8 14.6 38.8 16 36.6L15.4 34.4L18.2 32.4L20.8 31L19.4 29.6C16.6 24.4 14.6 18.4 14 10.6C17.2 10 20.4 9.6 23.6 9.6Z" />
        </svg>
      );

    case 'drivetrain':
      // Cannonbolt — traced directly from reference (arched shoulder domes, chunky clawed arms, stout stance & clawed feet)
      return (
        <svg {...silhouette}>
          <path d="M25.0 7.8L28.3 7.8L32.4 9.3L34.4 8.7L39.7 9.1L42.9 8.0L45.7 7.8L48.0 8.7L50.2 10.9L51.5 14.5L51.6 25.3L56.1 30.6L58.0 34.9L57.1 40.7L57.3 45.2L55.5 47.9L55.1 48.2L55.1 46.5L54.1 48.1L52.5 48.9L52.9 45.8L50.3 48.2L51.0 46.2L50.8 45.2L47.6 42.9L46.1 41.0L43.7 34.0L42.8 36.6L44.4 40.3L44.7 43.4L42.4 49.7L42.1 52.9L43.4 54.0L42.5 54.3L42.6 55.0L40.5 54.3L40.5 55.3L35.0 53.7L33.8 48.7L32.7 53.3L33.5 54.9L31.8 54.5L31.8 56.0L28.9 54.9L28.3 56.2L27.3 54.7L24.4 53.9L23.7 49.5L21.5 44.6L19.8 45.9L20.1 43.6L18.6 43.6L16.6 44.9L15.7 46.2L16.4 48.8L14.8 48.2L12.7 46.2L11.9 46.6L12.1 49.5L10.1 47.8L9.3 45.6L8.8 46.1L9.0 48.2L8.0 47.5L7.3 46.2L6.6 40.7L6.3 32.3L8.3 28.8L15.1 21.4L17.3 14.3L19.2 10.9L21.2 9.1Z" />
        </svg>
      );

    case 'hud':
    case 'imu-tracker':
    default:
      return (
        <svg {...silhouette}>
          <circle cx="32" cy="32" r="14" />
        </svg>
      );
  }
}

function polarToCartesian(r, angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: r * Math.cos(rad), y: r * Math.sin(rad) };
}

function makeWedgePath(rInner, rOuter, startDeg, endDeg) {
  const p1 = polarToCartesian(rOuter, startDeg);
  const p2 = polarToCartesian(rOuter, endDeg);
  const p3 = polarToCartesian(rInner, endDeg);
  const p4 = polarToCartesian(rInner, startDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${large} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

/**
 * Full-screen interactive Omnitrix hologram selector.
 * Locked at a constant screen position with stable pointer hit areas and zero overflow on mobile.
 */
export default function OmnitrixDial({ projects, onBootStateChange }) {
  const transformTo = useTransformNavigate();
  const count = projects.length;
  const [stepCount, setStepCount] = useState(() => {
    if (!bootState.lastProjectId) return 0;
    const savedIndex = projects.findIndex((p) => p.id === bootState.lastProjectId);
    return savedIndex >= 0 ? savedIndex : 0;
  });
  const [paused, setPaused] = useState(false);

  const [bootPhase, setBootPhase] = useState(() => {
    if (typeof window === 'undefined') return 'ready';
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'ready';
    return bootState.done ? 'ready' : 'ignition';
  });

  const activeIndex = ((stepCount % count) + count) % count;
  const activeProject = projects[activeIndex];
  const stepDeg = 360 / count;

  // Defer background model preloading until AFTER the startup animation completes
  useEffect(() => {
    if (bootPhase !== 'ready') return;
    let cancel = () => {};
    let active = true;
    loadStlCache()
      .then(({ preloadBoardModels }) => {
        if (active) cancel = preloadBoardModels(projects);
      })
      .catch(() => {});
    return () => {
      active = false;
      cancel();
    };
  }, [bootPhase, projects]);

  // Startup choreography: wait two animation frames so initial ignition state paints cleanly,
  // then run core lock -> tilt & unfold hologram wheel -> ready.
  useEffect(() => {
    if (bootPhase === 'ready') {
      bootState.done = true;
      onBootStateChange?.(true);
      return;
    }

    onBootStateChange?.(false);

    let raf1 = 0;
    let raf2 = 0;
    let tWarmFirst = 0;
    let tExpand = 0;
    let tReady = 0;

    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setBootPhase('locked');
        // Quietly warm the lazy 3D chunk + initial compact .hbin model mid-lock
        tWarmFirst = setTimeout(() => {
          loadPcbHologram().catch(() => {});
          const initialProject = projects[activeIndex] || projects[0];
          if (initialProject?.model?.src) {
            loadStlCache()
              .then(({ loadBoardGeometry }) => loadBoardGeometry(initialProject.model))
              .catch(() => {});
          }
        }, 280);
        tExpand = setTimeout(() => {
          bootState.done = true;
          setBootPhase('expanding');
          onBootStateChange?.(true);
        }, 780);
        tReady = setTimeout(() => setBootPhase('ready'), 1560);
      });
    });

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(tWarmFirst);
      clearTimeout(tExpand);
      clearTimeout(tReady);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Periodic automatic rotation — preserves elapsed dwell time across hover pauses
  const stepShownAtRef = useRef(0);
  const lastStepRef = useRef(stepCount);

  useEffect(() => {
    if (lastStepRef.current !== stepCount || stepShownAtRef.current === 0) {
      lastStepRef.current = stepCount;
      stepShownAtRef.current = performance.now();
    }
    if (bootPhase !== 'ready' || paused || count <= 1) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const dwellMs =
      activeProject?.model?.motion === 'actuator' || activeProject?.model?.motion === 'linespider'
        ? 4000
        : activeProject?.model?.motion === 'dual-sided'
        ? 4200
        : activeProject?.model?.motion === 'turntable' || activeProject?.model?.motion === 'rover'
        ? 3800
        : activeProject?.model
        ? 3500
        : 2800;

    const elapsed = performance.now() - stepShownAtRef.current;
    const remaining = Math.max(850, dwellMs - elapsed);

    const id = setTimeout(() => {
      setStepCount((s) => s + 1);
    }, remaining);
    return () => clearTimeout(id);
  }, [bootPhase, paused, count, stepCount, activeProject]);

  const finishBootImmediately = useCallback(() => {
    if (bootPhase !== 'ready') {
      bootState.done = true;
      setBootPhase('ready');
      onBootStateChange?.(true);
    }
  }, [bootPhase, onBootStateChange]);

  // Defer ProjectDetail + 2D CAD prefetching until AFTER boot finishes so initial hologram
  // load gets 100% of network & main-thread priority (respects Data Saver / slow connections).
  useEffect(() => {
    if (bootPhase !== 'ready') return;
    const conn = typeof navigator !== 'undefined' ? navigator.connection : null;
    if (conn?.saveData || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') {
      return;
    }
    let cancelled = false;
    let idleId = 0;
    const warm = () => {
      if (cancelled) return;
      loadProjectDetail().catch(() => {});
      let hasCad = false;
      for (const p of projects) {
        if (p.cad) {
          hasCad = true;
          prefetchCadProject(p.id, { includeSch: true });
        }
      }
      if (hasCad) loadPcbCadViewer().catch(() => {});
    };
    const t = setTimeout(() => {
      if (cancelled) return;
      if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        idleId = window.requestIdleCallback(warm, { timeout: 2000 });
      } else {
        warm();
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
      if (idleId && typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
        window.cancelIdleCallback(idleId);
      }
    };
  }, [bootPhase, projects]);

  const prefetchActive = useCallback(() => {
    loadProjectDetail();
    if (activeProject?.cad) {
      loadPcbCadViewer().catch(() => {});
      prefetchCadProject(activeProject.id, { includeSch: true });
    } else if (activeProject?.gallery?.[0]?.src) {
      preloadImage(activeProject.gallery[0].src);
    }
  }, [activeProject]);

  const openProject = useCallback(
    (project) => {
      bootState.lastProjectId = project.id;
      finishBootImmediately();
      loadProjectDetail();
      if (project?.cad) {
        loadPcbCadViewer().catch(() => {});
        prefetchCadProject(project.id, { includeSch: true });
      } else if (project?.gallery?.[0]?.src) {
        preloadImage(project.gallery[0].src);
      }
      transformTo(`/projects/${project.id}`, 'enter');
    },
    [finishBootImmediately, transformTo]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowRight') {
        finishBootImmediately();
        setStepCount((s) => s + 1);
      } else if (e.key === 'ArrowLeft') {
        finishBootImmediately();
        setStepCount((s) => s - 1);
      } else if (e.key === 'Enter' && document.activeElement === document.body) {
        openProject(activeProject);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeProject, finishBootImmediately, openProject]);

  const selectOrOpen = (targetIdx) => {
    finishBootImmediately();
    if (targetIdx === activeIndex) {
      openProject(projects[targetIdx]);
      return;
    }
    let delta = targetIdx - activeIndex;
    if (delta > count / 2) delta -= count;
    if (delta < -count / 2) delta += count;
    setStepCount((s) => s + delta);
  };

  const isCoreOnly = bootPhase === 'ignition' || bootPhase === 'locked';
  const isExpanded = bootPhase === 'expanding' || bootPhase === 'ready';
  const isReady = bootPhase === 'ready';
  const wheelRotation = stepCount * stepDeg;

  return (
    <div
      className="relative flex flex-col items-center justify-center w-full max-w-full select-none"
      onClick={() => isCoreOnly && finishBootImmediately()}
    >
      {/* Fixed-height Omnitrix Stage */}
      <div className="relative w-full max-w-[44rem] h-[300px] sm:h-[355px] md:h-[385px] flex items-center justify-center">
        {/* Inner Omnitrix Stage */}
        <div className="relative w-[280px] sm:w-[410px] md:w-[460px] h-full flex items-center justify-center">
          {/* Smooth radial ambient emerald glow — naturally fades to 0% alpha with zero clipping edge */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-1000 ${
              isCoreOnly ? 'w-72 h-72 opacity-90' : 'w-[34rem] h-[34rem] sm:w-[42rem] sm:h-[42rem] opacity-85'
            }`}
            style={{
              background:
                'radial-gradient(circle, rgba(74, 222, 128, 0.13) 0%, rgba(74, 222, 128, 0.045) 36%, rgba(74, 222, 128, 0) 68%)',
            }}
          />

          {/* Boot shockwave ring */}
          {bootPhase === 'locked' && (
            <span
              aria-hidden="true"
              className="boot-ring pointer-events-none absolute w-24 h-24 rounded-full border border-[#52ff6a]/70"
            />
          )}

          {/* Pure GPU-composited volumetric holographic light beam (zero heavy SVG feGaussianBlur filters) */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-[88px] sm:bottom-[104px] md:bottom-[114px] left-1/2 -translate-x-1/2 w-72 sm:w-96 md:w-[26rem] h-56 sm:h-64 md:h-72 transition-all duration-700 ease-out origin-bottom ${
              isExpanded ? 'opacity-100 scale-y-100' : 'opacity-0 scale-y-0'
            }`}
            style={{
              WebkitMaskImage:
                'radial-gradient(ellipse 68% 82% at 50% 96%, #000 0%, rgba(0,0,0,0.75) 48%, rgba(0,0,0,0.18) 78%, transparent 100%)',
              maskImage:
                'radial-gradient(ellipse 68% 82% at 50% 96%, #000 0%, rgba(0,0,0,0.75) 48%, rgba(0,0,0,0.18) 78%, transparent 100%)',
            }}
          >
            {/* Wide atmospheric conic scatter */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'conic-gradient(from 180deg at 50% 100%, transparent 132deg, rgba(74,222,128,0.12) 154deg, rgba(82,255,106,0.28) 180deg, rgba(74,222,128,0.12) 206deg, transparent 228deg)',
              }}
            />
            {/* Concentrated bright projector core at the Omnitrix lens */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'conic-gradient(from 180deg at 50% 100%, transparent 154deg, rgba(134,255,150,0.18) 168deg, rgba(182,255,190,0.34) 180deg, rgba(134,255,150,0.18) 192deg, transparent 206deg)',
              }}
            />
          </div>

          {/* Stationary hit-box button for floating hologram (real 3D PCB STL or icon fallback) */}
          <button
            type="button"
            onClick={() => openProject(activeProject)}
            onPointerEnter={() => {
              setPaused(true);
              prefetchActive();
            }}
            onPointerLeave={() => setPaused(false)}
            onFocus={prefetchActive}
            onMouseDown={(e) => e.preventDefault()}
            aria-label={`Open ${activeProject.title}`}
            className={`group absolute top-0 sm:top-1 left-1/2 -translate-x-1/2 z-30 w-56 h-32 sm:w-72 sm:h-40 md:w-80 md:h-44 flex items-center justify-center bg-transparent border-none p-0 cursor-pointer outline-none focus:outline-none transition-opacity duration-500 ${
              isExpanded ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
            }`}
          >
            {/* Persistent single-context 3D PCB hologram canvas (mounts once wheel begins unfolding so WebGL init never stalls core lock) */}
            <div
              className={`pointer-events-none absolute inset-0 transition-all duration-300 ease-out ${
                activeProject.model
                  ? 'opacity-100 scale-100 group-hover:scale-[1.18] group-hover:-translate-y-1 group-hover:drop-shadow-[0_0_24px_rgba(82,255,106,0.45)]'
                  : 'opacity-0 scale-90'
              }`}
            >
              {isExpanded && (
                <Suspense fallback={null}>
                  <PcbHologram model={activeProject.model} />
                </Suspense>
              )}
            </div>

            {/* Clean SVG hologram icon for projects without a 3D STL (e.g., Self-Balancing Robot) */}
            {!activeProject.model && (
              <div
                key={activeProject.id}
                className="holo-enter pointer-events-none relative flex items-center justify-center w-24 h-24 sm:w-28 sm:h-28 md:w-32 md:h-32 rounded-full"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-1.5 rounded-full border border-[#52ff6a]/25 group-hover:border-[#52ff6a]/75 group-hover:shadow-[0_0_28px_rgba(82,255,106,0.35)] transition-all duration-300"
                />
                <ProjectHoloIcon
                  id={activeProject.id}
                  size={58}
                  className="text-[#66ff7a] drop-shadow-[0_0_18px_rgba(82,255,106,0.75)] group-hover:scale-[1.16] transition-transform duration-300 ease-out"
                />
                <span
                  aria-hidden="true"
                  className="holo-scanlines absolute inset-0 rounded-full pointer-events-none"
                />
              </div>
            )}
          </button>

          {/* 3D Perspective Omnitrix Core + Unfolding Hologram Wheel (flat transform-style prevents SVG cursor flicker) */}
          <div
            className="relative z-10 w-full h-full flex items-center justify-center pointer-events-none"
            style={{ perspective: '900px' }}
          >
            <div
              className="relative w-[245px] h-[245px] sm:w-[355px] sm:h-[355px] md:w-[400px] md:h-[400px] flex items-center justify-center transition-transform duration-[850ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: isExpanded
                  ? 'translateY(64px) rotateX(62deg)'
                  : 'translateY(0px) rotateX(0deg)',
              }}
            >
              {/* Segmented Green Hologram Wheel */}
              <svg
                viewBox="-160 -160 320 320"
                onPointerEnter={() => setPaused(true)}
                onPointerLeave={() => setPaused(false)}
                className="w-full h-full pointer-events-none transition-all duration-[500ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transform: isExpanded
                    ? `scale(1) rotate(${wheelRotation}deg)`
                    : `scale(0.18) rotate(${wheelRotation - 75}deg)`,
                  opacity: isExpanded ? 1 : 0,
                }}
                role="group"
                aria-label="Omnitrix project hologram selector"
              >
                <circle
                  cx="0"
                  cy="0"
                  r="148"
                  fill="none"
                  stroke="#4ade80"
                  strokeOpacity="0.2"
                  strokeWidth="1"
                  strokeDasharray="3 7"
                />

                {projects.map((project, idx) => {
                  const centerDeg = 90 - idx * stepDeg;
                  const gap = 2.4;
                  const startDeg = centerDeg - stepDeg / 2 + gap;
                  const endDeg = centerDeg + stepDeg / 2 - gap;
                  const isActive = idx === activeIndex;
                  const pathD = makeWedgePath(74, 138, startDeg, endDeg);
                  const iconPos = polarToCartesian(106, centerDeg);

                  return (
                    <g key={project.id} className="group/seg">
                      <path
                        d={pathD}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => selectOrOpen(idx)}
                        style={{ WebkitTapHighlightColor: 'transparent' }}
                        fill={isActive ? 'rgba(82, 255, 106, 0.36)' : 'rgba(74, 222, 128, 0.11)'}
                        stroke={isActive ? 'rgba(154, 255, 168, 0.95)' : 'rgba(74, 222, 128, 0.34)'}
                        strokeWidth={isActive ? '1.9' : '1'}
                        className="pointer-events-auto cursor-pointer outline-none focus:outline-none transition-colors duration-300 hover:fill-[rgba(82,255,106,0.28)] hover:stroke-[rgba(134,255,150,0.8)]"
                        aria-label={isActive ? `Open ${project.title}` : `Select ${project.title}`}
                      />
                      <g
                        transform={`translate(${iconPos.x.toFixed(2)}, ${iconPos.y.toFixed(2)}) rotate(${centerDeg - 90})`}
                        className={`pointer-events-none ${isActive ? 'text-[#e2ffe7]' : 'text-[#52ff6a]/80'}`}
                      >
                        <g transform="translate(-20, -20)">
                          <ProjectHoloIcon id={project.id} size={40} />
                        </g>
                      </g>
                    </g>
                  );
                })}
              </svg>

              {/* Central Omnitrix Core Dial */}
              <div
                data-omnitrix-core="true"
                className="pointer-events-none absolute flex items-center justify-center rounded-full bg-[#05090d] border border-[#52ff6a]/50 shadow-[0_0_38px_rgba(82,255,106,0.34)] transition-all duration-[750ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  width: '104px',
                  height: '104px',
                  transform:
                    bootPhase === 'ignition'
                      ? 'scale(0.6) rotate(-90deg)'
                      : bootPhase === 'locked'
                      ? 'scale(1.12) rotate(0deg)'
                      : 'scale(1) rotate(0deg)',
                  opacity: bootPhase === 'ignition' ? 0 : 1,
                }}
              >
                <OmnitrixIcon
                  size={88}
                  active
                  className="text-[#52ff6a] drop-shadow-[0_0_12px_rgba(82,255,106,0.7)]"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Strictly fixed-height project title + clean, readable hologram prompt */}
      <div
        className={`mt-1 sm:mt-2 w-full max-w-[30rem] h-[4.75rem] flex flex-col items-center justify-center text-center px-4 transition-all duration-500 ease-out ${
          isReady ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        <h1 className="font-display text-xl sm:text-2xl font-medium tracking-tight text-white leading-snug">
          {activeProject.title}
        </h1>

        <p className="mt-2.5 font-mono text-[11px] sm:text-xs tracking-[0.18em] uppercase text-[#52ff6a]/85">
          Tap hologram to open
        </p>
      </div>
    </div>
  );
}
