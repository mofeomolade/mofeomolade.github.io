import * as THREE from 'three';
import { assetUrl } from '../utils';

const assetCache = new Map();
const decodedCache = new Map();

export function getCachedBoardGeometry(modelConfig) {
  const src = modelConfig?.src;
  return src ? decodedCache.get(src) || null : null;
}

function pad4(n) {
  return (n + 3) & ~3;
}

function dequantizePositions(qArr, minX, minY, minZ, spanX, spanY, spanZ) {
  const out = new Float32Array(qArr.length);
  const sx = spanX / 65534;
  const sy = spanY / 65534;
  const sz = spanZ / 65534;
  for (let i = 0; i < qArr.length; i += 3) {
    out[i] = minX + (qArr[i] + 32767) * sx;
    out[i + 1] = minY + (qArr[i + 1] + 32767) * sy;
    out[i + 2] = minZ + (qArr[i + 2] + 32767) * sz;
  }
  return out;
}

async function gunzip(arrayBuffer) {
  const ds = new DecompressionStream('gzip');
  const stream = new Response(arrayBuffer).body.pipeThrough(ds);
  return new Response(stream).arrayBuffer();
}

function readMeshPart(raw, off, vertCount, indexCount, edgeVertCount, indexBytes, minX, minY, minZ, spanX, spanY, spanZ) {
  const qPos = new Int16Array(raw, off, vertCount * 3);
  off += pad4(qPos.byteLength);

  const rawCol = new Uint8Array(raw, off, vertCount * 3);
  off += pad4(rawCol.byteLength);

  const indices =
    indexBytes === 2
      ? new Uint16Array(raw, off, indexCount)
      : new Uint32Array(raw, off, indexCount);
  off += pad4(indices.byteLength);

  const qEdge = new Int16Array(raw, off, edgeVertCount * 3);
  off += pad4(qEdge.byteLength);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(dequantizePositions(qPos, minX, minY, minZ, spanX, spanY, spanZ), 3)
  );
  // Normalized Uint8 color attribute uploads directly to GPU at 1/4th Float32 memory!
  geometry.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(rawCol), 3, true));
  geometry.setIndex(new THREE.BufferAttribute(new indices.constructor(indices), 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const edges = new THREE.BufferGeometry();
  edges.setAttribute(
    'position',
    new THREE.BufferAttribute(dequantizePositions(qEdge, minX, minY, minZ, spanX, spanY, spanZ), 3)
  );

  return { geometry, edges, nextOff: off };
}

function decodeHbin(raw) {
  const view = new DataView(raw);
  if (view.getUint32(0, true) !== 0x484d5348) {
    throw new Error('Invalid .hbin header');
  }

  const version = view.getUint32(4, true);
  const vertCount = view.getUint32(8, true);
  const indexCount = view.getUint32(12, true);
  const edgeVertCount = view.getUint32(16, true);
  const indexBytes = view.getUint32(20, true);
  const minX = view.getFloat32(24, true);
  const minY = view.getFloat32(28, true);
  const minZ = view.getFloat32(32, true);
  const maxX = view.getFloat32(36, true);
  const maxY = view.getFloat32(40, true);
  const maxZ = view.getFloat32(44, true);

  const spanX = Math.max(1e-5, maxX - minX);
  const spanY = Math.max(1e-5, maxY - minY);
  const spanZ = Math.max(1e-5, maxZ - minZ);

  if (version === 3) {
    const clampCount = view.getUint32(48, true);
    const headerBytes = 52 + clampCount * 48;
    const primary = readMeshPart(
      raw,
      headerBytes,
      vertCount,
      indexCount,
      edgeVertCount,
      indexBytes,
      minX,
      minY,
      minZ,
      spanX,
      spanY,
      spanZ
    );

    const clamps = [];
    let dataOff = primary.nextOff;
    for (let i = 0; i < clampCount; i++) {
      const hOff = 52 + i * 48;
      const cVertCount = view.getUint32(hOff, true);
      const cIndexCount = view.getUint32(hOff + 4, true);
      const cEdgeVertCount = view.getUint32(hOff + 8, true);
      const cIndexBytes = view.getUint32(hOff + 12, true);
      const pivot = [
        view.getFloat32(hOff + 16, true),
        view.getFloat32(hOff + 20, true),
        view.getFloat32(hOff + 24, true),
      ];
      const axis = [
        view.getFloat32(hOff + 28, true),
        view.getFloat32(hOff + 32, true),
        view.getFloat32(hOff + 36, true),
      ];
      const maxAngle = view.getFloat32(hOff + 40, true);
      const mode = view.getUint32(hOff + 44, true);

      const part = readMeshPart(
        raw,
        dataOff,
        cVertCount,
        cIndexCount,
        cEdgeVertCount,
        cIndexBytes,
        minX,
        minY,
        minZ,
        spanX,
        spanY,
        spanZ
      );
      dataOff = part.nextOff;
      clamps.push({
        mode,
        geometry: part.geometry,
        edges: part.edges,
        pivot,
        axis,
        maxAngle,
      });
    }

    return {
      geometry: primary.geometry,
      edges: primary.edges,
      clamps,
    };
  }

  const headerBytes = version >= 2 ? 80 : 48;
  const primary = readMeshPart(
    raw,
    headerBytes,
    vertCount,
    indexCount,
    edgeVertCount,
    indexBytes,
    minX,
    minY,
    minZ,
    spanX,
    spanY,
    spanZ
  );

  if (version >= 2) {
    const movVertCount = view.getUint32(48, true);
    const movIndexCount = view.getUint32(52, true);
    const movEdgeVertCount = view.getUint32(56, true);
    const movIndexBytes = view.getUint32(60, true);
    const stroke = [
      view.getFloat32(64, true),
      view.getFloat32(68, true),
      view.getFloat32(72, true),
    ];

    const mov = readMeshPart(
      raw,
      primary.nextOff,
      movVertCount,
      movIndexCount,
      movEdgeVertCount,
      movIndexBytes,
      minX,
      minY,
      minZ,
      spanX,
      spanY,
      spanZ
    );

    return {
      geometry: primary.geometry,
      edges: primary.edges,
      moving: {
        geometry: mov.geometry,
        edges: mov.edges,
        stroke,
      },
    };
  }

  return { geometry: primary.geometry, edges: primary.edges };
}

/**
 * Fetches and decodes a pre-baked, gzip-compressed .hbin hologram mesh (~250–367 KB each)
 * in a few milliseconds with zero client-side CAD geometry processing.
 */
export function loadBoardGeometry(modelConfig) {
  const src = modelConfig?.src;
  if (!src) return Promise.resolve(null);
  if (assetCache.has(src)) return assetCache.get(src);

  const preload =
    typeof window !== 'undefined' && window.__hbinPreload?.src === src
      ? window.__hbinPreload
      : null;
  if (preload) {
    delete window.__hbinPreload;
  }

  const fetchRaw = () =>
    fetch(assetUrl(src))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then(gunzip);

  const rawPromise = preload
    ? preload.raw.then((raw) => raw || fetchRaw())
    : fetchRaw();

  const promise = rawPromise
    .then((raw) => {
      const decoded = decodeHbin(raw);
      decodedCache.set(src, decoded);
      return decoded;
    })
    .catch((err) => {
      assetCache.delete(src);
      throw err;
    });

  assetCache.set(src, promise);
  return promise;
}

/**
 * Quietly warms the cache for remaining project models one at a time during idle frames.
 * Skips background prefetching when the user has Data Saver enabled or is on a very slow 2G link.
 */
export function preloadBoardModels(projects) {
  const conn = typeof navigator !== 'undefined' ? navigator.connection : null;
  if (conn?.saveData || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') {
    return () => {};
  }

  const models = projects.map((p) => p.model).filter((m) => m?.src);
  let cancelled = false;
  const timers = [];

  const scheduleNext = (idx) => {
    if (cancelled || idx >= models.length) return;
    const run = () => {
      if (cancelled) return;
      loadBoardGeometry(models[idx])
        .catch(() => {})
        .finally(() => {
          const t = setTimeout(() => scheduleNext(idx + 1), 300);
          timers.push(t);
        });
    };
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      window.requestIdleCallback(run, { timeout: 1200 });
    } else {
      const t = setTimeout(run, 250);
      timers.push(t);
    }
  };

  scheduleNext(0);
  return () => {
    cancelled = true;
    timers.forEach(clearTimeout);
  };
}
