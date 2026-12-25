import {
  Color3,
  Color4,
  DefaultRenderingPipeline,
  DirectionalLight,
  DynamicTexture,
  HemisphericLight,
  ImageProcessingConfiguration,
  Mesh,
  RawCubeTexture,
  Scene,
  ShadowGenerator,
  StandardMaterial,
} from "@babylonjs/core";
import type { TimeOfDayMode } from "@lifeverse/shared-types";

export interface CgiLightingRig {
  hemi: HemisphericLight;
  sun: DirectionalLight;
  shadowGen: ShadowGenerator;
  skyMat: StandardMaterial;
  pipeline: DefaultRenderingPipeline;
  setMode: (mode: TimeOfDayMode) => void;
  getMode: () => TimeOfDayMode;
  dispose: () => void;
}

function makeSkyTexture(scene: Scene, mode: TimeOfDayMode): DynamicTexture {
  const tex = new DynamicTexture(`sky_tex_${mode}`, { width: 1024, height: 512 }, scene, false);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);

  if (mode === "sunset") {
    grad.addColorStop(0.0, "#0F172A");
    grad.addColorStop(0.18, "#312E81");
    grad.addColorStop(0.36, "#7C3AED");
    grad.addColorStop(0.49, "#EC4899");
    grad.addColorStop(0.57, "#FB923C");
    grad.addColorStop(0.64, "#FDE68A");
    grad.addColorStop(0.74, "#334155");
    grad.addColorStop(1.0, "#0F172A");
  } else if (mode === "night") {
    grad.addColorStop(0.0, "#020617");
    grad.addColorStop(0.28, "#0F172A");
    grad.addColorStop(0.48, "#1E1B4B");
    grad.addColorStop(0.62, "#312E81");
    grad.addColorStop(0.74, "#0F172A");
    grad.addColorStop(1.0, "#020617");
  } else {
    grad.addColorStop(0.0, "#1D4ED8");
    grad.addColorStop(0.32, "#3B82F6");
    grad.addColorStop(0.54, "#93C5FD");
    grad.addColorStop(0.66, "#E0F2FE");
    grad.addColorStop(0.78, "#64748B");
    grad.addColorStop(1.0, "#1E293B");
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle stars in sunset zenith & night sky
  if (mode !== "day") {
    const count = mode === "night" ? 190 : 85;
    for (let i = 0; i < count; i++) {
      const sx = (i * 173.7) % 1024;
      const sy = (i * 53.3) % (mode === "night" ? 260 : 170);
      const r = i % 5 === 0 ? 1.8 : 0.9;
      ctx.fillStyle = i % 9 === 0 ? "rgba(186,230,253,0.9)" : "rgba(255,255,255,0.75)";
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Stylized drifting sunset/day cloud bands
  if (mode !== "night") {
    ctx.globalAlpha = mode === "sunset" ? 0.34 : 0.4;
    for (let i = 0; i < 16; i++) {
      const cx = ((i * 89) % 1024);
      const cy = 205 + (i % 5) * 18;
      const cw = 90 + (i % 4) * 55;
      const ch = 12 + (i % 3) * 8;
      const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, cw * 0.6);
      cg.addColorStop(0, mode === "sunset" ? "#FED7AA" : "#FFFFFF");
      cg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Dramatic sun or cyber moon glow
  const sunX = mode === "night" ? 680 : 320;
  const sunY = mode === "day" ? 175 : mode === "sunset" ? 286 : 165;
  const rInner = mode === "night" ? 14 : 26;
  const rOuter = mode === "sunset" ? 210 : 130;
  const sg = ctx.createRadialGradient(sunX, sunY, rInner, sunX, sunY, rOuter);
  if (mode === "sunset") {
    sg.addColorStop(0, "rgba(255,251,235,1)");
    sg.addColorStop(0.22, "rgba(253,186,116,0.8)");
    sg.addColorStop(0.55, "rgba(236,72,153,0.28)");
    sg.addColorStop(1, "rgba(236,72,153,0)");
  } else if (mode === "night") {
    sg.addColorStop(0, "rgba(224,242,254,0.95)");
    sg.addColorStop(0.25, "rgba(125,211,252,0.45)");
    sg.addColorStop(1, "rgba(56,189,248,0)");
  } else {
    sg.addColorStop(0, "rgba(255,255,240,1)");
    sg.addColorStop(0.28, "rgba(254,240,138,0.65)");
    sg.addColorStop(1, "rgba(254,240,138,0)");
  }
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, 1024, 512);

  tex.update();
  return tex;
}

/**
 * Generates a crisp procedural reflection cubemap so metallic cars, glass skyscrapers,
 * visors, and wet roads exhibit authentic CGI sky & horizon specular reflections.
 */
function createProceduralEnvCube(scene: Scene, mode: TimeOfDayMode): RawCubeTexture {
  const size = 64;
  const top =
    mode === "sunset" ? [38, 32, 94] : mode === "night" ? [10, 16, 40] : [58, 128, 240];
  const horizon =
    mode === "sunset" ? [251, 146, 110] : mode === "night" ? [68, 56, 148] : [205, 232, 255];
  const bottom =
    mode === "sunset" ? [24, 28, 48] : mode === "night" ? [8, 12, 26] : [58, 72, 92];

  const faces: Uint8Array[] = [];
  for (let f = 0; f < 6; f++) {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const v = y / (size - 1);
      let r: number;
      let g: number;
      let b: number;

      if (f === 2) {
        // +Y sky face
        r = top[0];
        g = top[1];
        b = top[2];
      } else if (f === 3) {
        // -Y ground face
        r = bottom[0];
        g = bottom[1];
        b = bottom[2];
      } else if (v < 0.5) {
        const t = v / 0.5;
        r = top[0] + (horizon[0] - top[0]) * t * t;
        g = top[1] + (horizon[1] - top[1]) * t * t;
        b = top[2] + (horizon[2] - top[2]) * t * t;
      } else {
        const t = (v - 0.5) / 0.5;
        r = horizon[0] + (bottom[0] - horizon[0]) * Math.pow(t, 0.7);
        g = horizon[1] + (bottom[1] - horizon[1]) * Math.pow(t, 0.7);
        b = horizon[2] + (bottom[2] - horizon[2]) * Math.pow(t, 0.7);
      }

      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        // Add subtle neon reflection glints on side faces for rich car paint highlights
        const glint = f === 0 && v > 0.35 && v < 0.56 && Math.abs(x - 24) < 10 ? 55 : 0;
        const cyanGlint = f === 1 && v > 0.42 && v < 0.58 && Math.abs(x - 36) < 14 ? 40 : 0;
        data[idx] = Math.min(255, Math.round(r + glint));
        data[idx + 1] = Math.min(255, Math.round(g + glint * 0.7 + cyanGlint));
        data[idx + 2] = Math.min(255, Math.round(b + cyanGlint * 1.4));
        data[idx + 3] = 255;
      }
    }
    faces.push(data);
  }

  return new RawCubeTexture(scene, faces, size, undefined, undefined, false, false);
}

