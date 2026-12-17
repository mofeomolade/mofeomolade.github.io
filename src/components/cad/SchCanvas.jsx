import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react';

function drawRoundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function wrapBoxText(ctx, text, maxW) {
  const lines = [];
  const paragraphs = String(text).split('\n');
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${cur} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxW) {
        cur = candidate;
      } else {
        lines.push(cur);
        cur = words[i];
      }
    }
    // Soft-break an exceptionally long unbroken token if needed
    if (ctx.measureText(cur).width > maxW && cur.length > 4) {
      let chunk = '';
      for (const ch of cur) {
        if (chunk && ctx.measureText(chunk + ch).width > maxW) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      if (chunk) lines.push(chunk);
    } else {
      lines.push(cur);
    }
  }
  return lines;
}

/**
 * Interactive pan & zoom HTML5 canvas renderer for native Altium `.SchDoc` sheets.
 * No object selection — smooth cursor & touch pan/pinch-zoom only.
 */
const SchCanvas = forwardRef(function SchCanvas({ sheet }, ref) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const viewRef = useRef({ scale: 1, tx: 0, ty: 0 });
  const fitScaleRef = useRef(1);
  const dragRef = useRef({ active: false, x: 0, y: 0, pointers: new Map(), pinchDist: 0 });
  const rafRef = useRef(0);

  const syncTouchAction = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const zoomed = viewRef.current.scale > fitScaleRef.current * 1.04;
    el.style.touchAction = zoomed ? 'none' : 'pan-y';
  }, []);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sheet) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    if (cssW <= 0 || cssH <= 0) return;

    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Distinct elevated slate desk backdrop
    ctx.fillStyle = '#101824';
    ctx.fillRect(0, 0, cssW, cssH);

    const { scale, tx, ty } = viewRef.current;
    const sheetW = sheet.width || 1500;
    const sheetH = sheet.height || 950;
    const toY = (y) => sheetH - y;

    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(scale, scale);

    // Paper drop shadow & warm engineering paper sheet
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 24 / Math.max(scale, 0.25);
    ctx.fillStyle = '#fbfbf8';
    ctx.fillRect(0, 0, sheetW, sheetH);
    ctx.restore();

    // Subtle crisp paper border + engineering dot grid (confined inside the inner sheet frame)
    const hasBorder = sheet.showBorder !== false;
    const m = hasBorder ? (sheet.borderMargin || 20) : 0;

    if (!hasBorder) {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = Math.max(0.8, 1 / scale);
      ctx.strokeRect(0, 0, sheetW, sheetH);
    }

    if (scale >= 0.3) {
      const pitch = scale < 0.65 ? 20 : 10;
      const gridMinX = m + pitch * 0.5;
      const gridMaxX = sheetW - m - pitch * 0.5;
      const gridMinY = m + pitch * 0.5;
      const gridMaxY = sheetH - m - pitch * 0.5;
      const visMinX = Math.max(Math.ceil(gridMinX / pitch) * pitch, Math.floor(-tx / scale / pitch) * pitch);
      const visMaxX = Math.min(gridMaxX, Math.ceil((cssW - tx) / scale / pitch) * pitch);
      const visMinY = Math.max(Math.ceil(gridMinY / pitch) * pitch, Math.floor(-ty / scale / pitch) * pitch);
      const visMaxY = Math.min(gridMaxY, Math.ceil((cssH - ty) / scale / pitch) * pitch);
      const dotR = Math.max(0.55, 0.85 / scale);
      ctx.fillStyle = 'rgba(100, 116, 139, 0.24)';
      for (let gx = visMinX; gx <= visMaxX; gx += pitch) {
        for (let gy = visMinY; gy <= visMaxY; gy += pitch) {
          ctx.fillRect(gx - dotR * 0.5, gy - dotR * 0.5, dotR, dotR);
        }
      }
    }

    // Crisp engineering schematic number/letter zone border (1–6 across, A–D down; no title block)
    if (hasBorder) {
      const innerW = sheetW - m * 2;
      const innerH = sheetH - m * 2;
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = Math.max(0.95, 1.15 / Math.max(scale, 0.6));
      ctx.strokeRect(0, 0, sheetW, sheetH);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = Math.max(1.1, 1.35 / Math.max(scale, 0.6));
      ctx.strokeRect(m, m, innerW, innerH);

      // Zone divider ticks & labels (1..6 horizontally, A..D vertically)
      const cols = 6;
      const rows = 4;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = Math.max(0.75, 0.9 / Math.max(scale, 0.6));
      ctx.fillStyle = '#475569';
      const zoneFontPx = Math.max(8, Math.min(11.5, m * 0.52));
      ctx.font = `600 ${zoneFontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let c = 0; c < cols; c++) {
        const x = m + ((c + 0.5) * innerW) / cols;
        ctx.fillText(String(c + 1), x, m * 0.52);
        ctx.fillText(String(c + 1), x, sheetH - m * 0.48);
        if (c > 0) {
          const txMark = m + (c * innerW) / cols;
          ctx.beginPath();
          ctx.moveTo(txMark, 0); ctx.lineTo(txMark, m);
          ctx.moveTo(txMark, sheetH - m); ctx.lineTo(txMark, sheetH);
          ctx.stroke();
        }
      }
      for (let r = 0; r < rows; r++) {
        const y = m + ((r + 0.5) * innerH) / rows;
        const ch = String.fromCharCode(65 + r);
        ctx.fillText(ch, m * 0.5, y);
        ctx.fillText(ch, sheetW - m * 0.5, y);
        if (r > 0) {
          const tyMark = m + (r * innerH) / rows;
          ctx.beginPath();
          ctx.moveTo(0, tyMark); ctx.lineTo(m, tyMark);
          ctx.moveTo(sheetW - m, tyMark); ctx.lineTo(sheetW, tyMark);
          ctx.stroke();
        }
      }
    }

    const p = sheet.primitives || {};
    const lwMap = (w) => (w === 0 ? 0.7 : w === 1 ? 1.2 : w === 2 ? 2.2 : 3.2);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Hierarchical Sheet Symbols (drawn behind wires/entries)
    for (const [x1, y1, x2, y2, stroke, fill, name] of p.sheetBlocks || []) {
      const rx = Math.min(x1, x2);
      const ry = Math.min(toY(y1), toY(y2));
      const rw = Math.abs(x2 - x1);
      const rh = Math.abs(y2 - y1);
      ctx.fillStyle = fill || '#bbf7d0';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = stroke || '#166534';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(rx, ry, rw, rh);

      if (name) {
        ctx.fillStyle = '#0f172a';
        ctx.font = '600 10.5px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(name, rx + 2, ry - 4);
      }
    }

    // 1b. Blankets (dashed grouping outlines)
    for (const [pts, color] of p.blankets || []) {
      if (!pts || pts.length < 3) continue;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0][0], toY(pts[0][1]));
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], toY(pts[i][1]));
      ctx.closePath();
      ctx.strokeStyle = color || '#ef4444';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.restore();
    }

    // 1c. Signal Harness Connectors (RECORD=215) + Entries (RECORD=216)
    for (const [x1, y1, x2, y2, stroke, fill, primaryPos, side] of p.harnesses || []) {
      const rx = Math.min(x1, x2);
      const ry = Math.min(toY(y1), toY(y2));
      const rw = Math.abs(x2 - x1);
      const rh = Math.abs(y2 - y1);
      ctx.fillStyle = fill || '#bbf7d0';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = stroke || '#166534';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(rx, ry, rw, rh);

      // Triangular primary harness connection notch on Left (side=0) or Right (side=1)
      const py = ry + primaryPos;
      const px = side === 1 ? rx + rw : rx;
      const dir = side === 1 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + dir * 6, py - 4);
      ctx.lineTo(px + dir * 6, py + 4);
      ctx.closePath();
      ctx.fillStyle = stroke || '#166534';
      ctx.fill();
    }

    for (const [x, y, side, name, stroke, textColor] of p.harnessEntries || []) {
      const cy = toY(y);
      const dir = side === 1 ? -1 : 1;
      ctx.strokeStyle = stroke || '#0369a1';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, cy);
      ctx.lineTo(x + dir * 5, cy);
      ctx.stroke();

      if (name && scale > 0.22) {
        ctx.fillStyle = textColor || '#0f172a';
        ctx.font = '7.5px sans-serif';
        ctx.textAlign = side === 1 ? 'right' : 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(name, x + dir * 7, cy);
      }
    }

    // 2. Rectangles, RoundRects, Notes
    for (const [x1, y1, x2, y2, stroke, fill, width, radius] of p.rects || []) {
      const rx = Math.min(x1, x2);
      const ry = Math.min(toY(y1), toY(y2));
      const rw = Math.abs(x2 - x1);
      const rh = Math.abs(y2 - y1);
      if (radius > 0) {
        drawRoundRect(ctx, rx, ry, rw, rh, radius);
      } else {
        ctx.beginPath();
        ctx.rect(rx, ry, rw, rh);
      }
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lwMap(width);
        ctx.stroke();
      }
    }

    // 3. Polygons & Polylines
    for (const [pts, color, width, closed, fill] of p.polylines || []) {
      if (!pts || pts.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], toY(pts[0][1]));
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], toY(pts[i][1]));
      if (closed) ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      ctx.strokeStyle = color || '#800000';
      ctx.lineWidth = lwMap(width);
      ctx.stroke();
    }

    // 4. Arcs & Ellipses
    for (const [cx, cy, rx, ry, startDeg, endDeg, stroke, fill, width] of p.arcs || []) {
      ctx.beginPath();
      // In Y-down canvas, negate angles and draw counter-clockwise
      const sa = (-startDeg * Math.PI) / 180;
      const ea = (-endDeg * Math.PI) / 180;
      const full = Math.abs(endDeg - startDeg) >= 359.5 || startDeg === endDeg;
      ctx.ellipse(cx, toY(cy), Math.max(rx, 0.2), Math.max(ry, 0.2), 0, full ? 0 : sa, full ? Math.PI * 2 : ea, !full);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      ctx.strokeStyle = stroke || '#800000';
      ctx.lineWidth = lwMap(width);
      ctx.stroke();
    }

    // 5. Beziers
    for (const [pts, color, width] of p.beziers || []) {
      if (!pts || pts.length < 4) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], toY(pts[0][1]));
      for (let i = 1; i + 2 < pts.length; i += 3) {
        ctx.bezierCurveTo(
          pts[i][0], toY(pts[i][1]),
          pts[i + 1][0], toY(pts[i + 1][1]),
          pts[i + 2][0], toY(pts[i + 2][1])
        );
      }
      ctx.strokeStyle = color || '#800000';
      ctx.lineWidth = lwMap(width);
      ctx.stroke();
    }

    // 6. Lines & Bus Entries
    for (const [x1, y1, x2, y2, color, width] of p.lines || []) {
      ctx.beginPath();
      ctx.moveTo(x1, toY(y1));
      ctx.lineTo(x2, toY(y2));
      ctx.strokeStyle = color || '#800000';
      ctx.lineWidth = lwMap(width);
      ctx.stroke();
    }

    // 7. Wires & Buses
    for (const [pts, color, width, isBus] of p.wires || []) {
      if (!pts || pts.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], toY(pts[0][1]));
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], toY(pts[i][1]));
      ctx.strokeStyle = color || (isBus ? '#1d4ed8' : '#000080');
      ctx.lineWidth = isBus ? Math.max(lwMap(width), 2.6) : lwMap(width);
      ctx.stroke();
    }

    // 8. Component Pins (skip line draw for zero-length pins like test points & mounting holes)
    for (const [x, y, len, orient, name, desig, showName, showDesig, color] of p.pins || []) {
      const dx = orient === 0 ? len : orient === 2 ? -len : 0;
      const dy = orient === 1 ? len : orient === 3 ? -len : 0;
      const x2 = x + dx;
      const y2 = y + dy;
      if (len > 0) {
        ctx.beginPath();
        ctx.moveTo(x, toY(y));
        ctx.lineTo(x2, toY(y2));
        ctx.strokeStyle = color || '#0f172a';
        ctx.lineWidth = 1.15;
        ctx.stroke();
      }

      // Pin labels (only when scale is large enough to stay crisp)
      if (scale > 0.25) {
        ctx.fillStyle = '#1e293b';
        ctx.font = '8px sans-serif';
        if (showName && name) {
          ctx.save();
          ctx.translate(x, toY(y));
          if (orient === 0) { ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(name, -3, 0); }
          else if (orient === 2) { ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(name, 3, 0); }
          else if (orient === 1) { ctx.rotate(-Math.PI / 2); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(name, -3, 0); }
          else { ctx.rotate(-Math.PI / 2); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(name, 3, 0); }
          ctx.restore();
        }
        if (showDesig && desig && len > 0) {
          ctx.fillStyle = '#475569';
          ctx.font = '7.5px monospace';
          ctx.save();
          ctx.translate((x + x2) * 0.5, toY((y + y2) * 0.5));
          if (orient === 1 || orient === 3) ctx.rotate(-Math.PI / 2);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(desig, 0, -2);
          ctx.restore();
        }
      }
    }

    // 9. Sheet Entries (properly oriented on Left=0, Right=1, Top=2, Bottom=3 edges)
    for (const [x, y, side, , name, stroke, fill] of p.sheetEntries || []) {
      const cy = toY(y);
      ctx.save();
      ctx.translate(x, cy);
      // Rotate so local +X always points INTO the sheet symbol interior
      if (side === 1) ctx.rotate(Math.PI);
      else if (side === 2) ctx.rotate(Math.PI / 2);
      else if (side === 3) ctx.rotate(-Math.PI / 2);

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(4.5, -3);
      ctx.lineTo(11, -3);
      ctx.lineTo(11, 3);
      ctx.lineTo(4.5, 3);
      ctx.closePath();
      ctx.fillStyle = fill || '#fde68a';
      ctx.fill();
      ctx.strokeStyle = stroke || '#800000';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      if (name && scale > 0.22) {
        ctx.save();
        ctx.fillStyle = '#0f172a';
        ctx.font = '8px sans-serif';
        if (side === 0) {
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(name, x + 13.5, cy);
        } else if (side === 1) {
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(name, x - 13.5, cy);
        } else if (side === 2) {
          ctx.translate(x, cy + 13.5);
          ctx.rotate(-Math.PI / 2);
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(name, 0, 0);
        } else {
          ctx.translate(x, cy - 13.5);
          ctx.rotate(-Math.PI / 2);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(name, 0, 0);
        }
        ctx.restore();
      }
    }

    // 10. Ports (horizontal styles 0..3 & vertical styles 4..7)
    for (const [x, y, w, h, style, , name, stroke, fill, textColor] of p.ports || []) {
      const cy = toY(y);
      const isVertical = style >= 4;
      const half = Math.max((h || 10) * 0.5, 4);
      const pw = Math.max(w || 36, 20);
      const tip = Math.min(half, 5.5);

      ctx.save();
      ctx.translate(x, cy);
      if (isVertical) ctx.rotate(-Math.PI / 2);

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(tip, -half);
      ctx.lineTo(pw - tip, -half);
      ctx.lineTo(pw, 0);
      ctx.lineTo(pw - tip, half);
      ctx.lineTo(tip, half);
      ctx.closePath();
      ctx.fillStyle = fill || '#fde68a';
      ctx.fill();
      ctx.strokeStyle = stroke || '#800000';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      if (name) {
        ctx.fillStyle = textColor || '#0f172a';
        ctx.font = '8.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(name, pw * 0.5, 0.5, Math.max(pw - tip * 1.8, 12));
      }
      ctx.restore();
    }

    // 11. Power Ports (GND / VCC symbols)
    for (const [x, y, orient, style, text, showText, color] of p.powerPorts || []) {
      const cy = toY(y);
      ctx.save();
      ctx.translate(x, cy);
      const rot = (orient & 3) * (-Math.PI / 2);
      ctx.rotate(rot);
      ctx.strokeStyle = color || '#800000';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(10, 0);
      if (style === 4 || /gnd|vss|earth/i.test(text || '')) {
        // Power ground bars
        ctx.moveTo(10, -8); ctx.lineTo(10, 8);
        ctx.moveTo(13, -5); ctx.lineTo(13, 5);
        ctx.moveTo(16, -2.5); ctx.lineTo(16, 2.5);
      } else {
        // Bar / rail symbol
        ctx.moveTo(10, -6); ctx.lineTo(10, 6);
      }
      ctx.stroke();
      ctx.restore();

      if (showText && text) {
        ctx.fillStyle = color || '#800000';
        ctx.font = 'bold 8.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = orient === 3 ? 'top' : 'bottom';
        const offsetY = orient === 3 ? 19 : orient === 1 ? -14 : -5;
        const offsetX = orient === 0 ? 18 : orient === 2 ? -18 : 0;
        ctx.fillText(text, x + offsetX, cy + offsetY);
      }
    }

    // 12. Junction Dots
    for (const [x, y, color] of p.junctions || []) {
      ctx.beginPath();
      ctx.arc(x, toY(y), 2.3, 0, Math.PI * 2);
      ctx.fillStyle = color || '#000080';
      ctx.fill();
    }

    // 13. No-ERC Markers
    for (const [x, y, color] of p.noErcs || []) {
      const cy = toY(y);
      ctx.strokeStyle = color || '#dc2626';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x - 3.5, cy - 3.5); ctx.lineTo(x + 3.5, cy + 3.5);
      ctx.moveTo(x + 3.5, cy - 3.5); ctx.lineTo(x - 3.5, cy + 3.5);
      ctx.stroke();
    }

    // 14. Text Annotations, Net Labels & Designators (full Altium 9-point justification support)
    if (scale > 0.16) {
      const H_ALIGN = ['left', 'center', 'right'];
      const V_BASE = ['bottom', 'middle', 'top'];
      for (const [x, y, txt, size, rot, color, align, bold] of p.texts || []) {
        if (!txt) continue;
        ctx.save();
        ctx.translate(x, toY(y));
        if (rot) ctx.rotate((-rot * Math.PI) / 180);
        const fontPx = Math.max(7, Math.min(26, (size || 10) * 0.92));
        ctx.font = `${bold ? '600 ' : ''}${fontPx}px sans-serif`;
        ctx.fillStyle = color || '#1e293b';
        let vIdx = 0;
        if (typeof align === 'number') {
          ctx.textAlign = H_ALIGN[align % 3] || 'left';
          vIdx = Math.floor(align / 3);
          ctx.textBaseline = V_BASE[vIdx] || 'bottom';
        } else {
          ctx.textAlign = 'left';
          vIdx = align === 'left-top' ? 2 : 0;
          ctx.textBaseline = vIdx === 2 ? 'top' : 'bottom';
        }
        const lines = String(txt).split('\n');
        const lineH = fontPx * 1.25;
        lines.forEach((line, li) => {
          const ly =
            vIdx === 1
              ? (li - (lines.length - 1) * 0.5) * lineH
              : vIdx === 0
              ? (li - (lines.length - 1)) * lineH
              : li * lineH;
          ctx.fillText(line, 0, ly);
        });
        ctx.restore();
      }

      // 15. Word-wrapped & clipped Sticky Notes / Text Frames (RECORD=28 & RECORD=209)
      for (const [x1, y1, x2, y2, txt, size, color, hAlign, bold, margin] of p.textBoxes || []) {
        if (!txt) continue;
        const rx = Math.min(x1, x2);
        const ry = Math.min(toY(y1), toY(y2));
        const rw = Math.abs(x2 - x1);
        const rh = Math.abs(y2 - y1);
        if (rw < 6 || rh < 6) continue;

        const padX = Math.min(margin || 4, Math.max(2, rw * 0.08));
        const padY = Math.min(margin || 4, Math.max(1.5, rh * 0.14));
        const maxW = Math.max(rw - padX * 2, 8);
        const maxH = Math.max(rh - padY * 2, 6);

        ctx.save();
        ctx.beginPath();
        ctx.rect(rx + 1, ry + 1, Math.max(rw - 2, 1), Math.max(rh - 2, 1));
        ctx.clip();

        let fontPx = Math.max(6.2, Math.min(18, (size || 10) * 0.86));
        const minFontPx = 4.6;
        let wrapped = [];
        let lineH = fontPx * 1.22;

        while (fontPx >= minFontPx) {
          ctx.font = `${bold ? '600 ' : ''}${fontPx}px sans-serif`;
          wrapped = wrapBoxText(ctx, txt, maxW);
          lineH = fontPx * 1.22;
          if (wrapped.length * lineH <= maxH + 0.5 || fontPx <= minFontPx) break;
          fontPx = Math.max(minFontPx, fontPx - 0.5);
        }

        ctx.fillStyle = color || '#1e293b';
        ctx.textAlign = hAlign === 1 ? 'center' : hAlign === 2 ? 'right' : 'left';
        ctx.textBaseline = 'top';

        const anchorX =
          hAlign === 1 ? rx + rw * 0.5 : hAlign === 2 ? rx + rw - padX : rx + padX;
        const totalH = wrapped.length * lineH;
        const startY = ry + padY + Math.max(0, (maxH - totalH) * 0.5);

        for (let li = 0; li < wrapped.length; li++) {
          const ly = startY + li * lineH;
          if (ly > ry + rh) break;
          ctx.fillText(wrapped[li], anchorX, ly);
        }
        ctx.restore();
      }
    }

    ctx.restore();
  }, [sheet]);

  const scheduleRender = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      render();
    });
  }, [render]);

  const fitView = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sheet) return;
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    if (cssW <= 0 || cssH <= 0) return;
    const pad = cssW >= 640 ? 16 : 10;
    const availW = Math.max(cssW - pad * 2, 160);
    const availH = Math.max(cssH - pad * 2, 160);
    const s = Math.min(availW / (sheet.width || 1500), availH / (sheet.height || 950));
    fitScaleRef.current = s;
    viewRef.current = {
      scale: s,
      tx: pad + (availW - (sheet.width || 1500) * s) * 0.5,
      ty: pad + (availH - (sheet.height || 950) * s) * 0.5,
    };
    syncTouchAction();
    render();
  }, [sheet, render, syncTouchAction]);

  const zoomAt = useCallback(
    (factor, clientX, clientY) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const px = clientX !== undefined ? clientX - rect.left : rect.width * 0.5;
      const py = clientY !== undefined ? clientY - rect.top : rect.height * 0.5;
      const v = viewRef.current;
      const nextScale = Math.max(0.08, Math.min(12, v.scale * factor));
      const ratio = nextScale / v.scale;
      v.tx = px - (px - v.tx) * ratio;
      v.ty = py - (py - v.ty) * ratio;
      v.scale = nextScale;
      syncTouchAction();
      scheduleRender();
    },
    [scheduleRender, syncTouchAction]
  );

  useImperativeHandle(
    ref,
    () => ({
      fitView,
      zoomIn: () => zoomAt(1.28),
      zoomOut: () => zoomAt(1 / 1.28),
    }),
    [fitView, zoomAt]
  );

  useLayoutEffect(() => {
    fitView();
  }, [fitView]);

  useEffect(() => {
    const ro = new ResizeObserver(() => scheduleRender());
    if (containerRef.current) ro.observe(containerRef.current);
    return () => {
      ro.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [scheduleRender]);

  // Non-passive wheel zoom & 2-finger pinch guard while letting 1-finger touch scroll the page at fit zoom
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      zoomAt(factor, e.clientX, e.clientY);
    };
    const onTouchStart = (e) => {
      if (e.touches.length >= 2) e.preventDefault();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
    };
  }, [zoomAt]);

  const onPointerDown = (e) => {
    const d = dragRef.current;
    d.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const isTouch = e.pointerType === 'touch';
    const isZoomed = viewRef.current.scale > fitScaleRef.current * 1.04;

    if (d.pointers.size === 1) {
      if (isTouch && !isZoomed) {
        d.active = false;
        return;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      d.active = true;
      d.x = e.clientX;
      d.y = e.clientY;
    } else if (d.pointers.size === 2) {
      if (containerRef.current) containerRef.current.style.touchAction = 'none';
      for (const pid of d.pointers.keys()) {
        try {
          e.currentTarget.setPointerCapture(pid);
        } catch {
          // ignore if pointer already ended
        }
      }
      const [a, b] = [...d.pointers.values()];
      d.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      d.x = (a.x + b.x) * 0.5;
      d.y = (a.y + b.y) * 0.5;
    }
  };

  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d.pointers.has(e.pointerId)) return;
    d.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (d.pointers.size === 2) {
      const [a, b] = [...d.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const midX = (a.x + b.x) * 0.5;
      const midY = (a.y + b.y) * 0.5;
      viewRef.current.tx += midX - d.x;
      viewRef.current.ty += midY - d.y;
      d.x = midX;
      d.y = midY;
      if (d.pinchDist > 4 && dist > 4) {
        zoomAt(dist / d.pinchDist, midX, midY);
      }
      d.pinchDist = dist;
    } else if (d.active) {
      viewRef.current.tx += e.clientX - d.x;
      viewRef.current.ty += e.clientY - d.y;
      d.x = e.clientX;
      d.y = e.clientY;
      scheduleRender();
    }
  };

  const onPointerUp = (e) => {
    const d = dragRef.current;
    d.pointers.delete(e.pointerId);
    if (d.pointers.size < 2) d.pinchDist = 0;
    const isZoomed = viewRef.current.scale > fitScaleRef.current * 1.04;
    if (d.pointers.size === 1) {
      const [rem] = [...d.pointers.values()];
      d.active = e.pointerType !== 'touch' || isZoomed;
      d.x = rem.x;
      d.y = rem.y;
    } else if (d.pointers.size === 0) {
      d.active = false;
      syncTouchAction();
    }
  };

  return (
    <div ref={containerRef} className="w-full h-full relative touch-pan-y select-none">
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={fitView}
        className="w-full h-full block cursor-grab active:cursor-grabbing"
      />
    </div>
  );
});

export default SchCanvas;
