import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { loadBoardGeometry } from './stlCache';

/**
 * Renders a real Altium STL PCB in Three.js as a high-clarity Omnitrix hologram:
 * - Height-shaded vertex colors separate dark-emerald PCB substrate from luminous raised components
 * - Subtle feature-edge wireframe traces crisp IC packages, capacitors, inductors, and headers
 * - Tailored idle motion per board ('top-showcase' vs 'dual-sided')
 */
export default function PcbHologram({
  model,
  variant = 'hologram',
  interactive = false,
  className = '',
  fallback = null,
}) {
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
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = variant === 'hologram' ? 1.15 : 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1.3, 0.1, 30);
    camera.position.set(0, 0.12, variant === 'hologram' ? 4.9 : 4.75);
    camera.lookAt(0, 0, 0);

    if (variant === 'hologram') {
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
    } else {
      scene.add(new THREE.AmbientLight(0xdbe4f0, 0.85));

      const key = new THREE.DirectionalLight(0xffffff, 2.05);
      key.position.set(4.2, 5.5, 5.2);
      scene.add(key);

      const fill = new THREE.DirectionalLight(0x94a3b8, 0.78);
      fill.position.set(-4.8, 2.0, 3.0);
      scene.add(fill);

      const rim = new THREE.DirectionalLight(0x4ade80, 1.05);
      rim.position.set(-1.5, -3.2, -4.5);
      scene.add(rim);
    }

    const material =
      variant === 'hologram'
        ? new THREE.MeshStandardMaterial({
            vertexColors: true,
            emissive: 0x0b3a1d,
            emissiveIntensity: 0.22,
            roughness: 0.36,
            metalness: 0.22,
            transparent: true,
            opacity: 0.96,
            side: THREE.DoubleSide,
          })
        : new THREE.MeshStandardMaterial({
            color: 0xbac6d2,
            roughness: 0.34,
            metalness: 0.42,
            side: THREE.DoubleSide,
          });

    const edgeMaterial = new THREE.LineBasicMaterial({
      color: 0xa7ffba,
      transparent: true,
      opacity: variant === 'hologram' ? 0.26 : 0.08,
    });

    const holder = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    mesh.visible = false;
    const edgeLines = new THREE.LineSegments(new THREE.BufferGeometry(), edgeMaterial);
    edgeLines.visible = false;
    holder.add(mesh);
    holder.add(edgeLines);
    scene.add(holder);

    // Interactive orbit state (when interactive=true)
    let isDragging = false;
    let pointerDown = false;
    let prevX = 0;
    let prevY = 0;
    let userOffsetY = 0;
    let userOffsetX = 0;
    let velX = 0;
    let velY = 0;
    let manualControl = false;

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

    const onPointerDown = (e) => {
      if (!interactive) return;
      pointerDown = true;
      isDragging = true;
      manualControl = true;
      prevX = e.clientX;
      prevY = e.clientY;
      velX = 0;
      velY = 0;
    };

    const onPointerMove = (e) => {
      if (!pointerDown || !interactive) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      userOffsetY += dx * 0.011;
      userOffsetX = Math.max(-1.45, Math.min(1.45, userOffsetX + dy * 0.009));
      velY = dx * 0.0025;
      velX = dy * 0.002;
    };

    const onPointerUp = () => {
      pointerDown = false;
      isDragging = false;
    };

    if (interactive) {
      canvas.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
    }

    let activeSrc = null;
    let loadToken = 0;
    let startTime = performance.now();

    const applyMotion = (elapsed) => {
      const cfg = modelRef.current;
      const mode = cfg?.motion || 'top-showcase';
      const baseY = variant === 'hologram' ? cfg?.offsetY || 0 : 0;

      if (manualControl && interactive) {
        if (!isDragging) {
          userOffsetY += velY;
          userOffsetX = Math.max(-1.45, Math.min(1.45, userOffsetX + velX));
          velX *= 0.92;
          velY *= 0.92;
        }
        holder.rotation.set(userOffsetX, userOffsetY, 0);
        holder.position.y = Math.sin(elapsed * 1.1) * 0.04;
        return;
      }

      if (mode === 'turntable') {
        // Upright 360° turntable showcase (for full 3D mechanical robots)
        const rotY = elapsed * 0.72;
        const rotX = 0.22 + Math.sin(elapsed * 0.85) * 0.06;
        holder.rotation.set(rotX, rotY, 0);
        holder.position.y = baseY + Math.sin(elapsed * 1.4) * 0.055;
      } else if (mode === 'dual-sided') {
        // Eased 360° flip: lingers smoothly on populated top & bottom, glides swiftly past thin edges
        const phase = elapsed * 0.98;
        const rotY = phase - 0.34 * Math.sin(2 * phase);
        const rotX = -0.24 + Math.sin(elapsed * 0.95) * 0.14;
        const rotZ = Math.sin(elapsed * 0.65) * 0.05;
        holder.rotation.set(rotX, rotY, rotZ);
        holder.position.y = baseY + Math.sin(elapsed * 1.45) * 0.06;
      } else {
        // Top-showcase: always presents the populated top side toward the viewer with a smooth 3D sweep
        const rotY = Math.sin(elapsed * 1.05) * 0.56;
        const rotX = -0.35 + Math.sin(elapsed * 1.25 + 0.6) * 0.15;
        const rotZ = Math.sin(elapsed * 0.72) * 0.055;
        holder.rotation.set(rotX, rotY, rotZ);
        holder.position.y = baseY + Math.sin(elapsed * 1.45) * 0.06;
      }
    };

    const syncModel = () => {
      const cfg = modelRef.current;
      const nextSrc = cfg?.src || null;
      if (nextSrc === activeSrc) return;
      activeSrc = nextSrc;
      const token = ++loadToken;
      manualControl = false;
      userOffsetX = -0.34;
      userOffsetY = 0;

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
            holder.position.y = variant === 'hologram' ? cfg?.offsetY || 0 : 0;
            renderer.render(scene, camera);
          }
        })
        .catch(() => {});
    };

    syncFnRef.current = syncModel;
    syncModel();

    let rafId = 0;
    const renderLoop = (now) => {
      if (!document.hidden && mesh.visible) {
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
      ro.disconnect();
      if (interactive) {
        canvas.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
      }
      material.dispose();
      edgeMaterial.dispose();
      renderer.dispose();
    };
  }, [variant, interactive]);

  return (
    <div ref={containerRef} className={`relative w-full h-full ${className}`}>
      <canvas
        ref={canvasRef}
        className={`block w-full h-full transition-opacity duration-400 ${
          isReady ? 'opacity-100' : 'opacity-0'
        } ${interactive ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'}`}
      />
      {!isReady && fallback && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          {fallback}
        </div>
      )}
    </div>
  );
}
