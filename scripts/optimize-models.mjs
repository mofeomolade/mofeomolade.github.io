import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { buildActuatorControllerHologram } from './actuator-controller-hologram.mjs';
import { buildLinearActuatorHologram } from './linear-actuator-hologram.mjs';
import { buildLineSpiderHologram } from './linespider-hologram.mjs';
import { buildMiniRoverHologram } from './mini-rover-hologram.mjs';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'models');
fs.mkdirSync(OUT_DIR, { recursive: true });

const MODELS = [
  {
    id: 'buck-converter',
    src: 'public/lipo_buck_model.stl',
    trimBottomZ: -1.68,
    scale: 0.82,
    weldCell: 0.004,
    normalBuckets: 2,
    minEdgeLen: 0.016,
  },
  {
    id: 'battery-pack-boards',
    src: 'public/module_board_model.stl',
    trimBottomZ: -1.68,
    rotateZ: Math.PI / 2,
    scale: 1.15,
    weldCell: 0.005,
    normalBuckets: 2,
    minEdgeLen: 0.018,
  },
  {
    id: 'actuator-controller',
    procedural: buildActuatorControllerHologram,
    scale: 0.80,
    weldCell: 0.004,
    normalBuckets: 2,
    minEdgeLen: 0.015,
  },
  {
    id: 'linear-actuator',
    proceduralAnimated: buildLinearActuatorHologram,
    scale: 1.08,
    weldCell: 0.0035,
    normalBuckets: 2,
    minEdgeLen: 0.0115,
  },
  {
    id: 'linespider',
    proceduralClamped: buildLineSpiderHologram,
    scale: 1.24,
    weldCell: 0.0025,
    normalBuckets: 2,
    minEdgeLen: 0.008,
  },
  {
    id: 'mini-rover',
    proceduralClamped: buildMiniRoverHologram,
    scale: 0.82,
    weldCell: 0.004,
    normalBuckets: 2,
    minEdgeLen: 0.013,
  },
  {
    id: 'pid-robot',
    src: 'public/pid_robot_model.STL',
    rotateX: Math.PI,
    rotateY: -Math.PI / 2,
    scale: 0.72,
    weldCell: 0.016,
    normalBuckets: 2,
    minEdgeLen: 0.01,
    excludeBoxes: [
      { minX: 62, maxX: 98, minY: 100.15, maxY: 120, minZ: 42, maxZ: 148 },
    ],
    fillHorizontalPlates: {
      minX: 5.69,
      maxX: 85.69,
      minZ: 30.34,
      maxZ: 160.34,
      radius: 7.0,
      bands: [
        [0.0855, 4.0855],
        [48.0855, 52.0855],
        [96.0855, 100.0855],
      ],
    },
  },
];

