import * as THREE from 'three';

/**
 * High-fidelity procedural 3D hologram of the Fulcrum Air CSR-TWIN / Spacer LineSpider
 * (clamping-mechanism configuration, with fiberglass enclosure ON), incorporating real
 * mechanical details directly from the close-up shop-floor & open-chassis photos:
 *   - Smooth molded fiberglass monocoque enclosure (~69% of length) with flush-raised
 *     "FULCRUM AIR", "15", racing stripes, ">>>" chevrons, swirl logo & "CSR-TWIN"
 *   - Billet-aluminum front corner handle mounts, front bumper bar, & knurled handles
 *   - Deep wide-flared hourglass V-groove cable pulleys with 5-petal star hub caps
 *   - Authentic CNC-machined billet aluminum corner cantilever arms (upper wheels) and
 *     stepped drop-leg arms (lower wheels) sliding cleanly along X in opposing clamping
 *     motion (top +X, bottom -X, zero wheel overlap)
 *   - Under-belly mechanical detail peeking cleanly beneath the enclosure skirt: twin
 *     coiled tension springs, inline linear actuator cylinders, & machined pivot linkages
 *   - Detailed 3-tier open black anodized clamping frame (~31% of length) with raised
 *     upper guard arch, silver MGN linear guide rails + carriage shoes, central CNC
 *     gearbox + twin silver-collared servo motors, transverse clamping actuator rods
 *     feeding both stepped clevis hinges, and sculpted hinged CNC C-clamp arms!
 */

// Emerald hologram tonal hierarchy
const DARK_HARDWARE_RGB = [0.05, 0.25, 0.115];  // Pulley V-grooves, black 3-tier frame, servo bodies, jaw tips
const HULL_SHELL_RGB = [0.115, 0.45, 0.205];    // Smooth molded fiberglass monocoque enclosure
const HULL_STRIPE_RGB = [0.22, 0.72, 0.35];     // Pulley rims, livery stripes, spring coils, actuator housings
const MACHINED_ALU_RGB = [0.40, 0.92, 0.54];    // Billet wheel arms, C-clamps, gearbox, linear rails, collars
const BRAND_GLOW_RGB = [0.62, 1.0, 0.76];       // Crisp glowing FULCRUM AIR, CSR-TWIN, swirl, bolts, piston rods

// True photo proportions (mm): ~31% open clamping gantry : ~69% sleek body & nose
const GANTRY_X = -415;
const CLAMP_PIVOT_Y = 20;
const CLAMP_PIVOT_Z = 232;
const CLAMP_MAX_ANGLE = 0.46; // ~26° decisive symmetric inward C-clamp bite

// Non-overlapping horizontally opposing wheel coordinates along the robot's length (X)
const WHEEL_TRACK_Z = 182;       // Twin-conductor track plane
const WHEEL_CLAMP_TRAVEL_X = 26; // Top wheels push +26 mm forward (+X), bottom wheels push -26 mm back (-X)
const REAR_UP_X_OPEN = -100;     // Open: -100 -> Clamped: -74
const REAR_LO_X_OPEN = 8;        // Open: +8   -> Clamped: -18 (dx: 108 mm open -> 56 mm clamped, zero overlap!)
const FRONT_UP_X_OPEN = 334;     // Open: +334 -> Clamped: +360
const FRONT_LO_X_OPEN = 442;     // Open: +442 -> Clamped: +416 (dx: 108 mm open -> 56 mm clamped, zero overlap!)
const WHEEL_UP_Y = 8;
const WHEEL_LO_Y = -68;          // dy = 76 mm -> clamped center dist = 94.4 mm > 84 mm rim dia!

class MeshBuilder {
  constructor() {
    this.chunks = [];
    this.totalVerts = 0;
  }

