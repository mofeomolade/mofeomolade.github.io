import { useState } from 'react';
import { Lightbox } from './Gallery';
import { SmoothImage } from './ui';
import { assetUrl, preloadImage } from '../utils';

/*
 * Project-page gallery: full-bleed cover photo fitted to the universal showcase
 * area, with a bottom-left caption and a "+N" preview thumbnail in the bottom-right
 * corner that opens the fullscreen lightbox.
 */
export default function ProjectGallery({ items }) {
  const [open, setOpen] = useState(null);
  if (!items || !items.length) return null;

  const cover = items[0];
  const extra = items.length - 1;
  const prefetchNext = () => {
    if (items[1]) preloadImage(items[1].src);
    if (items[2]) preloadImage(items[2].src);
  };

  return (
    <div
      className="relative w-full h-[24rem] sm:h-[31rem] md:h-[35rem]"
      role="group"
      aria-label="Project photos"
    >
      <button
        type="button"
        onClick={() => setOpen(0)}
        onPointerEnter={prefetchNext}
        onFocus={prefetchNext}
        aria-haspopup="dialog"
        aria-label={`Open photo: ${cover.caption || cover.alt}`}
        className={`group absolute inset-0 overflow-hidden rounded-xl border border-white/[0.16] hover:border-[#4ade80]/50 shadow-[0_14px_40px_rgba(0,0,0,0.65)] transition-colors cursor-pointer p-0 ${
          cover.type === 'light' ? 'bg-neutral-200' : 'bg-[#0c121b]'
        }`}
      >
        <SmoothImage
          src={assetUrl(cover.src)}
          alt={cover.alt}
          loading="eager"
          fetchPriority="high"
          className={`absolute inset-0 w-full h-full ${
            cover.fit === 'contain' ? 'object-contain' : 'object-cover'
          } transition-transform duration-500 group-hover:scale-[1.02]`}
          style={cover.pos ? { objectPosition: cover.pos } : undefined}
        />
        <span className="absolute inset-x-0 bottom-0 px-4 pb-3 pt-10 text-left font-mono text-[11px] md:text-xs tracking-wide text-white bg-gradient-to-t from-black/80 to-transparent">
          <span className={extra > 0 ? 'block max-w-[calc(100%-7rem)]' : 'block'}>
            {cover.caption || cover.alt}
          </span>
        </span>
      </button>

      {extra > 0 && (
        <button
          type="button"
          onClick={() => setOpen(1)}
          onPointerEnter={prefetchNext}
          onFocus={prefetchNext}
          aria-haspopup="dialog"
          aria-label={`View ${extra} more ${extra === 1 ? 'photo' : 'photos'}`}
          className="group absolute bottom-3 right-3 z-10 w-20 h-20 sm:w-24 sm:h-24 overflow-hidden rounded-xl border border-white/25 hover:border-[#4ade80] hover:shadow-[0_0_20px_rgba(74,222,128,0.25)] active:scale-95 transition-all duration-200 cursor-pointer p-0 bg-[#080c11] shadow-lg shadow-black/60"
        >
          <SmoothImage
            src={assetUrl(items[1].src)}
            alt=""
            loading="eager"
            fetchPriority="low"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <span className="absolute inset-0 flex items-center justify-center bg-black/60 group-hover:bg-black/45 font-mono text-xl font-bold text-[#86efac] group-hover:text-[#4ade80] transition-colors">
            +{extra}
          </span>
        </button>
      )}

      {open !== null && (
        <Lightbox items={items} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}
