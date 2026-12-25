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

export interface DreamBiomesHandle {
  update: (timeSec: number) => void;
}

function pbr(scene: Scene, name: string, hex: string, metallic = 0.15, roughness = 0.55): PBRMaterial {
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

/**
 * Adds the 8 signature playable anime-inspired biomes from the user's LIFEVERSE concept sheets:
 *  1. Cyber Bullet Train Viaduct (animated maglev train!)
 *  2. Live Concert Stage, Sweeping Lasers & Starburst Fireworks
 *  3. Crystal Cavern (giant glowing cyan/magenta crystal spires + cave pool)
 *  4. Desert Oasis & Ancient Pyramid Ruins
 *  5. Pirate Cove (galleon ship with sails + Skull Rock + treasure pier)
 *  6. Mecha Hangar (20m heroic Gundam-style mecha robot by Solaris Airfield)
 *  7. Magic Academy Castle (blue-roofed fairytale spires + floating rune rings)
 *  8. Snow Aurora Borealis, Rainbow Arc & Fluffy Sunlit Clouds!
 */
export function buildLifeverseDreamBiomes(scene: Scene): DreamBiomesHandle {
  const cyanGlow = glow(scene, "db_cyan", "#22D3EE", 2.3);
  const magGlow = glow(scene, "db_mag", "#E879F9", 2.3);
  const rockMat = pbr(scene, "db_rock", "#5A6270", 0.06, 0.88);
  void rockMat;
  const pinkGlow = glow(scene, "db_pink", "#F472B6", 2.3);
  const goldGlow = glow(scene, "db_gold", "#FBBF24", 2.4);
  const blueGlow = glow(scene, "db_blue", "#38BDF8", 2.2);

  const stoneMat = pbr(scene, "db_stone", "#94A3B8", 0.08, 0.78);
  const darkRock = pbr(scene, "db_drock", "#334155", 0.1, 0.88);
  const sandMat = pbr(scene, "db_sand", "#E8C37A", 0.02, 0.86);
  const creamMat = pbr(scene, "db_cream", "#F8F4EA", 0.02, 0.84);
  const whiteMetal = pbr(scene, "db_wmetal", "#F1F5F9", 0.55, 0.24);
  const cobaltMat = pbr(scene, "db_cobalt", "#1D4ED8", 0.65, 0.25);
  const steelMat = pbr(scene, "db_steel", "#1E293B", 0.82, 0.28);
  const roofBlue = pbr(scene, "db_roofb", "#2563EB", 0.28, 0.45);

  // ==========================================================
  // 1. CYBER BULLET TRAIN VIADUCT (Elevated across Metro Central)
  // ==========================================================
  const railZ = -84;
  const railY = 17.5;
  const viaduct = MeshBuilder.CreateBox("cyber_viaduct", { width: 480, height: 1.8, depth: 7.4 }, scene);
  viaduct.position.set(0, railY - 0.9, railZ);
  viaduct.material = steelMat;
  for (const s of [-1, 1]) {
    const railGlow = MeshBuilder.CreateBox(`v_rail_${s}`, { width: 480, height: 0.35, depth: 0.32 }, scene);
    railGlow.position.set(0, railY + 0.1, railZ + s * 3.5);
    railGlow.material = s > 0 ? cyanGlow : magGlow;
  }
  for (let px = -210; px <= 210; px += 60) {
    const pillar = MeshBuilder.CreateBox(`v_pil_${px}`, { width: 2.6, height: railY + 6, depth: 2.6 }, scene);
    pillar.position.set(px, railY / 2 - 3, railZ);
    pillar.material = stoneMat;
  }

  // Sleek animated Blender Cyber Bullet Train!
  const train = new TransformNode("cyber_train", scene);
  train.position.set(-140, railY + 0.1, railZ);
  void spawnBlenderModel(scene, "cyber_train", "bcyber_train", {
    parent: train,
    scale: 1.0,
  });

  // ==========================================================
  // 2. LIVE CONCERT STAGE, LASERS & STARBURST FIREWORKS
  // ==========================================================
  const cx = 78;
  const cz = -34;
  const cNode = new TransformNode("concert_stage", scene);
  cNode.position.set(cx, 0, cz);
  const deck = MeshBuilder.CreateBox("cs_deck", { width: 24, height: 1.6, depth: 12 }, scene);
  deck.parent = cNode;
  deck.position.y = 0.8;
  deck.material = steelMat;
  const screen = MeshBuilder.CreatePlane("cs_screen", { width: 20, height: 10 }, scene);
  screen.parent = cNode;
  screen.position.set(0, 6.8, -5.2);
  const scrMat = new StandardMaterial("cs_scr_m", scene);
  scrMat.emissiveTexture = makeSignTexture(scene, "cs_tex", "LIFEVERSE LIVE", "FESTIVAL • MUSIC • PARTY", "#E879F9");
  scrMat.disableLighting = true;
  screen.material = scrMat;
  for (const s of [-1, 1]) {
    const spk = MeshBuilder.CreateBox(`cs_spk_${s}`, { width: 3.6, height: 9.5, depth: 3.2 }, scene);
    spk.parent = cNode;
    spk.position.set(s * 11.4, 5.2, -3.4);
    spk.material = steelMat;
    const trim = MeshBuilder.CreateBox(`cs_tr_${s}`, { width: 3.8, height: 0.4, depth: 3.4 }, scene);
    trim.parent = cNode;
    trim.position.set(s * 11.4, 9.8, -3.4);
    trim.material = s > 0 ? cyanGlow : pinkGlow;
  }
  const lasers: Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const beam = MeshBuilder.CreateCylinder(`cs_lz_${i}`, { diameterTop: 1.4, diameterBottom: 0.25, height: 28, tessellation: 8 }, scene);
    beam.parent = cNode;
    beam.position.set(-7.5 + i * 5, 13, -4);
    beam.material = glow(scene, `cs_lzm_${i}`, i % 2 === 0 ? "#22D3EE" : "#E879F9", 2.0, 0.28);
    lasers.push(beam);
  }
  // Glowing crowd lightsticks
  for (let i = 0; i < 20; i++) {
    const gx = ((i % 10) - 4.5) * 2.1;
    const gz = 9.5 + Math.floor(i / 10) * 3.2;
    const stick = MeshBuilder.CreateSphere(`cs_gs_${i}`, { diameter: 0.45, segments: 6 }, scene);
    stick.parent = cNode;
    stick.position.set(gx, 1.8 + (i % 3) * 0.2, gz);
    stick.material = i % 3 === 0 ? cyanGlow : i % 3 === 1 ? pinkGlow : goldGlow;
  }
  // Animated Fireworks shells high above Concert Stage!
  const fireworks: Array<{ mesh: Mesh; baseY: number; phase: number }> = [];
  for (let i = 0; i < 4; i++) {
    const fw = MeshBuilder.CreateTorus(`cs_fw_${i}`, { diameter: 8, thickness: 0.38, tessellation: 18 }, scene);
    fw.parent = cNode;
    fw.position.set(-14 + i * 9, 26 + (i % 2) * 8, -8);
    fw.material = [cyanGlow, pinkGlow, goldGlow, magGlow][i];
    fireworks.push({ mesh: fw, baseY: 26 + (i % 2) * 8, phase: i * 1.6 });
  }

  // ==========================================================
  // 3. CRYSTAL CAVERN (Giant glowing cyan/magenta crystal spires)
  // ==========================================================
  const crx = -310;
  const crz = -335;
  const cry = Math.max(4, getRawIslandHeight(crx, crz));
  const cCavern = new TransformNode("crystal_cavern", scene);
  cCavern.position.set(crx, cry, crz);
  const pool = MeshBuilder.CreateDisc("cc_pool", { radius: 22, tessellation: 24 }, scene);
  pool.parent = cCavern;
  pool.rotation.x = Math.PI / 2;
  pool.position.y = 0.25;
  pool.material = glow(scene, "cc_pool_m", "#06B6D4", 1.25, 0.85);
  // Giant sculpted rock cavern arch
  const archPts: Vector3[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI - (i / 12) * Math.PI;
    archPts.push(new Vector3(Math.cos(a) * 24, Math.sin(a) * 18, 0));
  }
  const rockArch = MeshBuilder.CreateTube("cc_arch", { path: archPts, radius: 5.2, tessellation: 10 }, scene);
  rockArch.parent = cCavern;
  rockArch.material = darkRock;
  // Towering glowing crystal clusters!
  const crystalSpecs: Array<[number, number, number, number, number, StandardMaterial]> = [
    [-12, 12, 6, 3.2, 0.22, cyanGlow],
    [-8, 9, 9, 2.2, -0.35, blueGlow],
    [11, 14, 4, 3.4, -0.25, magGlow],
    [14, 9, 9, 2.1, 0.3, pinkGlow],
    [0, 16, -12, 4.0, 0.08, cyanGlow],
    [-4, 10, -14, 2.5, -0.22, magGlow],
  ];
  crystalSpecs.forEach(([x, h, z, d, rz, mat], i) => {
    const sp = MeshBuilder.CreateCylinder(`cc_sp_${i}`, { diameterTop: 0.15, diameterBottom: d, height: h, tessellation: 6 }, scene);
    sp.parent = cCavern;
    sp.position.set(x, h / 2 - 0.5, z);
    sp.rotation.z = rz;
    sp.material = mat;
  });

  // ==========================================================
  // 4. DESERT OASIS, TENTS & ANCIENT PYRAMID RUINS
  // ==========================================================
  const dx = 425;
  const dz = 250;
  const dy = Math.max(0.5, getRawIslandHeight(dx, dz));
  const desert = new TransformNode("desert_oasis", scene);
  desert.position.set(dx, dy, dz);
  const duneBase = MeshBuilder.CreateCylinder("des_pad", { diameter: 96, height: 1.4, tessellation: 24 }, scene);
  duneBase.parent = desert;
  duneBase.position.y = 0.2;
  duneBase.material = sandMat;
  const oasisWater = MeshBuilder.CreateDisc("des_water", { radius: 15, tessellation: 22 }, scene);
  oasisWater.parent = desert;
  oasisWater.rotation.x = Math.PI / 2;
  oasisWater.position.y = 0.96;
  oasisWater.material = glow(scene, "des_wm", "#22D3EE", 0.85, 0.88);
  // Golden ancient pyramid
  const pyr = MeshBuilder.CreateCylinder("des_pyr", { diameterTop: 0.2, diameterBottom: 38, height: 24, tessellation: 4 }, scene);
  pyr.parent = desert;
  pyr.position.set(22, 12.2, -18);
  pyr.rotation.y = Math.PI / 4;
  pyr.material = sandMat;
  // Desert canvas tents + glowing campfire
  for (const [tx, tz] of [[-18, -10], [-14, 14]]) {
    const tent = MeshBuilder.CreateCylinder(`des_t_${tx}`, { diameterTop: 0.2, diameterBottom: 7.5, height: 5.5, tessellation: 5 }, scene);
    tent.parent = desert;
    tent.position.set(tx, 3.2, tz);
    tent.material = creamMat;
  }
  const fire = MeshBuilder.CreateSphere("des_fire", { diameter: 1.4, segments: 8 }, scene);
  fire.parent = desert;
  fire.position.set(-16, 1.4, 2);
  fire.material = goldGlow;

  // ==========================================================
  // 5. PIRATE COVE (Galleon Ship with Sails + Skull Rock + Pier!)
  // ==========================================================
  const pcx = -465;
  const pcz = 285;
  const pirate = new TransformNode("pirate_cove", scene);
  pirate.position.set(pcx, 0, pcz);
  // Skull Rock cliff!
  const skull = MeshBuilder.CreateSphere("pr_skull", { diameter: 26, segments: 12 }, scene);
  skull.parent = pirate;
  skull.position.set(-22, 11, -18);
  skull.scaling.set(1.0, 1.25, 0.95);
  skull.material = stoneMat;
  for (const ex of [-5.2, 5.2]) {
    const eye = MeshBuilder.CreateSphere(`pr_eye_${ex}`, { diameter: 5.8, segments: 8 }, scene);
    eye.parent = skull;
    eye.position.set(ex / 1.0, 2.2, 10.5);
    eye.material = darkRock;
  }
  // Sculpted Blender Pirate Galleon Ship rocking in the bay!
  const ship = new TransformNode("pirate_ship", scene);
  ship.parent = pirate;
  ship.position.set(12, 0.4, 8);
  ship.rotation.y = 0.5;
  void spawnBlenderModel(scene, "pirate_ship", "bpirate_ship", {
    parent: ship,
    scale: 1.15,
  });
  const chest = MeshBuilder.CreateBox("ps_chest", { width: 1.8, height: 1.2, depth: 1.2 }, scene);
  chest.parent = pirate;
  chest.position.set(-4, 1.4, -2);
  chest.material = goldGlow;

  // ==========================================================
  // 6. MECHA HANGAR (Heroic 20m Gundam-style Mecha by Airfield!)
  // ==========================================================
  const mx = 195;
  const mz = 495;
  const my = Math.max(2.4, getRawIslandHeight(mx, mz));
  const mech = new TransformNode("mecha_giant", scene);
  mech.position.set(mx, my, mz);
  mech.rotation.y = Math.PI;
  // Legs, chest, shoulders, head, V-fin, glowing visor & energy shield!
  for (const s of [-1, 1]) {
    const leg = MeshBuilder.CreateBox(`m_leg_${s}`, { width: 2.8, height: 9.0, depth: 3.2 }, scene);
    leg.parent = mech;
    leg.position.set(s * 2.3, 4.5, 0);
    leg.material = whiteMetal;
    const boot = MeshBuilder.CreateBox(`m_bt_${s}`, { width: 3.1, height: 1.6, depth: 4.8 }, scene);
    boot.parent = mech;
    boot.position.set(s * 2.3, 0.8, 0.8);
    boot.material = cobaltMat;
    const shld = MeshBuilder.CreateBox(`m_sh_${s}`, { width: 3.6, height: 3.6, depth: 3.8 }, scene);
    shld.parent = mech;
    shld.position.set(s * 5.2, 14.2, 0);
    shld.material = whiteMetal;
    const arm = MeshBuilder.CreateBox(`m_arm_${s}`, { width: 2.0, height: 7.4, depth: 2.2 }, scene);
    arm.parent = mech;
    arm.position.set(s * 5.6, 10.2, 0.4);
    arm.material = whiteMetal;
  }
  const mChest = MeshBuilder.CreateBox("m_chest", { width: 7.2, height: 5.8, depth: 4.4 }, scene);
  mChest.parent = mech;
  mChest.position.set(0, 12.2, 0);
  mChest.material = cobaltMat;
  const mCore = MeshBuilder.CreateSphere("m_core", { diameter: 1.8, segments: 10 }, scene);
  mCore.parent = mech;
  mCore.position.set(0, 12.4, 2.3);
  mCore.material = cyanGlow;
  const mHead = MeshBuilder.CreateBox("m_head", { width: 2.6, height: 2.8, depth: 2.8 }, scene);
  mHead.parent = mech;
  mHead.position.set(0, 16.8, 0);
  mHead.material = whiteMetal;
  const mVisor = MeshBuilder.CreateBox("m_vis", { width: 2.1, height: 0.55, depth: 0.3 }, scene);
  mVisor.parent = mech;
  mVisor.position.set(0, 16.8, 1.4);
  mVisor.material = goldGlow;
  const mFin = MeshBuilder.CreateBox("m_fin", { width: 5.2, height: 0.45, depth: 0.3 }, scene);
  mFin.parent = mech;
  mFin.position.set(0, 18.4, 1.2);
  mFin.material = goldGlow;

  // ==========================================================
  // 7. MAGIC ACADEMY CASTLE (Fairytale spires + floating rune rings!)
  // ==========================================================
  const ax = 245;
  const az = -370;
  const ay = Math.max(8, getRawIslandHeight(ax, az));
  const castle = new TransformNode("magic_academy", scene);
  castle.position.set(ax, ay, az);
  const keep = MeshBuilder.CreateBox("mc_keep", { width: 28, height: 22, depth: 22 }, scene);
  keep.parent = castle;
  keep.position.y = 11;
  keep.material = creamMat;
  const spires: Array<[number, number, number, number]> = [
    [-14, -10, 34, 7],
    [14, -10, 36, 7],
    [-14, 10, 28, 6.5],
    [14, 10, 30, 6.5],
    [0, 0, 48, 8.5],
  ];
  spires.forEach(([sx, sz, h, d], i) => {
    const tw = MeshBuilder.CreateCylinder(`mc_tw_${i}`, { diameter: d, height: h, tessellation: 12 }, scene);
    tw.parent = castle;
    tw.position.set(sx, h / 2, sz);
    tw.material = creamMat;
    const cap = MeshBuilder.CreateCylinder(`mc_cp_${i}`, { diameterTop: 0.15, diameterBottom: d + 2.4, height: 11, tessellation: 12 }, scene);
    cap.parent = castle;
    cap.position.set(sx, h + 5.2, sz);
    cap.material = roofBlue;
  });
  const magicRing = MeshBuilder.CreateTorus("mc_ring", { diameter: 22, thickness: 0.55, tessellation: 32 }, scene);
  magicRing.parent = castle;
  magicRing.position.set(0, 34, 0);
  magicRing.rotation.x = Math.PI / 2;
  magicRing.material = goldGlow;

  // ==========================================================
  // 8. SNOW AURORA BOREALIS, RAINBOW ARC & FLUFFY CLOUDS!
  // ==========================================================
  const auroras: Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const rib = MeshBuilder.CreateBox(`aurora_${i}`, { width: 220, height: 24, depth: 0.8 }, scene);
    rib.position.set(-60 + (i - 1) * 70, 128 + i * 10, -420 - i * 24);
    rib.rotation.y = (i - 1) * 0.25;
    rib.material = glow(scene, `aur_m_${i}`, i === 1 ? "#A78BFA" : "#34D399", 1.85, 0.36);
    auroras.push(rib);
  }

  // Soft 5-band Rainbow Arc arching beside the Floating Sky Islands!
  ["#EF4444", "#F59E0B", "#22C55E", "#38BDF8", "#A855F7"].forEach((hex, idx) => {
    const r = MeshBuilder.CreateTorus(`rainbow_${idx}`, { diameter: 115 - idx * 3.8, thickness: 1.5, tessellation: 42 }, scene);
    r.position.set(-85, 22, -95);
    r.rotation.y = 0.4;
    r.material = glow(scene, `rbm_${idx}`, hex, 1.35, 0.34);
  });

  // Fluffy anime-vivid sunlit cloud clusters drifting high in the sky!
  const clouds: Array<{ node: TransformNode; baseX: number; speed: number }> = [];
  const cloudMat = pbr(scene, "db_cloud", "#FFFFFF", 0.0, 0.96);
  cloudMat.emissiveColor = new Color3(0.75, 0.82, 0.94);
  for (let i = 0; i < 14; i++) {
    const cl = new TransformNode(`cloud_${i}`, scene);
    const bx = -480 + (i * 88) % 960;
    const by = 92 + (i % 4) * 18;
    const bz = -420 + ((i * 173) % 860);
    cl.position.set(bx, by, bz);
    for (let p = 0; p < 3; p++) {
      const puff = MeshBuilder.CreateSphere(`cp_${i}_${p}`, { diameter: 28 + (p === 1 ? 14 : 0), segments: 9 }, scene);
      puff.parent = cl;
      puff.position.set((p - 1) * 16, p === 1 ? 6 : 0, (p % 2) * 5);
      puff.scaling.set(1.4, 0.55, 0.9);
      puff.material = cloudMat;
    }
    clouds.push({ node: cl, baseX: bx, speed: 3.5 + (i % 3) * 1.4 });
  }

  const update = (timeSec: number): void => {
    // Bullet train zips back and forth across the elevated maglev viaduct!
    const tx = -210 + ((timeSec * 42) % 480);
    train.position.x = tx;

    // Pirate ship gently rocks on bay swells
    ship.rotation.z = Math.sin(timeSec * 1.3) * 0.07;
    ship.position.y = 0.6 + Math.sin(timeSec * 1.7) * 0.25;

    // Sweeping concert laser beams & blooming starburst fireworks
    lasers.forEach((b, i) => {
      b.rotation.z = Math.sin(timeSec * 1.8 + i * 1.2) * 0.42;
      b.rotation.x = Math.cos(timeSec * 1.3 + i) * 0.25;
    });
    fireworks.forEach((fw) => {
      const cycle = (timeSec * 0.55 + fw.phase) % 2.4;
      const burst = cycle < 1.2 ? 0.2 + cycle * 1.25 : 1.7;
      fw.mesh.scaling.setAll(burst);
      fw.mesh.setEnabled(cycle < 1.45);
      fw.mesh.rotation.z = timeSec * 0.8;
    });

    // Magic Academy floating rune ring
    magicRing.rotation.z = timeSec * 0.55;
    magicRing.position.y = 34 + Math.sin(timeSec * 1.4) * 1.5;

    // Mecha subtle breathing scan
    mHead.rotation.y = Math.sin(timeSec * 0.7) * 0.45;
    mCore.scaling.setAll(0.92 + Math.sin(timeSec * 2.5) * 0.12);

    // Shimmering Aurora ribbons
    auroras.forEach((a, i) => {
      a.position.y = 128 + i * 10 + Math.sin(timeSec * 0.6 + i * 1.3) * 4.5;
    });

    // Drifting sunlit clouds
    for (const cl of clouds) {
      cl.node.position.x = -520 + (((cl.baseX + 520 + timeSec * cl.speed) % 1040));
    }
  };

  return { update };
}
