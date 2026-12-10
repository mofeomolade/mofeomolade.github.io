/**
 * Native STEP (`.step` / `.stp`) -> compressed colored binary mesh (`board3d.cbin.gz`) compiler.
 * Uses `occt-import-js` (OpenCASCADE WASM) in Node to tessellate BREP solids while
 * preserving exact per-face STEP RGB colors (soldermask, gold pads, silkscreen, ICs, leads).
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import occtimportjs from 'occt-import-js';

let occtPromise = null;
function getOcct() {
  if (!occtPromise) {
    occtPromise = occtimportjs();
  }
  return occtPromise;
}

function linearToSrgbByte(v) {
  const clamped = Math.max(0, Math.min(1, v));
  const srgb = clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(srgb * 255)));
}

function toByteColor(c) {
  if (!c || c.length < 3) return [172, 178, 186];
  // OpenCASCADE 7.6+ outputs linear 0..1 RGB -> convert accurately to sRGB bytes!
  if (c[0] <= 1 && c[1] <= 1 && c[2] <= 1) {
    return [linearToSrgbByte(c[0]), linearToSrgbByte(c[1]), linearToSrgbByte(c[2])];
  }
  return [
    Math.max(0, Math.min(255, Math.round(c[0]))),
    Math.max(0, Math.min(255, Math.round(c[1]))),
    Math.max(0, Math.min(255, Math.round(c[2]))),
  ];
}

/**
 * Refine PCB soldermask and near-black IC epoxy so boards look rich and natural
 * under balanced PBR studio lighting without over-brightening white silkscreen.
 */
export function enhanceBoardColor(r, g, b, soldermaskTint = 'auto') {
  // 1. Gently cap pure white so markings stay crisp without blooming
  if (r >= 252 && g >= 252 && b >= 252) {
    return [232, 236, 240];
  }
  // 2. Enrich dark navy/blue soldermask (BMS module)
  if (
    (soldermaskTint === 'blue' || soldermaskTint === 'auto') &&
    r <= 36 &&
    g <= 68 &&
    b >= 22 &&
    b <= 155 &&
    b > r + 14
  ) {
    return [24, 94, 182];
  }
  // 3. Enrich dark green soldermask (Buck converter)
  if (
    (soldermaskTint === 'green' || soldermaskTint === 'auto') &&
    g >= 24 &&
    g <= 155 &&
    g > r * 1.35 &&
    g > b * 1.35
  ) {
    return [26, 128, 66];
  }
  // 4. Subtle lift on pure black IC epoxy so package chamfers remain legible
  if (r <= 20 && g <= 20 && b <= 20) {
    return [Math.max(r, 30), Math.max(g, 33), Math.max(b, 38)];
  }
  return [r, g, b];
}

/**
 * Altium / OCCT STEP exports often put a white placeholder STYLED_ITEM on a solid
 * (`MANIFOLD_SOLID_BREP`) and place the real component color on `OVER_RIDING_STYLED_ITEM`
 * entries targeting `ADVANCED_FACE` or `EDGE_CURVE` entities (which occt-import-js ignores
 * on curves!). This preprocessor:
 *   1. Promotes the dominant non-white overriding PSA up to its white parent STYLED_ITEM
 *      so solids like Buck's copper inductor coil, DIP-8, SOT-23, and BMS components get
 *      their exact native Altium colors.
 *   2. Rewrites OVER_RIDING_STYLED_ITEM -> STYLED_ITEM so per-face overrides also apply.
 */
