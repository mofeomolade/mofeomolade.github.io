/**
 * Lightweight browser loader & synchronous-read cache for pre-baked 2D CAD assets
 * (`public/cad-baked/<id>/`). Manifests are statically bundled from `build-cad.mjs`
 * so manifest lookup takes 0ms with zero network round-trip.
 */
import { CAD_MANIFESTS } from './cadManifests.generated';

const jsonPromiseCache = new Map();
const jsonResolvedCache = new Map();

export async function gunzipBuffer(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  // If server already decompressed (Content-Encoding: gzip) or plain JSON/CBIN, pass through
  if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    return arrayBuffer;
  }
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return await new Response(stream).arrayBuffer();
}

export function getCadManifest(projectId) {
  return CAD_MANIFESTS[projectId] || null;
}

function cadJsonKey(projectId, kind) {
  return `${projectId}:${kind}`;
}

export function getCachedCadAsset(projectId, kind) {
  return jsonResolvedCache.get(cadJsonKey(projectId, kind)) || null;
}

export async function loadCadAsset(projectId, kind) {
  const key = cadJsonKey(projectId, kind);
  if (jsonPromiseCache.has(key)) return jsonPromiseCache.get(key);
  const manifest = getCadManifest(projectId);
  const suffix = manifest?.updatedAt ? `?v=${encodeURIComponent(manifest.updatedAt)}` : '';
  const url = `/cad-baked/${projectId}/${kind}.json.gz${suffix}`;

  const preload =
    typeof window !== 'undefined' &&
    window.__cadPreload?.projectId === projectId &&
    window.__cadPreload?.kind === kind
      ? window.__cadPreload
      : null;
  if (preload) {
    delete window.__cadPreload;
  }

  const fetchRaw = () =>
    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then(gunzipBuffer);

  const rawPromise = preload ? preload.raw.then((buf) => buf || fetchRaw()) : fetchRaw();

  const promise = rawPromise.then((buf) => {
    const parsed = JSON.parse(new TextDecoder().decode(buf));
    jsonResolvedCache.set(key, parsed);
    return parsed;
  });
  jsonPromiseCache.set(key, promise);
  promise.catch(() => jsonPromiseCache.delete(key));
  return promise;
}

/**
 * Quietly prefetch tiny 2D CAD payloads (`pcb.json.gz` ~5–37 KB, `sch.json.gz` ~6–34 KB)
 * in parallel with 0ms manifest lookup so opening a project or switching tabs is instant.
 */
export function prefetchCadProject(projectId, { includeSch = true } = {}) {
  const m = getCadManifest(projectId);
  if (!m) return;
  if (m.hasPcb) loadCadAsset(projectId, 'pcb').catch(() => {});
  if (includeSch && m.hasSch) loadCadAsset(projectId, 'sch').catch(() => {});
}