function filterExcludedBoxes(geometry, boxes) {
  const pos = geometry.getAttribute('position');
  const arr = pos.array;
  const triCount = Math.floor(pos.count / 3);
  const kept = [];

  for (let i = 0; i < triCount; i++) {
    const o = i * 9;
    const cx = (arr[o] + arr[o + 3] + arr[o + 6]) / 3;
    const cy = (arr[o + 1] + arr[o + 4] + arr[o + 7]) / 3;
    const cz = (arr[o + 2] + arr[o + 5] + arr[o + 8]) / 3;

    let drop = false;
    for (const box of boxes) {
      if (
        cx >= box.minX && cx <= box.maxX &&
        cy >= box.minY && cy <= box.maxY &&
        cz >= box.minZ && cz <= box.maxZ
      ) {
        drop = true;
        break;
      }
    }
    if (!drop) {
      kept.push(
        arr[o], arr[o + 1], arr[o + 2],
        arr[o + 3], arr[o + 4], arr[o + 5],
        arr[o + 6], arr[o + 7], arr[o + 8]
      );
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(kept, 3));
  geometry.dispose();
  return out;
}

function clipGeometryMinZ(geometry, zMin) {
  const pos = geometry.getAttribute('position');
  const arr = pos.array;
  const triCount = Math.floor(pos.count / 3);
  const out = [];

  const lerpVertex = (ax, ay, az, bx, by, bz) => {
    const t = (zMin - az) / (bz - az);
    return [ax + (bx - ax) * t, ay + (by - ay) * t, zMin];
  };

  for (let i = 0; i < triCount; i++) {
    const o = i * 9;
    const ax = arr[o], ay = arr[o + 1], az = arr[o + 2];
    const bx = arr[o + 3], by = arr[o + 4], bz = arr[o + 5];
    const cx = arr[o + 6], cy = arr[o + 7], cz = arr[o + 8];

    const inA = az >= zMin;
    const inB = bz >= zMin;
    const inC = cz >= zMin;
    const inside = (inA ? 1 : 0) + (inB ? 1 : 0) + (inC ? 1 : 0);

    if (inside === 0) continue;
    if (inside === 3) {
      out.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      continue;
    }

    const verts = [
      [ax, ay, az, inA],
      [bx, by, bz, inB],
      [cx, cy, cz, inC],
    ];

    if (inside === 1) {
      while (!verts[0][3]) verts.push(verts.shift());
      const [v0, v1, v2] = verts;
      const p01 = lerpVertex(v0[0], v0[1], v0[2], v1[0], v1[1], v1[2]);
      const p02 = lerpVertex(v0[0], v0[1], v0[2], v2[0], v2[1], v2[2]);
      out.push(v0[0], v0[1], v0[2], p01[0], p01[1], p01[2], p02[0], p02[1], p02[2]);
    } else {
      while (verts[2][3]) verts.push(verts.shift());
      const [v0, v1, v2] = verts;
      const p02 = lerpVertex(v0[0], v0[1], v0[2], v2[0], v2[1], v2[2]);
      const p12 = lerpVertex(v1[0], v1[1], v1[2], v2[0], v2[1], v2[2]);
      out.push(
        v0[0], v0[1], v0[2],
        v1[0], v1[1], v1[2],
        p12[0], p12[1], p12[2],
        v0[0], v0[1], v0[2],
        p12[0], p12[1], p12[2],
        p02[0], p02[1], p02[2]
      );
    }
  }

  const clipped = new THREE.BufferGeometry();
  clipped.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  geometry.dispose();
  return clipped;
}

function buildRoundedPlateGeometry(minX, maxX, minZ, maxZ, radius, yMin, yMax) {
  const hw = (maxX - minX) / 2;
  const hh = (maxZ - minZ) / 2;
  const r = Math.min(radius, hw, hh);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const extruded = new THREE.ExtrudeGeometry(shape, {
    depth: yMax - yMin,
    bevelEnabled: false,
    curveSegments: 10,
  });
  extruded.rotateX(Math.PI / 2);
  extruded.translate((minX + maxX) / 2, yMax, (minZ + maxZ) / 2);

  const nonIndexed = extruded.index ? extruded.toNonIndexed() : extruded;
  if (nonIndexed !== extruded) extruded.dispose();
  return nonIndexed;
}

function replaceHorizontalPlates(geometry, spec) {
  const pos = geometry.getAttribute('position');
  const { minX, maxX, minZ, maxZ, radius = 0, bands } = spec;
  const eps = 0.08;
  const arr = pos.array;
  const triCount = Math.floor(pos.count / 3);

  const kept = [];
  for (let i = 0; i < triCount; i++) {
    const o = i * 9;
    const x0 = arr[o], y0 = arr[o + 1], z0 = arr[o + 2];
    const x1 = arr[o + 3], y1 = arr[o + 4], z1 = arr[o + 5];
    const x2 = arr[o + 6], y2 = arr[o + 7], z2 = arr[o + 8];

    const inXZ =
      x0 >= minX - eps && x0 <= maxX + eps &&
      x1 >= minX - eps && x1 <= maxX + eps &&
      x2 >= minX - eps && x2 <= maxX + eps &&
      z0 >= minZ - eps && z0 <= maxZ + eps &&
      z1 >= minZ - eps && z1 <= maxZ + eps &&
      z2 >= minZ - eps && z2 <= maxZ + eps;

    let inPlateBand = false;
    if (inXZ) {
      for (const [a, c] of bands) {
        if (
          y0 >= a - eps && y0 <= c + eps &&
          y1 >= a - eps && y1 <= c + eps &&
          y2 >= a - eps && y2 <= c + eps
        ) {
          inPlateBand = true;
          break;
        }
      }
    }
    if (!inPlateBand) {
      kept.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);
    }
  }

  const plateChunks = [];
  let plateFloats = 0;
  for (const [yMin, yMax] of bands) {
    const plateGeo = buildRoundedPlateGeometry(minX, maxX, minZ, maxZ, radius, yMin, yMax);
    const pArr = plateGeo.getAttribute('position').array;
    plateChunks.push(pArr);
    plateFloats += pArr.length;
    plateGeo.dispose();
  }

  const totalFloats = kept.length + plateFloats;
  const mergedPos = new Float32Array(totalFloats);
  mergedPos.set(kept, 0);

  const plateOnlyPos = new Float32Array(plateFloats);
  let writeOff = kept.length;
  let plateOff = 0;
  for (const chunk of plateChunks) {
    mergedPos.set(chunk, writeOff);
    plateOnlyPos.set(chunk, plateOff);
    writeOff += chunk.length;
    plateOff += chunk.length;
  }

  const vertCount = totalFloats / 3;
  const keptVerts = kept.length / 3;
  const colors = new Float32Array(totalFloats);

  for (let i = 0; i < keptVerts; i++) {
    const z = mergedPos[i * 3 + 2];
    const isWheel = z < minZ - 1 || z > maxZ + 1;
    if (isWheel) {
      colors[i * 3] = 0.22;
      colors[i * 3 + 1] = 0.78;
      colors[i * 3 + 2] = 0.36;
    } else {
      colors[i * 3] = 0.34;
      colors[i * 3 + 1] = 0.94;
      colors[i * 3 + 2] = 0.50;
    }
  }
  for (let i = keptVerts; i < vertCount; i++) {
    colors[i * 3] = 0.06;
    colors[i * 3 + 1] = 0.32;
    colors[i * 3 + 2] = 0.14;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const plateEdgeSource = new THREE.BufferGeometry();
  plateEdgeSource.setAttribute('position', new THREE.BufferAttribute(plateOnlyPos, 3));

  geometry.dispose();
  return { geometry: merged, plateEdgeSource };
}

function applyPcbComponentShading(geometry) {
  const pos = geometry.getAttribute('position');
  let maxElev = 1;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const elev = z > 0.06 ? z : z < -1.66 ? -1.66 - z : 0;
    if (elev > maxElev) maxElev = elev;
  }

  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const elev = z > 0.06 ? z : z < -1.66 ? -1.66 - z : 0;

    if (elev <= 0.001) {
      colors[i * 3] = 0.055;
      colors[i * 3 + 1] = 0.30;
      colors[i * 3 + 2] = 0.13;
    } else {
      const t = Math.min(1, Math.pow(elev / maxElev, 0.45));
      colors[i * 3] = 0.24 + t * 0.34;
      colors[i * 3 + 1] = 0.80 + t * 0.20;
      colors[i * 3 + 2] = 0.38 + t * 0.34;
    }
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/**
 * Crease-preserving spatial vertex welding & micro-sliver removal:
 * Welds duplicate vertices sharing position cell, normal bucket, and color bucket,
 * dropping degenerate triangles and keeping sharp 90° edges crisp.
 */
function weldMesh(geometry, cellSize, normalBuckets) {
  const pos = geometry.getAttribute('position').array;
  const col = geometry.getAttribute('color').array;
  const triCount = Math.floor(pos.length / 9);

  const vertMap = new Map();
  const outPos = [];
  const outCol = [];
  const outIdx = [];

  const invCell = 1 / cellSize;

  for (let t = 0; t < triCount; t++) {
    const o = t * 9;
    const ax = pos[o], ay = pos[o + 1], az = pos[o + 2];
    const bx = pos[o + 3], by = pos[o + 4], bz = pos[o + 5];
    const cx = pos[o + 6], cy = pos[o + 7], cz = pos[o + 8];

    // Face normal for crease preservation
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-8) continue;

    const nbx = Math.round((nx / len) * normalBuckets);
    const nby = Math.round((ny / len) * normalBuckets);
    const nbz = Math.round((nz / len) * normalBuckets);

    // Pre-check quantized positions first so degenerate triangles never allocate orphan vertices
    const q = [];
    for (let k = 0; k < 3; k++) {
      const vo = o + k * 3;
      q.push([
        Math.round(pos[vo] * invCell),
        Math.round(pos[vo + 1] * invCell),
        Math.round(pos[vo + 2] * invCell),
      ]);
    }
    if (
      (q[0][0] === q[1][0] && q[0][1] === q[1][1] && q[0][2] === q[1][2]) ||
      (q[1][0] === q[2][0] && q[1][1] === q[2][1] && q[1][2] === q[2][2]) ||
      (q[0][0] === q[2][0] && q[0][1] === q[2][1] && q[0][2] === q[2][2])
    ) {
      continue;
    }

    const triVerts = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const vo = o + k * 3;
      const x = pos[vo], y = pos[vo + 1], z = pos[vo + 2];
      const r = Math.min(255, Math.max(0, Math.round(col[vo] * 255)));
      const g = Math.min(255, Math.max(0, Math.round(col[vo + 1] * 255)));
      const b = Math.min(255, Math.max(0, Math.round(col[vo + 2] * 255)));

      const key = `${q[k][0]},${q[k][1]},${q[k][2]}|${nbx},${nby},${nbz}|${r >> 4},${g >> 4},${b >> 4}`;

      let idx = vertMap.get(key);
      if (idx === undefined) {
        idx = outPos.length / 3;
        vertMap.set(key, idx);
        outPos.push(x, y, z);
        outCol.push(r, g, b);
      }
      triVerts[k] = idx;
    }

    outIdx.push(triVerts[0], triVerts[1], triVerts[2]);
  }

  return {
    positions: new Float32Array(outPos),
    colors: new Uint8Array(outCol),
    indices: outIdx,
  };
}

