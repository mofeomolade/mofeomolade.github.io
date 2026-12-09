import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { OmnitrixIcon } from './icons';
import { TransitionContext } from '../hooks';

function measureOmnitrixCoreOffset() {
  const el = document.querySelector('[data-omnitrix-core="true"]');
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return {
    dx: rect.left + rect.width / 2 - window.innerWidth / 2,
    dy: rect.top + rect.height / 2 - window.innerHeight / 2,
  };
}

/**
 * Unified subtle Omnitrix spatial transition:
 * - 'enter' (Home -> Project): Omnitrix dial lifts cleanly UP from the hologram's core into
 *   screen center with a soft emerald pulse, swaps the route, and dissolves to reveal the project.
 * - 'return' (Project -> Home): Omnitrix dial locks at screen center, navigates home, then
 *   glides smoothly DOWN and tilts back into the exact position of the hologram's core dial.
 */
export function TransitionProvider({ children }) {
  const navigate = useNavigate();
  const [transition, setTransition] = useState({
    mode: null,
    stage: 'idle', // 'idle' | 'init' | 'closing' | 'opening'
    offset: { dx: 0, dy: 0 },
    hasCoreTarget: false,
  });

  const busyRef = useRef(false);
  const timersRef = useRef([]);
  const rafsRef = useRef([]);

  const clearScheduled = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    rafsRef.current.forEach(cancelAnimationFrame);
    rafsRef.current = [];
  };

  useEffect(() => () => clearScheduled(), []);

  const transformTo = useCallback(
    (to, mode = 'enter') => {
      if (busyRef.current) return;

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        navigate(to);
        return;
      }

      busyRef.current = true;
      clearScheduled();

      if (mode === 'enter') {
        const core = measureOmnitrixCoreOffset();
        setTransition({
          mode: 'enter',
          stage: 'init',
          offset: core || { dx: 0, dy: 0 },
          hasCoreTarget: Boolean(core),
        });

        const r1 = requestAnimationFrame(() => {
          const r2 = requestAnimationFrame(() => {
            setTransition((prev) => ({ ...prev, stage: 'closing' }));
          });
          rafsRef.current.push(r2);
        });
        rafsRef.current.push(r1);

        const tSwap = setTimeout(() => {
          navigate(to);
          window.scrollTo({ top: 0, behavior: 'instant' });
        }, 430);

        const tOpen = setTimeout(() => {
          setTransition((prev) => ({ ...prev, stage: 'opening' }));
        }, 480);

        const tDone = setTimeout(() => {
          setTransition({
            mode: null,
            stage: 'idle',
            offset: { dx: 0, dy: 0 },
            hasCoreTarget: false,
          });
          busyRef.current = false;
        }, 880);

        timersRef.current = [tSwap, tOpen, tDone];
        return;
      }

      // mode === 'return' (Project -> Home)
      setTransition({
        mode: 'return',
        stage: 'init',
        offset: { dx: 0, dy: 0 },
        hasCoreTarget: false,
      });

      const r1 = requestAnimationFrame(() => {
        const r2 = requestAnimationFrame(() => {
          setTransition((prev) => ({ ...prev, stage: 'closing' }));
        });
        rafsRef.current.push(r2);
      });
      rafsRef.current.push(r1);

      const tSwap = setTimeout(() => {
        navigate(to);
        window.scrollTo({ top: 0, behavior: 'instant' });
      }, 340);

      const tOpen = setTimeout(() => {
        // Measure the live hologram core now that Home has mounted
        const r3 = requestAnimationFrame(() => {
          const core = measureOmnitrixCoreOffset();
          setTransition({
            mode: 'return',
            stage: 'opening',
            offset: core || { dx: 0, dy: 0 },
            hasCoreTarget: Boolean(core),
          });
        });
        rafsRef.current.push(r3);
      }, 390);

      const tDone = setTimeout(() => {
        setTransition({
          mode: null,
          stage: 'idle',
          offset: { dx: 0, dy: 0 },
          hasCoreTarget: false,
        });
        busyRef.current = false;
      }, 940);

      timersRef.current = [tSwap, tOpen, tDone];
    },
    [navigate]
  );

  const { mode, stage, offset, hasCoreTarget } = transition;

  const getEmblemStyle = () => {
    if (mode === 'enter') {
      if (stage === 'init') {
        return hasCoreTarget
          ? {
              transform: `translate3d(${offset.dx}px, ${offset.dy}px, 0) rotateX(62deg) scale(1) rotate(0deg)`,
              opacity: 1,
              transition: 'none',
            }
          : {
              transform: 'translate3d(0, 0, 0) rotateX(0deg) scale(0.7) rotate(-20deg)',
              opacity: 0,
              transition: 'none',
            };
      }
      if (stage === 'closing') {
        return {
          transform: 'translate3d(0, 0, 0) rotateX(0deg) scale(1.06) rotate(0deg)',
          opacity: 1,
          transition:
            'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease-out',
        };
      }
      // opening -> reveal project page
      return {
        transform: 'translate3d(0, 0, 0) rotateX(0deg) scale(1.36) rotate(0deg)',
        opacity: 0,
        transition:
          'transform 380ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms ease-out',
      };
    }

    // mode === 'return' (identical transform function list across all stages for smooth GPU interpolation)
    if (stage === 'init') {
      return {
        transform: 'translate3d(0, 0, 0) rotateX(0deg) scale(1.28) rotate(-18deg)',
        opacity: 0,
        transition: 'none',
      };
    }
    if (stage === 'closing') {
      return {
        transform: 'translate3d(0, 0, 0) rotateX(0deg) scale(1.04) rotate(0deg)',
        opacity: 1,
        transition:
          'transform 330ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease-out',
      };
    }
    // opening -> glide cleanly down & tilt directly into the hologram's Omnitrix core, fading out before unmount
    return hasCoreTarget
      ? {
          transform: `translate3d(${offset.dx}px, ${offset.dy}px, 0) rotateX(62deg) scale(1) rotate(0deg)`,
          opacity: 0,
          transition:
            'transform 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease-out 180ms',
        }
      : {
          transform: 'translate3d(0, 0, 0) rotateX(0deg) scale(0.65) rotate(0deg)',
          opacity: 0,
          transition:
            'transform 380ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease-out',
        };
  };

  const veilOpacity = stage === 'closing' ? 'opacity-[0.94]' : 'opacity-0';
  const ringVisible = stage === 'closing';

  return (
    <TransitionContext.Provider value={transformTo}>
      {children}

      {stage !== 'idle' &&
        createPortal(
          <div
            aria-hidden="true"
            className="fixed inset-0 z-[110] pointer-events-none overflow-hidden flex items-center justify-center"
            style={{ perspective: '900px' }}
          >
            {/* Subtle dark-emerald cosmic veil */}
            <div
              className={`absolute inset-0 bg-[#030705] transition-opacity duration-[350ms] ease-out ${veilOpacity}`}
            />

            {/* Floating Omnitrix core emblem traveling between hologram dial <-> screen center */}
            <div
              className="relative flex items-center justify-center will-change-transform"
              style={getEmblemStyle()}
            >
              {/* Subtle glowing emerald pulse ring at peak */}
              <span
                className={`absolute w-36 h-36 rounded-full border border-[#4ade80]/55 shadow-[0_0_36px_rgba(74,222,128,0.38)] transition-all duration-[350ms] ease-out ${
                  ringVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-75'
                }`}
              />
              {/* Matches exact 104px core dial footprint of the Omnitrix hologram */}
              <div className="flex items-center justify-center w-[104px] h-[104px] rounded-full bg-[#05090d] border border-[#52ff6a]/55 shadow-[0_0_40px_rgba(82,255,106,0.38)]">
                <OmnitrixIcon
                  size={86}
                  active
                  className="text-[#52ff6a] drop-shadow-[0_0_14px_rgba(82,255,106,0.75)]"
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </TransitionContext.Provider>
  );
}
