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
import {
  DRONE_ARENA_CENTER,
  PARKOUR_CHECKPOINTS,
  RACE_CHECKPOINTS,
  ROAD_NETWORK,
  STUNT_RAMPS,
  TREASURE_LOCATIONS,
  WORLD_COLLIDERS,
  getIslandHeight,
  getRampSurfaceHeight,
  type BoxCollider,
} from "@lifeverse/game-config";
import type { TimeOfDayMode } from "@lifeverse/shared-types";
import { setupCgiLighting, type CgiLightingRig } from "../graphics/CgiPipeline";
import {
  makeAsphaltTexture,
  makeGlassBuildingTexture,
  makeGrassTexture,
  makePlazaTileTexture,
  makeSidewalkTexture,
  makeSignTexture,
} from "../graphics/Textures";
import { buildSolarisIsland } from "./SolarisIsland";

export interface BuiltCity {
  lighting: CgiLightingRig;
  update: (timeSec: number) => void;
  getGroundHeightAt: (x: number, y: number, z: number) => number;
  setActiveRaceGate: (index: number | null) => void;
  setTreasureCollected: (id: string, collected: boolean) => void;
  setTimeOfDay: (mode: TimeOfDayMode) => void;
  dispose: () => void;
}

function makePbrMat(scene: Scene, name: string, hex: string, metallic = 0.2, roughness = 0.52): PBRMaterial {
  const mat = new PBRMaterial(name, scene);
  mat.albedoColor = Color3.FromHexString(hex);
  mat.metallic = metallic;
  mat.roughness = roughness;
  return mat;
}

function makeGlowMat(scene: Scene, name: string, hex: string, intensity = 1.65, alpha = 1): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.emissiveColor = Color3.FromHexString(hex).scale(intensity);
  mat.diffuseColor = Color3.FromHexString(hex);
  mat.disableLighting = true;
  if (alpha < 1) mat.alpha = alpha;
  return mat;
}

/** Realistic curved tropical palm tree with arching fronds along the Waterfront & Boulevard! */
function addPalmTree(scene: Scene, name: string, x: number, y: number, z: number, scale = 1, leanAngle = 0): void {
  const node = new TransformNode(name, scene);
  node.position.set(x, y, z);
  node.rotation.y = leanAngle;
  node.scaling.setAll(scale);

  const bark = makePbrMat(scene, `${name}_bark`, "#6B4423", 0.02, 0.9);
  const frondMat = makePbrMat(scene, `${name}_frond`, "#16A34A", 0.04, 0.65);

  const trunkPath: Vector3[] = [
    new Vector3(0, 0, 0),
    new Vector3(0.25, 2.2, 0.12),
    new Vector3(0.75, 4.4, 0.24),
    new Vector3(1.15, 6.2, 0.18),
  ];
  const trunk = MeshBuilder.CreateTube(
    `${name}_tk`,
    { path: trunkPath, radiusFunction: (i) => 0.32 - i * 0.048, tessellation: 10 },
    scene
  );
  trunk.parent = node;
  trunk.material = bark;

  const crownPos = trunkPath[trunkPath.length - 1];
  const frondCount = 7;
  for (let i = 0; i < frondCount; i++) {
    const a = (i / frondCount) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const frondPath: Vector3[] = [
      crownPos.clone(),
      new Vector3(crownPos.x + dx * 1.4, crownPos.y + 0.95, crownPos.z + dz * 1.4),
      new Vector3(crownPos.x + dx * 2.9, crownPos.y + 0.55, crownPos.z + dz * 2.9),
      new Vector3(crownPos.x + dx * 3.9, crownPos.y - 0.65, crownPos.z + dz * 3.9),
    ];
    const blade = MeshBuilder.CreateTube(
      `${name}_fr_${i}`,
      { path: frondPath, radiusFunction: (idx) => (idx === 0 ? 0.16 : idx === 1 ? 0.36 : idx === 2 ? 0.28 : 0.04), tessellation: 6 },
      scene
    );
    blade.parent = node;
    blade.scaling.y = 0.98;
    blade.material = frondMat;
  }
}

/** Realistic branching park tree with curved bark trunk, splitting limbs & layered organic foliage. */
function addBranchingTree(scene: Scene, name: string, x: number, y: number, z: number, scale = 1): void {
  const node = new TransformNode(name, scene);
  node.position.set(x, y, z);
  node.scaling.setAll(scale);

  const bark = makePbrMat(scene, `${name}_bark`, "#5C3A21", 0.02, 0.9);
  const f1 = makePbrMat(scene, `${name}_f1`, "#14532D", 0.02, 0.8);
  const f2 = makePbrMat(scene, `${name}_f2`, "#16A34A", 0.03, 0.74);
  const f3 = makePbrMat(scene, `${name}_f3`, "#22C55E", 0.03, 0.72);

  const trunk = MeshBuilder.CreateTube(
    `${name}_tk`,
    {
      path: [new Vector3(0, 0, 0), new Vector3(0.08, 1.5, 0.05), new Vector3(-0.04, 2.9, -0.05)],
      radiusFunction: (i) => 0.36 - i * 0.09,
      tessellation: 10,
    },
    scene
  );
  trunk.parent = node;
  trunk.material = bark;

  const branches: Array<[number, number, number]> = [
    [0.9, 3.6, 0.45],
    [-0.85, 3.4, -0.5],
    [0.2, 4.1, -0.8],
  ];
  branches.forEach(([bx, by, bz], i) => {
    const br = MeshBuilder.CreateTube(
      `${name}_br_${i}`,
      { path: [new Vector3(0, 2.2, 0), new Vector3(bx * 0.6, by - 0.5, bz * 0.6), new Vector3(bx, by, bz)], radius: 0.11, tessellation: 7 },
      scene
    );
    br.parent = node;
    br.material = bark;

    const canopy = MeshBuilder.CreateSphere(`${name}_c_${i}`, { diameter: 2.25 - i * 0.2, segments: 12 }, scene);
    canopy.parent = node;
    canopy.position.set(bx, by + 0.45, bz);
    canopy.scaling.set(1.18, 0.72, 1.12);
    canopy.material = i === 0 ? f2 : i === 1 ? f1 : f3;
  });

  const crown = MeshBuilder.CreateSphere(`${name}_top`, { diameter: 2.5, segments: 12 }, scene);
  crown.parent = node;
  crown.position.set(0, 4.35, 0);
  crown.scaling.set(1.12, 0.68, 1.08);
  crown.material = f2;
}