function quantizePositions(floatArr, min, span) {
  const out = new Int16Array(floatArr.length);
  for (let i = 0; i < floatArr.length; i += 3) {
    out[i] = Math.round(((floatArr[i] - min[0]) / span[0]) * 65534 - 32767);
    out[i + 1] = Math.round(((floatArr[i + 1] - min[1]) / span[1]) * 65534 - 32767);
    out[i + 2] = Math.round(((floatArr[i + 2] - min[2]) / span[2]) * 65534 - 32767);
  }
  return out;
}

function pad4(n) {
  return (n + 3) & ~3;
}

function packHbin(welded, edgeFloatPos) {
  const vertCount = welded.positions.length / 3;
  const indexCount = welded.indices.length;
  const edgeVertCount = edgeFloatPos.length / 3;
  const indexBytes = vertCount <= 65535 ? 2 : 4;

  // Compute unified bounds across mesh + edges for lossless Int16 quantization
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const arr of [welded.positions, edgeFloatPos]) {
    for (let i = 0; i < arr.length; i += 3) {
      if (arr[i] < min[0]) min[0] = arr[i];
      if (arr[i] > max[0]) max[0] = arr[i];
      if (arr[i + 1] < min[1]) min[1] = arr[i + 1];
      if (arr[i + 1] > max[1]) max[1] = arr[i + 1];
      if (arr[i + 2] < min[2]) min[2] = arr[i + 2];
      if (arr[i + 2] > max[2]) max[2] = arr[i + 2];
    }
  }
  const span = [
    Math.max(1e-5, max[0] - min[0]),
    Math.max(1e-5, max[1] - min[1]),
    Math.max(1e-5, max[2] - min[2]),
  ];

  const qPos = quantizePositions(welded.positions, min, span);
  const qEdge = quantizePositions(edgeFloatPos, min, span);
  const idxArr = indexBytes === 2 ? new Uint16Array(welded.indices) : new Uint32Array(welded.indices);

  const headerBytes = 48; // 6 uint32 + 6 float32
  const posBytes = pad4(qPos.byteLength);
  const colBytes = pad4(welded.colors.byteLength);
  const idxBytesLen = pad4(idxArr.byteLength);
  const edgeBytes = pad4(qEdge.byteLength);

  const totalBytes = headerBytes + posBytes + colBytes + idxBytesLen + edgeBytes;
  const raw = new ArrayBuffer(totalBytes);
  const view = new DataView(raw);

  // Header
  view.setUint32(0, 0x484d5348, true); // 'HMSH'
  view.setUint32(4, 1, true); // version
  view.setUint32(8, vertCount, true);
  view.setUint32(12, indexCount, true);
  view.setUint32(16, edgeVertCount, true);
  view.setUint32(20, indexBytes, true);
  view.setFloat32(24, min[0], true);
  view.setFloat32(28, min[1], true);
  view.setFloat32(32, min[2], true);
  view.setFloat32(36, max[0], true);
  view.setFloat32(40, max[1], true);
  view.setFloat32(44, max[2], true);

  const u8 = new Uint8Array(raw);
  let off = headerBytes;
  u8.set(new Uint8Array(qPos.buffer), off);
  off += posBytes;
  u8.set(welded.colors, off);
  off += colBytes;
  u8.set(new Uint8Array(idxArr.buffer), off);
  off += idxBytesLen;
  u8.set(new Uint8Array(qEdge.buffer), off);

  return zlib.gzipSync(Buffer.from(raw), { level: 9 });
}

