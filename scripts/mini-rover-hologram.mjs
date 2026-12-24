import * as THREE from 'three';

/**
 * Procedurally generates a detailed 3D hologram of the 6-wheel UBC Rover Mini Rover,
 * modeled directly from the SolidWorks CAD assembly and hardware prototype photos:
 *   - 2020 aluminum extrusion perimeter chassis frame + flat bottom baseplate
 *   - 6 wide grouser-treaded wheels with recessed hub dishes, bolt circles, and
 *     prominent inward-facing cylindrical brushed DC gearmotors
 *   - Twin-plate lightened rocker-bogie suspension linkages on both sides with
 *     oval weight-reduction cutouts, cylindrical standoffs, and pivot shafts
 *   - Rear vertical mast supporting the wide tapered, lightened differential bar,
 *     center pivot bearing, camera bracket, and dual angled rod-end tie rods
 *   - Front cantilevered circular bracket + 360° spinning LiDAR turret
 *   - Deck-mounted compute/power enclosures, IMU, GNSS modules, and controller PCB
 *
 * Coordinate system (mm):
 *   +X = front (toward LiDAR), -X = rear (toward differential bar)
 *   +Y = up (ground plane at Y = 0)
 *   +Z = right side, -Z = left side (symmetric across Z = 0)
 */

// Emerald hologram tonal hierarchy (matching the Omnitrix visual language)
const FRAME_DARK_RGB = [0.06, 0.31, 0.135];     // Baseplate, wheel dishes, box bodies, T-slots
const CHASSIS_MID_RGB = [0.12, 0.48, 0.215];    // Extrusion rails, gearmotor cans, LiDAR base
const SUSPENSION_RGB = [0.24, 0.76, 0.38];      // Rocker-bogie plates, diff bar, tire rims
const DETAIL_BRIGHT_RGB = [0.38, 0.90, 0.52];   // Grouser treads, LiDAR optics, motor flanges, tie rods
const ACCENT_SPEC_RGB = [0.54, 1.0, 0.68];      // Bearings, rod ends, hub bolts, standoffs

// Core rover dimensions (mm)
const WHEEL_R = 54;          // Tire drum radius (grousers reach 58 mm)
const WHEEL_W = 50;          // Tire width
const WHEEL_Y = 58;          // Axle center height above ground

// Wheel X coordinates (front, middle, rear)
const X_WF = 215;
const X_WM = -25;
const X_WB = -210;

// Suspension pivot coordinates in the XY side plane
const ROCKER_X = -25;
const ROCKER_Y = 178;
const ROCKER_APEX_Y = 214;
const BOGIE_X = -118;
const BOGIE_Y = 128;

// Transverse (Z) layout (symmetric across Z = 0)
const CHASSIS_HALF_X = 170;
const CHASSIS_HALF_Z = 160;
const DECK_BOT_Y = 148;
const DECK_TOP_Y = 154;
const RAIL_SIZE = 20;
const RAIL_TOP_Y = DECK_TOP_Y + RAIL_SIZE; // 174

const ROCKER_Z_IN = 184;
const ROCKER_Z_OUT = 208;
const PLATE_T = 4.2;

const BOGIE_Z_IN = 189;
const BOGIE_Z_OUT = 203;

const WHEEL_CENTER_Z = 244;

// Differential bar geometry
const DIFF_X = -148;
const DIFF_Y = 262;
const DIFF_HALF_Z = 242;

class MeshBuilder {
  constructor() {
    this.chunks = [];
    this.totalVerts = 0;
  }

