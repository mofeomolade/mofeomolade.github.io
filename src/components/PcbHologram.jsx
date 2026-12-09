import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { loadBoardGeometry } from './stlCache';

/**
 * Renders pre-baked .hbin 3D hardware models in Three.js as a high-clarity Omnitrix hologram.
 * - Uses single persistent WebGL context, 1.5x DPR cap, and pauses automatically when offscreen,
 *   hidden, or covered by a modal dialog.
 * - Tailored idle motion per project ('top-showcase', 'dual-sided', 'turntable').
 */
export default function PcbHologram({ model, className = '' }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const modelRef = useRef(model);
  const syncFnRef = useRef(null);
  const [loadedSrc, setLoadedSrc] = useState(null);

  const isReady = Boolean(model?.src && loadedSrc === model.src);

  useEffect(() => {
    modelRef.current = model;
    syncFnRef.current?.();
  }, [model]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'default',
      });
    } catch {
      return;
    }

    // Cap DPR at 1.5 — visually identical on glowing holograms while cutting GPU fill ~44% on Retina
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1.3, 0.1, 30);
    camera.position.set(0, 0.12, 4.9);
    camera.lookAt(0, 0, 0);

    // High-contrast directional raking light so every component edge & shadow is crisp
    scene.add(new THREE.AmbientLight(0x166534, 0.34));

    const key = new THREE.DirectionalLight(0xf0fff4, 2.55);
    key.position.set(4.8, 5.2, 4.4);
    scene.add(key);

    const rake = new THREE.DirectionalLight(0x86efac, 1.25);
    rake.position.set(-5.2, 2.4, 2.2);
    scene.add(rake);

    const rim = new THREE.DirectionalLight(0x52ff6a, 1.4);
    rim.position.set(0.4, -3.6, -4.2);
    scene.add(rim);

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: 0x0b3a1d,
      emissiveIntensity: 0.22,
      roughness: 0.36,
      metalness: 0.22,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
    });

    const edgeMaterial = new THREE.LineBasicMaterial({
      color: 0xa7ffba,
      transparent: true,
      opacity: 0.26,
    });

    const holder = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    mesh.visible = false;
    const edgeLines = new THREE.LineSegments(new THREE.BufferGeometry(), edgeMaterial);
    edgeLines.visible = false;
    holder.add(mesh);
    holder.add(edgeLines);
    scene.add(holder);

    let inViewport = true;
    const io = new IntersectionObserver(
      (entries) => {
        inViewport = Boolean(entries[0]?.isIntersecting);
      },
      { rootMargin: '60px' }
    );
    io.observe(container);

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const w = Math.max(1, Math.round(rect.width));
        const h = Math.max(1, Math.round(rect.height));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        if (reducedMotion && mesh.visible) {
          renderer.render(scene, camera);
        }
      }
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(container);

    let activeSrc = null;
    let loadToken = 0;
    let startTime = performance.now();

    const applyMotion = (elapsed) => {
      const cfg = modelRef.current;
      const mode = cfg?.motion || 'top-showcase';
      const baseY = cfg?.offsetY || 0;

      if (mode === 'turntable') {
        const phase = elapsed * 0.85;
        const rotY = phase - 0.25 * Math.sin(2 * phase);
        const balancePitch =
          Math.sin(elapsed * 2.35) * 0.125 + Math.sin(elapsed * 5.1) * 0.032;
        const rotX = 0.16 + balancePitch;
        const rotZ = Math.sin(elapsed * 1.45) * 0.06;
        holder.rotation.set(rotX, rotY, rotZ);
        holder.position.y = baseY + Math.sin(elapsed * 2.15) * 0.065;
        holder.position.x = Math.sin(elapsed * 1.2) * 0.055;
      } else if (mode === 'dual-sided') {
        const phase = elapsed * 0.98;
        const rotY = phase - 0.34 * Math.sin(2 * phase);
        const rotX = -0.24 + Math.sin(elapsed * 0.95) * 0.14;
        const rotZ = Math.sin(elapsed * 0.65) * 0.05;
        holder.rotation.set(rotX, rotY, rotZ);
        holder.position.y = baseY + Math.sin(elapsed * 1.45) * 0.06;
        holder.position.x = 0;
      } else {
        const rotY = Math.sin(elapsed * 1.05) * 0.56;
        const rotX = -0.35 + Math.sin(elapsed * 1.25 + 0.6) * 0.15;
        const rotZ = Math.sin(elapsed * 0.72) * 0.055;
        holder.rotation.set(rotX, rotY, rotZ);
        holder.position.y = baseY + Math.sin(elapsed * 1.45) * 0.06;
        holder.position.x = 0;
      }
    };

    const syncModel = () => {
      const cfg = modelRef.current;
      const nextSrc = cfg?.src || null;
      if (nextSrc === activeSrc) return;
      activeSrc = nextSrc;
      const token = ++loadToken;

      if (!nextSrc) {
        mesh.visible = false;
        edgeLines.visible = false;
        return;
      }

      loadBoardGeometry(cfg)
        .then((loaded) => {
          if (token !== loadToken || !loaded) return;
          mesh.geometry = loaded.geometry;
          edgeLines.geometry = loaded.edges;
          mesh.visible = true;
          edgeLines.visible = true;
          startTime = performance.now();
          setLoadedSrc(nextSrc);
          if (reducedMotion) {
            holder.rotation.set(-0.38, 0.32, 0);
            holder.position.y = cfg?.offsetY || 0;
            holder.position.x = 0;
            renderer.render(scene, camera);
          }
        })
        .catch(() => {});
    };

    syncFnRef.current = syncModel;
    syncModel();

    let rafId = 0;
    const renderLoop = (now) => {
      if (!document.hidden && inViewport && mesh.visible && !document.querySelector('[role="dialog"]')) {
        const elapsed = (now - startTime) * 0.001;
        applyMotion(elapsed);
        renderer.render(scene, camera);
      }
      rafId = requestAnimationFrame(renderLoop);
    };

    if (!reducedMotion) {
      rafId = requestAnimationFrame(renderLoop);
    }

    return () => {
      syncFnRef.current = null;
      loadToken++;
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      material.dispose();
      edgeMaterial.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div ref={containerRef} className={`relative w-full h-full ${className}`}>
      <canvas
        ref={canvasRef}
        className={`block w-full h-full pointer-events-none transition-opacity duration-400 ${
          isReady ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
