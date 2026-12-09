import { OmnitrixIcon } from '../components/icons';
import { useDocumentTitle, useTransformNavigate } from '../hooks';

export default function NotFound() {
  const transformTo = useTransformNavigate();
  useDocumentTitle('Page not found');

  return (
    <div className="fade-up py-20 flex flex-col items-start">
      <OmnitrixIcon size={32} base active className="text-[#4ade80] omni-glow mb-5" />
      <p className="font-mono text-[#4ade80] text-xs tracking-[0.25em] uppercase mb-3">
        Sector 404
      </p>
      <h2 className="font-display text-2xl sm:text-3xl font-medium text-white mb-3">
        Signal lost in deep space.
      </h2>
      <p className="text-neutral-400 text-sm mb-6">
        That route doesn&apos;t exist in this quadrant.
      </p>
      <button
        type="button"
        onClick={() => transformTo('/', 'return')}
        className="text-neutral-300 hover:text-[#4ade80] transition-colors font-mono text-xs tracking-wider uppercase bg-transparent border-none p-0 cursor-pointer"
      >
        &larr; Return to portfolio
      </button>
    </div>
  );
}
