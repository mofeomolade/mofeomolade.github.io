/**
 * Native Altium Designer `.PcbDoc` (OLE2 / CFB) parser.
 * Parses board outline, nets, tracks, arcs, pads, vias, fills, regions, polygons,
 * and silkscreen text into a compact layer-indexed JSON layout for fast 2D rendering.
 *
 * Automatically classifies GND / large copper pours so they stay hidden by default,
 * while smaller polygons render in draft / low-opacity mode.
 */
import fs from 'node:fs';
import CFB from 'cfb';

// Altium internal units: 10,000 units = 1 mil = 0.0254 mm -> 1 mm = 393700.7874015748 units
const UNITS_TO_MM = 0.0254 / 10000;

// Legacy Altium layer byte -> canonical layer ID, display name, classic Altium color, draw order
const LEGACY_LAYER_MAP = {
  1: { id: 'top', name: 'Top Layer', color: '#ef4444', group: 'copper', order: 50 },
  2: { id: 'mid1', name: 'Mid-Layer 1', color: '#c084fc', group: 'copper', order: 38 },
  3: { id: 'mid2', name: 'Mid-Layer 2', color: '#22c55e', group: 'copper', order: 36 },
  4: { id: 'mid3', name: 'Mid-Layer 3', color: '#22d3ee', group: 'copper', order: 34 },
  5: { id: 'mid4', name: 'Mid-Layer 4', color: '#f472b6', group: 'copper', order: 32 },
  6: { id: 'mid5', name: 'Mid-Layer 5', color: '#a78bfa', group: 'copper', order: 30 },
  7: { id: 'mid6', name: 'Mid-Layer 6', color: '#38bdf8', group: 'copper', order: 28 },
  32: { id: 'bottom', name: 'Bottom Layer', color: '#3b82f6', group: 'copper', order: 20 },
  33: { id: 'top-overlay', name: 'Top Overlay', color: '#facc15', group: 'silk', order: 70 },
  34: { id: 'bottom-overlay', name: 'Bottom Overlay', color: '#a3e635', group: 'silk', order: 18 },
  37: { id: 'top-solder', name: 'Top Solder', color: '#a855f7', group: 'mask', order: 55 },
  38: { id: 'bottom-solder', name: 'Bottom Solder', color: '#8b5cf6', group: 'mask', order: 15 },
  39: { id: 'plane1', name: 'Internal Plane 1', color: '#10b981', group: 'plane', order: 24 },
  40: { id: 'plane2', name: 'Internal Plane 2', color: '#14b8a6', group: 'plane', order: 22 },
  56: { id: 'keepout', name: 'Keep-Out / Outline', color: '#e879f9', group: 'mech', order: 80 },
  57: { id: 'mech1', name: 'Mechanical 1', color: '#e879f9', group: 'mech', order: 78 },
  74: { id: 'multi', name: 'Multi-Layer (THT)', color: '#cbd5e1', group: 'multi', order: 60 },
};

function mapLayerId(layerByte, v7Name = '') {
  if (v7Name) {
    const v = v7Name.toUpperCase();
    if (v === 'TOP' || v === 'TOPLAYER') return 'top';
    if (v === 'BOTTOM' || v === 'BOTTOMLAYER') return 'bottom';
    if (v === 'TOPOVERLAY') return 'top-overlay';
    if (v === 'BOTTOMOVERLAY') return 'bottom-overlay';
    if (v === 'MULTILAYER') return 'multi';
    if (v === 'KEEPOUT' || v === 'KEEPOUTLAYER') return 'keepout';
    if (v === 'MECHANICAL1') return 'mech1';
    const mid = v.match(/^MID(?:LAYER)?(\d+)$/);
    if (mid) return `mid${mid[1]}`;
    const plane = v.match(/^(?:INTERNAL)?PLANE(\d+)$/);
    if (plane) return `plane${plane[1]}`;
  }
  const info = LEGACY_LAYER_MAP[layerByte];
  if (info) return info.id;
  if (layerByte >= 2 && layerByte <= 31) return `mid${layerByte - 1}`;
  if (layerByte >= 39 && layerByte <= 54) return `plane${layerByte - 38}`;
  if (layerByte >= 57 && layerByte <= 72) return `mech${layerByte - 56}`;
  return null;
}

