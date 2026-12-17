// Prefixes public/ asset paths with Vite's base so they work both at
// username.github.io/ and username.github.io/repo-name/
export const asset = (path) => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;

export const assetUrl = (src) => encodeURI(asset(src));

const preloaded = new Set();
export function preloadImage(src) {
  if (!src || preloaded.has(src)) return;
  preloaded.add(src);
  const img = new Image();
  img.decoding = 'async';
  img.src = assetUrl(src);
}

// Route chunk loaders shared by React.lazy() and hover/focus prefetching
export const loadProjectDetail = () => import('./pages/ProjectDetail');
export const loadPcbCadViewer = () => import('./components/cad/PcbCadViewer');
export const loadNotFound = () => import('./pages/NotFound');