  add(geo, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, color = HULL_SHELL_RGB } = {}) {
    const nonIdx = geo.index ? geo.toNonIndexed() : geo.clone();
    if (rx || ry || rz) {
      const m = new THREE.Matrix4();
      m.makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
      nonIdx.applyMatrix4(m);
    }
    if (x || y || z) {
      nonIdx.translate(x, y, z);
    }
    const pos = nonIdx.getAttribute('position').array;
    const copy = new Float32Array(pos.length);
    copy.set(pos);
    this.chunks.push({ pos: copy, color });
    this.totalVerts += copy.length / 3;
    nonIdx.dispose();
  }

  addRawTriangles(flatPositions, color) {
    const copy = new Float32Array(flatPositions);
    this.chunks.push({ pos: copy, color });
    this.totalVerts += copy.length / 3;
  }

  addBox(w, h, d, opts = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    this.add(g, opts);
    g.dispose();
  }

  addCylinderX(rBack, rFront, len, segs, xStart, y, z, opts = {}) {
    const g = new THREE.CylinderGeometry(rFront, rBack, Math.abs(len), segs);
    g.rotateZ(-Math.PI / 2);
    this.add(g, { ...opts, x: xStart + len / 2, y, z });
    g.dispose();
  }

  addCylinderZ(rNeg, rPos, len, segs, x, y, zMid, opts = {}) {
    const g = new THREE.CylinderGeometry(rPos, rNeg, Math.abs(len), segs);
    g.rotateX(Math.PI / 2);
    this.add(g, { ...opts, x, y, z: zMid });
    g.dispose();
  }

  addCylinderY(rTop, rBot, len, segs, x, yStart, z, opts = {}) {
    const g = new THREE.CylinderGeometry(rTop, rBot, Math.abs(len), segs);
    this.add(g, { ...opts, x, y: yStart + len / 2, z });
    g.dispose();
  }

  addSegmentCylinder(pA, pB, r, segs, color) {
    const a = new THREE.Vector3(...pA);
    const b = new THREE.Vector3(...pB);
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 1e-3) return;
    const g = new THREE.CylinderGeometry(r, r, len, segs);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
    const nonIdx = g.index ? g.toNonIndexed() : g.clone();
    nonIdx.applyMatrix4(mat);
    const pos = nonIdx.getAttribute('position').array;
    const copy = new Float32Array(pos.length);
    copy.set(pos);
    this.chunks.push({ pos: copy, color });
    this.totalVerts += copy.length / 3;
    nonIdx.dispose();
    g.dispose();
  }

  addExtrudeZ(shape, depth, zMid, { x = 0, y = 0, bevel = 0, curveSegments = 20, color = HULL_SHELL_RGB } = {}) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.abs(depth),
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: bevel > 0 ? 2 : 0,
      curveSegments,
    });
    g.translate(0, 0, -Math.abs(depth) / 2);
    this.add(g, { x, y, z: zMid, color });
    g.dispose();
  }

  /** Extrude a 2D shape in YZ plane (shapeX -> -Z, shapeY -> +Y) along X, centered at xMid. */
  addExtrudeX(shape, len, xMid, { y = 0, z = 0, bevel = 0, curveSegments = 26, color = MACHINED_ALU_RGB } = {}) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.abs(len),
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: bevel > 0 ? 3 : 0,
      curveSegments,
    });
    g.translate(0, 0, -Math.abs(len) / 2);
    g.rotateY(Math.PI / 2);
    this.add(g, { x: xMid, y, z, color });
    g.dispose();
  }

  addFaceStroke(p0, p1, thickness, depth, normalAxis, color) {
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const dz = p1[2] - p0[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.2) return;
    const mx = (p0[0] + p1[0]) * 0.5;
    const my = (p0[1] + p1[1]) * 0.5;
    const mz = (p0[2] + p1[2]) * 0.5;

    if (normalAxis === 'y') {
      const angY = Math.atan2(-dz, dx);
      this.addBox(len + thickness * 0.34, depth, thickness, { x: mx, y: my, z: mz, ry: angY, color });
    } else {
      const angZ = Math.atan2(dy, dx);
      this.addBox(len + thickness * 0.34, thickness, depth, { x: mx, y: my, z: mz, rz: angZ, color });
    }
  }

  build() {
    const mergedPos = new Float32Array(this.totalVerts * 3);
    const mergedCol = new Float32Array(this.totalVerts * 3);
    let offset = 0;

    for (const chunk of this.chunks) {
      const a = chunk.pos;
      mergedPos.set(a, offset);
      const [r, g, b] = chunk.color;
      for (let i = 0; i < a.length; i += 3) {
        mergedCol[offset + i] = r;
        mergedCol[offset + i + 1] = g;
        mergedCol[offset + i + 2] = b;
      }
      offset += a.length;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(mergedCol, 3));
    return geo;
  }
}

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function evalHullParams(x) {
  const rearFlare = 1 - smoothstep(-132, -52, x);
  const noseTaper = smoothstep(256, 336, x);
  const noseTip = smoothstep(430, 466, x);

  const halfW =
    136 +
    rearFlare * rearFlare * 14 -
    noseTaper * 44 -
    noseTip * noseTip * 26;

  const yTop =
    82 +
    rearFlare * rearFlare * 17 -
    noseTaper * 6 -
    noseTip * noseTip * 16;

  const yBot =
    -22 +
    rearFlare * 46 +
    noseTaper * 6 +
    noseTip * noseTip * 18;

  const maxR = Math.min(halfW * 0.45, (yTop - yBot) * 0.45);
  const rTop = Math.min(maxR, 34 - noseTaper * 8 - rearFlare * 10);
  const rBot = Math.min(maxR, 15 - rearFlare * 4);

  return { halfW, yTop, yBot, rTop, rBot };
}

function sampleSmoothHullRing(x, offset = 0) {
  const { halfW: hw0, yTop: yt0, yBot: yb0, rTop: rt0, rBot: rb0 } = evalHullParams(x);
  const hw = hw0 + offset;
  const yt = yt0 + offset;
  const yb = yb0 - offset;
  const rt = Math.max(2, rt0 + offset);
  const rb = Math.max(2, rb0 + offset);

  const ring = [];
  const segs = 6;

  const blZ = -(hw - rb), blY = yb + rb;
  for (let i = 0; i <= segs; i++) {
    const a = Math.PI + (Math.PI / 2) * (i / segs);
    ring.push([x, blY + Math.sin(a) * rb, blZ + Math.cos(a) * rb]);
  }
  const brZ = hw - rb, brY = yb + rb;
  for (let i = 0; i <= segs; i++) {
    const a = (3 * Math.PI) / 2 + (Math.PI / 2) * (i / segs);
    ring.push([x, brY + Math.sin(a) * rb, brZ + Math.cos(a) * rb]);
  }
  const trZ = hw - rt, trY = yt - rt;
  for (let i = 0; i <= segs; i++) {
    const a = (Math.PI / 2) * (i / segs);
    ring.push([x, trY + Math.sin(a) * rt, trZ + Math.cos(a) * rt]);
  }
  const tlZ = -(hw - rt), tlY = yt - rt;
  for (let i = 0; i <= segs; i++) {
    const a = Math.PI / 2 + (Math.PI / 2) * (i / segs);
    ring.push([x, tlY + Math.sin(a) * rt, tlZ + Math.cos(a) * rt]);
  }

  return ring;
}

