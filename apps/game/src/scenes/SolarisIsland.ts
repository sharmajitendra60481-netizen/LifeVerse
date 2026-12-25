import {
  Color3,
  Matrix,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Quaternion,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexData,
} from "@babylonjs/core";
import {
  HOUSE_VILLA_SPOTS,
  ISLAND_CONFIG,
  getRawIslandHeight,
  getRiverCenterZ,
  getRiverHalfWidth,
} from "@lifeverse/game-config";
import {
  makeAsphaltTexture,
  makeSignTexture,
  makeTerrainBumpTexture,
  makeTerrainDetailTexture,
} from "../graphics/Textures";
import { spawnBlenderModel } from "../graphics/ModelLoader";
import { buildLifeverseDreamLandmarks } from "./LifeverseDreamLandmarks";
import { buildLifeverseDreamBiomes } from "./LifeverseDreamBiomes";

export interface SolarisIslandHandles {
  update: (timeSec: number) => void;
}

function pbr(scene: Scene, name: string, hex: string, metallic = 0.2, roughness = 0.55): PBRMaterial {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = Color3.FromHexString(hex);
  m.metallic = metallic;
  m.roughness = roughness;
  return m;
}

function glow(scene: Scene, name: string, hex: string, intensity = 2.0): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.emissiveColor = Color3.FromHexString(hex).scale(intensity);
  m.diffuseColor = Color3.FromHexString(hex);
  m.disableLighting = true;
  return m;
}

/**
 * Generates a single 1560m × 1560m vertex-colored PBR heightfield mesh matching getRawIslandHeight(x, z) 1:1!
 * Colors blend smoothly: deep ocean bed → golden beach → meadow green → dark forest moss → mountain rock → snow peaks.
 */
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function buildTerrainMesh(scene: Scene): Mesh {
  const half = ISLAND_CONFIG.HALF_SIZE;
  const segs = 148; // smooth rolling hills, beaches, cliffs & river banks in ONE single draw call!
  const step = (half * 2) / segs;

  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segs; iz++) {
    const z = -half + iz * step;
    for (let ix = 0; ix <= segs; ix++) {
      const x = -half + ix * step;
      const y = getRawIslandHeight(x, z);
      positions.push(x, y, z);
      uvs.push(ix / segs, iz / segs);

      // Smooth multi-stop biome vertex color blending (no hard cartoon stripes!)
      const n = Math.sin(x * 0.031 + z * 0.023) * 0.5 + 0.5;
      let r = 0.22 + n * 0.06;
      let g = 0.44 + n * 0.08;
      let b = 0.16 + n * 0.03;

      if (x < -165) {
        // Lush deep redwood forest floor moss
        const ft = Math.min(1, (-165 - x) / 140);
        r = lerp(r, 0.14 + n * 0.04, ft);
        g = lerp(g, 0.30 + n * 0.06, ft);
        b = lerp(b, 0.11 + n * 0.02, ft);
      }

      if (y < 3.4) {
        // Golden coastline / riverbank sand blend
        const st = Math.max(0, Math.min(1, (3.4 - y) / 2.8));
        r = lerp(r, 0.72, st);
        g = lerp(g, 0.62, st);
        b = lerp(b, 0.42, st);
      }
      if (y < -0.6) {
        // Deep seabed blue-slate
        const dt = Math.max(0, Math.min(1, (-0.6 - y) / 3.8));
        r = lerp(r, 0.10, dt);
        g = lerp(g, 0.20, dt);
        b = lerp(b, 0.28, dt);
      }
      if (y > 22) {
        // Granite mountain rock cliffs
        const rt = Math.max(0, Math.min(1, (y - 22) / 18));
        r = lerp(r, 0.36 + n * 0.08, rt);
        g = lerp(g, 0.37 + n * 0.07, rt);
        b = lerp(b, 0.39 + n * 0.06, rt);
      }
      if (y > 52) {
        // Snow-capped Alpine summits
        const wt = Math.max(0, Math.min(1, (y - 52) / 14));
        r = lerp(r, 0.88, wt);
        g = lerp(g, 0.91, wt);
        b = lerp(b, 0.96, wt);
      }
      colors.push(r, g, b, 1.0);
    }
  }

  const row = segs + 1;
  for (let iz = 0; iz < segs; iz++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      // Verified Babylon.js left-handed winding order: normal = [0, +1, 0] (+Y UP)!
      indices.push(a, b, c, b, d, c);
    }
  }

  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);

  const mesh = new Mesh("solaris_island_terrain", scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.colors = colors;
  vd.applyToMesh(mesh);

  const mat = new PBRMaterial("terrain_mat", scene);
  mat.albedoColor = Color3.White();
  mat.albedoTexture = makeTerrainDetailTexture(scene);
  mat.bumpTexture = makeTerrainBumpTexture(scene);
  mat.bumpTexture.level = 0.65;
  mat.metallic = 0.02;
  mat.roughness = 0.94;
  mat.backFaceCulling = false;
  mesh.material = mat;
  mesh.receiveShadows = true;
  return mesh;
}

