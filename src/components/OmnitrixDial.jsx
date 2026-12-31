import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRightIcon, OmnitrixIcon } from './icons';
import PcbHologram from './PcbHologram';
import { loadBoardGeometry, preloadBoardModels } from './stlCache';
import { bootState } from '../bootState';
import { useTransformNavigate } from '../hooks';
import { loadProjectDetail, preloadImage } from '../utils';
import { loadCadAsset, prefetchCadProject } from './cad/cadLoader';

/**
 * Classic Omnitrix-style Ben 10 alien silhouettes paired to each hardware project:
 * - linespider -> Four Arms (4-channel drive)
 * - pid-robot  -> XLR8 (high-speed wheeled balancing)
 * - buck       -> Feedback (energy regulation & voltage feedback loop)
 * - bms        -> Buzzshock (living rechargeable battery cell)
 * - rover      -> Cannonbolt (armored all-terrain rolling rover)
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
    case 'linespider':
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

    case 'buck':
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

    case 'bms':
      // Buzzshock — Omniverse silhouette (battery terminal cap, angular head & chin, shoulder/wrist bolts, 2-claw pincers & spike legs)
      return (
        <svg {...silhouette}>
          <path d="M25.4 5.8H38.6L40.4 9.6C43.8 9.8 47 10.4 49.6 11.2L49.2 15.6C48.4 19.6 47.2 22.8 46.2 25.2L48.6 29.2L45.2 31.2C47 32.2 48.6 33.6 49.8 35.4L48.8 37.6C49.8 40.6 50.2 43.2 49.8 45.2L50.8 46.2L49.8 48.4L48.8 48.4C48.4 50.2 47.6 51.8 46.4 52.8L46.4 49.4L44.6 51L44.8 47.2L44 41.6C42.2 45.8 40.4 50.4 38.6 54.4L36.2 59.4L36.4 52.8H29.6L25.6 59.2L25.4 51.4L23.4 41.6C21.2 43.6 19.8 46.2 19.6 49.2L19.4 51.6L17.4 49.8L17.2 54.2C15.4 52.6 14.4 50.4 14.2 48.4L12.6 48.2L12.4 45.4L14.2 44.6C13.8 41.8 14.6 38.8 16 36.6L15.4 34.4L18.2 32.4L20.8 31L19.4 29.6C16.6 24.4 14.6 18.4 14 10.6C17.2 10 20.4 9.6 23.6 9.6Z" />
        </svg>
      );

    case 'rover':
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

function getCadId(project) {
  if (!project?.cad) return null;
  return typeof project.cad === 'string' ? project.cad : project.id;
}

/**
 * Full-screen interactive Omnitrix hologram selector.
 * Locked at a constant screen position with stable pointer hit areas and zero overflow on mobile.
 */