function getLayerMeta(id) {
  for (const m of Object.values(LEGACY_LAYER_MAP)) {
    if (m.id === id) return m;
  }
  const mid = id.match(/^mid(\d+)$/);
  if (mid) return { id, name: `Mid-Layer ${mid[1]}`, color: '#c084fc', group: 'copper', order: 35 - Number(mid[1]) };
  const plane = id.match(/^plane(\d+)$/);
  if (plane) return { id, name: `Internal Plane ${plane[1]}`, color: '#10b981', group: 'plane', order: 25 - Number(plane[1]) };
  const mech = id.match(/^mech(\d+)$/);
  if (mech) return { id, name: `Mechanical ${mech[1]}`, color: '#e879f9', group: 'mech', order: 75 };
  return { id, name: id, color: '#94a3b8', group: 'other', order: 10 };
}

function findStream(cfb, targetPath) {
  const target = targetPath.toLowerCase().replace(/^\/+|\/+$/g, '');
  for (let i = 0; i < cfb.FullPaths.length; i++) {
    const fp = cfb.FullPaths[i].toLowerCase().replace(/^\/+|\/+$/g, '');
    if (fp === target || fp.endsWith(`/${target}`)) {
      const entry = cfb.FileIndex[i];
      if (entry && entry.content) return Buffer.from(entry.content);
    }
  }
  return null;
}

function parsePipeRecord(str) {
  const rec = {};
  for (const part of str.split('|')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim().toUpperCase();
    const val = part.slice(eq + 1);
    rec[key] = val;
  }
  return rec;
}

function parseDimToMm(val) {
  if (!val) return 0;
  const s = String(val).trim().toLowerCase();
  const num = parseFloat(s);
  if (!Number.isFinite(num)) return 0;
  if (s.endsWith('mm')) return num;
  if (s.endsWith('mil')) return num * 0.0254;
  if (s.endsWith('in')) return num * 25.4;
  return num * 0.0254; // default mil in Altium parameter strings
}

/**
 * Read length-prefixed pipe-delimited ASCII records (Board6/Data, Nets6/Data, Polygons6/Data).
 */
function readParamStream(buf) {
  if (!buf || buf.length < 4) return [];
  const records = [];
  let o = 0;
  while (o + 4 <= buf.length) {
    // Some streams prefix with a 2-byte record ID before the 4-byte length
    let len = buf.readUInt32LE(o);
    if ((len === 0 || o + 4 + len > buf.length) && o + 6 <= buf.length) {
      const altLen = buf.readUInt32LE(o + 2);
      if (altLen > 0 && o + 6 + altLen <= buf.length && buf[o + 6] === 0x7c) {
        o += 2;
        len = altLen;
      }
    }
    o += 4;
    if (len === 0 || o + len > buf.length) break;
    let end = o + len;
    while (end > o && buf[end - 1] === 0) end--;
    const text = buf.subarray(o, end).toString('latin1');
    o += len;
    if (text.includes('=')) {
      records.push(parsePipeRecord(text));
    }
  }
  return records;
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

function polygonArea(pts) {
  if (!pts || pts.length < 3) return 0;
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  }
  return Math.abs(a) * 0.5;
}

const GND_NET_RE = /^(a?d?p?s?h?v?_?gnd|gnd\b|vss|earth|chassis|com\b|0v|pgnd|agnd|dgnd|gnd_)/i;

