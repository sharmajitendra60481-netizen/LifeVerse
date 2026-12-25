import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { getRawIslandHeight } from "@lifeverse/game-config";
import { makeSignTexture } from "../graphics/Textures";
import { spawnBlenderModel } from "../graphics/ModelLoader";

export interface DreamLandmarksHandle {
  update: (timeSec: number) => void;
}

function pbr(scene: Scene, name: string, hex: string, metallic = 0.2, roughness = 0.55): PBRMaterial {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = Color3.FromHexString(hex);
  m.metallic = metallic;
  m.roughness = roughness;
  return m;
}

function glow(scene: Scene, name: string, hex: string, intensity = 2.1, alpha = 1): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.emissiveColor = Color3.FromHexString(hex).scale(intensity);
  m.diffuseColor = Color3.FromHexString(hex);
  m.disableLighting = true;
  if (alpha < 1) m.alpha = alpha;
  return m;
}

function buildStoneArch(scene: Scene, name: string, parent: TransformNode, x: number, y: number, z: number, rotY: number, scale: number, stoneMat: PBRMaterial, runeMat: StandardMaterial): void {
  const g = new TransformNode(name, scene);
  g.parent = parent;
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.scaling.setAll(scale);

  for (const s of [-1, 1]) {
    const col = MeshBuilder.CreateBox(`${name}_c_${s}`, { width: 1.5, height: 6.5, depth: 1.5 }, scene);
    col.parent = g;
    col.position.set(s * 2.8, 3.25, 0);
    col.material = stoneMat;
    const rune = MeshBuilder.CreateBox(`${name}_r_${s}`, { width: 0.25, height: 4.4, depth: 1.56 }, scene);
    rune.parent = g;
    rune.position.set(s * 2.8, 3.1, 0);
    rune.material = runeMat;
  }
  const archPts: Vector3[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI - (i / 12) * Math.PI;
    archPts.push(new Vector3(Math.cos(a) * 2.8, 6.2 + Math.sin(a) * 2.4, 0));
  }
  const lintel = MeshBuilder.CreateTube(`${name}_arch`, { path: archPts, radius: 0.85, tessellation: 10 }, scene);
  lintel.parent = g;
  lintel.material = stoneMat;
}

/**
 * Builds the 6 signature visual frames requested by the user directly in the live 3D world:
 *  1) Floating Sky Islands with cascading waterfalls, stone ruin arches & glowing cyan boost rings
 *  2) Drifting giant Airship / Blimp & sky-taxi light lanes above Metro Central
 *  3) Cyber Neon Racing Highway chevrons, side barriers & floating hologram ring over Apex Boulevard
 *  4) Elevated plaza glass sky-bridges & floating holographic kiosks
 *  5) Enchanted Forest ruins, arched wooden lantern bridge & bioluminescent mushrooms/fireflies
 *  6) Volcanic Crater & Animated Flapping Dragon Boss (shootable multiplayer boss target!)
 */
