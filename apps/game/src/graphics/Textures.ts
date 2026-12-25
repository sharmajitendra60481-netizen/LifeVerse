import { DynamicTexture, Scene } from "@babylonjs/core";

export function makeAsphaltTexture(scene: Scene, name = "asphalt_tex", repeatX = 1, repeatY = 1): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = "#1B2130";
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt aggregate grain
  for (let i = 0; i < 6000; i++) {
    const x = (i * 73.13) % 512;
    const y = (i * 197.47) % 512;
    const shade = 22 + (i % 24);
    ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 12})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Subtle damp specular patches
  for (let i = 0; i < 12; i++) {
    const x = (i * 131) % 512;
    const y = (i * 89) % 512;
    const g = ctx.createRadialGradient(x, y, 10, x, y, 68);
    g.addColorStop(0, "rgba(15, 23, 42, 0.35)");
    g.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - 70, y - 70, 140, 140);
  }

  tex.update();
  tex.uScale = repeatX;
  tex.vScale = repeatY;
  return tex;
}

export function makeSidewalkTexture(scene: Scene, name = "sidewalk_tex", repeat = 12): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = "#3B4457";
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = "#2A3242";
  ctx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  for (let i = 0; i < 1200; i++) {
    const x = (i * 61.7) % 256;
    const y = (i * 109.3) % 256;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.06)";
    ctx.fillRect(x, y, 2, 2);
  }

  tex.update();
  tex.uScale = repeat;
  tex.vScale = repeat;
  return tex;
}