function parseWideStrings(cfb) {
  const buf = findStream(cfb, 'WideStrings6/Data');
  const map = new Map();
  if (!buf || buf.length < 4) return map;
  const recs = readParamStream(buf);
  for (const r of recs) {
    for (const [k, v] of Object.entries(r)) {
      const m = k.match(/^ENCODEDTEXT(\d+)$/i);
      if (m) {
        const codes = v
          .split(',')
          .map((c) => Number(c))
          .filter((c) => Number.isFinite(c) && c > 0);
        map.set(Number(m[1]), String.fromCharCode(...codes));
      }
    }
  }
  return map;
}

function buildSmoothBoardOutline(r) {
  const verts = [];
  for (let i = 0; i < 4096; i++) {
    if (r[`VX${i}`] === undefined) break;
    verts.push({
      x: parseDimToMm(r[`VX${i}`]),
      y: parseDimToMm(r[`VY${i}`]),
      kind: Number(r[`KIND${i}`] ?? 0),
      cx: parseDimToMm(r[`CX${i}`]),
      cy: parseDimToMm(r[`CY${i}`]),
      rad: parseDimToMm(r[`R${i}`]),
      sa: Number(r[`SA${i}`] ?? 0),
      ea: Number(r[`EA${i}`] ?? 0),
    });
  }
  if (verts.length < 3) return [];

  const pts = [];
  const n = verts.length;
  for (let i = 0; i < n; i++) {
    const cur = verts[i];
    const nxt = verts[(i + 1) % n];
    pts.push([r2(cur.x), r2(cur.y)]);

    if (cur.kind === 1 && cur.rad > 0.01) {
      // Interpolate circular arc from cur -> nxt around (cx, cy) with radius rad.
      // Use Altium's exact CCW midpoint from SA..EA so 180° semicircles always bend the right way!
      const a0 = Math.atan2(cur.y - cur.cy, cur.x - cur.cx);
      const a1 = Math.atan2(nxt.y - cur.cy, nxt.x - cur.cx);
      let ccw = a1 - a0;
      while (ccw <= 0) ccw += Math.PI * 2;
      let cw = a0 - a1;
      while (cw <= 0) cw += Math.PI * 2;

      const saDeg = ((cur.sa % 360) + 360) % 360;
      const eaDeg = ((cur.ea % 360) + 360) % 360;
      let altSweep = eaDeg - saDeg;
      if (altSweep <= 0) altSweep += 360;
      const altMidRad = ((saDeg + altSweep * 0.5) * Math.PI) / 180;
      const targetMx = Math.cos(altMidRad);
      const targetMy = Math.sin(altMidRad);

      const ccwMid = a0 + ccw * 0.5;
      const cwMid = a0 - cw * 0.5;
      const dCcw = Math.hypot(Math.cos(ccwMid) - targetMx, Math.sin(ccwMid) - targetMy);
      const dCw = Math.hypot(Math.cos(cwMid) - targetMx, Math.sin(cwMid) - targetMy);

      const delta = dCcw <= dCw ? ccw : -cw;
      const steps = Math.max(4, Math.min(24, Math.ceil(Math.abs(delta) / (Math.PI / 18))));
      for (let s = 1; s < steps; s++) {
        const a = a0 + (delta * s) / steps;
        pts.push([r2(cur.cx + cur.rad * Math.cos(a)), r2(cur.cy + cur.rad * Math.sin(a))]);
      }
    }
  }
  return pts;
}

/**
 * Parse a native Altium `.PcbDoc` file.
 */