function preprocessStepOverrideStyles(rawBuf) {
  const txt = rawBuf.toString('latin1');
  if (!txt.includes('OVER_RIDING_STYLED_ITEM')) return new Uint8Array(rawBuf);

  // 1. Identify DRAUGHTING_PRE_DEFINED_COLOUR('white') -> FILL_AREA -> ... -> PSA IDs
  const whiteColIds = new Set();
  for (const m of txt.matchAll(/#(\d+)\s*=\s*DRAUGHTING_PRE_DEFINED_COLOUR\s*\(\s*'white'\s*\)/gi)) {
    whiteColIds.add(`#${m[1]}`);
  }

  // Build quick lookup from PSA -> whether it resolves to white
  const refsById = new Map();
  for (const m of txt.matchAll(/#(\d+)\s*=\s*(FILL_AREA_STYLE_COLOUR|FILL_AREA_STYLE|SURFACE_STYLE_FILL_AREA|SURFACE_SIDE_STYLE|SURFACE_STYLE_USAGE|PRESENTATION_STYLE_ASSIGNMENT)\s*\(([^;]+)\)/g)) {
    refsById.set(`#${m[1]}`, m[3]);
  }
  const isWhitePsa = (psaTuple) => {
    const startId = psaTuple.match(/#\d+/)?.[0];
    if (!startId) return false;
    let cur = startId;
    for (let depth = 0; depth < 8 && cur; depth++) {
      if (whiteColIds.has(cur)) return true;
      const body = refsById.get(cur);
      if (!body) return false;
      cur = body.match(/#\d+/)?.[0];
    }
    return false;
  };

  // 2. Collect non-white overriding PSAs per parent STYLED_ITEM ID
  const parentOverrides = new Map();
  for (const m of txt.matchAll(
    /OVER_RIDING_STYLED_ITEM\s*\(\s*'[^']*'\s*,\s*(\([^)]+\))\s*,\s*#\d+\s*,\s*(#\d+)\s*\)/g
  )) {
    const [, psa, parentId] = m;
    if (isWhitePsa(psa)) continue;
    if (!parentOverrides.has(parentId)) parentOverrides.set(parentId, new Map());
    const counts = parentOverrides.get(parentId);
    counts.set(psa, (counts.get(psa) || 0) + 1);
  }

  // Pick dominant non-white PSA for each overridden parent STYLED_ITEM
  const dominantPsa = new Map();
  for (const [parentId, counts] of parentOverrides) {
    let bestPsa = null;
    let bestCount = -1;
    for (const [psa, cnt] of counts) {
      if (cnt > bestCount) {
        bestCount = cnt;
        bestPsa = psa;
      }
    }
    if (bestPsa) dominantPsa.set(parentId, bestPsa);
  }

  // 3. Promote dominant non-white PSA onto white parent STYLED_ITEMs
  let patched = txt.replace(
    /(#\d+)\s*=\s*STYLED_ITEM\s*\(\s*'([^']*)'\s*,\s*(\([^)]+\))\s*,\s*(#\d+)\s*\)/g,
    (full, id, name, psa, item) => {
      if (dominantPsa.has(id) && isWhitePsa(psa)) {
        return `${id}=STYLED_ITEM('${name}',${dominantPsa.get(id)},${item})`;
      }
      return full;
    }
  );

  // 4. Convert OVER_RIDING_STYLED_ITEM -> standard STYLED_ITEM
  patched = patched.replace(
    /OVER_RIDING_STYLED_ITEM\s*\(\s*'[^']*'\s*,\s*(\([^)]+\))\s*,\s*(#\d+)\s*,\s*#\d+\s*\)/g,
    (_, psa, item) => `STYLED_ITEM('color',${psa},${item})`
  );

  return new Uint8Array(Buffer.from(patched, 'latin1'));
}

/**
 * Assign realistic PCB component materials to meshes whose STEP solid genuinely had
 * NO color anywhere (only Altium's uncolored white placeholder `[1, 1, 1]`),
 * classified by real-world millimeter geometry (QFP ICs, axial resistors, nylon connectors, leads).
 */
function inferUncoloredPartColor(posArr, zIsThinHint) {
  let mx0 = Infinity, my0 = Infinity, mz0 = Infinity;
  let mx1 = -Infinity, my1 = -Infinity, mz1 = -Infinity;
  for (let i = 0; i < posArr.length; i += 3) {
    const x = posArr[i], y = posArr[i + 1], z = posArr[i + 2];
    if (x < mx0) mx0 = x; if (x > mx1) mx1 = x;
    if (y < my0) my0 = y; if (y > my1) my1 = y;
    if (z < mz0) mz0 = z; if (z > mz1) mz1 = z;
  }
  const dx = mx1 - mx0;
  const dy = my1 - my0;
  const dz = mz1 - mz0;
  const h = zIsThinHint ? dz : dy;
  const w = dx;
  const d = zIsThinHint ? dy : dz;
  const maxPlan = Math.max(w, d);
  const minPlan = Math.min(w, d);
  const maxDim = Math.max(dx, dy, dz);
  const minDim = Math.min(dx, dy, dz);
  const aspect = minPlan > 0.05 ? maxPlan / minPlan : 99;

  // 1. Flat square/wide IC package (e.g., ADBMS6830B 64-pin QFP, QFN, SOIC) -> matte dark charcoal IC epoxy
  if (maxPlan >= 4.5 && h <= 3.6 && aspect <= 1.7) {
    return [46, 50, 56];
  }
  // 2. Long cylindrical axial power resistors (e.g., BMS 14× balancing resistors) -> warm metallic ceramic grey
  if (maxPlan >= 7.5 && minPlan >= 2.0 && h >= 2.0 && aspect >= 1.7) {
    return [136, 140, 146];
  }
  // 3. Tall boxy wire-to-board connector housings (e.g., JST/Molex headers) -> warm cream nylon
  if (h >= 4.2 && maxPlan >= 4.5) {
    return [204, 196, 178];
  }
  // 4. Thin pins, gull-wing leads, SMD test loops -> brushed silver/tin
  if (minDim <= 0.55 || maxDim <= 3.2) {
    return [176, 182, 190];
  }
  // 5. General uncolored SMD body / fuse / package -> matte slate charcoal
  return [64, 68, 76];
}

/**
 * Compile a `.step` or `.stp` file into a gzipped CBIN colored mesh buffer.
 */
export async function compileStepToCbin(stepPath, { soldermaskTint = 'auto', sculptAxials = false } = {}) {
  const occt = await getOcct();
  const raw = fs.readFileSync(stepPath);
  const stepBytes = preprocessStepOverrideStyles(raw);

  const result = occt.ReadStepFile(stepBytes, {
    linearUnit: 'millimeter',
    linearDeflectionType: 'bounding_box_ratio',
    linearDeflection: 0.005,
    angularDeflection: 0.65,
  });

  if (!result || !result.success || !result.meshes || result.meshes.length === 0) {
    throw new Error(`Failed to tessellate STEP file: ${stepPath}`);
  }

  // First pass: collect sharp per-face colored triangles & compute overall bounding box
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (const mesh of result.meshes) {
    const posArr = mesh.attributes?.position?.array;
    const normArr = mesh.attributes?.normal?.array;
    const idxArr = mesh.index?.array;
    if (!posArr || !idxArr || idxArr.length < 3) continue;

    const isUncoloredWhite =
      !mesh.color ||
      (mesh.color[0] > 0.98 && mesh.color[1] > 0.98 && mesh.color[2] > 0.98);
    const hasExplicitFaceColors =
      Array.isArray(mesh.brep_faces) && mesh.brep_faces.some((f) => Boolean(f.color));
    const defaultColor =
      isUncoloredWhite && !hasExplicitFaceColors
        ? inferUncoloredPartColor(posArr, true)
        : toByteColor(mesh.color);
    const triCount = Math.floor(idxArr.length / 3);

    // Map each triangle index -> RGB color from brep_faces (sharp boundaries!)
    const triColors = new Array(triCount);
    triColors.fill(defaultColor);
    if (Array.isArray(mesh.brep_faces)) {
      for (const face of mesh.brep_faces) {
        if (!face.color) continue;
        const fc = toByteColor(face.color);
        const start = Math.max(0, face.first ?? 0);
        const end = Math.min(triCount - 1, face.last ?? -1);
        for (let t = start; t <= end; t++) {
          triColors[t] = fc;
        }
      }
    }

    // Deduplicate vertices within same (originalIndex, colorKey) to keep mesh compact AND edges crisp
    const vertMap = new Map();

    for (let t = 0; t < triCount; t++) {
      const rawCol = triColors[t];
      const col = enhanceBoardColor(rawCol[0], rawCol[1], rawCol[2], soldermaskTint);
      const colKey = (col[0] << 16) | (col[1] << 8) | col[2];

      const i0 = idxArr[t * 3];
      const i1 = idxArr[t * 3 + 1];
      const i2 = idxArr[t * 3 + 2];

      // Compute flat fallback normal if STEP mesh lacks normals
      let fnx = 0, fny = 1, fnz = 0;
      if (!normArr) {
        const ax = posArr[i0 * 3], ay = posArr[i0 * 3 + 1], az = posArr[i0 * 3 + 2];
        const bx = posArr[i1 * 3] - ax, by = posArr[i1 * 3 + 1] - ay, bz = posArr[i1 * 3 + 2] - az;
        const cx = posArr[i2 * 3] - ax, cy = posArr[i2 * 3 + 1] - ay, cz = posArr[i2 * 3 + 2] - az;
        fnx = by * cz - bz * cy;
        fny = bz * cx - bx * cz;
        fnz = bx * cy - by * cx;
        const l = Math.hypot(fnx, fny, fnz) || 1;
        fnx /= l; fny /= l; fnz /= l;
      }

      const triVerts = [i0, i1, i2];
      for (let k = 0; k < 3; k++) {
        const origIdx = triVerts[k];
        const mapKey = `${origIdx}_${colKey}`;
        let outIdx = vertMap.get(mapKey);
        if (outIdx === undefined) {
          outIdx = positions.length / 3;
          vertMap.set(mapKey, outIdx);

          const px = posArr[origIdx * 3];
          const py = posArr[origIdx * 3 + 1];
          const pz = posArr[origIdx * 3 + 2];
          positions.push(px, py, pz);

          if (px < minX) minX = px; if (px > maxX) maxX = px;
          if (py < minY) minY = py; if (py > maxY) maxY = py;
          if (pz < minZ) minZ = pz; if (pz > maxZ) maxZ = pz;

          if (normArr) {
            normals.push(normArr[origIdx * 3], normArr[origIdx * 3 + 1], normArr[origIdx * 3 + 2]);
          } else {
            normals.push(fnx, fny, fnz);
          }

          colors.push(col[0], col[1], col[2]);
        }
        indices.push(outIdx);
      }
    }
  }

  const vertexCount = positions.length / 3;
  const indexCount = indices.length;
  if (vertexCount === 0 || indexCount === 0) {
    throw new Error(`No geometry extracted from STEP file: ${stepPath}`);
  }

  // Center at origin and normalize largest dimension to ~2.4 world units
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const dx = maxX - minX;
  const dy = maxY - minY;
  const dz = maxZ - minZ;
  const maxDim = Math.max(dx, dy, dz, 1e-4);
  const normScale = 2.4 / maxDim;

  // Detect thinnest axis so the PCB lies flat on XZ with +Y pointing UP
  const zIsThin = dz <= dx * 0.65 && dz <= dy * 0.65;
  const xSpan = dx;
  const zSpan = zIsThin ? dy : dz;
  // Auto-rotate tall narrow boards 90° around Y so their long axis always spans horizontally (X)
  const rotateLandscapeY = zSpan > xSpan * 1.35;

  const qPos = new Int16Array(vertexCount * 3);
  const qNorm = new Int8Array(vertexCount * 3);
  const uCol = new Uint8Array(colors);

  let maxAbs = 0;
  const transformedPos = new Float32Array(vertexCount * 3);
  for (let i = 0; i < vertexCount; i++) {
    const x = (positions[i * 3] - cx) * normScale;
    const y = (positions[i * 3 + 1] - cy) * normScale;
    const z = (positions[i * 3 + 2] - cz) * normScale;
    let tx = x;
    let ty = zIsThin ? z : y;
    let tz = zIsThin ? -y : z;
    if (rotateLandscapeY) {
      const rx = tz;
      const rz = -tx;
      tx = rx;
      tz = rz;
    }
    transformedPos[i * 3] = tx;
    transformedPos[i * 3 + 1] = ty;
    transformedPos[i * 3 + 2] = tz;
    maxAbs = Math.max(maxAbs, Math.abs(tx), Math.abs(ty), Math.abs(tz));

    const nx = normals[i * 3];
    const ny = normals[i * 3 + 1];
    const nz = normals[i * 3 + 2];
    let tnx = nx;
    let tny = zIsThin ? nz : ny;
    let tnz = zIsThin ? -ny : nz;
    if (rotateLandscapeY) {
      const rnx = tnz;
      const rnz = -tnx;
      tnx = rnx;
      tnz = rnz;
    }
    const nl = Math.hypot(tnx, tny, tnz) || 1;
    qNorm[i * 3] = Math.max(-127, Math.min(127, Math.round((tnx / nl) * 127)));
    qNorm[i * 3 + 1] = Math.max(-127, Math.min(127, Math.round((tny / nl) * 127)));
    qNorm[i * 3 + 2] = Math.max(-127, Math.min(127, Math.round((tnz / nl) * 127)));
  }

  const quantScale = maxAbs > 0 ? maxAbs : 1;
  for (let i = 0; i < transformedPos.length; i++) {
    qPos[i] = Math.max(-32767, Math.min(32767, Math.round((transformedPos[i] / quantScale) * 32767)));
  }

  const useUint16 = vertexCount < 65536;
  const idxBuf = useUint16 ? new Uint16Array(indices) : new Uint32Array(indices);

  // Pack CBIN v1 binary layout
  const header = Buffer.alloc(24);
  header.write('CBIN', 0, 4, 'ascii');
  header.writeUInt32LE(1, 4);                  // version
  header.writeUInt32LE(vertexCount, 8);        // vertexCount
  header.writeUInt32LE(indexCount, 12);        // indexCount
  header.writeFloatLE(quantScale, 16);         // position dequant scale
  header.writeUInt32LE(useUint16 ? 1 : 0, 20); // flags: bit 0 = uint16 indices

  const packed = Buffer.concat([
    header,
    Buffer.from(qPos.buffer, qPos.byteOffset, qPos.byteLength),
    Buffer.from(qNorm.buffer, qNorm.byteOffset, qNorm.byteLength),
    Buffer.from(uCol.buffer, uCol.byteOffset, uCol.byteLength),
    Buffer.from(idxBuf.buffer, idxBuf.byteOffset, idxBuf.byteLength),
  ]);

  const finalBuf = sculptAxials ? upgradeAxialResistorsInCbin(packed).buffer : packed;
  const gz = zlib.gzipSync(finalBuf, { level: 9 });
  return {
    buffer: gz,
    stats: {
      rawBytes: raw.length,
      bakedBytes: gz.length,
      vertices: finalBuf.readUInt32LE(8),
      triangles: Math.floor(finalBuf.readUInt32LE(12) / 3),
    },
  };
}

/**
 * Build a high-detail lathe mesh for a classic dogbone/peanut axial through-hole resistor
 * with subtle ceramic ribbing and crisp 4-band color-code rings (15 Ω ±5%: Brown-Green-Black-Gold).
 */
function buildAxialResistorLathe(cx, cy, cz, length, radius, alongX) {
  const radialSegs = 28;
  // Standard IEC 60062 4-band color code for 15 Ω ±5%: Brown (1) - Green (5) - Black (×1) - Gold (±5%)
  const BODY = [224, 208, 182]; // Light warm ceramic beige body (high contrast with Gold band)
  const BAND1 = [104, 42, 10];  // 1 = Brown
  const BAND2 = [20, 152, 54];  // 5 = Green
  const BAND3 = [22, 24, 28];   // ×1 = Black
  const BAND4 = [236, 176, 16]; // ±5% = Gold

  // Base dogbone radius profile for normalized axial coordinate u in [-0.5, 0.5]
  const baseR = (u) => {
    const a = Math.abs(u);
    if (a >= 0.499) return 0.14 * radius;
    if (a > 0.44) {
      // Smooth rounded ceramic end dome
      const t = (a - 0.44) / 0.06;
      return radius * (0.14 + 0.94 * Math.sqrt(Math.max(0, 1 - t * t)));
    }
    if (a > 0.30) {
      // Bulged axial end shoulders with gentle rib contour
      const t = (a - 0.30) / 0.14;
      return radius * (0.87 + 0.21 * Math.sin(t * Math.PI * 0.5));
    }
    // Narrower central waist with subtle wirewound/ceramic micro-ribbing
    const rib = 0.022 * Math.cos(u * Math.PI * 18);
    return radius * (0.87 + rib);
  };

  // Profile stations [u, extraRadiusScale, color] — duplicated at band edges for razor-sharp color seams
  const stations = [
    [-0.50, 0, BODY],
    [-0.495, 0, BODY],
    [-0.482, 0, BODY],
    [-0.465, 0, BODY],
    [-0.44, 0, BODY],
    [-0.39, 0.015, BODY],
    [-0.34, 0, BODY],
    [-0.34, 0.032, BAND1],
    [-0.255, 0.032, BAND1],
    [-0.255, 0, BODY],
    [-0.215, 0, BODY],
    [-0.175, 0, BODY],
    [-0.175, 0.034, BAND2],
    [-0.095, 0.034, BAND2],
    [-0.095, 0, BODY],
    [-0.055, 0, BODY],
    [-0.015, 0, BODY],
    [-0.015, 0.034, BAND3],
    [0.065, 0.034, BAND3],
    [0.065, 0, BODY],
    [0.14, 0, BODY],
    [0.21, 0, BODY],
    [0.245, 0, BODY],
    [0.245, 0.032, BAND4],
    [0.325, 0.032, BAND4],
    [0.325, 0, BODY],
    [0.385, 0.015, BODY],
    [0.44, 0, BODY],
    [0.465, 0, BODY],
    [0.482, 0, BODY],
    [0.495, 0, BODY],
    [0.50, 0, BODY],
  ];

  const pos = [];
  const norm = [];
  const col = [];
  const idx = [];

  // Compute smooth slope normals per station (respecting sharp color seams)
  const radii = stations.map(([u, bump]) => baseR(u) + bump * radius);
  const slopes = stations.map(([u], i) => {
    const prev = Math.max(0, i - 1);
    const next = Math.min(stations.length - 1, i + 1);
    const du = (stations[next][0] - stations[prev][0]) * length;
    const dr = radii[next] - radii[prev];
    return Math.abs(du) > 1e-6 ? dr / du : 0;
  });

  for (let si = 0; si < stations.length; si++) {
    const [u, , rgb] = stations[si];
    const r = radii[si];
    const axial = u * length;
    const drdu = slopes[si];

    for (let j = 0; j < radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);

      let px, py, pz, nx, ny, nz;
      if (alongX) {
        px = cx + axial;
        py = cy + r * sa;
        pz = cz + r * ca;
        nx = -drdu;
        ny = sa;
        nz = ca;
      } else {
        px = cx + r * ca;
        py = cy + r * sa;
        pz = cz + axial;
        nx = ca;
        ny = sa;
        nz = -drdu;
      }
      const nl = Math.hypot(nx, ny, nz) || 1;
      pos.push(px, py, pz);
      norm.push(nx / nl, ny / nl, nz / nl);
      col.push(rgb[0], rgb[1], rgb[2]);
    }
  }

  for (let si = 0; si < stations.length - 1; si++) {
    // Skip zero-length seam transitions (duplicated stations for crisp band edges)
    if (Math.abs(stations[si + 1][0] - stations[si][0]) < 1e-6) {
      // Still bridge tiny step lip between body and raised color band so there's no crack!
    }
    const row0 = si * radialSegs;
    const row1 = (si + 1) * radialSegs;
    for (let j = 0; j < radialSegs; j++) {
      const jn = (j + 1) % radialSegs;
      const a = row0 + j;
      const b = row0 + jn;
      const c = row1 + j;
      const d = row1 + jn;
      if (alongX) {
        idx.push(a, c, b, b, c, d);
      } else {
        idx.push(a, b, c, b, d, c);
      }
    }
  }

  return { pos, norm, col, idx };
}

/**
 * Detect plain cylindrical axial resistor bodies in a CBIN buffer and replace them
 * with sculpted dogbone axial resistors with ribbing and 4-band color rings.
 * Idempotent: skips if no plain 106-vert resistor cylinders remain.
 */
function upgradeAxialResistorsInCbin(raw) {
  const vertexCount = raw.readUInt32LE(8);
  const indexCount = raw.readUInt32LE(12);
  const quantScale = raw.readFloatLE(16);
  const flags = raw.readUInt32LE(20);
  const useUint16 = (flags & 1) !== 0;
  const invPos = quantScale / 32767;

  const posOff = 24;
  const normOff = posOff + vertexCount * 6;
  const colOff = normOff + vertexCount * 3;
  const idxOff = colOff + vertexCount * 3;

  // Group welded vertices into connected solid bodies
  const keyToRep = new Map();
  const parent = new Int32Array(vertexCount);
  for (let i = 0; i < vertexCount; i++) {
    const k = `${raw.readInt16LE(posOff + i * 6)},${raw.readInt16LE(posOff + i * 6 + 2)},${raw.readInt16LE(posOff + i * 6 + 4)}`;
    if (keyToRep.has(k)) parent[i] = keyToRep.get(k);
    else {
      keyToRep.set(k, i);
      parent[i] = i;
    }
  }
  const find = (a) => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  for (let t = 0; t < indexCount; t += 3) {
    const a = useUint16 ? raw.readUInt16LE(idxOff + t * 2) : raw.readUInt32LE(idxOff + t * 4);
    const b = useUint16 ? raw.readUInt16LE(idxOff + (t + 1) * 2) : raw.readUInt32LE(idxOff + (t + 1) * 4);
    const c = useUint16 ? raw.readUInt16LE(idxOff + (t + 2) * 2) : raw.readUInt32LE(idxOff + (t + 2) * 4);
    union(a, b);
    union(b, c);
  }

  const bodies = new Map();
  for (let i = 0; i < vertexCount; i++) {
    const r = find(i);
    let b = bodies.get(r);
    if (!b) {
      b = { count: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
      bodies.set(r, b);
    }
    b.count++;
    const x = raw.readInt16LE(posOff + i * 6) * invPos;
    const y = raw.readInt16LE(posOff + i * 6 + 2) * invPos;
    const z = raw.readInt16LE(posOff + i * 6 + 4) * invPos;
    if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x;
    if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
    if (z < b.z0) b.z0 = z; if (z > b.z1) b.z1 = z;
  }

  // Match plain axial resistor cylinders (small vertex count ~80..180, length 0.11..0.24, diameter 0.04..0.075)
  const targetRoots = new Set();
  const replacements = [];
  for (const [root, b] of bodies) {
    const dx = b.x1 - b.x0;
    const dy = b.y1 - b.y0;
    const dz = b.z1 - b.z0;
    const maxH = Math.max(dx, dz);
    const minH = Math.min(dx, dz);
    if (
      b.count >= 60 &&
      b.count <= 220 &&
      maxH >= 0.11 &&
      maxH <= 0.24 &&
      minH >= 0.038 &&
      minH <= 0.075 &&
      dy >= 0.038 &&
      dy <= 0.075 &&
      Math.abs(minH - dy) <= 0.012 &&
      maxH / minH >= 2.0
    ) {
      targetRoots.add(root);
      replacements.push({
        cx: (b.x0 + b.x1) * 0.5,
        cy: (b.y0 + b.y1) * 0.5,
        cz: (b.z0 + b.z1) * 0.5,
        length: maxH,
        radius: (minH + dy) * 0.25,
        alongX: dx > dz,
      });
    }
  }

  if (replacements.length === 0) return { buffer: raw, upgraded: 0 };

  // Filter out replaced cylinder triangles and append sculpted axial dogbone meshes
  const keptVertMap = new Int32Array(vertexCount).fill(-1);
  const newPos = [];
  const newNorm = [];
  const newCol = [];
  const newIdx = [];

  for (let t = 0; t < indexCount; t += 3) {
    const a = useUint16 ? raw.readUInt16LE(idxOff + t * 2) : raw.readUInt32LE(idxOff + t * 4);
    const b = useUint16 ? raw.readUInt16LE(idxOff + (t + 1) * 2) : raw.readUInt32LE(idxOff + (t + 1) * 4);
    const c = useUint16 ? raw.readUInt16LE(idxOff + (t + 2) * 2) : raw.readUInt32LE(idxOff + (t + 2) * 4);
    if (targetRoots.has(find(a))) continue;
    for (const v of [a, b, c]) {
      let nv = keptVertMap[v];
      if (nv === -1) {
        nv = newPos.length / 3;
        keptVertMap[v] = nv;
        newPos.push(
          raw.readInt16LE(posOff + v * 6) * invPos,
          raw.readInt16LE(posOff + v * 6 + 2) * invPos,
          raw.readInt16LE(posOff + v * 6 + 4) * invPos
        );
        newNorm.push(
          raw.readInt8(normOff + v * 3) / 127,
          raw.readInt8(normOff + v * 3 + 1) / 127,
          raw.readInt8(normOff + v * 3 + 2) / 127
        );
        newCol.push(raw[colOff + v * 3], raw[colOff + v * 3 + 1], raw[colOff + v * 3 + 2]);
      }
      newIdx.push(nv);
    }
  }

  for (const rep of replacements) {
    const base = newPos.length / 3;
    const lathe = buildAxialResistorLathe(rep.cx, rep.cy, rep.cz, rep.length, rep.radius, rep.alongX);
    for (let i = 0; i < lathe.pos.length; i++) newPos.push(lathe.pos[i]);
    for (let i = 0; i < lathe.norm.length; i++) newNorm.push(lathe.norm[i]);
    for (let i = 0; i < lathe.col.length; i++) newCol.push(lathe.col[i]);
    for (let i = 0; i < lathe.idx.length; i++) newIdx.push(base + lathe.idx[i]);
  }

  const outVerts = newPos.length / 3;
  const outIdxCount = newIdx.length;
  let maxAbs = quantScale;
  for (let i = 0; i < newPos.length; i++) {
    const a = Math.abs(newPos[i]);
    if (a > maxAbs) maxAbs = a;
  }

  const qPos = new Int16Array(outVerts * 3);
  const qNorm = new Int8Array(outVerts * 3);
  const uCol = new Uint8Array(newCol);
  for (let i = 0; i < newPos.length; i++) {
    qPos[i] = Math.max(-32767, Math.min(32767, Math.round((newPos[i] / maxAbs) * 32767)));
    qNorm[i] = Math.max(-127, Math.min(127, Math.round(newNorm[i] * 127)));
  }

  const outUse16 = outVerts < 65536;
  const idxTyped = outUse16 ? new Uint16Array(newIdx) : new Uint32Array(newIdx);
  const hdr = Buffer.alloc(24);
  hdr.write('CBIN', 0, 4, 'ascii');
  hdr.writeUInt32LE(1, 4);
  hdr.writeUInt32LE(outVerts, 8);
  hdr.writeUInt32LE(outIdxCount, 12);
  hdr.writeFloatLE(maxAbs, 16);
  hdr.writeUInt32LE(outUse16 ? 1 : 0, 20);

  const packed = Buffer.concat([
    hdr,
    Buffer.from(qPos.buffer, qPos.byteOffset, qPos.byteLength),
    Buffer.from(qNorm.buffer, qNorm.byteOffset, qNorm.byteLength),
    Buffer.from(uCol.buffer, uCol.byteOffset, uCol.byteLength),
    Buffer.from(idxTyped.buffer, idxTyped.byteOffset, idxTyped.byteLength),
  ]);
  return { buffer: packed, upgraded: replacements.length };
}

/**
 * Fast post-processor to apply landscape Y-rotation, brightened soldermask tint,
 * and sculpted axial resistor geometry directly to an existing baked `board3d.cbin.gz`.
 */
export function postProcessExistingCbin(cbinGzPath, { soldermaskTint = 'auto', sculptAxials = false } = {}) {
  const raw = zlib.gunzipSync(fs.readFileSync(cbinGzPath));
  const vertexCount = raw.readUInt32LE(8);
  const indexCount = raw.readUInt32LE(12);
  const quantScale = raw.readFloatLE(16);
  const flags = raw.readUInt32LE(20);
  const useUint16 = (flags & 1) !== 0;

  const posOff = 24;
  const normOff = posOff + vertexCount * 6;
  const colOff = normOff + vertexCount * 3;
  const idxOff = colOff + vertexCount * 3;
  const idxBytes = useUint16 ? indexCount * 2 : indexCount * 4;

  // Check if board is currently long along Z -> rotate 90° around Y so it spans horizontally along X
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < vertexCount; i++) {
    const x = raw.readInt16LE(posOff + i * 6);
    const z = raw.readInt16LE(posOff + i * 6 + 4);
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const rotateY = (maxZ - minZ) > (maxX - minX) * 1.35;

  let out = Buffer.from(raw.subarray(0, idxOff + idxBytes));
  for (let i = 0; i < vertexCount; i++) {
    if (rotateY) {
      const px = out.readInt16LE(posOff + i * 6);
      const pz = out.readInt16LE(posOff + i * 6 + 4);
      out.writeInt16LE(Math.max(-32767, Math.min(32767, pz)), posOff + i * 6);
      out.writeInt16LE(Math.max(-32767, Math.min(32767, -px)), posOff + i * 6 + 4);

      const nx = out.readInt8(normOff + i * 3);
      const nz = out.readInt8(normOff + i * 3 + 2);
      out.writeInt8(Math.max(-127, Math.min(127, nz)), normOff + i * 3);
      out.writeInt8(Math.max(-127, Math.min(127, -nx)), normOff + i * 3 + 2);
    }

    const r = out[colOff + i * 3];
    const g = out[colOff + i * 3 + 1];
    const b = out[colOff + i * 3 + 2];
    const [nr, ng, nb] = enhanceBoardColor(r, g, b, soldermaskTint);
    out[colOff + i * 3] = nr;
    out[colOff + i * 3 + 1] = ng;
    out[colOff + i * 3 + 2] = nb;
  }

  let upgradedAxials = 0;
  if (sculptAxials) {
    const res = upgradeAxialResistorsInCbin(out);
    out = res.buffer;
    upgradedAxials = res.upgraded;
    if (upgradedAxials === 0) {
      // Refresh already-sculpted axial resistor body & 15 Ω ±5% (Brown-Green-Black-Gold) band contrast
      const remap = [
        [[194, 166, 126], [224, 208, 182]],
        [[128, 60, 20], [104, 42, 10]],
        [[28, 148, 62], [20, 152, 54]],
        [[28, 30, 34], [22, 24, 28]],
        [[210, 164, 46], [236, 176, 16]],
      ];
      const vc = out.readUInt32LE(8);
      const cOff = 24 + vc * 9;
      for (let i = 0; i < vc; i++) {
        const o = cOff + i * 3;
        const r = out[o], g = out[o + 1], b = out[o + 2];
        for (const [src, dst] of remap) {
          if (r === src[0] && g === src[1] && b === src[2]) {
            out[o] = dst[0];
            out[o + 1] = dst[1];
            out[o + 2] = dst[2];
            break;
          }
        }
      }
    }
  }

  const gz = zlib.gzipSync(out, { level: 9 });
  fs.writeFileSync(cbinGzPath, gz);
  return { rotated: rotateY, upgradedAxials, bakedBytes: gz.length, quantScale };
}
