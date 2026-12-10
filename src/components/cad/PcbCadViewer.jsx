import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileCode2,
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { loadCadJson, loadCadManifest } from './cadLoader';
import SchCanvas from './SchCanvas';
import PcbCanvas from './PcbCanvas';

const StepViewer3D = lazy(() => import('./StepViewer3D'));

function HierarchyNode({ node, activeIndex, onSelect, depth = 0 }) {
  const isActive = node.index === activeIndex;
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(node.index)}
        style={{ paddingLeft: `${10 + depth * 14}px` }}
        className={`w-full text-left pr-3 py-1.5 rounded-lg flex items-center gap-2 text-xs transition-colors cursor-pointer border-none ${
          isActive
            ? 'bg-[#4ade80]/15 text-[#86efac] font-medium'
            : 'bg-transparent text-neutral-300 hover:bg-white/[0.06] hover:text-white'
        }`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
            isActive ? 'bg-[#4ade80]' : 'bg-neutral-600'
          }`}
        />
        <span className="truncate">{node.title || node.file}</span>
      </button>
      {node.children?.length > 0 && (
        <ul className="mt-0.5 space-y-0.5">
          {node.children.map((child) => (
            <HierarchyNode
              key={`${child.index}-${child.file}`}
              node={child}
              activeIndex={activeIndex}
              onSelect={onSelect}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

const HIDE_BOTTOM_3D_VIEW = new Set(['buck-converter', 'battery-pack-boards']);

/**
 * Altium 365-inspired interactive PCB CAD viewer (SCH | PCB | 3D).
 * Loads pre-baked native Altium `.SchDoc`, `.PcbDoc`, and colored `.step` assets
 * from `public/cad-baked/<projectId>/`.
 */
export default function PcbCadViewer({ projectId, title }) {
  const wrapperRef = useRef(null);
  const activeCanvasRef = useRef(null);

  const [manifest, setManifest] = useState(undefined); // undefined = loading, null = not built yet
  const [tab, setTab] = useState('pcb');
  const [fullscreen, setFullscreen] = useState(false);

  // Schematic state
  const [schData, setSchData] = useState(null);
  const [schError, setSchError] = useState(false);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);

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

  // Lazy-fetch schematic payload when SCH tab is opened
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

  // Sync fullscreen state
  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = () => {
    const el = wrapperRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => setFullscreen((f) => !f));
    } else {
      document.exitFullscreen?.().catch(() => setFullscreen(false));
    }
  };

  const tabs = useMemo(() => {
    if (!manifest) return [];
    return [
      { id: 'pcb', label: 'PCB', available: manifest.hasPcb },
      { id: 'sch', label: 'Schematic', available: manifest.hasSch },
      { id: '3d', label: '3D', available: manifest.has3d },
    ].filter((t) => t.available);
  }, [manifest]);

  const activeSheet = schData?.sheets?.[activeSheetIdx] || schData?.sheets?.[0] || null;
  const hierarchy = schData?.hierarchy || manifest?.hierarchy || [];
  const sheetCount = schData?.sheets?.length ?? manifest?.sheets?.length ?? hierarchy.length;
  const showSheetsPane = sheetCount > 1 && hierarchy.length > 0;
  // Strictly allow ONLY signal/copper layers in the Signal Layers selector pane
  const pcbLayers = (pcbData?.layers || manifest?.pcbLayers || []).filter(
    (l) => l.id === 'top' || l.id === 'bottom' || l.id.startsWith('mid') || l.id.startsWith('plane')
  );

  // Still checking manifest
  if (manifest === undefined) {
    return (
      <section className="rounded-xl border border-white/[0.09] bg-[#06090e] h-[24rem] sm:h-[31rem] md:h-[35rem] flex items-center justify-center">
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

  return (
    <section
      ref={wrapperRef}
      aria-label={`${title} interactive PCB CAD viewer`}
      className={`rounded-xl border border-white/[0.09] bg-[#06090e] overflow-hidden flex flex-col ${
        fullscreen
          ? 'fixed inset-0 z-50 rounded-none border-none'
          : 'h-[24rem] sm:h-[31rem] md:h-[35rem]'
      }`}
    >
      {/* Clean top viewer toolbar: centered PCB | Schematic | 3D switcher + right controls */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-white/[0.07] bg-[#0a0f15] shrink-0">
        {/* Left spacer to keep view tabs centered */}
        <div className="flex-1" />

        {/* Center View Mode Switcher: SCH | PCB | 3D */}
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
                className={`px-3 sm:px-3.5 py-1 rounded-md font-mono text-[11px] tracking-wider transition-colors cursor-pointer border-none ${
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

        {/* Right Controls: Zoom In, Zoom Out, Reset, Expand */}
        <div className="flex items-center justify-end gap-1 flex-1">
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
            onClick={() => {
              if (tab === '3d') setView3d('iso');
              activeCanvasRef.current?.fitView?.();
            }}
            aria-label="Reset view"
            title="Reset view"
            className="p-1.5 rounded-md bg-transparent hover:bg-white/[0.07] text-neutral-400 hover:text-white border-none cursor-pointer transition-colors"
          >
            <RotateCcw size={14} />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            title={fullscreen ? 'Exit fullscreen' : 'Expand'}
            className="p-1.5 rounded-md bg-transparent hover:bg-white/[0.07] text-neutral-400 hover:text-white border-none cursor-pointer transition-colors"
          >
            {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
      </div>

      {/* Main Viewport Canvas Area */}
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
              <SchCanvas ref={activeCanvasRef} sheet={activeSheet} hasSidebar={showSheetsPane} />
            ) : null}

            {/* Always-Open Schematic Sheet Selector Pane (hidden for single-sheet designs) */}
            {showSheetsPane && (
              <div className="absolute top-3 left-3 z-30 w-48 sm:w-56 max-h-[75%] overflow-y-auto rounded-xl border border-white/[0.12] bg-[#0a1017]/92 backdrop-blur-md shadow-2xl p-2">
                <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-[0.18em] text-neutral-500 border-b border-white/[0.06] mb-1">
                  Sheets
                </div>
                <ul className="space-y-0.5">
                  {hierarchy.map((node) => (
                    <HierarchyNode
                      key={`${node.index}-${node.file}`}
                      node={node}
                      activeIndex={activeSheetIdx}
                      onSelect={(idx) => setActiveSheetIdx(idx)}
                    />
                  ))}
                </ul>
              </div>
            )}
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

            {/* Always-Open Signal Layers Selector Pane (signal layers ONLY) */}
            {pcbLayers.length > 0 && (
              <div className="absolute top-3 left-3 z-30 w-44 sm:w-48 max-h-[78%] overflow-y-auto rounded-xl border border-white/[0.12] bg-[#0a1017]/92 backdrop-blur-md shadow-2xl p-2.5">
                <div className="px-1.5 pb-1.5 text-[10px] font-mono uppercase tracking-[0.18em] text-neutral-500 border-b border-white/[0.06] mb-1.5">
                  Signal Layers
                </div>
                <div className="space-y-1">
                  {pcbLayers.map((layer) => {
                    const checked = visibleLayers[layer.id] !== false;
                    return (
                      <label
                        key={layer.id}
                        className="flex items-center gap-2.5 px-1.5 py-1 rounded-md hover:bg-white/[0.05] cursor-pointer text-xs text-neutral-200 select-none"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleLayer(layer.id)}
                          className="accent-[#4ade80] cursor-pointer"
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/20"
                          style={{ backgroundColor: layer.color }}
                        />
                        <span className="truncate">{layer.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {/* 3D COLORED STEP VIEW */}
        {tab === '3d' && manifest.has3d && (
          <>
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

            {/* Always-Open 3D View Selector Pane matching Signal Layers pane */}
            <div className="absolute top-3 left-3 z-30 w-36 sm:w-40 rounded-xl border border-white/[0.12] bg-[#0a1017]/92 backdrop-blur-md shadow-2xl p-2.5">
              <div className="px-1.5 pb-1.5 text-[10px] font-mono uppercase tracking-[0.18em] text-neutral-500 border-b border-white/[0.06] mb-1.5">
                View
              </div>
              <div className="space-y-1">
                {[
                  ['iso', 'Isometric'],
                  ['top', 'Top'],
                  ...(HIDE_BOTTOM_3D_VIEW.has(projectId) ? [] : [['bottom', 'Bottom']]),
                ].map(([id, label]) => {
                  const active = view3d === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setView3d(id);
                        activeCanvasRef.current?.setPreset?.(id);
                      }}
                      className={`w-full text-left px-2 py-1.5 rounded-md flex items-center gap-2 text-xs transition-colors cursor-pointer border-none ${
                        active
                          ? 'bg-[#4ade80]/15 text-[#86efac] font-medium'
                          : 'bg-transparent text-neutral-300 hover:bg-white/[0.05] hover:text-white'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          active ? 'bg-[#4ade80]' : 'bg-neutral-600'
                        }`}
                      />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
