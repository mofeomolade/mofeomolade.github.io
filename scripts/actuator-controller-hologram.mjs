import * as THREE from 'three';

/**
 * Procedurally generates a compact, single-sided, 100% original 3D PCB model for the
 * 4-Channel Actuator Controller Omnitrix hologram.
 *
 * Layout summary (compact 82 × 60 mm rounded rectangle, corner M3 holes, zero visible traces):
 * - Slim Teensy/Nano-style dev board cutting vertically top-to-bottom, raised on tall female
 *   pin-header sockets (~8.2 mm clearance underneath), oriented with USB facing the bottom edge
 * - Shorter low-profile 2-pin Molex power plug emerging straight out from under the dev board
 *   on the bottom edge (same direction as the dev board USB connector)
 * - Left of dev board (bottom to top): bulk cap -> buck converter + neat passive network ->
 *   CAN transceiver IC -> two neat rows of test points (3 per row)
 * - Right of dev board: completely clear, right motor wing pulled in tight next to the dev board
 * - Outer left & right narrow edges: 2 right-angle side-entry motor connectors per side,
 *   8 square 8-pin flat-lead heatsinked SMD power ICs (2 per connector) each with a uniform
 *   2×5 network of 10 0603 passives, and 2 bulk capacitors between each upper/lower H-bridge pair
 */

const BOARD_W = 82;
const BOARD_H = 60;
const BOARD_T = 1.6;
const CORNER_R = 3.0;

// Emerald hologram palette matching applyPcbComponentShading() in optimize-models.mjs
const SUBSTRATE_RGB = [0.055, 0.30, 0.13];
const DAUGHTER_PCB_RGB = [0.085, 0.40, 0.175];
const PAD_RGB = [0.15, 0.58, 0.26];
const DARK_BODY_RGB = [0.18, 0.66, 0.31];
const METAL_RGB = [0.46, 0.96, 0.60];

function elevationColor(z, maxElev) {
  const elev = z > 0.06 ? z : 0;
  if (elev <= 0.001) return SUBSTRATE_RGB;
  const t = Math.min(1, Math.pow(elev / maxElev, 0.45));
  return [0.24 + t * 0.34, 0.80 + t * 0.20, 0.38 + t * 0.34];
}

class MeshBuilder {
  constructor() {
    this.chunks = [];
    this.totalVerts = 0;
  }

