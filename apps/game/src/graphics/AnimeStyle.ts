import {
  Color3,
  DynamicTexture,
  Mesh,
  PBRMaterial,
  Scene,
  Texture,
  TransformNode,
} from "@babylonjs/core";

const toonRampCache = new WeakMap<Scene, DynamicTexture>();

/**
 * Generates a crisp 4-band anime cel-shading gradient ramp texture!
 * When applied with bright daylight lighting + inverted ink outlines,
 * every Blender model renders with crisp Genshin/anime-style stepped shadows.
 */
export function getAnimeToonRamp(scene: Scene): DynamicTexture {
  const existing = toonRampCache.get(scene);
  if (existing) return existing;

  const tex = new DynamicTexture("anime_toon_ramp", { width: 256, height: 1 }, scene, false);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const stops = [
    [0, 128, "#8A92B2"], // cool stylized anime shadow
    [128, 196, "#CBD5F0"], // soft midtone
    [196, 238, "#F1F5FF"], // sunlit base
    [238, 256, "#FFFFFF"], // crisp specular anime highlight
  ] as const;
  for (const [x0, x1, col] of stops) {
    ctx.fillStyle = col;
    ctx.fillRect(x0, 0, x1 - x0, 1);
  }
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  tex.update(false);
  toonRampCache.set(scene, tex);
  return tex;
}

/**
 * Applies crisp dark anime ink outlines + cel-like stepped material response
 * onto any loaded Blender GLB hierarchy (hero character, dragon boss, ships, vehicles!).
 */
export function applyAnimeStyle(
  root: TransformNode,
  opts?: { outlineWidth?: number; outlineColor?: Color3; outlineAlpha?: number; skipOutlines?: boolean }
): void {
  const outlineWidth = opts?.outlineWidth ?? 0.016;
  const outlineColor = opts?.outlineColor ?? new Color3(0.08, 0.09, 0.16);
  const outlineAlpha = opts?.outlineAlpha ?? 0.85;

  for (const abstractMesh of root.getChildMeshes()) {
    const mat = abstractMesh.material;
    if (mat instanceof PBRMaterial) {
      // Keep emissive glowing accents punchy while making fabrics/skin crisp matte cel-lit
      const isGlassOrPaint = /Glass|Paint|Chrome|Alloy|Visor|TrainWhite/i.test(mat.name);
      if (!isGlassOrPaint) {
        mat.metallic = Math.min(mat.metallic ?? 0, 0.08);
        mat.roughness = Math.max(mat.roughness ?? 0.62, 0.62);
        // Subtle self-illumination lift so shadow sides stay colorful like anime art (never muddy black!)
        if (!mat.emissiveColor || (mat.emissiveColor.r + mat.emissiveColor.g + mat.emissiveColor.b) < 0.05) {
          mat.emissiveColor = mat.albedoColor.scale(0.14);
        }
      }
    }

    if (!opts?.skipOutlines && abstractMesh instanceof Mesh) {
      // Skip tiny/emissive eye sparkles & glass panes from ink outlines
      const nm = abstractMesh.name;
      if (/Glass|Spark|Eye|Neon|Glow|Fire|Bolt|Breath|Trail|Steam/i.test(nm)) continue;
      abstractMesh.renderOutline = true;
      abstractMesh.outlineWidth = outlineWidth;
      abstractMesh.outlineColor = outlineColor;
      void outlineAlpha;
    }
  }
}