function packHbinV2(staticWelded, staticEdgePos, movWelded, movEdgePos, normStroke) {
  const sVertCount = staticWelded.positions.length / 3;
  const sIndexCount = staticWelded.indices.length;
  const sEdgeCount = staticEdgePos.length / 3;
  const sIndexBytes = sVertCount <= 65535 ? 2 : 4;

  const mVertCount = movWelded.positions.length / 3;
  const mIndexCount = movWelded.indices.length;
  const mEdgeCount = movEdgePos.length / 3;
  const mIndexBytes = mVertCount <= 65535 ? 2 : 4;

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const arr of [staticWelded.positions, staticEdgePos, movWelded.positions, movEdgePos]) {
    for (let i = 0; i < arr.length; i += 3) {
      if (arr[i] < min[0]) min[0] = arr[i];
      if (arr[i] > max[0]) max[0] = arr[i];
      if (arr[i + 1] < min[1]) min[1] = arr[i + 1];
      if (arr[i + 1] > max[1]) max[1] = arr[i + 1];
      if (arr[i + 2] < min[2]) min[2] = arr[i + 2];
      if (arr[i + 2] > max[2]) max[2] = arr[i + 2];
    }
  }
  const span = [
    Math.max(1e-5, max[0] - min[0]),
    Math.max(1e-5, max[1] - min[1]),
    Math.max(1e-5, max[2] - min[2]),
  ];

  const sQPos = quantizePositions(staticWelded.positions, min, span);
  const sQEdge = quantizePositions(staticEdgePos, min, span);
  const sIdxArr = sIndexBytes === 2 ? new Uint16Array(staticWelded.indices) : new Uint32Array(staticWelded.indices);

  const mQPos = quantizePositions(movWelded.positions, min, span);
  const mQEdge = quantizePositions(movEdgePos, min, span);
  const mIdxArr = mIndexBytes === 2 ? new Uint16Array(movWelded.indices) : new Uint32Array(movWelded.indices);

  const headerBytes = 80;
  const chunks = [
    new Uint8Array(sQPos.buffer),
    staticWelded.colors,
    new Uint8Array(sIdxArr.buffer),
    new Uint8Array(sQEdge.buffer),
    new Uint8Array(mQPos.buffer),
    movWelded.colors,
    new Uint8Array(mIdxArr.buffer),
    new Uint8Array(mQEdge.buffer),
  ];
  const totalBytes = headerBytes + chunks.reduce((sum, c) => sum + pad4(c.byteLength), 0);
  const raw = new ArrayBuffer(totalBytes);
  const view = new DataView(raw);

  // Header v2
  view.setUint32(0, 0x484d5348, true); // 'HMSH'
  view.setUint32(4, 2, true);          // version 2 (static + moving part)
  view.setUint32(8, sVertCount, true);
  view.setUint32(12, sIndexCount, true);
  view.setUint32(16, sEdgeCount, true);
  view.setUint32(20, sIndexBytes, true);
  view.setFloat32(24, min[0], true);
  view.setFloat32(28, min[1], true);
  view.setFloat32(32, min[2], true);
  view.setFloat32(36, max[0], true);
  view.setFloat32(40, max[1], true);
  view.setFloat32(44, max[2], true);
  view.setUint32(48, mVertCount, true);
  view.setUint32(52, mIndexCount, true);
  view.setUint32(56, mEdgeCount, true);
  view.setUint32(60, mIndexBytes, true);
  view.setFloat32(64, normStroke[0], true);
  view.setFloat32(68, normStroke[1], true);
  view.setFloat32(72, normStroke[2], true);
  view.setUint32(76, 0, true);

  const u8 = new Uint8Array(raw);
  let off = headerBytes;
  for (const chunk of chunks) {
    u8.set(chunk, off);
    off += pad4(chunk.byteLength);
  }

  return zlib.gzipSync(Buffer.from(raw), { level: 9 });
}