export function buildLifeverseDreamLandmarks(scene: Scene): DreamLandmarksHandle {
  const grassMat = pbr(scene, "dl_grass", "#3E8E3A", 0.04, 0.82);
  const rockMat = pbr(scene, "dl_rock", "#5A6270", 0.06, 0.88);
  const stoneMat = pbr(scene, "dl_stone", "#9AA3B0", 0.08, 0.78);
  const woodMat = pbr(scene, "dl_wood", "#6B4423", 0.02, 0.8);
  const metalMat = pbr(scene, "dl_metal", "#1E293B", 0.84, 0.24);
  const glassBridgeMat = pbr(scene, "dl_glass_b", "#38BDF8", 0.4, 0.08);
  glassBridgeMat.alpha = 0.42;

  const cyanGlow = glow(scene, "dl_cyan", "#22D3EE", 2.2);
  const magGlow = glow(scene, "dl_mag", "#E879F9", 2.2);
  const goldGlow = glow(scene, "dl_gold", "#FBBF24", 2.4);
  const lavaGlow = glow(scene, "dl_lava", "#F97316", 2.8);
  const blueFlora = glow(scene, "dl_bflora", "#38BDF8", 2.3);
  const waterFallMat = glow(scene, "dl_waterfall", "#7DD3FC", 1.35, 0.68);
  const skyLaneMat = glow(scene, "dl_skylane", "#67E8F9", 1.5, 0.28);

  // ==========================================================
  // 1. FLOATING SKY ISLANDS + WATERFALLS + ARCHES + PORTAL PADS
  // ==========================================================
  const skyIslands: Array<{ node: TransformNode; baseY: number; phase: number; fall: Mesh }> = [];
  const islandSpecs: Array<[number, number, number, number]> = [
    [-85, 42, -95, 1.1],
    [98, 52, -135, 1.3],
    [-165, 36, 78, 0.95],
  ];
  islandSpecs.forEach(([ix, iy, iz, sc], idx) => {
    const root = new TransformNode(`sky_island_${idx}`, scene);
    root.position.set(ix, iy, iz);
    root.scaling.setAll(sc);

    // Tapered rocky floating underside
    const under = MeshBuilder.CreateCylinder(
      `si_under_${idx}`,
      { diameterTop: 28, diameterBottom: 3.5, height: 22, tessellation: 11 },
      scene
    );
    under.parent = root;
    under.position.y = -11;
    under.material = rockMat;

    // Lush mossy grassy top plateau
    const top = MeshBuilder.CreateCylinder(
      `si_top_${idx}`,
      { diameterTop: 29, diameterBottom: 28, height: 3.2, tessellation: 12 },
      scene
    );
    top.parent = root;
    top.position.y = 1.4;
    top.material = grassMat;

    // Ancient stone ruin arch + glowing cyan teleport/boost ring pad
    buildStoneArch(scene, `si_arch_${idx}`, root, 0, 3.0, -4, 0, 1.15, stoneMat, cyanGlow);
    const pad = MeshBuilder.CreateTorus(`si_pad_${idx}`, { diameter: 5.5, thickness: 0.35, tessellation: 28 }, scene);
    pad.parent = root;
    pad.position.set(0, 3.15, 5);
    pad.material = cyanGlow;
    const portal = MeshBuilder.CreateTorus(`si_portal_${idx}`, { diameter: 4.8, thickness: 0.25, tessellation: 24 }, scene);
    portal.parent = root;
    portal.position.set(0, 6.2, -4);
    portal.rotation.x = Math.PI / 2;
    portal.material = idx % 2 === 0 ? cyanGlow : magGlow;

    // Cascading glowing waterfall pouring into the mist below!
    const fall = MeshBuilder.CreateBox(`si_fall_${idx}`, { width: 4.4, height: 38, depth: 0.65 }, scene);
    fall.parent = root;
    fall.position.set(0, -18, 13.8);
    fall.material = waterFallMat;

    skyIslands.push({ node: root, baseY: iy, phase: idx * 2.1, fall });
  });

  // ==========================================================
  // 2. GIANT DRIFTING AIRSHIP / BLIMP + SKY-TAXI LIGHT LANES
  // ==========================================================
  const blimp = new TransformNode("sky_airship", scene);
  blimp.position.set(0, 74, -40);
  const hull = MeshBuilder.CreateSphere("blimp_hull", { diameter: 20, segments: 20 }, scene);
  hull.parent = blimp;
  hull.scaling.set(0.85, 0.85, 2.75);
  hull.material = pbr(scene, "blimp_mat", "#F1F5F9", 0.35, 0.32);
  const stripe = MeshBuilder.CreateTorus("blimp_stripe", { diameter: 16.9, thickness: 0.9, tessellation: 28 }, scene);
  stripe.parent = blimp;
  stripe.position.z = 4;
  stripe.material = cyanGlow;
  const gondola = MeshBuilder.CreateBox("blimp_gon", { width: 4.2, height: 3.4, depth: 12 }, scene);
  gondola.parent = blimp;
  gondola.position.set(0, -10.5, 0);
  gondola.material = metalMat;
  for (const s of [-1, 1]) {
    const fin = MeshBuilder.CreateBox(`blimp_fin_${s}`, { width: 0.5, height: 6.5, depth: 9.5 }, scene);
    fin.parent = blimp;
    fin.position.set(s * 7.2, 0, -21);
    fin.rotation.z = s * Math.PI / 2;
    fin.material = pbr(scene, `bfm_${s}`, "#0284C7", 0.5, 0.3);
  }

  // Animated Sky-Taxis gliding overhead along glowing lanes!
  const skyTaxis: Array<{ node: TransformNode; baseZ: number; dir: number; speed: number; offset: number }> = [];
  for (let i = 0; i < 6; i++) {
    const laneZ = -28 + (i % 3) * 28;
    const laneY = 30 + (i % 2) * 8;
    const lane = MeshBuilder.CreateBox(`skylane_${i}`, { width: 220, height: 0.14, depth: 0.6 }, scene);
    lane.position.set(0, laneY - 0.5, laneZ);
    lane.material = skyLaneMat;

    const taxi = new TransformNode(`skytaxi_${i}`, scene);
    taxi.position.set(-90 + i * 32, laneY, laneZ);
    const body = MeshBuilder.CreateBox(`txb_${i}`, { width: 3.8, height: 1.0, depth: 1.8 }, scene);
    body.parent = taxi;
    body.material = i % 2 === 0 ? cyanGlow : magGlow;
    skyTaxis.push({ node: taxi, baseZ: laneZ, dir: i % 2 === 0 ? 1 : -1, speed: 22 + (i % 3) * 8, offset: i * 38 });
  }

  // ==========================================================
  // 3. CYBER NEON RACING HIGHWAY CHEVRONS & HOLOGRAM RING
  // ==========================================================
  // Glowing chevron arrow strips running along Apex Boulevard (z = 25.5)
  for (let x = -112; x <= 112; x += 14) {
    if (Math.abs(x) < 6) continue;
    const chevMat = Math.abs(x) % 28 === 0 ? magGlow : cyanGlow;
    for (const side of [-1, 1]) {
      const bar = MeshBuilder.CreateBox(`chev_${x}_${side}`, { width: 2.8, height: 0.06, depth: 0.45 }, scene);
      bar.position.set(x, 0.07, 25.5 + side * 0.85);
      bar.rotation.y = side * 0.58;
      bar.material = chevMat;
    }
    // Glowing neon side racing barrier chevron panels
    for (const side of [-1, 1]) {
      const rail = MeshBuilder.CreateBox(`nrail_${x}_${side}`, { width: 5.5, height: 0.9, depth: 0.25 }, scene);
      rail.position.set(x, 0.72, 25.5 + side * 7.6);
      rail.material = side > 0 ? cyanGlow : magGlow;
    }
  }

  // Giant rotating holographic highway ring hovering above Metro Boulevard!
  const holoRingPivot = new TransformNode("blvd_holo_ring", scene);
  holoRingPivot.position.set(0, 22, 25.5);
  const hOuter = MeshBuilder.CreateTorus("bhr_out", { diameter: 24, thickness: 0.65, tessellation: 42 }, scene);
  hOuter.parent = holoRingPivot;
  hOuter.rotation.x = Math.PI / 2;
  hOuter.material = cyanGlow;
  const hInner = MeshBuilder.CreateTorus("bhr_in", { diameter: 18, thickness: 0.35, tessellation: 36 }, scene);
  hInner.parent = holoRingPivot;
  hInner.rotation.x = Math.PI / 2;
  hInner.material = magGlow;

  // ==========================================================
  // 4. PLAZA ELEVATED GLASS SKY-BRIDGES & HOLOGRAPHIC KIOSKS
  // ==========================================================
  const bridgeSpecs: Array<[number, number, number, number, number]> = [
    [-26, 13, -18, 22, 0.15],
    [28, 15, -14, 24, -0.1],
    [0, 18, -32, 34, 0],
  ];
  bridgeSpecs.forEach(([bx, by, bz, len, ry], i) => {
    const sb = MeshBuilder.CreateBox(`skybridge_${i}`, { width: len, height: 3.4, depth: 3.8 }, scene);
    sb.position.set(bx, by, bz);
    sb.rotation.y = ry;
    sb.material = glassBridgeMat;
    for (const s of [-1, 1]) {
      const strip = MeshBuilder.CreateBox(`sb_s_${i}_${s}`, { width: len + 0.2, height: 0.22, depth: 0.22 }, scene);
      strip.parent = sb;
      strip.position.set(0, s * 1.75, 1.9);
      strip.material = i % 2 === 0 ? cyanGlow : magGlow;
    }
  });

  // Floating holographic display kiosks in Central Plaza
  [[-9.5, 5.5], [9.5, 5.5], [-9.5, -5.5], [9.5, -5.5]].forEach(([kx, kz], i) => {
    const base = MeshBuilder.CreateCylinder(`hk_b_${i}`, { diameter: 1.4, height: 0.6, tessellation: 12 }, scene);
    base.position.set(kx, 0.3, kz);
    base.material = metalMat;
    const screen = MeshBuilder.CreatePlane(`hk_s_${i}`, { width: 2.2, height: 3.0 }, scene);
    screen.position.set(kx, 2.3, kz);
    screen.billboardMode = Mesh.BILLBOARDMODE_Y;
    const sMat = new StandardMaterial(`hk_m_${i}`, scene);
    sMat.emissiveTexture = makeSignTexture(
      scene,
      `hk_t_${i}`,
      ["LIFEVERSE", "VILLAS", "BOATS", "BOSS"][i],
      ["SOCIAL • PLAY", "WALK-IN HOMES", "SUNSET PIER", "VOLCANO ARENA"][i],
      ["#22D3EE", "#34D399", "#38BDF8", "#F97316"][i]
    );
    sMat.disableLighting = true;
    sMat.alpha = 0.88;
    screen.material = sMat;
  });

  // ==========================================================
  // 5. ENCHANTED FOREST RUINS, LANTERN BRIDGE & BIOLUMINESCENT FLORA
  // ==========================================================
  const fx = -355;
  const fz = 20;
  const fy = Math.max(2, getRawIslandHeight(fx, fz));
  const forestGroup = new TransformNode("enchanted_forest", scene);
  forestGroup.position.set(fx, fy, fz);

  buildStoneArch(scene, "for_ruin_1", forestGroup, -12, 0, -8, 0.4, 1.35, stoneMat, blueFlora);
  buildStoneArch(scene, "for_ruin_2", forestGroup, 14, 0, 10, -0.8, 1.1, stoneMat, magGlow);

  // Sparkling magical stream & arched wooden lantern footbridge!
  const stream = MeshBuilder.CreateGround("for_stream", { width: 10, height: 42 }, scene);
  stream.parent = forestGroup;
  stream.position.set(0, 0.14, 0);
  stream.material = glow(scene, "for_stream_m", "#38BDF8", 0.9, 0.8);

  const brPts: Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    brPts.push(new Vector3(-7.5 + t * 15, 0.45 + Math.sin(t * Math.PI) * 1.9, 0));
  }
  const fDeck = MeshBuilder.CreateTube("for_bridge", { path: brPts, radius: 1.6, tessellation: 8 }, scene);
  fDeck.parent = forestGroup;
  fDeck.scaling.y = 0.25;
  fDeck.material = woodMat;
  for (const lx of [-5.5, 5.5]) {
    const post = MeshBuilder.CreateCylinder(`for_lp_${lx}`, { diameter: 0.22, height: 3.4, tessellation: 8 }, scene);
    post.parent = forestGroup;
    post.position.set(lx, 1.7, 2.0);
    post.material = woodMat;
    const lantern = MeshBuilder.CreateSphere(`for_lt_${lx}`, { diameter: 0.65, segments: 8 }, scene);
    lantern.parent = forestGroup;
    lantern.position.set(lx, 3.55, 2.0);
    lantern.material = goldGlow;
  }

  // Bioluminescent mushrooms & firefly orbs!
  const fireflies: Array<{ mesh: Mesh; baseY: number; phase: number }> = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rad = 8 + (i % 4) * 5.2;
    const mx = Math.cos(a) * rad;
    const mz = Math.sin(a) * rad;
    const cap = MeshBuilder.CreateSphere(`for_mush_${i}`, { diameter: 0.55 + (i % 3) * 0.22, segments: 8 }, scene);
    cap.parent = forestGroup;
    cap.position.set(mx, 0.52, mz);
    cap.scaling.set(1.2, 0.5, 1.2);
    cap.material = i % 2 === 0 ? blueFlora : magGlow;

    const fly = MeshBuilder.CreateSphere(`for_fly_${i}`, { diameter: 0.24, segments: 6 }, scene);
    fly.parent = forestGroup;
    const by = 1.6 + (i % 5) * 0.9;
    fly.position.set(mx * 0.85, by, mz * 0.85);
    fly.material = i % 3 === 0 ? goldGlow : blueFlora;
    fireflies.push({ mesh: fly, baseY: by, phase: i * 0.7 });
  }

  // ==========================================================
  // 6. VOLCANIC CRATER & ANIMATED DRAGON BOSS ARENA!
  // ==========================================================
  const vx = 385;
  const vz = -210;
  const vy = Math.max(4, getRawIslandHeight(vx, vz));
  const volcGroup = new TransformNode("volcano_arena", scene);
  volcGroup.position.set(vx, vy, vz);

  const crater = MeshBuilder.CreateCylinder("volc_floor", { diameter: 66, height: 1.4, tessellation: 20 }, scene);
  crater.parent = volcGroup;
  crater.position.y = 0.2;
  crater.material = pbr(scene, "volc_obs", "#18181B", 0.35, 0.86);

  const lavaPool = MeshBuilder.CreateDisc("volc_lava", { radius: 22, tessellation: 28 }, scene);
  lavaPool.parent = volcGroup;
  lavaPool.rotation.x = Math.PI / 2;
  lavaPool.position.y = 0.95;
  lavaPool.material = lavaGlow;

  // Volcanic obsidian stone ruin pillars around the crater!
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const col = MeshBuilder.CreateCylinder(`vp_${i}`, { diameterTop: 2.2, diameterBottom: 3.4, height: 12 + (i % 3) * 4, tessellation: 7 }, scene);
    col.parent = volcGroup;
    col.position.set(Math.cos(a) * 28, 6, Math.sin(a) * 28);
    col.material = rockMat;
    const rune = MeshBuilder.CreateSphere(`vpr_${i}`, { diameter: 1.6, segments: 6 }, scene);
    rune.parent = volcGroup;
    rune.position.set(Math.cos(a) * 28, 12.5 + (i % 3) * 4, Math.sin(a) * 28);
    rune.material = lavaGlow;
  }

  // Animated Colossal Cyber-Magma Dragon Boss (Blender dragon_boss.glb with flapping wings + shootable hitbox!)
  const dragon = new TransformNode("dragon_boss", scene);
  dragon.parent = volcGroup;
  dragon.position.set(0, 12, 0);

  // Invisible shootable hitbox matching dragon chest
  const dHit = MeshBuilder.CreateSphere("drag_hit", { diameter: 10.5, segments: 8 }, scene);
  dHit.parent = dragon;
  dHit.position.set(0, 1.5, 0);
  dHit.visibility = 0;
  dHit.metadata = { targetKind: "drone", targetId: "boss_dragon" };

  // Animated Fire Breath Cone!
  const breath = MeshBuilder.CreateCylinder("drag_breath", { diameterTop: 0.8, diameterBottom: 5.4, height: 16, tessellation: 12 }, scene);
  breath.parent = dragon;
  breath.position.set(0, 8.2, 13.5);
  breath.rotation.x = -Math.PI / 2 - 0.18;
  breath.material = glow(scene, "drag_fire_m", "#FB923C", 2.9, 0.78);

  const wingPivots: TransformNode[] = [];
  void spawnBlenderModel(scene, "dragon_boss", "bdragon_boss", {
    parent: dragon,
    scale: 1.08,
    rotateY: Math.PI,
  }).then((node) => {
    if (!node || scene.isDisposed) return;
    for (const m of node.getChildMeshes()) {
      m.metadata = { targetKind: "drone", targetId: "boss_dragon" };
    }
    const lw = node.getChildTransformNodes(false).find((t) => /LeftWingPivot/i.test(t.name));
    const rw = node.getChildTransformNodes(false).find((t) => /RightWingPivot/i.test(t.name));
    if (lw) wingPivots.push(lw);
    if (rw) wingPivots.push(rw);
  });

  const update = (timeSec: number): void => {
    for (const si of skyIslands) {
      si.node.position.y = si.baseY + Math.sin(timeSec * 0.65 + si.phase) * 1.4;
      si.fall.scaling.x = 0.95 + Math.sin(timeSec * 3.8 + si.phase) * 0.08;
    }
    // Airship cruises lazily in a grand elliptical sky loop!
    const ba = timeSec * 0.045;
    blimp.position.set(Math.sin(ba) * 185, 74 + Math.sin(timeSec * 0.4) * 2.2, Math.cos(ba) * 125 - 30);
    blimp.rotation.y = ba + Math.PI / 2;

    for (const t of skyTaxis) {
      const span = 220;
      const x = (((timeSec * t.speed + t.offset) % span) - span / 2) * t.dir;
      t.node.position.x = x;
    }

    holoRingPivot.rotation.y = timeSec * 0.55;
    holoRingPivot.position.y = 22 + Math.sin(timeSec * 1.2) * 0.8;

    for (const f of fireflies) {
      f.mesh.position.y = f.baseY + Math.sin(timeSec * 2.2 + f.phase) * 0.55;
    }

    // Dragon Boss hover, wing flap & pulsing fire breath!
    dragon.position.y = 11.5 + Math.sin(timeSec * 1.3) * 1.6;
    dragon.rotation.y = timeSec * 0.28;
    const flap = Math.sin(timeSec * 3.1) * 0.42;
    if (wingPivots[0]) wingPivots[0].rotation.z = flap;
    if (wingPivots[1]) wingPivots[1].rotation.z = -flap;
    const breathing = Math.sin(timeSec * 1.4) > 0.1;
    breath.setEnabled(breathing);
    if (breathing) {
      const bs = 0.85 + Math.sin(timeSec * 14) * 0.18;
      breath.scaling.set(bs, 1, bs);
    }
  };

  return { update };
}
