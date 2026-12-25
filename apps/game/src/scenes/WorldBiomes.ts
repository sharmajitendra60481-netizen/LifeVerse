import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  StandardMaterial,
  TransformNode,
} from "@babylonjs/core";
import { AIRPORT_CENTER, FOREST_CENTER } from "@lifeverse/game-config";
import { makeAsphaltTexture, makeGrassTexture, makeSignTexture } from "../graphics/Textures";

export interface BiomeHandles {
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

export function buildExpandedBiomes(scene: Scene): BiomeHandles {
  // Shared materials across all biomes for minimal shader swaps & silky FPS
  const metalMat = pbr(scene, "bio_metal", "#CBD5E1", 0.9, 0.2);
  const darkMetalMat = pbr(scene, "bio_dmetal", "#1E293B", 0.72, 0.32);
  const whitePaintMat = pbr(scene, "bio_white", "#F1F5F9", 0.65, 0.18);
  whitePaintMat.clearCoat.isEnabled = true;
  const glassMat = pbr(scene, "bio_glass", "#0F172A", 0.95, 0.05);
  glassMat.alpha = 0.78;
  const barkMat = pbr(scene, "bio_bark", "#5B3A21", 0.02, 0.92);
  const pineMat1 = pbr(scene, "bio_pine1", "#14532D", 0.02, 0.8);
  const pineMat2 = pbr(scene, "bio_pine2", "#15803D", 0.02, 0.78);
  const snowMat = pbr(scene, "bio_snow", "#E2E8F0", 0.04, 0.65);
  const rockMat = pbr(scene, "bio_rock", "#334155", 0.06, 0.88);
  const amberGlow = glow(scene, "bio_amber", "#FBBF24", 2.2);
  const greenGlow = glow(scene, "bio_green", "#22C55E", 2.2);
  const cyanGlow = glow(scene, "bio_cyan", "#22D3EE", 2.0);
  const redGlow = glow(scene, "bio_red", "#EF4444", 2.2);

  // =========================================================================
  // 1. INTERNATIONAL AIRPORT (East District: x = 158..314)
  // =========================================================================
  const airportApron = MeshBuilder.CreateGround("airport_apron", { width: 156, height: 326 }, scene);
  airportApron.position.set(236, 0.014, -40);
  airportApron.material = pbr(scene, "bio_apron_mat", "#334155", 0.12, 0.68);
  airportApron.receiveShadows = true;

  // Massive Asphalt Runway 09/27 (running N-S at x = 235, z = -182..2)
  const runway = MeshBuilder.CreateGround("airport_runway", { width: 28, height: 196 }, scene);
  runway.position.set(192, 0.028, -78);
  const rwyMat = new PBRMaterial("rwy_asph", scene);
  rwyMat.albedoTexture = makeAsphaltTexture(scene, "rwy_tex", 2, 16);
  rwyMat.metallic = 0.22;
  rwyMat.roughness = 0.42;
  runway.material = rwyMat;
  runway.receiveShadows = true;

  // Taxiway linking runway directly to Apex Boulevard & Terminal
  const taxi = MeshBuilder.CreateGround("airport_taxi", { width: 96, height: 16 }, scene);
  taxi.position.set(236, 0.026, -12);
  taxi.material = rwyMat;

  // Runway centerline dashes & threshold zebra stripes (instanced!)
  const dashBase = MeshBuilder.CreateGround("rwy_dash_base", { width: 0.7, height: 5.5 }, scene);
  dashBase.material = whitePaintMat;
  dashBase.position.set(192, 0.036, -166);
  for (let z = -156; z <= 10; z += 11) {
    const d = dashBase.createInstance(`rwy_d_${z}`);
    d.position.set(192, 0.036, z);
  }
  const zebraBase = MeshBuilder.CreateGround("rwy_z_base", { width: 1.5, height: 8 }, scene);
  zebraBase.material = whitePaintMat;
  zebraBase.position.set(182, 0.036, 12);
  for (const rz of [12, -168]) {
    for (let x = 182; x <= 202; x += 3.2) {
      const zb = zebraBase.createInstance(`rwy_z_${rz}_${x}`);
      zb.position.set(x, 0.036, rz);
    }
  }

  // Glowing Runway Edge Lights (instanced!)
  const lightBase = MeshBuilder.CreateSphere("rwy_lt_base", { diameter: 0.45, segments: 6 }, scene);
  lightBase.material = amberGlow;
  lightBase.position.set(177.5, 0.25, -168);
  for (let z = -156; z <= 14; z += 14) {
    for (const lx of [177.5, 206.5]) {
      const lt = lightBase.createInstance(`rwy_lt_${lx}_${z}`);
      lt.position.set(lx, 0.25, z);
      lt.material = z > -10 ? greenGlow : amberGlow;
    }
  }

  // Airport Terminal Signage & Curved Glass Observation Canopy
  const termSign = MeshBuilder.CreatePlane("airport_sign", { width: 22, height: 4.5 }, scene);
  termSign.position.set(AIRPORT_CENTER.x, 16.5, 22);
  termSign.billboardMode = Mesh.BILLBOARDMODE_Y;
  const termSignMat = new StandardMaterial("term_sign_mat", scene);
  termSignMat.emissiveTexture = makeSignTexture(scene, "term_tex", "INT'L AIRPORT", "RUNWAY 09/27 • HELIPAD", "#22D3EE");
  termSignMat.disableLighting = true;
  termSign.material = termSignMat;

  // ATC Control Tower Glass Observation Cab + Rotating Radar Dish
  const cab = MeshBuilder.CreateCylinder("atc_cab", { diameterTop: 15.5, diameterBottom: 11.2, height: 5.5, tessellation: 14 }, scene);
  cab.position.set(278, 38.5, 14);
  cab.material = glassMat;
  const cabRoof = MeshBuilder.CreateCylinder("atc_roof", { diameter: 16.5, height: 0.9, tessellation: 14 }, scene);
  cabRoof.position.set(278, 41.6, 14);
  cabRoof.material = darkMetalMat;
  const radarPivot = new TransformNode("atc_radar", scene);
  radarPivot.position.set(278, 43.8, 14);
  const dish = MeshBuilder.CreateBox("atc_dish", { width: 8.5, height: 1.5, depth: 0.5 }, scene);
  dish.parent = radarPivot;
  dish.material = whitePaintMat;
  const dishLight = MeshBuilder.CreateSphere("atc_lt", { diameter: 0.9, segments: 8 }, scene);
  dishLight.parent = radarPivot;
  dishLight.position.y = 1.6;
  dishLight.material = redGlow;

  // Open Arched Aircraft Hangar
  const hangarArch = MeshBuilder.CreateCylinder("hangar_arch", { diameter: 30, height: 32, tessellation: 20, arc: 0.5 }, scene);
  hangarArch.rotation.z = Math.PI / 2;
  hangarArch.rotation.y = Math.PI / 2;
  hangarArch.position.set(264, 0, -96);
  hangarArch.material = darkMetalMat;

  // Sculpted Parked Luxury Private Jet on the Apron
  const jet = new TransformNode("private_jet", scene);
  jet.position.set(234, 2.3, -84);
  jet.rotation.y = -Math.PI / 2;
  const jFuse = MeshBuilder.CreateCapsule("jet_fuse", { height: 22, radius: 1.65, tessellation: 16 }, scene);
  jFuse.parent = jet;
  jFuse.rotation.x = Math.PI / 2;
  jFuse.material = whitePaintMat;
  const jNose = MeshBuilder.CreateSphere("jet_nose", { diameter: 3.3, segments: 14 }, scene);
  jNose.parent = jet;
  jNose.scaling.set(0.95, 0.85, 1.8);
  jNose.position.set(0, -0.1, 10.6);
  jNose.material = whitePaintMat;
  const jWin = MeshBuilder.CreateBox("jet_win", { width: 2.3, height: 0.7, depth: 1.8 }, scene);
  jWin.parent = jet;
  jWin.position.set(0, 0.72, 10.8);
  jWin.material = glassMat;
  for (const side of [-1, 1]) {
    const wing = MeshBuilder.CreateBox(`jet_w_${side}`, { width: 12.5, height: 0.25, depth: 3.8 }, scene);
    wing.parent = jet;
    wing.position.set(side * 6.5, -0.45, -0.5);
    wing.rotation.y = side * -0.35;
    wing.material = whitePaintMat;
    const wTip = MeshBuilder.CreateBox(`jet_wt_${side}`, { width: 0.2, height: 2.0, depth: 1.4 }, scene);
    wTip.parent = jet;
    wTip.position.set(side * 12.1, 0.55, -2.5);
    wTip.material = cyanGlow;
    const eng = MeshBuilder.CreateCylinder(`jet_e_${side}`, { diameter: 1.35, height: 4.2, tessellation: 14 }, scene);
    eng.parent = jet;
    eng.rotation.x = Math.PI / 2;
    eng.position.set(side * 2.35, 0.55, -6.2);
    eng.material = metalMat;
  }
  const jTail = MeshBuilder.CreateBox("jet_tail", { width: 0.3, height: 4.8, depth: 3.6 }, scene);
  jTail.parent = jet;
  jTail.position.set(0, 2.8, -8.8);
  jTail.rotation.x = -0.35;
  jTail.material = whitePaintMat;
  const jHStab = MeshBuilder.CreateBox("jet_hs", { width: 8.4, height: 0.2, depth: 2.1 }, scene);
  jHStab.parent = jet;
  jHStab.position.set(0, 5.1, -9.8);
  jHStab.material = whitePaintMat;

  // Glowing Helipad Circle near Airport Apron
  const heliPad = MeshBuilder.CreateTorus("airport_helipad", { diameter: 16, thickness: 0.45, tessellation: 32 }, scene);
  heliPad.position.set(222, 0.08, -12);
  heliPad.material = amberGlow;

  // =========================================================================
  // 2. WHISPERING PINE FOREST & ALPINE MOUNTAINS (West District: x = -314..-158)
  // =========================================================================
  const forestGround = MeshBuilder.CreateGround("forest_ground", { width: 158, height: 332 }, scene);
  forestGround.position.set(-237, 0.015, -39);
  const fGrassMat = new PBRMaterial("bio_fgrass", scene);
  const fGrassTex = makeGrassTexture(scene);
  fGrassTex.uScale = 14;
  fGrassTex.vScale = 24;
  fGrassMat.albedoTexture = fGrassTex;
  fGrassMat.roughness = 0.92;
  fGrassMat.metallic = 0.0;
  forestGround.material = fGrassMat;
  forestGround.receiveShadows = true;

  // Winding dirt forest trail connecting from Apex Boulevard
  const trail = MeshBuilder.CreateGround("forest_trail", { width: 148, height: 11 }, scene);
  trail.position.set(-232, 0.025, 25.5);
  trail.material = pbr(scene, "bio_dirt", "#7C5E3C", 0.02, 0.94);

  // Shimmering Emerald Mountain Lake & Wooden Lookout Dock
  const lake = MeshBuilder.CreateDisc("forest_lake", { radius: 24, tessellation: 36 }, scene);
  lake.rotation.x = Math.PI / 2;
  lake.position.set(-235, 0.06, -54);
  const lakeMat = pbr(scene, "bio_lake", "#0284C7", 0.92, 0.07);
  lakeMat.alpha = 0.88;
  lake.material = lakeMat;

  const dock = MeshBuilder.CreateBox("forest_dock", { width: 5.2, height: 0.3, depth: 16 }, scene);
  dock.position.set(-235, 0.2, -29);
  dock.material = barkMat;

  // Cozy Campfire & Logs near the lake
  const fireCore = MeshBuilder.CreateSphere("campfire_core", { diameter: 1.1, segments: 8 }, scene);
  fireCore.position.set(-224, 0.45, -24);
  fireCore.material = amberGlow;
  const fireOuter = MeshBuilder.CreateCylinder("campfire_cone", { height: 1.8, diameterTop: 0.05, diameterBottom: 1.1, tessellation: 8 }, scene);
  fireOuter.position.set(-224, 1.1, -24);
  fireOuter.material = glow(scene, "bio_flame", "#FB923C", 2.3);

  // Forest Sign
  const fSign = MeshBuilder.CreatePlane("forest_sign", { width: 16, height: 3.6 }, scene);
  fSign.position.set(FOREST_CENTER.x + 48, 6.2, 20);
  fSign.billboardMode = Mesh.BILLBOARDMODE_Y;
  const fSignMat = new StandardMaterial("fsign_mat", scene);
  fSignMat.emissiveTexture = makeSignTexture(scene, "fsign_tex", "PINE FOREST", "MOUNTAIN LAKE & TRAILS", "#34D399");
  fSignMat.disableLighting = true;
  fSign.material = fSignMat;

  // **INSTANCED** Dense Pine Forest (105 lush pines with only 3 draw calls total!)
  const pineTrunkBase = MeshBuilder.CreateCylinder("pine_tk_b", { height: 4.4, diameterTop: 0.32, diameterBottom: 0.62, tessellation: 7 }, scene);
  pineTrunkBase.material = barkMat;
  pineTrunkBase.position.set(-280, 2.2, -160);
  const pineLowBase = MeshBuilder.CreateCylinder("pine_l_b", { height: 5.2, diameterTop: 0.4, diameterBottom: 4.8, tessellation: 8 }, scene);
  pineLowBase.material = pineMat1;
  pineLowBase.position.set(-280, 5.2, -160);
  const pineTopBase = MeshBuilder.CreateCylinder("pine_t_b", { height: 4.6, diameterTop: 0.12, diameterBottom: 3.4, tessellation: 8 }, scene);
  pineTopBase.material = pineMat2;
  pineTopBase.position.set(-280, 8.6, -160);

  let placed = 0;
  for (let gx = -304; gx <= -168; gx += 19) {
    for (let gz = -182; gz <= 98; gz += 19) {
      const jitterX = Math.sin(gx * 0.37 + gz * 0.19) * 6.5;
      const jitterZ = Math.cos(gx * 0.21 + gz * 0.43) * 6.5;
      const px = gx + jitterX;
      const pz = gz + jitterZ;
      // Keep trail, lake, and campsite clear!
      if (Math.abs(pz - 25.5) < 11) continue;
      if (Math.hypot(px + 235, pz + 54) < 31) continue;
      if (Math.hypot(px + 224, pz + 24) < 9) continue;

      const s = 0.78 + ((placed * 17) % 10) * 0.075;
      const tk = pineTrunkBase.createInstance(`ptk_${placed}`);
      tk.position.set(px, 2.2 * s, pz);
      tk.scaling.setAll(s);

      const lw = pineLowBase.createInstance(`plw_${placed}`);
      lw.position.set(px, 5.2 * s, pz);
      lw.scaling.setAll(s);

      const tp = pineTopBase.createInstance(`ptp_${placed}`);
      tp.position.set(px, 8.6 * s, pz);
      tp.scaling.setAll(s);
      placed += 1;
    }
  }

  // Dramatic Snow-Capped Alpine Mountain Peaks ringing the northern & western skyline
  const peaks: Array<[number, number, number, number]> = [
    [-330, -210, 95, 78],
    [-250, -245, 118, 108],
    [-160, -255, 92, 82],
    [-355, -110, 104, 88],
    [-365, -20, 88, 66],
    [-70, -265, 110, 74],
    [60, -270, 105, 68],
  ];
  peaks.forEach(([mx, mz, d, h], i) => {
    const mtn = MeshBuilder.CreateCylinder(`mtn_${i}`, { diameterTop: d * 0.14, diameterBottom: d, height: h, tessellation: 9 }, scene);
    mtn.position.set(mx, h / 2 - 2, mz);
    mtn.material = rockMat;

    const cap = MeshBuilder.CreateCylinder(`mtn_cap_${i}`, { diameterTop: d * 0.08, diameterBottom: d * 0.36, height: h * 0.28, tessellation: 9 }, scene);
    cap.position.set(mx, h * 0.86 - 2, mz);
    cap.material = snowMat;
  });

  // =========================================================================
  // 3. LUXURY YACHTS BOBBING IN THE OCEAN BAY (South of Sunset Beach)
  // =========================================================================
  const yachts: Array<{ node: TransformNode; baseY: number; phase: number }> = [];
  const yachtSpots: Array<[number, number, number]> = [
    [-58, 162, 0.3],
    [48, 174, -0.4],
    [138, 164, 0.8],
  ];
  yachtSpots.forEach(([yx, yz, yr], i) => {
    const y = new TransformNode(`yacht_${i}`, scene);
    y.position.set(yx, -0.35, yz);
    y.rotation.y = yr;
    const hull = MeshBuilder.CreateSphere(`yh_${i}`, { diameter: 14, segments: 14 }, scene);
    hull.parent = y;
    hull.scaling.set(0.45, 0.22, 1.35);
    hull.material = whitePaintMat;
    const deck = MeshBuilder.CreateBox(`yd_${i}`, { width: 4.4, height: 1.8, depth: 8.2 }, scene);
    deck.parent = y;
    deck.position.set(0, 1.4, -0.6);
    deck.material = whitePaintMat;
    const bridge = MeshBuilder.CreateBox(`yb_${i}`, { width: 3.6, height: 1.1, depth: 4.2 }, scene);
    bridge.parent = y;
    bridge.position.set(0, 2.5, 0.2);
    bridge.material = glassMat;
    yachts.push({ node: y, baseY: -0.35, phase: i * 2.1 });
  });

  const update = (timeSec: number) => {
    radarPivot.rotation.y = timeSec * 1.4;
    const flicker = 0.82 + Math.sin(timeSec * 14) * 0.16;
    fireOuter.scaling.set(flicker, 0.9 + Math.sin(timeSec * 11) * 0.2, flicker);
    for (const y of yachts) {
      y.node.position.y = y.baseY + Math.sin(timeSec * 1.2 + y.phase) * 0.28;
      y.node.rotation.z = Math.sin(timeSec * 0.9 + y.phase) * 0.04;
    }
  };

  return { update };
}
