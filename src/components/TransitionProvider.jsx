import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { TransitionContext } from '../hooks';

/**
 * Quiet, muted crossfade transition between Home and Project pages.
 * Briefly dips through the page background color to hide the route swap cleanly
 * and optionally waits briefly (capped) for route/CAD prefetch so the destination
 * renders hydrated on its very first painted frame.
 */
export function TransitionProvider({ children }) {
  const navigate = useNavigate();
  const [stage, setStage] = useState('idle'); // 'idle' | 'init' | 'closing' | 'opening'

  const busyRef = useRef(false);
  const timersRef = useRef([]);
  const rafsRef = useRef([]);
  const cancelledRef = useRef(false);

  const clearScheduled = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    rafsRef.current.forEach(cancelAnimationFrame);
    rafsRef.current = [];
  };

  useEffect(
    () => () => {
      cancelledRef.current = true;
      clearScheduled();
    },
    []
  );

  const transformTo = useCallback(
    (to, options) => {
      if (busyRef.current) return;

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        navigate(to);
        return;
      }

      const waitFor =
        options && typeof options === 'object' && options.waitFor ? options.waitFor : null;

      busyRef.current = true;
      clearScheduled();
      setStage('init');

      const r1 = requestAnimationFrame(() => {
        const r2 = requestAnimationFrame(() => {
          setStage('closing');
        });
        rafsRef.current.push(r2);
      });
      rafsRef.current.push(r1);

      const finishSwap = () => {
        if (cancelledRef.current) return;
        navigate(to);
        window.scrollTo({ top: 0, behavior: 'instant' });

        const tOpen = setTimeout(() => {
          setStage('opening');
        }, 30);

        const tDone = setTimeout(() => {
          setStage('idle');
          busyRef.current = false;
        }, 240);

        timersRef.current.push(tOpen, tDone);
      };

      const minClose = new Promise((resolve) => {
        const t = setTimeout(resolve, 150);
        timersRef.current.push(t);
      });

      if (waitFor) {
        const cappedWait = Promise.race([
          Promise.resolve(waitFor).catch(() => {}),
          new Promise((resolve) => {
            const t = setTimeout(resolve, 380);
            timersRef.current.push(t);
          }),
        ]);
        Promise.all([minClose, cappedWait]).then(finishSwap);
      } else {
        minClose.then(finishSwap);
      }
    },
    [navigate]
  );

  return (
    <TransitionContext.Provider value={transformTo}>
      {children}

      {stage !== 'idle' &&
        createPortal(
          <div
            aria-hidden="true"
            className={`fixed inset-0 z-[110] pointer-events-none bg-[#040608] transition-opacity ease-out overflow-hidden ${
              stage === 'closing'
                ? 'opacity-100 duration-150'
                : 'opacity-0 duration-200'
            }`}
          >
            {/* Subtle Omnitrix emerald core veil pulse during route transform */}
            <div
              className={`absolute inset-0 transition-transform ease-out ${
                stage === 'closing'
                  ? 'scale-100 duration-150'
                  : 'scale-125 duration-200'
              }`}
              style={{
                background:
                  'radial-gradient(circle at 50% 48%, rgba(82, 255, 106, 0.14) 0%, rgba(74, 222, 128, 0.04) 26%, transparent 56%)',
              }}
            />
          </div>,
          document.body
        )}
    </TransitionContext.Provider>
  );
}
