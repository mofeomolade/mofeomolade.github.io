import { Fragment, lazy, Suspense, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { bootState } from '../bootState';
import { ArrowLeftIcon, ArrowUpRightIcon } from '../components/icons';
import ProjectGallery from '../components/ProjectGallery';
import { getProject } from '../data/content';
import NotFound from './NotFound';
import { useDocumentTitle, useTransformNavigate } from '../hooks';
import { loadPcbCadViewer } from '../utils';

const PcbCadViewer = lazy(loadPcbCadViewer);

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

  useDocumentTitle(project ? project.title : 'Not found');

  useEffect(() => {
    if (project?.id) {
      bootState.lastProjectId = project.id;
      bootState.done = true;
    }
  }, [project?.id]);

  if (!project) return <NotFound />;

  const hasCad = Boolean(project.cad);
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
      {/* Top editorial header */}
      <header className="mb-8 md:mb-10">
        <button
          type="button"
          onClick={() => transformTo('/', 'return')}
          className="inline-flex items-center gap-2 text-xs font-mono tracking-wider text-neutral-500 hover:text-[#4ade80] transition-colors mb-6 bg-transparent border-none p-0 cursor-pointer"
        >
          <ArrowLeftIcon size={13} /> Return home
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
            <Suspense
              fallback={
                <div
                  className="rounded-xl border border-white/[0.16] bg-[#0c121b] h-[25rem] sm:h-[31rem] md:h-[35rem] flex items-center justify-center"
                  aria-busy="true"
                >
                  <span className="font-mono text-xs tracking-[0.18em] uppercase text-[#4ade80]">
                    Loading PCB viewer…
                  </span>
                </div>
              }
            >
              <PcbCadViewer key={project.id} projectId={project.id} title={project.title} />
            </Suspense>
          ) : (
            <ProjectGallery key={project.id} items={project.gallery} title={project.title} />
          )}
        </div>
      )}

      {/* Editorial engineering breakdown — calm hierarchy, zero popping accordions */}
      <div className="space-y-16">
        <section>
          <SectionHeading>Technical Highlights</SectionHeading>
          <ul className="divide-y divide-white/[0.06]">
            {project.highlights.map(([label, text]) => (
              <li
                key={label}
                className="py-6 first:pt-0 last:pb-0 grid grid-cols-1 md:grid-cols-[17.5rem_1fr] gap-2 md:gap-10"
              >
                <h3 className="text-white font-medium text-sm md:text-[15px] leading-snug">
                  {label}
                </h3>
                <p className="text-sm md:text-[15px] leading-[1.7] text-neutral-400 m-0">
                  {text}
                </p>
              </li>
            ))}
          </ul>
        </section>

        {hasDecisions && (
          <section>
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
                    className="py-6 first:pt-0 last:pb-0 grid grid-cols-1 md:grid-cols-[17.5rem_1fr] gap-2 md:gap-10"
                  >
                    <h3 className="text-white font-medium text-sm md:text-[15px] leading-snug">
                      {item.title}
                    </h3>

                    {body && (
                      <p className="text-sm md:text-[15px] leading-[1.7] text-neutral-400 m-0">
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
          <section>
            <SectionHeading>Future Improvements</SectionHeading>
            <ul className="divide-y divide-white/[0.06]">
              {improvements.map((it) => {
                const [label, text] = Array.isArray(it) ? it : [null, it];
                return (
                  <li
                    key={label || text}
                    className="py-6 first:pt-0 last:pb-0 grid grid-cols-1 md:grid-cols-[17.5rem_1fr] gap-2 md:gap-10"
                  >
                    {label && (
                      <h3 className="text-white font-medium text-sm md:text-[15px] leading-snug">
                        {label}
                      </h3>
                    )}
                    <p
                      className={`text-sm md:text-[15px] leading-[1.7] text-neutral-400 m-0 ${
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
          className="inline-flex items-center gap-2 text-xs font-mono tracking-wider text-neutral-500 hover:text-[#4ade80] transition-colors bg-transparent border-none p-0 cursor-pointer"
        >
          <ArrowLeftIcon size={13} /> Return home
        </button>
      </footer>
    </article>
  );
}