function addSmoothMonocoqueHull(b) {
  const xs = [
    -132, -127, -118, -106, -92, -78, -64, -50,
    10, 112, 210, 256,
    268, 280, 292, 304, 316, 328, 340,
    384, 426, 438, 448, 456, 462, 466,
  ];

  const rings = xs.map((x) => sampleSmoothHullRing(x, 0));
  const tris = [];
  const pushTri = (a, c, d) => {
    tris.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
  };

  for (let s = 0; s < rings.length - 1; s++) {
    const r0 = rings[s];
    const r1 = rings[s + 1];
    const n = r0.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      pushTri(r0[i], r0[j], r1[j]);
      pushTri(r0[i], r1[j], r1[i]);
    }
  }

  const rear = rings[0];
  const rP = evalHullParams(xs[0]);
  const rCenter = [xs[0], (rP.yBot + rP.yTop) * 0.5, 0];
  for (let i = 0; i < rear.length; i++) {
    const j = (i + 1) % rear.length;
    pushTri(rCenter, rear[i], rear[j]);
  }

  const front = rings[rings.length - 1];
  const fP = evalHullParams(xs[xs.length - 1]);
  const fCenter = [xs[xs.length - 1] + 2, (fP.yBot + fP.yTop) * 0.5, 0];
  for (let i = 0; i < front.length; i++) {
    const j = (i + 1) % front.length;
    pushTri(fCenter, front[j], front[i]);
  }

  b.addRawTriangles(tris, HULL_SHELL_RGB);
}

const GLYPHS = {
  ' ': { w: 0.60, s: [] },
  F: { w: 0.82, s: [[0.10, 0.0, 0.10, 1.0], [0.10, 0.94, 0.92, 0.94], [0.10, 0.50, 0.78, 0.50]] },
  U: { w: 0.92, s: [[0.10, 0.06, 0.10, 1.0], [0.90, 0.06, 0.90, 1.0], [0.10, 0.06, 0.90, 0.06]] },
  L: { w: 0.78, s: [[0.10, 0.0, 0.10, 1.0], [0.10, 0.06, 0.92, 0.06]] },
  C: { w: 0.88, s: [[0.10, 0.06, 0.10, 0.94], [0.10, 0.94, 0.92, 0.94], [0.10, 0.06, 0.92, 0.06]] },
  R: { w: 0.92, s: [[0.10, 0.0, 0.10, 1.0], [0.10, 0.94, 0.86, 0.94], [0.88, 0.50, 0.88, 0.94], [0.10, 0.50, 0.86, 0.50], [0.46, 0.50, 0.92, 0.0]] },
  M: { w: 1.12, s: [[0.08, 0.0, 0.08, 1.0], [0.92, 0.0, 0.92, 1.0], [0.08, 0.96, 0.50, 0.34], [0.92, 0.96, 0.50, 0.34]] },
  A: { w: 0.96, s: [[0.06, 0.0, 0.50, 0.98], [0.94, 0.0, 0.50, 0.98], [0.24, 0.34, 0.76, 0.34]] },
  I: { w: 0.36, s: [[0.50, 0.0, 0.50, 1.0]] },
  S: { w: 0.88, s: [[0.10, 0.94, 0.90, 0.94], [0.10, 0.52, 0.10, 0.94], [0.10, 0.52, 0.90, 0.52], [0.90, 0.06, 0.90, 0.52], [0.10, 0.06, 0.90, 0.06]] },
  T: { w: 0.88, s: [[0.04, 0.94, 0.96, 0.94], [0.50, 0.0, 0.50, 0.94]] },
  W: { w: 1.16, s: [[0.06, 1.0, 0.24, 0.04], [0.24, 0.04, 0.50, 0.64], [0.50, 0.64, 0.76, 0.04], [0.76, 0.04, 0.94, 1.0]] },
  N: { w: 0.92, s: [[0.10, 0.0, 0.10, 1.0], [0.90, 0.0, 0.90, 1.0], [0.10, 0.95, 0.90, 0.05]] },
  '1': { w: 0.48, s: [[0.56, 0.0, 0.56, 1.0], [0.20, 0.76, 0.56, 0.98]] },
  '5': { w: 0.86, s: [[0.10, 0.94, 0.90, 0.94], [0.10, 0.52, 0.10, 0.94], [0.10, 0.52, 0.88, 0.52], [0.88, 0.06, 0.88, 0.52], [0.10, 0.06, 0.88, 0.06]] },
  '-': { w: 0.56, s: [[0.14, 0.50, 0.86, 0.50]] },
};

function addVectorText(b, text, {
  plane,
  originX,
  originY,
  originZ,
  charW,
  charH,
  strokeW,
  depth = 2.0,
  tracking = 0.24,
  color = BRAND_GLOW_RGB,
}) {
  let cursor = 0;
  for (const ch of text) {
    const glyph = GLYPHS[ch];
    if (!glyph) continue;
    const gw = glyph.w * charW;

    for (const [u0, v0, u1, v1] of glyph.s) {
      const lu0 = cursor + u0 * gw;
      const lv0 = v0 * charH;
      const lu1 = cursor + u1 * gw;
      const lv1 = v1 * charH;

      if (plane === 'top') {
        b.addFaceStroke([originX + lu0, originY, originZ - lv0], [originX + lu1, originY, originZ - lv1], strokeW, depth, 'y', color);
      } else if (plane === 'side+z') {
        b.addFaceStroke([originX + lu0, originY + lv0, originZ], [originX + lu1, originY + lv1, originZ], strokeW, depth, 'z', color);
      } else if (plane === 'side-z') {
        b.addFaceStroke([originX - lu0, originY + lv0, originZ], [originX - lu1, originY + lv1, originZ], strokeW, depth, 'z', color);
      }
    }
    cursor += gw + charW * tracking;
  }
}