/** Curved modern gooseneck LED street lamp */
function addStreetLamp(scene: Scene, name: string, x: number, z: number, rotY: number, glowHex = "#38BDF8"): void {
  const node = new TransformNode(name, scene);
  node.position.set(x, 0, z);
  node.rotation.y = rotY;

  const metal = makePbrMat(scene, `${name}_m`, "#1E293B", 0.88, 0.24);
  const path = [
    new Vector3(0, 0, 0),
    new Vector3(0, 4.8, 0),
    new Vector3(0.35, 5.75, 0),
    new Vector3(1.1, 6.05, 0),
    new Vector3(1.65, 5.9, 0),
  ];
  const pole = MeshBuilder.CreateTube(
    `${name}_p`,
    { path, radiusFunction: (i) => (i === 0 ? 0.14 : i === 1 ? 0.085 : 0.065), tessellation: 10 },
    scene
  );
  pole.parent = node;
  pole.material = metal;

  const head = MeshBuilder.CreateSphere(`${name}_hd`, { diameter: 0.42, segments: 10 }, scene);
  head.parent = node;
  head.position.set(1.65, 5.88, 0);
  head.scaling.set(1.65, 0.34, 0.72);
  head.material = metal;

  const bulb = MeshBuilder.CreateSphere(`${name}_bl`, { diameter: 0.34, segments: 8 }, scene);
  bulb.parent = node;
  bulb.position.set(1.65, 5.8, 0);
  bulb.scaling.set(1.4, 0.22, 0.56);
  bulb.material = makeGlowMat(scene, `${name}_bm`, glowHex, 2.2);
}

/** Curved architectural park bench */
function addBench(scene: Scene, name: string, x: number, z: number, rotY: number): void {
  const node = new TransformNode(name, scene);
  node.position.set(x, 0, z);
  node.rotation.y = rotY;
  const wood = makePbrMat(scene, `${name}_w`, "#9A5B25", 0.06, 0.58);
  const metal = makePbrMat(scene, `${name}_m`, "#1E293B", 0.85, 0.28);

  for (const sy of [0.46, 0.72, 0.92]) {
    const sz = sy === 0.46 ? 0.04 : sy === 0.72 ? -0.25 : -0.3;
    const slat = MeshBuilder.CreateCapsule(`${name}_s_${sy}`, { height: 2.3, radius: sy === 0.46 ? 0.11 : 0.075, tessellation: 8 }, scene);
    slat.parent = node;
    slat.rotation.z = Math.PI / 2;
    slat.position.set(0, sy, sz);
    slat.scaling.set(sy === 0.46 ? 0.55 : 0.65, 1, 1.8);
    slat.material = wood;
  }

  for (const lx of [-0.95, 0.95]) {
    const leg = MeshBuilder.CreateTube(
      `${name}_lg_${lx}`,
      { path: [new Vector3(lx, 0, 0.22), new Vector3(lx, 0.42, 0.14), new Vector3(lx, 0.45, -0.2), new Vector3(lx, 0.96, -0.32)], radius: 0.045, tessellation: 8 },
      scene
    );
    leg.parent = node;
    leg.material = metal;
  }
}

