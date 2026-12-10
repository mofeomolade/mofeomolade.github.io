import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getCachedStepGeometry, loadColoredStepGeometry } from './stepLoader';

/**
 * Interactive full-color 3D STEP PCB viewer.
 * - Hydrates synchronously from pre-decoded geometry cache (zero loading flash).
 * - Defers PMREM RoomEnvironment bake until after the first painted frame for instant startup.
 * - Pauses rAF rendering when inactive so switching tabs keeps WebGL alive at 0% GPU cost.
 */
const StepViewer3D = forwardRef(function StepViewer3D({ url, active = true, onUserInteract }, ref) {
  const mountRef = useRef(null);
  const ctrlRef = useRef(null);
  const camRef = useRef(null);
  const activeRef = useRef(active);
  const resumeRef = useRef(null);
  const onUserInteractRef = useRef(onUserInteract);
  const [status, setStatus] = useState(() => (getCachedStepGeometry(url) ? 'ready' : 'loading'));

  useEffect(() => {
    onUserInteractRef.current = onUserInteract;
  }, [onUserInteract]);

  useEffect(() => {
    activeRef.current = active;
    if (active) resumeRef.current?.();
  }, [active]);

  const applyView = (preset) => {
    const cam = camRef.current;
    const ctrl = ctrlRef.current;
    if (!cam || !ctrl) return;
    // Pull back slightly on narrow mobile viewports so wide horizontal boards fit without side clipping
    const aspect = cam.aspect || 1.5;
    const distScale = aspect < 1.45 ? 1.45 / Math.max(aspect, 0.72) : 1;
    if (preset === 'top') {
      ctrl.target.set(0, 0, 0);
      cam.position.set(0, 2.85 * distScale, 0.001);
    } else if (preset === 'bottom') {
      ctrl.target.set(0, 0, 0);
      cam.position.set(0, -2.85 * distScale, 0.001);
    } else {
      ctrl.target.set(0, -0.05, 0);
      cam.position.set(1.52 * distScale, 2.2 * distScale, 2.3 * distScale);
    }
    ctrl.update();
  };

  useImperativeHandle(ref, () => ({
    fitView: () => applyView('iso'),
    setPreset: (preset) => applyView(preset),
    zoomIn: () => {
      const cam = camRef.current;
      const ctrl = ctrlRef.current;
      if (!cam || !ctrl) return;
      const offset = cam.position.clone().sub(ctrl.target).multiplyScalar(0.8);
      if (offset.length() >= 0.45) {
        cam.position.copy(ctrl.target).add(offset);
        ctrl.update();
      }
    },
    zoomOut: () => {
      const cam = camRef.current;
      const ctrl = ctrlRef.current;
      if (!cam || !ctrl) return;
      const offset = cam.position.clone().sub(ctrl.target).multiplyScalar(1.25);
      if (offset.length() <= 10) {
        cam.position.copy(ctrl.target).add(offset);
        ctrl.update();
      }
    },
  }));

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !url) return;

    let cancelled = false;
    let rafId = 0;
    let envTimer = 0;
    let pmrem = null;
    let envTex = null;

    const scene = new THREE.Scene();

    const initW = Math.max(container.clientWidth, 1);
    const initH = Math.max(container.clientHeight, 1);
    const initAspect = initW / initH;
    const initDistScale = initAspect < 1.45 ? 1.45 / Math.max(initAspect, 0.72) : 1;
    const camera = new THREE.PerspectiveCamera(36, initAspect, 0.05, 50);
    camera.position.set(1.52 * initDistScale, 2.2 * initDistScale, 2.3 * initDistScale);
    camRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.76;
    container.appendChild(renderer.domElement);

    // Instant balanced studio lights (0ms startup stall)
    scene.add(new THREE.HemisphereLight('#e2e8f0', '#0f172a', 0.46));
    const key = new THREE.DirectionalLight('#ffffff', 0.92);
    key.position.set(3.8, 6.0, 3.2);
    scene.add(key);

    const fill = new THREE.DirectionalLight('#cbd5e1', 0.34);
    fill.position.set(-4.2, 2.8, -2.8);
    scene.add(fill);

    const under = new THREE.DirectionalLight('#cbd5e1', 0.34);
    under.position.set(1, -4.5, 1.5);
    scene.add(under);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, -0.05, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.enableRotate = true;
    controls.screenSpacePanning = true;
    controls.minDistance = 0.45;
    controls.maxDistance = 9;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    const handleControlStart = () => {
      onUserInteractRef.current?.();
    };
    controls.addEventListener('start', handleControlStart);
    ctrlRef.current = controls;

    let mesh = null;
    let material = null;

    const attachGeometry = (geometry) => {
      if (cancelled) return;
      material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.44,
        metalness: 0.2,
        side: THREE.DoubleSide,
      });
      mesh = new THREE.Mesh(geometry, material);
      scene.add(mesh);
      // Paint frame #1 immediately before deferring PMREM reflections
      controls.update();
      renderer.render(scene, camera);
      setStatus('ready');

      // Defer RoomEnvironment IBL bake so initial frame appears instantaneously
      envTimer = setTimeout(() => {
        if (cancelled) return;
        pmrem = new THREE.PMREMGenerator(renderer);
        envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environment = envTex;
        scene.environmentIntensity = 0.32;
        if (activeRef.current) renderer.render(scene, camera);
      }, 45);
    };

    const cachedGeom = getCachedStepGeometry(url);
    if (cachedGeom) {
      attachGeometry(cachedGeom);
    } else {
      loadColoredStepGeometry(url)
        .then(attachGeometry)
        .catch(() => {
          if (!cancelled) setStatus('error');
        });
    }

    const onResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (activeRef.current) renderer.render(scene, camera);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    const animate = () => {
      if (cancelled || !activeRef.current) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };

    resumeRef.current = () => {
      if (cancelled) return;
      onResize();
      if (!rafId) animate();
    };

    if (activeRef.current) animate();

    return () => {
      cancelled = true;
      resumeRef.current = null;
      cancelAnimationFrame(rafId);
      clearTimeout(envTimer);
      ro.disconnect();
      controls.removeEventListener('start', handleControlStart);
      controls.dispose();
      envTex?.dispose();
      pmrem?.dispose();
      if (mesh) scene.remove(mesh);
      if (material) material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      ctrlRef.current = null;
      camRef.current = null;
    };
  }, [url]);

  return (
    <div
      className="w-full h-full relative select-none"
      style={{
        background: 'radial-gradient(circle at 52% 45%, #131b27 0%, #090d13 58%, #05070b 100%)',
      }}
    >
      <div ref={mountRef} className="w-full h-full touch-none cursor-grab active:cursor-grabbing" />
      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#090d13]/80">
          <span className="font-mono text-xs tracking-[0.18em] uppercase text-[#4ade80]">
            Loading 3D STEP model…
          </span>
        </div>
      )}
      {status === 'error' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#090d13]/90">
          <span className="font-mono text-xs text-neutral-400">
            Could not load 3D board model.
          </span>
        </div>
      )}
    </div>
  );
});

export default StepViewer3D;