  add(geo, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, color = 'elevation' } = {}) {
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

  addBox(w, d, h, opts = {}) {
    const g = new THREE.BoxGeometry(w, d, h);
    this.add(g, opts);
    g.dispose();
  }

  addBoxAtZ(w, d, h, x, y, zBase, opts = {}) {
    this.addBox(w, d, Math.abs(h), { ...opts, x, y, z: zBase + h / 2 });
  }

  addCylinderZ(rTop, rBot, h, segs, x, y, zBase, opts = {}) {
    const g = new THREE.CylinderGeometry(rTop, rBot, Math.abs(h), segs);
    g.rotateX(Math.PI / 2);
    this.add(g, { ...opts, x, y, z: zBase + h / 2 });
    g.dispose();
  }

  addExtrudeShape(shape, depth, zBase, opts = {}) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.abs(depth),
      bevelEnabled: false,
      curveSegments: opts.curveSegments ?? 16,
    });
    const zStart = depth >= 0 ? zBase : zBase + depth;
    this.add(g, { ...opts, z: zStart });
    g.dispose();
  }

  build() {
    let maxElev = 1;
    for (const chunk of this.chunks) {
      const a = chunk.pos;
      for (let i = 2; i < a.length; i += 3) {
        const z = a[i];
        if (z > 0.06 && z > maxElev) maxElev = z;
      }
    }

    const mergedPos = new Float32Array(this.totalVerts * 3);
    const mergedCol = new Float32Array(this.totalVerts * 3);
    let offset = 0;

    for (const chunk of this.chunks) {
      const a = chunk.pos;
      mergedPos.set(a, offset);
      const colSpec = chunk.color;

      if (Array.isArray(colSpec)) {
        const [r, g, b] = colSpec;
        for (let i = 0; i < a.length; i += 3) {
          mergedCol[offset + i] = r;
          mergedCol[offset + i + 1] = g;
          mergedCol[offset + i + 2] = b;
        }
      } else {
        for (let i = 0; i < a.length; i += 3) {
          const base = elevationColor(a[i + 2], maxElev);
          if (colSpec === 'dark-elev') {
            mergedCol[offset + i] = base[0] * 0.72 + DARK_BODY_RGB[0] * 0.28;
            mergedCol[offset + i + 1] = base[1] * 0.78 + DARK_BODY_RGB[1] * 0.22;
            mergedCol[offset + i + 2] = base[2] * 0.72 + DARK_BODY_RGB[2] * 0.28;
          } else if (colSpec === 'metal-elev') {
            mergedCol[offset + i] = Math.min(1, base[0] * 0.65 + METAL_RGB[0] * 0.42);
            mergedCol[offset + i + 1] = Math.min(1, base[1] * 0.70 + METAL_RGB[1] * 0.35);
            mergedCol[offset + i + 2] = Math.min(1, base[2] * 0.65 + METAL_RGB[2] * 0.42);
          } else {
            mergedCol[offset + i] = base[0];
            mergedCol[offset + i + 1] = base[1];
            mergedCol[offset + i + 2] = base[2];
          }
        }
      }

      offset += a.length;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(mergedCol, 3));
    return geometry;
  }
}

/* ===========================
 * Component Builders
 * =========================== */

