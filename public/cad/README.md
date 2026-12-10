# Native CAD Drop-In Folders

Drop your native Altium and STEP files into the matching project folder below, then run:

```bash
npm run build-cad
```

## Folders
- `public/cad/buck-converter/` — **5V Buck Converter**
- `public/cad/battery-pack-boards/` — **Battery Management System**

## Supported Files (drop directly into each project folder, subfolders supported)
- **Schematics**: One or more `.SchDoc` files (hierarchical designs are detected automatically via Sheet Symbols)
- **PCB Layout**: `.PcbDoc` file
- **3D Colored Model**: `.step` or `.stp` file (preserves soldermask, pad, and component colors)

> Note: `npm run build-cad` compiles your native CAD files into fast, compressed web assets inside `public/cad-baked/<project-id>/`. Raw `.SchDoc`, `.PcbDoc`, and `.step`/`.stp` files are automatically excluded from the production `dist/` deploy bundle so your live site stays fast and lightweight.
