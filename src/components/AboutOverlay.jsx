import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRightIcon, CloseIcon, OmnitrixIcon } from './icons';
import { experience, languages, tools } from '../data/content';
import { asset } from '../utils';

/**
 * High-contrast frosted "About Me" overlay.
 * Heavy backdrop blur + dark obsidian card container keeps background stars and 3D boards
 * cleanly blocked so every line of text stays sharp and legible.
 */
export default function AboutOverlay({ onClose }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const linkPill =
    'group inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-white/[0.1] bg-white/[0.03] text-xs font-mono text-neutral-200 hover:border-[#4ade80]/55 hover:bg-[#4ade80]/[0.06] hover:text-[#86efac] active:scale-[0.96] transition-all duration-200 cursor-pointer';

  const openExternal = (url) => window.open(url, '_blank', 'noopener,noreferrer');

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 fade-in overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="About Me"
    >
      {/* High-contrast dark backdrop with lightweight blur (much easier on integrated/mobile GPUs) */}
      <div
        className="fixed inset-0 bg-[#020407]/94 backdrop-blur-md cursor-pointer"
        onClick={onClose}
      />

      <div className="modal-enter relative z-10 w-full max-w-xl my-auto rounded-2xl bg-[#070b10]/98 border border-white/[0.11] shadow-[0_32px_90px_rgba(0,0,0,0.95)] p-6 sm:p-8 text-left overflow-hidden">
        {/* Subtle top emerald highlight hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#4ade80]/45 to-transparent"
        />
        {/* Top bar */}
        <div className="flex items-center justify-between gap-4 pb-5 mb-6 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <OmnitrixIcon size={20} base active className="text-[#4ade80] omni-glow" />
            <h2 className="font-mono text-xs tracking-[0.22em] uppercase text-neutral-200">
              About Me
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close About Me"
            className="p-1.5 rounded-full text-neutral-400 hover:text-white hover:bg-white/[0.08] active:scale-90 transition-all duration-200 bg-transparent border-none cursor-pointer"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        {/* Mofe's own authentic bio */}
        <div className="mb-7">
          <h3 className="font-display text-2xl font-medium text-white tracking-tight mb-3">
            Mofe Omolade
          </h3>
          <p className="text-sm sm:text-[15px] leading-relaxed text-neutral-300">
            Second-year UBC Computer Engineering student focusing on electrical hardware design.
            Currently building BMS hardware for UBC Formula Electric. Seeking a co-op for <span className="text-[#4ade80] font-medium">Summer &apos;27</span>.
          </p> 
        </div>

        {/* Experience */}
        <section className="mb-7">
          <h3 className="font-mono text-[11px] tracking-[0.2em] uppercase text-neutral-500 mb-3.5">
            Experience
          </h3>
          <ul className="divide-y divide-white/[0.06]">
            {experience.map((job) => (
              <li
                key={`${job.org}-${job.dates}`}
                className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 text-sm"
              >
                <div>
                  <span className="text-white font-medium">{job.role}</span>
                  <span className="text-neutral-500 font-mono text-xs ml-2">@ {job.org}</span>
                </div>
                <span className="font-mono text-[11px] text-neutral-500 shrink-0">
                  {job.dates}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Tools & Languages */}
        <section className="mb-7">
          <h3 className="font-mono text-[11px] tracking-[0.2em] uppercase text-neutral-500 mb-3">
            Tools &amp; Languages
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {[...tools, ...languages].map((item) => (
              <span
                key={item.title}
                className="font-mono text-[11px] text-neutral-200 px-2.5 py-1 rounded-full border border-white/[0.09] bg-white/[0.03] hover:border-[#4ade80]/40 hover:text-[#b7ffd0] transition-colors duration-200 cursor-default"
              >
                {item.title}
              </span>
            ))}
          </div>
        </section>

        {/* Direct Links */}
        <div className="pt-5 border-t border-white/[0.08] flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              window.location.href = 'mailto:omolade.mofe@gmail.com';
            }}
            className={linkPill}
          >
            Email <ArrowUpRightIcon size={12} className="opacity-65 group-hover:opacity-100" />
          </button>
          <button
            type="button"
            onClick={() => openExternal('https://linkedin.com/in/momolade')}
            className={linkPill}
          >
            LinkedIn <ArrowUpRightIcon size={12} className="opacity-65 group-hover:opacity-100" />
          </button>
          <button
            type="button"
            onClick={() => openExternal('https://github.com/mofeomolade')}
            className={linkPill}
          >
            GitHub <ArrowUpRightIcon size={12} className="opacity-65 group-hover:opacity-100" />
          </button>
          <button
            type="button"
            onClick={() => openExternal('https://x.com/mofeomolade')}
            className={linkPill}
          >
            X <ArrowUpRightIcon size={12} className="opacity-65 group-hover:opacity-100" />
          </button>
          <button
            type="button"
            onClick={() => openExternal(asset('resume.pdf'))}
            className={linkPill}
          >
            Resume <ArrowUpRightIcon size={12} className="opacity-65 group-hover:opacity-100" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