  add(geo, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, color = SUSPENSION_RGB } = {}) {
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

  addBox(w, h, d, opts = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    this.add(g, opts);
    g.dispose();
  }

  /** Cylinder aligned along Z axis, centered at (x, y, zMid). */
  addCylinderZ(rNeg, rPos, len, segs, x, y, zMid, opts = {}) {
    const g = new THREE.CylinderGeometry(rPos, rNeg, Math.abs(len), segs);
    g.rotateX(Math.PI / 2);
    this.add(g, { ...opts, x, y, z: zMid });
    g.dispose();
  }

  /** Cylinder aligned along Y axis, spanning yStart -> yStart + len. */
  addCylinderY(rTop, rBot, len, segs, x, yStart, z, opts = {}) {
    const g = new THREE.CylinderGeometry(rTop, rBot, Math.abs(len), segs);
    this.add(g, { ...opts, x, y: yStart + len / 2, z });
    g.dispose();
  }

  /** Cylinder connecting arbitrary 3D endpoints pA -> pB. */
  addSegmentCylinder(pA, pB, r, segs, color) {
    const a = new THREE.Vector3(...pA);
    const b = new THREE.Vector3(...pB);
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 1e-3) return;

    const g = new THREE.CylinderGeometry(r, r, len, segs);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize()
    );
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

  /** Extrude a 2D XY shape along Z, centered at zMid with thickness depth. */
  addExtrudeZ(shape, depth, zMid, { x = 0, y = 0, rz = 0, bevel = 0, curveSegments = 14, color = SUSPENSION_RGB } = {}) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.abs(depth),
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: bevel > 0 ? 1 : 0,
      curveSegments,
    });
    g.translate(0, 0, -Math.abs(depth) / 2);
    this.add(g, { x, y, z: zMid, rz, color });
    g.dispose();
  }

  /** Extrude a 2D shape in the XZ plane along +Y (yBot -> yBot + height). */
  addExtrudeY(shape, height, yBot, { x = 0, z = 0, bevel = 0, curveSegments = 16, color = SUSPENSION_RGB } = {}) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.abs(height),
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: bevel > 0 ? 1 : 0,
      curveSegments,
    });
    // Shape (sx, sy) -> X = sx, Z = -sy, extrude depth -> +Y
    g.rotateX(-Math.PI / 2);
    this.add(g, { x, y: yBot, z, color });
    g.dispose();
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

/** Stadium (rounded capsule) 2D shape from (0,0) to (len,0) with rounded ends & optional slot cutouts. */
function makeLinkPlateShape(len, rStart, rEnd, cutouts = []) {
  const s = new THREE.Shape();
  // Tangent angle between end circles of radii rStart and rEnd
  const sinA = Math.max(-0.9, Math.min(0.9, (rStart - rEnd) / Math.max(len, 1)));
  const alpha = Math.asin(sinA);

  // Start circle (0, 0) outer arc from +PI/2 - alpha to 3*PI/2 + alpha (CCW)
  s.absarc(0, 0, rStart, Math.PI / 2 - alpha, (3 * Math.PI) / 2 + alpha, false);
  // End circle (len, 0) outer arc from -PI/2 + alpha to +PI/2 - alpha (CCW)
  s.absarc(len, 0, rEnd, -Math.PI / 2 + alpha, Math.PI / 2 - alpha, false);
  s.closePath();

  for (const cut of cutouts) {
    const hole = new THREE.Path();
    if (cut.type === 'slot') {
      const { x0, x1, r } = cut;
      hole.absarc(x1, 0, r, Math.PI / 2, -Math.PI / 2, true);
      hole.absarc(x0, 0, r, -Math.PI / 2, Math.PI / 2, true);
      hole.closePath();
    } else if (cut.type === 'circle') {
      hole.absarc(cut.cx, cut.cy || 0, cut.r, 0, Math.PI * 2, true);
    }
    s.holes.push(hole);
  }
  return s;
}

/**
 * Adds a twin-plate lightened structural link between 2D points (x0,y0) and (x1,y1)
 * with parallel inner & outer plates at zIn / zOut and cylindrical standoffs between them.
 */