export function parsePcbDoc(filePath, { layerNames = {} } = {}) {
  const raw = fs.readFileSync(filePath);
  const cfb = CFB.read(raw, { type: 'buffer' });

  // 1. Nets6 -> netIndex -> name
  const nets = [];
  const netRecs = readParamStream(findStream(cfb, 'Nets6/Data'));
  for (const r of netRecs) {
    nets.push(r.NAME || '');
  }

  // 2. Polygons6 -> polygon metadata (net name, pour kind)
  const polyMeta = [];
  const polyRecs = readParamStream(findStream(cfb, 'Polygons6/Data'));
  for (const r of polyRecs) {
    const netIdx = r.NET !== undefined ? Number(r.NET) : -1;
    const netName = netIdx >= 0 && nets[netIdx] ? nets[netIdx] : (r.NAME || '');
    const pts = [];
    for (let i = 0; i < 4096; i++) {
      if (r[`VX${i}`] === undefined) break;
      pts.push([r2(parseDimToMm(r[`VX${i}`])), r2(parseDimToMm(r[`VY${i}`]))]);
    }
    polyMeta.push({
      name: r.NAME || '',
      netName,
      layer: mapLayerId(0, r.V7_LAYER || r.LAYER || ''),
      pts,
    });
  }

  // 3. Board6 -> exact curved board outline polygon (including arc segments)
  let boardOutline = [];
  const boardRecs = readParamStream(findStream(cfb, 'Board6/Data'));
  for (const r of boardRecs) {
    if (r.VX0 !== undefined && r.VY0 !== undefined) {
      boardOutline = buildSmoothBoardOutline(r);
      if (boardOutline.length >= 3) break;
    }
  }

  // Only keep signal/copper layers + keepout (for outline) + multi (always-on THT)
  const isSignalLayer = (l) =>
    l === 'top' || l === 'bottom' || l.startsWith('mid') || l.startsWith('plane');

  // Containers (overlay/silkscreen completely excluded for a clean layout)
  const tracks = [];    // [layer, x1, y1, x2, y2, width]
  const arcs = [];      // [layer, cx, cy, r, startDeg, endDeg, width]
  const pads = [];      // [layer, x, y, sx, sy, shape, rot, hole, plated]
  const vias = [];      // [x, y, diam, hole]
  const fills = [];     // [layer, x1, y1, x2, y2, rot]
  const regions = [];   // [layer, pts] (only small draft polygons; large GND/pours removed)
  const keepoutTracks = []; // [x1, y1, x2, y2, width]
  const keepoutArcs = [];   // [cx, cy, r, startDeg, endDeg, width]
  const usedSignalLayers = new Set();

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const trackBound = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  for (const [x, y] of boardOutline) trackBound(x, y);

  // 4. Tracks6/Data
  const tracksBuf = findStream(cfb, 'Tracks6/Data');
  if (tracksBuf) {
    let o = 0;
    while (o + 5 <= tracksBuf.length) {
      const objType = tracksBuf[o++];
      const len = tracksBuf.readUInt32LE(o); o += 4;
      if (len === 0 || o + len > tracksBuf.length) break;
      if (objType === 4 && len >= 33) {
        const layerByte = tracksBuf[o];
        const polyIdx = tracksBuf.readInt16LE(o + 9);
        const layer = mapLayerId(layerByte);
        if (layer && polyIdx < 0 && (isSignalLayer(layer) || layer === 'keepout')) {
          const x1 = r2(tracksBuf.readInt32LE(o + 13) * UNITS_TO_MM);
          const y1 = r2(tracksBuf.readInt32LE(o + 17) * UNITS_TO_MM);
          const x2 = r2(tracksBuf.readInt32LE(o + 21) * UNITS_TO_MM);
          const y2 = r2(tracksBuf.readInt32LE(o + 25) * UNITS_TO_MM);
          const w = r2(tracksBuf.readInt32LE(o + 29) * UNITS_TO_MM);
          if (w >= 0 && w < 50) {
            trackBound(x1, y1); trackBound(x2, y2);
            if (layer === 'keepout') {
              keepoutTracks.push([x1, y1, x2, y2, w]);
            } else {
              usedSignalLayers.add(layer);
              tracks.push([layer, x1, y1, x2, y2, w]);
            }
          }
        }
      }
      o += len;
    }
  }

  // 5. Arcs6/Data
  const arcsBuf = findStream(cfb, 'Arcs6/Data');
  if (arcsBuf) {
    let o = 0;
    while (o + 5 <= arcsBuf.length) {
      const objType = arcsBuf[o++];
      const len = arcsBuf.readUInt32LE(o); o += 4;
      if (len === 0 || o + len > arcsBuf.length) break;
      if (objType === 1 && len >= 45) {
        const layer = mapLayerId(arcsBuf[o]);
        if (layer && (isSignalLayer(layer) || layer === 'keepout')) {
          const cx = r2(arcsBuf.readInt32LE(o + 13) * UNITS_TO_MM);
          const cy = r2(arcsBuf.readInt32LE(o + 17) * UNITS_TO_MM);
          const rad = r2(arcsBuf.readInt32LE(o + 21) * UNITS_TO_MM);
          const sa = r2(arcsBuf.readDoubleLE(o + 25));
          const ea = r2(arcsBuf.readDoubleLE(o + 33));
          const w = r2(arcsBuf.readInt32LE(o + 41) * UNITS_TO_MM);
          if (rad > 0 && rad < 500) {
            if (layer === 'keepout') {
              keepoutArcs.push([cx, cy, rad, sa, ea, w]);
            } else {
              usedSignalLayers.add(layer);
              arcs.push([layer, cx, cy, rad, sa, ea, w]);
            }
          }
        }
      }
      o += len;
    }
  }

  // 6. Vias6/Data (always shown as part of Multi-Layer/THT)
  const viasBuf = findStream(cfb, 'Vias6/Data');
  if (viasBuf) {
    let o = 0;
    while (o + 5 <= viasBuf.length) {
      const objType = viasBuf[o++];
      const len = viasBuf.readUInt32LE(o); o += 4;
      if (len === 0 || o + len > viasBuf.length) break;
      if (objType === 3 && len >= 29) {
        const x = r2(viasBuf.readInt32LE(o + 13) * UNITS_TO_MM);
        const y = r2(viasBuf.readInt32LE(o + 17) * UNITS_TO_MM);
        const diam = r2(viasBuf.readInt32LE(o + 21) * UNITS_TO_MM);
        const hole = r2(viasBuf.readInt32LE(o + 25) * UNITS_TO_MM);
        if (diam > 0 && diam < 30) {
          trackBound(x, y);
          vias.push([x, y, diam, hole]);
        }
      }
      o += len;
    }
  }

  // 7. Pads6/Data (signal pads + always-on Multi-Layer THT pads)
  const padsBuf = findStream(cfb, 'Pads6/Data');
  if (padsBuf) {
    let o = 0;
    while (o + 5 <= padsBuf.length) {
      const objType = padsBuf[o++];
      if (objType !== 2) break;
      let mainBuf = null;
      let valid = true;
      for (let sub = 0; sub < 6; sub++) {
        if (o + 4 > padsBuf.length) { valid = false; break; }
        const slen = padsBuf.readUInt32LE(o); o += 4;
        if (o + slen > padsBuf.length) { valid = false; break; }
        if (sub === 4) mainBuf = padsBuf.subarray(o, o + slen);
        o += slen;
      }
      if (!valid || !mainBuf || mainBuf.length < 61) continue;
      const layer = mapLayerId(mainBuf[0]) || 'multi';
      if (!isSignalLayer(layer) && layer !== 'multi') continue;
      const x = r2(mainBuf.readInt32LE(13) * UNITS_TO_MM);
      const y = r2(mainBuf.readInt32LE(17) * UNITS_TO_MM);
      const sx = r2(mainBuf.readInt32LE(21) * UNITS_TO_MM);
      const sy = r2(mainBuf.readInt32LE(25) * UNITS_TO_MM);
      const hole = r2(mainBuf.readInt32LE(45) * UNITS_TO_MM);
      const shape = mainBuf[49] || 1;
      const rot = r2(mainBuf.readDoubleLE(52));
      const plated = mainBuf[60] ? 1 : 0;
      if (sx > 0 && sy > 0 && sx < 100 && sy < 100) {
        if (isSignalLayer(layer)) usedSignalLayers.add(layer);
        trackBound(x, y);
        pads.push([layer, x, y, sx, sy, shape, rot, hole, plated]);
      }
    }
  }

  // 8. Fills6/Data
  const fillsBuf = findStream(cfb, 'Fills6/Data');
  if (fillsBuf) {
    let o = 0;
    while (o + 5 <= fillsBuf.length) {
      const objType = fillsBuf[o++];
      const len = fillsBuf.readUInt32LE(o); o += 4;
      if (len === 0 || o + len > fillsBuf.length) break;
      if (objType === 6 && len >= 37) {
        const layer = mapLayerId(fillsBuf[o]);
        if (layer && isSignalLayer(layer)) {
          const x1 = r2(fillsBuf.readInt32LE(o + 13) * UNITS_TO_MM);
          const y1 = r2(fillsBuf.readInt32LE(o + 17) * UNITS_TO_MM);
          const x2 = r2(fillsBuf.readInt32LE(o + 21) * UNITS_TO_MM);
          const y2 = r2(fillsBuf.readInt32LE(o + 25) * UNITS_TO_MM);
          const rot = r2(fillsBuf.readDoubleLE(o + 29));
          usedSignalLayers.add(layer);
          trackBound(x1, y1); trackBound(x2, y2);
          fills.push([layer, x1, y1, x2, y2, rot]);
        }
      }
      o += len;
    }
  }

  // Compute board area for removing large GND / power pours while keeping small draft polygons
  const boardW = Number.isFinite(maxX - minX) && maxX > minX ? maxX - minX : 100;
  const boardH = Number.isFinite(maxY - minY) && maxY > minY ? maxY - minY : 100;
  const boardArea = boardOutline.length >= 3 ? Math.max(polygonArea(boardOutline), 1) : Math.max(boardW * boardH, 1);

  // 9. Regions6/Data — remove ALL GND polygons & full-layer pours; keep only local/power copper polygons
  const regionsBuf = findStream(cfb, 'Regions6/Data');
  let skippedLargePours = 0;
  if (regionsBuf) {
    let o = 0;
    while (o + 5 <= regionsBuf.length) {
      const objType = regionsBuf[o++];
      const len = regionsBuf.readUInt32LE(o); o += 4;
      if (len === 0 || o + len > regionsBuf.length) break;
      const recEnd = o + len;
      if (objType === 11 && len > 30) {
        const layerByte = regionsBuf[o];
        const netIdx = regionsBuf.readInt16LE(o + 3);
        // In Altium Regions6 binary header, polygonIndex sits at byte offset 5 (not 9!)
        const polyIdx = regionsBuf.readInt16LE(o + 5);
        const paramLen = regionsBuf.readUInt32LE(o + 18);
        let pOff = o + 22;
        let params = {};
        if (paramLen > 0 && pOff + paramLen <= recEnd) {
          const pStr = regionsBuf.subarray(pOff, pOff + paramLen).toString('latin1').replace(/\0+$/, '');
          params = parsePipeRecord(pStr);
          pOff += paramLen;
        }
        const layer = mapLayerId(layerByte, params.V7_LAYER || '');
        const isKeepout = params.ISKEEPOUT === 'TRUE' || params.KIND === '1';
        if (layer && !isKeepout && isSignalLayer(layer)) {
          if (pOff + 4 <= recEnd) {
            const vCount = regionsBuf.readUInt32LE(pOff);
            pOff += 4;
            if (vCount >= 3 && vCount <= 8000 && pOff + vCount * 16 <= recEnd) {
              const pts = [];
              const stride = vCount > 600 ? Math.ceil(vCount / 600) : 1;
              for (let vi = 0; vi < vCount; vi += stride) {
                const vx = r2(regionsBuf.readDoubleLE(pOff + vi * 16) * UNITS_TO_MM);
                const vy = r2(regionsBuf.readDoubleLE(pOff + vi * 16 + 8) * UNITS_TO_MM);
                pts.push([vx, vy]);
              }
              const netName =
                (netIdx >= 0 && nets[netIdx]) ||
                (polyIdx >= 0 && polyMeta[polyIdx]?.netName) ||
                '';
              const area = polygonArea(pts);
              const ratio = area / boardArea;
              const isGnd = GND_NET_RE.test(netName);
              // Always record active signal layers in the stackup (even if only a GND plane lived on that layer)
              usedSignalLayers.add(layer);
              // Drop ALL GND polygons regardless of size, plus any pour covering a large share of a layer
              if (isGnd || ratio > 0.25) {
                skippedLargePours++;
              } else {
                regions.push([layer, pts]);
              }
            }
          }
        }
      }
      o = recEnd;
    }
  }

  // Only expose signal / copper layers in the Layers filter popup
  const layers = [...usedSignalLayers]
    .map((id) => {
      const meta = getLayerMeta(id);
      return layerNames[id] ? { ...meta, name: layerNames[id] } : meta;
    })
    .sort((a, b) => b.order - a.order);

  if (!Number.isFinite(minX)) {
    minX = 0; minY = 0; maxX = 100; maxY = 100;
  }

  // Auto-rotate tall narrow boards (like the BMS module) 90° CCW into landscape orientation to fit the viewport
  const spanW = maxX - minX;
  const spanH = maxY - minY;
  const rotateLandscape = spanH > spanW * 1.35;
  if (rotateLandscape) {
    const rotPt = (x, y) => [r2(-y), r2(x)];
    const rotAng = (a) => r2((((a + 90) % 360) + 360) % 360);

    boardOutline = boardOutline.map(([x, y]) => rotPt(x, y));
    for (const t of keepoutTracks) {
      const [x1, y1] = rotPt(t[0], t[1]);
      const [x2, y2] = rotPt(t[2], t[3]);
      t[0] = x1; t[1] = y1; t[2] = x2; t[3] = y2;
    }
    for (const a of keepoutArcs) {
      const [cx, cy] = rotPt(a[0], a[1]);
      a[0] = cx; a[1] = cy;
      a[3] = rotAng(a[3]); a[4] = rotAng(a[4]);
    }
    for (const t of tracks) {
      const [x1, y1] = rotPt(t[1], t[2]);
      const [x2, y2] = rotPt(t[3], t[4]);
      t[1] = x1; t[2] = y1; t[3] = x2; t[4] = y2;
    }
    for (const a of arcs) {
      const [cx, cy] = rotPt(a[1], a[2]);
      a[1] = cx; a[2] = cy;
      a[4] = rotAng(a[4]); a[5] = rotAng(a[5]);
    }
    for (const p of pads) {
      const [px, py] = rotPt(p[1], p[2]);
      p[1] = px; p[2] = py;
      p[6] = rotAng(p[6]);
    }
    for (const v of vias) {
      const [vx, vy] = rotPt(v[0], v[1]);
      v[0] = vx; v[1] = vy;
    }
    for (const f of fills) {
      const [x1, y1] = rotPt(f[1], f[2]);
      const [x2, y2] = rotPt(f[3], f[4]);
      f[1] = x1; f[2] = y1; f[3] = x2; f[4] = y2;
      f[5] = rotAng(f[5]);
    }
    for (const reg of regions) {
      reg[1] = reg[1].map(([x, y]) => rotPt(x, y));
    }

    const oldMinX = minX, oldMaxX = maxX, oldMinY = minY, oldMaxY = maxY;
    minX = -oldMaxY;
    maxX = -oldMinY;
    minY = oldMinX;
    maxY = oldMaxX;
  }

  return {
    bounds: {
      minX: r2(minX),
      minY: r2(minY),
      maxX: r2(maxX),
      maxY: r2(maxY),
    },
    boardOutline,
    keepout: {
      tracks: keepoutTracks,
      arcs: keepoutArcs,
    },
    layers,
    skippedLargePours,
    primitives: {
      tracks,
      arcs,
      pads,
      vias,
      fills,
      regions,
    },
  };
}