export function setupCgiLighting(scene: Scene, skyDome: Mesh, initialMode: TimeOfDayMode = "sunset"): CgiLightingRig {
  const hemi = new HemisphericLight("hemi_light", new (skyDome.position.constructor as typeof import("@babylonjs/core").Vector3)(0, 1, 0), scene);
  const sun = new DirectionalLight("sun_light", new (skyDome.position.constructor as typeof import("@babylonjs/core").Vector3)(-0.55, -0.58, 0.6), scene);
  sun.position.set(80, 95, -75);

  const shadowGen = new ShadowGenerator(1024, sun);
  shadowGen.usePercentageCloserFiltering = true;
  shadowGen.filteringQuality = ShadowGenerator.QUALITY_LOW;
  shadowGen.darkness = 0.28;

  const skyMat = new StandardMaterial("sky_mat", scene);
  skyMat.disableLighting = true;
  skyMat.backFaceCulling = false;
  skyDome.material = skyMat;
  skyDome.isPickable = false;

  // Post-processing CGI pipeline (ACES Filmic Tone Mapping + fast calibrated Bloom + FXAA)
  const pipeline = new DefaultRenderingPipeline("lifeverse_cgi", true, scene, scene.cameras);
  pipeline.fxaaEnabled = true;
  pipeline.bloomEnabled = true;
  pipeline.bloomThreshold = 0.78;
  pipeline.bloomWeight = 0.34;
  pipeline.bloomKernel = 32;
  pipeline.bloomScale = 0.35;
  pipeline.sharpenEnabled = false;
  pipeline.imageProcessingEnabled = true;
  pipeline.imageProcessing.toneMappingEnabled = true;
  pipeline.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  pipeline.imageProcessing.contrast = 1.24;
  pipeline.imageProcessing.exposure = 1.22;
  pipeline.imageProcessing.colorCurvesEnabled = true;
  if (pipeline.imageProcessing.colorCurves) {
    pipeline.imageProcessing.colorCurves.globalSaturation = 26;
    pipeline.imageProcessing.colorCurves.highlightsSaturation = 16;
  }
  pipeline.imageProcessing.vignetteEnabled = true;
  pipeline.imageProcessing.vignetteWeight = 1.1;
  pipeline.imageProcessing.vignetteColor = new Color4(0.03, 0.04, 0.09, 1);

  let currentMode: TimeOfDayMode = initialMode;
  let currentSkyTex: DynamicTexture | null = null;
  let currentEnvCube: RawCubeTexture | null = null;

  const setMode = (mode: TimeOfDayMode) => {
    currentMode = mode;

    if (currentSkyTex) currentSkyTex.dispose();
    currentSkyTex = makeSkyTexture(scene, mode);
    skyMat.emissiveTexture = currentSkyTex;

    if (currentEnvCube) currentEnvCube.dispose();
    currentEnvCube = createProceduralEnvCube(scene, mode);
    scene.environmentTexture = currentEnvCube;

    if (mode === "sunset") {
      scene.clearColor = new Color4(0.18, 0.14, 0.28, 1);
      scene.fogMode = Scene.FOGMODE_LINEAR;
      scene.fogColor = new Color3(0.68, 0.44, 0.52);
      scene.fogStart = 480;
      scene.fogEnd = 2050;
      hemi.intensity = 1.02;
      hemi.diffuse = new Color3(1.0, 0.85, 0.74);
      hemi.groundColor = new Color3(0.28, 0.22, 0.38);
      sun.intensity = 1.62;
      sun.diffuse = new Color3(1.0, 0.80, 0.60);
      sun.direction.set(-0.55, -0.52, 0.65);
      pipeline.bloomWeight = 0.28;
      pipeline.imageProcessing.exposure = 1.18;
      scene.environmentIntensity = 0.98;
    } else if (mode === "night") {
      scene.clearColor = new Color4(0.03, 0.05, 0.12, 1);
      scene.fogMode = Scene.FOGMODE_LINEAR;
      scene.fogColor = new Color3(0.06, 0.09, 0.20);
      scene.fogStart = 380;
      scene.fogEnd = 1750;
      hemi.intensity = 0.68;
      hemi.diffuse = new Color3(0.60, 0.74, 1.0);
      hemi.groundColor = new Color3(0.20, 0.14, 0.34);
      sun.intensity = 0.92;
      sun.diffuse = new Color3(0.66, 0.80, 1.0);
      sun.direction.set(0.42, -0.7, 0.55);
      pipeline.bloomWeight = 0.46;
      pipeline.imageProcessing.exposure = 1.26;
      scene.environmentIntensity = 0.82;
    } else {
      scene.clearColor = new Color4(0.38, 0.62, 0.92, 1);
      scene.fogMode = Scene.FOGMODE_LINEAR;
      scene.fogColor = new Color3(0.72, 0.84, 0.98);
      scene.fogStart = 600;
      scene.fogEnd = 2400;
      hemi.intensity = 1.18;
      hemi.diffuse = new Color3(0.95, 0.98, 1.0);
      hemi.groundColor = new Color3(0.38, 0.42, 0.44);
      sun.intensity = 1.8;
      sun.diffuse = new Color3(1.0, 0.98, 0.92);
      sun.direction.set(-0.45, -0.82, 0.35);
      pipeline.bloomWeight = 0.20;
      pipeline.imageProcessing.exposure = 1.08;
      scene.environmentIntensity = 1.08;
    }
  };

  setMode(initialMode);

  return {
    hemi,
    sun,
    shadowGen,
    skyMat,
    pipeline,
    setMode,
    getMode: () => currentMode,
    dispose: () => {
      currentSkyTex?.dispose();
      currentEnvCube?.dispose();
      pipeline.dispose();
    },
  };
}