export default function OmnitrixDial({ projects }) {
  const transformTo = useTransformNavigate();
  const count = projects.length;
  const [stepCount, setStepCount] = useState(() => {
    if (!bootState.lastProjectId) return 0;
    const savedIndex = projects.findIndex((p) => p.id === bootState.lastProjectId);
    return savedIndex >= 0 ? savedIndex : 0;
  });
  const [paused, setPaused] = useState(false);
  const [holoHover, setHoloHover] = useState(false);
  const [titleHover, setTitleHover] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [pulseKey, setPulseKey] = useState(0);

  const manualAtRef = useRef(0);
  const wheelLockRef = useRef(0);
  const touchStartRef = useRef(null);
  const suppressWedgeHoverRef = useRef(false);
  const clickPosRef = useRef({ x: 0, y: 0 });
  const lastStepAtRef = useRef(0);

  const [bootPhase, setBootPhase] = useState(() => {
    if (typeof window === 'undefined') return 'ready';
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'ready';
    return bootState.done ? 'ready' : 'entering';
  });

  const activeIndex = ((stepCount % count) + count) % count;
  const activeProject = projects[activeIndex];
  const stepDeg = 360 / count;

  // Defer background preloading of remaining models until AFTER initial settle completes
  useEffect(() => {
    if (bootPhase !== 'ready') return;
    return preloadBoardModels(projects);
  }, [bootPhase, projects]);

  // Muted startup settle: kick off initial hologram decode immediately, then gently fade in.
  useEffect(() => {
    const initialProject = projects[activeIndex] || projects[0];
    if (initialProject?.model?.src) {
      loadBoardGeometry(initialProject.model).catch(() => {});
    }

    if (bootPhase === 'ready') {
      bootState.done = true;
      return;
    }

    let raf1 = 0;
    let raf2 = 0;
    let tReady = 0;

    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setBootPhase('settling');
        tReady = setTimeout(() => {
          bootState.done = true;
          setBootPhase('ready');
        }, 420);
      });
    });

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(tReady);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finishBootImmediately = useCallback(() => {
    if (bootPhase !== 'ready') {
      bootState.done = true;
      setBootPhase('ready');
    }
  }, [bootPhase]);

  const stepBy = useCallback(
    (delta, isManual = false, pointerPos = null) => {
      if (!delta) return;
      finishBootImmediately();
      if (isManual) {
        manualAtRef.current = performance.now();
      }
      lastStepAtRef.current = performance.now();
      suppressWedgeHoverRef.current = true;
      if (pointerPos) {
        clickPosRef.current = pointerPos;
      }
      setHoveredIdx(null);
      setStepCount((s) => s + delta);
      setPulseKey((k) => k + 1);
    },
    [finishBootImmediately]
  );

  // Periodic automatic rotation — preserves elapsed dwell time across hover pauses
  // and respects recent manual selections so the dial never fights the user.
  const stepShownAtRef = useRef(0);
  const lastStepRef = useRef(stepCount);

  useEffect(() => {
    if (lastStepRef.current !== stepCount || stepShownAtRef.current === 0) {
      lastStepRef.current = stepCount;
      stepShownAtRef.current = performance.now();
    }
    if (bootPhase !== 'ready' || paused || count <= 1) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const baseDwell =
      activeProject?.model?.motion === 'actuator' ||
      activeProject?.model?.motion === 'linespider' ||
      activeProject?.model?.motion === 'rover'
        ? 4400
        : activeProject?.model?.motion === 'dual-sided'
        ? 4200
        : activeProject?.model?.motion === 'turntable'
        ? 3900
        : activeProject?.model
        ? 3600
        : 3000;

    const recentlyManual = performance.now() - manualAtRef.current < 6200;
    const dwellMs = recentlyManual ? Math.max(baseDwell, 6200) : baseDwell;

    const elapsed = performance.now() - stepShownAtRef.current;
    const remaining = Math.max(900, dwellMs - elapsed);

    const id = setTimeout(() => {
      if (document.querySelector('[role="dialog"]')) return;
      setStepCount((s) => s + 1);
      setPulseKey((k) => k + 1);
    }, remaining);
    return () => clearTimeout(id);
  }, [bootPhase, paused, count, stepCount, activeProject]);

  // Prefetch ProjectDetail + 2D CAD payloads shortly after boot finishes (respects Data Saver / 2G)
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
      for (const p of projects) {
        const cadId = getCadId(p);
        if (cadId) {
          prefetchCadProject(cadId, { includeSch: true });
        }
      }
    };
    const t = setTimeout(() => {
      if (cancelled) return;
      if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        idleId = window.requestIdleCallback(warm, { timeout: 600 });
      } else {
        warm();
      }
    }, 80);
    return () => {
      cancelled = true;
      clearTimeout(t);
      if (idleId && typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
        window.cancelIdleCallback(idleId);
      }
    };
  }, [bootPhase, projects]);

  const prefetchProject = useCallback((project) => {
    if (!project) return;
    loadProjectDetail().catch(() => {});
    const cadId = getCadId(project);
    if (cadId) {
      prefetchCadProject(cadId, { includeSch: true });
    } else if (project.gallery?.[0]?.src) {
      preloadImage(project.gallery[0].src);
    }
  }, []);

  const prefetchActive = useCallback(() => {
    prefetchProject(activeProject);
  }, [activeProject, prefetchProject]);

  // Immediately warm CAD payload & ProjectDetail chunk whenever a CAD project becomes active
  useEffect(() => {
    if (getCadId(activeProject)) {
      prefetchProject(activeProject);
    }
  }, [activeProject, prefetchProject]);

  const openProject = useCallback(
    (project) => {
      bootState.lastProjectId = project.id;
      finishBootImmediately();
      const detailPromise = loadProjectDetail().catch(() => {});
      let waitFor = detailPromise;
      const cadId = getCadId(project);
      if (cadId) {
        const pcbPromise = loadCadAsset(cadId, 'pcb').catch(() => {});
        prefetchCadProject(cadId, { includeSch: true });
        waitFor = Promise.all([detailPromise, pcbPromise]);
      } else if (project?.gallery?.[0]?.src) {
        preloadImage(project.gallery[0].src);
      }
      transformTo(`/${project.id}`, { waitFor });
    },
    [finishBootImmediately, transformTo]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowRight') {
        stepBy(1, true);
      } else if (e.key === 'ArrowLeft') {
        stepBy(-1, true);
      } else if (e.key === 'Enter' && document.activeElement === document.body) {
        openProject(activeProject);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeProject, openProject, stepBy]);

  const selectOrOpen = (targetIdx, e) => {
    finishBootImmediately();
    if (targetIdx === activeIndex) {
      openProject(projects[targetIdx]);
      return;
    }
    let delta = targetIdx - activeIndex;
    if (delta > count / 2) delta -= count;
    if (delta < -count / 2) delta += count;
    const pointerPos =
      e && typeof e.clientX === 'number' ? { x: e.clientX, y: e.clientY } : null;
    stepBy(delta, true, pointerPos);
  };

  const handleStagePointerLeave = () => {
    suppressWedgeHoverRef.current = false;
    setHoloHover(false);
    setTitleHover(false);
    setHoveredIdx(null);
    setPaused(false);
  };

  const handleWheel = (e) => {
    if (count <= 1) return;
    const now = performance.now();
    if (now - wheelLockRef.current < 360) return;
    const dominant = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(dominant) < 14) return;
    wheelLockRef.current = now;
    stepBy(dominant > 0 ? 1 : -1, true);
  };

  const handleTouchStart = (e) => {
    const touch = e.touches?.[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e) => {
    const start = touchStartRef.current;
    const touch = e.changedTouches?.[0];
    touchStartRef.current = null;
    if (!start || !touch || count <= 1) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      stepBy(dx < 0 ? 1 : -1, true);
    }
  };

  const isVisible = bootPhase !== 'entering';
  const wheelRotation = stepCount * stepDeg;
  const showPrompt = holoHover || titleHover || hoveredIdx === activeIndex;

  return (
    <div
      onPointerLeave={handleStagePointerLeave}
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative flex flex-col items-center justify-center w-full max-w-full select-none"
    >
      {/* Fixed-height Omnitrix Stage — balanced hologram elevation with clear tap space for back dial wedges */}
      <div className="relative w-full max-w-[44rem] h-[305px] sm:h-[360px] md:h-[392px] flex items-center justify-center">
        {/* Inner Omnitrix Stage */}
        <div className="relative w-[280px] sm:w-[410px] md:w-[460px] h-full flex items-center justify-center">
          {/* Smooth radial ambient emerald glow — intensifies subtly on hologram hover */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full w-[34rem] h-[34rem] sm:w-[42rem] sm:h-[42rem] transition-[opacity,transform] duration-500 ease-out ${
              isVisible
                ? holoHover
                  ? 'opacity-100 scale-[1.04]'
                  : 'opacity-85 scale-100'
                : 'opacity-0 scale-95'
            }`}
            style={{
              background:
                'radial-gradient(circle, rgba(74, 222, 128, 0.145) 0%, rgba(74, 222, 128, 0.05) 36%, rgba(74, 222, 128, 0) 68%)',
            }}
          />

          {/* Pure GPU-composited volumetric holographic light beam */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-[82px] sm:bottom-[102px] md:bottom-[110px] left-1/2 -translate-x-1/2 w-72 sm:w-96 md:w-[26rem] h-56 sm:h-64 md:h-72 transition-opacity duration-500 ease-out ${
              isVisible ? (holoHover ? 'opacity-100' : 'opacity-90') : 'opacity-0'
            }`}
            style={{
              WebkitMaskImage:
                'radial-gradient(ellipse 68% 84% at 50% 96%, #000 0%, rgba(0,0,0,0.75) 50%, rgba(0,0,0,0.18) 80%, transparent 100%)',
              maskImage:
                'radial-gradient(ellipse 68% 84% at 50% 96%, #000 0%, rgba(0,0,0,0.75) 50%, rgba(0,0,0,0.18) 80%, transparent 100%)',
            }}
          >
            {/* Wide atmospheric conic scatter */}
            <div
              className="absolute inset-0 holo-beam-breathe"
              style={{
                background:
                  'conic-gradient(from 180deg at 50% 100%, transparent 132deg, rgba(74,222,128,0.12) 154deg, rgba(82,255,106,0.28) 180deg, rgba(74,222,128,0.12) 206deg, transparent 228deg)',
              }}
            />
            {/* Concentrated bright projector core at the Omnitrix lens */}
            <div
              className={`absolute inset-0 transition-opacity duration-200 ease-out ${
                holoHover ? 'opacity-100' : 'opacity-85'
              }`}
              style={{
                background:
                  'conic-gradient(from 180deg at 50% 100%, transparent 154deg, rgba(134,255,150,0.2) 168deg, rgba(182,255,190,0.38) 180deg, rgba(134,255,150,0.2) 192deg, transparent 206deg)',
              }}
            />
            {/* Subtle beam settle shimmer on project switch */}
            {pulseKey > 0 && (
              <div
                key={pulseKey}
                className="omni-beam-pulse absolute inset-0"
                style={{
                  background:
                    'conic-gradient(from 180deg at 50% 100%, transparent 154deg, rgba(134,255,150,0.18) 169deg, rgba(200,255,210,0.34) 180deg, rgba(134,255,150,0.18) 191deg, transparent 206deg)',
                }}
              />
            )}
          </div>

          {/* Stationary hit-box button for floating hologram — positioned cleanly above the back dial wedges */}
          <button
            type="button"
            onClick={() => openProject(activeProject)}
            onPointerEnter={() => {
              setPaused(true);
              setHoloHover(true);
              prefetchActive();
            }}
            onPointerLeave={() => {
              setPaused(false);
              setHoloHover(false);
            }}
            onFocus={() => {
              setPaused(true);
              setHoloHover(true);
              prefetchActive();
            }}
            onBlur={() => {
              setPaused(false);
              setHoloHover(false);
            }}
            onMouseDown={(e) => e.preventDefault()}
            aria-label={`Open ${activeProject.title}`}
            className={`group absolute top-3 sm:top-3 md:top-4 left-1/2 -translate-x-1/2 z-30 w-52 h-[124px] sm:w-68 sm:h-[148px] md:w-76 md:h-40 flex items-center justify-center bg-transparent border-none p-0 cursor-pointer outline-none focus:outline-none transition-opacity duration-500 ease-out active:scale-[0.97] ${
              isVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
            }`}
          >
            {/* Centered oversized transparent WebGL frame — all hover scale/lift/glow runs smoothly via Three.js spring */}
            <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[350px] h-[205px] sm:w-[440px] sm:h-[245px] md:w-[510px] md:h-[275px]">
              <div
                className={`w-full h-full transition-opacity duration-300 ease-out ${
                  activeProject.model ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <PcbHologram model={activeProject.model} hovered={holoHover} />
              </div>
            </div>

            {/* Clean SVG hologram icon fallback */}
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

          {/* 3D Perspective Omnitrix Core + Hologram Wheel */}
          <div
            className="relative z-10 w-full h-full flex items-center justify-center pointer-events-none translate-y-[66px] sm:translate-y-[72px] md:translate-y-[78px]"
            style={{ perspective: '900px' }}
          >
            <div
              className="relative w-[245px] h-[245px] sm:w-[355px] sm:h-[355px] md:w-[400px] md:h-[400px] flex items-center justify-center"
              style={{
                transform: 'rotateX(62deg)',
              }}
            >
              {/* Segmented Green Hologram Wheel */}
              <svg
                viewBox="-160 -160 320 320"
                onPointerEnter={() => setPaused(true)}
                onPointerLeave={() => {
                  suppressWedgeHoverRef.current = false;
                  setPaused(false);
                  setHoveredIdx(null);
                }}
                className="w-full h-full pointer-events-none transition-[transform,opacity] duration-500"
                style={{
                  transitionTimingFunction: 'cubic-bezier(0.22, 1.08, 0.36, 1)',
                  transform: isVisible
                    ? `scale(1) rotate(${wheelRotation}deg)`
                    : `scale(0.96) rotate(${wheelRotation}deg)`,
                  opacity: isVisible ? 1 : 0,
                }}
                role="group"
                aria-label="Omnitrix project hologram selector"
              >
                {/* Slowly drifting outer precision reticle ring */}
                <circle
                  cx="0"
                  cy="0"
                  r="148"
                  fill="none"
                  stroke="#4ade80"
                  strokeOpacity="0.22"
                  strokeWidth="1"
                  strokeDasharray="3 7"
                  className="omni-reticle-spin"
                />

                {projects.map((project, idx) => {
                  const centerDeg = 90 - idx * stepDeg;
                  const gap = 2.4;
                  const startDeg = centerDeg - stepDeg / 2 + gap;
                  const endDeg = centerDeg + stepDeg / 2 - gap;
                  const isActive = idx === activeIndex;
                  const isHovered = idx === hoveredIdx;
                  const pathD = makeWedgePath(74, 138, startDeg, endDeg);
                  const iconPos = polarToCartesian(106, centerDeg);

                  return (
                    <g key={project.id} className="group/seg">
                      <path
                        d={pathD}
                        onMouseDown={(e) => e.preventDefault()}
                        onPointerEnter={() => {
                          prefetchProject(project);
                          if (suppressWedgeHoverRef.current) return;
                          setHoveredIdx(idx);
                        }}
                        onPointerMove={(e) => {
                          if (!suppressWedgeHoverRef.current) return;
                          if (performance.now() - lastStepAtRef.current < 160) return;
                          const dx = e.clientX - clickPosRef.current.x;
                          const dy = e.clientY - clickPosRef.current.y;
                          if (dx * dx + dy * dy < 36) return;
                          suppressWedgeHoverRef.current = false;
                          setHoveredIdx(idx);
                        }}
                        onPointerLeave={() =>
                          setHoveredIdx((prev) => (prev === idx ? null : prev))
                        }
                        onClick={(e) => selectOrOpen(idx, e)}
                        style={{ WebkitTapHighlightColor: 'transparent' }}
                        fill={
                          isActive
                            ? holoHover || isHovered
                              ? 'rgba(82, 255, 106, 0.44)'
                              : 'rgba(82, 255, 106, 0.36)'
                            : isHovered
                            ? 'rgba(82, 255, 106, 0.25)'
                            : 'rgba(74, 222, 128, 0.10)'
                        }
                        stroke={
                          isActive
                            ? 'rgba(168, 255, 182, 0.96)'
                            : isHovered
                            ? 'rgba(134, 255, 150, 0.82)'
                            : 'rgba(74, 222, 128, 0.32)'
                        }
                        strokeWidth={isActive ? '2.0' : isHovered ? '1.4' : '1'}
                        className="pointer-events-auto cursor-pointer outline-none focus:outline-none transition-[fill,stroke,stroke-width] duration-200"
                        aria-label={isActive ? `Open ${project.title}` : `Select ${project.title}`}
                      />
                      <g
                        transform={`translate(${iconPos.x.toFixed(2)}, ${iconPos.y.toFixed(2)}) rotate(${centerDeg - 90})`}
                        className={`pointer-events-none transition-colors duration-200 ${
                          isActive
                            ? 'text-[#ecfff0]'
                            : isHovered
                            ? 'text-[#a7ffba]'
                            : 'text-[#52ff6a]/75'
                        }`}
                      >
                        <g transform="translate(-20, -20)">
                          <ProjectHoloIcon id={project.id} size={40} />
                        </g>
                      </g>
                    </g>
                  );
                })}
              </svg>

              {/* Central Omnitrix Core Dial — stays permanently mounted for zero SVG flicker */}
              <div
                data-omnitrix-core="true"
                className={`pointer-events-none absolute flex items-center justify-center rounded-full bg-[#05090d] border transition-[transform,opacity,border-color,box-shadow] duration-200 ease-out ${
                  holoHover
                    ? 'border-[#7dff92]/80 shadow-[0_0_48px_rgba(82,255,106,0.56)]'
                    : 'border-[#52ff6a]/55 shadow-[0_0_38px_rgba(82,255,106,0.36)]'
                }`}
                style={{
                  width: '104px',
                  height: '104px',
                  transform: isVisible ? (holoHover ? 'scale(1.04)' : 'scale(1)') : 'scale(0.96)',
                  opacity: isVisible ? 1 : 0,
                }}
              >
                {pulseKey > 0 && (
                  <span
                    key={`core-pulse-${pulseKey}`}
                    aria-hidden="true"
                    className="omni-core-pulse pointer-events-none absolute inset-0 rounded-full"
                  />
                )}
                <OmnitrixIcon
                  size={88}
                  active
                  className={`text-[#52ff6a] transition-[filter] duration-200 ease-out ${
                    holoHover
                      ? 'drop-shadow-[0_0_16px_rgba(82,255,106,0.92)]'
                      : 'drop-shadow-[0_0_12px_rgba(82,255,106,0.7)]'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Fixed-height clickable project title + hover-only contextual prompt */}
      <div
        onPointerEnter={() => setPaused(true)}
        onPointerLeave={() => {
          setPaused(false);
          setTitleHover(false);
        }}
        className={`mt-4 sm:mt-6 w-full max-w-[30rem] h-[4.5rem] flex flex-col items-center justify-center text-center px-4 transition-[opacity,transform] duration-500 ease-out ${
          isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1.5 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={() => openProject(activeProject)}
          onPointerEnter={() => {
            setTitleHover(true);
            prefetchActive();
          }}
          onPointerLeave={() => setTitleHover(false)}
          onFocus={() => {
            setPaused(true);
            setTitleHover(true);
            prefetchActive();
          }}
          onBlur={() => {
            setPaused(false);
            setTitleHover(false);
          }}
          aria-label={`Open ${activeProject.title}`}
          className="group/title inline-flex items-center justify-center gap-1.5 bg-transparent border-none p-0 cursor-pointer active:scale-[0.98] transition-transform duration-200"
        >
          <h1
            key={activeProject.id}
            className="title-enter font-display text-xl sm:text-2xl font-medium tracking-tight text-white group-hover/title:text-[#d8ffe2] transition-colors duration-200 leading-snug"
          >
            {activeProject.title}
          </h1>
          <ArrowUpRightIcon
            size={16}
            className="text-neutral-500 group-hover/title:text-[#52ff6a] group-hover/title:translate-x-0.5 group-hover/title:-translate-y-0.5 transition-all duration-200 shrink-0"
          />
        </button>

        <p
          aria-hidden={!showPrompt}
          className={`mt-2 font-mono text-[10.5px] sm:text-[11px] tracking-[0.18em] uppercase truncate max-w-full text-[#7dff92]/90 transition-[opacity,transform] duration-200 ${
            showPrompt
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-0.5 pointer-events-none'
          }`}
        >
          Click to open project
        </p>
      </div>
    </div>
  );
}