export function makeGrassTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture("grass_tex", { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = "#2E5A27";
  ctx.fillRect(0, 0, 512, 512);

  // Soft soil/moss patches for organic variation
  for (let i = 0; i < 42; i++) {
    const x = (i * 119.3) % 512;
    const y = (i * 211.7) % 512;
    const r = 28 + (i % 4) * 18;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, i % 3 === 0 ? "rgba(63, 98, 18, 0.35)" : "rgba(20, 58, 28, 0.32)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Dense layered angled grass blades
  for (let i = 0; i < 6500; i++) {
    const x = (i * 73.7 + Math.sin(i * 1.9) * 17) % 512;
    const y = (i * 139.3 + Math.cos(i * 2.3) * 19) % 512;
    const tilt = ((i % 7) - 3) * 0.7;
    ctx.strokeStyle = i % 4 === 0 ? "#4D7C0F" : i % 4 === 1 ? "#3F6212" : i % 4 === 2 ? "#2D6A2E" : "#65A30D";
    ctx.globalAlpha = 0.28 + (i % 3) * 0.08;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x < 0 ? x + 512 : x, y < 0 ? y + 512 : y);
    ctx.lineTo((x < 0 ? x + 512 : x) + tilt, (y < 0 ? y + 512 : y) - 5 - (i % 5));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  tex.update();
  tex.uScale = 6;
  tex.vScale = 6;
  return tex;
}

/** High-detail seamless neutral-tinted micro-texture multiplied with Solaris Island biome vertex colors */
export function makeTerrainDetailTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture("terrain_detail_tex", { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = "#CFD4C8";
  ctx.fillRect(0, 0, 512, 512);

  // Soft organic clumping
  for (let i = 0; i < 65; i++) {
    const x = (i * 97.1) % 512;
    const y = (i * 181.3) % 512;
    const r = 24 + (i % 5) * 16;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const bright = i % 2 === 0 ? "rgba(255,255,244,0.22)" : "rgba(110,122,102,0.24)";
    g.addColorStop(0, bright);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Fine turf / soil / pebble grain strokes
  for (let i = 0; i < 7500; i++) {
    const x = (i * 83.17) % 512;
    const y = (i * 157.43) % 512;
    const shade = 152 + (i % 86);
    ctx.fillStyle = `rgb(${shade},${Math.min(255, shade + 6)},${Math.max(110, shade - 10)})`;
    ctx.globalAlpha = 0.24;
    ctx.fillRect(x, y, 2, 3 + (i % 4));
  }
  ctx.globalAlpha = 1;
  tex.update();
  tex.uScale = 58;
  tex.vScale = 58;
  return tex;
}

/** Matching seamless terrain micro-bump map for crisp sunlight relief on hills, grass & rocks */
export function makeTerrainBumpTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture("terrain_bump_tex", { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3200; i++) {
    const x = (i * 61.3) % 256;
    const y = (i * 113.7) % 256;
    const v = 80 + (i % 105);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(x, y, 2 + (i % 2), 2 + (i % 3));
  }
  ctx.globalAlpha = 1;
  tex.update();
  tex.uScale = 58;
  tex.vScale = 58;
  return tex;
}

export function makePlazaTileTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture("plaza_tile_tex", { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = "#3B4559";
  ctx.fillRect(0, 0, 512, 512);

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const alt = (r + c) % 2 === 0;
      ctx.fillStyle = alt ? "#475569" : "#334155";
      ctx.fillRect(c * 64 + 2, r * 64 + 2, 60, 60);
      if ((r + c) % 4 === 0) {
        ctx.fillStyle = "rgba(34, 211, 238, 0.08)";
        ctx.fillRect(c * 64 + 8, r * 64 + 8, 48, 48);
      }
    }
  }
  tex.update();
  tex.uScale = 6;
  tex.vScale = 6;
  return tex;
}

export function makeGlassBuildingTexture(
  scene: Scene,
  name: string,
  baseHex: string,
  accentHex: string
): { diffuse: DynamicTexture; emissive: DynamicTexture } {
  const diffuse = new DynamicTexture(`${name}_diff`, { width: 256, height: 512 }, scene, true);
  const emissive = new DynamicTexture(`${name}_em`, { width: 256, height: 512 }, scene, true);
  const dCtx = diffuse.getContext() as CanvasRenderingContext2D;
  const eCtx = emissive.getContext() as CanvasRenderingContext2D;

  dCtx.fillStyle = baseHex;
  dCtx.fillRect(0, 0, 256, 512);
  eCtx.fillStyle = "#000000";
  eCtx.fillRect(0, 0, 256, 512);

  // Architectural horizontal floor spandrels & glass mullions
  for (let y = 0; y < 512; y += 32) {
    dCtx.fillStyle = "rgba(15, 23, 42, 0.72)";
    dCtx.fillRect(0, y, 256, 6);
  }
  for (let x = 0; x < 256; x += 32) {
    dCtx.fillStyle = "rgba(255, 255, 255, 0.07)";
    dCtx.fillRect(x, 0, 2, 512);
  }

  for (let row = 0; row < 15; row++) {
    for (let col = 0; col < 7; col++) {
      const hash = Math.sin(row * 17.31 + col * 43.77 + name.length * 3.1);
      const wx = 8 + col * 35;
      const wy = 10 + row * 32;
      if (hash > 0.1) {
        const warm = hash > 0.58;
        const winColor = warm ? "#FDE68A" : accentHex;
        dCtx.fillStyle = winColor;
        dCtx.globalAlpha = 0.72;
        dCtx.fillRect(wx, wy, 26, 20);
        eCtx.fillStyle = winColor;
        eCtx.globalAlpha = warm ? 0.42 : 0.32;
        eCtx.fillRect(wx, wy, 26, 20);
      } else {
        dCtx.fillStyle = "#0B1222";
        dCtx.globalAlpha = 0.85;
        dCtx.fillRect(wx, wy, 26, 20);
      }
    }
  }

  dCtx.globalAlpha = 1;
  eCtx.globalAlpha = 1;
  diffuse.update();
  emissive.update();
  return { diffuse, emissive };
}

export function makeSignTexture(
  scene: Scene,
  name: string,
  title: string,
  subtitle: string,
  accentHex: string
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 768, height: 256 }, scene, false);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = "#070B18";
  ctx.fillRect(0, 0, 768, 256);

  const grad = ctx.createLinearGradient(0, 0, 768, 256);
  grad.addColorStop(0, `${accentHex}55`);
  grad.addColorStop(0.5, "rgba(15, 23, 42, 0.25)");
  grad.addColorStop(1, "rgba(139, 92, 246, 0.45)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 256);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 744, 232);

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "900 78px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title, 384, 108);

  ctx.fillStyle = accentHex;
  ctx.font = "700 32px Inter, system-ui, sans-serif";
  ctx.fillText(subtitle, 384, 178);

  tex.update();
  return tex;
}
