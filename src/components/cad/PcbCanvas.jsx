import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';

const LAYER_COLORS = {
  top: '#ef4444',
  bottom: '#3b82f6',
  mid1: '#c084fc',
  mid2: '#22c55e',
  mid3: '#22d3ee',
  mid4: '#f472b6',
  mid5: '#a78bfa',
  mid6: '#38bdf8',
  plane1: '#10b981',
  plane2: '#14b8a6',
  'top-overlay': '#facc15',
  'bottom-overlay': '#a3e635',
  multi: '#cbd5e1',
  keepout: '#e879f9',
};

const DRAW_ORDER = [
  'bottom',
  'plane2',
  'plane1',
  'mid6',
  'mid5',
  'mid4',
  'mid3',
  'mid2',
  'mid1',
  'top',
  'multi',
];

function drawPadShape(ctx, shape, sx, sy) {
  const hw = sx * 0.5;
  const hh = sy * 0.5;
  ctx.beginPath();
  if (shape === 1) {
    // Round / oblong slot
    if (Math.abs(sx - sy) < 0.02) {
      ctx.arc(0, 0, hw, 0, Math.PI * 2);
    } else {
      const r = Math.min(hw, hh);
      ctx.roundRect(-hw, -hh, sx, sy, r);
    }
  } else if (shape === 3) {
    // Octagonal
    const c = Math.min(hw, hh) * 0.42;
    ctx.moveTo(-hw + c, -hh);
    ctx.lineTo(hw - c, -hh);
    ctx.lineTo(hw, -hh + c);
    ctx.lineTo(hw, hh - c);
    ctx.lineTo(hw - c, hh);
    ctx.lineTo(-hw + c, hh);
    ctx.lineTo(-hw, hh - c);
    ctx.lineTo(-hw, -hh + c);
    ctx.closePath();
  } else if (shape === 9) {
    // Rounded rectangle
    ctx.roundRect(-hw, -hh, sx, sy, Math.min(hw, hh) * 0.35);
  } else {
    // Rectangular
    ctx.rect(-hw, -hh, sx, sy);
  }
  ctx.fill();
}

/**
 * Interactive 2D PCB Layout viewer for native Altium `.PcbDoc` data.
 * - Smooth pan + cursor-centered zoom (mouse & touch pinch-zoom), no selection.
 * - Signal layer filtering; Multi-Layer (THT) pads/vias and board outline always visible.
 * - Large GND/power pours removed; smaller copper polygons rendered in draft/low-opacity mode.
 */
