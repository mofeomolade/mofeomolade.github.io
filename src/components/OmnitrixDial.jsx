import { useCallback, useEffect, useState } from 'react';
import { OmnitrixIcon } from './icons';
import PcbHologram from './PcbHologram';
import { loadBoardGeometry, preloadBoardModels } from './stlCache';
import { bootState } from '../bootState';
import { useTransformNavigate } from '../hooks';
import { loadProjectDetail, preloadImage } from '../utils';

/**
 * Crisp minimalist green hardware hologram icons for each project.
 */
function ProjectHoloIcon({ id, size = 32, className = '' }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 32 32',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className,
    'aria-hidden': true,
  };

  switch (id) {
    case 'buck-converter':
      // Classic asynchronous buck converter topology: switch, freewheeling diode, inductor, output cap
      return (
        <svg {...common} strokeWidth={1.55}>
          {/* Input/output terminals */}
          <circle cx="2.5" cy="9" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="2.5" cy="24" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="29.5" cy="9" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="29.5" cy="24" r="1.1" fill="currentColor" stroke="none" />

          {/* Top rail: Vin -> Switch S1 -> SW node -> Inductor L -> Output node -> Vout */}
          <path d="M3.5 9H5.2L9.4 5.8" />
          <path d="M9.6 9H13.5" />
          {/* 3-turn Inductor L */}
          <path d="M13.5 9a1.65 2.1 0 0 1 3.3 0 1.65 2.1 0 0 1 3.3 0 1.65 2.1 0 0 1 3.3 0H28.5" />

          {/* Switch node & freewheeling diode FD (cathode at top, anode at GND) */}
          <circle cx="11.2" cy="9" r="1" fill="currentColor" stroke="none" />
          <line x1="11.2" y1="9" x2="11.2" y2="14" />
          <line x1="8.8" y1="14" x2="13.6" y2="14" />
          <polygon
            points="11.2,14.3 8.8,19 13.6,19"
            fill="currentColor"
            fillOpacity="0.22"
          />
          <line x1="11.2" y1="19" x2="11.2" y2="24" />

          {/* Output capacitor C */}
          <circle cx="25.6" cy="9" r="1" fill="currentColor" stroke="none" />
          <line x1="25.6" y1="9" x2="25.6" y2="15" />
          <line x1="22.8" y1="15" x2="28.4" y2="15" />
          <line x1="22.8" y1="18" x2="28.4" y2="18" />
          <line x1="25.6" y1="18" x2="25.6" y2="24" />

          {/* Bottom ground rail */}
          <line x1="3.5" y1="24" x2="28.5" y2="24" />
        </svg>
      );
    case 'battery-pack-boards':
      return (
        <svg {...common}>
          <rect x="6" y="7" width="20" height="19" rx="2.5" />
          <path d="M12 4h8" />
          <path
            d="M17.2 11.5L13 17h4.2l-1.4 4.8L20 16h-4.2l1.4-4.5Z"
            fill="currentColor"
            fillOpacity="0.22"
          />
        </svg>
      );
    case 'motor-controller':
      // Crisp 8-tooth precision mechanical gear / motor rotor
      return (
        <svg {...common} strokeWidth={1.65}>
          <path
            d="M14 4.2h4l.7 2.8a9.2 9.2 0 0 1 2.2.9l2.5-1.5 2.8 2.8-1.5 2.5a9.2 9.2 0 0 1 .9 2.2l2.8.7v4l-2.8.7a9.2 9.2 0 0 1-.9 2.2l1.5 2.5-2.8 2.8-2.5-1.5a9.2 9.2 0 0 1-2.2.9l-.7 2.8h-4l-.7-2.8a9.2 9.2 0 0 1-2.2-.9l-2.5 1.5-2.8-2.8 1.5-2.5a9.2 9.2 0 0 1-.9-2.2l-2.8-.7v-4l2.8-.7a9.2 9.2 0 0 1 .9-2.2L5.8 9.2l2.8-2.8 2.5 1.5a9.2 9.2 0 0 1 2.2-.9L14 4.2Z"
            fill="currentColor"
            fillOpacity="0.12"
          />
          <circle cx="16" cy="16" r="4.4" />
          <circle cx="16" cy="16" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'pid-robot':
      // Minimal front-view two-wheel self-balancing robot
      return (
        <svg {...common} strokeWidth={1.7}>
          {/* Left & right wheels (vertical pill profile) */}
          <rect
            x="5"
            y="14"
            width="3.6"
            height="11"
            rx="1.8"
            fill="currentColor"
            fillOpacity="0.2"
          />
          <rect
            x="23.4"
            y="14"
            width="3.6"
            height="11"
            rx="1.8"
            fill="currentColor"
            fillOpacity="0.2"
          />
          {/* Axle connecting wheels to chassis */}
          <line x1="8.6" y1="19.5" x2="11" y2="19.5" />
          <line x1="21" y1="19.5" x2="23.4" y2="19.5" />
          {/* Upright central chassis */}
          <rect
            x="11"
            y="8"
            width="10"
            height="13.5"
            rx="2"
            fill="currentColor"
            fillOpacity="0.12"
          />
          {/* Minimal IMU / balance indicator */}
          <line x1="13.5" y1="12.5" x2="18.5" y2="12.5" />
          <circle cx="16" cy="16.5" r="1.25" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'hud':
      return (
        <svg {...common}>
          <path d="M5.5 22a11.5 11.5 0 1 1 21 0" />
          <path d="M16 19l5.5-6.5" />
          <circle cx="16" cy="19.5" r="2" fill="currentColor" />
          <path d="M9 24.5h14" opacity="0.65" />
        </svg>
      );
    case 'imu-tracker':
    default:
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="11" opacity="0.85" />
          <ellipse cx="16" cy="16" rx="11" ry="4.5" transform="rotate(-28 16 16)" />
          <ellipse cx="16" cy="16" rx="11" ry="4.5" transform="rotate(28 16 16)" opacity="0.7" />
          <circle cx="16" cy="16" r="2.2" fill="currentColor" />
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
  const [stepCount, setStepCount] = useState(0);
  const [paused, setPaused] = useState(false);

  const [bootPhase, setBootPhase] = useState(() => {
    if (typeof window === 'undefined') return 'ready';
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'ready';
    return bootState.done ? 'ready' : 'ignition';
  });

  const activeIndex = ((stepCount % count) + count) % count;
  const activeProject = projects[activeIndex];
  const stepDeg = 360 / count;

  // Defer background STL preloading until AFTER the startup animation completes
  // so synchronous STL/EdgesGeometry parsing never stalls or skips the opening sequence.
  useEffect(() => {
    if (bootPhase !== 'ready') return;
    return preloadBoardModels(projects);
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
        // Quietly warm only the first PCB mid-lock so it's ready right when the beam unfurls
        tWarmFirst = setTimeout(() => {
          if (projects[0]?.model?.src) {
            loadBoardGeometry(projects[0].model).catch(() => {});
          }
        }, 420);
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

  // Periodic automatic rotation — gives 3D PCBs enough time to showcase their full sweep/flip
  useEffect(() => {
    if (bootPhase !== 'ready' || paused || count <= 1) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const dwellMs =
      activeProject?.model?.motion === 'dual-sided'
        ? 6200
        : activeProject?.model?.motion === 'turntable'
        ? 5600
        : activeProject?.model
        ? 5000
        : 3600;

    const id = setTimeout(() => {
      setStepCount((s) => s + 1);
    }, dwellMs);
    return () => clearTimeout(id);
  }, [bootPhase, paused, count, stepCount, activeProject]);

  const finishBootImmediately = useCallback(() => {
    if (bootPhase !== 'ready') {
      bootState.done = true;
      setBootPhase('ready');
      onBootStateChange?.(true);
    }
  }, [bootPhase, onBootStateChange]);

  const prefetchActive = useCallback(() => {
    loadProjectDetail();
    if (activeProject?.gallery?.[0]?.src) preloadImage(activeProject.gallery[0].src);
  }, [activeProject]);

  const openProject = useCallback(
    (project) => {
      finishBootImmediately();
      loadProjectDetail();
      if (project?.gallery?.[0]?.src) preloadImage(project.gallery[0].src);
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

          {/* Softly diffused volumetric holographic light beam emerging from the Omnitrix core */}
          <svg
            aria-hidden="true"
            viewBox="0 0 320 260"
            className={`pointer-events-none absolute bottom-[88px] sm:bottom-[104px] md:bottom-[114px] left-1/2 -translate-x-1/2 w-72 sm:w-96 md:w-[26rem] h-56 sm:h-64 md:h-72 overflow-visible transition-all duration-700 ease-out origin-bottom ${
              isExpanded ? 'opacity-95 scale-y-100' : 'opacity-0 scale-y-0'
            }`}
          >
            <defs>
              <linearGradient id="holo-beam-outer" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#52ff6a" stopOpacity="0.32" />
                <stop offset="32%" stopColor="#4ade80" stopOpacity="0.16" />
                <stop offset="68%" stopColor="#4ade80" stopOpacity="0.05" />
                <stop offset="100%" stopColor="#4ade80" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="holo-beam-core" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#b6ffbe" stopOpacity="0.46" />
                <stop offset="28%" stopColor="#52ff6a" stopOpacity="0.18" />
                <stop offset="65%" stopColor="#4ade80" stopOpacity="0.04" />
                <stop offset="100%" stopColor="#4ade80" stopOpacity="0" />
              </linearGradient>
              <radialGradient id="holo-beam-vignette" cx="50%" cy="88%" r="72%">
                <stop offset="0%" stopColor="white" stopOpacity="1" />
                <stop offset="55%" stopColor="white" stopOpacity="0.72" />
                <stop offset="85%" stopColor="white" stopOpacity="0.18" />
                <stop offset="100%" stopColor="white" stopOpacity="0" />
              </radialGradient>
              <mask id="holo-beam-mask">
                <rect width="320" height="260" fill="url(#holo-beam-vignette)" />
              </mask>
              <filter id="holo-blur-wide" x="-30%" y="-25%" width="160%" height="150%">
                <feGaussianBlur stdDeviation="18" />
              </filter>
              <filter id="holo-blur-core" x="-25%" y="-20%" width="150%" height="140%">
                <feGaussianBlur stdDeviation="8" />
              </filter>
            </defs>

            <g mask="url(#holo-beam-mask)">
              {/* Wide atmospheric light scatter */}
              <path
                d="M 122 252 L 198 252 L 296 18 L 24 18 Z"
                fill="url(#holo-beam-outer)"
                filter="url(#holo-blur-wide)"
              />
              {/* Brighter inner projector core */}
              <path
                d="M 136 254 L 184 254 L 242 36 L 78 36 Z"
                fill="url(#holo-beam-core)"
                filter="url(#holo-blur-core)"
              />
            </g>
          </svg>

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
                <PcbHologram model={activeProject.model} variant="hologram" />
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
                className="w-full h-full pointer-events-none transition-all duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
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
                        className={`pointer-events-none ${isActive ? 'text-[#d9ffe0]' : 'text-[#52ff6a]/78'}`}
                      >
                        <g transform="translate(-15, -15)">
                          <ProjectHoloIcon id={project.id} size={30} />
                        </g>
                      </g>
                    </g>
                  );
                })}
              </svg>

              {/* Central Omnitrix Core Dial */}
              <div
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
                  size={86}
                  active
                  className="text-[#52ff6a] drop-shadow-[0_0_12px_rgba(82,255,106,0.7)]"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Strictly fixed-height project title + clear hologram click prompt */}
      <div
        className={`mt-1 sm:mt-2 w-full max-w-[30rem] h-[4.75rem] flex flex-col items-center justify-center text-center px-4 transition-all duration-500 ease-out ${
          isReady ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        <h1 className="font-display text-xl sm:text-2xl font-medium tracking-tight text-white leading-snug">
          {activeProject.title}
        </h1>

        <p className="mt-1.5 font-mono text-[10px] tracking-[0.2em] uppercase text-neutral-500">
          Click hologram to open project
        </p>
      </div>
    </div>
  );
}
