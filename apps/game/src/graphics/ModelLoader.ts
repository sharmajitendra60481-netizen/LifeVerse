import "@babylonjs/loaders/glTF";
import {
  Color3,
  LoadAssetContainerAsync,
  PBRMaterial,
  Scene,
  TransformNode,
  type AssetContainer,
} from "@babylonjs/core";

import { applyAnimeStyle } from "./AnimeStyle";

export type BlenderModelName =
  | "character"
  | "supercar"
  | "suv"
  | "sportbike"
  | "helicopter"
  | "speedboat"
  | "dragon_boss"
  | "pirate_ship"
  | "cyber_train"
  | "house_villa"
  | "tower_modern"
  | "pine_tree"
  | "palm_tree";

const containerCache = new WeakMap<Scene, Map<BlenderModelName, Promise<AssetContainer | null>>>();

function getSceneCache(scene: Scene): Map<BlenderModelName, Promise<AssetContainer | null>> {
  let map = containerCache.get(scene);
  if (!map) {
    map = new Map();
    containerCache.set(scene, map);
  }
  return map;
}

/**
 * Loads each Blender-exported GLB once per Scene and caches its AssetContainer
 * so we can instantiate hundreds of crisp trees, houses, skyscrapers, cars & characters!
 */
export function loadModelContainer(scene: Scene, name: BlenderModelName): Promise<AssetContainer | null> {
  const cache = getSceneCache(scene);
  const existing = cache.get(name);
  if (existing) return existing;

  const baseUrl = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
  const p = LoadAssetContainerAsync(`${baseUrl}models/${name}.glb`, scene)
    .then((container) => {
      // Slightly enrich exported Blender PBR clearcoat & metallic reflections under our sky cubemap
      for (const mat of container.materials) {
        if (mat instanceof PBRMaterial) {
          if (/Paint|Jacket|TowerGlass|CarGlass|HeliGlass|BoatGlass/i.test(mat.name)) {
            mat.clearCoat.isEnabled = true;
            mat.clearCoat.intensity = Math.max(mat.clearCoat.intensity, 0.8);
          }
        }
      }
      return container;
    })
    .catch((err) => {
      console.warn(`[ModelLoader] Failed to load /models/${name}.glb:`, err);
      return null;
    });

  cache.set(name, p);
  return p;
}

export async function spawnBlenderModel(
  scene: Scene,
  name: BlenderModelName,
  instanceName: string,
  options?: {
    parent?: TransformNode;
    paintHex?: string;
    paintMaterialRegex?: RegExp;
    scale?: number;
    rotateY?: number;
  }
): Promise<TransformNode | null> {
  const container = await loadModelContainer(scene, name);
  if (!container || scene.isDisposed) return null;

  const entries = container.instantiateModelsToScene(
    (src) => `${instanceName}_${src}`,
    false,
    { doNotInstantiate: false }
  );

  const holder = new TransformNode(instanceName, scene);
  if (options?.parent) holder.parent = options.parent;

  for (const root of entries.rootNodes) {
    root.parent = holder;
  }
  if (options?.scale !== undefined) holder.scaling.setAll(options.scale);
  if (options?.rotateY !== undefined) holder.rotation.y = options.rotateY;

  // Apply custom metallic livery paint color to body/jacket materials!
  if (options?.paintHex) {
    const regex = options.paintMaterialRegex ?? /Paint|Jacket/i;
    const col = Color3.FromHexString(options.paintHex);
    const seen = new Set<string>();
    for (const m of holder.getChildMeshes()) {
      const mat = m.material;
      if (mat && mat instanceof PBRMaterial && regex.test(mat.name) && !seen.has(mat.name)) {
        const cloned = mat.clone(`${instanceName}_${mat.name}`);
        cloned.albedoColor = col;
        seen.add(mat.name);
        // Assign cloned paint to matching siblings
        for (const sm of holder.getChildMeshes()) {
          if (sm.material === mat) sm.material = cloned;
        }
      }
    }
  }

  // Apply crisp anime ink outlines & vibrant cel lighting lift to heroes, bosses, vehicles & ships!
  if (name === "character") {
    applyAnimeStyle(holder, { outlineWidth: 0.013, outlineAlpha: 0.88 });
  } else if (name === "dragon_boss" || name === "pirate_ship" || name === "cyber_train") {
    applyAnimeStyle(holder, { outlineWidth: 0.09, outlineAlpha: 0.72 });
  } else if (name === "supercar" || name === "suv" || name === "sportbike" || name === "helicopter" || name === "speedboat") {
    applyAnimeStyle(holder, { outlineWidth: 0.018, outlineAlpha: 0.65 });
  }

  return holder;
}
