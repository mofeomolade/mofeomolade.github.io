import { Fragment, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { bootState } from '../bootState';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  FileTextIcon,
  GithubIcon,
  PlayIcon,
} from '../components/icons';
import ProjectGallery from '../components/ProjectGallery';
import { BulletPoint, SectionLabel, Tag, cardClass } from '../components/ui';
import { getProject } from '../data/content';
import NotFound from './NotFound';
import { useDocumentTitle, useTransformNavigate } from '../hooks';

const kindOf = (label, url) => {
  if (/video/i.test(label)) return { Icon: PlayIcon, name: 'Video', rank: 0 };
  if (/github\.com/i.test(url)) return { Icon: GithubIcon, name: 'Code', rank: 2 };
  return { Icon: FileTextIcon, name: 'Document', rank: 1 };
};

function ResourceRow({ label, url, icon: CustomIcon, category }) {
  const inferred = kindOf(label, url);
  const Icon = CustomIcon || inferred.Icon;
  const tag = category || inferred.name;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center gap-3.5 px-3.5 py-3 rounded-xl border border-white/[0.08] bg-white/[0.02] hover:border-[#4ade80]/45 hover:bg-[#4ade80]/[0.06] transition-colors"
    >
      <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-[#4ade80]/10 text-[#4ade80] shrink-0">
        <Icon size={17} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[10px] font-mono tracking-[0.18em] text-neutral-500 group-hover:text-[#4ade80]/90 uppercase transition-colors">
          {tag}
        </span>
        <span className="block text-sm text-neutral-100 font-medium group-hover:text-white transition-colors truncate">
          {label}
        </span>
      </span>
      <ArrowUpRightIcon
        size={15}
        className="text-neutral-500 group-hover:text-[#4ade80] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
      />
    </a>
  );
}

function Decision({ item, n }) {
  const tradeoffText = item.tradeoff || item.tradeoffs;
  const more = [
    ['Why', item.why],
    ['Tradeoff', tradeoffText],
  ].filter(([, v]) => v);

  return (
    <li className="py-5 first:pt-0 last:pb-0">
      <details className="group">
        <summary className="flex items-start gap-3.5 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          <span className="font-mono text-xs text-[#4ade80]/80 tracking-widest pt-1">
            {String(n + 1).padStart(2, '0')}
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-white font-medium text-base md:text-[17px] group-hover:text-[#86efac] transition-colors">
              {item.title}
            </span>
            <span className="block text-neutral-400 text-sm mt-1">{item.chose}</span>
          </span>
          <ArrowRightIcon
            size={15}
            className="mt-1.5 shrink-0 text-neutral-600 group-hover:text-[#4ade80] group-open:rotate-90 transition-transform"
          />
        </summary>
        <dl className="grid grid-cols-1 sm:grid-cols-[5.5rem_1fr] gap-x-4 gap-y-2.5 text-sm md:text-[15px] mt-4 pl-8">
          {more.map(([label, text]) => (
            <Fragment key={label}>
              <dt className="font-mono text-[11px] tracking-[0.18em] uppercase text-neutral-500 pt-0.5">
                {label}
              </dt>
              <dd className="text-neutral-300 leading-relaxed">{text}</dd>
            </Fragment>
          ))}
        </dl>
      </details>
    </li>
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

  const hasGallery = project.gallery.length > 0;
  const hasDecisions = project.decisions?.length > 0;
  const hasLinks = project.links?.length > 0 || Boolean(project.repo);
  const improvements = project.improvements || [];
  const links = [...(project.links || [])].sort(
    ([al, au], [bl, bu]) => kindOf(al, au).rank - kindOf(bl, bu).rank
  );

  return (
    <article className="fade-up flex flex-col gap-6 max-w-6xl w-full mx-auto">
      <header className="pb-1">
        <button
          type="button"
          onClick={() => transformTo('/', 'return')}
          className="inline-flex items-center gap-2 text-xs font-mono tracking-wider text-neutral-400 hover:text-[#4ade80] transition-colors mb-5 bg-transparent border-none p-0 cursor-pointer"
        >
          <ArrowLeftIcon size={14} /> Return home
        </button>

        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-3xl md:text-5xl font-semibold text-white tracking-tight leading-tight">
            {project.title}
          </h1>
          {project.status && (
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-widest uppercase text-[#86efac] bg-[#4ade80]/10 border border-[#4ade80]/25 rounded-full px-2.5 py-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80] pulse-soft" aria-hidden="true" />
              {project.status}
            </span>
          )}
        </div>
      </header>

      {/* Top row: project gallery on left, cleanly aligned sidebar cards on right */}
      <div className="grid lg:grid-cols-5 gap-6">
        {hasGallery && (
          <div className="lg:col-span-3 relative lg:min-h-[27rem]">
            <ProjectGallery key={project.id} items={project.gallery} />
          </div>
        )}

        <aside
          aria-label="Project overview and resources"
          className={
            hasGallery
              ? 'lg:col-span-2 flex flex-col gap-4'
              : 'lg:col-span-5 grid md:grid-cols-2 gap-4'
          }
        >
          <section className={`${cardClass} flex-1 ${hasGallery ? '' : 'md:col-span-2'}`}>
            <SectionLabel className="mb-3.5">Overview</SectionLabel>
            <p className="text-neutral-300 text-sm md:text-[15px] leading-relaxed">{project.desc}</p>
          </section>

          {hasLinks && (
            <section className={cardClass}>
              <SectionLabel className="mb-3.5">Videos &amp; Links</SectionLabel>
              <div className="flex flex-col gap-2.5">
                {links.map(([label, url]) => (
                  <ResourceRow key={url} label={label} url={url} />
                ))}
                {project.repo && (
                  <ResourceRow
                    label="View on GitHub"
                    url={project.repo}
                    icon={GithubIcon}
                    category="Code"
                  />
                )}
              </div>
            </section>
          )}

          <section className={`${cardClass} ${!hasGallery && !hasLinks ? 'md:col-span-2' : ''}`}>
            <SectionLabel className="mb-3.5">Tools</SectionLabel>
            <div className="flex flex-wrap gap-2">
              {project.tech.map((t) => (
                <Tag key={t}>{t}</Tag>
              ))}
            </div>
          </section>
        </aside>
      </div>

      {hasDecisions && (
        <section className={cardClass}>
          <SectionLabel className="mb-5">Key Design Choices</SectionLabel>
          <ul className="divide-y divide-white/[0.06]">
            {project.decisions.map((item, i) => (
              <Decision key={item.title} item={item} n={i} />
            ))}
          </ul>
        </section>
      )}

      <section className={cardClass}>
        <SectionLabel className="mb-5">Technical Highlights</SectionLabel>
        <ul className="space-y-5 text-neutral-300 text-sm md:text-[15px]">
          {project.highlights.map(([label, text]) => (
            <li key={label} className="flex items-start gap-3.5">
              <BulletPoint />
              <span className="leading-relaxed">
                <strong className="text-white block mb-1 font-medium">{label}</strong>
                {text}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {improvements.length > 0 && (
        <section className={cardClass}>
          <SectionLabel className="mb-5">Future Improvements</SectionLabel>
          <ul className="space-y-4 text-neutral-300 text-sm md:text-[15px]">
            {improvements.map((it) => {
              const [label, text] = Array.isArray(it) ? it : [null, it];
              return (
                <li key={label || text} className="flex items-start gap-3.5">
                  <BulletPoint />
                  <span className="leading-relaxed">
                    {label && <strong className="text-white block mb-1 font-medium">{label}</strong>}
                    {text}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <div className="pt-2 flex justify-start">
        <button
          type="button"
          onClick={() => transformTo('/', 'return')}
          className="inline-flex items-center gap-2 text-xs font-mono tracking-wider text-neutral-400 hover:text-[#4ade80] transition-colors bg-transparent border-none p-0 cursor-pointer"
        >
          <ArrowLeftIcon size={14} /> Return home
        </button>
      </div>
    </article>
  );
}