function addFulcrumSwirlLogo(b, cx, cy, zFace, side, radius = 15.5) {
  const depth = 2.2;
  const dir = side > 0 ? 1 : -1;

  const makeArc = (rOuter, rInner, aStart, aEnd) => {
    const s = new THREE.Shape();
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const a = aStart + ((aEnd - aStart) * i) / steps;
      const px = Math.cos(a) * rOuter * dir;
      const py = Math.sin(a) * rOuter;
      if (i === 0) s.moveTo(px, py);
      else s.lineTo(px, py);
    }
    for (let i = steps; i >= 0; i--) {
      const a = aStart + ((aEnd - aStart) * i) / steps;
      const taper = 0.30 + 0.70 * (i / steps);
      const rIn = rOuter - (rOuter - rInner) * taper;
      const px = Math.cos(a) * rIn * dir;
      const py = Math.sin(a) * rIn;
      s.lineTo(px, py);
    }
    s.closePath();
    return s;
  };

  b.addExtrudeZ(makeArc(radius, radius * 0.72, 0.25, Math.PI * 1.62), depth, zFace, {
    x: cx, y: cy, curveSegments: 14, color: BRAND_GLOW_RGB,
  });
  b.addExtrudeZ(makeArc(radius * 0.64, radius * 0.36, Math.PI * 0.85, Math.PI * 2.28), depth, zFace, {
    x: cx, y: cy, curveSegments: 14, color: BRAND_GLOW_RGB,
  });
  b.addCylinderZ(radius * 0.22, radius * 0.22, depth + 0.4, 16, cx, cy, zFace, {
    color: BRAND_GLOW_RGB,
  });
}

/**
 * Adds a wide-flared, deeply sculpted hourglass V-groove cable pulley matching Photos 2–4
 * (rOuter = 43 mm, narrow waist rGroove = 21 mm, width = 54 mm) with 5-lobe star hub cap.
 */
function addHourglassPulley(b, wx, wy, wz, side) {
  const rOuter = 43;
  const rRim = 41;
  const rGroove = 21.5;
  const halfW = 27;
  const segs = 32;

  // Thin crisp outer & inner flared rims
  b.addCylinderZ(side > 0 ? rOuter : rRim, side > 0 ? rRim : rOuter, 3.5, segs, wx, wy, wz + side * (halfW - 1.75), { color: HULL_STRIPE_RGB });
  b.addCylinderZ(side > 0 ? rRim : rOuter, side > 0 ? rOuter : rRim, 3.5, segs, wx, wy, wz - side * (halfW - 1.75), { color: HULL_STRIPE_RGB });

  // Steep hourglass V-cone sidewalls sweeping down to narrow cable throat
  b.addCylinderZ(side > 0 ? rGroove : rOuter, side > 0 ? rOuter : rGroove, 19.5, segs, wx, wy, wz + side * 13.5, { color: DARK_HARDWARE_RGB });
  b.addCylinderZ(side > 0 ? rOuter : rGroove, side > 0 ? rGroove : rOuter, 19.5, segs, wx, wy, wz - side * 13.5, { color: DARK_HARDWARE_RGB });
  // Deep narrow cable-seating waist
  b.addCylinderZ(rGroove, rGroove, 8.5, segs, wx, wy, wz, { color: DARK_HARDWARE_RGB });

  // Outer recessed hub dish + bright 5-petal radial spoke pattern (signature Fulcrum Air hubs)
  const capZ = wz + side * (halfW + 0.8);
  b.addCylinderZ(23, 21, 3.2, 24, wx, wy, capZ, { color: DARK_HARDWARE_RGB });
  b.addCylinderZ(7.5, 7.5, 5.0, 16, wx, wy, capZ + side * 0.9, { color: BRAND_GLOW_RGB });
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    b.addBox(15, 3.8, 2.8, {
      x: wx + Math.cos(a) * 11.5,
      y: wy + Math.sin(a) * 11.5,
      z: capZ + side * 1.1,
      rz: a,
      color: MACHINED_ALU_RGB,
    });
  }
}

/**
 * Adds a sleek horizontal coiled tension spring (stacked helical rings along X) matching
 * the twin under-hull tension springs visible in Photos 2–4!
 */
function addCoilSpringX(b, xStart, len, y, z, rOuter = 11.5, coils = 16) {
  // Inner guide shaft inside spring
  b.addCylinderX(4.2, 4.2, len + 10, 10, xStart - 5, y, z, { color: DARK_HARDWARE_RGB });
  // End spring-retainer washers
  b.addCylinderX(rOuter + 1.5, rOuter + 1.5, 4.5, 14, xStart - 2, y, z, { color: MACHINED_ALU_RGB });
  b.addCylinderX(rOuter + 1.5, rOuter + 1.5, 4.5, 14, xStart + len - 2.5, y, z, { color: MACHINED_ALU_RGB });
  // Crisp individual spring coils
  const step = len / coils;
  for (let i = 0; i < coils; i++) {
    b.addCylinderX(rOuter, rOuter, step * 0.48, 14, xStart + i * step + step * 0.25, y, z, {
      color: HULL_STRIPE_RGB,
    });
  }
}

/**
 * Builds all 4 UPPER hourglass pulleys mounted on authentic CNC-machined billet aluminum
 * corner cantilever arms (matching Photos 2, 3, & 4!). Translates FORWARD +26 mm along +X.
 */
