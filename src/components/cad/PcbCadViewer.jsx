import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FileCode2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { loadCadJson, loadCadManifest } from './cadLoader';
import SchCanvas from './SchCanvas';
import PcbCanvas from './PcbCanvas';

const StepViewer3D = lazy(() => import('./StepViewer3D'));

const HIDE_BOTTOM_3D_VIEW = new Set(['buck-converter', 'battery-pack-boards']);

function flattenHierarchy(nodes, out = []) {
  for (const n of nodes || []) {
    out.push(n);
    if (n.children?.length) flattenHierarchy(n.children, out);
  }
  return out;
}

/**
 * Altium-inspired interactive PCB CAD viewer (PCB | Schematic | 3D).
 * Loads pre-baked native Altium `.SchDoc`, `.PcbDoc`, and colored `.step` assets
 * from `public/cad-baked/<projectId>/`.
 */
export default function PcbCadViewer({ projectId, title }) {
  const activeCanvasRef = useRef(null);
  const sheetStripRef = useRef(null);

  const [manifest, setManifest] = useState(undefined); // undefined = loading, null = not built yet
  const [tab, setTab] = useState('pcb');

  // Schematic state
  const [schData, setSchData] = useState(null);
  const [schError, setSchError] = useState(false);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [stripScroll, setStripScroll] = useState({ overflow: false, left: false, right: false });

  // PCB layout state
  const [pcbData, setPcbData] = useState(null);
  const [pcbError, setPcbError] = useState(false);
  const [visibleLayers, setVisibleLayers] = useState({});

  // 3D camera view preset state
  const [view3d, setView3d] = useState('iso');

  const selectTab = (nextTab) => {
    setTab(nextTab);
    if (nextTab === '3d') setView3d('iso');
  };

  // Load manifest on mount
  useEffect(() => {
    let alive = true;
    loadCadManifest(projectId).then((m) => {
      if (!alive) return;
      setManifest(m);
      if (m) {
        if (m.hasPcb) setTab('pcb');
        else if (m.has3d) setTab('3d');
        else if (m.hasSch) setTab('sch');
        if (m.hierarchy?.[0]?.index !== undefined) {
          setActiveSheetIdx(m.hierarchy[0].index);
        }
      }
    });
    return () => {
      alive = false;
    };
  }, [projectId]);

  const cacheVer = manifest?.updatedAt ? `?v=${encodeURIComponent(manifest.updatedAt)}` : '';

  // Lazy-fetch schematic payload when Schematic tab is opened
  useEffect(() => {
    if (tab !== 'sch' || !manifest?.hasSch || schData || schError) return;
    let alive = true;
    loadCadJson(`/cad-baked/${projectId}/sch.json.gz${cacheVer}`)
      .then((data) => {
        if (!alive) return;
        setSchData(data);
        if (data?.hierarchy?.[0]?.index !== undefined) {
          setActiveSheetIdx(data.hierarchy[0].index);
        }
      })
      .catch(() => {
        if (alive) setSchError(true);
      });
    return () => {
      alive = false;
    };
  }, [tab, manifest, projectId, cacheVer, schData, schError]);

  // Lazy-fetch PCB payload when PCB tab is opened
  useEffect(() => {
    if (tab !== 'pcb' || !manifest?.hasPcb || pcbData || pcbError) return;
    let alive = true;
    loadCadJson(`/cad-baked/${projectId}/pcb.json.gz${cacheVer}`)
      .then((data) => {
        if (!alive) return;
        setPcbData(data);
        const init = {};
        for (const l of data.layers || []) init[l.id] = true;
        setVisibleLayers(init);
      })
      .catch(() => {
        if (alive) setPcbError(true);
      });
    return () => {
      alive = false;
    };
  }, [tab, manifest, projectId, cacheVer, pcbData, pcbError]);

  const schLoading = tab === 'sch' && Boolean(manifest?.hasSch) && !schData && !schError;
  const pcbLoading = tab === 'pcb' && Boolean(manifest?.hasPcb) && !pcbData && !pcbError;

  const tabs = useMemo(() => {
    if (!manifest) return [];
    return [
      { id: 'pcb', label: 'PCB', available: manifest.hasPcb },
      { id: 'sch', label: 'Schematic', available: manifest.hasSch },
      { id: '3d', label: '3D', available: manifest.has3d },
    ].filter((t) => t.available);
  }, [manifest]);

  const activeSheet = schData?.sheets?.[activeSheetIdx] || schData?.sheets?.[0] || null;
  const hierarchy = useMemo(
    () => schData?.hierarchy || manifest?.hierarchy || [],
    [schData?.hierarchy, manifest?.hierarchy]
  );
  const flatSheets = useMemo(() => flattenHierarchy(hierarchy), [hierarchy]);
  const sheetCount = schData?.sheets?.length ?? manifest?.sheets?.length ?? flatSheets.length;
  const showSheetsBar = sheetCount > 1 && flatSheets.length > 0;

  // Track overflow & scrollability of the Altium-style schematic sheet strip
  const updateSheetStripState = useCallback(() => {
    const el = sheetStripRef.current;
    if (!el) return;
    const overflow = el.scrollWidth > el.clientWidth + 2;
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setStripScroll((prev) =>
      prev.overflow === overflow && prev.left === left && prev.right === right
        ? prev
        : { overflow, left, right }
    );
  }, []);

  useEffect(() => {
    if (tab !== 'sch' || !showSheetsBar) return;
    const el = sheetStripRef.current;
    if (!el) return;
    const raf = requestAnimationFrame(updateSheetStripState);
    const ro = new ResizeObserver(updateSheetStripState);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [tab, showSheetsBar, flatSheets.length, updateSheetStripState]);

  const scrollSheetStrip = (dir) => {
    const el = sheetStripRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(180, el.clientWidth * 0.45), behavior: 'smooth' });
  };

  // Strictly allow ONLY signal/copper layers in the bottom Signal Layers bar
  const pcbLayers = (pcbData?.layers || manifest?.pcbLayers || []).filter(
    (l) => l.id === 'top' || l.id === 'bottom' || l.id.startsWith('mid') || l.id.startsWith('plane')
  );

  // Still checking manifest
  if (manifest === undefined) {
    return (
      <section className="rounded-xl border border-white/[0.09] bg-[#06090e] h-[25rem] sm:h-[31rem] md:h-[35rem] flex items-center justify-center">
        <span className="font-mono text-xs tracking-[0.18em] uppercase text-neutral-500">
          Checking CAD files…
        </span>
      </section>
    );
  }

  // No CAD files dropped/compiled yet -> clean ready-to-drop shell
  if (!manifest || tabs.length === 0) {
    return (
      <section className="rounded-xl border border-white/[0.09] bg-[#06090e] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.07] bg-[#0a0f15]">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-neutral-400">
            <FileCode2 size={14} className="text-[#4ade80]" />
            <span>Interactive PCB Viewer</span>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-white/[0.04] p-0.5 text-[11px] font-mono text-neutral-500">
            <span className="px-2.5 py-1">PCB</span>
            <span className="px-2.5 py-1">Schematic</span>
            <span className="px-2.5 py-1">3D</span>
          </div>
        </div>
        <div className="px-6 py-12 text-center flex flex-col items-center gap-3">
          <p className="text-sm text-neutral-300 font-medium">
            Interactive schematic, PCB layout, and colored 3D STEP viewer ready for {title}
          </p>
          <p className="text-xs text-neutral-500 max-w-lg leading-relaxed">
            Copy your Altium <code className="text-neutral-300">.SchDoc</code>,{' '}
            <code className="text-neutral-300">.PcbDoc</code>, and colored{' '}
            <code className="text-neutral-300">.step</code> files into{' '}
            <code className="text-[#86efac]">public/cad/{projectId}/</code> and run{' '}
            <code className="text-neutral-300">npm run build-cad</code>.
          </p>
        </div>
      </section>
    );
  }

  const toggleLayer = (id) => {
    setVisibleLayers((prev) => ({ ...prev, [id]: prev[id] === false }));
  };

  const resetCurrentView = () => {
    if (tab === '3d') setView3d('iso');
    activeCanvasRef.current?.fitView?.();
  };

  const view3dOptions = [
    ['iso', 'Isometric'],
    ['top', 'Top'],
    ...(HIDE_BOTTOM_3D_VIEW.has(projectId) ? [] : [['bottom', 'Bottom']]),
  ];

  return (
    <section
      aria-label={`${title} interactive PCB CAD viewer`}
      className="rounded-xl border border-white/[0.09] bg-[#06090e] overflow-hidden flex flex-col h-[25rem] sm:h-[31rem] md:h-[35rem]"
    >
      {/* Top viewer toolbar: tabs left on mobile / centered on desktop + right ZoomIn/ZoomOut/Reset */}
      <div className="relative z-20 flex items-center justify-between gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 border-b border-white/[0.07] bg-[#0a0f15] shrink-0">
        <div className="hidden sm:block sm:flex-1" />

        <div
          role="tablist"
          aria-label="CAD view mode"
          className="flex items-center gap-0.5 rounded-lg bg-[#05080c] border border-white/[0.08] p-0.5 shrink-0"
        >
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => selectTab(t.id)}
                className={`px-2.5 sm:px-3.5 py-1 rounded-md font-mono text-[11px] tracking-wider transition-colors cursor-pointer border-none ${
                  active
                    ? 'bg-[#4ade80]/18 text-[#86efac] font-semibold'
                    : 'bg-transparent text-neutral-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Right Controls: Zoom In, Zoom Out, Reset */}
        <div className="flex items-center justify-end gap-0.5 sm:gap-1 sm:flex-1 shrink-0">
          <button
            type="button"
            onClick={() => activeCanvasRef.current?.zoomIn?.()}
            aria-label="Zoom in"
            title="Zoom in"
            className="p-1.5 rounded-md bg-transparent hover:bg-white/[0.07] text-neutral-400 hover:text-white border-none cursor-pointer transition-colors"
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            onClick={() => activeCanvasRef.current?.zoomOut?.()}
            aria-label="Zoom out"
            title="Zoom out"
            className="p-1.5 rounded-md bg-transparent hover:bg-white/[0.07] text-neutral-400 hover:text-white border-none cursor-pointer transition-colors"
          >
            <ZoomOut size={15} />
          </button>
          <button
            type="button"
            onClick={resetCurrentView}
            className="px-2 py-1 rounded-md bg-transparent hover:bg-white/[0.07] font-mono text-[11px] tracking-wide text-neutral-400 hover:text-white border-none cursor-pointer transition-colors"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Main Unobstructed Viewport Canvas Area */}
      <div className="relative flex-1 min-h-0 overflow-hidden bg-[#070a0f]">
        {/* SCHEMATIC VIEW */}
        {tab === 'sch' && (
          <>
            {schLoading && !activeSheet ? (
              <div className="w-full h-full flex items-center justify-center">
                <span className="font-mono text-xs tracking-[0.18em] uppercase text-[#4ade80]">
                  Loading schematic…
                </span>
              </div>
            ) : activeSheet ? (
              <SchCanvas ref={activeCanvasRef} sheet={activeSheet} />
            ) : null}
          </>
        )}

        {/* PCB 2D LAYOUT VIEW */}
        {tab === 'pcb' && (
          <>
            {pcbLoading && !pcbData ? (
              <div className="w-full h-full flex items-center justify-center">
                <span className="font-mono text-xs tracking-[0.18em] uppercase text-[#4ade80]">
                  Loading PCB layout…
                </span>
              </div>
            ) : pcbData ? (
              <PcbCanvas
                ref={activeCanvasRef}
                pcb={pcbData}
                visibleLayers={visibleLayers}
              />
            ) : null}
          </>
        )}

        {/* 3D COLORED STEP VIEW */}
        {tab === '3d' && manifest.has3d && (
          <Suspense
            fallback={
              <div className="w-full h-full flex items-center justify-center">
                <span className="font-mono text-xs tracking-[0.18em] uppercase text-[#4ade80]">
                  Initializing 3D viewer…
                </span>
              </div>
            }
          >
            <StepViewer3D
              ref={activeCanvasRef}
              url={`/cad-baked/${projectId}/board3d.cbin.gz${cacheVer}`}
              onUserInteract={() => setView3d(null)}
            />
          </Suspense>
        )}
      </div>

      {/* Unified Altium-style Bottom Control Strip (centered on mobile, left-aligned on desktop) */}
      {tab === 'pcb' && pcbLayers.length > 0 && (
        <div className="border-t border-white/[0.07] bg-[#0a0f15] px-2.5 sm:px-3 py-2 shrink-0 flex items-center overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 mx-auto sm:mx-0">
            {pcbLayers.map((layer) => {
              const checked = visibleLayers[layer.id] !== false;
              const shortName = layer.name.replace(/\s+Layer$/i, '');
              return (
                <button
                  key={layer.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => toggleLayer(layer.id)}
                  className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-md font-mono text-[11px] shrink-0 transition-colors cursor-pointer border ${
                    checked
                      ? 'bg-white/[0.06] border-white/[0.13] text-neutral-100'
                      : 'bg-transparent border-white/[0.06] text-neutral-500 hover:text-neutral-300'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-[3px] shrink-0 flex items-center justify-center border transition-colors"
                    style={{
                      borderColor: layer.color,
                      backgroundColor: checked ? layer.color : 'transparent',
                    }}
                  >
                    {checked && <Check size={10} strokeWidth={3} className="text-[#05080c]" />}
                  </span>
                  <span>{shortName}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'sch' && showSheetsBar && (
        <div className="border-t border-white/[0.07] bg-[#0a0f15] px-2.5 sm:px-3 py-2 shrink-0 flex items-center gap-2">
          {/* Altium-style left/right scroll arrows when schematic tabs overflow */}
          {stripScroll.overflow && (
            <div className="flex items-center shrink-0 rounded-md border border-white/[0.1] bg-[#05080c] overflow-hidden divide-x divide-white/[0.1]">
              <button
                type="button"
                onClick={() => scrollSheetStrip(-1)}
                disabled={!stripScroll.left}
                aria-label="Scroll sheets left"
                className={`p-1 transition-colors border-none bg-transparent ${
                  stripScroll.left
                    ? 'text-neutral-200 hover:bg-white/[0.08] hover:text-white cursor-pointer'
                    : 'text-neutral-600 cursor-default'
                }`}
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                onClick={() => scrollSheetStrip(1)}
                disabled={!stripScroll.right}
                aria-label="Scroll sheets right"
                className={`p-1 transition-colors border-none bg-transparent ${
                  stripScroll.right
                    ? 'text-neutral-200 hover:bg-white/[0.08] hover:text-white cursor-pointer'
                    : 'text-neutral-600 cursor-default'
                }`}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}

          <div
            ref={sheetStripRef}
            onScroll={updateSheetStripState}
            className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            {flatSheets.map((s) => {
              const active = s.index === activeSheetIdx;
              return (
                <button
                  key={`${s.index}-${s.file}`}
                  type="button"
                  onClick={() => setActiveSheetIdx(s.index)}
                  className={`px-2.5 py-1 rounded-md font-mono text-[11px] shrink-0 transition-colors cursor-pointer border ${
                    active
                      ? 'bg-[#4ade80]/15 border-[#4ade80]/35 text-[#86efac] font-medium'
                      : 'bg-transparent border-white/[0.07] text-neutral-400 hover:text-neutral-200 hover:border-white/[0.14]'
                  }`}
                >
                  {s.title || s.file}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tab === '3d' && manifest.has3d && (
        <div className="border-t border-white/[0.07] bg-[#0a0f15] px-2.5 sm:px-3 py-2 shrink-0 flex items-center">
          <div className="flex items-center gap-1.5 mx-auto sm:mx-0">
            {view3dOptions.map(([id, label]) => {
              const active = view3d === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setView3d(id);
                    activeCanvasRef.current?.setPreset?.(id);
                  }}
                  className={`px-2.5 py-1 rounded-md font-mono text-[11px] shrink-0 transition-colors cursor-pointer border ${
                    active
                      ? 'bg-[#4ade80]/15 border-[#4ade80]/35 text-[#86efac] font-medium'
                      : 'bg-transparent border-white/[0.07] text-neutral-400 hover:text-neutral-200 hover:border-white/[0.14]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