/** Single-draw-call 3D crossed grass tufts scattered across meadows, park, village & forest! */
function buildGrassTufts(scene: Scene): void {
  const bladeA = MeshBuilder.CreatePlane("grass_tuft_base", { width: 1.1, height: 0.72, sideOrientation: Mesh.DOUBLESIDE }, scene);
  const bladeB = MeshBuilder.CreatePlane("grass_tuft_b", { width: 1.1, height: 0.72, sideOrientation: Mesh.DOUBLESIDE }, scene);
  bladeB.rotation.y = Math.PI / 2;
  const merged = Mesh.MergeMeshes([bladeA, bladeB], true, true, undefined, false, false);
  if (!merged) return;
  merged.name = "solaris_grass_tufts";

  const gTex = new StandardMaterial("grass_tuft_mat", scene);
  const dTex = makeTerrainDetailTexture(scene);
  gTex.diffuseColor = Color3.FromHexString("#3D7A2E");
  gTex.specularColor = new Color3(0.05, 0.08, 0.04);
  gTex.diffuseTexture = dTex;
  gTex.backFaceCulling = false;
  merged.material = gTex;

  const matrices: number[] = [];
  const tmp = new Matrix();

  const count = 900;
  for (let i = 0; i < count; i++) {
    // Deterministic seeded scatter focused on meadows, forest & near-town visibility
    const rx = Math.sin(i * 12.9898 + 4.141) * 43758.5453;
    const rz = Math.sin(i * 78.233 + 1.618) * 43758.5453;
    const fx = (rx - Math.floor(rx)) * 2 - 1;
    const fz = (rz - Math.floor(rz)) * 2 - 1;
    const x = fx * 520;
    const z = fz * 480;
    const y = getRawIslandHeight(x, z);
    if (y < 2.2 || y > 28) continue;
    // Keep paved downtown & runway clear
    if (Math.abs(x) < 105 && Math.abs(z + 5) < 95) continue;
    if (x > -55 && x < 290 && z > 425 && z < 505) continue;
    const s = 0.7 + (i % 6) * 0.18;
    const rotY = (i * 2.39996) % (Math.PI * 2);
    Matrix.Compose(
      new Vector3(s, s * (0.85 + (i % 3) * 0.25), s),
      Quaternion.RotationYawPitchRoll(rotY, 0, 0),
      new Vector3(x, y + 0.30 * s, z)
    ).copyToArray(tmp.m as unknown as number[], 0);
    for (let k = 0; k < 16; k++) matrices.push(tmp.m[k]);
  }

  if (matrices.length > 0) {
    merged.thinInstanceSetBuffer("matrix", new Float32Array(matrices), 16);
    merged.thinInstanceRefreshBoundingInfo(true);
    merged.isPickable = false;
  } else {
    merged.dispose();
  }
}