function buildUpperWheelAssembly() {
  const b = new MeshBuilder();
  for (const [wx, innerZ] of [[REAR_UP_X_OPEN, 114], [FRONT_UP_X_OPEN, 82]]) {
    for (const side of [-1, 1]) {
      const wz = side * WHEEL_TRACK_Z;
      addHourglassPulley(b, wx, WHEEL_UP_Y, wz, side);

      // Machined square-section billet aluminum cantilever arm extending from chassis to hub!
      const hubFaceZ = wz - side * 27;
      const armStartZ = side * innerZ;
      const armLen = Math.abs(hubFaceZ - armStartZ);
      const armMidZ = (armStartZ + hubFaceZ) * 0.5;
      // Main billet rectangular arm block with chamfered flange & bolt bosses (seen clearly in Photo 2!)
      b.addBox(28, 22, armLen + 4, { x: wx, y: WHEEL_UP_Y, z: armMidZ, color: MACHINED_ALU_RGB });
      // Bolt heads on top face of the billet wheel arm
      b.addCylinderY(3.2, 3.2, 3.0, 8, wx - 7, WHEEL_UP_Y + 11, armMidZ + side * 8, { color: BRAND_GLOW_RGB });
      b.addCylinderY(3.2, 3.2, 3.0, 8, wx + 7, WHEEL_UP_Y + 11, armMidZ + side * 8, { color: BRAND_GLOW_RGB });
      // Cylindrical bearing boss right behind the hourglass pulley
      b.addCylinderZ(17, 17, 10, 18, wx, WHEEL_UP_Y, hubFaceZ - side * 4, { color: DARK_HARDWARE_RGB });
    }
  }
  return b.build();
}

/**
 * Builds all 4 LOWER hourglass pulleys mounted on sleek stepped billet aluminum drop-leg
 * arms tucked cleanly into the under-chassis bogie slide (matching Photos 2 & 3!).
 * Translates BACKWARD -26 mm along -X during clamping.
 */
function buildLowerWheelAssembly() {
  const b = new MeshBuilder();
  for (const [wx, innerZ] of [[REAR_LO_X_OPEN, 114], [FRONT_LO_X_OPEN, 82]]) {
    for (const side of [-1, 1]) {
      const wz = side * WHEEL_TRACK_Z;
      addHourglassPulley(b, wx, WHEEL_LO_Y, wz, side);

      const hubFaceZ = wz - side * 27;
      const legZ = side * (innerZ + 12);
      // Clean stepped machined aluminum drop-leg descending from under-belly slide to lower axle
      b.addBox(24, 42, 18, { x: wx, y: WHEEL_LO_Y + 18, z: legZ, color: MACHINED_ALU_RGB });
      // Clean horizontal billet axle shaft extending from drop-leg elbow into pulley hub
      const axleSpan = Math.abs(hubFaceZ - legZ);
      b.addCylinderZ(11, 11, axleSpan + 8, 18, wx, WHEEL_LO_Y, (legZ + hubFaceZ) * 0.5, { color: MACHINED_ALU_RGB });
      // Bearing collar behind pulley
      b.addCylinderZ(17, 17, 10, 18, wx, WHEEL_LO_Y, hubFaceZ - side * 4, { color: DARK_HARDWARE_RGB });
      // Bolt boss detail on drop-leg shoulder
      b.addCylinderZ(4.0, 4.0, 22, 8, wx, WHEEL_LO_Y + 28, legZ, { color: BRAND_GLOW_RGB });
    }
  }
  return b.build();
}

/**
 * Sculpted CNC-machined crescent C-clamp arm with stepped rectangular clevis hinge block,
 * milled lightening pocket, outer spine rib, and dark rubberized lower clamping hook
 * (matched closely to Photo 1 & Photo 4). Centered at hinge pivot (0, 0, 0).
 */
function buildSingleCClampArm(side) {
  const b = new MeshBuilder();
  const sgn = -side;

  // Main crescent arm body
  const arm = new THREE.Shape();
  arm.moveTo(-24 * sgn, 14);
  arm.lineTo(24 * sgn, 14);
  arm.bezierCurveTo(64 * sgn, 12, 84 * sgn, -16, 84 * sgn, -52);
  arm.bezierCurveTo(84 * sgn, -92, 64 * sgn, -118, 30 * sgn, -120);
  arm.lineTo(4 * sgn, -120);
  arm.lineTo(4 * sgn, -94);
  arm.lineTo(24 * sgn, -94);
  arm.bezierCurveTo(46 * sgn, -94, 54 * sgn, -74, 54 * sgn, -48);
  arm.bezierCurveTo(54 * sgn, -24, 40 * sgn, -10, 16 * sgn, -10);
  arm.lineTo(-24 * sgn, -10);
  arm.closePath();

  b.addExtrudeX(arm, 28, 0, { bevel: 3.0, curveSegments: 28, color: MACHINED_ALU_RGB });

  // Outer raised CNC-milled rib framing the recessed pocket along the crescent curve
  const rib = new THREE.Shape();
  rib.moveTo(10 * sgn, 6);
  rib.bezierCurveTo(52 * sgn, 4, 72 * sgn, -20, 72 * sgn, -52);
  rib.bezierCurveTo(72 * sgn, -84, 54 * sgn, -108, 24 * sgn, -110);
  rib.lineTo(24 * sgn, -100);
  rib.bezierCurveTo(48 * sgn, -98, 62 * sgn, -78, 62 * sgn, -52);
  rib.bezierCurveTo(62 * sgn, -26, 46 * sgn, -6, 10 * sgn, -4);
  rib.closePath();

  b.addExtrudeX(rib, 36, 0, { bevel: 0.9, curveSegments: 22, color: BRAND_GLOW_RGB });

  // Stepped rectangular CNC clevis hinge block (prominent in Photo 1 top-left & bottom-left!)
  b.addBox(38, 28, 36, { x: 0, y: 2, z: side * 4, color: MACHINED_ALU_RGB });
  b.addBox(42, 10, 40, { x: 0, y: 12, z: side * 8, color: BRAND_GLOW_RGB });
  b.addCylinderX(11, 11, 44, 18, -22, 0, 0, { color: BRAND_GLOW_RGB });
  // Elbow pivot boss + transverse actuator clevis ear
  b.addCylinderX(10, 10, 40, 16, -20, -26, side * 66, { color: BRAND_GLOW_RGB });
  b.addCylinderX(7.5, 7.5, 40, 14, -20, 10, side * 26, { color: BRAND_GLOW_RGB });

  // Dark rubberized curved L-hook lower clamping jaw tip pointing upward into throat
  b.addBox(22, 16, 28, { x: 0, y: -106, z: side * 8, color: DARK_HARDWARE_RGB });
  b.addCylinderX(9.5, 9.5, 24, 16, -12, -92, side * 2, { color: DARK_HARDWARE_RGB });
  b.addBox(18, 20, 14, { x: 0, y: -96, z: side * 2, color: DARK_HARDWARE_RGB });
  b.addCylinderX(7.5, 7.5, 36, 16, -18, -106, side * 24, { color: BRAND_GLOW_RGB });

  return b.build();
}

