# LIFEVERSE 3D Assets Guide

All vehicles, humanoid avatars, NPCs, quad-rotor drones, palm/branching trees, fountain, and multi-tiered skyscrapers are currently generated procedurally using high-poly sculpted Babylon.js geometry (`CreateRibbon`, `CreateLathe`, `CreateTube`, `CreateTorus`, PBR clearcoat & metallic reflections) so there are zero missing downloads and instant load times over Wi-Fi.

## Dropping in External `.glb` / `.gltf` Models Later

If you want to swap in photorealistic Blender, Sketchfab, Mixamo, or Poly Haven `.glb` models:

1. Place files in:
   - `assets/characters/` (rigged avatars)
   - `assets/vehicles/` (cars & bikes)
   - `assets/environments/` (buildings & props)
2. Install `@babylonjs/loaders` inside `apps/game`:
   ```bash
   pnpm --filter @lifeverse/game add @babylonjs/loaders
   ```
3. Import `@babylonjs/loaders/glTF` and load with `SceneLoader.ImportMeshAsync("", "/models/", "supercar.glb", scene)`.