/** Builds an iconic steel through-arch highway bridge spanning the carved island river! */
function buildRiverBridge(
  scene: Scene,
  name: string,
  bx: number,
  deckMat: PBRMaterial,
  steelMat: PBRMaterial,
  glowMat: StandardMaterial
): void {
  const rz = getRiverCenterZ(bx);
  const halfLen = getRiverHalfWidth(bx) + 36;
  const deckY = ISLAND_CONFIG.BRIDGE_DECK_Y + 0.6;
  const node = new TransformNode(name, scene);

  const deck = MeshBuilder.CreateBox(`${name}_deck`, { width: ISLAND_CONFIG.BRIDGE_HALF_WIDTH * 2, height: 1.0, depth: halfLen * 2 }, scene);
  deck.parent = node;
  deck.position.set(bx, deckY, rz);
  deck.material = deckMat;
  deck.receiveShadows = true;

  // Dual steel truss arches curving dramatically across the river!
  for (const side of [-1, 1]) {
    const sx = bx + side * (ISLAND_CONFIG.BRIDGE_HALF_WIDTH - 0.5);
    const archPts: Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const z = rz - halfLen * 0.85 + t * halfLen * 1.7;
      const y = deckY + Math.sin(t * Math.PI) * 18.0;
      archPts.push(new Vector3(sx, y, z));
    }
    const arch = MeshBuilder.CreateTube(`${name}_arch_${side}`, { path: archPts, radius: 0.72, tessellation: 10 }, scene);
    arch.parent = node;
    arch.material = steelMat;

    // Glowing deck side rail
    const rail = MeshBuilder.CreateBox(`${name}_rail_${side}`, { width: 0.45, height: 1.1, depth: halfLen * 2 }, scene);
    rail.parent = node;
    rail.position.set(sx, deckY + 1.0, rz);
    rail.material = glowMat;

    // Vertical suspension cables
    for (let i = 2; i < 13; i += 2) {
      const p = archPts[i];
      const h = Math.max(1, p.y - deckY);
      const cable = MeshBuilder.CreateCylinder(`${name}_cb_${side}_${i}`, { diameter: 0.16, height: h, tessellation: 6 }, scene);
      cable.parent = node;
      cable.position.set(p.x, deckY + h / 2, p.z);
      cable.material = steelMat;
    }
  }
}

