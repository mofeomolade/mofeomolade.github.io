/**
 * Native CAD asset compiler (`npm run build-cad`).
 *
 * Scans every project folder inside `public/cad/<project-id>/` (recursively) for:
 *   - `.SchDoc` (Altium schematics — single or multi-sheet hierarchical)
 *   - `.PcbDoc` (Altium 2D PCB layout)
 *   - `.step` / `.stp` (Full-color 3D STEP model)
 *
 * Outputs compact, gzipped viewer-ready files into `public/cad-baked/<project-id>/`:
 *   - `manifest.json`
 *   - `sch.json.gz`   (if any `.SchDoc` present)
 *   - `pcb.json.gz`   (if `.PcbDoc` present)
 *   - `board3d.cbin.gz` (if `.step`/`.stp` present)
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { parseSchDoc, buildSchHierarchy } from './altium-sch.mjs';
import { parsePcbDoc } from './altium-pcb.mjs';
import { compileStepToCbin, postProcessExistingCbin } from './step-to-cbin.mjs';

const SOLDERMASK_TINTS = {
  'battery-pack-boards': 'blue',
  'buck-converter': 'green',
};

const PCB_LAYER_NAMES = {
  'buck-converter': { mid1: 'GND', mid2: 'PWR' },
  'battery-pack-boards': { mid1: 'GND', mid2: 'PWR' },
};

const CAD_SRC_ROOT = path.resolve('public/cad');
const CAD_OUT_ROOT = path.resolve('public/cad-baked');

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function fmtKB(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

async function buildProject(projectId, srcDir) {
  const files = walkFiles(srcDir);
  const schFiles = files.filter((f) => /\.schdoc$/i.test(f));
  const pcbFiles = files.filter((f) => /\.pcbdoc$/i.test(f));
  const stepFiles = files.filter((f) => /\.(step|stp)$/i.test(f));

  if (schFiles.length === 0 && pcbFiles.length === 0 && stepFiles.length === 0) {
    console.log(`• [${projectId}] No .SchDoc, .PcbDoc, or .step/.stp files yet (skipped)`);
    return;
  }

  const outDir = path.join(CAD_OUT_ROOT, projectId);
  fs.mkdirSync(outDir, { recursive: true });

  const manifest = {
    projectId,
    updatedAt: new Date().toISOString(),
    hasSch: false,
    hasPcb: false,
    has3d: false,
    sheets: [],
    hierarchy: [],
    pcbLayers: [],
  };

  // 1. Schematics (.SchDoc)
  if (schFiles.length > 0) {
    const sheets = [];
    for (const f of schFiles) {
      try {
        sheets.push(parseSchDoc(f));
      } catch (err) {
        console.warn(`  ! Failed parsing ${path.basename(f)}: ${err.message}`);
      }
    }
    if (sheets.length > 0) {
      const hierarchy = buildSchHierarchy(sheets);
      const schPayload = { sheets, hierarchy };
      const gz = zlib.gzipSync(Buffer.from(JSON.stringify(schPayload)), { level: 9 });
      fs.writeFileSync(path.join(outDir, 'sch.json.gz'), gz);
      manifest.hasSch = true;
      manifest.sheets = sheets.map((s, idx) => ({ index: idx, file: s.file, title: s.title }));
      manifest.hierarchy = hierarchy;
      console.log(`✓ [${projectId}] SCH: ${sheets.length} sheet(s) -> sch.json.gz (${fmtKB(gz.length)})`);
    }
  }

  // 2. PCB Layout (.PcbDoc)
  if (pcbFiles.length > 0) {
    // Pick largest .PcbDoc if multiple exist
    const pcbPath = pcbFiles.sort((a, b) => fs.statSync(b).size - fs.statSync(a).size)[0];
    try {
      const pcb = parsePcbDoc(pcbPath, { layerNames: PCB_LAYER_NAMES[projectId] || {} });
      const gz = zlib.gzipSync(Buffer.from(JSON.stringify(pcb)), { level: 9 });
      fs.writeFileSync(path.join(outDir, 'pcb.json.gz'), gz);
      manifest.hasPcb = true;
      manifest.pcbLayers = pcb.layers;
      const draftPolys = pcb.primitives.regions.length;
      console.log(
        `✓ [${projectId}] PCB (${path.basename(pcbPath)}): ${pcb.primitives.tracks.length} tracks, ` +
          `${pcb.primitives.pads.length} pads, ${pcb.primitives.vias.length} vias, ` +
          `${draftPolys} draft polys (${pcb.skippedLargePours || 0} large GND/pours stripped) -> pcb.json.gz (${fmtKB(gz.length)})`
      );
    } catch (err) {
      console.warn(`  ! Failed parsing ${path.basename(pcbPath)}: ${err.message}`);
    }
  }

  // 3. 3D Colored STEP (.step / .stp) — skip re-tessellation if baked file is already newer than source (unless --force)
  if (stepFiles.length > 0) {
    const stepPath = stepFiles.sort((a, b) => fs.statSync(b).size - fs.statSync(a).size)[0];
    const cbinOut = path.join(outDir, 'board3d.cbin.gz');
    const force = process.argv.includes('--force');
    const isFresh =
      !force &&
      fs.existsSync(cbinOut) &&
      fs.statSync(cbinOut).mtimeMs >= fs.statSync(stepPath).mtimeMs;

    const soldermaskTint = SOLDERMASK_TINTS[projectId] || 'auto';
    const sculptAxials = projectId === 'battery-pack-boards';
    if (isFresh) {
      const pp = postProcessExistingCbin(cbinOut, { soldermaskTint, sculptAxials });
      manifest.has3d = true;
      console.log(
        `✓ [${projectId}] 3D (${path.basename(stepPath)}): up to date (${fmtKB(pp.bakedBytes)}` +
          `${pp.rotated ? ', rotated 90°' : ''}${pp.upgradedAxials ? `, sculpted ${pp.upgradedAxials} axial resistors` : ''})`
      );
    } else {
      try {
        const { buffer, stats } = await compileStepToCbin(stepPath, { soldermaskTint, sculptAxials });
        fs.writeFileSync(cbinOut, buffer);
        manifest.has3d = true;
        console.log(
          `✓ [${projectId}] 3D (${path.basename(stepPath)}): ${stats.triangles.toLocaleString()} tris ` +
            `(${fmtKB(stats.rawBytes)} -> ${fmtKB(stats.bakedBytes)})`
        );
      } catch (err) {
        console.warn(`  ! Failed compiling ${path.basename(stepPath)}: ${err.message}`);
      }
    }
  }

  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return manifest;
}

async function main() {
  if (!fs.existsSync(CAD_SRC_ROOT)) {
    console.log('No public/cad directory found.');
    return;
  }

  const dirs = fs
    .readdirSync(CAD_SRC_ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory());

  const allManifests = {};
  for (const d of dirs) {
    const m = await buildProject(d.name, path.join(CAD_SRC_ROOT, d.name));
    if (m) allManifests[d.name] = m;
  }

  // Emit static manifest index so the browser renders CAD tabs with 0ms manifest round-trip
  const genPath = path.resolve('src/components/cad/cadManifests.generated.js');
  fs.writeFileSync(
    genPath,
    `// Auto-generated by scripts/build-cad.mjs — do not edit manually\nexport const CAD_MANIFESTS = ${JSON.stringify(allManifests, null, 2)};\n`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
