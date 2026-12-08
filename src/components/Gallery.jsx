import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeftIcon, ArrowRightIcon, CloseIcon } from './icons';
import { SmoothImage } from './ui';
import { assetUrl, preloadImage } from '../utils';

// Diagrams drawn for white paper get a light backing so transparent PNGs stay readable
const backing = (item) => (item.type === 'light' ? 'bg-neutral-200' : 'bg-[#080c11]');

export function Lightbox({ items, index, onIndex, onClose }) {
  const item = items[index];
  const step = useCallback(
    (d) => onIndex((index + d + items.length) % items.length),
    [index, items.length, onIndex]
  );

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, step]);

  useEffect(() => {
    if (items.length <= 1) return;
    preloadImage(items[(index + 1) % items.length].src);
    preloadImage(items[(index - 1 + items.length) % items.length].src);
  }, [index, items]);

  const navBtn =
    'absolute top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-[#06090d]/75 border border-white/15 text-neutral-200 hover:border-[#4ade80]/60 hover:text-[#4ade80] transition-colors cursor-pointer';

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-10 fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Photo gallery"
    >
      <div
        className="absolute inset-0 bg-[#020406]/92 backdrop-blur-xl cursor-pointer"
        onClick={onClose}
      />
      <button
        onClick={onClose}
        aria-label="Close gallery"
        className="absolute top-4 right-4 z-20 p-2 text-neutral-400 hover:text-[#4ade80] cursor-pointer bg-transparent border-none transition-colors"
      >
        <CloseIcon size={24} />
      </button>
      {items.length > 1 && (
        <>
          <button
            onClick={() => step(-1)}
            aria-label="Previous photo"
            className={`${navBtn} left-3 md:left-6`}
          >
            <ArrowLeftIcon size={20} />
          </button>
          <button
            onClick={() => step(1)}
            aria-label="Next photo"
            className={`${navBtn} right-3 md:right-6`}
          >
            <ArrowRightIcon size={20} />
          </button>
        </>
      )}
      <figure className="relative z-10 m-0 w-fit max-w-[min(64rem,100%)]">
        <div className="relative">
          <SmoothImage
            key={item.src}
            src={assetUrl(item.src)}
            alt={item.alt}
            fetchPriority="high"
            shimmerClassName="rounded-xl"
            className={`block max-h-[78vh] w-auto max-w-full object-contain rounded-xl border border-white/10 ${
              item.type === 'light' ? 'bg-neutral-200' : ''
            }`}
          />
        </div>
        <figcaption className="mt-3 flex items-center justify-between gap-4 font-mono text-xs md:text-sm text-neutral-300">
          <span>{item.caption || item.alt}</span>
          <span className="text-neutral-500">
            {index + 1} / {items.length}
          </span>
        </figcaption>
      </figure>
    </div>,
    document.body
  );
}

const tile =
  'group relative block overflow-hidden rounded-xl border border-white/[0.08] cursor-pointer p-0 transition-all duration-300 hover:border-[#4ade80]/40';

/* Minimal horizontal bench photo strip; clicking any photo opens the full-screen cosmic Lightbox. */
export default function Gallery({ items }) {
  const [open, setOpen] = useState(null);
  if (!items.length) return null;

  return (
    <>
      <div
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5"
        role="group"
        aria-label="Hardware lab gallery"
      >
        {items.map((item, i) => (
          <button
            key={item.src}
            type="button"
            onClick={() => setOpen(i)}
            aria-label={`View photo: ${item.caption || item.alt}`}
            className={`${tile} ${backing(item)} aspect-[4/3] reveal`}
            style={{ '--i': Math.min(i, 5) }}
          >
            <SmoothImage
              src={assetUrl(item.src)}
              alt={item.alt}
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover opacity-85 group-hover:opacity-100 transition-all duration-500 group-hover:scale-105"
              style={item.pos ? { objectPosition: item.pos } : undefined}
            />
            <span className="absolute inset-x-0 bottom-0 px-3 pb-2.5 pt-8 text-left font-mono text-[10px] tracking-wider uppercase text-neutral-200 bg-gradient-to-t from-black/85 via-black/40 to-transparent opacity-80 group-hover:opacity-100 transition-opacity">
              {item.caption || item.alt}
            </span>
          </button>
        ))}
      </div>
      {open !== null && (
        <Lightbox items={items} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
      )}
    </>
  );
}
