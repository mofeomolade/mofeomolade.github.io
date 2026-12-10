/**
 * Dedicated Three.js loader & CBIN v1 decoder for full-color 3D STEP meshes.
 * Kept separate from `cadLoader.js` so Three.js is only downloaded when the 3D tab loads.
 */
import * as THREE from 'three';
import { gunzipBuffer } from './cadLoader';

const meshPromiseCache = new Map();
const meshResolvedCache = new Map();

// Precomputed 256-entry sRGB -> linear float lookup table (50x faster than per-vertex Math.pow)
const SRGB_TO_LINEAR = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  SRGB_TO_LINEAR[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function decodeCbin(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3)
  );
  if (magic !== 'CBIN') throw new Error('Invalid CBIN header');

  const vertexCount = view.getUint32(8, true);
  const indexCount = view.getUint32(12, true);
  const quantScale = view.getFloat32(16, true);
  const flags = view.getUint32(20, true);
  const useUint16 = (flags & 1) !== 0;

  let offset = 24;
  const qPos = new Int16Array(arrayBuffer, offset, vertexCount * 3);
  offset += qPos.byteLength;
  const qNorm = new Int8Array(arrayBuffer, offset, vertexCount * 3);
  offset += qNorm.byteLength;
  const uCol = new Uint8Array(arrayBuffer, offset, vertexCount * 3);
  offset += uCol.byteLength;

  const idxBytes = useUint16 ? indexCount * 2 : indexCount * 4;
  const idxSlice = arrayBuffer.slice(offset, offset + idxBytes);
  const indices = useUint16 ? new Uint16Array(idxSlice) : new Uint32Array(idxSlice);

  const positions = new Float32Array(vertexCount * 3);
  const invPos = quantScale / 32767;
  for (let i = 0; i < qPos.length; i++) positions[i] = qPos[i] * invPos;

  const normals = new Float32Array(vertexCount * 3);
  const invNorm = 1 / 127;
  for (let i = 0; i < qNorm.length; i++) normals[i] = qNorm[i] * invNorm;

  const colors = new Float32Array(vertexCount * 3);
  for (let i = 0; i < uCol.length; i++) {
    colors[i] = SRGB_TO_LINEAR[uCol[i]];
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function getCachedStepGeometry(url) {
  return meshResolvedCache.get(url) || null;
}

export async function loadColoredStepGeometry(url) {
  if (meshPromiseCache.has(url)) return meshPromiseCache.get(url);
  const promise = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    })
    .then(gunzipBuffer)
    .then((buf) => {
      const geom = decodeCbin(buf);
      meshResolvedCache.set(url, geom);
      return geom;
    });
  meshPromiseCache.set(url, promise);
  promise.catch(() => meshPromiseCache.delete(url));
  return promise;
}