function packHbinV3(staticWelded, staticEdgePos, clampParts) {
  const sVertCount = staticWelded.positions.length / 3;
  const sIndexCount = staticWelded.indices.length;
  const sEdgeCount = staticEdgePos.length / 3;
  const sIndexBytes = sVertCount <= 65535 ? 2 : 4;

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const allPosArrs = [staticWelded.positions, staticEdgePos];
  for (const cp of clampParts) {
    allPosArrs.push(cp.welded.positions, cp.edges);
  }
  for (const arr of allPosArrs) {
    for (let i = 0; i < arr.length; i += 3) {
      if (arr[i] < min[0]) min[0] = arr[i];
      if (arr[i] > max[0]) max[0] = arr[i];
      if (arr[i + 1] < min[1]) min[1] = arr[i + 1];
      if (arr[i + 1] > max[1]) max[1] = arr[i + 1];
      if (arr[i + 2] < min[2]) min[2] = arr[i + 2];
      if (arr[i + 2] > max[2]) max[2] = arr[i + 2];
    }
  }
  const span = [
    Math.max(1e-5, max[0] - min[0]),
    Math.max(1e-5, max[1] - min[1]),
    Math.max(1e-5, max[2] - min[2]),
  ];

  const sQPos = quantizePositions(staticWelded.positions, min, span);
  const sQEdge = quantizePositions(staticEdgePos, min, span);
  const sIdxArr = sIndexBytes === 2 ? new Uint16Array(staticWelded.indices) : new Uint32Array(staticWelded.indices);

  const chunks = [
    new Uint8Array(sQPos.buffer),
    staticWelded.colors,
    new Uint8Array(sIdxArr.buffer),
    new Uint8Array(sQEdge.buffer),
  ];

  const clampMeta = [];
  for (const cp of clampParts) {
    const vc = cp.welded.positions.length / 3;
    const ic = cp.welded.indices.length;
    const ec = cp.edges.length / 3;
    const ib = vc <= 65535 ? 2 : 4;
    const qPos = quantizePositions(cp.welded.positions, min, span);
    const qEdge = quantizePositions(cp.edges, min, span);
    const idxArr = ib === 2 ? new Uint16Array(cp.welded.indices) : new Uint32Array(cp.welded.indices);
    chunks.push(
      new Uint8Array(qPos.buffer),
      cp.welded.colors,
      new Uint8Array(idxArr.buffer),
      new Uint8Array(qEdge.buffer)
    );
    clampMeta.push({ vc, ic, ec, ib, pivot: cp.pivot, axis: cp.axis, maxAngle: cp.maxAngle, mode: cp.mode || 0 });
  }

  // Header v3: 48 base bytes + 4 bytes clampCount + 48 bytes per clamp (all 4-byte aligned)
  const headerBytes = 52 + clampMeta.length * 48;
  const totalBytes = headerBytes + chunks.reduce((sum, c) => sum + pad4(c.byteLength), 0);
  const raw = new ArrayBuffer(totalBytes);
  const view = new DataView(raw);

  view.setUint32(0, 0x484d5348, true); // 'HMSH'
  view.setUint32(4, 3, true);          // version 3 (static + hinged clamps)
  view.setUint32(8, sVertCount, true);
  view.setUint32(12, sIndexCount, true);
  view.setUint32(16, sEdgeCount, true);
  view.setUint32(20, sIndexBytes, true);
  view.setFloat32(24, min[0], true);
  view.setFloat32(28, min[1], true);
  view.setFloat32(32, min[2], true);
  view.setFloat32(36, max[0], true);
  view.setFloat32(40, max[1], true);
  view.setFloat32(44, max[2], true);
  view.setUint32(48, clampMeta.length, true);

  let hOff = 52;
  for (const m of clampMeta) {
    view.setUint32(hOff, m.vc, true);
    view.setUint32(hOff + 4, m.ic, true);
    view.setUint32(hOff + 8, m.ec, true);
    view.setUint32(hOff + 12, m.ib, true);
    view.setFloat32(hOff + 16, m.pivot[0], true);
    view.setFloat32(hOff + 20, m.pivot[1], true);
    view.setFloat32(hOff + 24, m.pivot[2], true);
    view.setFloat32(hOff + 28, m.axis[0], true);
    view.setFloat32(hOff + 32, m.axis[1], true);
    view.setFloat32(hOff + 36, m.axis[2], true);
    view.setFloat32(hOff + 40, m.maxAngle, true);
    view.setUint32(hOff + 44, m.mode || 0, true);
    hOff += 48;
  }

  const u8 = new Uint8Array(raw);
  let off = headerBytes;
  for (const chunk of chunks) {
    u8.set(chunk, off);
    off += pad4(chunk.byteLength);
  }

  return zlib.gzipSync(Buffer.from(raw), { level: 9 });
}