function addTwinLink(b, x0, y0, x1, y1, zIn, zOut, {
  rStart = 18,
  rEnd = 16,
  slotCount = 3,
  standoffFracs = [],
  color = SUSPENSION_RGB,
} = {}) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);

  // Compute evenly spaced weight-reduction oval slots along the bar interior
  const cutouts = [];
  const marginStart = rStart + 14;
  const marginEnd = rEnd + 14;
  const usable = len - marginStart - marginEnd;
  if (slotCount > 0 && usable > 18) {
    const gap = 11;
    const slotSpan = (usable - gap * (slotCount - 1)) / slotCount;
    for (let i = 0; i < slotCount; i++) {
      const sx0 = marginStart + i * (slotSpan + gap);
      const sx1 = sx0 + slotSpan;
      const midFrac = ((sx0 + sx1) * 0.5) / len;
      const localHalfW = rStart + (rEnd - rStart) * midFrac;
      const slotR = Math.max(4.5, Math.min(8.2, localHalfW * 0.44));
      if (sx1 - sx0 > slotR * 2.1) {
        cutouts.push({ type: 'slot', x0: sx0 + slotR, x1: sx1 - slotR, r: slotR });
      } else {
        cutouts.push({ type: 'circle', cx: (sx0 + sx1) * 0.5, r: Math.min(slotR, (sx1 - sx0) * 0.45) });
      }
    }
  }

  const shape = makeLinkPlateShape(len, rStart, rEnd, cutouts);
  b.addExtrudeZ(shape, PLATE_T, zIn, { x: x0, y: y0, rz: angle, curveSegments: 12, color });
  b.addExtrudeZ(shape, PLATE_T, zOut, { x: x0, y: y0, rz: angle, curveSegments: 12, color });

  // Standoff spacer cylinders bridging the inner and outer plates
  const zMid = (zIn + zOut) * 0.5;
  const spanZ = Math.abs(zOut - zIn);
  for (const f of standoffFracs) {
    const sx = x0 + dx * f;
    const sy = y0 + dy * f;
    b.addCylinderZ(4.5, 4.5, spanZ + 2, 10, sx, sy, zMid, { color: ACCENT_SPEC_RGB });
  }
}

/** Builds a detailed grouser-treaded rover wheel + inward-facing cylindrical gearmotor. */
function addWheelAndMotor(b, wx, wy, side, plateZIn, plateZOut) {
  const wz = side * WHEEL_CENTER_Z;
  const innerZ = side * plateZIn;
  const outerZ = side * plateZOut;

  // 1. Main cylindrical tire carcass
  b.addCylinderZ(WHEEL_R, WHEEL_R, WHEEL_W, 24, wx, wy, wz, { color: SUSPENSION_RGB });

  // 2. Recessed outer & inner wheel hub dishes (dark contrast rings)
  const dishR = WHEEL_R - 12;
  const outerFaceZ = wz + side * (WHEEL_W / 2);
  const innerFaceZ = wz - side * (WHEEL_W / 2);
  b.addCylinderZ(dishR, dishR, 3.2, 20, wx, wy, outerFaceZ - side * 0.8, { color: FRAME_DARK_RGB });
  b.addCylinderZ(dishR, dishR, 3.2, 20, wx, wy, innerFaceZ + side * 0.8, { color: FRAME_DARK_RGB });

  // Central pentagonal/hex hub boss + 6 lug bolts on the outer wheel face
  b.addCylinderZ(17, 15, 5.5, 6, wx, wy, outerFaceZ + side * 1.2, { color: DETAIL_BRIGHT_RGB });
  b.addCylinderZ(6.5, 6.5, 6.8, 12, wx, wy, outerFaceZ + side * 2.0, { color: ACCENT_SPEC_RGB });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    b.addCylinderZ(
      2.6,
      2.6,
      4.0,
      6,
      wx + Math.cos(a) * 11.5,
      wy + Math.sin(a) * 11.5,
      outerFaceZ + side * 2.4,
      { color: ACCENT_SPEC_RGB }
    );
  }

  // 3. 18 raised radial grouser tread bars around the wheel circumference
  const grouserCount = 18;
  for (let i = 0; i < grouserCount; i++) {
    const theta = (i / grouserCount) * Math.PI * 2;
    const gx = wx + Math.cos(theta) * (WHEEL_R + 2.2);
    const gy = wy + Math.sin(theta) * (WHEEL_R + 2.2);
    // Slight alternating chevron skew matching the 3D-printed rover wheels
    b.addBox(5.2, 6.2, WHEEL_W * 0.94, {
      x: gx,
      y: gy,
      z: wz,
      rz: theta,
      color: DETAIL_BRIGHT_RGB,
    });
  }

  // 4. Wheel drive axle shaft connecting outer suspension plate to wheel hub
  const axleStartZ = outerZ;
  const axleEndZ = innerFaceZ;
  b.addCylinderZ(11.5, 11.5, Math.abs(axleEndZ - axleStartZ) + 4, 14, wx, wy, (axleStartZ + axleEndZ) * 0.5, {
    color: ACCENT_SPEC_RGB,
  });

  // 5. Circular motor-mount flange disc on the inner suspension plate (very prominent in CAD!)
  b.addCylinderZ(28, 28, 5.0, 20, wx, wy, innerZ - side * 2.5, { color: DETAIL_BRIGHT_RGB });

  // 6. Inward-facing cylindrical brushed DC gearmotor + rear encoder cap
  const motorLen = 70;
  const motorMidZ = innerZ - side * (motorLen / 2 + 4);
  b.addCylinderZ(18.5, 18.5, motorLen, 18, wx, wy, motorMidZ, { color: CHASSIS_MID_RGB });
  // Gearbox collar step near the mounting flange
  b.addCylinderZ(20.2, 20.2, 14, 18, wx, wy, innerZ - side * 12, { color: SUSPENSION_RGB });
  // Rear encoder end-cap boss
  b.addCylinderZ(15.5, 14.5, 8, 16, wx, wy, innerZ - side * (motorLen + 7), { color: FRAME_DARK_RGB });
}

