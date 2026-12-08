import OmnitrixDial from '../components/OmnitrixDial';
import { projects } from '../data/content';

export default function Home({ onBootStateChange }) {
  return (
    <section
      aria-label="Interactive Omnitrix project selector"
      className="flex-1 flex flex-col items-center justify-center w-full"
    >
      <OmnitrixDial projects={projects} onBootStateChange={onBootStateChange} />
    </section>
  );
}
