/**
 * Native Altium Designer `.SchDoc` (OLE2 / CFB) parser.
 * Extracts schematic sheets, hierarchical sheet-symbol links, wires, buses,
 * components, pins, shapes, ports, power ports, net labels, notes, and borders
 * into a compact JSON representation for the interactive canvas viewer.
 */
import fs from 'node:fs';
import path from 'node:path';
import CFB from 'cfb';

// Altium SheetStyle -> [width, height] in DXP units (1 unit = 10 mil)
const SHEET_SIZES = {
  0: [1150, 760],   // A4
  1: [1550, 1110],  // A3
  2: [2230, 1570],  // A2
  3: [3150, 2230],  // A1
  4: [4460, 3150],  // A0
  5: [950, 750],    // A
  6: [1500, 950],   // B
  7: [2000, 1500],  // C
  8: [3200, 2000],  // D
  9: [4200, 3200],  // E
  10: [990, 790],   // OrCAD A
  11: [1100, 850],  // Letter
  12: [1400, 850],  // Legal
  13: [1700, 1100], // Tabloid
  14: [990, 790],   // OrCAD A
  15: [1540, 990],  // OrCAD B
  16: [2060, 1560], // OrCAD C
  17: [3260, 2060], // OrCAD D
  18: [4280, 3280], // OrCAD E
};

function bgrToHex(val, fallback = '#1e293b') {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  const r = n & 0xff;
  const g = (n >> 8) & 0xff;
  const b = (n >> 16) & 0xff;
  return (
    '#' +
    r.toString(16).padStart(2, '0') +
    g.toString(16).padStart(2, '0') +
    b.toString(16).padStart(2, '0')
  );
}

function parseCoord(rec, key) {
  const base = Number(rec[key] ?? 0);
  const frac = Number(rec[`${key}_FRAC`] ?? 0);
  return (Number.isFinite(base) ? base : 0) + (Number.isFinite(frac) ? frac / 100000 : 0);
}

function parseVertices(rec) {
  const count = Number(rec.LOCATIONCOUNT ?? 0);
  const pts = [];
  const limit = count > 0 ? count : 512;
  for (let i = 1; i <= limit; i++) {
    if (rec[`X${i}`] === undefined && rec[`Y${i}`] === undefined) {
      if (count <= 0) break;
      continue;
    }
    pts.push([parseCoord(rec, `X${i}`), parseCoord(rec, `Y${i}`)]);
  }
  return pts;
}

function parsePipeRecord(str) {
  const rec = {};
  const parts = str.split('|');
  for (const part of parts) {
    if (!part) continue;
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    let key = part.slice(0, eq).trim().toUpperCase();
    const val = part.slice(eq + 1);
    if (key.startsWith('%UTF8%')) {
      key = key.slice(6);
      rec[key] = val;
    } else if (rec[key] === undefined) {
      rec[key] = val;
    }
  }
  return rec;
}

function readPascalString(buf, offset) {
  if (offset >= buf.length) return { str: '', next: offset };
  const len = buf[offset];
  const end = Math.min(buf.length, offset + 1 + len);
  const str = buf.subarray(offset + 1, end).toString('latin1');
  return { str, next: end };
}

/**
 * Parse Altium binary Pin record (recordType === 1 in FileHeader stream).
 */
function parseBinaryPin(buf) {
  if (buf.length < 24) return null;
  try {
    let o = 0;
    const recId = buf.readUInt32LE(o); o += 4;
    if (recId !== 2) return null;
    o += 1; // unknown byte
    const ownerIndex = buf.readInt16LE(o); o += 2;
    const ownerPartId = buf.readInt16LE(o); o += 2;
    const ownerPartDisplayMode = buf[o++];
    const symInnerEdge = buf[o++];
    const symOuterEdge = buf[o++];
    const symInside = buf[o++];
    const symOutside = buf[o++];
    const desc = readPascalString(buf, o); o = desc.next;
    o += 1; // formalType
    const electrical = buf[o++];
    const conglomerate = buf[o++];
    const length = buf.readInt16LE(o); o += 2;
    const x = buf.readInt16LE(o); o += 2;
    const y = buf.readInt16LE(o); o += 2;
    const color = buf.readUInt32LE(o); o += 4;
    const name = readPascalString(buf, o); o = name.next;
    const designator = readPascalString(buf, o); o = designator.next;

    return {
      RECORD: '2',
      OWNERINDEX: String(ownerIndex),
      OWNERPARTID: String(ownerPartId),
      OWNERPARTDISPLAYMODE: String(ownerPartDisplayMode),
      SYMBOL_INNEREDGE: String(symInnerEdge),
      SYMBOL_OUTEREDGE: String(symOuterEdge),
      SYMBOL_INSIDE: String(symInside),
      SYMBOL_OUTSIDE: String(symOutside),
      ELECTRICAL: String(electrical),
      PINCONGLOMERATE: String(conglomerate),
      PINLENGTH: String(length),
      'LOCATION.X': String(x),
      'LOCATION.Y': String(y),
      COLOR: String(color),
      NAME: name.str,
      DESIGNATOR: designator.str,
    };
  } catch {
    return null;
  }
}