function addRoundedCornerBoard(mb) {
  const hw = BOARD_W / 2;
  const hh = BOARD_H / 2;
  const r = CORNER_R;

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

  // 4 M3 corner mounting holes cleanly tucked in the corners
  const mountPts = [
    [-hw + 4.0, hh - 4.0],
    [hw - 4.0, hh - 4.0],
    [-hw + 4.0, -hh + 4.0],
    [hw - 4.0, -hh + 4.0],
  ];
  for (const [mx, my] of mountPts) {
    const hole = new THREE.Path();
    hole.absarc(mx, my, 1.5, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  mb.addExtrudeShape(shape, BOARD_T, -BOARD_T, { color: SUBSTRATE_RGB, curveSegments: 16 });

  for (const [mx, my] of mountPts) {
    const ring = new THREE.Shape();
    ring.absarc(0, 0, 2.45, 0, Math.PI * 2, false);
    const inner = new THREE.Path();
    inner.absarc(0, 0, 1.52, 0, Math.PI * 2, true);
    ring.holes.push(inner);
    mb.addExtrudeShape(ring, 0.08, 0.0, { x: mx, y: my, color: PAD_RGB, curveSegments: 16 });
  }
}

function addSmdPassive(mb, x, y, len, wid, h, { rz = 0, zBase = 0 } = {}) {
  const capW = Math.min(len * 0.25, 0.46);
  const bodyL = len - capW * 1.9;
  const cos = Math.cos(rz);
  const sin = Math.sin(rz);

  mb.addBoxAtZ(bodyL, wid * 0.94, h * 0.92, x, y, zBase + 0.04, { rz, color: 'dark-elev' });
  const off = (len - capW) / 2;
  mb.addBoxAtZ(capW, wid, h, x - cos * off, y - sin * off, zBase, { rz, color: 'metal-elev' });
  mb.addBoxAtZ(capW, wid, h, x + cos * off, y + sin * off, zBase, { rz, color: 'metal-elev' });
}

function add0603(mb, x, y, rz = 0, zBase = 0) {
  addSmdPassive(mb, x, y, 1.4, 0.78, 0.46, { rz, zBase });
}

/**
 * Keystone 5000-series style through-hole oscilloscope test-point clip:
 * plated through-hole pad + insulated cylindrical bead collar + raised wire clip loop.
 */
function addThroughHoleTestClip(mb, cx, cy, { rz = 0 } = {}) {
  const cos = Math.cos(rz);
  const sin = Math.sin(rz);
  const toWorld = (lx, ly) => [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos];

  // Plated through-hole pad on PCB surface + short bottom solder pin stub
  mb.addCylinderZ(0.95, 0.95, 0.14, 12, cx, cy, 0.0, { color: PAD_RGB });
  mb.addCylinderZ(0.35, 0.35, -0.6, 8, cx, cy, -BOARD_T, { color: 'metal-elev' });

  // Cylindrical insulated bead collar seated on pad
  mb.addCylinderZ(0.88, 0.92, 1.35, 14, cx, cy, 0.12, { color: 'dark-elev' });

  // Raised metallic U-loop clip eye rising cleanly from the bead
  const wireT = 0.36;
  const halfW = 0.72;
  const loopBaseZ = 1.42;
  const loopH = 2.1;

  for (const sgn of [-1, 1]) {
    const [ux, uy] = toWorld(sgn * halfW, 0);
    mb.addBoxAtZ(wireT, wireT, loopH, ux, uy, loopBaseZ, { rz, color: 'metal-elev' });
  }
  // Top rounded/flat bridge completing the probe hook loop
  mb.addBoxAtZ(halfW * 2 + wireT, wireT, wireT, cx, cy, loopBaseZ + loopH - wireT * 0.35, {
    rz,
    color: 'metal-elev',
  });
}

/**
 * Right-angle side-entry shrouded motor connector (6-pin JST/Molex).
 */
function addSideEntryConnector(mb, cx, cy, { pins = 6, pitch = 1.8, depth = 7.2, height = 5.6, rz = 0 } = {}) {
  const width = (pins - 1) * pitch + 3.8;
  const wall = 0.75;
  const cos = Math.cos(rz);
  const sin = Math.sin(rz);
  const toWorld = (lx, ly) => [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos];

  mb.addBoxAtZ(width, depth, wall, cx, cy, 0.0, { rz, color: 'dark-elev' });
  mb.addBoxAtZ(width, depth, wall, cx, cy, height - wall, { rz, color: 'dark-elev' });

  const [bx, by] = toWorld(0, -depth / 2 + wall / 2);
  mb.addBoxAtZ(width, wall, height - wall * 2, bx, by, wall, { rz, color: 'dark-elev' });

  for (const sgn of [-1, 1]) {
    const [sx, sy] = toWorld(sgn * (width / 2 - wall / 2), 0);
    mb.addBoxAtZ(wall, depth, height - wall * 2, sx, sy, wall, { rz, color: 'dark-elev' });

    const [ex, ey] = toWorld(sgn * (width / 2 + 0.42), -depth * 0.12);
    mb.addBoxAtZ(0.9, 1.8, 0.38, ex, ey, 0.0, { rz, color: 'metal-elev' });
  }

  for (const sgn of [-1, 1]) {
    const [rx, ry] = toWorld(sgn * (width * 0.24), depth * 0.14);
    mb.addBoxAtZ(0.85, depth * 0.55, 0.38, rx, ry, height, { rz, color: 'elevation' });
  }

  const halfSpan = ((pins - 1) * pitch) / 2;
  for (let i = 0; i < pins; i++) {
    const lx = -halfSpan + i * pitch;
    const [px, py] = toWorld(lx, depth * 0.08);
    mb.addBoxAtZ(0.42, depth * 0.72, 0.42, px, py, height * 0.44, { rz, color: 'metal-elev' });

    const [dx, dy] = toWorld(lx, -depth / 2 - 0.28);
    mb.addBoxAtZ(0.42, 0.42, height * 0.46, dx, dy, 0.12, { rz, color: 'metal-elev' });
    const [fx, fy] = toWorld(lx, -depth / 2 - 0.75);
    mb.addBoxAtZ(0.44, 1.1, 0.22, fx, fy, 0.02, { rz, color: 'metal-elev' });
  }
}

/**
 * Low-profile, shorter 2-pin Molex-style right-angle power plug tucked cleanly
 * inside the tunnel under the raised dev board and emerging off the bottom edge (-Y).
 */
function addLowProfileMolex2Pin(mb, cx, cy, { rz = Math.PI } = {}) {
  const pitch = 3.8;
  const width = 8.4;
  const depth = 9.6;
  const height = 5.2;
  const wall = 0.72;
  const cos = Math.cos(rz);
  const sin = Math.sin(rz);
  const toWorld = (lx, ly) => [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos];

  const [rx, ry] = toWorld(0, -depth * 0.22);
  mb.addBoxAtZ(width, depth * 0.56, height, rx, ry, 0.0, { rz, color: 'dark-elev' });

  const [fcx, fcy] = toWorld(0, depth * 0.28);
  mb.addBoxAtZ(width, depth * 0.44, wall, fcx, fcy, 0.0, { rz, color: 'dark-elev' });
  mb.addBoxAtZ(width, depth * 0.44, wall, fcx, fcy, height - wall, { rz, color: 'dark-elev' });
  for (const lx of [-width / 2 + wall / 2, 0, width / 2 - wall / 2]) {
    const [wx, wy] = toWorld(lx, depth * 0.28);
    mb.addBoxAtZ(wall, depth * 0.44, height - wall * 2, wx, wy, wall, { rz, color: 'dark-elev' });
  }

  const [lx, ly] = toWorld(0, depth * 0.08);
  mb.addBoxAtZ(2.8, 3.0, 0.72, lx, ly, height, { rz, color: 'elevation' });

  for (const pxOff of [-pitch / 2, pitch / 2]) {
    const [px, py] = toWorld(pxOff, depth * 0.22);
    mb.addBoxAtZ(1.0, depth * 0.54, 1.0, px, py, height * 0.42, { rz, color: 'metal-elev' });
    const [tx, ty] = toWorld(pxOff, -depth / 2 - 0.45);
    mb.addBoxAtZ(1.0, 1.05, 0.28, tx, ty, 0.02, { rz, color: 'metal-elev' });
  }
}

/**
 * Square SMD power half-bridge IC with wide metal heatsink tab on outer side,
 * 8 flat pins coming straight out the inner side, and a uniform 2×5 network of
 * 10 × 0603 passives neatly organized right by the pins.
 */
function addPowerDriverWithPassives(mb, cx, cy, mirrorX = 1) {
  const s = mirrorX;
  const bodyW = 6.8;
  const bodyD = 6.8;
  const bodyH = 2.4;

  mb.addBoxAtZ(1.75, 5.6, 0.78, cx - s * (bodyW / 2 + 0.68), cy, 0.0, { color: 'metal-elev' });
  mb.addBoxAtZ(bodyW + 0.3, bodyD + 0.3, 0.09, cx, cy, 0.0, { color: PAD_RGB });

  mb.addBoxAtZ(bodyW, bodyD, bodyH * 0.78, cx, cy, 0.08, { color: 'dark-elev' });
  mb.addBoxAtZ(bodyW - 0.5, bodyD - 0.5, bodyH * 0.26, cx, cy, 0.08 + bodyH * 0.74, {
    color: 'dark-elev',
  });
  mb.addCylinderZ(0.38, 0.38, 0.12, 10, cx + s * 1.9, cy + 1.9, 0.08 + bodyH * 0.96, {
    color: 'metal-elev',
  });

  // 8 flat pins laid flat coming out the inner side
  const pinCount = 8;
  const pinPitch = 0.8;
  const pinLen = 2.15;
  const halfSpan = ((pinCount - 1) * pinPitch) / 2;
  for (let i = 0; i < pinCount; i++) {
    const py = cy - halfSpan + i * pinPitch;
    mb.addBoxAtZ(pinLen, 0.36, 0.24, cx + s * (bodyW / 2 + pinLen / 2 - 0.14), py, 0.02, {
      color: 'metal-elev',
    });
    mb.addBoxAtZ(0.45, 0.38, 0.54, cx + s * (bodyW / 2 + 0.14), py, 0.2, {
      color: 'metal-elev',
    });
  }

  // Uniform 2×5 network of 10 × 0603 passives neatly organized by the pins
  const pinTipX = cx + s * (bodyW / 2 + pinLen);
  const colOffsets = [1.45, 3.3];
  const rowPitch = 1.4;
  for (const dx of colOffsets) {
    for (let row = 0; row < 5; row++) {
      const ry = cy + (row - 2) * rowPitch;
      add0603(mb, pinTipX + s * dx, ry, 0);
    }
  }
}

function addBulkCap(mb, cx, cy, dia = 7.6, height = 8.0) {
  const base = dia + 0.55;
  const c = 1.25;
  const hb = base / 2;

  const plate = new THREE.Shape();
  plate.moveTo(-hb, -hb);
  plate.lineTo(hb, -hb);
  plate.lineTo(hb, hb - c);
  plate.lineTo(hb - c, hb);
  plate.lineTo(-hb + c, hb);
  plate.lineTo(-hb, hb - c);
  plate.closePath();
  mb.addExtrudeShape(plate, 0.68, 0.0, { x: cx, y: cy, color: 'dark-elev' });

  mb.addBoxAtZ(base + 0.9, 1.4, 0.24, cx, cy, 0.02, { color: 'metal-elev' });

  const r = dia / 2;
  mb.addCylinderZ(r, r, height - 0.65, 22, cx, cy, 0.66, { color: 'elevation' });
  mb.addCylinderZ(r * 0.88, r, 0.55, 22, cx, cy, 0.66 + height - 0.65, { color: 'metal-elev' });
  mb.addBoxAtZ(dia * 0.52, 0.34, 0.15, cx, cy, 0.66 + height - 0.12, { color: 'dark-elev' });
  mb.addBoxAtZ(0.34, dia * 0.52, 0.15, cx, cy, 0.66 + height - 0.12, { color: 'dark-elev' });
}

function addShieldedInductor(mb, cx, cy, size = 4.3, height = 2.3) {
  const hs = size / 2;
  const c = 0.58;
  const shape = new THREE.Shape();
  shape.moveTo(-hs + c, -hs);
  shape.lineTo(hs - c, -hs);
  shape.lineTo(hs, -hs + c);
  shape.lineTo(hs, hs - c);
  shape.lineTo(hs - c, hs);
  shape.lineTo(-hs + c, hs);
  shape.lineTo(-hs, hs - c);
  shape.lineTo(-hs, -hs + c);
  shape.closePath();

  mb.addExtrudeShape(shape, height - 0.24, 0.1, { x: cx, y: cy, color: 'dark-elev' });
  mb.addCylinderZ(size * 0.38, size * 0.42, 0.26, 14, cx, cy, height - 0.18, { color: 'elevation' });
  mb.addBoxAtZ(size + 0.48, 1.7, 0.82, cx, cy, 0.0, { color: 'metal-elev' });
}

function addSmdDiode(mb, cx, cy, { rz = 0 } = {}) {
  mb.addBoxAtZ(3.0, 1.7, 1.0, cx, cy, 0.08, { rz, color: 'dark-elev' });
  const cos = Math.cos(rz);
  const sin = Math.sin(rz);
  mb.addBoxAtZ(0.4, 1.6, 0.12, cx + 0.85 * cos, cy + 0.85 * sin, 1.05, { rz, color: 'metal-elev' });
  for (const sgn of [-1, 1]) {
    mb.addBoxAtZ(0.68, 1.0, 0.4, cx + sgn * 1.65 * cos, cy + sgn * 1.65 * sin, 0.02, {
      rz,
      color: 'metal-elev',
    });
  }
}

function addSoic8(mb, cx, cy, { rz = 0, zBase = 0 } = {}) {
  const l = 4.8;
  const w = 3.8;
  const h = 1.35;
  mb.addBoxAtZ(l, w, h, cx, cy, zBase + 0.12, { rz, color: 'dark-elev' });
  const cos = Math.cos(rz);
  const sin = Math.sin(rz);
  const pitch = 1.27;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const lx = (i - 1.5) * pitch;
      const ly = side * (w / 2 + 0.5);
      mb.addBoxAtZ(0.4, 1.05, 0.2, cx + lx * cos - ly * sin, cy + lx * sin + ly * cos, zBase + 0.04, {
        rz,
        color: 'metal-elev',
      });
      const lyK = side * (w / 2 + 0.18);
      mb.addBoxAtZ(0.38, 0.26, 0.6, cx + lx * cos - lyK * sin, cy + lx * sin + lyK * cos, zBase + 0.14, {
        rz,
        color: 'metal-elev',
      });
    }
  }
}

