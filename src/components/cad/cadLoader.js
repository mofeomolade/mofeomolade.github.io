/**
 * Lightweight browser loader & cache for pre-baked CAD assets (`public/cad-baked/<id>/`).
 * Uses native `DecompressionStream('gzip')` so zero decompression JS ships to the client.
 */
import * as THREE from 'three';

const manifestCache = new Map();
const jsonCache = new Map();
const meshCache = new Map();

async function gunzipBuffer(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  // If server already decompressed (Content-Encoding: gzip) or plain JSON/CBIN, pass through
  if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    return arrayBuffer;
  }
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return await new Response(stream).arrayBuffer();
}

export async function loadCadManifest(projectId) {
  if (manifestCache.has(projectId)) return manifestCache.get(projectId);
  const promise = fetch(`/cad-baked/${projectId}/manifest.json`, { cache: 'no-cache' })
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null);
  manifestCache.set(projectId, promise);
  return promise;
}

export async function loadCadJson(url) {
  if (jsonCache.has(url)) return jsonCache.get(url);
  const promise = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    })
    .then(gunzipBuffer)
    .then((buf) => JSON.parse(new TextDecoder().decode(buf)));
  jsonCache.set(url, promise);
  promise.catch(() => jsonCache.delete(url));
  return promise;
}

/**
 * Decode a CBIN v1 colored 3D mesh into a Three.js BufferGeometry with per-vertex RGB colors.
 */
function decodeCbin(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  const magic =
    String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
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

  // Align if needed and copy indices cleanly
  const idxBytes = useUint16 ? indexCount * 2 : indexCount * 4;
  const idxSlice = arrayBuffer.slice(offset, offset + idxBytes);
  const indices = useUint16 ? new Uint16Array(idxSlice) : new Uint32Array(idxSlice);

  const positions = new Float32Array(vertexCount * 3);
  const invPos = quantScale / 32767;
  for (let i = 0; i < qPos.length; i++) positions[i] = qPos[i] * invPos;

  const normals = new Float32Array(vertexCount * 3);
  const invNorm = 1 / 127;
  for (let i = 0; i < qNorm.length; i++) normals[i] = qNorm[i] * invNorm;

  // Convert sRGB STEP byte colors to linear Three.js Float32 vertex colors for accurate PBR lighting
  const colors = new Float32Array(vertexCount * 3);
  const tmpColor = new THREE.Color();
  for (let i = 0; i < vertexCount; i++) {
    tmpColor.setRGB(uCol[i * 3] / 255, uCol[i * 3 + 1] / 255, uCol[i * 3 + 2] / 255, THREE.SRGBColorSpace);
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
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

export async function loadColoredStepGeometry(url) {
  if (meshCache.has(url)) return meshCache.get(url);
  const promise = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    })
    .then(gunzipBuffer)
    .then(decodeCbin);
  meshCache.set(url, promise);
  promise.catch(() => meshCache.delete(url));
  return promise;
}