const PcbCanvas = forwardRef(function PcbCanvas({ pcb, visibleLayers }, ref) {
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

  // Memoize layer-indexed primitives & colors once per board so pan/zoom frames do zero allocations
  const indexed = useMemo(() => {
    if (!pcb) return null;
    const p = pcb.primitives || {};
    const byLayer = (arr) => {
      const map = new Map();
      for (const item of arr || []) {
        const lid = item[0];
        let list = map.get(lid);
        if (!list) {
          list = [];
          map.set(lid, list);
        }
        list.push(item);
      }
      return map;
    };
    const orderedLayers = [...DRAW_ORDER];
    const colorMap = new Map(Object.entries(LAYER_COLORS));
    for (const l of pcb.layers || []) {
      if (!orderedLayers.includes(l.id)) orderedLayers.push(l.id);
      if (l.color) colorMap.set(l.id, l.color);
    }
    return {
      orderedLayers,
      colorMap,
      regionsByLayer: byLayer(p.regions),
      fillsByLayer: byLayer(p.fills),
      tracksByLayer: byLayer(p.tracks),
      arcsByLayer: byLayer(p.arcs),
      padsByLayer: byLayer(p.pads),
    };
  }, [pcb]);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !pcb || !indexed) return;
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
    // Elevated slate CAD viewport backdrop that separates cleanly from the dark page void
    ctx.fillStyle = '#0c121b';
    ctx.fillRect(0, 0, cssW, cssH);

    // Subtle CAD dot-matrix grid for visual boundary cues even at low mobile brightness
    ctx.fillStyle = 'rgba(148, 163, 184, 0.075)';
    const gridPitch = 28;
    for (let gx = gridPitch * 0.5; gx < cssW; gx += gridPitch) {
      for (let gy = gridPitch * 0.5; gy < cssH; gy += gridPitch) {
        ctx.fillRect(gx, gy, 1.15, 1.15);
      }
    }

    const { scale, tx, ty } = viewRef.current;
    const { minX, minY, maxX, maxY } = pcb.bounds;
    const toX = (x) => x - minX;
    const toY = (y) => maxY - y;
    const layerVisible = (id) => {
      if (id === 'multi') return true; // Multi-Layer THT pads & vias are always shown
      return visibleLayers ? visibleLayers[id] !== false : true;
    };
    const layerColor = (id) => indexed.colorMap.get(id) || '#94a3b8';

    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(scale, scale);

    // 1. Dark PCB substrate fill from Board Outline
    const outline = pcb.boardOutline || [];
    if (outline.length >= 3) {
      ctx.beginPath();
      ctx.moveTo(toX(outline[0][0]), toY(outline[0][1]));
      for (let i = 1; i < outline.length; i++) {
        ctx.lineTo(toX(outline[i][0]), toY(outline[i][1]));
      }
      ctx.closePath();
      ctx.fillStyle = '#121820';
      ctx.fill();
    } else {
      ctx.fillStyle = '#121820';
      ctx.fillRect(0, 0, Math.max(maxX - minX, 1), Math.max(maxY - minY, 1));
    }

    const p = pcb.primitives || {};
    const {
      orderedLayers,
      regionsByLayer,
      fillsByLayer,
      tracksByLayer,
      arcsByLayer,
      padsByLayer,
    } = indexed;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const lid of orderedLayers) {
      if (!layerVisible(lid)) continue;
      const color = layerColor(lid);

      // A. Small local / power polygons — always rendered in draft / low-opacity mode
      const layerRegions = regionsByLayer.get(lid);
      if (layerRegions) {
        for (const [, pts] of layerRegions) {
          if (!pts || pts.length < 3) continue;
          ctx.beginPath();
          ctx.moveTo(toX(pts[0][0]), toY(pts[0][1]));
          for (let i = 1; i < pts.length; i++) {
            ctx.lineTo(toX(pts[i][0]), toY(pts[i][1]));
          }
          ctx.closePath();

          ctx.save();
          ctx.globalAlpha = 0.14;
          ctx.fillStyle = color;
          ctx.fill();
          ctx.globalAlpha = 0.55;
          ctx.strokeStyle = color;
          ctx.lineWidth = Math.max(0.08, 1.05 / scale);
          ctx.setLineDash([Math.max(0.35, 4 / scale), Math.max(0.25, 2.5 / scale)]);
          ctx.stroke();
          ctx.restore();
        }
      }

      // B. Fills (solid rectangular copper fills)
      const layerFills = fillsByLayer.get(lid);
      if (layerFills) {
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.85;
        for (const [, x1, y1, x2, y2, rot] of layerFills) {
          const cx = toX((x1 + x2) * 0.5);
          const cy = toY((y1 + y2) * 0.5);
          const w = Math.abs(x2 - x1);
          const h = Math.abs(y2 - y1);
          ctx.save();
          ctx.translate(cx, cy);
          if (rot) ctx.rotate((-rot * Math.PI) / 180);
          ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      }

      // C. Tracks
      const layerTracks = tracksByLayer.get(lid);
      if (layerTracks) {
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.94;
        for (const [, x1, y1, x2, y2, width] of layerTracks) {
          ctx.lineWidth = Math.max(width || 0.12, 0.7 / scale);
          ctx.beginPath();
          ctx.moveTo(toX(x1), toY(y1));
          ctx.lineTo(toX(x2), toY(y2));
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      // D. Arcs
      const layerArcs = arcsByLayer.get(lid);
      if (layerArcs) {
        ctx.strokeStyle = color;
        for (const [, cx, cy, rad, sa, ea, width] of layerArcs) {
          ctx.lineWidth = Math.max(width || 0.12, 0.7 / scale);
          const startRad = (-sa * Math.PI) / 180;
          const endRad = (-ea * Math.PI) / 180;
          const full = Math.abs(ea - sa) >= 359.5 || sa === ea;
          ctx.beginPath();
          ctx.arc(toX(cx), toY(cy), rad, full ? 0 : startRad, full ? Math.PI * 2 : endRad, !full);
          ctx.stroke();
        }
      }

      // E. Pads on this layer
      const layerPads = padsByLayer.get(lid);
      if (layerPads) {
        for (const [, x, y, sx, sy, shape, rot, hole] of layerPads) {
          ctx.save();
          ctx.translate(toX(x), toY(y));
          if (rot) ctx.rotate((-rot * Math.PI) / 180);
          ctx.fillStyle = lid === 'multi' ? '#38bdf8' : color;
          drawPadShape(ctx, shape, sx, sy);
          if (hole > 0) {
            ctx.beginPath();
            ctx.arc(0, 0, hole * 0.5, 0, Math.PI * 2);
            ctx.fillStyle = '#070a0f';
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // F. Vias (always drawn on multi layer)
      if (lid === 'multi' && p.vias?.length) {
        for (const [x, y, diam, hole] of p.vias) {
          const vx = toX(x);
          const vy = toY(y);
          ctx.beginPath();
          ctx.arc(vx, vy, diam * 0.5, 0, Math.PI * 2);
          ctx.fillStyle = '#cbd5e1';
          ctx.fill();
          if (hole > 0) {
            ctx.beginPath();
            ctx.arc(vx, vy, hole * 0.5, 0, Math.PI * 2);
            ctx.fillStyle = '#070a0f';
            ctx.fill();
          }
        }
      }
    }

    // 2. Crisp board perimeter derived strictly from Keep-Out geometry (or curved Board6 outline fallback)
    const ko = pcb.keepout;
    const hasKeepout = (ko?.tracks?.length || 0) + (ko?.arcs?.length || 0) > 0;
    ctx.strokeStyle = 'rgba(232, 121, 249, 0.58)';
    ctx.lineWidth = Math.max(0.14, 1.35 / scale);
    if (hasKeepout) {
      for (const [x1, y1, x2, y2] of ko.tracks || []) {
        ctx.beginPath();
        ctx.moveTo(toX(x1), toY(y1));
        ctx.lineTo(toX(x2), toY(y2));
        ctx.stroke();
      }
      for (const [cx, cy, rad, sa, ea] of ko.arcs || []) {
        const startRad = (-sa * Math.PI) / 180;
        const endRad = (-ea * Math.PI) / 180;
        const full = Math.abs(ea - sa) >= 359.5 || sa === ea;
        ctx.beginPath();
        ctx.arc(toX(cx), toY(cy), rad, full ? 0 : startRad, full ? Math.PI * 2 : endRad, !full);
        ctx.stroke();
      }
    } else if (outline.length >= 3) {
      ctx.beginPath();
      ctx.moveTo(toX(outline[0][0]), toY(outline[0][1]));
      for (let i = 1; i < outline.length; i++) {
        ctx.lineTo(toX(outline[i][0]), toY(outline[i][1]));
      }
      ctx.closePath();
      ctx.stroke();
    }

    ctx.restore();
  }, [pcb, indexed, visibleLayers]);

  const scheduleRender = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      render();
    });
  }, [render]);

  const fitView = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !pcb?.bounds) return;
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    if (cssW <= 0 || cssH <= 0) return;
    const bw = Math.max(pcb.bounds.maxX - pcb.bounds.minX, 1);
    const bh = Math.max(pcb.bounds.maxY - pcb.bounds.minY, 1);
    const padX = cssW >= 640 ? 28 : 16;
    const padY = cssW >= 640 ? 24 : 16;
    const availW = Math.max(cssW - padX * 2, 120);
    const availH = Math.max(cssH - padY * 2, 120);
    const s = Math.min(availW / bw, availH / bh) * 0.9;
    fitScaleRef.current = s;
    viewRef.current = {
      scale: s,
      tx: (cssW - bw * s) * 0.5,
      ty: (cssH - bh * s) * 0.5,
    };
    syncTouchAction();
    render();
  }, [pcb, render, syncTouchAction]);

  const zoomAt = useCallback(
    (factor, clientX, clientY) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const px = clientX !== undefined ? clientX - rect.left : rect.width * 0.5;
      const py = clientY !== undefined ? clientY - rect.top : rect.height * 0.5;
      const v = viewRef.current;
      const nextScale = Math.max(0.4, Math.min(220, v.scale * factor));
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
      zoomIn: () => zoomAt(1.32),
      zoomOut: () => zoomAt(1 / 1.32),
    }),
    [fitView, zoomAt]
  );

  // Re-fit synchronously before paint when PCB changes; re-render when layer toggles change
  useLayoutEffect(() => {
    fitView();
  }, [pcb, fitView]);

  useEffect(() => {
    scheduleRender();
  }, [visibleLayers, scheduleRender]);

  useEffect(() => {
    const ro = new ResizeObserver(() => scheduleRender());
    if (containerRef.current) ro.observe(containerRef.current);
    return () => {
      ro.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [scheduleRender]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY);
    };
    // Prevent native browser page-zoom on 2-finger pinch so pinch always zooms the board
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
      // Allow single-finger vertical page scroll on mobile while at default fit zoom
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

export default PcbCanvas;