function readRecordsFromStream(buf) {
  const records = [];
  let offset = 0;
  while (offset + 4 <= buf.length) {
    const rawHeader = buf.readUInt32LE(offset);
    const len = rawHeader & 0x00ffffff;
    const recType = (rawHeader >>> 24) & 0xff;
    offset += 4;
    if (len === 0 || offset + len > buf.length) break;
    const slice = buf.subarray(offset, offset + len);
    offset += len;

    if (recType === 0) {
      let end = slice.length;
      while (end > 0 && slice[end - 1] === 0) end--;
      const text = slice.subarray(0, end).toString('utf8');
      records.push(parsePipeRecord(text));
    } else if (recType === 1) {
      const pin = parseBinaryPin(slice);
      if (pin) records.push(pin);
    }
  }
  return records;
}

function findStream(cfb, name) {
  const target = name.toLowerCase();
  for (let i = 0; i < cfb.FullPaths.length; i++) {
    const fp = cfb.FullPaths[i].toLowerCase().replace(/^\/+|\/+$/g, '');
    if (fp === target || fp.endsWith(`/${target}`)) {
      const entry = cfb.FileIndex[i];
      if (entry && entry.content) return Buffer.from(entry.content);
    }
  }
  return null;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function cleanText(s) {
  if (!s) return '';
  return String(s).replace(/~1/g, '\n').replace(/\\n/g, '\n').replace(/\r\n/g, '\n').trim();
}

/**
 * Parse a single `.SchDoc` file into normalized sheet geometry & metadata.
 */
export function parseSchDoc(filePath) {
  const buf = fs.readFileSync(filePath);

  // Support both binary OLE2 CFB `.SchDoc` and ASCII `.SchDoc`
  let records = [];
  let additionalRecords = [];
  const isCfb = buf.length >= 8 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
  if (isCfb) {
    const cfb = CFB.read(buf, { type: 'buffer' });
    const headerStream = findStream(cfb, 'FileHeader');
    if (headerStream) {
      records = readRecordsFromStream(headerStream);
    }
    const additionalStream = findStream(cfb, 'Additional');
    if (additionalStream) {
      additionalRecords = readRecordsFromStream(additionalStream);
    }
  } else {
    // Plain ASCII Altium SchDoc
    const lines = buf.toString('utf8').split(/\r?\n/);
    for (const line of lines) {
      if (line.startsWith('|')) records.push(parsePipeRecord(line));
    }
  }

  // First record is typically HEADER=...; records after it are 0-indexed by OWNERINDEX
  let startIdx = 0;
  if (records.length > 0 && records[0].HEADER && !records[0].RECORD) {
    startIdx = 1;
  }
  const items = records.slice(startIdx);

  let addStartIdx = 0;
  if (additionalRecords.length > 0 && additionalRecords[0].HEADER && !additionalRecords[0].RECORD) {
    addStartIdx = 1;
  }
  const addItems = additionalRecords.slice(addStartIdx);

  // Sheet metadata (RECORD=31)
  let sheetW = 1500;
  let sheetH = 950;
  let showBorder = true;
  let showTitleBlock = true;
  const fonts = new Map();

  for (const r of items) {
    if (r.RECORD === '31') {
      if (r.USECUSTOMSHEET === 'T' && r.CUSTOMX && r.CUSTOMY) {
        sheetW = Number(r.CUSTOMX) || 1500;
        sheetH = Number(r.CUSTOMY) || 950;
      } else {
        const style = Number(r.SHEETSTYLE ?? 6);
        const [w, h] = SHEET_SIZES[style] || [1500, 950];
        const portrait = r.WORKSPACEORIENTATION === '1';
        sheetW = portrait ? h : w;
        sheetH = portrait ? w : h;
      }
      if (r.BORDERON === 'F') showBorder = false;
      if (r.TITLEBLOCKON === 'F') showTitleBlock = false;
      const fontCount = Number(r.FONTIDCOUNT ?? 0);
      for (let fi = 1; fi <= fontCount; fi++) {
        fonts.set(String(fi), {
          size: Number(r[`SIZE${fi}`] ?? 10) || 10,
          name: r[`FONTNAME${fi}`] || 'sans-serif',
          bold: r[`BOLD${fi}`] === 'T',
          italic: r[`ITALIC${fi}`] === 'T',
        });
      }
      break;
    }
  }

  // Index components, sheet symbols, sheet templates (title blocks) & document parameters
  const components = new Map();
  const sheetSymbols = new Map();
  const templateIndices = new Set();
  const docParams = new Map();
  items.forEach((r, idx) => {
    if (r.RECORD === '39') {
      templateIndices.add(idx);
    } else if (r.RECORD === '1') {
      components.set(idx, {
        partId: Number(r.CURRENTPARTID ?? 1) || 1,
        displayMode: Number(r.DISPLAYMODE ?? 0) || 0,
        hidden: r.ISHIDDEN === 'T',
      });
    } else if (r.RECORD === '15') {
      sheetSymbols.set(idx, {
        x: parseCoord(r, 'LOCATION.X'),
        y: parseCoord(r, 'LOCATION.Y'),
        w: Number(r.XSIZE ?? 100) || 100,
        h: Number(r.YSIZE ?? 80) || 80,
        color: bgrToHex(r.COLOR, '#166534'),
        fill: bgrToHex(r.AREACOLOR, '#bbf7d0'),
        name: '',
        filename: r.FILENAME || '',
      });
    } else if (r.RECORD === '41' && (r.OWNERINDEX === undefined || Number(r.OWNERINDEX) <= 0)) {
      const pname = (r.NAME || '').toUpperCase();
      const pval = cleanText(r.TEXT);
      if (pname && pval && pval !== '*') {
        docParams.set(pname, pval);
      }
    }
  });

  const resolveSheetText = (raw) => {
    const t = cleanText(raw);
    if (!t.startsWith('=')) return t;
    const key = t.slice(1).trim().toUpperCase();
    if (docParams.has(key)) return docParams.get(key);
    // Cleanly suppress unresolved formula expressions like =SheetNumber+' of '+SheetTotal
    if (key.includes('+') || key.includes("'")) return '';
    return '';
  };

  // Attach RECORD=32 (Sheet Name) and RECORD=33 (Sheet Filename) to their parent RECORD=15
  for (const r of items) {
    const owner = Number(r.OWNERINDEX ?? -1);
    if (r.RECORD === '32' && sheetSymbols.has(owner)) {
      sheetSymbols.get(owner).name = cleanText(r.TEXT);
    } else if (r.RECORD === '33' && sheetSymbols.has(owner)) {
      sheetSymbols.get(owner).filename = cleanText(r.TEXT);
    }
  }

  const isVisibleChild = (r) => {
    if (r.ISHIDDEN === 'T') return false;
    const ownerIdx = Number(r.OWNERINDEX ?? -1);
    // Strip all sheet template / title-block primitives (owned by RECORD=39)
    if (ownerIdx >= 0 && templateIndices.has(ownerIdx)) return false;
    if (ownerIdx >= 0 && components.has(ownerIdx)) {
      const comp = components.get(ownerIdx);
      if (comp.hidden) return false;
      const pid = Number(r.OWNERPARTID ?? 0);
      if (pid > 0 && pid !== comp.partId) return false;
      const dmode = Number(r.OWNERPARTDISPLAYMODE ?? 0);
      if (dmode !== comp.displayMode) return false;
    }
    return true;
  };

  // Primitive buckets (compact arrays to minimize JSON payload)
  const wires = [];       // [pts, color, width, isBus]
  const lines = [];       // [x1, y1, x2, y2, color, width]
  const polylines = [];   // [pts, color, width, closed, fill]
  const rects = [];       // [x1, y1, x2, y2, stroke, fill, width, radius]
  const arcs = [];        // [cx, cy, rx, ry, startDeg, endDeg, stroke, fill, width]
  const beziers = [];     // [pts, color, width]
  const pins = [];        // [x, y, len, orient, name, desig, showName, showDesig, color]
  const junctions = [];   // [x, y, color]
  const ports = [];       // [x, y, w, h, style, ioType, name, stroke, fill, textColor]
  const powerPorts = [];  // [x, y, orient, style, text, showText, color]
  const sheetBlocks = []; // [x, y, w, h, stroke, fill, name, filename]
  const sheetEntries = [];// [x, y, side, ioType, name, stroke, fill]
  const harnesses = [];   // [x1, y1, x2, y2, stroke, fill, primaryPos, side]
  const harnessEntries = []; // [x, y, side, name, stroke, textColor]
  const blankets = [];    // [pts, color]
  const texts = [];       // [x, y, text, size, rot, color, align, bold]
  const textBoxes = [];   // [x1, y1, x2, y2, text, size, color, hAlign, bold, margin]
  const noErcs = [];      // [x, y, color]
  const childRefs = [];   // [{ name, filename }]

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const trackPt = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  const trackTextBounds = (x, y, txt, size, rot, just) => {
    trackPt(x, y);
    if (!txt) return;
    const lines = String(txt).split('\n');
    const maxLen = lines.reduce((m, l) => Math.max(m, l.length), 0);
    const fontPx = Math.max(7, Math.min(26, (size || 10) * 0.92));
    const estW = maxLen * fontPx * 0.58;
    const estH = lines.length * fontPx * 1.25;
    const j = typeof just === 'number' ? just : 0;
    const h = j % 3; // 0=left, 1=center, 2=right
    const v = Math.floor(j / 3); // 0=bottom, 1=middle, 2=top
    const lx0 = h === 0 ? 0 : h === 1 ? -estW * 0.5 : -estW;
    const lx1 = lx0 + estW;
    // Y-up schematic coordinates: bottom-anchored extends upward (+Y), top-anchored extends downward (-Y)
    const ly0 = v === 0 ? 0 : v === 1 ? -estH * 0.5 : -estH;
    const ly1 = ly0 + estH;
    const rad = ((rot || 0) * Math.PI) / 180;
    const ca = Math.cos(rad);
    const sa = Math.sin(rad);
    for (const [lx, ly] of [[lx0, ly0], [lx1, ly0], [lx1, ly1], [lx0, ly1]]) {
      trackPt(x + lx * ca - ly * sa, y + lx * sa + ly * ca);
    }
  };

  for (const [, sym] of sheetSymbols) {
    // Altium sheet symbol: LOCATION.X/Y is top-left in Y-up coords, so rect spans [x, y - h] to [x + w, y]
    const x1 = round1(sym.x);
    const y2 = round1(sym.y);
    const x2 = round1(sym.x + sym.w);
    const y1 = round1(sym.y - sym.h);
    trackPt(x1, y1);
    trackPt(x2, y2);
    const displayName =
      sym.name && !/^designator$/i.test(sym.name)
        ? sym.name
        : sym.filename
        ? path.basename(sym.filename, path.extname(sym.filename)).replace(/_/g, ' ')
        : '';
    if (displayName) {
      trackPt(x1, y2 + 16);
      trackPt(x1 + displayName.length * 6.5, y2 + 16);
    }
    sheetBlocks.push([x1, y1, x2, y2, sym.color, sym.fill, displayName, sym.filename]);
    if (sym.filename) {
      childRefs.push({ name: sym.name || path.basename(sym.filename, path.extname(sym.filename)), filename: sym.filename });
    }
  }

  for (const r of items) {
    if (!isVisibleChild(r)) continue;
    const type = r.RECORD;

    if (type === '27' || type === '26') {
      // Wire (27) or Bus (26)
      const pts = parseVertices(r).map(([x, y]) => {
        trackPt(x, y);
        return [round1(x), round1(y)];
      });
      if (pts.length >= 2) {
        const isBus = type === '26';
        const lw = Number(r.LINEWIDTH ?? (isBus ? 2 : 1));
        const color = bgrToHex(r.COLOR, isBus ? '#1d4ed8' : '#000080');
        wires.push([pts, color, lw, isBus ? 1 : 0]);
      }
    } else if (type === '37') {
      // Bus Entry
      const x1 = round1(parseCoord(r, 'LOCATION.X'));
      const y1 = round1(parseCoord(r, 'LOCATION.Y'));
      const x2 = round1(parseCoord(r, 'CORNER.X'));
      const y2 = round1(parseCoord(r, 'CORNER.Y'));
      trackPt(x1, y1); trackPt(x2, y2);
      lines.push([x1, y1, x2, y2, bgrToHex(r.COLOR, '#000080'), Number(r.LINEWIDTH ?? 1)]);
    } else if (type === '13') {
      // Line
      const x1 = round1(parseCoord(r, 'LOCATION.X'));
      const y1 = round1(parseCoord(r, 'LOCATION.Y'));
      const x2 = round1(parseCoord(r, 'CORNER.X'));
      const y2 = round1(parseCoord(r, 'CORNER.Y'));
      trackPt(x1, y1); trackPt(x2, y2);
      lines.push([x1, y1, x2, y2, bgrToHex(r.COLOR, '#800000'), Number(r.LINEWIDTH ?? 1)]);
    } else if (type === '6' || type === '7') {
      // Polyline (6) or Polygon (7)
      const pts = parseVertices(r).map(([x, y]) => {
        trackPt(x, y);
        return [round1(x), round1(y)];
      });
      if (pts.length >= 2) {
        const closed = type === '7' ? 1 : 0;
        const fill = closed && r.ISSOLID !== 'F' ? bgrToHex(r.AREACOLOR, '#fef3c7') : '';
        polylines.push([pts, bgrToHex(r.COLOR, '#800000'), Number(r.LINEWIDTH ?? 1), closed, fill]);
      }
    } else if (type === '5') {
      // Bezier
      const pts = parseVertices(r).map(([x, y]) => {
        trackPt(x, y);
        return [round1(x), round1(y)];
      });
      if (pts.length >= 4) {
        beziers.push([pts, bgrToHex(r.COLOR, '#800000'), Number(r.LINEWIDTH ?? 1)]);
      }
    } else if (type === '14' || type === '10' || type === '28' || type === '209') {
      // Rectangle (14), RoundRect (10), Text Frame (28), Sticky Note (209)
      const x1 = round1(parseCoord(r, 'LOCATION.X'));
      const y1 = round1(parseCoord(r, 'LOCATION.Y'));
      const x2 = round1(parseCoord(r, 'CORNER.X'));
      const y2 = round1(parseCoord(r, 'CORNER.Y'));
      trackPt(x1, y1); trackPt(x2, y2);
      const isSolid = r.ISSOLID === 'T' || ((type === '28' || type === '209') && r.AREACOLOR !== undefined);
      const fill = isSolid && r.TRANSPARENT !== 'T' ? bgrToHex(r.AREACOLOR, '#fef9c3') : '';
      const stroke = r.SHOWBORDER === 'F' ? '' : bgrToHex(r.COLOR, '#800000');
      const rad = type === '10' ? round1(Number(r.CORNERXRADIUS ?? 4)) : 0;
      rects.push([x1, y1, x2, y2, stroke, fill, Number(r.LINEWIDTH ?? 1), rad]);
      if ((type === '28' || type === '209') && r.TEXT) {
        const f = fonts.get(String(r.FONTID ?? '1')) || { size: 10, bold: false };
        const txt = cleanText(r.TEXT);
        if (txt) {
          const rx1 = round1(Math.min(x1, x2));
          const ry1 = round1(Math.min(y1, y2));
          const rx2 = round1(Math.max(x1, x2));
          const ry2 = round1(Math.max(y1, y2));
          const hAlign = Number(r.ALIGNMENT ?? 0); // 0=Left, 1=Center, 2=Right
          const rawMargin = Number(r.TEXTMARGIN ?? 4);
          const margin = Number.isFinite(rawMargin) ? Math.max(2, Math.min(8, rawMargin)) : 4;
          textBoxes.push([
            rx1, ry1, rx2, ry2,
            txt, f.size, bgrToHex(r.TEXTCOLOR, '#1e293b'),
            hAlign, f.bold ? 1 : 0, margin,
          ]);
        }
      }
    } else if (type === '8' || type === '11' || type === '12') {
      // Ellipse (8), Elliptical Arc (11), Arc (12)
      const cx = round1(parseCoord(r, 'LOCATION.X'));
      const cy = round1(parseCoord(r, 'LOCATION.Y'));
      const rx = round1(Number(r.RADIUS ?? 5));
      const ry = type === '12' ? rx : round1(Number(r.SECONDARYRADIUS ?? rx));
      const startDeg = type === '8' ? 0 : Number(r.STARTANGLE ?? 0);
      const endDeg = type === '8' ? 360 : Number(r.ENDANGLE ?? 360);
      trackPt(cx - rx, cy - ry); trackPt(cx + rx, cy + ry);
      const fill = type === '8' && r.ISSOLID === 'T' ? bgrToHex(r.AREACOLOR, '#fef3c7') : '';
      arcs.push([cx, cy, rx, ry, round1(startDeg), round1(endDeg), bgrToHex(r.COLOR, '#800000'), fill, Number(r.LINEWIDTH ?? 1)]);
    } else if (type === '2') {
      // Pin (Altium omits PINLENGTH when length === 0, e.g. test points & mounting holes!)
      const x = round1(parseCoord(r, 'LOCATION.X'));
      const y = round1(parseCoord(r, 'LOCATION.Y'));
      const len = round1(Number(r.PINLENGTH ?? 0));
      const cong = Number(r.PINCONGLOMERATE ?? 0);
      if (cong & 0x04) continue; // hidden pin (bit 2; bit 5 = graphically locked)
      const orient = cong & 0x03; // 0=R, 1=U, 2=L, 3=D
      const showName = (cong & 0x08) ? 1 : 0;
      const showDesig = (cong & 0x10) ? 1 : 0;
      const dx = orient === 0 ? len : orient === 2 ? -len : 0;
      const dy = orient === 1 ? len : orient === 3 ? -len : 0;
      trackPt(x, y); trackPt(x + dx, y + dy);
      if (len > 0 || (showName && r.NAME) || (showDesig && r.DESIGNATOR)) {
        pins.push([
          x, y, len, orient,
          cleanText(r.NAME),
          cleanText(r.DESIGNATOR),
          showName, showDesig,
          bgrToHex(r.COLOR, '#0f172a'),
        ]);
      }
    } else if (type === '29') {
      // Junction
      const x = round1(parseCoord(r, 'LOCATION.X'));
      const y = round1(parseCoord(r, 'LOCATION.Y'));
      trackPt(x, y);
      junctions.push([x, y, bgrToHex(r.COLOR, '#000080')]);
    } else if (type === '17') {
      // Power Port
      const x = round1(parseCoord(r, 'LOCATION.X'));
      const y = round1(parseCoord(r, 'LOCATION.Y'));
      const pTxt = cleanText(r.TEXT);
      const orient = Number(r.ORIENTATION ?? 0);
      trackPt(x - 16, y - 16);
      trackPt(x + 16, y + 16);
      if (r.SHOWNETNAME !== 'F' && pTxt) {
        const halfW = Math.max(16, pTxt.length * 3.2);
        const oy = orient === 3 ? -26 : orient === 1 ? 24 : 12;
        const ox = orient === 0 ? 18 : orient === 2 ? -18 : 0;
        trackPt(x + ox - halfW, y + oy);
        trackPt(x + ox + halfW, y + oy);
      }
      powerPorts.push([
        x, y,
        orient,
        Number(r.STYLE ?? 0),
        pTxt,
        r.SHOWNETNAME === 'F' ? 0 : 1,
        bgrToHex(r.COLOR, '#800000'),
      ]);
    } else if (type === '18') {
      // Sheet Port
      const x = round1(parseCoord(r, 'LOCATION.X'));
      const y = round1(parseCoord(r, 'LOCATION.Y'));
      const w = round1(Number(r.WIDTH ?? 50));
      const h = round1(Number(r.HEIGHT ?? 10));
      const style = Number(r.STYLE ?? 0);
      if (style >= 4) {
        trackPt(x - h * 0.5, y);
        trackPt(x + h * 0.5, y + w);
      } else {
        trackPt(x, y - h * 0.5);
        trackPt(x + w, y + h * 0.5);
      }
      ports.push([
        x, y, w, h,
        style,
        Number(r.IOTYPE ?? 0),
        cleanText(r.NAME),
        bgrToHex(r.COLOR, '#800000'),
        bgrToHex(r.AREACOLOR, '#fde68a'),
        bgrToHex(r.TEXTCOLOR, '#0f172a'),
      ]);
    } else if (type === '16') {
      // Sheet Entry (attached to a Sheet Symbol RECORD=15; DISTANCEFROMTOP is in units of 10 DXP = 100 mil!)
      const owner = Number(r.OWNERINDEX ?? -1);
      const sym = sheetSymbols.get(owner);
      if (sym) {
        const side = Number(r.SIDE ?? 0); // 0=Left, 1=Right, 2=Top, 3=Bottom
        const dist = Number(r.DISTANCEFROMTOP ?? 0) * 10;
        let x = sym.x;
        let y = sym.y - dist;
        if (side === 1) { x = sym.x + sym.w; y = sym.y - dist; }
        else if (side === 2) { x = sym.x + dist; y = sym.y; }
        else if (side === 3) { x = sym.x + dist; y = sym.y - sym.h; }
        trackPt(x, y);
        sheetEntries.push([
          round1(x), round1(y), side,
          Number(r.IOTYPE ?? 0),
          cleanText(r.NAME),
          bgrToHex(r.COLOR, '#800000'),
          bgrToHex(r.AREACOLOR, '#fde68a'),
        ]);
      }
    } else if (type === '22') {
      // No-ERC marker
      const x = round1(parseCoord(r, 'LOCATION.X'));
      const y = round1(parseCoord(r, 'LOCATION.Y'));
      trackPt(x, y);
      noErcs.push([x, y, bgrToHex(r.COLOR, '#dc2626')]);
    } else if (type === '25' || type === '4' || type === '34' || type === '41' || type === '32' || type === '33') {
      // Net Label (25), Annotation (4), Designator (34), Parameter (41), Sheet Name/File (32/33)
      // Skip RECORD=32/33 already rendered on their Sheet Symbol block
      if ((type === '32' || type === '33') && sheetSymbols.has(Number(r.OWNERINDEX ?? -1))) continue;
      // Skip Altium port cross-references (e.g. "2[4A]") and package/footprint metadata clutter
      const paramName = (r.NAME || '').trim();
      if (type === '41' && /^(crossref|case\/package|package|footprint|size)$/i.test(paramName)) continue;

      let txt = resolveSheetText(r.TEXT);
      if (!txt) continue;

      // Remove bare SMD package size labels (0201, 0402, 0603, 0805, 1206, etc.) on components
      const ownerIdx = Number(r.OWNERINDEX ?? -1);
      const isCompChild = ownerIdx >= 0 && components.has(ownerIdx);
      if (isCompChild && /^(0201|0402|0603|0805|1206|1210|1812|2010|2512)$/i.test(txt)) continue;
      if (isCompChild && type === '41') {
        txt = txt.replace(/^(0201|0402|0603|0805|1206|1210|1812|2010|2512)\s+/i, '').trim();
        if (!txt) continue;
      }

      const x = round1(parseCoord(r, 'LOCATION.X'));
      const y = round1(parseCoord(r, 'LOCATION.Y'));
      const f = fonts.get(String(r.FONTID ?? '1')) || { size: 10, bold: type === '34' };
      const rot = (Number(r.ORIENTATION ?? 0) & 3) * 90;
      const just = Number(r.JUSTIFICATION ?? 0);
      trackTextBounds(x, y, txt, f.size, rot, just);
      const defaultColor = type === '25' ? '#991b1b' : type === '34' ? '#1e3a8a' : '#1e293b';
      texts.push([x, y, txt, f.size, rot, bgrToHex(r.COLOR, defaultColor), just, f.bold ? 1 : 0]);
    }
  }

  // Parse Additional stream: Signal Harnesses (218), Harness Connectors (215), Harness Entries (216), Harness Types (217), Blankets (225)
  const harnessConnectors = new Map();
  addItems.forEach((r, idx) => {
    if (r.RECORD === '215') {
      const x = parseCoord(r, 'LOCATION.X');
      const y = parseCoord(r, 'LOCATION.Y');
      const w = Number(r.XSIZE ?? 45) || 45;
      const h = Number(r.YSIZE ?? 100) || 100;
      const side = Number(r.HARNESSCONNECTORSIDE ?? 0); // 0=Left primary, 1=Right primary
      const primaryPos = Number(r.PRIMARYCONNECTIONPOSITION ?? h * 0.5);
      const stroke = bgrToHex(r.COLOR, '#166534');
      const fill = bgrToHex(r.AREACOLOR, '#bbf7d0');
      const conn = { x, y, w, h, side, primaryPos, stroke, fill };
      harnessConnectors.set(idx, conn);
      const x1 = round1(x), y2 = round1(y), x2 = round1(x + w), y1 = round1(y - h);
      trackPt(x1, y1); trackPt(x2, y2);
      harnesses.push([x1, y1, x2, y2, stroke, fill, round1(primaryPos), side]);
    }
  });

  for (const r of addItems) {
    if (r.ISHIDDEN === 'T') continue;
    const type = r.RECORD;
    if (type === '218') {
      // Signal Harness wire (thick colored bus-style line)
      const pts = parseVertices(r).map(([x, y]) => {
        trackPt(x, y);
        return [round1(x), round1(y)];
      });
      if (pts.length >= 2) {
        wires.push([pts, bgrToHex(r.COLOR, '#15803d'), Math.max(Number(r.LINEWIDTH ?? 2), 2), 1]);
      }
    } else if (type === '216') {
      // Harness Entry attached to a RECORD=215 Harness Connector in Additional stream
      const owner = Number(r.OWNERINDEX ?? 0);
      const conn = harnessConnectors.get(owner);
      if (conn) {
        const side = Number(r.SIDE ?? 0); // 0=Left, 1=Right
        const dist = Number(r.DISTANCEFROMTOP ?? 0) * 10;
        const x = side === 1 ? conn.x + conn.w : conn.x;
        const y = conn.y - dist;
        trackPt(x, y);
        harnessEntries.push([
          round1(x),
          round1(y),
          side,
          cleanText(r.NAME),
          bgrToHex(r.COLOR, '#0369a1'),
          bgrToHex(r.TEXTCOLOR, '#0f172a'),
        ]);
      }
    } else if (type === '217') {
      // Harness Type label
      const txt = cleanText(r.TEXT);
      if (txt) {
        const x = round1(parseCoord(r, 'LOCATION.X'));
        const y = round1(parseCoord(r, 'LOCATION.Y'));
        const f = fonts.get(String(r.FONTID ?? '1')) || { size: 10, bold: true };
        const just = Number(r.JUSTIFICATION ?? 0);
        trackTextBounds(x, y, txt, f.size, 0, just);
        texts.push([x, y, txt, f.size, 0, bgrToHex(r.COLOR, '#166534'), just, 1]);
      }
    } else if (type === '225') {
      // Blanket grouping box (dashed border)
      const pts = parseVertices(r).map(([x, y]) => {
        trackPt(x, y);
        return [round1(x), round1(y)];
      });
      if (pts.length >= 3) {
        blankets.push([pts, bgrToHex(r.COLOR, '#ef4444')]);
      }
    }
  }

  // Fit sheet tightly around actual schematic content with balanced margins & zone border
  if (minX === Infinity) {
    minX = 0; minY = 0; maxX = sheetW; maxY = sheetH;
  }

  const contentW = Math.max(maxX - minX, 240);
  const contentH = Math.max(maxY - minY, 180);
  const pad = Math.max(24, Math.min(44, Math.round(Math.max(contentW, contentH) * 0.032)));
  const borderMargin = Math.max(16, Math.min(24, Math.round(Math.max(contentW, contentH) * 0.017)));

  let innerW = contentW + pad * 2;
  let innerH = contentH + pad * 2;
  // Keep aspect ratio well-proportioned so neither narrow nor ultra-wide sheets feel cramped or sparse
  const minAR = 1.28;
  const maxAR = 2.35;
  if (innerW / innerH < minAR) {
    innerW = innerH * minAR;
  } else if (innerW / innerH > maxAR) {
    innerH = innerW / maxAR;
  }

  const shiftX = borderMargin + (innerW - contentW) * 0.5 - minX;
  const shiftY = borderMargin + (innerH - contentH) * 0.5 - minY;
  const sx = (v) => round1(v + shiftX);
  const sy = (v) => round1(v + shiftY);
  const shiftPts = (pts) => pts.map(([x, y]) => [sx(x), sy(y)]);

  for (const w of wires) w[0] = shiftPts(w[0]);
  for (const l of lines) { l[0] = sx(l[0]); l[1] = sy(l[1]); l[2] = sx(l[2]); l[3] = sy(l[3]); }
  for (const pl of polylines) pl[0] = shiftPts(pl[0]);
  for (const rc of rects) { rc[0] = sx(rc[0]); rc[1] = sy(rc[1]); rc[2] = sx(rc[2]); rc[3] = sy(rc[3]); }
  for (const a of arcs) { a[0] = sx(a[0]); a[1] = sy(a[1]); }
  for (const bz of beziers) bz[0] = shiftPts(bz[0]);
  for (const pn of pins) { pn[0] = sx(pn[0]); pn[1] = sy(pn[1]); }
  for (const j of junctions) { j[0] = sx(j[0]); j[1] = sy(j[1]); }
  for (const pt of ports) { pt[0] = sx(pt[0]); pt[1] = sy(pt[1]); }
  for (const pp of powerPorts) { pp[0] = sx(pp[0]); pp[1] = sy(pp[1]); }
  for (const sb of sheetBlocks) { sb[0] = sx(sb[0]); sb[1] = sy(sb[1]); sb[2] = sx(sb[2]); sb[3] = sy(sb[3]); }
  for (const se of sheetEntries) { se[0] = sx(se[0]); se[1] = sy(se[1]); }
  for (const h of harnesses) { h[0] = sx(h[0]); h[1] = sy(h[1]); h[2] = sx(h[2]); h[3] = sy(h[3]); }
  for (const he of harnessEntries) { he[0] = sx(he[0]); he[1] = sy(he[1]); }
  for (const bl of blankets) bl[0] = shiftPts(bl[0]);
  for (const t of texts) { t[0] = sx(t[0]); t[1] = sy(t[1]); }
  for (const tb of textBoxes) { tb[0] = sx(tb[0]); tb[1] = sy(tb[1]); tb[2] = sx(tb[2]); tb[3] = sy(tb[3]); }
  for (const ne of noErcs) { ne[0] = sx(ne[0]); ne[1] = sy(ne[1]); }

  const fittedW = round1(innerW + borderMargin * 2);
  const fittedH = round1(innerH + borderMargin * 2);

  const baseName = path.basename(filePath);
  const title = path.basename(filePath, path.extname(filePath)).replace(/_/g, ' ');

  return {
    file: baseName,
    title,
    width: fittedW,
    height: fittedH,
    borderMargin,
    showBorder: true,
    showTitleBlock: false,
    childRefs,
    primitives: {
      wires,
      lines,
      polylines,
      rects,
      arcs,
      beziers,
      pins,
      junctions,
      ports,
      powerPorts,
      sheetBlocks,
      sheetEntries,
      harnesses,
      harnessEntries,
      blankets,
      texts,
      textBoxes,
      noErcs,
    },
  };
}

/**
 * Build a hierarchical sheet tree from a collection of parsed `.SchDoc` sheets.
 */
export function buildSchHierarchy(sheets) {
  const byFileLower = new Map();
  sheets.forEach((s, idx) => {
    byFileLower.set(s.file.toLowerCase(), idx);
    byFileLower.set(path.basename(s.file, path.extname(s.file)).toLowerCase(), idx);
  });

  const childrenOf = new Map();
  const hasParent = new Set();

  sheets.forEach((s, parentIdx) => {
    const kids = [];
    const seen = new Set();
    for (const ref of s.childRefs || []) {
      const cleanRef = path.basename(ref.filename || '').toLowerCase();
      const stem = path.basename(cleanRef, path.extname(cleanRef));
      const childIdx = byFileLower.has(cleanRef) ? byFileLower.get(cleanRef) : byFileLower.get(stem);
      if (childIdx !== undefined && childIdx !== parentIdx && !seen.has(childIdx)) {
        seen.add(childIdx);
        kids.push(childIdx);
        hasParent.add(childIdx);
      }
    }
    childrenOf.set(parentIdx, kids);
  });

  const visited = new Set();
  const buildNode = (idx, depth = 0) => {
    if (visited.has(idx) || depth > 8) return null;
    visited.add(idx);
    const s = sheets[idx];
    const kids = (childrenOf.get(idx) || [])
      .map((c) => buildNode(c, depth + 1))
      .filter(Boolean);
    return {
      index: idx,
      file: s.file,
      title: s.title,
      children: kids,
    };
  };

  // Roots first (sheets with no parent; prioritize Cover / Top / Block_Diagram)
  const rootIndices = sheets
    .map((_, idx) => idx)
    .filter((idx) => !hasParent.has(idx))
    .sort((a, b) => {
      const score = (f) => {
        const l = f.toLowerCase();
        if (l.includes('cover') || l.includes('top')) return 0;
        if (l.includes('block') || l.includes('main')) return 1;
        return 2;
      };
      return score(sheets[a].file) - score(sheets[b].file) || sheets[a].file.localeCompare(sheets[b].file);
    });

  const tree = [];
  for (const rIdx of rootIndices) {
    const node = buildNode(rIdx);
    if (node) tree.push(node);
  }
  // Catch any cyclic/unvisited sheets
  for (let i = 0; i < sheets.length; i++) {
    if (!visited.has(i)) {
      const node = buildNode(i);
      if (node) tree.push(node);
    }
  }
  return tree;
}
