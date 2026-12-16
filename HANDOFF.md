# Session Handoff — Robotic Portfolio (`c:\Programming\robotic-portfolio`)

## 1. Current State
- **Git Status:** Clean working tree at commit `d07a38b` (`Optimized loading. Updated resume`).
- **Stack:** React 19 + Vite 8 + Tailwind CSS v4 + Three.js (`three`), with Node build-time CAD compilers (`cfb`, `occt-import-js`).
- **Checks:** `npm run lint` and `npm run build` both pass with zero errors.

---

## 2. Implemented Features & Design Decisions

### Landing Page (Omnitrix Hologram Dial)
- **Theme:** Minimal Alien X / Ben 10 space motif with subtle `#4ade80` emerald accents and symmetrical gap-style Omnitrix logo (`OmnitrixIcon`).
- **Interactive Omnitrix Carousel ([OmnitrixDial.jsx](src/components/OmnitrixDial.jsx)):**
  - Boot animation transitions directly into the hologram dial view.
  - 4 highlighted projects with solid Ben 10 alien icons:
    - `buck-converter` (`5V Buck Converter`) — Omniverse Feedback
    - `battery-pack-boards` (`Battery Management System`) — Omniverse Buzzshock
    - `actuator-controller` (`4-Channel Actuator Controller`) — Four Arms
    - `pid-robot` (`Self-Balancing Robot`) — XLR8
  - Auto-cycles projects while preserving elapsed dwell time across hover pauses; returning from a project page restores `bootState.lastProjectId` ([bootState.js](src/bootState.js)).
  - Top-left logo/name is non-clickable on Home; `About Me` ([AboutOverlay.jsx](src/components/AboutOverlay.jsx)) and `Resume` share matching styling.
  - Prefetches `ProjectDetail` + tiny 2D CAD payloads (`pcb.json.gz`, `sch.json.gz`) at 150ms after mount for instant navigation.

### Project Detail Page ([ProjectDetail.jsx](src/pages/ProjectDetail.jsx))
- **Editorial Layout:**
  - Top header with `Return home`, project title, description (`project.desc`), and single-line metadata bar (dot-separated tools without a `"Tools"` label + external links/docs/GitHub).
  - **Unified Showcase Stage:** `PcbCadViewer` (`cad: true` projects: `buck-converter`, `battery-pack-boards`) and `ProjectGallery` (`actuator-controller`, `pid-robot`) share the exact same container dimensions (`h-[25rem] sm:h-[31rem] md:h-[35rem]`, `rounded-xl border border-white/[0.09]`).
  - **Sections (in order):**
    1. **Technical Highlights** — Hairline-divided rows (`17.5rem` left title column + right prose).
    2. **Design Choices** — Matching row format; `chose` subtitle removed and `why` + `tradeoff`/`tradeoffs` combined into one continuous paragraph. (Original writing in [content.js](src/data/content.js) preserved verbatim.)
    3. **Future Improvements** (when present) + bottom `Return home` button.

### Interactive Native Altium + STEP PCB Viewer (`src/components/cad/`)
- **Tabs & Controls ([PcbCadViewer.jsx](src/components/cad/PcbCadViewer.jsx)):**
  - Tab order: **PCB** (default) → **Schematic** → **3D**.
  - Top-right controls: **Zoom In**, **Zoom Out**, **Reset** (no Expand/fullscreen button, no bottom-right interaction hint).
  - **Altium-style bottom bar** (used on both desktop and mobile so the canvas stays 100% unobstructed; centered on mobile, left-aligned on desktop):
    - **PCB:** Color-coded checkboxes for signal layers only — **Top**, **GND**, **PWR**, **Bottom**. Keep-Out/Board outline and Multi-Layer (THT) pads/vias are always rendered; Top/Bottom Overlays, large GND pours, and polygons are stripped/hidden, while small local/power polygons render in draft mode.
    - **Schematic:** Sheet tabs with Altium-style `[◄ | ►]` scroll arrows when tabs overflow (hidden completely for single-sheet projects like `buck-converter`).
    - **3D:** **Isometric** (default) and **Top** views (**Bottom** hidden for `buck-converter` and `battery-pack-boards`). Active preset unhighlights automatically on user rotate/pan/zoom (`OrbitControls` `start` event).

- **2D Renderers & 3D Viewer:**
  - [PcbCanvas.jsx](src/components/cad/PcbCanvas.jsx): Memoized layer-indexed primitives, `useLayoutEffect` synchronous first paint, `0.90×` centered fit; BMS auto-rotated 90° into landscape.
  - [SchCanvas.jsx](src/components/cad/SchCanvas.jsx): Tightly cropped sheets with `1–6` / `A–D` engineering zone borders (no title blocks), word-wrapped & clipped sticky notes (`RECORD=28`/`209`), harnesses, blankets, and subtle dot grid.
  - [StepViewer3D.jsx](src/components/cad/StepViewer3D.jsx) & [stepLoader.js](src/components/cad/stepLoader.js): Decoupled from `cadLoader.js` so Three.js (`540 KB`) is only loaded for the 3D tab. Uses 256-entry sRGB LUT, deferred `RoomEnvironment` PMREM bake (~45ms), keeps WebGL alive across tab switches with paused `rAF` when inactive, and adapts camera distance on narrow mobile viewports.

---

## 3. Native CAD Build Pipeline (`scripts/`)
- Drop raw `.SchDoc`, `.PcbDoc`, and `.step`/`.stp` files into `public/cad/<project-id>/` and run:
  ```bash
  npm run build-cad
  ```
- Compilers:
  - [scripts/altium-sch.mjs](scripts/altium-sch.mjs) → `sch.json.gz`
  - [scripts/altium-pcb.mjs](scripts/altium-pcb.mjs) → `pcb.json.gz` (Mid-Layer 1 → `GND`, Mid-Layer 2 → `PWR`)
  - [scripts/step-to-cbin.mjs](scripts/step-to-cbin.mjs) → `board3d.cbin.gz` (includes sculpted dogbone 15 Ω ±5% Brown-Green-Black-Gold axial resistors for BMS)
  - [scripts/build-cad.mjs](scripts/build-cad.mjs) → emits `public/cad-baked/<project-id>/*` and static [src/components/cad/cadManifests.generated.js](src/components/cad/cadManifests.generated.js) for 0ms manifest lookup.
- `npm run build` runs `vite build`, copies `dist/404.html`, and removes `dist/cad` so raw CAD sources never ship to GitHub Pages.

---

## 4. Guardrails & Constraints for Future Sessions
- **Do not uncomment** archived projects (`electric-longboard`, `hud`, `imu-tracker`, `drivetrain`) or commented-out photos/links in [src/data/content.js](src/data/content.js).
- **Do not add** the CAD viewer to `actuator-controller` (confidential work project) or `pid-robot`.
- **Do not rewrite** the user's `decisions` or `highlights` copy in [src/data/content.js](src/data/content.js) unless explicitly asked.
- **Keep PCB Layout filters restricted** to signal layers only (no overlays, keep-out checkbox, multi-layer checkbox, or polygon toggles).