function extractFilteredEdges(geo, minEdgeLen) {
  const edgeGeo = new THREE.EdgesGeometry(geo, 28);
  const rawEdges = edgeGeo.getAttribute('position').array;
  const minLenSq = (minEdgeLen || 0.015) ** 2;
  const filteredEdges = [];
  for (let i = 0; i < rawEdges.length; i += 6) {
    const dx = rawEdges[i + 3] - rawEdges[i];
    const dy = rawEdges[i + 4] - rawEdges[i + 1];
    const dz = rawEdges[i + 5] - rawEdges[i + 2];
    if (dx * dx + dy * dy + dz * dz >= minLenSq) {
      filteredEdges.push(
        rawEdges[i], rawEdges[i + 1], rawEdges[i + 2],
        rawEdges[i + 3], rawEdges[i + 4], rawEdges[i + 5]
      );
    }
  }
  edgeGeo.dispose();
  return new Float32Array(filteredEdges);
}

const loader = new STLLoader();
let totalBefore = 0;
let totalAfter = 0;

for (const cfg of MODELS) {
  if (cfg.proceduralClamped) {
    const { staticGeo, clamps } = cfg.proceduralClamped();
    let srcBytes = staticGeo.getAttribute('position').array.byteLength;
    for (const c of clamps) {
      srcBytes += c.geo.getAttribute('position').array.byteLength;
    }
    totalBefore += srcBytes;

    // Unified bounding box across static hull + all clamps (both hinged and translating)
    staticGeo.computeBoundingBox();
    const fullBox = staticGeo.boundingBox.clone();
    for (const c of clamps) {
      c.geo.computeBoundingBox();
      if (c.mode === 1) {
        fullBox.union(c.geo.boundingBox);
        const ext = c.geo.boundingBox.clone();
        ext.translate(new THREE.Vector3(c.axis[0] * c.maxAngle, c.axis[1] * c.maxAngle, c.axis[2] * c.maxAngle));
        fullBox.union(ext);
      } else {
        const shifted = c.geo.boundingBox.clone();
        shifted.translate(new THREE.Vector3(c.pivot[0], c.pivot[1], c.pivot[2]));
        fullBox.union(shifted);
      }
    }

    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    fullBox.getCenter(center);
    fullBox.getSize(size);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const s = (3.05 * (cfg.scale || 1)) / maxDim;

    staticGeo.translate(-center.x, -center.y, -center.z);
    staticGeo.scale(s, s, s);

    const staticEdges = extractFilteredEdges(staticGeo, cfg.minEdgeLen);
    const staticWelded = weldMesh(staticGeo, cfg.weldCell, cfg.normalBuckets);

    const clampParts = [];
    let totalVerts = staticWelded.positions.length / 3;
    let totalTris = staticWelded.indices.length / 3;
    let totalEdges = staticEdges.length / 6;

    for (const c of clamps) {
      const mode = c.mode || 0;
      let normPivot;
      let normAmount;
      if (mode === 1) {
        // Linear-translating clamp: normalize into world frame around center, scale travel distance by s
        c.geo.translate(-center.x, -center.y, -center.z);
        c.geo.scale(s, s, s);
        normPivot = [0, 0, 0];
        normAmount = c.maxAngle * s;
      } else {
        // Hinged clamp: keep in local pivot coordinates (scaled only) so runtime rotates around exact hinge
        c.geo.scale(s, s, s);
        normPivot = [
          (c.pivot[0] - center.x) * s,
          (c.pivot[1] - center.y) * s,
          (c.pivot[2] - center.z) * s,
        ];
        normAmount = c.maxAngle;
      }
      const edges = extractFilteredEdges(c.geo, cfg.minEdgeLen);
      const welded = weldMesh(c.geo, cfg.weldCell, cfg.normalBuckets);
      clampParts.push({
        mode,
        welded,
        edges,
        pivot: normPivot,
        axis: c.axis,
        maxAngle: normAmount,
      });
      totalVerts += welded.positions.length / 3;
      totalTris += welded.indices.length / 3;
      totalEdges += edges.length / 6;
      c.geo.dispose();
    }

    const gz = packHbinV3(staticWelded, staticEdges, clampParts);
    const outPath = path.join(OUT_DIR, `${cfg.id}.hbin`);
    fs.writeFileSync(outPath, gz);
    totalAfter += gz.length;

    const pct = (100 - (gz.length / srcBytes) * 100).toFixed(1);
    console.log(
      `${cfg.id.padEnd(20)} | ${(srcBytes / 1024).toFixed(0).padStart(6)} KB -> ${(gz.length / 1024).toFixed(1).padStart(6)} KB (-${pct}%) | verts=${totalVerts} tris=${totalTris} edgeSegs=${totalEdges} (v3 hinged clamps)`
    );

    staticGeo.dispose();
    continue;
  }

  if (cfg.proceduralAnimated) {
    const { staticGeo, movingGeo, stroke } = cfg.proceduralAnimated();
    const srcBytes =
      staticGeo.getAttribute('position').array.byteLength +
      movingGeo.getAttribute('position').array.byteLength;
    totalBefore += srcBytes;

    // Normalize both parts together using the full-extension swept bounding box
    staticGeo.computeBoundingBox();
    movingGeo.computeBoundingBox();
    const fullBox = staticGeo.boundingBox.clone();
    fullBox.union(movingGeo.boundingBox);
    const extendedMovBox = movingGeo.boundingBox.clone();
    extendedMovBox.translate(new THREE.Vector3(stroke[0], stroke[1], stroke[2]));
    fullBox.union(extendedMovBox);

    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    fullBox.getCenter(center);
    fullBox.getSize(size);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const s = (3.05 * (cfg.scale || 1)) / maxDim;

    staticGeo.translate(-center.x, -center.y, -center.z);
    staticGeo.scale(s, s, s);
    movingGeo.translate(-center.x, -center.y, -center.z);
    movingGeo.scale(s, s, s);

    const normStroke = [stroke[0] * s, stroke[1] * s, stroke[2] * s];

    const staticEdges = extractFilteredEdges(staticGeo, cfg.minEdgeLen);
    const movingEdges = extractFilteredEdges(movingGeo, cfg.minEdgeLen);

    const staticWelded = weldMesh(staticGeo, cfg.weldCell, cfg.normalBuckets);
    const movingWelded = weldMesh(movingGeo, cfg.weldCell, cfg.normalBuckets);

    const gz = packHbinV2(staticWelded, staticEdges, movingWelded, movingEdges, normStroke);
    const outPath = path.join(OUT_DIR, `${cfg.id}.hbin`);
    fs.writeFileSync(outPath, gz);
    totalAfter += gz.length;

    const totalVerts = (staticWelded.positions.length + movingWelded.positions.length) / 3;
    const totalTris = (staticWelded.indices.length + movingWelded.indices.length) / 3;
    const totalEdges = (staticEdges.length + movingEdges.length) / 6;
    const pct = (100 - (gz.length / srcBytes) * 100).toFixed(1);
    console.log(
      `${cfg.id.padEnd(20)} | ${(srcBytes / 1024).toFixed(0).padStart(6)} KB -> ${(gz.length / 1024).toFixed(1).padStart(6)} KB (-${pct}%) | verts=${totalVerts} tris=${totalTris} edgeSegs=${totalEdges} (v2 animated)`
    );

    staticGeo.dispose();
    movingGeo.dispose();
    continue;
  }

  let geo;
  let srcBytes = 0;

  if (cfg.procedural) {
    geo = cfg.procedural();
    srcBytes = geo.getAttribute('position').array.byteLength;
    totalBefore += srcBytes;
  } else {
    const srcPath = path.join(ROOT, cfg.src);
    const buf = fs.readFileSync(srcPath);
    srcBytes = buf.length;
    totalBefore += srcBytes;
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    geo = loader.parse(ab);
  }
  let plateEdgeSource = null;

  if (cfg.excludeBoxes?.length) geo = filterExcludedBoxes(geo, cfg.excludeBoxes);
  if (typeof cfg.trimBottomZ === 'number') geo = clipGeometryMinZ(geo, cfg.trimBottomZ);

  if (cfg.fillHorizontalPlates) {
    const res = replaceHorizontalPlates(geo, cfg.fillHorizontalPlates);
    geo = res.geometry;
    plateEdgeSource = res.plateEdgeSource;
  } else if (!geo.getAttribute('color')) {
    applyPcbComponentShading(geo);
  }

  if (cfg.rotateX) geo.rotateX(cfg.rotateX);
  if (cfg.rotateY) geo.rotateY(cfg.rotateY);
  if (cfg.rotateZ) geo.rotateZ(cfg.rotateZ);

  geo.computeBoundingBox();
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  geo.boundingBox.getCenter(center);
  geo.boundingBox.getSize(size);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const s = (3.05 * (cfg.scale || 1)) / maxDim;

  geo.translate(-center.x, -center.y, -center.z);
  geo.scale(s, s, s);

  let edgeGeo;
  if (plateEdgeSource) {
    if (cfg.rotateX) plateEdgeSource.rotateX(cfg.rotateX);
    if (cfg.rotateY) plateEdgeSource.rotateY(cfg.rotateY);
    if (cfg.rotateZ) plateEdgeSource.rotateZ(cfg.rotateZ);
    plateEdgeSource.translate(-center.x, -center.y, -center.z);
    plateEdgeSource.scale(s, s, s);
    edgeGeo = new THREE.EdgesGeometry(plateEdgeSource, 28);
    plateEdgeSource.dispose();
  } else {
    edgeGeo = new THREE.EdgesGeometry(geo, 28);
  }

  // Filter out microscopic sub-pixel edge segments that add bloat with zero visual contribution
  const rawEdges = edgeGeo.getAttribute('position').array;
  const minLenSq = (cfg.minEdgeLen || 0.015) ** 2;
  const filteredEdges = [];
  for (let i = 0; i < rawEdges.length; i += 6) {
    const dx = rawEdges[i + 3] - rawEdges[i];
    const dy = rawEdges[i + 4] - rawEdges[i + 1];
    const dz = rawEdges[i + 5] - rawEdges[i + 2];
    if (dx * dx + dy * dy + dz * dz >= minLenSq) {
      filteredEdges.push(
        rawEdges[i], rawEdges[i + 1], rawEdges[i + 2],
        rawEdges[i + 3], rawEdges[i + 4], rawEdges[i + 5]
      );
    }
  }
  const edgeArr = new Float32Array(filteredEdges);

  const welded = weldMesh(geo, cfg.weldCell, cfg.normalBuckets);
  const gz = packHbin(welded, edgeArr);

  const outPath = path.join(OUT_DIR, `${cfg.id}.hbin`);
  fs.writeFileSync(outPath, gz);
  totalAfter += gz.length;

  const pct = (100 - (gz.length / srcBytes) * 100).toFixed(1);
  console.log(
    `${cfg.id.padEnd(20)} | ${(srcBytes / 1024).toFixed(0).padStart(6)} KB -> ${(gz.length / 1024).toFixed(1).padStart(6)} KB (-${pct}%) | verts=${welded.positions.length / 3} tris=${welded.indices.length / 3} edgeSegs=${edgeArr.length / 6}`
  );

  geo.dispose();
  edgeGeo.dispose();
}

console.log(
  `\nTOTAL: ${(totalBefore / 1024 / 1024).toFixed(2)} MB -> ${(totalAfter / 1024 / 1024).toFixed(2)} MB (-${(100 - (totalAfter / totalBefore) * 100).toFixed(1)}%)`
);