/**
 * Slim Teensy/Nano-style development board cutting vertically top-to-bottom,
 * elevated high (~8.2 mm) on tall dual-row female header sockets.
 * Oriented with its USB connector at the BOTTOM edge (-Y), facing the same way
 * as the shorter 2-pin power plug coming out from underneath it!
 */
function addRaisedSlimDevBoard(mb, cx, cy) {
  const w = 17.8;
  const len = 58.2;
  const femaleH = 6.2;
  const pinGap = 1.1;
  const maleSpacerH = 0.9;
  const subZ = femaleH + pinGap + maleSpacerH; // 8.2 mm clearance underneath
  const subT = 1.4;
  const topZ = subZ + subT;

  const pinCount = 22;
  const pinPitch = 2.54;
  const pinSpan = (pinCount - 1) * pinPitch;
  const headerXOff = w / 2 - 1.35;

  for (const sgn of [-1, 1]) {
    const hx = cx + sgn * headerXOff;
    mb.addBoxAtZ(2.4, pinSpan + 2.4, femaleH, hx, cy, 0.0, { color: 'dark-elev' });
    mb.addBoxAtZ(2.5, pinSpan + 2.5, 0.35, hx, cy, femaleH - 0.35, { color: 'dark-elev' });
    mb.addBoxAtZ(2.35, pinSpan + 2.2, maleSpacerH, hx, cy, femaleH + pinGap, { color: 'dark-elev' });

    for (let i = 0; i < pinCount; i++) {
      const py = cy - pinSpan / 2 + i * pinPitch;
      mb.addBoxAtZ(0.62, 0.62, pinGap + 0.35, hx, py, femaleH - 0.15, { color: 'metal-elev' });
      mb.addCylinderZ(0.42, 0.7, 0.6, 8, hx, py, topZ, { color: 'metal-elev' });
    }
  }

  // Raised slim daughterboard PCB
  const hw = w / 2;
  const hl = len / 2;
  const r = 1.0;
  const subShape = new THREE.Shape();
  subShape.moveTo(-hw + r, -hl);
  subShape.lineTo(hw - r, -hl);
  subShape.quadraticCurveTo(hw, -hl, hw, -hl + r);
  subShape.lineTo(hw, hl - r);
  subShape.quadraticCurveTo(hw, hl, hw - r, hl);
  subShape.lineTo(-hw + r, hl);
  subShape.quadraticCurveTo(-hw, hl, -hw, hl - r);
  subShape.lineTo(-hw, -hl + r);
  subShape.quadraticCurveTo(-hw, -hl, -hw + r, -hl);
  mb.addExtrudeShape(subShape, subT, subZ, { x: cx, y: cy, color: DAUGHTER_PCB_RGB, curveSegments: 8 });

  // Bottom edge (-Y): Micro-USB / USB-C metallic receptacle facing the SAME way as the under-board power plug
  const usbW = 7.6;
  const usbD = 5.4;
  const usbH = 2.5;
  const usbY = cy - hl + usbD / 2 - 0.5;
  mb.addBoxAtZ(usbW, usbD, usbH, cx, usbY, topZ, { color: 'metal-elev' });
  mb.addBoxAtZ(usbW - 1.1, 1.2, usbH - 0.9, cx, usbY - usbD / 2 + 0.35, topZ + 0.45, {
    color: 'dark-elev',
  });

  // Lower half of dev board: bootloader ICs, crystal, tactile reset button & passives
  mb.addBoxAtZ(3.6, 3.6, 0.75, cx - 2.6, cy - 17.2, topZ + 0.04, { color: 'dark-elev' });
  mb.addBoxAtZ(3.0, 3.0, 0.7, cx + 2.8, cy - 16.2, topZ + 0.04, { color: 'dark-elev' });
  mb.addBoxAtZ(3.2, 2.4, 0.65, cx + 2.4, cy - 9.8, topZ + 0.04, { color: 'metal-elev' });
  mb.addBoxAtZ(3.6, 3.6, 0.95, cx - 2.2, cy - 9.8, topZ + 0.04, { color: 'metal-elev' });
  mb.addCylinderZ(1.0, 1.05, 0.75, 12, cx - 2.2, cy - 9.8, topZ + 0.95, { color: 'elevation' });

  // Central square ARM processor IC
  mb.addBoxAtZ(9.8, 9.8, 1.15, cx, cy + 1.2, topZ + 0.05, { color: 'dark-elev' });
  mb.addBoxAtZ(9.2, 9.2, 0.25, cx, cy + 1.2, topZ + 1.15, { color: 'dark-elev' });
  mb.addCylinderZ(0.45, 0.45, 0.14, 10, cx - 3.2, cy + 4.4, topZ + 1.32, { color: 'metal-elev' });

  for (const [px, py] of [
    [-3.6, -13.2],
    [-1.4, -13.2],
    [0.8, -13.2],
    [3.0, -13.2],
    [-3.2, 10.2],
    [0.0, 10.2],
    [3.2, 10.2],
  ]) {
    add0603(mb, cx + px, cy + py, Math.PI / 2, topZ);
  }

  // Top edge (+Y): metallic microSD card slot
  const sdW = 11.4;
  const sdD = 11.6;
  const sdH = 1.8;
  const sdY = cy + hl - sdD / 2 - 1.3;
  mb.addBoxAtZ(sdW, sdD, sdH, cx, sdY, topZ, { color: 'metal-elev' });
  mb.addBoxAtZ(sdW - 2.4, 2.3, 0.24, cx, sdY - 2.1, topZ + sdH - 0.08, { color: 'dark-elev' });
  for (let k = -3; k <= 3; k++) {
    mb.addBoxAtZ(0.62, 1.7, 0.22, cx + k * 1.25, sdY + 1.8, topZ + sdH - 0.05, {
      color: 'dark-elev',
    });
  }
}

