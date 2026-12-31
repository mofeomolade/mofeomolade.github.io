import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getCachedBoardGeometry, loadBoardGeometry } from './stlCache';

/**
 * Renders pre-baked .hbin 3D hardware models in Three.js as a high-clarity Omnitrix hologram.
 * - Uses single persistent WebGL context, 1.5x DPR cap, and pauses automatically when offscreen,
 *   hidden, or covered by a modal dialog.
 * - Tailored idle motion per project ('top-showcase', 'dual-sided', 'turntable', 'actuator').
 * - Supports version-2 multi-part .hbin holograms with synchronized moving sub-meshes.
 */
/**
 * Procedural servo-positioning timeline for the linear actuator.
 * Moves between varied partial & full stroke targets with distance-scaled travel times
 * and irregular dwell pauses (occasionally stepping twice in the same direction like
 * closed-loop calibration), while remaining deterministic so cycling away and back
 * resumes at the exact in-progress move or hold.
 */
const ACTUATOR_TIMELINE = (() => {
  let seed = 0x51a7c2d9;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const segments = [];
  const startPos = 0.08;
  let pos = startPos;
  let time = 0;

  const pushMove = (nextPos, holdDur) => {
    const dist = Math.abs(nextPos - pos);
    const moveDur = 0.28 + dist * 0.85 + rand() * 0.16;
    segments.push({
      startTime: time,
      moveEnd: time + moveDur,
      endTime: time + moveDur + holdDur,
      from: pos,
      to: nextPos,
    });
    time += moveDur + holdDur;
    pos = nextPos;
  };

  // Opening move is an immediately clear partial extension, followed by varied setpoints
  pushMove(0.76, 0.28);

  let preferExtend = false;
  for (let i = 0; i < 30; i++) {
    // Mostly alternate direction, occasionally step twice in the same direction
    if (rand() < 0.24 && ((preferExtend && pos < 0.62) || (!preferExtend && pos > 0.38))) {
      // keep same direction for a multi-step move
    } else {
      preferExtend = pos < 0.25 ? true : pos > 0.75 ? false : !preferExtend;
    }

    let nextPos;
    if (preferExtend) {
      const minTarget = Math.min(0.95, pos + 0.22);
      // Occasionally hit full extension (~20% of upward moves)
      nextPos = rand() < 0.2 ? 1 : minTarget + rand() * (0.98 - minTarget);
    } else {
      const maxTarget = Math.max(0.05, pos - 0.22);
      // Occasionally retract fully home (~20% of downward moves)
      nextPos = rand() < 0.2 ? 0 : rand() * maxTarget;
    }

    const holdDur = 0.16 + rand() * 0.52;
    pushMove(nextPos, holdDur);
  }

  // Seamless return to startPos so the ~36 s timeline loops smoothly
  pushMove(startPos, 0.24);

  return { segments, totalDuration: time };
})();

function actuatorExtension(elapsed) {
  const { segments, totalDuration } = ACTUATOR_TIMELINE;
  const t = ((elapsed % totalDuration) + totalDuration) % totalDuration;
  const smooth = (x) => x * x * (3 - 2 * x);

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (t <= seg.endTime || i === segments.length - 1) {
      if (t >= seg.moveEnd) return seg.to;
      const u = (t - seg.startTime) / Math.max(1e-4, seg.moveEnd - seg.startTime);
      return seg.from + (seg.to - seg.from) * smooth(u);
    }
  }
  return 0;
}

/**
 * Crisp mechanical clamping cycle for the Spacer LineSpider's dual C-clamp jaws:
 * smooth open dwell -> decisive clamp close -> hold clamped -> smooth release open.
 */
function clampClosure(elapsed) {
  const period = 3.2;
  const t = ((elapsed % period) + period) % period;
  const smooth = (x) => x * x * (3 - 2 * x);
  if (t < 0.55) return 0;                                   // Open dwell
  if (t < 1.25) return smooth((t - 0.55) / 0.70);           // Clamp closed
  if (t < 2.05) return 1;                                   // Hold clamped
  if (t < 2.75) return 1 - smooth((t - 2.05) / 0.70);       // Release open
  return 0;
}

/**
 * Smooth autonomous forward drive profile for the Mini Rover's 6 grouser wheels:
 * always rolls forward with gentle speed modulation like traversing uneven terrain.
 */
function roverWheelPhase(elapsed) {
  return elapsed + 0.14 * Math.sin(elapsed * 1.45);
}

// Persists each model's animation clock across Omnitrix cycles and page navigations
// so cycling back to a project resumes seamlessly from its exact last pose.
const modelElapsedBySrc = new Map();