function buildStaticRobot() {
  const b = new MeshBuilder();

  // ---------------------------------------------------------------------------
  // 1. Elongated Smooth Lofted Fiberglass Monocoque Enclosure (kept ON!)
  // ---------------------------------------------------------------------------
  addSmoothMonocoqueHull(b);

  // ---------------------------------------------------------------------------
  // 2. Under-Belly Chassis Structure, Twin Tension Springs & Inline Actuators
  //    (Authentic mechanical details from Photos 2, 3, & 4 peeking cleanly below hull!)
  // ---------------------------------------------------------------------------
  b.addBox(512, 16, 142, { x: 165, y: -28, z: 0, color: DARK_HARDWARE_RGB });

  // Enclosed under-belly bogie slide housings (front & rear wheel bays)
  for (const [upX, loX, boxHalfZ] of [[REAR_UP_X_OPEN, REAR_LO_X_OPEN, 114], [FRONT_UP_X_OPEN, FRONT_LO_X_OPEN, 82]]) {
    const midX = (upX + loX) * 0.5;
    const spanX = Math.abs(loX - upX) + 22;
    b.addBox(spanX, 46, boxHalfZ * 2, { x: midX, y: -42, z: 0, color: DARK_HARDWARE_RGB });
    for (const side of [-1, 1]) {
      b.addBox(spanX - 8, 6, 3, { x: midX, y: WHEEL_LO_Y + 18, z: side * (boxHalfZ + 1), color: MACHINED_ALU_RGB });
    }
  }

  // Twin side-mounted coiled tension springs + silver bellcrank bars & inline actuator cylinders
  // tucked neatly along the lower skirt rail between the rear & front bogies (Photos 3 & 4!)
  for (const side of [-1, 1]) {
    const sz = side * 116;
    // Twin parallel horizontal tension springs along the lower chassis flank
    addCoilSpringX(b, 54, 152, -32, sz, 9.5, 16);
    addCoilSpringX(b, 64, 132, -52, sz - side * 4, 8.5, 14);
    // Machined aluminum tension bellcrank tie-bar & end clevis brackets
    b.addBox(166, 8, 6, { x: 130, y: -42, z: sz + side * 6, color: MACHINED_ALU_RGB });
    b.addBox(16, 30, 14, { x: 46, y: -42, z: sz, color: MACHINED_ALU_RGB });
    b.addBox(16, 30, 14, { x: 214, y: -42, z: sz, color: MACHINED_ALU_RGB });
    // Compact inline linear actuator motors positioned ahead & behind the spring pack (Photo 3!)
    b.addCylinderX(13, 13, 52, 16, 222, -38, sz - side * 10, { color: MACHINED_ALU_RGB });
    b.addCylinderX(11, 11, 44, 14, 228, -54, sz - side * 12, { color: HULL_STRIPE_RGB });
  }

  // ---------------------------------------------------------------------------
  // 3. Front Nose Billet Corner Blocks, Bumper Bar & Knurled Grab Handles (Photo 2 & 4)
  // ---------------------------------------------------------------------------
  // Sleek front aluminum bumper cross-bar under nose
  b.addBox(22, 24, 136, { x: 468, y: 18, z: 0, color: DARK_HARDWARE_RGB });
  b.addBox(14, 14, 152, { x: 472, y: 40, z: 0, color: MACHINED_ALU_RGB });
  for (const side of [-1, 1]) {
    // Seated black longitudinal top grab-rails along narrow nose shoulders
    b.addCylinderX(4.8, 4.8, 126, 16, 320, 79, side * 56, { color: DARK_HARDWARE_RGB });
    b.addCylinderY(4.5, 4.5, 7, 12, 330, 72, side * 56, { color: DARK_HARDWARE_RGB });
    b.addCylinderY(4.5, 4.5, 7, 12, 434, 72, side * 56, { color: DARK_HARDWARE_RGB });

    // Machined silver billet corner mount block + knurled rubberized bumper handle (Photo 2 top-left!)
    b.addBox(22, 24, 22, { x: 474, y: 42, z: side * 66, color: MACHINED_ALU_RGB });
    b.addCylinderX(8.2, 6.8, 66, 18, 482, 42, side * 66, { color: DARK_HARDWARE_RGB });
    b.addCylinderX(9.0, 9.0, 12, 16, 536, 42, side * 66, { color: DARK_HARDWARE_RGB });
  }

  // ---------------------------------------------------------------------------
  // 4. FULCRUM AIR Top-Deck Branding, "15", Stripes & Side "CSR-TWIN" Swirl Logo
  // ---------------------------------------------------------------------------
  const midHullX = 104;
  const topY = 82.5;
  b.addBox(306, 1.2, 88, { x: midHullX, y: topY, z: 0, color: DARK_HARDWARE_RGB });

  addVectorText(b, 'FULCRUM AIR', {
    plane: 'top',
    originX: -14,
    originY: topY + 1.4,
    originZ: 22,
    charW: 15.2,
    charH: 44,
    strokeW: 4.8,
    depth: 2.0,
    tracking: 0.24,
    color: BRAND_GLOW_RGB,
  });

  for (const rx of [-76, -60]) {
    b.addBox(8.0, 1.6, 118, { x: rx, y: topY + 1.4, z: 0, ry: -0.35, color: HULL_STRIPE_RGB });
  }
  addVectorText(b, '15', {
    plane: 'top',
    originX: -118,
    originY: 96.2,
    originZ: 14,
    charW: 12.2,
    charH: 28,
    strokeW: 3.6,
    depth: 1.8,
    tracking: 0.22,
    color: BRAND_GLOW_RGB,
  });

  for (const cx of [220, 236, 252]) {
    b.addFaceStroke([cx - 7, topY + 1.2, 20], [cx + 6, topY + 1.2, 0], 4.0, 1.6, 'y', MACHINED_ALU_RGB);
    b.addFaceStroke([cx - 7, topY + 1.2, -20], [cx + 6, topY + 1.2, 0], 4.0, 1.6, 'y', MACHINED_ALU_RGB);
  }
  b.addBox(44, 1.4, 92, { x: 392, y: 76.6, z: 0, color: DARK_HARDWARE_RGB });
  b.addBox(10, 1.8, 86, { x: 412, y: 76.9, z: 0, color: HULL_STRIPE_RGB });

  for (const side of [-1, 1]) {
    const flankZ = side * 136.3;
    const textZ = side * 137.3;

    b.addBox(246, 38, 1.2, { x: midHullX, y: 20, z: flankZ, color: DARK_HARDWARE_RGB });

    if (side > 0) {
      addFulcrumSwirlLogo(b, 20, 20, textZ, 1, 15.5);
      addVectorText(b, 'CSR-TWIN', {
        plane: 'side+z',
        originX: 48,
        originY: 8,
        originZ: textZ,
        charW: 16.5,
        charH: 24,
        strokeW: 3.8,
        depth: 1.8,
        tracking: 0.25,
        color: BRAND_GLOW_RGB,
      });
    } else {
      addFulcrumSwirlLogo(b, 204, 20, textZ, -1, 15.5);
      addVectorText(b, 'CSR-TWIN', {
        plane: 'side-z',
        originX: 176,
        originY: 8,
        originZ: textZ,
        charW: 16.5,
        charH: 24,
        strokeW: 3.8,
        depth: 1.8,
        tracking: 0.25,
        color: BRAND_GLOW_RGB,
      });
    }

    b.addBox(76, 8.0, 1.4, { x: 12, y: -12, z: flankZ, rz: 0.22, color: HULL_STRIPE_RGB });
  }

  // ---------------------------------------------------------------------------
  // 5. Detailed 3-Tier Open Black Clamping Rail Frame (Photo 1 & Photo 4!)
  //    Lower beam + mid structural beam + raised upper guard rail + MGN linear guide!
  // ---------------------------------------------------------------------------
  const railStartX = GANTRY_X;
  const railEndX = -112;
  const railLen = railEndX - railStartX;
  const railMidX = (railStartX + railEndX) * 0.5;

  for (const side of [-1, 1]) {
    // 1. Lower outer black structural square-tube rail
    b.addBox(railLen, 14, 15, { x: railMidX, y: -16, z: side * 124, color: DARK_HARDWARE_RGB });
    // 2. Middle black structural rail (carries actuator & harness mounts in Photo 1!)
    b.addBox(railLen, 16, 15, { x: railMidX, y: 16, z: side * 102, color: DARK_HARDWARE_RGB });
    // 3. Raised upper open rectangular guard rail arch (distinct black hoop on top in Photo 1 & 4!)
    b.addBox(railLen - 38, 12, 12, { x: railMidX + 4, y: 54, z: side * 94, color: DARK_HARDWARE_RGB });
    b.addBox(12, 42, 12, { x: railStartX + 26, y: 34, z: side * 94, color: DARK_HARDWARE_RGB });
    b.addBox(12, 42, 12, { x: railEndX - 18, y: 34, z: side * 94, color: DARK_HARDWARE_RGB });

    // 4. Shiny silver MGN profile linear guide rail + compact linear bearing carriage shoe (Photo 1!)
    b.addBox(railLen - 22, 8, 7, { x: railMidX, y: 30, z: side * 102, color: MACHINED_ALU_RGB });
    b.addBox(24, 16, 14, { x: GANTRY_X + 48, y: 30, z: side * 102, color: BRAND_GLOW_RGB });

    // Slim vertical end tie-plates linking lower & mid rails at hull and gantry ends
    b.addBox(16, 46, 36, { x: -126, y: 0, z: side * 112, color: DARK_HARDWARE_RGB });
    b.addBox(16, 46, 36, { x: GANTRY_X + 16, y: 0, z: side * 112, color: DARK_HARDWARE_RGB });
  }

  // Rear bulkhead cross-braces + machined hoisting shackle ring tucked under rear hull (Photo 1 right!)
  b.addBox(18, 16, 224, { x: -128, y: 16, z: 0, color: DARK_HARDWARE_RGB });
  b.addBox(16, 13, 248, { x: -128, y: -16, z: 0, color: DARK_HARDWARE_RGB });
  b.addCylinderY(12, 12, 18, 14, -142, 4, 0, { color: MACHINED_ALU_RGB });

  // ---------------------------------------------------------------------------
  // 6. Detailed Transverse Gantry, CNC Gearbox, Twin Servo Motors & Clamp Actuators
  //    (Directly modeled from Photo 1 close-up!)
  // ---------------------------------------------------------------------------
  // Wide twin-bar transverse gantry frame spanning z = -238 .. +238
  b.addBox(22, 22, 476, { x: GANTRY_X, y: CLAMP_PIVOT_Y, z: 0, color: DARK_HARDWARE_RGB });
  b.addBox(14, 14, 464, { x: GANTRY_X - 14, y: CLAMP_PIVOT_Y + 4, z: 0, color: MACHINED_ALU_RGB });
  b.addBox(14, 12, 444, { x: GANTRY_X + 12, y: -14, z: 0, color: DARK_HARDWARE_RGB });

  // Central CNC-machined silver planetary gearbox housing (prominent bright silver block in Photo 1!)
  b.addBox(42, 46, 78, { x: GANTRY_X + 26, y: 10, z: 0, color: MACHINED_ALU_RGB });
  b.addCylinderZ(24, 24, 48, 22, GANTRY_X + 24, 12, 0, { color: BRAND_GLOW_RGB });

  // Twin black boxy servo/drive motors clamped with bright machined aluminum collars (Photo 1 center!)
  b.addBox(48, 34, 44, { x: GANTRY_X + 68, y: 18, z: -26, color: DARK_HARDWARE_RGB });
  b.addBox(10, 40, 50, { x: GANTRY_X + 56, y: 18, z: -26, color: MACHINED_ALU_RGB });
  b.addBox(46, 36, 42, { x: GANTRY_X + 66, y: -6, z: 32, color: DARK_HARDWARE_RGB });
  b.addBox(10, 42, 48, { x: GANTRY_X + 54, y: -6, z: 32, color: MACHINED_ALU_RGB });

  for (const side of [-1, 1]) {
    // Sleek machined silver cylindrical clamping actuator struts running transversely from center gearbox
    // directly up into the clevis pivot ears of BOTH C-clamp arms (clearly visible in Photo 1!)
    b.addSegmentCylinder(
      [GANTRY_X + 22, 14, side * 42],
      [GANTRY_X - 4, CLAMP_PIVOT_Y + 12, side * (CLAMP_PIVOT_Z - 6)],
      9.5,
      16,
      MACHINED_ALU_RGB
    );
    b.addSegmentCylinder(
      [GANTRY_X + 22, 14, side * 42],
      [GANTRY_X + 12, CLAMP_PIVOT_Y + 4, side * 145],
      13.5,
      16,
      HULL_STRIPE_RGB
    );

    // Secondary black rectangular limit-switch / actuator housing bolted inside gantry near each hinge (Photo 1!)
    b.addBox(24, 28, 34, { x: GANTRY_X + 12, y: 4, z: side * 188, color: DARK_HARDWARE_RGB });
    // Sculpted upper machined guide fin / bracket beside each hinge (Photo 1 top-left!)
    b.addBox(18, 38, 12, { x: GANTRY_X + 20, y: 34, z: side * 204, color: MACHINED_ALU_RGB });
    // Stationary outer hinge clevis brackets anchoring each C-clamp arm
    b.addBox(36, 26, 26, { x: GANTRY_X - 2, y: CLAMP_PIVOT_Y + 4, z: side * (CLAMP_PIVOT_Z - 16), color: MACHINED_ALU_RGB });
  }

  return b.build();
}

