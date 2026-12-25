import OmnitrixDial from '../components/OmnitrixDial';
import { loadBoardGeometry } from '../components/stlCache';
import { projects } from '../data/content';

// Start decoding the preloaded initial hologram immediately on home load
if (
  typeof window !== 'undefined' &&
  (window.location.pathname === '/' || window.location.pathname === '/index.html') &&
  projects[0]?.model?.src
) {
  loadBoardGeometry(projects[0].model).catch(() => {});
}

export default function Home() {
  return (
    <section
      aria-label="Interactive Omnitrix project selector"
      className="flex-1 flex flex-col items-center justify-center w-full"
    >
      <OmnitrixDial projects={projects} />
    </section>
  );
}
