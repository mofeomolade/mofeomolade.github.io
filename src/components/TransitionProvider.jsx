import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { OmnitrixIcon } from './icons';
import { TransitionContext } from '../hooks';

/**
 * Page transition controller:
 * - 'enter' (default): Ben 10 green side-wipe — symmetrical 50%/50% emerald curtains sweep inward,
 *   meet cleanly at exact screen center behind the Omnitrix emblem, swap routes, and expand back out.
 * - 'return': Subtle reverse Omnitrix pulse when leaving a project back to Home.
 */
export function TransitionProvider({ children }) {
  const navigate = useNavigate();
  const [transition, setTransition] = useState({ mode: null, stage: 'idle' });
  const busyRef = useRef(false);
  const timersRef = useRef([]);

  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };

  useEffect(() => () => clearTimers(), []);

  const transformTo = useCallback(
    (to, mode = 'enter') => {
      if (busyRef.current) return;

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        navigate(to);
        return;
      }

      busyRef.current = true;
      clearTimers();

      if (mode === 'return') {
        setTransition({ mode: 'return', stage: 'closing' });

        const t1 = setTimeout(() => {
          navigate(to);
          window.scrollTo({ top: 0, behavior: 'instant' });
        }, 340);

        const t2 = setTimeout(() => {
          setTransition({ mode: 'return', stage: 'opening' });
        }, 400);

        const t3 = setTimeout(() => {
          setTransition({ mode: null, stage: 'idle' });
          busyRef.current = false;
        }, 840);

        timersRef.current = [t1, t2, t3];
        return;
      }

      setTransition({ mode: 'enter', stage: 'closing' });

      const t1 = setTimeout(() => {
        navigate(to);
        window.scrollTo({ top: 0, behavior: 'instant' });
      }, 450);

      const t2 = setTimeout(() => {
        setTransition({ mode: 'enter', stage: 'opening' });
      }, 560);

      const t3 = setTimeout(() => {
        setTransition({ mode: null, stage: 'idle' });
        busyRef.current = false;
      }, 1100);

      timersRef.current = [t1, t2, t3];
    },
    [navigate]
  );

  const { mode, stage } = transition;

  return (
    <TransitionContext.Provider value={transformTo}>
      {children}

      {stage !== 'idle' &&
        mode === 'enter' &&
        createPortal(
          <div
            aria-hidden="true"
            className="fixed inset-0 z-[110] pointer-events-none overflow-hidden"
          >
            {/* Left half curtain — exact 50% width so seam meets dead-center */}
            <div
              className={`absolute inset-y-0 left-0 w-1/2 will-change-transform ${
                stage === 'closing' ? 'wipe-left-in' : 'wipe-left-out'
              }`}
              style={{
                background:
                  'linear-gradient(90deg, #041c0d 0%, #15803d 52%, #4ade80 94%, #86ff9a 100%)',
              }}
            />

            {/* Right half curtain — exact 50% width mirroring left */}
            <div
              className={`absolute inset-y-0 right-0 w-1/2 will-change-transform ${
                stage === 'closing' ? 'wipe-right-in' : 'wipe-right-out'
              }`}
              style={{
                background:
                  'linear-gradient(270deg, #041c0d 0%, #15803d 52%, #4ade80 94%, #86ff9a 100%)',
              }}
            />

            {/* Exact center seam glow */}
            <div
              className={`absolute inset-y-0 left-1/2 -translate-x-1/2 w-1.5 transition-opacity duration-150 ${
                stage === 'closing' ? 'wipe-seam-in' : 'opacity-0'
              }`}
              style={{
                background: 'linear-gradient(90deg, transparent, #d9ffde 50%, transparent)',
                boxShadow: '0 0 36px 8px rgba(134, 255, 154, 0.7)',
              }}
            />

            {/* Dead-center Omnitrix emblem */}
            <div
              className={`fixed inset-0 grid place-items-center transition-opacity duration-150 ${
                stage === 'closing' ? 'wipe-emblem-in' : 'opacity-0'
              }`}
            >
              <OmnitrixIcon
                size={64}
                active
                className="text-[#e6ffe9] drop-shadow-[0_0_24px_rgba(255,255,255,0.85)]"
              />
            </div>
          </div>,
          document.body
        )}

      {stage !== 'idle' &&
        mode === 'return' &&
        createPortal(
          <div
            aria-hidden="true"
            className="fixed inset-0 z-[110] pointer-events-none overflow-hidden flex items-center justify-center"
          >
            {/* Subtle dark-emerald cosmic veil */}
            <div
              className={`absolute inset-0 bg-[#030705] transition-opacity duration-250 ${
                stage === 'closing' ? 'opacity-90' : 'opacity-0'
              }`}
            />
            {/* Crisp reverse Omnitrix pulse ring */}
            <div
              className={`relative flex items-center justify-center ${
                stage === 'closing' ? 'return-pulse-in' : 'return-pulse-out'
              }`}
            >
              <span className="absolute w-32 h-32 rounded-full border border-[#4ade80]/55 shadow-[0_0_32px_rgba(74,222,128,0.4)]" />
              <OmnitrixIcon
                size={44}
                active
                className="text-[#52ff6a] drop-shadow-[0_0_16px_rgba(82,255,106,0.75)]"
              />
            </div>
          </div>,
          document.body
        )}
    </TransitionContext.Provider>
  );
}
