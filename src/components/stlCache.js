import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { assetUrl } from '../utils';

const assetCache = new Map();
const loader = new STLLoader();

/**
 * Exact Sutherland-Hodgman triangle clip against the plane z >= zMin (in native CAD Z-up space).
 * Cleanly trims long protruding through-hole component leads flush to the underside of the PCB.
 */
function clipGeometryMinZ(geometry, zMin) {
  const pos = geometry.getAttribute('position');
  if (!pos) return geometry;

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

/**
 * Replaces perforated horizontal chassis plates (constant-Y bands in native SolidWorks space)
 * with pristine solid rounded-corner extruded plates, completely eliminating all mounting holes
 * and hole-wall geometry without touching wheels, motors, standoffs, or electronics.
 */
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
  // ExtrudeGeometry extrudes along +Z; rotateX(+90°) maps (u, v, w) -> (u, -w, v)
  extruded.rotateX(Math.PI / 2);
  extruded.translate((minX + maxX) / 2, yMax, (minZ + maxZ) / 2);

  const nonIndexed = extruded.index ? extruded.toNonIndexed() : extruded;
  if (nonIndexed !== extruded) extruded.dispose();
  return nonIndexed;
}

function replaceHorizontalPlates(geometry, spec) {
  const pos = geometry.getAttribute('position');
  if (!pos) return { geometry, plateEdgeSource: null };

  const { minX, maxX, minZ, maxZ, radius = 0, bands } = spec;
  const eps = 0.08;
  const arr = pos.array;
  const triCount = Math.floor(pos.count / 3);

  // 1. Keep all mechanical triangles outside the perforated plate bands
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
      for (let b = 0; b < bands.length; b++) {
        const [a, c] = bands[b];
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

  // 2. Generate solid replacement plates
  const plateChunks = [];
  let plateFloats = 0;
  for (const [yMin, yMax] of bands) {
    const plateGeo = buildRoundedPlateGeometry(minX, maxX, minZ, maxZ, radius, yMin, yMax);
    const pArr = plateGeo.getAttribute('position').array;
    plateChunks.push(pArr);
    plateFloats += pArr.length;
    plateGeo.dispose();
  }

  // 3. Merge mechanical geometry + solid plates and build clean per-vertex robot colors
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

  // Color mechanical parts (wheels/motors/battery/standoffs) in bright mint-emerald
  // and solid chassis decks in rich deep emerald for crisp 3D depth separation.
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

/**
 * Computes per-vertex height-based hologram colors in native Altium Z-up space:
 * - Flat PCB substrate (-1.65 mm .. +0.08 mm) -> deep dark emerald
 * - Raised 3D components -> bright luminous mint-green
 */
function applyPcbComponentShading(geometry) {
  const pos = geometry.getAttribute('position');
  if (!pos) return;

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

function applyTransforms(geo, modelConfig, center, scale) {
  if (modelConfig.rotateX) geo.rotateX(modelConfig.rotateX);
  if (modelConfig.rotateY) geo.rotateY(modelConfig.rotateY);
  if (modelConfig.rotateZ) geo.rotateZ(modelConfig.rotateZ);
  geo.translate(-center.x, -center.y, -center.z);
  geo.scale(scale, scale, scale);
}

/**
 * Drops any triangles whose centroid falls inside one of the specified native-space exclusion boxes.
 */
function filterExcludedBoxes(geometry, boxes) {
  const pos = geometry.getAttribute('position');
  if (!pos || !boxes?.length) return geometry;

  const arr = pos.array;
  const triCount = Math.floor(pos.count / 3);
  const kept = [];

  for (let i = 0; i < triCount; i++) {
    const o = i * 9;
    const cx = (arr[o] + arr[o + 3] + arr[o + 6]) / 3;
    const cy = (arr[o + 1] + arr[o + 4] + arr[o + 7]) / 3;
    const cz = (arr[o + 2] + arr[o + 5] + arr[o + 8]) / 3;

    let drop = false;
    for (let b = 0; b < boxes.length; b++) {
      const box = boxes[b];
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

/**
 * Loads, cleans, shades, aligns, centers, and normalizes an STL model once and caches both
 * the shaded surface BufferGeometry and crisp feature EdgesGeometry.
 */
export function loadBoardGeometry(modelConfig) {
  if (!modelConfig?.src) return Promise.resolve(null);
  const key = JSON.stringify(modelConfig);
  if (assetCache.has(key)) return assetCache.get(key);

  const promise = new Promise((resolve, reject) => {
    loader.load(
      assetUrl(modelConfig.src),
      (rawGeo) => {
        let geo = rawGeo;
        let plateEdgeSource = null;

        // 1. Optional exclusion boxes (removes stray floating parts in native CAD coordinates)
        if (modelConfig.excludeBoxes?.length) {
          geo = filterExcludedBoxes(geo, modelConfig.excludeBoxes);
        }

        // 2. Optional flush lead trimming for single-sided PCBs
        if (typeof modelConfig.trimBottomZ === 'number') {
          geo = clipGeometryMinZ(geo, modelConfig.trimBottomZ);
        }

        // 2. Optional solid plate hole-filling & mechanical shading, or PCB height shading
        if (modelConfig.fillHorizontalPlates) {
          const res = replaceHorizontalPlates(geo, modelConfig.fillHorizontalPlates);
          geo = res.geometry;
          plateEdgeSource = res.plateEdgeSource;
        } else {
          applyPcbComponentShading(geo);
        }

        // 3. Apply configured orientation rotations before computing centered bounding box
        if (modelConfig.rotateX) geo.rotateX(modelConfig.rotateX);
        if (modelConfig.rotateY) geo.rotateY(modelConfig.rotateY);
        if (modelConfig.rotateZ) geo.rotateZ(modelConfig.rotateZ);

        geo.computeBoundingBox();
        const box = geo.boundingBox;
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        box.getCenter(center);
        box.getSize(size);

        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const targetSpan = 3.05 * (modelConfig.scale || 1);
        const s = targetSpan / maxDim;

        geo.translate(-center.x, -center.y, -center.z);
        geo.scale(s, s, s);
        geo.computeVertexNormals();
        geo.computeBoundingSphere();

        // 4. Crisp feature edges — for high-poly assemblies, edge just the clean chassis decks
        // so parsing stays under ~50ms instead of blocking for seconds.
        let edges;
        if (plateEdgeSource) {
          applyTransforms(plateEdgeSource, modelConfig, center, s);
          edges = new THREE.EdgesGeometry(plateEdgeSource, 28);
          plateEdgeSource.dispose();
        } else {
          edges = new THREE.EdgesGeometry(geo, 28);
        }

        resolve({ geometry: geo, edges });
      },
      undefined,
      (err) => {
        assetCache.delete(key);
        reject(err);
      }
    );
  });

  assetCache.set(key, promise);
  return promise;
}

/**
 * Quietly warms the cache for remaining project STLs one at a time during idle frames
 * so heavy STL parsing never stalls the startup animation or wheel spins.
 */
export function preloadBoardModels(projects) {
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
          const t = setTimeout(() => scheduleNext(idx + 1), 350);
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