/** Builds a 2020 T-slot aluminum extrusion rail along X or Z with subtle dark center grooves. */
function addExtrusionX(b, len, xMid, yMid, zMid) {
  b.addBox(len, RAIL_SIZE, RAIL_SIZE, { x: xMid, y: yMid, z: zMid, color: CHASSIS_MID_RGB });
  // Recessed dark T-slot grooves on top and outer sides
  b.addBox(len - 2, 2.2, 5.5, { x: xMid, y: yMid + RAIL_SIZE / 2 + 0.2, z: zMid, color: FRAME_DARK_RGB });
  b.addBox(len - 2, 5.5, 2.2, { x: xMid, y: yMid, z: zMid + RAIL_SIZE / 2 + 0.2, color: FRAME_DARK_RGB });
  b.addBox(len - 2, 5.5, 2.2, { x: xMid, y: yMid, z: zMid - RAIL_SIZE / 2 - 0.2, color: FRAME_DARK_RGB });
}

function addExtrusionZ(b, len, xMid, yMid, zMid) {
  b.addBox(RAIL_SIZE, RAIL_SIZE, len, { x: xMid, y: yMid, z: zMid, color: CHASSIS_MID_RGB });
  b.addBox(5.5, 2.2, len - 2, { x: xMid, y: yMid + RAIL_SIZE / 2 + 0.2, z: zMid, color: FRAME_DARK_RGB });
  b.addBox(2.2, 5.5, len - 2, { x: xMid + RAIL_SIZE / 2 + 0.2, y: yMid, z: zMid, color: FRAME_DARK_RGB });
  b.addBox(2.2, 5.5, len - 2, { x: xMid - RAIL_SIZE / 2 - 0.2, y: yMid, z: zMid, color: FRAME_DARK_RGB });
}