export function buildLineSpiderHologram() {
  const staticGeo = buildStaticRobot();
  const rightClampGeo = buildSingleCClampArm(1);
  const leftClampGeo = buildSingleCClampArm(-1);
  const upperWheelsGeo = buildUpperWheelAssembly();
  const lowerWheelsGeo = buildLowerWheelAssembly();

  return {
    staticGeo,
    clamps: [
      // 0 & 1: Sculpted C-clamp arms hinging symmetrically inward at the gantry (mode 0 = rotate)
      {
        mode: 0,
        geo: rightClampGeo,
        pivot: [GANTRY_X - 4, CLAMP_PIVOT_Y, CLAMP_PIVOT_Z],
        axis: [1, 0, 0],
        maxAngle: CLAMP_MAX_ANGLE,
      },
      {
        mode: 0,
        geo: leftClampGeo,
        pivot: [GANTRY_X - 4, CLAMP_PIVOT_Y, -CLAMP_PIVOT_Z],
        axis: [-1, 0, 0],
        maxAngle: CLAMP_MAX_ANGLE,
      },
      // 2: All 4 TOP hourglass pulleys + billet cantilever arms extend FORWARD (+X) to clamp!
      {
        mode: 1,
        geo: upperWheelsGeo,
        pivot: [0, 0, 0],
        axis: [1, 0, 0],
        maxAngle: WHEEL_CLAMP_TRAVEL_X,
      },
      // 3: All 4 BOTTOM hourglass pulleys + billet drop-leg arms extend BACK (-X) to clamp!
      {
        mode: 1,
        geo: lowerWheelsGeo,
        pivot: [0, 0, 0],
        axis: [-1, 0, 0],
        maxAngle: WHEEL_CLAMP_TRAVEL_X,
      },
    ],
  };
}
