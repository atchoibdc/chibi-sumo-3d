# Custom Unity 3D Character Models (`.glb` / `.gltf`)

This game loads **Unity-authored 3D character models** listed in [`manifest.json`](./manifest.json).

## Active Characters
- **`01_yokozuna.glb`** — Built inside the connected Unity project (`Assets/Characters/01_Yokozuna/01_Yokozuna.prefab`) via **`Tools → Chibi Sumo → Build 01 - Yokozuna & Export GLB`** and exported directly into this folder.

## Adding More Characters (`02`, `03`, ...)
1. Export your new character `.glb` into `public/models/` (for example, `02_ozeki.glb`).
2. Add an entry to [`manifest.json`](./manifest.json):
   ```json
   {
     "id": "02_ozeki",
     "name": "Ozeki",
     "url": "./models/02_ozeki.glb",
     "targetHeight": 2.68,
     "rotationYOffset": 0
   }
   ```
3. You can optionally pin any wrestler in `src/roster.js` to a specific model via `modelId: "02_ozeki"`, or let `SumoModelLoader` distribute all registered character models across the tournament roster automatically.

## Automatic Features
- **Scale & Grounding**: Each `.glb` is automatically normalized to `targetHeight` (`2.68m`) with soles grounded cleanly at `y = 0`.
- **Live Rig Animation**: Any Unity hierarchy nodes named `Body`, `Head`, `Topknot`, `LeftArm`, `RightArm`, `LeftLeg`, `RightLeg`, `Apron`, `LeftBrow`, and `RightBrow` are automatically bound to Three.js combat animations (waddling, *harite* open-palm thrusts, breathing, teetering, and topknot/apron sway).
- **Per-Wrestler Mawashi Tinting**: Materials named `MawashiCloth` (or matching `/mawashi|belt|loin|aproncloth/i`) are automatically re-colored per wrestler while preserving braided white ropes, gold trim, gold fringe, and white *shide* pendants.