/** Builds the wide tapered differential bar with symmetrical oval/triangular truss cutouts. */
function addDifferentialBar(b) {
  // Shape in XZ plane: shapeX = Z (transverse span), shapeY = -X (fore/aft width)
  const tipR = 17;
  const centerHalfW = 36;
  const tipZ = DIFF_HALF_Z - tipR;

  const s = new THREE.Shape();
  s.moveTo(-tipZ, -tipR);
  s.lineTo(0, -centerHalfW);
  s.lineTo(tipZ, -tipR);
  s.absarc(tipZ, 0, tipR, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(0, centerHalfW);
  s.lineTo(-tipZ, tipR);
  s.absarc(-tipZ, 0, tipR, Math.PI / 2, (3 * Math.PI) / 2, false);
  s.closePath();

  // Symmetrical weight-reduction cutouts on both left (-Z) and right (+Z) arms
  for (const side of [-1, 1]) {
    // Outer elongated oval cutout
    const outerSlot = new THREE.Path();
    const a = side * 126;
    const c = side * 184;
    const minX = Math.min(a, c);
    const maxX = Math.max(a, c);
    outerSlot.absarc(maxX, 0, 8.5, Math.PI / 2, -Math.PI / 2, true);
    outerSlot.absarc(minX, 0, 8.5, -Math.PI / 2, Math.PI / 2, true);
    outerSlot.closePath();
    s.holes.push(outerSlot);

    // Mid triangular/trapezoidal truss pocket
    const midHole = new THREE.Path();
    const inner = side * 46;
    const outer = side * 102;
    if (side > 0) {
      midHole.moveTo(inner, -16);
      midHole.lineTo(outer, -9);
      midHole.lineTo(outer, 9);
      midHole.lineTo(inner, 16);
    } else {
      midHole.moveTo(outer, -9);
      midHole.lineTo(inner, -16);
      midHole.lineTo(inner, 16);
      midHole.lineTo(outer, 9);
    }
    midHole.closePath();
    s.holes.push(midHole);
  }

  // Extrude bar vertically; rotateY(+PI/2) aligns shape's long axis along Z!
  const barGeo = new THREE.ExtrudeGeometry(s, {
    depth: 8,
    bevelEnabled: true,
    bevelThickness: 0.9,
    bevelSize: 0.9,
    bevelSegments: 1,
    curveSegments: 16,
  });
  barGeo.rotateX(-Math.PI / 2); // shapeX -> +X, shapeY -> -Z, depth -> +Y
  barGeo.rotateY(Math.PI / 2);  // long span -> Z, width -> X
  b.add(barGeo, { x: DIFF_X, y: DIFF_Y, z: 0, color: SUSPENSION_RGB });
  barGeo.dispose();

  // Central flanged pivot bearing on top of differential bar
  b.addCylinderY(19, 21, 6, 18, DIFF_X, DIFF_Y + 8, 0, { color: DETAIL_BRIGHT_RGB });
  b.addCylinderY(12, 12, 14, 16, DIFF_X, DIFF_Y + 14, 0, { color: ACCENT_SPEC_RGB });
  b.addCylinderY(16, 16, 4, 16, DIFF_X, DIFF_Y - 4, 0, { color: CHASSIS_MID_RGB });

  // Vertical stereo camera / mast mounting bracket on the differential bar (seen in minirover1.jpg)
  const camZ = -76;
  b.addBox(42, 6, 48, { x: DIFF_X, y: DIFF_Y + 11, z: camZ, color: CHASSIS_MID_RGB });
  b.addBox(34, 34, 38, { x: DIFF_X, y: DIFF_Y + 31, z: camZ, color: DETAIL_BRIGHT_RGB });
  b.addBox(22, 24, 24, { x: DIFF_X + 8, y: DIFF_Y + 31, z: camZ, color: FRAME_DARK_RGB });
}

export function buildMiniRoverHologram() {
  const b = new MeshBuilder();

  // ---------------------------------------------------------------------------
  // 1. Main Chassis Baseplate & 2020 Aluminum Extrusion Frame
  // ---------------------------------------------------------------------------
  const chassisLen = CHASSIS_HALF_X * 2; // 340
  const chassisWid = CHASSIS_HALF_Z * 2; // 320
  b.addBox(chassisLen, 6, chassisWid, {
    x: 0,
    y: DECK_BOT_Y + 3,
    z: 0,
    color: FRAME_DARK_RGB,
  });

  // Perimeter 2020 rails
  const railMidY = DECK_TOP_Y + RAIL_SIZE / 2;
  addExtrusionX(b, chassisLen, 0, railMidY, CHASSIS_HALF_Z - RAIL_SIZE / 2);
  addExtrusionX(b, chassisLen, 0, railMidY, -(CHASSIS_HALF_Z - RAIL_SIZE / 2));
  addExtrusionZ(b, chassisWid - RAIL_SIZE * 2, CHASSIS_HALF_X - RAIL_SIZE / 2, railMidY, 0);
  addExtrusionZ(b, chassisWid - RAIL_SIZE * 2, -(CHASSIS_HALF_X - RAIL_SIZE / 2), railMidY, 0);

  // Corner L-brackets on top of frame corners
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.addBox(24, 5, 24, {
        x: sx * (CHASSIS_HALF_X - 12),
        y: RAIL_TOP_Y + 2.5,
        z: sz * (CHASSIS_HALF_Z - 12),
        color: ACCENT_SPEC_RGB,
      });
    }
  }

  // Side rocker-shaft riser extrusion posts + pillow-block bearings
  for (const side of [-1, 1]) {
    const postZ = side * (CHASSIS_HALF_Z - RAIL_SIZE / 2);
    b.addBox(20, 34, 20, { x: ROCKER_X - 24, y: RAIL_TOP_Y + 17, z: postZ, color: CHASSIS_MID_RGB });
    b.addBox(20, 34, 20, { x: ROCKER_X + 24, y: RAIL_TOP_Y + 17, z: postZ, color: CHASSIS_MID_RGB });
    // Horizontal flange bearing block & rocker shaft extending through twin rocker plates
    b.addBox(56, 12, 24, { x: ROCKER_X, y: ROCKER_Y + 22, z: postZ, color: DETAIL_BRIGHT_RGB });
    b.addCylinderZ(12, 12, 66, 16, ROCKER_X, ROCKER_Y, side * 184, { color: ACCENT_SPEC_RGB });
    b.addCylinderZ(20, 20, 10, 16, ROCKER_X, ROCKER_Y, side * (CHASSIS_HALF_Z + 5), { color: DETAIL_BRIGHT_RGB });
  }

  // Rear central vertical mast supporting the differential bar
  const mastH = DIFF_Y - RAIL_TOP_Y - 12;
  b.addBox(22, mastH, 22, { x: DIFF_X, y: RAIL_TOP_Y + mastH / 2, z: 0, color: CHASSIS_MID_RGB });
  // Transverse top cross-bar of mast T-support
  b.addBox(22, 18, 86, { x: DIFF_X, y: DIFF_Y - 15, z: 0, color: CHASSIS_MID_RGB });
  // Vertical mast gusset braces
  b.addBox(16, 22, 64, { x: DIFF_X, y: RAIL_TOP_Y + 11, z: 0, color: DETAIL_BRIGHT_RGB });

  // ---------------------------------------------------------------------------
  // 2. Differential Bar & Dual Angled Tie Rods
  // ---------------------------------------------------------------------------
  addDifferentialBar(b);

  for (const side of [-1, 1]) {
    const tipZ = side * (DIFF_HALF_Z - 17);
    const barPinTop = [DIFF_X, DIFF_Y + 14, tipZ];
    const barJoint = [DIFF_X, DIFF_Y - 12, tipZ];
    const rockerJoint = [ROCKER_X, ROCKER_APEX_Y + 8, side * ((ROCKER_Z_IN + ROCKER_Z_OUT) * 0.5)];

    // Vertical mounting stud + ball rod-end at differential bar tip
    b.addCylinderY(3.8, 3.8, 28, 10, DIFF_X, DIFF_Y - 14, tipZ, { color: ACCENT_SPEC_RGB });
    b.addCylinderZ(8.5, 8.5, 9, 14, barJoint[0], barJoint[1], barJoint[2], { color: ACCENT_SPEC_RGB });

    // Ball rod-end clevis at top of rocker apex
    b.addCylinderZ(8.5, 8.5, 10, 14, rockerJoint[0], rockerJoint[1], rockerJoint[2], { color: ACCENT_SPEC_RGB });

    // Angled steel tie rod connecting differential bar tip to rocker apex
    b.addSegmentCylinder(barJoint, rockerJoint, 4.6, 10, DETAIL_BRIGHT_RGB);
    // Small lock nut above bar tip
    b.addCylinderY(6.0, 6.0, 4.5, 6, barPinTop[0], barPinTop[1] - 6, barPinTop[2], { color: DETAIL_BRIGHT_RGB });
  }

  // ---------------------------------------------------------------------------
  // 3. Rocker-Bogie Twin-Plate Suspension & 6 Wheels + Gearmotors (Left & Right)
  // ---------------------------------------------------------------------------
  for (const side of [-1, 1]) {
    const rZIn = side * ROCKER_Z_IN;
    const rZOut = side * ROCKER_Z_OUT;
    const bZIn = side * BOGIE_Z_IN;
    const bZOut = side * BOGIE_Z_OUT;

    // 3a. Rocker front leg: Rocker pivot -> Front wheel
    addTwinLink(b, ROCKER_X, ROCKER_Y, X_WF, WHEEL_Y, rZIn, rZOut, {
      rStart: 19,
      rEnd: 17,
      slotCount: 4,
      standoffFracs: [0.22, 0.48, 0.74],
      color: SUSPENSION_RGB,
    });

    // 3b. Rocker rear leg: Rocker pivot -> Bogie pivot
    addTwinLink(b, ROCKER_X, ROCKER_Y, BOGIE_X, BOGIE_Y, rZIn, rZOut, {
      rStart: 19,
      rEnd: 16,
      slotCount: 1,
      standoffFracs: [0.5],
      color: SUSPENSION_RGB,
    });

    // 3c. Rocker apex clevis riser tab (connects rocker pivot upward to tie-rod joint)
    const apexShape = makeLinkPlateShape(ROCKER_APEX_Y - ROCKER_Y, 18, 12, [
      { type: 'circle', cx: 18, r: 5 },
    ]);
    b.addExtrudeZ(apexShape, PLATE_T, rZIn, {
      x: ROCKER_X,
      y: ROCKER_Y,
      rz: Math.PI / 2,
      curveSegments: 12,
      color: DETAIL_BRIGHT_RGB,
    });
    b.addExtrudeZ(apexShape, PLATE_T, rZOut, {
      x: ROCKER_X,
      y: ROCKER_Y,
      rz: Math.PI / 2,
      curveSegments: 12,
      color: DETAIL_BRIGHT_RGB,
    });
    // Top cap bridge plate across rocker apex
    b.addBox(24, 5, Math.abs(rZOut - rZIn) + PLATE_T, {
      x: ROCKER_X,
      y: ROCKER_APEX_Y + 2,
      z: side * ((ROCKER_Z_IN + ROCKER_Z_OUT) * 0.5),
      color: DETAIL_BRIGHT_RGB,
    });

    // Bogie pivot pin & collar bridging rocker rear leg and nested bogie apex
    b.addCylinderZ(9.5, 9.5, Math.abs(rZOut - rZIn) + 12, 14, BOGIE_X, BOGIE_Y, side * ((ROCKER_Z_IN + ROCKER_Z_OUT) * 0.5), {
      color: ACCENT_SPEC_RGB,
    });

    // 3d. Bogie forward leg: Bogie pivot -> Middle wheel
    addTwinLink(b, BOGIE_X, BOGIE_Y, X_WM, WHEEL_Y, bZIn, bZOut, {
      rStart: 15.5,
      rEnd: 16.5,
      slotCount: 2,
      standoffFracs: [0.5],
      color: SUSPENSION_RGB,
    });

    // 3e. Bogie rear leg: Bogie pivot -> Rear wheel
    addTwinLink(b, BOGIE_X, BOGIE_Y, X_WB, WHEEL_Y, bZIn, bZOut, {
      rStart: 15.5,
      rEnd: 16.5,
      slotCount: 2,
      standoffFracs: [0.5],
      color: SUSPENSION_RGB,
    });

    // 3f. All 3 wheels + inward cylindrical gearmotors on this side
    addWheelAndMotor(b, X_WF, WHEEL_Y, side, ROCKER_Z_IN, ROCKER_Z_OUT);
    addWheelAndMotor(b, X_WM, WHEEL_Y, side, BOGIE_Z_IN, BOGIE_Z_OUT);
    addWheelAndMotor(b, X_WB, WHEEL_Y, side, BOGIE_Z_IN, BOGIE_Z_OUT);
  }

  // ---------------------------------------------------------------------------
  // 4. Front Cantilevered 360° LiDAR Turret (iconic front silhouette)
  // ---------------------------------------------------------------------------
  // Rounded mounting shelf protruding off front rail
  const lidarPlate = new THREE.Shape();
  lidarPlate.moveTo(-22, -40);
  lidarPlate.lineTo(28, -40);
  lidarPlate.absarc(28, 0, 40, -Math.PI / 2, Math.PI / 2, false);
  lidarPlate.lineTo(-22, 40);
  lidarPlate.closePath();
  b.addExtrudeY(lidarPlate, 6, DECK_BOT_Y + 4, { x: CHASSIS_HALF_X, z: 0, color: DETAIL_BRIGHT_RGB });

  // Stepped cylindrical spinning LiDAR unit centered at (x = 196, z = 0)
  const lidarX = CHASSIS_HALF_X + 26;
  b.addCylinderY(31, 33, 18, 22, lidarX, DECK_BOT_Y + 10, 0, { color: CHASSIS_MID_RGB });
  // Optical window ring (dark recessed band)
  b.addCylinderY(34, 34, 24, 24, lidarX, DECK_BOT_Y + 28, 0, { color: FRAME_DARK_RGB });
  // Top metallic LiDAR cap
  b.addCylinderY(32, 34, 8, 24, lidarX, DECK_BOT_Y + 52, 0, { color: DETAIL_BRIGHT_RGB });
  b.addCylinderY(24, 28, 3, 20, lidarX, DECK_BOT_Y + 60, 0, { color: ACCENT_SPEC_RGB });

  // ---------------------------------------------------------------------------
  // 5. Deck Electronics Enclosures, Compute, IMU, GNSS & Motor Driver Stack
  // ---------------------------------------------------------------------------
  // Right-rear compute enclosure (NVIDIA Jetson box)
  b.addBox(118, 54, 108, { x: -66, y: DECK_TOP_Y + 27, z: 68, color: CHASSIS_MID_RGB });
  b.addBox(112, 4, 102, { x: -66, y: DECK_TOP_Y + 56, z: 68, color: DETAIL_BRIGHT_RGB });

  // Left-rear battery / power enclosure
  b.addBox(102, 42, 78, { x: -72, y: DECK_TOP_Y + 21, z: -92, color: FRAME_DARK_RGB });
  b.addBox(96, 4, 72, { x: -72, y: DECK_TOP_Y + 44, z: -92, color: SUSPENSION_RGB });

  // Center IMU module
  b.addBox(42, 16, 42, { x: 14, y: DECK_TOP_Y + 8, z: 0, color: DETAIL_BRIGHT_RGB });
  b.addBox(26, 4, 26, { x: 14, y: DECK_TOP_Y + 18, z: 0, color: ACCENT_SPEC_RGB });

  // Front-right GNSS receiver box + circular dome antenna puck
  b.addBox(48, 16, 48, { x: 96, y: DECK_TOP_Y + 8, z: 96, color: CHASSIS_MID_RGB });
  b.addCylinderY(16, 18, 10, 16, 96, DECK_TOP_Y + 16, 96, { color: ACCENT_SPEC_RGB });

  // Front-left secondary GNSS / telemetry module
  b.addBox(42, 14, 38, { x: 102, y: DECK_TOP_Y + 7, z: -102, color: CHASSIS_MID_RGB });
  b.addCylinderY(11, 12, 8, 14, 102, DECK_TOP_Y + 14, -102, { color: DETAIL_BRIGHT_RGB });

  // Mid-front custom Nucleo shield / motor driver PCB stack with dual heatsink fins
  b.addBox(74, 6, 86, { x: 86, y: DECK_TOP_Y + 7, z: -8, color: SUSPENSION_RGB });
  for (const hz of [-32, -8, 16]) {
    b.addBox(24, 16, 18, { x: 86, y: DECK_TOP_Y + 18, z: hz, color: DETAIL_BRIGHT_RGB });
  }

  return b.build();
}
