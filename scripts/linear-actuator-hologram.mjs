import * as THREE from 'three';

/**
 * Procedurally generates a detailed, industrial 3D electric linear actuator model
 * for the 4-Channel Actuator Controller Omnitrix hologram, modeled after a
 * parallel-motor electric linear actuator with:
 *   - Stepped stadium gearbox housing + top limit-switch / electronics junction box
 *   - Parallel cylindrical DC motor with end-bell cap and mounting flange
 *   - Rear mounting clevis lug with through-pin
 *   - Fluted chamfered-square extruded aluminum outer barrel
 *   - Front bolted wiper/seal end-cap block
 *   - Separately rigged moving assembly: telescoping chrome piston rod, jam nut,
 *     and forked U-clevis with cross-pin translating smoothly along +X.
 *
 * Returns { staticGeo, movingGeo, stroke: [dx, dy, dz] } in mm units so
 * scripts/optimize-models.mjs can normalize both parts together and bake a
 * single version-2 animated .hbin file.
 */

// Emerald hologram tonal hierarchy (high contrast across dark housing, aluminum tube, chrome rod)
const DARK_HOUSING_RGB = [0.06, 0.31, 0.135];   // Gearbox body, motor shell, junction box, front cap
const HOUSING_STEP_RGB = [0.11, 0.45, 0.205];   // Gearbox lid/ribs, junction lid, motor flange
const FLUTE_RGB = [0.13, 0.52, 0.235];          // Recessed flutes & shadow grooves
const TUBE_ALU_RGB = [0.25, 0.78, 0.39];        // Extruded aluminum outer tube
const HARDWARE_RGB = [0.40, 0.92, 0.54];        // Socket bolts, flanges, wiper ring, collar
const ROD_CHROME_RGB = [0.56, 1.0, 0.70];       // Gleaming moving piston rod & clevis fork

// Key structural axes (mm)
const TUBE_Y = -11;
const MOTOR_Y = 18;
const STROKE_MM = 50;

class MeshBuilder {
  constructor() {
    this.chunks = [];
    this.totalVerts = 0;
  }

  add(geo, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, color = TUBE_ALU_RGB } = {}) {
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

  /** Cylinder aligned along the X axis, spanning xStart -> xStart + len. */
  addCylinderX(rBack, rFront, len, segs, xStart, y, z, opts = {}) {
    const g = new THREE.CylinderGeometry(rFront, rBack, Math.abs(len), segs);
    g.rotateZ(-Math.PI / 2);
    this.add(g, { ...opts, x: xStart + len / 2, y, z });
    g.dispose();
  }

  /** Cylinder aligned along the Z axis, spanning zStart -> zStart + len. */
  addCylinderZ(rNeg, rPos, len, segs, x, y, zStart, opts = {}) {
    const g = new THREE.CylinderGeometry(rPos, rNeg, Math.abs(len), segs);
    g.rotateX(Math.PI / 2);
    this.add(g, { ...opts, x, y, z: zStart + len / 2 });
    g.dispose();
  }

  /** Cylinder aligned along the Y axis, spanning yStart -> yStart + len. */
  addCylinderY(rTop, rBot, len, segs, x, yStart, z, opts = {}) {
    const g = new THREE.CylinderGeometry(rTop, rBot, Math.abs(len), segs);
    this.add(g, { ...opts, x, y: yStart + len / 2, z });
    g.dispose();
  }

  /**
   * Extrude a 2D shape in the YZ plane along the +X axis (xStart -> xStart + len).
   * Shape coordinates: shapeX maps to -Z, shapeY maps to +Y.
   * For symmetric shapes around Z=0, shapeX is simply Z.
   */
  addExtrudeAlongX(shape, len, xStart, { y = 0, z = 0, bevel = 0, curveSegments = 16, color = TUBE_ALU_RGB } = {}) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.abs(len),
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: bevel > 0 ? 2 : 0,
      curveSegments,
    });
    g.rotateY(Math.PI / 2);
    this.add(g, { x: xStart, y, z, color });
    g.dispose();
  }

  /** Extrude a 2D shape in the XY plane along +Z (zStart -> zStart + len). */
  addExtrudeAlongZ(shape, len, zStart, { x = 0, y = 0, bevel = 0, curveSegments = 16, color = DARK_HOUSING_RGB } = {}) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.abs(len),
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: bevel > 0 ? 2 : 0,
      curveSegments,
    });
    this.add(g, { x, y, z: zStart, color });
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