export default function PcbHologram({ model, hovered = false, className = '' }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const modelRef = useRef(model);
  const hoveredRef = useRef(hovered);
  const syncFnRef = useRef(null);
  const [loadedSrc, setLoadedSrc] = useState(() =>
    getCachedBoardGeometry(model) ? model.src : null
  );

  // Check decode cache synchronously so cached model switches never flash to opacity-0
  const isReady = Boolean(
    model?.src && (loadedSrc === model.src || getCachedBoardGeometry(model))
  );

  useEffect(() => {
    hoveredRef.current = hovered;
  }, [hovered]);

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
    const camera = new THREE.PerspectiveCamera(32, 1.85, 0.1, 30);
    camera.position.set(0, 0.12, 6.45);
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
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    const edgeMaterial = new THREE.LineBasicMaterial({
      color: 0xa7ffba,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });

    // Minimal vertex-colored placeholder geometry lets renderer.compile() pre-warm
    // the exact USE_COLOR MeshStandardMaterial & LineBasicMaterial shaders while .hbin loads.
    const warmGeo = new THREE.BufferGeometry();
    warmGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    warmGeo.setAttribute(
      'normal',
      new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)
    );
    warmGeo.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(9), 3, true));

    const warmEdgeGeo = new THREE.BufferGeometry();
    warmEdgeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));

    const holder = new THREE.Group();
    const mesh = new THREE.Mesh(warmGeo, material);
    mesh.visible = false;
    mesh.renderOrder = 1;
    const edgeLines = new THREE.LineSegments(warmEdgeGeo, edgeMaterial);
    edgeLines.visible = false;
    edgeLines.renderOrder = 2;
    holder.add(mesh);
    holder.add(edgeLines);

    const movingGroup = new THREE.Group();
    const movingMesh = new THREE.Mesh(warmGeo, material);
    movingMesh.visible = false;
    movingMesh.renderOrder = 1;
    const movingEdgeLines = new THREE.LineSegments(warmEdgeGeo, edgeMaterial);
    movingEdgeLines.visible = false;
    movingEdgeLines.renderOrder = 2;
    movingGroup.add(movingMesh);
    movingGroup.add(movingEdgeLines);
    holder.add(movingGroup);

    // Pre-allocated animated sub-part slots for v3 multi-part holograms
    // (LineSpider hinged C-clamps + sliding wheels; Mini Rover 6 spinning wheels + 360° LiDAR rotor)
    const clampSlots = Array.from({ length: 8 }, () => {
      const group = new THREE.Group();
      const cMesh = new THREE.Mesh(warmGeo, material);
      cMesh.visible = false;
      cMesh.renderOrder = 1;
      const cEdges = new THREE.LineSegments(warmEdgeGeo, edgeMaterial);
      cEdges.visible = false;
      cEdges.renderOrder = 2;
      group.add(cMesh);
      group.add(cEdges);
      holder.add(group);
      return {
        group,
        mesh: cMesh,
        edges: cEdges,
        mode: 0,
        pivot: new THREE.Vector3(),
        axis: new THREE.Vector3(1, 0, 0),
        maxAngle: 0,
      };
    });

    scene.add(holder);

    let inViewport = true;
    let rafId = 0;
    let syncLoopState = () => {};

    const io = new IntersectionObserver(
      (entries) => {
        inViewport = Boolean(entries[0]?.isIntersecting);
        syncLoopState();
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
    let activeStroke = null;
    let activeClampCount = 0;
    let loadToken = 0;
    let currentElapsed = 0;
    let lastFrameTime = performance.now();
    let hasPaintedModel = false;
    let enterProgress = 1;
    let hoverVal = 0;
    let hoverVel = 0;

    const applyMotion = (elapsed, dt = 0) => {
      const cfg = modelRef.current;
      const mode = cfg?.motion || 'top-showcase';
      const baseY = cfg?.offsetY || 0;

      // Snappy slightly-underdamped spring (zeta=0.78, ~145ms rise + ~2% organic settle cushion)
      const targetHover = hoveredRef.current ? 1 : 0;
      if (dt > 0) {
        const omega = 15.5;
        const zeta = 0.78;
        const omegaD = omega * Math.sqrt(1 - zeta * zeta);
        const exp = Math.exp(-zeta * omega * dt);
        const cos = Math.cos(omegaD * dt);
        const sin = Math.sin(omegaD * dt);
        const c1 = hoverVal - targetHover;
        const c2 = (hoverVel + zeta * omega * c1) / omegaD;
        hoverVal = targetHover + exp * (c1 * cos + c2 * sin);
        hoverVel =
          exp *
          ((c2 * omegaD - c1 * zeta * omega) * cos -
            (c1 * omegaD + c2 * zeta * omega) * sin);
        if (Math.abs(hoverVal - targetHover) < 0.0005 && Math.abs(hoverVel) < 0.0005) {
          hoverVal = targetHover;
          hoverVel = 0;
        }
        if (enterProgress < 1) {
          enterProgress = Math.min(1, enterProgress + dt * 4.2);
        }
      }

      const easeOut = 1 - (1 - enterProgress) ** 3;
      const enterScale = 0.96 + 0.04 * easeOut;
      const enterLift = -0.025 * (1 - easeOut);
      const enterFlash = (1 - easeOut) * 0.09;

      const hoverScale = 1 + hoverVal * 0.125;
      const hoverLift = hoverVal * 0.075;

      holder.scale.setScalar(enterScale * hoverScale);
      material.emissiveIntensity = 0.22 + hoverVal * 0.2 + enterFlash;
      edgeMaterial.opacity = 0.26 + hoverVal * 0.18 + enterFlash * 0.2;
      key.intensity = 2.55 + hoverVal * 0.5;
      rim.intensity = 1.4 + hoverVal * 0.65;

      if (mode === 'actuator') {
        const ext = actuatorExtension(elapsed);
        if (activeStroke) {
          movingGroup.position.set(
            activeStroke[0] * ext,
            activeStroke[1] * ext,
            activeStroke[2] * ext
          );
        } else {
          movingGroup.position.set(0, 0, 0);
        }
        const rotY = -0.12 + Math.sin(elapsed * 0.92) * 0.46;
        const rotX = 0.22 + Math.sin(elapsed * 1.15 + 0.5) * 0.12 + ext * 0.035;
        const rotZ = Math.sin(elapsed * 0.82) * 0.06;
        holder.rotation.set(rotX, rotY, rotZ);
        holder.position.y = baseY + Math.sin(elapsed * 1.5) * 0.065 + enterLift + hoverLift;
        holder.position.x = Math.sin(elapsed * 0.9) * 0.04;
      } else if (mode === 'linespider') {
        movingGroup.position.set(0, 0, 0);
        const bite = clampClosure(elapsed);
        for (let i = 0; i < activeClampCount; i++) {
          const slot = clampSlots[i];
          if (slot.mode === 1) {
            slot.group.quaternion.identity();
            slot.group.position.set(
              slot.pivot.x + slot.axis.x * slot.maxAngle * bite,
              slot.pivot.y + slot.axis.y * slot.maxAngle * bite,
              slot.pivot.z + slot.axis.z * slot.maxAngle * bite
            );
          } else {
            slot.group.position.copy(slot.pivot);
            slot.group.quaternion.setFromAxisAngle(slot.axis, slot.maxAngle * bite);
          }
        }
        // Elevated 3/4 view showing top FULCRUM AIR branding, side CSR-TWIN logo, wheels & clamping arms
        const rotY = -0.52 + Math.sin(elapsed * 0.72) * 0.54;
        const rotX = 0.36 + Math.sin(elapsed * 0.95 + 0.4) * 0.09;
        const rotZ = Math.sin(elapsed * 0.68) * 0.035;
        holder.rotation.set(rotX, rotY, rotZ);
        holder.position.y = baseY + Math.sin(elapsed * 1.4) * 0.045 + enterLift + hoverLift;
        holder.position.x = Math.sin(elapsed * 0.85) * 0.03;
      } else if (mode === 'rover') {
        movingGroup.position.set(0, 0, 0);
        const wheelPhase = roverWheelPhase(elapsed);
        for (let i = 0; i < activeClampCount; i++) {
          const slot = clampSlots[i];
          if (slot.mode === 2) {
            slot.group.position.copy(slot.pivot);
            const isLidar = Math.abs(slot.axis.y) > 0.5;
            const angle = (isLidar ? elapsed : wheelPhase) * slot.maxAngle;
            slot.group.quaternion.setFromAxisAngle(slot.axis, angle);
          }
        }
        // Front-3/4 hero sweep: starts facing front-right toward user (LiDAR forward, rotY = -0.95),
        // smoothly sweeps across the front to front-left (-2.19) and back — never turns its back away!
        const rotY = -1.57 + Math.cos(elapsed * 0.56) * 0.62;
        // Subtle autonomous terrain-traversal suspension pitch, roll & heave synced to wheel drive
        const terrainPitch = Math.sin(elapsed * 2.35) * 0.026;
        const terrainRoll = Math.sin(elapsed * 1.7 + 0.6) * 0.022;
        const terrainHeave = Math.sin(elapsed * 3.1) * 0.015 + Math.sin(elapsed * 5.4) * 0.006;
        const rotX = 0.27 + Math.sin(elapsed * 1.05) * 0.035 + terrainPitch;
        const rotZ = Math.sin(elapsed * 0.78) * 0.022 + terrainRoll;
        holder.rotation.set(rotX, rotY, rotZ);
        holder.position.y = baseY + Math.sin(elapsed * 1.45) * 0.035 + terrainHeave + enterLift + hoverLift;
        holder.position.x = Math.sin(elapsed * 0.85) * 0.025;
      } else if (mode === 'turntable') {
        movingGroup.position.set(0, 0, 0);
        const phase = elapsed * 0.85;
        const rotY = phase - 0.25 * Math.sin(2 * phase);
        const balancePitch =
          Math.sin(elapsed * 2.35) * 0.125 + Math.sin(elapsed * 5.1) * 0.032;
        const rotX = 0.16 + balancePitch;
        const rotZ = Math.sin(elapsed * 1.45) * 0.06;
        holder.rotation.set(rotX, rotY, rotZ);
        holder.position.y = baseY + Math.sin(elapsed * 2.15) * 0.065 + enterLift + hoverLift;
        holder.position.x = Math.sin(elapsed * 1.2) * 0.055;
      } else if (mode === 'dual-sided') {
        movingGroup.position.set(0, 0, 0);
        const phase = elapsed * 0.98;
        const rotY = phase - 0.34 * Math.sin(2 * phase);
        const rotX = -0.24 + Math.sin(elapsed * 0.95) * 0.14;
        const rotZ = Math.sin(elapsed * 0.65) * 0.05;
        holder.rotation.set(rotX, rotY, rotZ);
        holder.position.y = baseY + Math.sin(elapsed * 1.45) * 0.06 + enterLift + hoverLift;
        holder.position.x = 0;
      } else {
        movingGroup.position.set(0, 0, 0);
        const rotY = Math.sin(elapsed * 1.05) * 0.56;
        const rotX = -0.35 + Math.sin(elapsed * 1.25 + 0.6) * 0.15;
        const rotZ = Math.sin(elapsed * 0.72) * 0.055;
        holder.rotation.set(rotX, rotY, rotZ);
        holder.position.y = baseY + Math.sin(elapsed * 1.45) * 0.06 + enterLift + hoverLift;
        holder.position.x = 0;
      }
    };

    const applyLoadedGeometry = (cfg, nextSrc, loaded) => {
      mesh.geometry = loaded.geometry;
      edgeLines.geometry = loaded.edges;

      if (loaded.moving) {
        movingMesh.geometry = loaded.moving.geometry;
        movingEdgeLines.geometry = loaded.moving.edges;
        movingMesh.visible = true;
        movingEdgeLines.visible = true;
        activeStroke = loaded.moving.stroke;
      } else {
        movingMesh.visible = false;
        movingEdgeLines.visible = false;
        activeStroke = null;
        movingGroup.position.set(0, 0, 0);
      }

      if (loaded.clamps?.length) {
        activeClampCount = Math.min(loaded.clamps.length, clampSlots.length);
        for (let i = 0; i < clampSlots.length; i++) {
          const slot = clampSlots[i];
          if (i < activeClampCount) {
            const c = loaded.clamps[i];
            slot.mode = c.mode || 0;
            slot.mesh.geometry = c.geometry;
            slot.edges.geometry = c.edges;
            slot.mesh.visible = true;
            slot.edges.visible = true;
            slot.pivot.set(c.pivot[0], c.pivot[1], c.pivot[2]);
            slot.group.position.copy(slot.pivot);
            slot.axis.set(c.axis[0], c.axis[1], c.axis[2]).normalize();
            slot.maxAngle = c.maxAngle;
            slot.group.quaternion.identity();
          } else {
            slot.mesh.visible = false;
            slot.edges.visible = false;
            slot.group.position.set(0, 0, 0);
            slot.group.quaternion.identity();
          }
        }
      } else {
        activeClampCount = 0;
        for (const slot of clampSlots) {
          slot.mesh.visible = false;
          slot.edges.visible = false;
          slot.group.position.set(0, 0, 0);
          slot.group.quaternion.identity();
        }
      }

      currentElapsed = modelElapsedBySrc.get(nextSrc) || 0;
      lastFrameTime = performance.now();
      enterProgress = !reducedMotion && hasPaintedModel ? 0 : 1;
      hasPaintedModel = true;

      if (reducedMotion) {
        holder.scale.setScalar(1);
        if (cfg?.motion === 'actuator') {
          holder.rotation.set(0.22, -0.3, -0.04);
          if (activeStroke) {
            movingGroup.position.set(
              activeStroke[0] * 0.55,
              activeStroke[1] * 0.55,
              activeStroke[2] * 0.55
            );
          }
        } else if (cfg?.motion === 'linespider') {
          holder.rotation.set(0.36, -0.52, 0);
          for (let i = 0; i < activeClampCount; i++) {
            const slot = clampSlots[i];
            if (slot.mode === 1) {
              slot.group.position.set(
                slot.pivot.x + slot.axis.x * slot.maxAngle * 0.5,
                slot.pivot.y + slot.axis.y * slot.maxAngle * 0.5,
                slot.pivot.z + slot.axis.z * slot.maxAngle * 0.5
              );
            } else {
              slot.group.quaternion.setFromAxisAngle(slot.axis, slot.maxAngle * 0.45);
            }
          }
        } else if (cfg?.motion === 'rover') {
          holder.rotation.set(0.27, -0.95, 0);
          for (let i = 0; i < activeClampCount; i++) {
            const slot = clampSlots[i];
            slot.group.position.copy(slot.pivot);
            slot.group.quaternion.identity();
          }
        } else {
          holder.rotation.set(-0.38, 0.32, 0);
        }
        holder.position.y = cfg?.offsetY || 0;
        holder.position.x = 0;
      } else {
        applyMotion(currentElapsed, 0);
      }

      mesh.visible = true;
      edgeLines.visible = true;
      renderer.render(scene, camera);
      setLoadedSrc(nextSrc);
    };

    const syncModel = () => {
      const cfg = modelRef.current;
      const nextSrc = cfg?.src || null;
      if (nextSrc === activeSrc) return;
      if (activeSrc) {
        modelElapsedBySrc.set(activeSrc, currentElapsed);
      }
      activeSrc = nextSrc;
      const token = ++loadToken;

      if (!nextSrc) {
        mesh.visible = false;
        edgeLines.visible = false;
        movingMesh.visible = false;
        movingEdgeLines.visible = false;
        activeStroke = null;
        activeClampCount = 0;
        for (const slot of clampSlots) {
          slot.mesh.visible = false;
          slot.edges.visible = false;
        }
        return;
      }

      const cached = getCachedBoardGeometry(cfg);
      if (cached) {
        applyLoadedGeometry(cfg, nextSrc, cached);
        return;
      }

      loadBoardGeometry(cfg)
        .then((loaded) => {
          if (token !== loadToken || !loaded) return;
          applyLoadedGeometry(cfg, nextSrc, loaded);
        })
        .catch(() => {});
    };

    syncFnRef.current = syncModel;
    // Kick off model fetch first, then pre-compile shaders while bytes finish decoding
    syncModel();
    if (!mesh.visible) {
      renderer.compile(scene, camera);
    }

    const renderLoop = (now) => {
      if (document.hidden || !inViewport) {
        rafId = 0;
        return;
      }
      if (mesh.visible && document.body.style.overflow !== 'hidden') {
        const dt = Math.min(0.05, Math.max(0, (now - lastFrameTime) * 0.001));
        lastFrameTime = now;
        currentElapsed += dt;
        if (activeSrc) {
          modelElapsedBySrc.set(activeSrc, currentElapsed);
        }
        applyMotion(currentElapsed, dt);
        renderer.render(scene, camera);
      } else {
        lastFrameTime = now;
      }
      rafId = requestAnimationFrame(renderLoop);
    };

    syncLoopState = () => {
      if (reducedMotion) return;
      if (!document.hidden && inViewport) {
        if (!rafId) {
          lastFrameTime = performance.now();
          rafId = requestAnimationFrame(renderLoop);
        }
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    document.addEventListener('visibilitychange', syncLoopState);
    syncLoopState();

    return () => {
      if (activeSrc) {
        modelElapsedBySrc.set(activeSrc, currentElapsed);
      }
      syncFnRef.current = null;
      loadToken++;
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', syncLoopState);
      io.disconnect();
      ro.disconnect();
      warmGeo.dispose();
      warmEdgeGeo.dispose();
      material.dispose();
      edgeMaterial.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div ref={containerRef} className={`relative w-full h-full ${className}`}>
      <canvas
        ref={canvasRef}
        className={`block w-full h-full pointer-events-none transition-opacity duration-150 ${
          isReady ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