/** Builds varied, multi-tiered realistic skyscrapers (cylindrical glass, Art Deco stepped, podium lobbies, helipads, glowing fins!) */
function buildSculptedSkyscraper(
  scene: Scene,
  col: BoxCollider,
  variant: number,
  shadowGen: import("@babylonjs/core").ShadowGenerator
): void {
  const accent = col.accent ?? "#22D3EE";
  const tex = makeGlassBuildingTexture(scene, `gt_${col.id}`, col.color ?? "#0F172A", accent);
  const glassMat = new PBRMaterial(`bm_${col.id}`, scene);
  glassMat.albedoTexture = tex.diffuse;
  glassMat.emissiveTexture = tex.emissive;
  glassMat.emissiveIntensity = 1.25;
  glassMat.metallic = 0.78;
  glassMat.roughness = 0.16;
  glassMat.clearCoat.isEnabled = true;

  const trimMat = makePbrMat(scene, `btm_${col.id}`, "#1E293B", 0.72, 0.3);
  const glowMat = makeGlowMat(scene, `bgm_${col.id}`, accent, 1.9);

  const root = new TransformNode(`tower_${col.id}`, scene);
  root.position.set(col.x, 0, col.z);

  // Ground-floor double-height architectural lobby podium + cantilevered glass entrance canopy
  const podium = MeshBuilder.CreateBox(`${col.id}_pod`, { width: col.w + 0.6, height: 4.5, depth: col.d + 0.6 }, scene);
  podium.parent = root;
  podium.position.y = 2.25;
  podium.material = trimMat;

  const canopy = MeshBuilder.CreateBox(`${col.id}_can`, { width: col.w * 0.52, height: 0.25, depth: 2.8 }, scene);
  canopy.parent = root;
  canopy.position.set(0, 4.2, col.d / 2 + 1.2);
  canopy.material = glowMat;

  if (variant === 0) {
    // Sleek Cylindrical / Elliptical Supertall Glass Tower
    const shaft = MeshBuilder.CreateCylinder(
      `${col.id}_cyl`,
      { diameterTop: Math.min(col.w, col.d) * 0.86, diameterBottom: Math.min(col.w, col.d) * 1.04, height: col.h - 4, tessellation: 24 },
      scene
    );
    shaft.parent = root;
    shaft.position.y = col.h / 2 + 2;
    shaft.scaling.set(col.w / Math.min(col.w, col.d), 1, col.d / Math.min(col.w, col.d));
    shaft.material = glassMat;
    shadowGen.addShadowCaster(shaft);

    const halo = MeshBuilder.CreateTorus(`${col.id}_hl`, { diameter: Math.min(col.w, col.d) * 0.88, thickness: 0.45, tessellation: 28 }, scene);
    halo.parent = root;
    halo.position.y = col.h - 0.2;
    halo.material = glowMat;

    const dome = MeshBuilder.CreateSphere(`${col.id}_dm`, { diameter: Math.min(col.w, col.d) * 0.72, segments: 18, slice: 0.5 }, scene);
    dome.parent = root;
    dome.position.y = col.h;
    dome.material = trimMat;
  } else if (variant === 1) {
    // Stepped Art-Deco Wedding-Cake Skyscraper with vertical corner light fins
    const t1H = col.h * 0.62;
    const t2H = col.h * 0.26;
    const t3H = col.h * 0.14;

    const t1 = MeshBuilder.CreateBox(`${col.id}_t1`, { width: col.w, height: t1H, depth: col.d }, scene);
    t1.parent = root;
    t1.position.y = 2 + t1H / 2;
    t1.material = glassMat;
    shadowGen.addShadowCaster(t1);

    const t2 = MeshBuilder.CreateBox(`${col.id}_t2`, { width: col.w * 0.76, height: t2H, depth: col.d * 0.76 }, scene);
    t2.parent = root;
    t2.position.y = 2 + t1H + t2H / 2;
    t2.material = glassMat;

    const t3 = MeshBuilder.CreateBox(`${col.id}_t3`, { width: col.w * 0.48, height: t3H, depth: col.d * 0.48 }, scene);
    t3.parent = root;
    t3.position.y = 2 + t1H + t2H + t3H / 2;
    t3.material = trimMat;

    // Glowing horizontal setback crown rings
    const c1 = MeshBuilder.CreateBox(`${col.id}_c1`, { width: col.w + 0.4, height: 0.36, depth: col.d + 0.4 }, scene);
    c1.parent = root;
    c1.position.y = 2 + t1H;
    c1.material = glowMat;

    const c2 = MeshBuilder.CreateBox(`${col.id}_c2`, { width: col.w * 0.78, height: 0.36, depth: col.d * 0.78 }, scene);
    c2.parent = root;
    c2.position.y = 2 + t1H + t2H;
    c2.material = glowMat;
  } else {
    // Chamfered Octagonal Neo-Modern Tower with Rooftop Helipad & Vertical LED Ribs
    const body = MeshBuilder.CreateCylinder(
      `${col.id}_oct`,
      { diameter: Math.max(col.w, col.d) * 0.96, height: col.h - 3, tessellation: 8 },
      scene
    );
    body.parent = root;
    body.position.y = col.h / 2 + 1.5;
    body.rotation.y = Math.PI / 8;
    body.scaling.set(col.w / Math.max(col.w, col.d), 1, col.d / Math.max(col.w, col.d));
    body.material = glassMat;
    shadowGen.addShadowCaster(body);

    // Rooftop helipad ring
    const pad = MeshBuilder.CreateTorus(`${col.id}_hp`, { diameter: Math.min(col.w, col.d) * 0.56, thickness: 0.35, tessellation: 24 }, scene);
    pad.parent = root;
    pad.position.y = col.h + 0.25;
    pad.material = glowMat;

    // Corner vertical LED accent ribs
    for (const [rx, rz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const rib = MeshBuilder.CreateCylinder(`${col.id}_rb_${rx}_${rz}`, { diameter: 0.34, height: col.h - 4, tessellation: 6 }, scene);
      rib.parent = root;
      rib.position.set(rx * col.w * 0.42, col.h / 2 + 2, rz * col.d * 0.42);
      rib.material = glowMat;
    }
  }

  // Tall rooftop spire antenna on tallest towers
  if (col.h >= 34) {
    const spire = MeshBuilder.CreateCylinder(`${col.id}_sp`, { height: 12, diameterTop: 0.08, diameterBottom: 0.42, tessellation: 8 }, scene);
    spire.parent = root;
    spire.position.y = col.h + 6;
    spire.material = makePbrMat(scene, `${col.id}_spm`, "#94A3B8", 0.92, 0.2);

    const beacon = MeshBuilder.CreateSphere(`${col.id}_bc`, { diameter: 0.72, segments: 10 }, scene);
    beacon.parent = root;
    beacon.position.y = col.h + 12.2;
    beacon.material = makeGlowMat(scene, `${col.id}_bcm`, "#F43F5E", 2.5);
  }
}

export function buildCityScene(scene: Scene): BuiltCity {
  const skyDome = MeshBuilder.CreateSphere("sky_dome", { diameter: 2600, segments: 28, sideOrientation: Mesh.BACKSIDE }, scene);
  const lighting = setupCgiLighting(scene, skyDome, "day");
  const shadowGen = lighting.shadowGen;
  const biomes = buildSolarisIsland(scene);

  // --- Metro Central Urban Apron (sits cleanly flush on the flattened central plateau) ---
  const cityGround = MeshBuilder.CreateGround("city_ground", { width: 256, height: 244 }, scene);
  cityGround.position.set(0, 0.04, -5);
  const sidewalkMat = new PBRMaterial("sidewalk_mat", scene);
  sidewalkMat.albedoTexture = makeSidewalkTexture(scene, "sw_tex", 28);
  sidewalkMat.metallic = 0.08;
  sidewalkMat.roughness = 0.72;
  cityGround.material = sidewalkMat;
  cityGround.receiveShadows = true;

  // --- Mega Stunt Park Asphalt Deck (SE Metro edge) ---
  const stuntDeck = MeshBuilder.CreateGround("stunt_deck", { width: 58, height: 40 }, scene);
  stuntDeck.position.set(96, 0.06, 86);
  stuntDeck.material = makePbrMat(scene, "stunt_deck_mat", "#111827", 0.4, 0.32);
  stuntDeck.receiveShadows = true;
  const stuntSign = MeshBuilder.CreatePlane("stunt_sign", { width: 14, height: 3.4 }, scene);
  stuntSign.position.set(96, 8.2, 68);
  stuntSign.billboardMode = Mesh.BILLBOARDMODE_Y;
  const stuntSignMat = new StandardMaterial("stunt_sign_mat", scene);
  stuntSignMat.emissiveTexture = makeSignTexture(scene, "stunt_tex", "STUNT PARK", "HIT RAMPS AT FULL BOOST", "#FBBF24");
  stuntSignMat.disableLighting = true;
  stuntSign.material = stuntSignMat;

  // --- Expanded Road Network (Grand Prix 4×4 Avenue Grid!) ---
  const asphaltEWMat = new PBRMaterial("asphalt_ew_mat", scene);
  asphaltEWMat.albedoTexture = makeAsphaltTexture(scene, "asph_ew", 20, 1);
  asphaltEWMat.metallic = 0.24;
  asphaltEWMat.roughness = 0.4;

  const asphaltNSMat = new PBRMaterial("asphalt_ns_mat", scene);
  asphaltNSMat.albedoTexture = makeAsphaltTexture(scene, "asph_ns", 1, 18);
  asphaltNSMat.metallic = 0.24;
  asphaltNSMat.roughness = 0.4;

  const dashMat = makeGlowMat(scene, "dash_mat", "#FBBF24", 1.05);
  const stripeMat = makeGlowMat(scene, "stripe_mat", "#E2E8F0", 0.65);

  for (const rz of ROAD_NETWORK.EW_ROADS) {
    const road = MeshBuilder.CreateGround(`road_ew_${rz}`, { width: 312, height: ROAD_NETWORK.ROAD_WIDTH }, scene);
    road.position.set(0, 0.018, rz);
    road.material = asphaltEWMat;
    road.receiveShadows = true;

    for (let x = -146; x <= 146; x += 10) {
      const dash = MeshBuilder.CreateGround(`d_ew_${rz}_${x}`, { width: 4.0, height: 0.24 }, scene);
      dash.position.set(x, 0.032, rz);
      dash.material = dashMat;
    }
    for (const cx of [-118, -58, 0, 58, 118]) {
      if (cx === 0 && rz !== 25.5) continue;
      for (let oz = -5.5; oz <= 5.5; oz += 1.6) {
        const s = MeshBuilder.CreateGround(`xw_${rz}_${cx}_${oz}`, { width: 3.6, height: 0.7 }, scene);
        s.position.set(cx, 0.034, rz + oz);
        s.material = stripeMat;
      }
    }
  }

  for (const rx of ROAD_NETWORK.NS_ROADS) {
    const road = MeshBuilder.CreateGround(`road_ns_${rx}`, { width: ROAD_NETWORK.ROAD_WIDTH, height: 266 }, scene);
    road.position.set(rx, 0.02, -16);
    road.material = asphaltNSMat;
    road.receiveShadows = true;

    for (let z = -144; z <= 104; z += 10) {
      const dash = MeshBuilder.CreateGround(`d_ns_${rx}_${z}`, { width: 0.24, height: 4.0 }, scene);
      dash.position.set(rx, 0.032, z);
      dash.material = dashMat;
    }
  }

  // --- Central Plaza ---
  const plazaFloor = MeshBuilder.CreateGround("plaza_floor", { width: 36, height: 36 }, scene);
  plazaFloor.position.set(0, 0.025, 0);
  const plazaMat = new PBRMaterial("plaza_mat", scene);
  plazaMat.albedoTexture = makePlazaTileTexture(scene);
  plazaMat.metallic = 0.28;
  plazaMat.roughness = 0.3;
  plazaFloor.material = plazaMat;
  plazaFloor.receiveShadows = true;

  const plazaRing = MeshBuilder.CreateTorus("plaza_glow_ring", { diameter: 15, thickness: 0.14, tessellation: 64 }, scene);
  plazaRing.position.set(0, 0.06, 0);
  plazaRing.material = makeGlowMat(scene, "plaza_ring_mat", "#22D3EE", 1.75);

  // --- Emerald Park ---
  const parkGround = MeshBuilder.CreateGround("park_ground", { width: 32, height: 50 }, scene);
  parkGround.position.set(-34, 0.022, -8);
  const grassMat = new PBRMaterial("grass_mat", scene);
  grassMat.albedoTexture = makeGrassTexture(scene);
  grassMat.metallic = 0.02;
  grassMat.roughness = 0.88;
  parkGround.material = grassMat;
  parkGround.receiveShadows = true;

  const pond = MeshBuilder.CreateDisc("park_pond", { radius: 6.4, tessellation: 36 }, scene);
  pond.rotation.x = Math.PI / 2;
  pond.position.set(-32, 0.05, 6);
  const pondMat = makePbrMat(scene, "pond_mat", "#0284C7", 0.9, 0.07);
  pondMat.alpha = 0.88;
  pond.material = pondMat;

  // --- Cyber Drone Arena ---
  const arenaFloor = MeshBuilder.CreateGround("arena_floor", { width: 42, height: 42 }, scene);
  arenaFloor.position.set(DRONE_ARENA_CENTER.x, 0.03, DRONE_ARENA_CENTER.z);
  arenaFloor.material = makePbrMat(scene, "arena_floor_mat", "#0B1120", 0.5, 0.26);
  arenaFloor.receiveShadows = true;

  const arenaRing = MeshBuilder.CreateTorus("arena_ring", { diameter: 34, thickness: 0.24, tessellation: 64 }, scene);
  arenaRing.position.set(DRONE_ARENA_CENTER.x, 0.08, DRONE_ARENA_CENTER.z);
  arenaRing.material = makeGlowMat(scene, "arena_ring_mat", "#F43F5E", 1.9);

  const arenaSign = MeshBuilder.CreatePlane("arena_sign", { width: 14, height: 3.4 }, scene);
  arenaSign.position.set(DRONE_ARENA_CENTER.x, 7.6, DRONE_ARENA_CENTER.z + 19);
  arenaSign.billboardMode = Mesh.BILLBOARDMODE_Y;
  const arenaSignMat = new StandardMaterial("arena_sign_mat", scene);
  arenaSignMat.emissiveTexture = makeSignTexture(scene, "arena_sign_tex", "DRONE ARENA", "SHOOT DRONES • +100 PTS", "#F43F5E");
  arenaSignMat.disableLighting = true;
  arenaSign.material = arenaSignMat;

  // --- Welcome Arch (sculpted curved steel gateway!) ---
  const archPath: Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI - (i / 16) * Math.PI;
    archPath.push(new Vector3(Math.cos(a) * 6.8, Math.sin(a) * 6.2, 16.5));
  }
  const welcomeArch = MeshBuilder.CreateTube("welcome_arch", { path: archPath, radius: 0.34, tessellation: 14 }, scene);
  welcomeArch.material = makePbrMat(scene, "wa_m", "#1E293B", 0.88, 0.22);

  const welcomeNeon = MeshBuilder.CreateTube(
    "welcome_neon",
    { path: archPath.map((p) => new Vector3(p.x, p.y, p.z + 0.28)), radius: 0.09, tessellation: 10 },
    scene
  );
  welcomeNeon.material = makeGlowMat(scene, "wn_m", "#22D3EE", 2.0);

  const welcomeBeam = MeshBuilder.CreatePlane("welcome_sign", { width: 9.8, height: 2.1 }, scene);
  welcomeBeam.position.set(0, 6.2, 16.5);
  welcomeBeam.billboardMode = Mesh.BILLBOARDMODE_Y;
  const wMat = new StandardMaterial("welcome_sign_mat", scene);
  wMat.emissiveTexture = makeSignTexture(scene, "welcome_tex", "LIFEVERSE", "EXPLORE • DRIVE • PLAY • SHARE", "#22D3EE");
  wMat.disableLighting = true;
  welcomeBeam.material = wMat;

  // --- Build Skyscrapers & Shared World Colliders ---
  const walkableBoxes: BoxCollider[] = [];
  let bldgIdx = 0;
  for (const col of WORLD_COLLIDERS) {
    if (col.walkable) walkableBoxes.push(col);

    if (col.kind === "building") {
      buildSculptedSkyscraper(scene, col, bldgIdx % 3, shadowGen);
      bldgIdx += 1;
      continue;
    }

    if (col.kind === "parkour" || col.kind === "parkour_start" || col.kind === "parkour_finish") {
      const blk = MeshBuilder.CreateBox(col.id, { width: col.w, height: col.h, depth: col.d }, scene);
      blk.position.set(col.x, col.y, col.z);
      blk.material = makePbrMat(scene, `pm_${col.id}`, "#0F172A", 0.62, 0.3);
      blk.receiveShadows = true;
      shadowGen.addShadowCaster(blk);

      const trim = MeshBuilder.CreateBox(`${col.id}_top`, { width: col.w + 0.1, height: 0.16, depth: col.d + 0.1 }, scene);
      trim.position.set(col.x, col.y + col.h / 2 - 0.05, col.z);
      trim.material = makeGlowMat(scene, `pt_${col.id}`, col.accent ?? "#38BDF8", 1.55);
      continue;
    }

    if (col.kind === "arena") {
      const blk = MeshBuilder.CreateBox(col.id, { width: col.w, height: col.h, depth: col.d }, scene);
      blk.position.set(col.x, col.y, col.z);
      blk.material = makePbrMat(scene, `am_${col.id}`, col.color ?? "#1E293B", 0.6, 0.34);
      const edge = MeshBuilder.CreateBox(`${col.id}_e`, { width: col.w + 0.08, height: 0.14, depth: col.d + 0.08 }, scene);
      edge.position.set(col.x, col.y + col.h / 2 - 0.04, col.z);
      edge.material = makeGlowMat(scene, `ae_${col.id}`, col.accent ?? "#22D3EE", 1.75);
      continue;
    }

    if (col.kind === "barrier") {
      const wall = MeshBuilder.CreateBox(col.id, { width: col.w, height: col.h, depth: col.d }, scene);
      wall.position.set(col.x, col.y, col.z);
      wall.material = makePbrMat(scene, `br_${col.id}`, "#1E293B", 0.65, 0.36);
      continue;
    }

    if (col.id === "fountain_base") {
      // Sculpted circular multi-tier marble fountain instead of a square box!
      const outer = MeshBuilder.CreateCylinder("fountain_outer", { diameter: 7.4, height: 0.9, tessellation: 32 }, scene);
      outer.position.set(0, 0.45, 0);
      outer.material = makePbrMat(scene, "f_out_m", "#475569", 0.35, 0.34);
      const rim = MeshBuilder.CreateTorus("fountain_rim", { diameter: 7.1, thickness: 0.36, tessellation: 36 }, scene);
      rim.position.set(0, 0.88, 0);
      rim.material = makePbrMat(scene, "f_rim_m", "#94A3B8", 0.42, 0.25);
      continue;
    }
    if (col.id === "fountain_core") {
      const ped = MeshBuilder.CreateLathe(
        "fountain_ped",
        {
          shape: [
            new Vector3(0.0, 0.0, 0),
            new Vector3(1.15, 0.1, 0),
            new Vector3(0.65, 0.8, 0),
            new Vector3(0.45, 1.5, 0),
            new Vector3(1.25, 2.0, 0),
            new Vector3(1.3, 2.3, 0),
            new Vector3(0.0, 2.2, 0),
          ],
          tessellation: 24,
        },
        scene
      );
      ped.position.set(0, 0.4, 0);
      ped.material = makePbrMat(scene, "f_ped_m", "#CBD5E1", 0.55, 0.22);
      continue;
    }

    const mesh = MeshBuilder.CreateBox(col.id, { width: col.w, height: col.h, depth: col.d }, scene);
    mesh.position.set(col.x, col.y, col.z);
    mesh.material = makePbrMat(scene, `m_${col.id}`, col.color ?? "#334155", 0.32, 0.44);
    mesh.receiveShadows = true;
    if (col.accent) {
      const edge = MeshBuilder.CreateBox(`${col.id}_e`, { width: col.w + 0.1, height: 0.1, depth: col.d + 0.1 }, scene);
      edge.position.set(col.x, col.y + col.h / 2 - 0.03, col.z);
      edge.material = makeGlowMat(scene, `em_${col.id}`, col.accent, 1.45);
    }
  }

  // --- Animated Fountain Water Disc & Glowing Water Jet Arcs ---
  const fountainWater = MeshBuilder.CreateDisc("fountain_water", { radius: 3.35, tessellation: 32 }, scene);
  fountainWater.rotation.x = Math.PI / 2;
  fountainWater.position.set(0, 0.9, 0);
  const fWaterMat = makePbrMat(scene, "fw_mat", "#06B6D4", 0.92, 0.06);
  fWaterMat.alpha = 0.84;
  fountainWater.material = fWaterMat;

  const jetMat = makeGlowMat(scene, "jet_mat", "#7DD3FC", 1.85, 0.65);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const jet = MeshBuilder.CreateTube(
      `fjet_${i}`,
      {
        path: [
          new Vector3(dx * 3.0, 0.92, dz * 3.0),
          new Vector3(dx * 1.9, 2.35, dz * 1.9),
          new Vector3(dx * 0.9, 2.75, dz * 0.9),
        ],
        radius: 0.06,
        tessellation: 8,
      },
      scene
    );
    jet.material = jetMat;
  }

  // Hovering crystal centerpiece above fountain
  const plazaCrystal = MeshBuilder.CreatePolyhedron("plaza_crystal", { type: 1, size: 1.15 }, scene);
  plazaCrystal.position.set(0, 4.65, 0);
  plazaCrystal.material = makeGlowMat(scene, "plaza_cry_m", "#22D3EE", 2.2, 0.92);

  const plazaOrbitRing = MeshBuilder.CreateTorus("plaza_orbit_ring", { diameter: 3.4, thickness: 0.085, tessellation: 44 }, scene);
  plazaOrbitRing.position.set(0, 4.65, 0);
  plazaOrbitRing.rotation.x = 0.55;
  plazaOrbitRing.material = makeGlowMat(scene, "plaza_orb_m", "#A78BFA", 2.0);

  // --- Parkour Start Pad, Elevated Sign & Finish Beacon ---
  const pkStartRing = MeshBuilder.CreateTorus("pk_start_ring", { diameter: 3.1, thickness: 0.14, tessellation: 32 }, scene);
  pkStartRing.position.set(PARKOUR_CHECKPOINTS.startPos.x, 0.57, PARKOUR_CHECKPOINTS.startPos.z);
  pkStartRing.material = makeGlowMat(scene, "pk_start_m", "#38BDF8", 1.9);

  const pkSign = MeshBuilder.CreatePlane("pk_sign", { width: 4.8, height: 1.55 }, scene);
  pkSign.position.set(-11, 5.5, -22.8);
  pkSign.billboardMode = Mesh.BILLBOARDMODE_Y;
  const pkSignMat = new StandardMaterial("pk_sign_mat", scene);
  pkSignMat.emissiveTexture = makeSignTexture(scene, "pk_sign_tex", "PARKOUR", "JUMP TO THE BEACON", "#38BDF8");
  pkSignMat.disableLighting = true;
  pkSign.material = pkSignMat;

  const pkFinishBeacon = MeshBuilder.CreatePolyhedron("pk_finish_star", { type: 1, size: 1.0 }, scene);
  pkFinishBeacon.position.set(PARKOUR_CHECKPOINTS.finishPos.x, PARKOUR_CHECKPOINTS.finishPos.y + 1.85, PARKOUR_CHECKPOINTS.finishPos.z);
  pkFinishBeacon.material = makeGlowMat(scene, "pk_star_m", "#FBBF24", 2.2);

  const pkBeam = MeshBuilder.CreateCylinder("pk_beam", { height: 28, diameter: 0.5, tessellation: 12 }, scene);
  pkBeam.position.set(PARKOUR_CHECKPOINTS.finishPos.x, PARKOUR_CHECKPOINTS.finishPos.y + 14, PARKOUR_CHECKPOINTS.finishPos.z);
  pkBeam.material = makeGlowMat(scene, "pk_beam_m", "#FBBF24", 1.4, 0.22);

  // --- Branching Trees, Benches & Tropical Palm Boulevard ---
  [[-12, 0.7, -12], [12, 0.7, -12], [-12, 0.7, 12], [12, 0.7, 12]].forEach(([tx, ty, tz], i) =>
    addBranchingTree(scene, `plaza_t_${i}`, tx, ty, tz, 0.85)
  );
  addBench(scene, "bn_n", 0, -6.9, 0);
  addBench(scene, "bn_s", 0, 6.9, Math.PI);
  addBench(scene, "bn_w", -6.9, 0, Math.PI / 2);
  addBench(scene, "bn_e", 6.9, 0, -Math.PI / 2);

  [[-42, -24, 1.3], [-26, -24, 1.15], [-44, -6, 1.25], [-44, 10, 1.15], [-24, -4, 1.0], [-40, 14, 1.0]].forEach(
    ([tx, tz, s], i) => addBranchingTree(scene, `park_t_${i}`, tx, 0, tz, s)
  );

  // Tropical curved Palm Trees along Waterfront & Apex Boulevard!
  for (let px = -92; px <= 92; px += 26) {
    addPalmTree(scene, `palm_wf_${px}`, px, 0, 70.2, 1.05 + ((Math.abs(px) % 3) * 0.12), px * 0.08);
    if (Math.abs(px) > 16) {
      addPalmTree(scene, `palm_blvd_${px}`, px, 0, 17.5, 0.92, -px * 0.05);
    }
  }

  // Park Gazebo
  for (const [gx, gz] of [[-37.5, -11.5], [-30.5, -11.5], [-37.5, -4.5], [-30.5, -4.5]]) {
    const p = MeshBuilder.CreateCylinder(`gp_${gx}_${gz}`, { height: 3.6, diameter: 0.28, tessellation: 12 }, scene);
    p.position.set(gx, 2.2, gz);
    p.material = makePbrMat(scene, `gpm_${gx}_${gz}`, "#78350F", 0.05, 0.72);
  }
  const gRoof = MeshBuilder.CreateCylinder("g_roof", { height: 1.8, diameterTop: 0.5, diameterBottom: 11.4, tessellation: 8 }, scene);
  gRoof.position.set(-34, 4.7, -8);
  gRoof.material = makePbrMat(scene, "g_roof_m", "#065F46", 0.18, 0.48);

  // Social Club Neon Sign & DJ Equalizer Bars
  const clubSign = MeshBuilder.CreateBox("club_neon_sign", { width: 9.6, height: 2.3, depth: 0.4 }, scene);
  clubSign.position.set(25.2, 5.5, -5);
  clubSign.rotation.y = Math.PI / 2;
  const clubMat = new StandardMaterial("club_sign_mat", scene);
  clubMat.emissiveTexture = makeSignTexture(scene, "club_tex", "SOCIAL CLUB", "MUSIC • CARS • HANGOUT", "#E879F9");
  clubMat.disableLighting = true;
  clubSign.material = clubMat;

  const eqBars: Mesh[] = [];
  const eqColors = ["#22D3EE", "#8B5CF6", "#E879F9", "#34D399", "#FBBF24", "#38BDF8", "#FB7185"];
  for (let i = 0; i < 7; i++) {
    const bar = MeshBuilder.CreateBox(`eq_${i}`, { width: 0.28, height: 2.2, depth: 0.72 }, scene);
    bar.position.set(42.2, 2.2, -8.2 + i * 1.06);
    bar.material = makeGlowMat(scene, `eqm_${i}`, eqColors[i], 1.85);
    eqBars.push(bar);
  }

  // Curved Street Lamps
  for (let lx = -84; lx <= 84; lx += 28) {
    addStreetLamp(scene, `lamp_bn_${lx}`, lx, 18.0, 0, "#38BDF8");
    addStreetLamp(scene, `lamp_bs_${lx}`, lx, 33.0, Math.PI, "#E879F9");
  }
  for (let lz = -80; lz <= 50; lz += 32) {
    addStreetLamp(scene, `lamp_w_${lz}`, -66, lz, 0, "#22D3EE");
    addStreetLamp(scene, `lamp_e_${lz}`, 66, lz, Math.PI, "#A78BFA");
  }

  // Distant skyline ring is now built from sculpted Blender tower_modern.glb models in SolarisIsland.ts!

  // Floating ambient holographic orbs
  const orbs: Array<{ mesh: Mesh; baseY: number; phase: number; speed: number }> = [];
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2;
    const radius = 16 + (i % 4) * 14;
    const orb = MeshBuilder.CreateSphere(`orb_${i}`, { diameter: 0.34, segments: 10 }, scene);
    const baseY = 3.8 + (i % 5) * 2.0;
    orb.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
    orb.material = makeGlowMat(scene, `orbm_${i}`, i % 2 === 0 ? "#67E8F9" : "#E879F9", 2.0);
    orbs.push({ mesh: orb, baseY, phase: i * 0.9, speed: 1.0 + (i % 3) * 0.3 });
  }

  // --- 3D Stunt Ramps (matching STUNT_RAMPS physics slopes 1:1!) ---
  const rampMat = makePbrMat(scene, "stunt_ramp_mat", "#1E293B", 0.58, 0.34);
  for (const r of STUNT_RAMPS) {
    const slopeLen = Math.hypot(r.length, r.maxHeight);
    const slopeAngle = Math.atan2(r.maxHeight, r.length);
    const deck = MeshBuilder.CreateBox(`${r.id}_deck`, { width: r.width, height: 0.35, depth: slopeLen }, scene);
    deck.position.set(r.x, r.maxHeight / 2 - 0.12, r.z);
    if (r.dir === "+z") {
      deck.rotation.set(-slopeAngle, 0, 0);
    } else if (r.dir === "-z") {
      deck.rotation.set(slopeAngle, 0, 0);
    } else if (r.dir === "+x") {
      deck.rotation.set(-slopeAngle, Math.PI / 2, 0);
    } else {
      deck.rotation.set(-slopeAngle, -Math.PI / 2, 0);
    }
    deck.material = rampMat;
    deck.receiveShadows = true;

    // Glowing side guide rails so ramps pop unmistakably at high speed
    for (const side of [-1, 1]) {
      const rail = MeshBuilder.CreateBox(`${r.id}_rail_${side}`, { width: 0.25, height: 0.55, depth: slopeLen }, scene);
      rail.parent = deck;
      rail.position.set(side * (r.width / 2 - 0.1), 0.3, 0);
      rail.material = makeGlowMat(scene, `${r.id}_rm_${side}`, r.accent, 2.0);
    }
  }

  // --- 8 Grand Prix Street Race Checkpoint Gates ---
  const raceGates: Array<{ node: TransformNode; mat: StandardMaterial }> = [];
  RACE_CHECKPOINTS.forEach((cp, idx) => {
    const node = new TransformNode(`race_gate_${idx}`, scene);
    node.position.set(cp.x, 0, cp.z);
    node.rotation.y = cp.rotY;

    const gMat = makeGlowMat(scene, `rg_mat_${idx}`, idx === 0 ? "#FBBF24" : "#22D3EE", 2.1, 0.55);
    const arch = MeshBuilder.CreateTorus(`rg_arch_${idx}`, { diameter: 14, thickness: 0.55, tessellation: 28 }, scene);
    arch.parent = node;
    arch.position.y = 3.2;
    arch.material = gMat;

    node.setEnabled(false);
    raceGates.push({ node, mat: gMat });
  });

  // --- 10 Collectible Golden Relics (Treasure Hunt) ---
  const treasures = new Map<string, { mesh: Mesh; ring: Mesh; baseY: number; phase: number }>();
  const goldMat = makeGlowMat(scene, "treasure_gold_mat", "#FBBF24", 2.35);
  const goldRingMat = makeGlowMat(scene, "treasure_ring_mat", "#FEF08A", 1.85);
  TREASURE_LOCATIONS.forEach((loc, idx) => {
    const gem = MeshBuilder.CreatePolyhedron(`relic_${loc.id}`, { type: 1, size: 0.72 }, scene);
    gem.position.set(loc.x, loc.y, loc.z);
    gem.material = goldMat;

    const ring = MeshBuilder.CreateTorus(`relic_ring_${loc.id}`, { diameter: 2.0, thickness: 0.08, tessellation: 24 }, scene);
    ring.position.set(loc.x, loc.y, loc.z);
    ring.rotation.x = Math.PI / 2;
    ring.material = goldRingMat;

    treasures.set(loc.id, { mesh: gem, ring, baseY: loc.y, phase: idx * 0.7 });
  });

  const getGroundHeightAt = (x: number, y: number, z: number): number => {
    let highest = Math.max(getIslandHeight(x, z), getRampSurfaceHeight(x, z));
    for (const box of walkableBoxes) {
      const halfW = box.w / 2;
      const halfD = box.d / 2;
      if (x >= box.x - halfW - 0.1 && x <= box.x + halfW + 0.1 && z >= box.z - halfD - 0.1 && z <= box.z + halfD + 0.1) {
        const top = box.y + box.h / 2;
        if (top <= y + 0.6 && top > highest) highest = top;
      }
    }
    return highest;
  };

  const setActiveRaceGate = (index: number | null): void => {
    raceGates.forEach((g, i) => {
      if (index === null) {
        g.node.setEnabled(false);
      } else {
        const isCurrent = i === index;
        const isNext = i === (index + 1) % raceGates.length;
        g.node.setEnabled(isCurrent || isNext);
        g.mat.emissiveColor = Color3.FromHexString(isCurrent ? "#FBBF24" : "#22D3EE").scale(isCurrent ? 2.4 : 1.0);
        g.mat.alpha = isCurrent ? 0.85 : 0.25;
      }
    });
  };

  const setTreasureCollected = (id: string, collected: boolean): void => {
    const t = treasures.get(id);
    if (!t) return;
    t.mesh.setEnabled(!collected);
    t.ring.setEnabled(!collected);
  };

  const update = (timeSec: number): void => {
    biomes.update(timeSec);
    plazaCrystal.rotation.y = timeSec * 0.85;
    plazaCrystal.position.y = 4.65 + Math.sin(timeSec * 1.7) * 0.28;
    plazaOrbitRing.rotation.y = -timeSec * 1.2;
    plazaOrbitRing.rotation.z = Math.sin(timeSec * 0.7) * 0.35;
    plazaOrbitRing.position.y = plazaCrystal.position.y;

    pkFinishBeacon.rotation.y = timeSec * 1.4;
    pkFinishBeacon.position.y = PARKOUR_CHECKPOINTS.finishPos.y + 1.85 + Math.sin(timeSec * 2.2) * 0.24;

    const ringScale = 0.96 + Math.sin(timeSec * 3.0) * 0.05;
    pkStartRing.scaling.set(ringScale, 1, ringScale);

    eqBars.forEach((bar, i) => {
      const s = 0.3 + Math.abs(Math.sin(timeSec * 4.8 + i * 0.75)) * 1.25;
      bar.scaling.y = s;
      bar.position.y = 1.5 + s * 1.0;
    });

    for (const o of orbs) {
      o.mesh.position.y = o.baseY + Math.sin(timeSec * o.speed + o.phase) * 0.75;
    }

    for (const t of treasures.values()) {
      if (!t.mesh.isEnabled()) continue;
      t.mesh.rotation.y = timeSec * 1.8 + t.phase;
      t.mesh.position.y = t.baseY + Math.sin(timeSec * 2.4 + t.phase) * 0.32;
      t.ring.rotation.z = timeSec * 1.6 + t.phase;
      t.ring.position.y = t.mesh.position.y;
    }
  };

  return {
    lighting,
    update,
    getGroundHeightAt,
    setActiveRaceGate,
    setTreasureCollected,
    setTimeOfDay: (mode) => lighting.setMode(mode),
    dispose: () => lighting.dispose(),
  };
}
