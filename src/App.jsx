import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { ArrowUpRightIcon, GithubIcon, LinkedinIcon, MailIcon, OmnitrixIcon } from './components/icons';
import Starfield from './components/Starfield';
import { TransitionProvider } from './components/TransitionProvider';
import { useDocumentTitle, useTransformNavigate } from './hooks';
import { asset, loadNotFound, loadProjectDetail } from './utils';
import Home from './pages/Home';

const loadAboutOverlay = () => import('./components/AboutOverlay');
const AboutOverlay = lazy(loadAboutOverlay);
const ProjectDetail = lazy(loadProjectDetail);
const NotFound = lazy(loadNotFound);

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

function HomeRoute() {
  useDocumentTitle('');
  return <Home />;
}

const LEGACY_SLUGS = {
  'actuator-controller': 'linespider',
  'powerline-robot': 'linespider',
  'battery-pack-boards': 'bms',
  'buck-converter': 'buck',
  drivetrain: 'rover',
};

function LegacyProjectRedirect() {
  const { id } = useParams();
  const nextId = id ? LEGACY_SLUGS[id] || id : '';
  return <Navigate to={nextId ? `/${nextId}` : '/'} replace />;
}

function ProjectRoute() {
  const { id } = useParams();
  if (id && LEGACY_SLUGS[id]) {
    return <Navigate to={`/${LEGACY_SLUGS[id]}`} replace />;
  }
  return <ProjectDetail />;
}

const openExternal = (url) => {
  window.open(url, '_blank', 'noopener,noreferrer');
};

const socialBtn =
  'text-neutral-500 hover:text-[#4ade80] transition-all hover:-translate-y-0.5 active:scale-90 duration-200 bg-transparent border-none p-0 cursor-pointer';
const wrap = 'w-full max-w-[82rem] mx-auto px-5 sm:px-8 md:px-12';

function AppShell() {
  const { pathname } = useLocation();
  const transformTo = useTransformNavigate();
  const isHome = pathname === '/';
  const [aboutOpen, setAboutOpen] = useState(false);

  const handleGoHome = () => {
    if (!isHome) {
      transformTo('/', 'return');
    }
  };

  return (
    <div className={`${isHome ? 'h-dvh overflow-hidden' : 'min-h-dvh'} flex flex-col relative`}>
      <Starfield />
      <ScrollToTop />

      {/* Minimal cosmic header */}
      <header className="sticky top-0 z-40 border-b border-white/[0.05] bg-[#040608]/75 backdrop-blur-xl">
        <div className={`${wrap} h-16 flex items-center justify-between gap-4`}>
          {isHome ? (
            <div className="inline-flex items-center gap-2.5 text-white select-none">
              <OmnitrixIcon size={20} base className="text-[#4ade80] omni-glow" />
              <span className="font-display text-sm sm:text-[15px] font-medium tracking-tight">
                Mofe Omolade
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleGoHome}
              className="group inline-flex items-center gap-2.5 text-white hover:text-white transition-colors bg-transparent border-none p-0 cursor-pointer"
            >
              <OmnitrixIcon
                size={20}
                base
                className="text-[#4ade80] transition-transform duration-500 group-hover:rotate-90 omni-glow"
              />
              <span className="font-display text-sm sm:text-[15px] font-medium tracking-tight">
                Mofe Omolade
              </span>
            </button>
          )}

          <nav aria-label="Main" className="flex items-center gap-5 sm:gap-7">
            <button
              type="button"
              onClick={() => setAboutOpen(true)}
              onPointerEnter={() => loadAboutOverlay().catch(() => {})}
              onFocus={() => loadAboutOverlay().catch(() => {})}
              aria-haspopup="dialog"
              className="text-xs sm:text-[13px] tracking-wide text-neutral-300 hover:text-[#4ade80] active:scale-[0.97] transition-all duration-200 bg-transparent border-none p-0 cursor-pointer"
            >
              About Me
            </button>
            <button
              type="button"
              onClick={() => openExternal(asset('resume.pdf'))}
              className="group inline-flex items-center gap-1 text-xs sm:text-[13px] tracking-wide text-neutral-300 hover:text-[#4ade80] active:scale-[0.97] transition-all duration-200 bg-transparent border-none p-0 cursor-pointer"
            >
              Resume{' '}
              <ArrowUpRightIcon
                size={13}
                className="opacity-70 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              />
            </button>
          </nav>
        </div>
      </header>

      <main
        className={`${wrap} relative z-10 flex-1 flex flex-col ${
          isHome ? 'py-2 justify-center overflow-hidden' : 'pt-8 md:pt-12 pb-16 md:pb-24'
        }`}
      >
        <Suspense
          fallback={
            <div
              className="h-72 rounded-2xl border border-white/[0.05] bg-[#080c11]/50 img-shimmer"
              aria-busy="true"
            />
          }
        >
          <Routes>
            <Route path="/" element={<HomeRoute />} />
            <Route path="/projects" element={<Navigate to="/" replace />} />
            <Route path="/projects/:id" element={<LegacyProjectRedirect />} />
            <Route path="/:id" element={<ProjectRoute />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>

      {/* Quiet minimal footer — buttons avoid Chrome's bottom-left URL preview popup on hover */}
      <footer className="relative z-10 border-t border-white/[0.05]">
        <div className={`${wrap} py-6 flex items-center gap-4 text-xs text-neutral-500`}>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => openExternal('https://github.com/mofeomolade')}
              aria-label="GitHub profile"
              className={socialBtn}
            >
              <GithubIcon size={18} />
            </button>
            <button
              type="button"
              onClick={() => openExternal('https://linkedin.com/in/momolade')}
              aria-label="LinkedIn profile"
              className={socialBtn}
            >
              <LinkedinIcon size={18} />
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = 'mailto:omolade.mofe@gmail.com';
              }}
              aria-label="Email"
              className={socialBtn}
            >
              <MailIcon size={18} />
            </button>
          </div>
        </div>
      </footer>

      {aboutOpen && (
        <Suspense fallback={null}>
          <AboutOverlay onClose={() => setAboutOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}

export default function App() {
  return (
    <TransitionProvider>
      <AppShell />
    </TransitionProvider>
  );
}
