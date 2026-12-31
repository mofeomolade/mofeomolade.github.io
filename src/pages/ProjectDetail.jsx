import { Fragment, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { bootState } from '../bootState';
import { ArrowLeftIcon, ArrowUpRightIcon } from '../components/icons';
import PcbCadViewer from '../components/cad/PcbCadViewer';
import ProjectGallery from '../components/ProjectGallery';
import { getProject } from '../data/content';
import NotFound from './NotFound';
import { useDocumentTitle, useTransformNavigate } from '../hooks';

const linkRank = (label, url) => {
  if (/video/i.test(label)) return 0;
  if (/github\.com/i.test(url)) return 2;
  return 1;
};

function SectionHeading({ children }) {
  return (
    <h2 className="font-display text-lg sm:text-xl font-medium tracking-tight text-[#4ade80] pb-3 mb-6 border-b border-white/[0.08]">
      {children}
    </h2>
  );
}

export default function ProjectDetail() {
  const { id } = useParams();
  const transformTo = useTransformNavigate();
  const project = getProject(id);
  const progressBarRef = useRef(null);

  useDocumentTitle(project ? project.title : 'Not found');

  useEffect(() => {
    if (project?.id) {
      bootState.lastProjectId = project.id;
      bootState.done = true;
    }
  }, [project?.id]);

  // GPU-composited reading progress bar pinned quietly beneath the sticky header
  useEffect(() => {
    const bar = progressBarRef.current;
    if (!bar) return;
    let rafId = 0;
    const update = () => {
      rafId = 0;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      bar.style.transform = `scaleX(${ratio})`;
      bar.style.opacity = window.scrollY > 12 ? '1' : '0';
    };
    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [project?.id]);

  if (!project) return <NotFound />;

  const cadId = typeof project.cad === 'string' ? project.cad : project.cad ? project.id : null;
  const hasCad = Boolean(cadId);
  const hasGallery = !hasCad && project.gallery.length > 0;
  const hasDecisions = project.decisions?.length > 0;
  const improvements = project.improvements || [];

  const resources = [
    ...[...(project.links || [])]
      .sort(([al, au], [bl, bu]) => linkRank(al, au) - linkRank(bl, bu))
      .map(([label, url]) => ({ label, url })),
    ...(project.repo ? [{ label: 'GitHub', url: project.repo }] : []),
  ];

  return (
    <article className="fade-up max-w-5xl w-full mx-auto pb-8">
      {/* Subtle emerald reading-progress hairline along the bottom edge of the sticky header */}
      <div
        aria-hidden="true"
        className="fixed top-16 left-0 right-0 z-40 h-[1.5px] pointer-events-none"
      >
        <div
          ref={progressBarRef}
          className="h-full w-full origin-left bg-gradient-to-r from-[#4ade80]/50 via-[#52ff6a] to-[#86efac] opacity-0 transition-opacity duration-200 will-change-transform"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>

      {/* Top editorial header */}
      <header className="mb-8 md:mb-10">
        <button
          type="button"
          onClick={() => transformTo('/', 'return')}
          className="group inline-flex items-center gap-2 text-xs font-mono tracking-wider text-neutral-500 hover:text-[#4ade80] active:scale-[0.97] transition-all duration-200 mb-6 bg-transparent border-none p-0 cursor-pointer"
        >
          <ArrowLeftIcon size={13} className="transition-transform duration-200 group-hover:-translate-x-0.5" /> Return home
        </button>

        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
          <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-semibold text-white tracking-tight leading-[1.1]">
            {project.title}
          </h1>
          {project.status && (
            <span className="font-mono text-[11px] tracking-[0.18em] uppercase text-[#4ade80]/90">
              {project.status}
            </span>
          )}
        </div>

        <p className="mt-4 text-neutral-400 text-base md:text-[17px] leading-relaxed max-w-3xl">
          {project.desc}
        </p>

        {/* Clean single-line metadata bar */}
        <div className="mt-7 py-3.5 border-y border-white/[0.08] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center font-mono text-xs text-neutral-300 tracking-wide">
            {project.tech.map((t, i) => (
              <Fragment key={t}>
                {i > 0 && (
                  <span
                    className="inline-block w-[3px] h-[3px] rounded-full bg-neutral-500 mx-2.5"
                    aria-hidden="true"
                  />
                )}
                <span>{t}</span>
              </Fragment>
            ))}
          </div>

          {resources.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              {resources.map(({ label, url }) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-center gap-1.5 font-mono text-xs tracking-wide text-neutral-200 hover:text-[#4ade80] transition-colors"
                >
                  <span>{label}</span>
                  <ArrowUpRightIcon
                    size={13}
                    className="text-neutral-500 group-hover:text-[#4ade80] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                  />
                </a>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* Unified Showcase Stage — Interactive PCB Viewer and Photo Gallery are 100% interchangeable */}
      {(hasCad || hasGallery) && (
        <div className="mb-14 md:mb-16">
          {hasCad ? (
            <PcbCadViewer key={project.id} projectId={cadId} title={project.title} />
          ) : (
            <ProjectGallery key={project.id} items={project.gallery} title={project.title} />
          )}
        </div>
      )}

      {/* Editorial engineering breakdown — calm hierarchy with subtle hover focus */}
      <div className="space-y-16">
        <section className="reveal" style={{ '--i': 1 }}>
          <SectionHeading>Technical Highlights</SectionHeading>
          <ul className="divide-y divide-white/[0.06]">
            {project.highlights.map(([label, text]) => (
              <li
                key={label}
                className="group py-6 first:pt-0 last:pb-0 grid grid-cols-1 md:grid-cols-[17.5rem_1fr] gap-2 md:gap-10 transition-colors duration-200"
              >
                <h3 className="text-white group-hover:text-[#b7ffd0] transition-colors duration-200 font-medium text-sm md:text-[15px] leading-snug">
                  {label}
                </h3>
                <p className="text-sm md:text-[15px] leading-[1.7] text-neutral-400 group-hover:text-neutral-300 transition-colors duration-200 m-0">
                  {text}
                </p>
              </li>
            ))}
          </ul>
        </section>

        {hasDecisions && (
          <section className="reveal" style={{ '--i': 2 }}>
            <SectionHeading>Design Choices</SectionHeading>
            <ul className="divide-y divide-white/[0.06]">
              {project.decisions.map((item) => {
                const tradeoffText = item.tradeoff || item.tradeoffs;
                const body = [item.why, tradeoffText]
                  .map((s) => s?.trim())
                  .filter(Boolean)
                  .join(' ');
                return (
                  <li
                    key={item.title}
                    className="group py-6 first:pt-0 last:pb-0 grid grid-cols-1 md:grid-cols-[17.5rem_1fr] gap-2 md:gap-10 transition-colors duration-200"
                  >
                    <h3 className="text-white group-hover:text-[#b7ffd0] transition-colors duration-200 font-medium text-sm md:text-[15px] leading-snug">
                      {item.title}
                    </h3>

                    {body && (
                      <p className="text-sm md:text-[15px] leading-[1.7] text-neutral-400 group-hover:text-neutral-300 transition-colors duration-200 m-0">
                        {body}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {improvements.length > 0 && (
          <section className="reveal" style={{ '--i': 3 }}>
            <SectionHeading>Future Improvements</SectionHeading>
            <ul className="divide-y divide-white/[0.06]">
              {improvements.map((it) => {
                const [label, text] = Array.isArray(it) ? it : [null, it];
                return (
                  <li
                    key={label || text}
                    className="group py-6 first:pt-0 last:pb-0 grid grid-cols-1 md:grid-cols-[17.5rem_1fr] gap-2 md:gap-10 transition-colors duration-200"
                  >
                    {label && (
                      <h3 className="text-white group-hover:text-[#b7ffd0] transition-colors duration-200 font-medium text-sm md:text-[15px] leading-snug">
                        {label}
                      </h3>
                    )}
                    <p
                      className={`text-sm md:text-[15px] leading-[1.7] text-neutral-400 group-hover:text-neutral-300 transition-colors duration-200 m-0 ${
                        label ? '' : 'md:col-span-2'
                      }`}
                    >
                      {text}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      <footer className="mt-16 pt-8 border-t border-white/[0.08] flex justify-start">
        <button
          type="button"
          onClick={() => transformTo('/', 'return')}
          className="group inline-flex items-center gap-2 text-xs font-mono tracking-wider text-neutral-500 hover:text-[#4ade80] active:scale-[0.97] transition-all duration-200 bg-transparent border-none p-0 cursor-pointer"
        >
          <ArrowLeftIcon size={13} className="transition-transform duration-200 group-hover:-translate-x-0.5" /> Return home
        </button>
      </footer>
    </article>
  );
}