function makeRoundedRectShape(w, h, r) {
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw, hh);
  const s = new THREE.Shape();
  s.moveTo(-hw + rad, -hh);
  s.lineTo(hw - rad, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  s.lineTo(hw, hh - rad);
  s.quadraticCurveTo(hw, hh, hw - rad, hh);
  s.lineTo(-hw + rad, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  s.lineTo(-hw, -hh + rad);
  s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return s;
}

/**
 * Chamfered-square extruded aluminum barrel cross-section with shallow twin
 * longitudinal flutes along all 4 sides (matching the leftmost actuator in ref 1).
 */
function makeFlutedTubeShape(halfW, chamfer, grooveW, grooveD) {
  const c = chamfer;
  const gw = grooveW / 2;
  const gd = grooveD;
  const s = new THREE.Shape();

  // Start bottom-left after chamfer, trace CCW
  s.moveTo(-halfW + c, -halfW);
  // Bottom face with centered flute
  s.lineTo(-gw, -halfW);
  s.lineTo(-gw + 0.5, -halfW + gd);
  s.lineTo(gw - 0.5, -halfW + gd);
  s.lineTo(gw, -halfW);
  s.lineTo(halfW - c, -halfW);
  // Bottom-right chamfer
  s.lineTo(halfW, -halfW + c);
  // Right face with centered flute
  s.lineTo(halfW, -gw);
  s.lineTo(halfW - gd, -gw + 0.5);
  s.lineTo(halfW - gd, gw - 0.5);
  s.lineTo(halfW, gw);
  s.lineTo(halfW, halfW - c);
  // Top-right chamfer
  s.lineTo(halfW - c, halfW);
  // Top face with centered flute
  s.lineTo(gw, halfW);
  s.lineTo(gw - 0.5, halfW - gd);
  s.lineTo(-gw + 0.5, halfW - gd);
  s.lineTo(-gw, halfW);
  s.lineTo(-halfW + c, halfW);
  // Top-left chamfer
  s.lineTo(-halfW, halfW - c);
  // Left face with centered flute
  s.lineTo(-halfW, gw);
  s.lineTo(-halfW + gd, gw - 0.5);
  s.lineTo(-halfW + gd, -gw + 0.5);
  s.lineTo(-halfW, -gw);
  s.lineTo(-halfW, -halfW + c);
  s.closePath();

  return s;
}

/** Vertical stadium shape spanning two circles at yBot and yTop (for gearbox housing). */
function makeVerticalStadiumShape(yBot, yTop, rBot, rTop) {
  const s = new THREE.Shape();
  // Bottom semicircle (-PI to 0)
  s.absarc(0, yBot, rBot, Math.PI, Math.PI * 2, false);
  // Right tangent up to top semicircle (0 to PI)
  s.absarc(0, yTop, rTop, 0, Math.PI, false);
  s.closePath();
  return s;
}

/** Rounded clevis ear in the XY plane with a circular through-hole. */
function makeClevisEarShape(xBack, xPin, earR, holeR) {
  const s = new THREE.Shape();
  s.moveTo(xBack, -earR);
  s.lineTo(xPin, -earR);
  s.absarc(xPin, 0, earR, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(xBack, earR);
  s.closePath();

  if (holeR > 0) {
    const hole = new THREE.Path();
    hole.absarc(xPin, 0, holeR, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }
  return s;
}

/** Rear clevis ear extending toward -X in XY plane with a through-hole. */
function makeRearClevisEarShape(xFront, xPin, earR, holeR) {
  const s = new THREE.Shape();
  s.moveTo(xFront, earR);
  s.lineTo(xPin, earR);
  s.absarc(xPin, 0, earR, Math.PI / 2, (3 * Math.PI) / 2, false);
  s.lineTo(xFront, -earR);
  s.closePath();

  if (holeR > 0) {
    const hole = new THREE.Path();
    hole.absarc(xPin, 0, holeR, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }
  return s;
}

function addSocketBoltX(b, xHeadStart, y, z, r = 1.65, headLen = 2.0, dir = 1) {
  const x0 = dir > 0 ? xHeadStart : xHeadStart - headLen;
  b.addCylinderX(r, r, headLen, 6, x0, y, z, { color: HARDWARE_RGB });
}

function addSocketBoltY(b, x, yStart, z, r = 1.4, headLen = 1.4) {
  b.addCylinderY(r, r, headLen, 6, x, yStart, z, { color: HARDWARE_RGB });
}

function buildStaticBody() {
  const b = new MeshBuilder();

  // ---------------------------------------------------------------------------
  // 1. Stepped Gearbox Housing (connects parallel upper motor to lower screw)
  // ---------------------------------------------------------------------------
  const gearStadium = makeVerticalStadiumShape(TUBE_Y, MOTOR_Y, 15.2, 16.0);
  b.addExtrudeAlongX(gearStadium, 30, -59, {
    bevel: 1.4,
    curveSegments: 22,
    color: DARK_HOUSING_RGB,
  });

  // Gearbox rear inspection cover (clean stepped back plate)
  const rearCover = makeVerticalStadiumShape(TUBE_Y, MOTOR_Y, 13.0, 13.8);
  b.addExtrudeAlongX(rearCover, 2.4, -62.8, {
    bevel: 0.6,
    curveSegments: 20,
    color: HOUSING_STEP_RGB,
  });

  // Gearbox rear cover perimeter bolts (4 corner bolts)
  for (const [by, bz] of [
    [TUBE_Y - 7.5, -8.5],
    [TUBE_Y - 7.5, 8.5],
    [MOTOR_Y + 8.0, -9.0],
    [MOTOR_Y + 8.0, 9.0],
  ]) {
    addSocketBoltX(b, -63.5, by, bz, 1.5, 1.8, -1);
  }

  // ---------------------------------------------------------------------------
  // 2. Underside Electronics / Limit-Switch Junction Box (sleek profile beneath gearbox)
  // ---------------------------------------------------------------------------
  const jboxBase = makeRoundedRectShape(26.0, 12.0, 2.6);
  b.addExtrudeAlongX(jboxBase, 24.0, -57.5, {
    y: 34.0,
    bevel: 0.7,
    curveSegments: 12,
    color: DARK_HOUSING_RGB,
  });

  // Raised gasketed cover plate of junction box
  const jboxLid = makeRoundedRectShape(25.0, 3.2, 2.2);
  b.addExtrudeAlongX(jboxLid, 23.0, -57.0, {
    y: 41.6,
    bevel: 0.6,
    curveSegments: 12,
    color: HOUSING_STEP_RGB,
  });

  // 4 corner lid screws
  for (const dx of [-54.0, -37.0]) {
    for (const dz of [-9.5, 9.5]) {
      addSocketBoltY(b, dx, 43.5, dz, 1.25, 1.1);
    }
  }

  // Cable gland / circular connector boss exiting rear of junction box
  b.addCylinderX(3.5, 3.5, 4.2, 14, -62.0, 35.0, 0, { color: HARDWARE_RGB });
  b.addCylinderX(2.6, 2.6, 3.2, 12, -65.2, 35.0, 0, { color: HOUSING_STEP_RGB });

  // ---------------------------------------------------------------------------
  // 3. Rear Mounting Clevis / Trunnion Ear (along tube axis, rear of gearbox)
  // ---------------------------------------------------------------------------
  b.addCylinderX(8.6, 9.4, 4.5, 18, -67.2, TUBE_Y, 0, { color: HOUSING_STEP_RGB });

  const rearEar = makeRearClevisEarShape(-65.5, -75.0, 7.6, 3.6);
  // Single sturdy rear mounting eye with pin bushing
  b.addExtrudeAlongZ(rearEar, 11.2, -5.6, {
    y: TUBE_Y,
    bevel: 0.5,
    curveSegments: 18,
    color: HARDWARE_RGB,
  });
  // Subtle machined inner bushing sleeve protruding slightly on both sides
  b.addCylinderZ(4.5, 4.5, 13.6, 16, -75.0, TUBE_Y, -6.8, { color: ROD_CHROME_RGB });

  // ---------------------------------------------------------------------------
  // 4. Parallel Cylindrical DC Motor (upper axis, extending forward alongside tube)
  // ---------------------------------------------------------------------------
  // Mounting collar flange between gearbox and motor barrel
  b.addCylinderX(15.2, 14.8, 4.5, 24, -28.0, MOTOR_Y, 0, { color: HOUSING_STEP_RGB });
  for (const ang of [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]) {
    addSocketBoltX(
      b,
      -23.5,
      MOTOR_Y + Math.sin(ang) * 12.6,
      Math.cos(ang) * 12.6,
      1.35,
      1.8,
      1
    );
  }

  // Main cylindrical motor body (sleek parallel DC motor barrel)
  b.addCylinderX(13.6, 13.6, 48.0, 28, -23.5, MOTOR_Y, 0, { color: DARK_HOUSING_RGB });
  // Subtle circumferential seam band near front end-bell
  b.addCylinderX(14.1, 14.1, 2.4, 28, 19.5, MOTOR_Y, 0, { color: HOUSING_STEP_RGB });
  // Beveled front end-bell cap
  b.addCylinderX(13.6, 12.2, 3.2, 28, 24.5, MOTOR_Y, 0, { color: DARK_HOUSING_RGB });
  b.addCylinderX(12.2, 10.6, 1.6, 28, 27.7, MOTOR_Y, 0, { color: HOUSING_STEP_RGB });
  // Center bearing cap boss on motor nose
  b.addCylinderX(4.8, 4.4, 1.8, 18, 29.3, MOTOR_Y, 0, { color: HARDWARE_RGB });

  // ---------------------------------------------------------------------------
  // 5. Extruded Fluted Square Aluminum Outer Tube (lower axis)
  // ---------------------------------------------------------------------------
  // Rear square adapter flange bolted to gearbox front face
  const rearFlange = makeRoundedRectShape(28.5, 28.5, 3.2);
  b.addExtrudeAlongX(rearFlange, 5.2, -28.2, {
    y: TUBE_Y,
    bevel: 0.6,
    curveSegments: 12,
    color: HOUSING_STEP_RGB,
  });
  for (const dy of [-10.2, 10.2]) {
    for (const dz of [-10.2, 10.2]) {
      addSocketBoltX(b, -23.0, TUBE_Y + dy, dz, 1.55, 2.0, 1);
    }
  }

  // Main extruded aluminum barrel (chamfered square with 4 longitudinal flutes)
  const tubeShape = makeFlutedTubeShape(12.4, 2.4, 6.2, 1.35);
  b.addExtrudeAlongX(tubeShape, 84.0, -23.0, {
    y: TUBE_Y,
    bevel: 0,
    curveSegments: 8,
    color: TUBE_ALU_RGB,
  });

  // Subtle recessed dark stripe inside each flute for crisp hologram contrast
  for (const [fy, fz, fh, fd] of [
    [TUBE_Y + 11.4, 0, 0.7, 5.0],
    [TUBE_Y - 11.4, 0, 0.7, 5.0],
    [TUBE_Y, 11.4, 5.0, 0.7],
    [TUBE_Y, -11.4, 5.0, 0.7],
  ]) {
    b.addBox(82.0, fh, fd, { x: 19.0, y: fy, z: fz, color: FLUTE_RGB });
  }

  // ---------------------------------------------------------------------------
  // 6. Front Bolted Seal / Wiper End-Cap Block
  // ---------------------------------------------------------------------------
  const frontCap = makeRoundedRectShape(27.6, 27.6, 3.0);
  b.addExtrudeAlongX(frontCap, 8.0, 60.5, {
    y: TUBE_Y,
    bevel: 0.7,
    curveSegments: 12,
    color: DARK_HOUSING_RGB,
  });

  // 4 corner socket-head bolts on front cap face
  for (const dy of [-9.8, 9.8]) {
    for (const dz of [-9.8, 9.8]) {
      addSocketBoltX(b, 69.2, TUBE_Y + dy, dz, 1.65, 2.0, 1);
    }
  }

  // Raised concentric machined wiper seal gland around rod exit
  b.addCylinderX(9.4, 8.8, 3.0, 24, 68.5, TUBE_Y, 0, { color: HARDWARE_RGB });
  b.addCylinderX(7.4, 7.2, 2.0, 24, 71.5, TUBE_Y, 0, { color: DARK_HOUSING_RGB });

  return b.build();
}

function buildMovingRod() {
  const b = new MeshBuilder();

  // ---------------------------------------------------------------------------
  // 1. Gleaming Chrome Telescoping Piston Rod
  //    Inner end starts at x = +4 mm so even at +50 mm full extension (x = +54 mm)
  //    it remains safely seated inside the x = +61 mm barrel with zero gap.
  // ---------------------------------------------------------------------------
  b.addCylinderX(6.1, 6.1, 78.0, 24, 4.0, TUBE_Y, 0, { color: ROD_CHROME_RGB });

  // Machined threaded neck & hex jam nut at rod-to-clevis junction
  b.addCylinderX(5.2, 5.2, 4.5, 18, 82.0, TUBE_Y, 0, { color: HARDWARE_RGB });
  b.addCylinderX(7.4, 7.4, 4.0, 6, 82.6, TUBE_Y, 0, { color: HARDWARE_RGB });

  // ---------------------------------------------------------------------------
  // 2. Forked U-Clevis End Mount + Removable Cross-Pin (from ref 1 leftmost)
  // ---------------------------------------------------------------------------
  // Base clevis yoke block
  const yokeShape = makeRoundedRectShape(17.6, 15.6, 2.2);
  b.addExtrudeAlongX(yokeShape, 7.5, 86.2, {
    y: TUBE_Y,
    bevel: 0.6,
    curveSegments: 12,
    color: ROD_CHROME_RGB,
  });

  // Two parallel rounded clevis ears with true circular pin bores
  const earShape = makeClevisEarShape(92.0, 103.0, 7.6, 3.8);
  // Front (+Z) and back (-Z) ears separated by a crisp 9.2 mm center U-slot
  b.addExtrudeAlongZ(earShape, 4.2, 4.6, {
    y: TUBE_Y,
    bevel: 0.4,
    curveSegments: 20,
    color: ROD_CHROME_RGB,
  });
  b.addExtrudeAlongZ(earShape, 4.2, -8.8, {
    y: TUBE_Y,
    bevel: 0.4,
    curveSegments: 20,
    color: ROD_CHROME_RGB,
  });

  // Removable cross-pin spanning both ears with machined head & circlip end cap
  b.addCylinderZ(3.65, 3.65, 22.0, 20, 103.0, TUBE_Y, -11.0, { color: HARDWARE_RGB });
  // Pin head flange on +Z side
  b.addCylinderZ(4.8, 4.6, 2.0, 20, 103.0, TUBE_Y, 10.6, { color: ROD_CHROME_RGB });
  // Circlip / retaining washer collar on -Z side
  b.addCylinderZ(4.6, 4.8, 1.8, 20, 103.0, TUBE_Y, -12.4, { color: ROD_CHROME_RGB });

  return b.build();
}

export function buildLinearActuatorHologram() {
  const staticGeo = buildStaticBody();
  const movingGeo = buildMovingRod();

  // Flip 180° around the X axis so the outer tube & extending rod sit on TOP
  // and the parallel DC motor & junction box sit cleanly underneath (preserving
  // positive triangle winding order and keeping +X as the extension axis).
  staticGeo.rotateX(Math.PI);
  movingGeo.rotateX(Math.PI);

  return {
    staticGeo,
    movingGeo,
    stroke: [STROKE_MM, 0, 0],
  };
}