/* ===========================
 * Full Board Assembly
 * =========================== */

export function buildActuatorControllerHologram() {
  const mb = new MeshBuilder();

  // 1. Compact 82 × 60 mm rounded-corner rectangular PCB with corner M3 mounting holes
  addRoundedCornerBoard(mb);

  // 2. Left & right narrow edges: 2 side-entry motor connectors per side,
  //    8 square 8-pin flat-lead heatsinked SMD power ICs + uniform 10-part 0603 arrays,
  //    and 2 bulk capacitors between each upper/lower H-bridge pair
  const hw = BOARD_W / 2;
  const connDepth = 7.2;
  const connXs = [-(hw - connDepth / 2 - 0.2), hw - connDepth / 2 - 0.2];
  const pairYCenters = [15.0, -15.0];

  for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
    const mirrorX = sideIdx === 0 ? 1 : -1;
    const connX = connXs[sideIdx];
    const connRz = sideIdx === 0 ? Math.PI / 2 : -Math.PI / 2;

    for (const cy of pairYCenters) {
      addSideEntryConnector(mb, connX, cy, {
        pins: 6,
        pitch: 1.8,
        depth: connDepth,
        height: 5.6,
        rz: connRz,
      });
    }

    // 4 square 8-pin power ICs (2 per connector) + uniform 10-part 0603 arrays
    const icX = -mirrorX * 27.2; // heatsink to ±32.1, 10× 0603 array ends at ±17.6
    const icYs = [19.6, 10.4, -10.4, -19.6];
    for (const iy of icYs) {
      addPowerDriverWithPassives(mb, icX, iy, mirrorX);
    }

    // 2 bulk capacitors cleanly between each upper/lower pair of H-bridges
    addBulkCap(mb, -mirrorX * 29.8, 0.0, 7.6, 8.0);
    addBulkCap(mb, -mirrorX * 21.2, 0.0, 7.6, 8.0);
  }

  // 3. Raised slim dev board tucked cleanly right next to the right motor wing (no extra right-side clutter!)
  const devX = 6.3; // X: [-2.6, +15.2] -> 2.0 mm clean clearance to right bulk cap & 0603 arrays
  addRaisedSlimDevBoard(mb, devX, 0.0);

  // 4. Shorter low-profile 2-pin Molex power plug coming out from under the dev board on the bottom edge (-Y)
  addLowProfileMolex2Pin(mb, devX, -25.8, { rz: Math.PI });

  // 5. Left side of dev board (X: -16.8 .. -3.2), strictly bottom-to-top:
  //    (1) Bulk cap -> (2) Buck converter + neat passive network -> (3) CAN transceiver IC -> (4) 2×3 test points

  // (1) Bulk capacitor at the bottom-left beside the dev board & power entry
  addBulkCap(mb, -9.9, -22.2, 7.8, 8.2);

  // (2) Buck converter IC + shielded inductor + catch diode + neat passive network
  addShieldedInductor(mb, -10.2, -12.0, 4.3, 2.3);
  addSmdDiode(mb, -5.6, -12.0, { rz: Math.PI / 2 });
  addSmdPassive(mb, -14.8, -11.0, 1.9, 1.2, 0.8, { rz: 0 });
  addSmdPassive(mb, -14.8, -13.1, 1.9, 1.2, 0.8, { rz: 0 });
  addSoic8(mb, -10.2, -4.8, { rz: Math.PI / 2 });
  addSmdPassive(mb, -5.6, -3.6, 1.9, 1.2, 0.8, { rz: Math.PI / 2 });
  addSmdPassive(mb, -5.6, -6.0, 1.9, 1.2, 0.8, { rz: Math.PI / 2 });
  for (let k = 0; k < 4; k++) {
    add0603(mb, -13.0 + k * 2.0, 0.6, Math.PI / 2);
  }

  // (3) CAN transceiver IC + 3 neat passives above the buck converter
  addSoic8(mb, -10.4, 9.0, { rz: 0 });
  for (let k = 0; k < 3; k++) {
    add0603(mb, -5.5, 10.6 - k * 1.6, 0);
  }

  // (4) Two neat columns of 3 through-hole oscilloscope test-point clips at the top-left
  for (const tx of [-12.4, -7.6]) {
    for (const ty of [16.4, 20.8, 25.2]) {
      addThroughHoleTestClip(mb, tx, ty, { rz: 0 });
    }
  }

  return mb.build();
}