export function buildSolarisIsland(scene: Scene): SolarisIslandHandles {
  // 1. Massive 1560m × 1560m Heightfield Island Terrain (1 draw call!) + 3D Grass Tufts (1 draw call!)
  buildTerrainMesh(scene);
  buildGrassTufts(scene);
  const dream = buildLifeverseDreamLandmarks(scene);
  const dreamBiomes = buildLifeverseDreamBiomes(scene);

  // 2. Global Sparkling Ocean & Winding River Water Surface (y = 0)
  const water = MeshBuilder.CreateGround("solaris_water", { width: 2800, height: 2800 }, scene);
  water.position.y = ISLAND_CONFIG.WATER_LEVEL;
  const waterMat = pbr(scene, "solaris_water_mat", "#0284C7", 0.9, 0.08);
  waterMat.alpha = 0.86;
  water.material = waterMat;

  const steelMat = pbr(scene, "isl_steel", "#334155", 0.82, 0.28);
  const deckMat = new PBRMaterial("isl_deck", scene);
  deckMat.albedoTexture = makeAsphaltTexture(scene, "isl_asph", 2, 10);
  deckMat.roughness = 0.46;
  deckMat.metallic = 0.18;
  const cyanGlow = glow(scene, "isl_cyan", "#22D3EE", 2.0);
  const amberGlow = glow(scene, "isl_amber", "#FBBF24", 2.2);
  const greenGlow = glow(scene, "isl_green", "#22C55E", 2.2);
  const redGlow = glow(scene, "isl_red", "#EF4444", 2.4);
  const whitePaint = pbr(scene, "isl_white", "#F1F5F9", 0.55, 0.22);
  whitePaint.clearCoat.isEnabled = true;

  // 3. Two Iconic Steel Arch Highway Bridges crossing the River!
  buildRiverBridge(scene, "bridge_west", ISLAND_CONFIG.BRIDGE_WEST_X, deckMat, steelMat, cyanGlow);
  buildRiverBridge(scene, "bridge_east", ISLAND_CONFIG.BRIDGE_EAST_X, deckMat, steelMat, amberGlow);

  // 4. Solaris Airfield on the Southern Island (x = -40..250, z = 400..530)
  const rwy = MeshBuilder.CreateGround("airfield_runway", { width: 290, height: 30 }, scene);
  rwy.position.set(105, 2.48, 465);
  const rwyMat = new PBRMaterial("af_rwy_mat", scene);
  rwyMat.albedoTexture = makeAsphaltTexture(scene, "af_rwy_tex", 18, 2);
  rwyMat.roughness = 0.44;
  rwyMat.metallic = 0.18;
  rwy.material = rwyMat;

  // Runway centerline dashes & lights
  const dBase = MeshBuilder.CreateGround("af_dash_b", { width: 6, height: 0.7 }, scene);
  dBase.material = whitePaint;
  dBase.position.set(-28, 2.52, 465);
  for (let x = -16; x <= 238; x += 14) {
    const d = dBase.createInstance(`af_d_${x}`);
    d.position.set(x, 2.52, 465);
  }
  const lBase = MeshBuilder.CreateSphere("af_lt_b", { diameter: 0.55, segments: 6 }, scene);
  lBase.material = amberGlow;
  lBase.position.set(-34, 2.75, 449);
  for (let x = -30; x <= 242; x += 18) {
    for (const lz of [449, 481]) {
      const lt = lBase.createInstance(`af_lt_${x}_${lz}`);
      lt.position.set(x, 2.75, lz);
      lt.material = x > 180 ? greenGlow : amberGlow;
    }
  }

  // Airport Sign, ATC Radar Dish, Open Hangar & Parked Private Jet
  const afSign = MeshBuilder.CreatePlane("af_sign", { width: 26, height: 5.5 }, scene);
  afSign.position.set(235, 19.5, 425);
  afSign.billboardMode = Mesh.BILLBOARDMODE_Y;
  const afSignMat = new StandardMaterial("af_sign_m", scene);
  afSignMat.emissiveTexture = makeSignTexture(scene, "af_sign_t", "SOLARIS AIRFIELD", "RUNWAY 09/27 • JETS & CHOPPERS", "#FBBF24");
  afSignMat.disableLighting = true;
  afSign.material = afSignMat;

  const radarPivot = new TransformNode("af_radar", scene);
  radarPivot.position.set(278, 41.5, 432);
  const dish = MeshBuilder.CreateBox("af_dish", { width: 9.5, height: 1.8, depth: 0.6 }, scene);
  dish.parent = radarPivot;
  dish.material = whitePaint;
  const dishLt = MeshBuilder.CreateSphere("af_dlt", { diameter: 1.1, segments: 8 }, scene);
  dishLt.parent = radarPivot;
  dishLt.position.y = 1.8;
  dishLt.material = redGlow;

  const hangar = MeshBuilder.CreateCylinder("af_hangar", { diameter: 34, height: 34, tessellation: 20, arc: 0.5 }, scene);
  hangar.rotation.z = Math.PI / 2;
  hangar.position.set(60, 2.4, 515);
  hangar.material = steelMat;

  // Sculpted Parked Private Jet
  const jet = new TransformNode("af_private_jet", scene);
  jet.position.set(112, 4.9, 510);
  jet.rotation.y = Math.PI;
  const jFuse = MeshBuilder.CreateCapsule("af_jf", { height: 24, radius: 1.75, tessellation: 14 }, scene);
  jFuse.parent = jet;
  jFuse.rotation.x = Math.PI / 2;
  jFuse.material = whitePaint;
  for (const s of [-1, 1]) {
    const w = MeshBuilder.CreateBox(`af_jw_${s}`, { width: 14, height: 0.28, depth: 4.0 }, scene);
    w.parent = jet;
    w.position.set(s * 7.2, -0.45, -0.6);
    w.rotation.y = s * -0.34;
    w.material = whitePaint;
    const tip = MeshBuilder.CreateBox(`af_jt_${s}`, { width: 0.22, height: 2.2, depth: 1.4 }, scene);
    tip.parent = jet;
    tip.position.set(s * 13.6, 0.65, -2.8);
    tip.material = cyanGlow;
  }
  const jTail = MeshBuilder.CreateBox("af_jtl", { width: 0.35, height: 5.2, depth: 3.8 }, scene);
  jTail.parent = jet;
  jTail.position.set(0, 3.0, -9.2);
  jTail.rotation.x = -0.35;
  jTail.material = whitePaint;

  // 5. Riverport Docks & Colorful Cargo Shipping Containers (x = 220..320, z = 95..155)
  const containerColors = ["#DC2626", "#2563EB", "#D97706", "#059669", "#7C3AED"];
  containerColors.forEach((hex, idx) => {
    const cm = pbr(scene, `cnt_m_${idx}`, hex, 0.35, 0.58);
    for (let stack = 0; stack < (idx % 2 === 0 ? 2 : 1); stack++) {
      const cx = 232 + idx * 18;
      const cz = 115 + (idx % 2) * 14;
      const cy = Math.max(0.5, getRawIslandHeight(cx, cz)) + 1.8 + stack * 3.6;
      const c = MeshBuilder.CreateBox(`cargo_${idx}_${stack}`, { width: 12, height: 3.4, depth: 4.8 }, scene);
      c.position.set(cx, cy, cz);
      c.material = cm;
    }
  });

  // 6. Observatory Peak Dome (highest northern mountain summit: -60, -415)
  const peakY = Math.max(20, getRawIslandHeight(-60, -415));
  const obsBase = MeshBuilder.CreateCylinder("obs_base", { diameter: 20, height: 10, tessellation: 18 }, scene);
  obsBase.position.set(-60, peakY + 4, -415);
  obsBase.material = whitePaint;
  const obsDome = MeshBuilder.CreateSphere("obs_dome", { diameter: 19, segments: 18, slice: 0.5 }, scene);
  obsDome.position.set(-60, peakY + 9, -415);
  obsDome.material = steelMat;
  const obsBeacon = MeshBuilder.CreateSphere("obs_bc", { diameter: 2.2, segments: 10 }, scene);
  obsBeacon.position.set(-60, peakY + 20, -415);
  obsBeacon.material = glow(scene, "obs_bc_m", "#E879F9", 2.6);

  // 7. Coastal Lighthouse on Sunset Beach (-425, 425)
  const lhY = Math.max(0, getRawIslandHeight(-425, 425));
  const lhTower = MeshBuilder.CreateCylinder("lighthouse", { diameterTop: 3.4, diameterBottom: 7.2, height: 34, tessellation: 14 }, scene);
  lhTower.position.set(-425, lhY + 17, 425);
  lhTower.material = whitePaint;
  const lhLight = MeshBuilder.CreateSphere("lh_lamp", { diameter: 4.2, segments: 12 }, scene);
  lhLight.position.set(-425, lhY + 35, 425);
  lhLight.material = amberGlow;

  // 8. **REAL BLENDER 5.3 GLB ASSETS** scattered across the entire 1560m island!
  //    a) Walk-In Furnished Modern Villas (SINGLE SOURCE OF TRUTH matching exact solid wall colliders!)
  HOUSE_VILLA_SPOTS.forEach((v) => {
    const vy = Math.max(0.0, getRawIslandHeight(v.x, v.z));
    void spawnBlenderModel(scene, "house_villa", `villa_${v.id}`, {
      rotateY: v.rotY,
      scale: v.scale ?? 1.0,
    }).then((node) => {
      if (!node || scene.isDisposed) return;
      node.position.set(v.x, vy, v.z);
    });
  });

  //    a2) Wooden Boat Piers at Sunset Beach & Riverport Docks (walk out & board a Speedboat!)
  const woodMat = pbr(scene, "isl_pier_wood", "#6B4423", 0.02, 0.82);
  const piers: Array<[number, number, number, number]> = [
    [-380, 515, 7, 68], // Sunset Beach Ocean Pier reaching boat at (-380, 545)
    [195, getRiverCenterZ(195) - 34, 7, 42], // Riverport Dock reaching boat at (195, river)
  ];
  piers.forEach(([px, pz, pw, pd], i) => {
    const deck = MeshBuilder.CreateBox(`pier_${i}`, { width: pw, height: 0.35, depth: pd }, scene);
    deck.position.set(px, 0.55, pz);
    deck.material = woodMat;
    deck.receiveShadows = true;
    for (const sx of [-pw / 2 + 0.45, pw / 2 - 0.45]) {
      for (let dz = -pd / 2 + 3; dz <= pd / 2 - 2; dz += 11) {
        const post = MeshBuilder.CreateCylinder(`pp_${i}_${sx}_${dz}`, { diameter: 0.45, height: 5.5, tessellation: 8 }, scene);
        post.position.set(px + sx, -1.6, pz + dz);
        post.material = woodMat;
      }
    }
  });

  //    b) Extra Metro Central Blender Skyscrapers (ringing downtown with crisp modern glass towers!)
  const metroTowers: Array<[number, number, number, string]> = [
    [-132, -98, 1.05, "#22D3EE"],
    [132, -104, 1.25, "#E879F9"],
    [138, -42, 0.92, "#38BDF8"],
    [-136, -32, 0.95, "#34D399"],
    [142, 22, 0.85, "#FBBF24"],
    [-138, 65, 0.88, "#A78BFA"],
    [45, -138, 1.15, "#22D3EE"],
    [-55, -142, 1.0, "#F43F5E"],
  ];
  metroTowers.forEach(([tx, tz, sc, acc], i) => {
    const ty = Math.max(0, getRawIslandHeight(tx, tz));
    void spawnBlenderModel(scene, "tower_modern", `btower_${i}`, {
      paintHex: acc,
      paintMaterialRegex: /CyanCrown/i,
      scale: sc,
    }).then((node) => {
      if (!node || scene.isDisposed) return;
      node.position.set(tx, ty - 0.5, tz);
    });
  });

  //    c) Coastal Blender Palm Trees along Sunset Beach!
  for (let i = 0; i < 18; i++) {
    const px = -460 + i * 24 + Math.sin(i * 1.7) * 8;
    const pz = 385 + Math.cos(i * 2.1) * 42;
    const py = getRawIslandHeight(px, pz);
    if (py < 0.4) continue;
    void spawnBlenderModel(scene, "palm_tree", `bpalm_${i}`, {
      scale: 0.95 + (i % 3) * 0.16,
      rotateY: i * 1.3,
    }).then((node) => {
      if (!node || scene.isDisposed) return;
      node.position.set(px, py - 0.3, pz);
    });
  }

  //    d) Dense **Blender Pine Forest** (180+ pine_tree.glb trees scattered over Redwood Forest & Mountain Foothills!)
  let tIdx = 0;
  for (let gx = -580; gx <= 500; gx += 48) {
    for (let gz = -440; gz <= 480; gz += 48) {
      const px = gx + Math.sin(gx * 0.13 + gz * 0.27) * 18;
      const pz = gz + Math.cos(gx * 0.19 - gz * 0.11) * 18;
      const py = getRawIslandHeight(px, pz);
      // Only plant on solid land outside Metro Central, Airfield, roads, and high snow caps
      if (py < 2.0 || py > 42) continue;
      if (Math.abs(px) < 165 && Math.abs(pz) < 155) continue;
      if (px > -60 && px < 310 && pz > 365 && pz < 565) continue;
      if (Math.hypot(px + 305, pz + 135) < 75) continue;
      if (Math.abs(px - ISLAND_CONFIG.BRIDGE_WEST_X) < 18) continue;
      if (Math.abs(px - ISLAND_CONFIG.BRIDGE_EAST_X) < 18) continue;
      const sc = 0.85 + ((tIdx * 13) % 7) * 0.15;
      const rot = tIdx * 0.9;
      void spawnBlenderModel(scene, "pine_tree", `bpine_${tIdx}`, {
        scale: sc,
        rotateY: rot,
      }).then((node) => {
        if (!node || scene.isDisposed) return;
        node.position.set(px, py - 0.55, pz);
      });
      tIdx += 1;
      if (tIdx >= 180) break;
    }
    if (tIdx >= 180) break;
  }

  // 9. Luxury Yachts bobbing in the open ocean bay
  const yachts: Array<{ node: TransformNode; baseY: number; phase: number }> = [];
  [[-120, 620, 0.2], [280, 580, -0.5], [-420, 510, 0.9]].forEach(([yx, yz, yr], i) => {
    const y = new TransformNode(`isl_yacht_${i}`, scene);
    y.position.set(yx, -0.2, yz);
    y.rotation.y = yr;
    const hull = MeshBuilder.CreateSphere(`iyh_${i}`, { diameter: 16, segments: 12 }, scene);
    hull.parent = y;
    hull.scaling.set(0.45, 0.22, 1.35);
    hull.material = whitePaint;
    const deck = MeshBuilder.CreateBox(`iyd_${i}`, { width: 4.8, height: 2.0, depth: 9.0 }, scene);
    deck.parent = y;
    deck.position.set(0, 1.6, -0.8);
    deck.material = whitePaint;
    yachts.push({ node: y, baseY: -0.2, phase: i * 1.9 });
  });

  const update = (timeSec: number) => {
    dream.update(timeSec);
    dreamBiomes.update(timeSec);
    radarPivot.rotation.y = timeSec * 1.4;
    for (const y of yachts) {
      y.node.position.y = y.baseY + Math.sin(timeSec * 1.1 + y.phase) * 0.35;
      y.node.rotation.z = Math.sin(timeSec * 0.8 + y.phase) * 0.04;
    }
  };

  return { update };
}
