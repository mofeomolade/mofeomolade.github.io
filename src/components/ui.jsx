import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CloseIcon, GitIcon, OmnitrixIcon, PythonIcon } from './icons';
import { asset } from '../utils';

export const cardClass =
  'w-full relative p-6 md:p-7 bg-[#080c11]/75 backdrop-blur-sm rounded-2xl border border-white/[0.07] text-left flex flex-col';

export const interactiveCardClass =
  `${cardClass} group transition-all duration-300 hover:border-[#4ade80]/35 hover:bg-[#0b1118]/85 hover:-translate-y-0.5 hover:shadow-[0_14px_44px_-18px_rgba(74,222,128,0.22)] focus-visible:border-[#4ade80]/50`;

export const btnPrimary =
  'inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#4ade80] text-[#040806] text-xs font-semibold font-mono tracking-wider uppercase hover:bg-[#62f096] transition-colors';

export const btnGhost =
  'inline-flex items-center gap-2 px-4 py-2 rounded-full border border-white/12 bg-white/[0.02] text-neutral-300 text-xs font-mono tracking-wider hover:border-[#4ade80]/45 hover:text-[#86efac] transition-colors';

export const SectionLabel = ({ children, className = '' }) => (
  <h3 className={`text-neutral-400 text-[11px] font-mono font-medium tracking-[0.2em] flex items-center gap-2.5 uppercase ${className}`}>
    <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80] shadow-[0_0_8px_rgba(74,222,128,0.75)]" aria-hidden="true" />
    {children}
  </h3>
);

export const Divider = ({ className = 'my-5' }) => (
  <div className={`w-full h-px bg-gradient-to-r from-[#4ade80]/25 via-white/[0.08] to-transparent ${className}`} />
);

export const BulletPoint = () => (
  <span className="w-1.5 h-1.5 mt-[0.55rem] rounded-full bg-[#4ade80]/75 shrink-0" aria-hidden="true" />
);

export const Tag = ({ children }) => (
  <span className="text-[11px] font-mono tracking-wide text-neutral-300 bg-white/[0.03] border border-white/[0.09] rounded-full px-2.5 py-0.5">
    {children}
  </span>
);

export const PageHeading = ({ eyebrow, title, children }) => (
  <div className="mb-10 md:mb-12 reveal">
    {eyebrow && (
      <p className="font-mono text-[11px] tracking-[0.24em] text-[#4ade80]/90 uppercase flex items-center gap-2.5 mb-3">
        <OmnitrixIcon size={14} className="text-[#4ade80]" /> {eyebrow}
      </p>
    )}
    <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-semibold tracking-tight text-white leading-tight">
      {title}
    </h1>
    {children && <p className="text-neutral-400 mt-4 max-w-2xl text-sm md:text-base leading-relaxed">{children}</p>}
  </div>
);

const icons = { git: GitIcon, python: PythonIcon };

export function TechItem({ src, icon, title, size = 28 }) {
  const Icon = icon && icons[icon];
  return (
    <div className="group flex items-center gap-2.5 px-3 py-1.5 rounded-full border border-white/[0.08] bg-white/[0.02] hover:border-[#4ade80]/40 hover:bg-[#4ade80]/[0.05] transition-colors cursor-default">
      {Icon ? (
        <Icon size={15} className="text-neutral-400 group-hover:text-[#4ade80] transition-colors" />
      ) : (
        <div
          role="img"
          aria-label={title}
          className="bg-neutral-400 group-hover:bg-[#4ade80] transition-colors shrink-0"
          style={{
            width: Math.min(size, 18),
            height: Math.min(size, 18),
            WebkitMask: `url(${asset(src)}) center / contain no-repeat`,
            mask: `url(${asset(src)}) center / contain no-repeat`,
          }}
        />
      )}
      <span className="text-neutral-300 group-hover:text-white transition-colors text-xs font-mono">
        {title}
      </span>
    </div>
  );
}

export function SmoothImage({ className = '', shimmerClassName = '', ...props }) {
  const ref = useRef(null);
  const [loaded, setLoaded] = useState(false);

  useLayoutEffect(() => {
    const img = ref.current;
    setLoaded(Boolean(img?.complete && img.naturalWidth > 0));
  }, [props.src]);

  return (
    <>
      {!loaded && <span aria-hidden="true" className={`absolute inset-0 img-shimmer pointer-events-none ${shimmerClassName}`} />}
      <img
        ref={ref}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        className={`${className} transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
        {...props}
      />
    </>
  );
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 md:p-12 fade-in" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/80 backdrop-blur-xl cursor-pointer" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-[#070a0f]/95 border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center p-5 md:p-6 border-b border-white/[0.08]">
          <h2 className="text-xs font-medium font-mono tracking-[0.2em] text-[#4ade80] uppercase flex items-center gap-2">
            <OmnitrixIcon size={15} className="text-[#4ade80]" />
            {title}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-neutral-500 hover:text-white transition-colors bg-transparent border-none cursor-pointer p-1 rounded"
          >
            <CloseIcon size={19} />
          </button>
        </div>
        <div className="p-6 md:p-8 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
