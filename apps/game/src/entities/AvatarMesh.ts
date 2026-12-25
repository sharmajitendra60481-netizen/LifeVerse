import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Quaternion,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import type { AnimationState, WeaponId } from "@lifeverse/shared-types";
import { spawnBlenderModel } from "../graphics/ModelLoader";

export interface AvatarReflex {
  steer?: number;
  speed?: number;
  landingSquash?: number;
}

export interface AvatarVisual {
  root: TransformNode;
  bodyPivot: TransformNode;
  headPivot: TransformNode;
  leftArmPivot: TransformNode;
  rightArmPivot: TransformNode;
  leftLegPivot: TransformNode;
  rightLegPivot: TransformNode;
  muzzleNode: TransformNode;
  shadowDisc: Mesh;
  namePlate: Mesh;
  bubblePlane: Mesh;
  bubbleTexture: DynamicTexture;
  bubbleUntil: number;
  animPhase: number;
  currentColor: string;
  setColor: (hex: string) => void;
  setName: (name: string, accentHex: string) => void;
  setWeapon: (weapon: WeaponId) => void;
  showChatBubble: (text: string, durationMs: number) => void;
  triggerRecoil: () => void;
  updateAnimation: (anim: AnimationState, dt: number, groundHeightBelow: number, reflex?: AvatarReflex) => void;
  dispose: () => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function makePbr(scene: Scene, name: string, hex: string, metallic = 0.14, roughness = 0.52): PBRMaterial {
  const mat = new PBRMaterial(name, scene);
  mat.albedoColor = Color3.FromHexString(hex);
  mat.metallic = metallic;
  mat.roughness = roughness;
  return mat;
}

function makeGlow(scene: Scene, name: string, hex: string, intensity = 1.55): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.emissiveColor = Color3.FromHexString(hex).scale(intensity);
  mat.disableLighting = true;
  return mat;
}

/** Sculpted realistic sneaker (rubber sole + curved upper dome + glowing heel pad) */
function createSneaker(
  scene: Scene,
  name: string,
  shoeMat: PBRMaterial,
  soleMat: PBRMaterial,
  accentMat: StandardMaterial,
  parent: TransformNode
): void {
  const foot = new TransformNode(name, scene);
  foot.parent = parent;
  foot.position.set(0, -0.68, 0.06);

  const sole = MeshBuilder.CreateSphere(`${name}_sole`, { diameter: 0.24, segments: 12 }, scene);
  sole.parent = foot;
  sole.scaling.set(0.88, 0.28, 1.48);
  sole.position.set(0, -0.02, 0.01);
  sole.material = soleMat;

  const upper = MeshBuilder.CreateSphere(`${name}_upper`, { diameter: 0.23, segments: 12 }, scene);
  upper.parent = foot;
  upper.scaling.set(0.82, 0.45, 1.38);
  upper.position.set(0, 0.035, 0.02);
  upper.material = shoeMat;

  const heel = MeshBuilder.CreateTorus(`${name}_heel`, { diameter: 0.16, thickness: 0.025, tessellation: 14 }, scene);
  heel.parent = foot;
  heel.position.set(0, 0.01, -0.09);
  heel.material = accentMat;
}

export function createAvatarVisual(
  scene: Scene,
  id: string,
  name: string,
  colorHex: string,
  isLocal: boolean
): AvatarVisual {
  const root = new TransformNode(`avatar_${id}`, scene);

  const bodyPivot = new TransformNode(`avatar_body_${id}`, scene);
  bodyPivot.parent = root;
  bodyPivot.position = new Vector3(0, 0.88, 0);

  const jacketMat = makePbr(scene, `mat_jacket_${id}`, colorHex, 0.22, 0.34);
  jacketMat.clearCoat.isEnabled = true;
  jacketMat.clearCoat.intensity = 0.28;
  const darkPantsMat = makePbr(scene, `mat_pants_${id}`, "#1A2234", 0.12, 0.62);
  const skinMat = makePbr(scene, `mat_skin_${id}`, "#F2C49B", 0.02, 0.56);
  const hairMat = makePbr(scene, `mat_hair_${id}`, "#191527", 0.15, 0.42);
  const shoeMat = makePbr(scene, `mat_shoe_${id}`, "#F8FAFC", 0.16, 0.3);
  const soleMat = makePbr(scene, `mat_sole_${id}`, "#1E293B", 0.1, 0.72);
  const trimMat = makeGlow(scene, `mat_trim_${id}`, "#22D3EE", 1.55);
  const visorMat = makePbr(scene, `mat_visor_${id}`, "#050A16", 0.94, 0.06);
  const packMat = makePbr(scene, `mat_pack_${id}`, "#253046", 0.36, 0.36);
  const gunMetalMat = makePbr(scene, `mat_gun_${id}`, "#1F2937", 0.88, 0.2);
  const gunAccentMat = makePbr(scene, `mat_guna_${id}`, "#64748B", 0.9, 0.18);

  // --- Sculpted Athletic Humanoid Torso (Lathe!) ---
  const torsoProfile = [
    new Vector3(0.0, -0.22, 0),
    new Vector3(0.2, -0.2, 0),
    new Vector3(0.22, -0.05, 0),
    new Vector3(0.2, 0.08, 0),
    new Vector3(0.26, 0.26, 0),
    new Vector3(0.27, 0.38, 0),
    new Vector3(0.16, 0.44, 0),
    new Vector3(0.08, 0.46, 0),
  ];
  const torso = MeshBuilder.CreateLathe(
    `torso_${id}`,
    { shape: torsoProfile, tessellation: 18, sideOrientation: Mesh.DOUBLESIDE },
    scene
  );
  torso.parent = bodyPivot;
  torso.scaling.set(1.06, 1.0, 0.72);
  torso.material = jacketMat;

  // Sculpted shoulder caps so arms blend seamlessly into jacket
  for (const sx of [-0.28, 0.28]) {
    const sh = MeshBuilder.CreateSphere(`sh_${id}_${sx}`, { diameter: 0.28, segments: 12 }, scene);
    sh.parent = bodyPivot;
    sh.position.set(sx, 0.33, 0);
    sh.scaling.set(1.0, 0.9, 0.92);
    sh.material = jacketMat;
  }

  // Sculpted hoodie collar & resting hood on upper back
  const collar = MeshBuilder.CreateTorus(`col_${id}`, { diameter: 0.28, thickness: 0.08, tessellation: 18 }, scene);
  collar.parent = bodyPivot;
  collar.position.set(0, 0.43, -0.02);
  collar.rotation.x = 0.22;
  collar.material = jacketMat;

  const hood = MeshBuilder.CreateSphere(`hood_${id}`, { diameter: 0.32, segments: 12 }, scene);
  hood.parent = bodyPivot;
  hood.position.set(0, 0.39, -0.14);
  hood.scaling.set(1.05, 0.72, 0.65);
  hood.material = jacketMat;

  // Glowing chest cyber-seam ring
  const chestArc = MeshBuilder.CreateTorus(`chest_${id}`, { diameter: 0.34, thickness: 0.024, tessellation: 20 }, scene);
  chestArc.parent = bodyPivot;
  chestArc.position.set(0, 0.22, 0.14);
  chestArc.scaling.set(1.0, 0.35, 0.25);
  chestArc.material = trimMat;

  // Sculpted pelvis / hips connecting torso to legs cleanly
  const hips = MeshBuilder.CreateSphere(`hips_${id}`, { diameter: 0.42, segments: 14 }, scene);
  hips.parent = bodyPivot;
  hips.position.set(0, -0.18, 0);
  hips.scaling.set(1.08, 0.56, 0.76);
  hips.material = darkPantsMat;

  // Sculpted belt
  const belt = MeshBuilder.CreateTorus(`belt_${id}`, { diameter: 0.38, thickness: 0.055, tessellation: 18 }, scene);
  belt.parent = bodyPivot;
  belt.position.set(0, -0.12, 0);
  belt.scaling.set(1.08, 1.0, 0.74);
  belt.material = packMat;

  // Rounded Contoured Tech Backpack with glowing spine bar
  const backpack = MeshBuilder.CreateCapsule(`pack_${id}`, { height: 0.46, radius: 0.16, tessellation: 14 }, scene);
  backpack.parent = bodyPivot;
  backpack.position.set(0, 0.16, -0.22);
  backpack.scaling.set(1.18, 1.0, 0.62);
  backpack.material = packMat;

  const packGlow = MeshBuilder.CreateCapsule(`pack_glow_${id}`, { height: 0.24, radius: 0.025, tessellation: 8 }, scene);
  packGlow.parent = backpack;
  packGlow.position.set(0, 0.04, -0.16);
  packGlow.material = trimMat;

  // --- Sculpted Head, Neck, Ears, Layered Hair & Curved Glass Visor ---
  const headPivot = new TransformNode(`head_pivot_${id}`, scene);
  headPivot.parent = bodyPivot;
  headPivot.position = new Vector3(0, 0.47, 0);

  const neck = MeshBuilder.CreateCylinder(`neck_${id}`, { height: 0.14, diameterTop: 0.14, diameterBottom: 0.17, tessellation: 12 }, scene);
  neck.parent = headPivot;
  neck.position.set(0, 0.04, 0);
  neck.material = skinMat;

  // Smooth oval head
  const head = MeshBuilder.CreateSphere(`head_${id}`, { diameter: 0.42, segments: 20 }, scene);
  head.parent = headPivot;
  head.position.set(0, 0.24, 0.01);
  head.scaling.set(0.94, 1.06, 0.98);
  head.material = skinMat;

  // Ears
  for (const ex of [-0.19, 0.19]) {
    const ear = MeshBuilder.CreateSphere(`ear_${id}_${ex}`, { diameter: 0.09, segments: 8 }, scene);
    ear.parent = headPivot;
    ear.position.set(ex, 0.24, -0.02);
    ear.scaling.set(0.45, 0.9, 0.7);
    ear.material = skinMat;
  }

  // Stylized multi-tuft sculpted hair crown
  const hairBase = MeshBuilder.CreateSphere(`hair_${id}`, { diameter: 0.45, segments: 18, slice: 0.58 }, scene);
  hairBase.parent = headPivot;
  hairBase.position.set(0, 0.28, -0.01);
  hairBase.rotation.set(-0.24, 0, 0);
  hairBase.scaling.set(0.98, 1.02, 1.04);
  hairBase.material = hairMat;

  const tuftOffsets: Array<[number, number, number, number]> = [
    [0, 0.44, 0.09, 0.35],
    [-0.1, 0.43, 0.05, 0.2],
    [0.1, 0.43, 0.05, -0.2],
    [0, 0.37, -0.18, -0.6],
  ];
  tuftOffsets.forEach(([tx, ty, tz, rx], i) => {
    const tuft = MeshBuilder.CreateSphere(`tuft_${id}_${i}`, { diameter: 0.18, segments: 10 }, scene);
    tuft.parent = headPivot;
    tuft.position.set(tx, ty, tz);
    tuft.scaling.set(0.85, 0.6, 1.35);
    tuft.rotation.x = rx;
    tuft.material = hairMat;
  });

  // Curved wrap-around cyber visor
  const visorPath: Vector3[] = [];
  for (let i = -6; i <= 6; i++) {
    const a = (i / 6) * 0.78;
    visorPath.push(new Vector3(Math.sin(a) * 0.205, 0.24, Math.cos(a) * 0.215));
  }
  const visor = MeshBuilder.CreateTube(`visor_${id}`, { path: visorPath, radius: 0.048, tessellation: 10 }, scene);
  visor.parent = headPivot;
  visor.material = visorMat;

  const visorGlow = MeshBuilder.CreateTube(`vglow_${id}`, { path: visorPath.map((p) => new Vector3(p.x, p.y + 0.008, p.z + 0.036)), radius: 0.011, tessellation: 6 }, scene);
  visorGlow.parent = headPivot;
  visorGlow.material = trimMat;

  // --- Smooth Tapered Arms & Hands ---
  const buildArm = (side: -1 | 1, label: string) => {
    const pivot = new TransformNode(`${label}_pivot_${id}`, scene);
    pivot.parent = bodyPivot;
    pivot.position = new Vector3(side * 0.33, 0.34, 0);

    const upper = MeshBuilder.CreateCapsule(`${label}_u_${id}`, { height: 0.34, radius: 0.088, tessellation: 12 }, scene);
    upper.parent = pivot;
    upper.position.set(0, -0.14, 0);
    upper.material = jacketMat;

    const fore = MeshBuilder.CreateCapsule(`${label}_f_${id}`, { height: 0.32, radius: 0.074, tessellation: 12 }, scene);
    fore.parent = pivot;
    fore.position.set(0, -0.36, 0.02);
    fore.rotation.x = -0.12;
    fore.material = jacketMat;

    const cuff = MeshBuilder.CreateTorus(`${label}_c_${id}`, { diameter: 0.135, thickness: 0.022, tessellation: 14 }, scene);
    cuff.parent = pivot;
    cuff.position.set(0, -0.47, 0.03);
    cuff.material = trimMat;

    const hand = MeshBuilder.CreateSphere(`${label}_h_${id}`, { diameter: 0.145, segments: 10 }, scene);
    hand.parent = pivot;
    hand.position.set(0, -0.53, 0.035);
    hand.scaling.set(0.86, 1.05, 0.92);
    hand.material = skinMat;

    return pivot;
  };

  const leftArmPivot = buildArm(-1, "larm");
  const rightArmPivot = buildArm(1, "rarm");

  // --- Detailed Sculpted 3D Weapons ---
  const weaponRoot = new TransformNode(`weapon_root_${id}`, scene);
  weaponRoot.parent = rightArmPivot;
  weaponRoot.position = new Vector3(0, -0.53, 0.12);
  weaponRoot.rotation.x = Math.PI / 2;

  const muzzleNode = new TransformNode(`muzzle_${id}`, scene);
  muzzleNode.parent = weaponRoot;
  muzzleNode.position = new Vector3(0, 0.05, 0.65);

  // Pulse Pistol (sleek sci-fi barrel + grip + glowing coil)
  const pulseGroup = new TransformNode(`gun_pulse_${id}`, scene);
  pulseGroup.parent = weaponRoot;
  const pGlow = makeGlow(scene, `pg_${id}`, "#22D3EE", 2.1);
  const pSlide = MeshBuilder.CreateCapsule(`ps_${id}`, { height: 0.42, radius: 0.048, tessellation: 12 }, scene);
  pSlide.parent = pulseGroup;
  pSlide.rotation.x = Math.PI / 2;
  pSlide.position.set(0, 0.04, 0.18);
  pSlide.scaling.set(0.85, 1.0, 1.15);
  pSlide.material = gunMetalMat;
  const pBarrel = MeshBuilder.CreateCylinder(`pb_${id}`, { height: 0.48, diameter: 0.042, tessellation: 12 }, scene);
  pBarrel.parent = pulseGroup;
  pBarrel.rotation.x = Math.PI / 2;
  pBarrel.position.set(0, 0.05, 0.24);
  pBarrel.material = gunAccentMat;
  const pCoil = MeshBuilder.CreateTorus(`pc_${id}`, { diameter: 0.088, thickness: 0.016, tessellation: 14 }, scene);
  pCoil.parent = pulseGroup;
  pCoil.position.set(0, 0.05, 0.34);
  pCoil.material = pGlow;
  const pGrip = MeshBuilder.CreateCapsule(`pgr_${id}`, { height: 0.18, radius: 0.036, tessellation: 8 }, scene);
  pGrip.parent = pulseGroup;
  pGrip.position.set(0, -0.06, 0.05);
  pGrip.rotation.x = -0.25;
  pGrip.material = gunMetalMat;

  // Neon SMG (fluted barrel, angled magazine, holo sight ring, compact stock)
  const smgGroup = new TransformNode(`gun_smg_${id}`, scene);
  smgGroup.parent = weaponRoot;
  const sGlow = makeGlow(scene, `sg_${id}`, "#E879F9", 2.1);
  const sRec = MeshBuilder.CreateCapsule(`sr_${id}`, { height: 0.54, radius: 0.056, tessellation: 12 }, scene);
  sRec.parent = smgGroup;
  sRec.rotation.x = Math.PI / 2;
  sRec.position.set(0, 0.04, 0.2);
  sRec.material = gunMetalMat;
  const sBar = MeshBuilder.CreateCylinder(`sb_${id}`, { height: 0.68, diameter: 0.046, tessellation: 12 }, scene);
  sBar.parent = smgGroup;
  sBar.rotation.x = Math.PI / 2;
  sBar.position.set(0, 0.05, 0.32);
  sBar.material = gunAccentMat;
  const sMag = MeshBuilder.CreateCapsule(`sm_${id}`, { height: 0.24, radius: 0.032, tessellation: 8 }, scene);
  sMag.parent = smgGroup;
  sMag.position.set(0, -0.1, 0.22);
  sMag.rotation.x = 0.2;
  sMag.material = sGlow;
  const sSight = MeshBuilder.CreateTorus(`ss_${id}`, { diameter: 0.075, thickness: 0.012, tessellation: 16 }, scene);
  sSight.parent = smgGroup;
  sSight.position.set(0, 0.13, 0.18);
  sSight.material = sGlow;

  // Apex Scatter Shotgun (heavy twin plasma barrels + glowing cooling rings + stock)
  const shotGroup = new TransformNode(`gun_shot_${id}`, scene);
  shotGroup.parent = weaponRoot;
  const shGlow = makeGlow(scene, `shg_${id}`, "#FBBF24", 2.1);
  const shBody = MeshBuilder.CreateCapsule(`shb_${id}`, { height: 0.72, radius: 0.068, tessellation: 12 }, scene);
  shBody.parent = shotGroup;
  shBody.rotation.x = Math.PI / 2;
  shBody.position.set(0, 0.04, 0.22);
  shBody.material = gunMetalMat;
  for (const bx of [-0.036, 0.036]) {
    const barrel = MeshBuilder.CreateCylinder(`shbar_${id}_${bx}`, { height: 0.62, diameter: 0.052, tessellation: 12 }, scene);
    barrel.parent = shotGroup;
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(bx, 0.06, 0.44);
    barrel.material = gunAccentMat;
  }
  for (const rz of [0.36, 0.54, 0.68]) {
    const ring = MeshBuilder.CreateTorus(`shr_${id}_${rz}`, { diameter: 0.13, thickness: 0.016, tessellation: 16 }, scene);
    ring.parent = shotGroup;
    ring.position.set(0, 0.06, rz);
    ring.material = shGlow;
  }

  let activeWeapon: WeaponId = "none";
  let recoilAmount = 0;

  const setWeapon = (w: WeaponId) => {
    activeWeapon = w;
    pulseGroup.setEnabled(w === "pulse");
    smgGroup.setEnabled(w === "smg");
    shotGroup.setEnabled(w === "shotgun");
    muzzleNode.position.z = w === "shotgun" ? 0.88 : w === "smg" ? 0.7 : 0.5;
  };
  setWeapon("none");

  // --- Smooth Tapered Legs & Realistic Sneakers ---
  const buildLeg = (side: -1 | 1, label: string) => {
    const pivot = new TransformNode(`${label}_pivot_${id}`, scene);
    pivot.parent = root;
    pivot.position = new Vector3(side * 0.145, 0.73, 0);

    const thigh = MeshBuilder.CreateCapsule(`${label}_th_${id}`, { height: 0.42, radius: 0.112, tessellation: 12 }, scene);
    thigh.parent = pivot;
    thigh.position.set(0, -0.18, 0);
    thigh.material = darkPantsMat;

    const calf = MeshBuilder.CreateCapsule(`${label}_cf_${id}`, { height: 0.38, radius: 0.092, tessellation: 12 }, scene);
    calf.parent = pivot;
    calf.position.set(0, -0.47, -0.01);
    calf.material = darkPantsMat;

    createSneaker(scene, `${label}_shoe_${id}`, shoeMat, soleMat, trimMat, pivot);
    return pivot;
  };

  const leftLegPivot = buildLeg(-1, "lleg");
  const rightLegPivot = buildLeg(1, "rleg");

  // Soft blob shadow disc
  const shadowDisc = MeshBuilder.CreateDisc(`shadow_${id}`, { radius: 0.58, tessellation: 22 }, scene);
  shadowDisc.rotation.x = Math.PI / 2;
  const shadowTex = new DynamicTexture(`shadow_tex_${id}`, 128, scene, false);
  const sCtx = shadowTex.getContext() as CanvasRenderingContext2D;
  const sGrad = sCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  sGrad.addColorStop(0, "rgba(6, 12, 24, 0.55)");
  sGrad.addColorStop(1, "rgba(6, 12, 24, 0.0)");
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 128);
  shadowTex.update();
  const shadowMat = new StandardMaterial(`shadow_mat_${id}`, scene);
  shadowMat.diffuseTexture = shadowTex;
  shadowMat.opacityTexture = shadowTex;
  shadowMat.emissiveColor = Color3.Black();
  shadowMat.disableLighting = true;
  shadowMat.useAlphaFromDiffuseTexture = true;
  shadowDisc.material = shadowMat;
  shadowDisc.isPickable = false;

  if (isLocal) {
    const ring = MeshBuilder.CreateTorus(`local_ring_${id}`, { diameter: 1.05, thickness: 0.032, tessellation: 32 }, scene);
    ring.parent = root;
    ring.position.y = 0.04;
    const ringMat = makeGlow(scene, `local_ring_mat_${id}`, "#22D3EE", 1.25);
    ringMat.alpha = 0.52;
    ring.material = ringMat;
  }

  // Billboard nametag
  const nameTex = new DynamicTexture(`name_tex_${id}`, { width: 512, height: 112 }, scene, false);
  nameTex.hasAlpha = true;
  const nameMat = new StandardMaterial(`name_mat_${id}`, scene);
  nameMat.diffuseTexture = nameTex;
  nameMat.emissiveTexture = nameTex;
  nameMat.disableLighting = true;
  nameMat.useAlphaFromDiffuseTexture = true;
  nameMat.backFaceCulling = false;

  const namePlate = MeshBuilder.CreatePlane(`nameplate_${id}`, { width: 2.2, height: 0.48 }, scene);
  namePlate.parent = root;
  namePlate.position = new Vector3(0, 2.34, 0);
  namePlate.billboardMode = Mesh.BILLBOARDMODE_ALL;
  namePlate.material = nameMat;
  namePlate.isPickable = false;

  // Chat bubble
  const bubbleTexture = new DynamicTexture(`bubble_tex_${id}`, { width: 640, height: 160 }, scene, false);
  bubbleTexture.hasAlpha = true;
  const bubbleMat = new StandardMaterial(`bubble_mat_${id}`, scene);
  bubbleMat.diffuseTexture = bubbleTexture;
  bubbleMat.emissiveTexture = bubbleTexture;
  bubbleMat.disableLighting = true;
  bubbleMat.useAlphaFromDiffuseTexture = true;
  bubbleMat.backFaceCulling = false;

  const bubblePlane = MeshBuilder.CreatePlane(`bubble_${id}`, { width: 2.8, height: 0.7 }, scene);
  bubblePlane.parent = root;
  bubblePlane.position = new Vector3(0, 3.0, 0);
  bubblePlane.billboardMode = Mesh.BILLBOARDMODE_ALL;
  bubblePlane.material = bubbleMat;
  bubblePlane.isVisible = false;
  bubblePlane.isPickable = false;

  const setName = (displayName: string, accentHex: string): void => {
    const ctx = nameTex.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 512, 112);

    ctx.font = "bold 40px Inter, system-ui, sans-serif";
    const measured = Math.min(ctx.measureText(displayName).width, 390);
    const pillW = Math.max(180, measured + 90);
    const pillX = (512 - pillW) / 2;

    drawRoundedRect(ctx, pillX, 18, pillW, 74, 37);
    ctx.fillStyle = "rgba(8, 12, 28, 0.82)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = isLocal ? "rgba(34, 211, 238, 0.9)" : "rgba(148, 163, 184, 0.5)";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(pillX + 36, 55, 11, 0, Math.PI * 2);
    ctx.fillStyle = accentHex;
    ctx.fill();

    ctx.fillStyle = "#F8FAFC";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(displayName.slice(0, 20), pillX + 60, 56, pillW - 82);
    nameTex.update();
  };

  let bubbleUntil = 0;

  const showChatBubble = (text: string, durationMs: number): void => {
    const ctx = bubbleTexture.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 640, 160);

    const clipped = text.length > 52 ? `${text.slice(0, 49)}...` : text;
    ctx.font = "600 30px Inter, system-ui, sans-serif";
    const words = clipped.split(" ");
    const lines: string[] = [];
    let current = "";
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (ctx.measureText(candidate).width > 540 && current) {
        lines.push(current);
        current = w;
      } else {
        current = candidate;
      }
      if (lines.length === 2) break;
    }
    if (current && lines.length < 2) lines.push(current);

    const boxH = lines.length > 1 ? 114 : 80;
    const boxY = 122 - boxH;
    drawRoundedRect(ctx, 28, boxY, 584, boxH, 24);
    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(99, 102, 241, 0.5)";
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(304, 122);
    ctx.lineTo(320, 146);
    ctx.lineTo(336, 122);
    ctx.closePath();
    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    ctx.fill();

    ctx.fillStyle = "#0F172A";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lines.forEach((line, idx) => {
      const lineY = lines.length === 1 ? boxY + boxH / 2 : boxY + 38 + idx * 38;
      ctx.fillText(line, 320, lineY);
    });

    bubbleTexture.update();
    bubblePlane.isVisible = true;
    bubbleUntil = performance.now() + durationMs;
    visual.bubbleUntil = bubbleUntil;
  };

  setName(name, colorHex);

  // Upgrade seamlessly to the realistic articulated Blender 5.3 character.glb!
  interface BlenderRigPivot {
    node: TransformNode;
    basePos: Vector3;
    baseQuat: Quaternion;
  }
  const rig: Partial<Record<"pelvis" | "torso" | "head" | "lArm" | "rArm" | "lLeg" | "rLeg", BlenderRigPivot>> = {};
  let blenderChar: TransformNode | null = null;
  let blenderCharPaint: PBRMaterial[] = [];

  const capturePivot = (rootNode: TransformNode, suffix: string): BlenderRigPivot | undefined => {
    const match = rootNode
      .getChildTransformNodes(false)
      .find((t) => t.name.endsWith(`_${suffix}`) || t.name === suffix);
    if (!match) return undefined;
    return {
      node: match,
      basePos: match.position.clone(),
      baseQuat: match.rotationQuaternion
        ? match.rotationQuaternion.clone()
        : Quaternion.RotationYawPitchRoll(match.rotation.y, match.rotation.x, match.rotation.z),
    };
  };

  const setRigRot = (key: keyof typeof rig, x: number, y = 0, z = 0): void => {
    const p = rig[key];
    if (!p) return;
    p.node.rotationQuaternion = p.baseQuat.multiply(Quaternion.RotationYawPitchRoll(y, x, z));
  };

  void spawnBlenderModel(scene, "character", `bchar_${id}`, {
    parent: bodyPivot,
    paintHex: colorHex,
    paintMaterialRegex: /^Jacket$/i,
    rotateY: Math.PI,
  }).then((node) => {
    if (!node || root.isDisposed()) return;
    node.position.y = -0.88; // align feet to ground inside bodyPivot
    blenderChar = node;
    rig.pelvis = capturePivot(node, "PelvisPivot");
    rig.torso = capturePivot(node, "TorsoPivot");
    rig.head = capturePivot(node, "HeadPivot");
    rig.lArm = capturePivot(node, "LeftArmPivot");
    rig.rArm = capturePivot(node, "RightArmPivot");
    rig.lLeg = capturePivot(node, "LeftLegPivot");
    rig.rLeg = capturePivot(node, "RightLegPivot");

    for (const m of node.getChildMeshes()) {
      if (m.material instanceof PBRMaterial && /^Jacket$/i.test(m.material.name)) {
        blenderCharPaint.push(m.material);
      }
      if (!isLocal) {
        m.metadata = { targetKind: "player", targetId: id };
      }
    }
    // Hide fallback primitive body/legs/arms while keeping nametag, bubble, weapons & shadow ring!
    for (const child of bodyPivot.getChildren()) {
      if (child === node || child === rightArmPivot) continue;
      child.setEnabled(false);
    }
    // Hide primitive right arm sleeve/hand meshes so only weapon shows when equipped
    for (const rc of rightArmPivot.getChildren()) {
      if (rc !== weaponRoot) rc.setEnabled(false);
    }
    leftLegPivot.setEnabled(false);
    rightLegPivot.setEnabled(false);
  });

  const visual: AvatarVisual = {
    root,
    bodyPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    muzzleNode,
    shadowDisc,
    namePlate,
    bubblePlane,
    bubbleTexture,
    bubbleUntil,
    animPhase: Math.random() * Math.PI * 2,
    currentColor: colorHex,
    setColor: (hex: string) => {
      const c = Color3.FromHexString(hex);
      jacketMat.albedoColor = c;
      for (const bm of blenderCharPaint) bm.albedoColor = c;
      visual.currentColor = hex;
    },
    setName,
    setWeapon,
    showChatBubble,
    triggerRecoil: () => {
      recoilAmount = 0.28;
    },
    updateAnimation: (anim: AnimationState, dt: number, groundHeightBelow: number, reflex?: AvatarReflex) => {
      if (bubblePlane.isVisible && performance.now() > visual.bubbleUntil) {
        bubblePlane.isVisible = false;
      }

      recoilAmount = Math.max(0, recoilAmount - dt * 1.9);
      const steer = Math.max(-1, Math.min(1, reflex?.steer ?? 0));
      const spd = Math.abs(reflex?.speed ?? 0);
      const squash = Math.max(0, Math.min(1, reflex?.landingSquash ?? 0));

      const driving =
        anim === "drive_car" ||
        anim === "drive_bike" ||
        anim === "drive_heli" ||
        anim === "drive_boat";
      shadowDisc.isVisible = !driving && anim !== "swim";
      if (shadowDisc.isVisible) {
        const heightOffGround = Math.max(0, root.position.y - groundHeightBelow);
        shadowDisc.position.set(root.position.x, groundHeightBelow + 0.03, root.position.z);
        const sScale = Math.max(0.38, 1.0 - heightOffGround * 0.14);
        shadowDisc.scaling.set(sScale, sScale, sScale);
        if (shadowDisc.material) {
          shadowDisc.material.alpha = Math.max(0.15, 0.9 - heightOffGround * 0.22);
        }
      }

      headPivot.rotation.set(0, 0, 0);
      bodyPivot.rotation.set(0, 0, 0);
      weaponRoot.setEnabled(activeWeapon !== "none" && !driving && anim !== "swim");

      if (anim === "drive_bike") {
        // Real crouched MotoGP / street-bike rider: torso tucked forward, knees gripping tank,
        // hands reaching straight onto handlebars, head pitched up looking down the road, body leaning into turns!
        const lean = steer * Math.min(1, spd / 12) * 0.26;
        bodyPivot.position.y = 0.68;
        bodyPivot.rotation.set(0.46, 0, -lean);
        leftArmPivot.rotation.set(-1.32, 0, 0.22);
        rightArmPivot.rotation.set(-1.32, 0, -0.22);
        leftLegPivot.rotation.set(-0.95, 0.28, 0.26);
        rightLegPivot.rotation.set(-0.95, -0.28, -0.26);
        if (blenderChar) {
          setRigRot("torso", -0.48, 0, lean);
          setRigRot("lArm", 1.32, -0.14, -0.24);
          setRigRot("rArm", 1.32, 0.14, 0.24);
          setRigRot("lLeg", 0.96, -0.24, -0.26);
          setRigRot("rLeg", 0.96, 0.24, 0.26);
          setRigRot("head", 0.44, -steer * 0.24, -lean * 0.6);
          if (rig.pelvis) rig.pelvis.node.position.y = rig.pelvis.basePos.y - 0.04;
        }
      } else if (anim === "drive_car") {
        // Upright sports-car driver seated low in cabin, legs extended forward toward pedals,
        // hands gripping wheel with live steer-angle reflex & head turning into corners!
        bodyPivot.position.y = 0.56;
        leftArmPivot.rotation.set(-1.02 + steer * 0.18, 0, 0.16);
        rightArmPivot.rotation.set(-1.02 - steer * 0.18, 0, -0.16);
        leftLegPivot.rotation.set(-1.38, 0, 0.08);
        rightLegPivot.rotation.set(-1.32, 0, -0.08);
        if (blenderChar) {
          setRigRot("torso", 0.10, 0, steer * 0.06);
          setRigRot("lArm", 1.02 - steer * 0.22, -0.2, -0.14);
          setRigRot("rArm", 1.02 + steer * 0.22, 0.2, 0.14);
          setRigRot("lLeg", 1.36, 0, -0.08);
          setRigRot("rLeg", 1.30, 0, 0.08);
          setRigRot("head", -0.06, -steer * 0.30, -steer * 0.05);
          if (rig.pelvis) rig.pelvis.node.position.y = rig.pelvis.basePos.y - 0.02;
        }
      } else if (anim === "drive_heli") {
        // Helicopter pilot inside glass cockpit: right hand on cyclic stick, left hand on collective lever, feet on rudder!
        bodyPivot.position.y = 0.60;
        leftArmPivot.rotation.set(-0.78, 0, 0.24);
        rightArmPivot.rotation.set(-1.08, 0, -0.14);
        leftLegPivot.rotation.set(-1.32, 0, 0.12);
        rightLegPivot.rotation.set(-1.32, 0, -0.12);
        if (blenderChar) {
          setRigRot("torso", 0.06, 0, steer * 0.08);
          setRigRot("lArm", 0.72, -0.12, -0.26); // collective lever at side
          setRigRot("rArm", 1.12, 0.10, 0.12);   // center cyclic stick
          setRigRot("lLeg", 1.30, 0, -0.10);
          setRigRot("rLeg", 1.30, 0, 0.10);
          setRigRot("head", 0.06, -steer * 0.28, -steer * 0.06);
        }
      } else if (anim === "drive_boat") {
        // Speedboat captain seated upright at helm, leaning smoothly into waves & turns!
        bodyPivot.position.y = 0.62;
        leftArmPivot.rotation.set(-0.92, 0, 0.16);
        rightArmPivot.rotation.set(-1.05, 0, -0.16);
        leftLegPivot.rotation.set(-1.25, 0, 0.10);
        rightLegPivot.rotation.set(-1.25, 0, -0.10);
        if (blenderChar) {
          setRigRot("torso", -0.06, 0, steer * 0.10);
          setRigRot("lArm", 0.90, -0.14, -0.18);
          setRigRot("rArm", 1.08, 0.14, 0.16);
          setRigRot("lLeg", 1.24, 0, -0.10);
          setRigRot("rLeg", 1.24, 0, 0.10);
          setRigRot("head", -0.04, -steer * 0.28, -steer * 0.06);
        }
      } else if (anim === "swim") {
        // Real deep-water swimming freestyle kick & alternating arm strokes!
        visual.animPhase += dt * 7.2;
        const p = visual.animPhase;
        bodyPivot.position.y = 0.52 + Math.sin(p * 0.5) * 0.08;
        bodyPivot.rotation.x = 1.15;
        if (blenderChar) {
          setRigRot("torso", -1.12);
          setRigRot("head", 0.92);
          setRigRot("lArm", 1.8 + Math.sin(p) * 0.85, 0, -0.35);
          setRigRot("rArm", 1.8 - Math.sin(p) * 0.85, 0, 0.35);
          setRigRot("lLeg", Math.sin(p * 1.8) * 0.45);
          setRigRot("rLeg", -Math.sin(p * 1.8) * 0.45);
        }
      } else if (anim === "walk" || anim === "run") {
        const freq = anim === "run" ? 12.5 : 8.2;
        const amp = anim === "run" ? 0.88 : 0.52;
        visual.animPhase += dt * freq;
        const swing = Math.sin(visual.animPhase) * amp;
        leftLegPivot.rotation.x = swing;
        rightLegPivot.rotation.x = -swing;
        leftArmPivot.rotation.x = -swing * 0.85;
        leftArmPivot.rotation.z = 0.08;
        if (activeWeapon !== "none") {
          rightArmPivot.rotation.x = -1.45 - recoilAmount;
          rightArmPivot.rotation.z = -0.06;
        } else {
          rightArmPivot.rotation.x = swing * 0.85;
          rightArmPivot.rotation.z = -0.08;
        }
        const bob = Math.abs(Math.sin(visual.animPhase)) * (anim === "run" ? 0.085 : 0.042) - squash * 0.16;
        bodyPivot.position.y = 0.88 + bob;
        bodyPivot.rotation.x = anim === "run" ? 0.12 : 0.04;
        if (blenderChar) {
          // Real articulated Blender limb swing + counter-twisting shoulders + turn-lean reflex!
          setRigRot("lLeg", swing);
          setRigRot("rLeg", -swing);
          setRigRot("lArm", -swing * 0.82, 0, -0.06);
          setRigRot("rArm", activeWeapon !== "none" ? 1.48 + recoilAmount : swing * 0.82, 0, 0.06);
          setRigRot("torso", (anim === "run" ? -0.12 : -0.03) - squash * 0.18, Math.sin(visual.animPhase) * (anim === "run" ? 0.12 : 0.06), steer * 0.09);
          setRigRot("head", (anim === "run" ? 0.1 : 0.02) + squash * 0.14, -Math.sin(visual.animPhase) * 0.05 - steer * 0.18, 0);
          if (rig.pelvis) rig.pelvis.node.position.y = rig.pelvis.basePos.y + bob * 0.6;
        }
      } else if (anim === "jump" || anim === "fall") {
        visual.animPhase += dt * 4;
        leftLegPivot.rotation.x = anim === "jump" ? -0.35 : 0.25;
        rightLegPivot.rotation.x = anim === "jump" ? 0.35 : -0.15;
        leftArmPivot.rotation.set(-0.85, 0, 0.32);
        rightArmPivot.rotation.set(activeWeapon !== "none" ? -1.45 - recoilAmount : -0.85, 0, -0.25);
        bodyPivot.position.y = 0.92;
        if (blenderChar) {
          setRigRot("lLeg", anim === "jump" ? 0.42 : -0.22);
          setRigRot("rLeg", anim === "jump" ? -0.35 : 0.22);
          setRigRot("lArm", 0.72, 0, -0.34);
          setRigRot("rArm", activeWeapon !== "none" ? 1.45 + recoilAmount : 0.72, 0, 0.26);
          setRigRot("torso", anim === "jump" ? -0.12 : 0.1);
        }
      } else if (anim === "wave") {
        visual.animPhase += dt * 9;
        leftLegPivot.rotation.x = 0;
        rightLegPivot.rotation.x = 0;
        leftArmPivot.rotation.set(0, 0, 0.1);
        rightArmPivot.rotation.set(-0.25, 0, -2.35 + Math.sin(visual.animPhase) * 0.42);
        headPivot.rotation.z = Math.sin(visual.animPhase * 0.5) * 0.08;
        bodyPivot.position.y = 0.88;
        if (blenderChar) {
          setRigRot("lLeg", 0);
          setRigRot("rLeg", 0);
          setRigRot("lArm", 0, 0, -0.08);
          setRigRot("rArm", 0.2, 0, 2.38 + Math.sin(visual.animPhase) * 0.42);
          setRigRot("head", 0, 0, Math.sin(visual.animPhase * 0.5) * 0.1);
          setRigRot("torso", 0);
        }
      } else if (anim === "cheer") {
        visual.animPhase += dt * 10;
        leftLegPivot.rotation.x = 0;
        rightLegPivot.rotation.x = 0;
        leftArmPivot.rotation.set(-0.2, 0, 2.65 + Math.sin(visual.animPhase) * 0.18);
        rightArmPivot.rotation.set(-0.2, 0, -2.65 - Math.sin(visual.animPhase) * 0.18);
        bodyPivot.position.y = 0.88 + Math.abs(Math.sin(visual.animPhase)) * 0.14;
        if (blenderChar) {
          setRigRot("lLeg", 0);
          setRigRot("rLeg", 0);
          setRigRot("lArm", 0.2, 0, -2.65 - Math.sin(visual.animPhase) * 0.18);
          setRigRot("rArm", 0.2, 0, 2.65 + Math.sin(visual.animPhase) * 0.18);
          setRigRot("torso", 0);
        }
      } else if (anim === "dance") {
        visual.animPhase += dt * 7.5;
        const p = visual.animPhase;
        leftLegPivot.rotation.x = Math.sin(p) * 0.32;
        rightLegPivot.rotation.x = -Math.sin(p) * 0.32;
        leftArmPivot.rotation.set(Math.cos(p * 2) * 0.4, 0, 1.1 + Math.sin(p) * 0.85);
        rightArmPivot.rotation.set(-Math.cos(p * 2) * 0.4, 0, -1.1 + Math.cos(p) * 0.85);
        bodyPivot.rotation.y = Math.sin(p * 0.5) * 0.35;
        bodyPivot.position.y = 0.88 + Math.abs(Math.sin(p * 2)) * 0.08;
        if (blenderChar) {
          setRigRot("lLeg", Math.sin(p) * 0.35);
          setRigRot("rLeg", -Math.sin(p) * 0.35);
          setRigRot("lArm", Math.cos(p * 2) * 0.45, 0, -1.15 - Math.sin(p) * 0.78);
          setRigRot("rArm", -Math.cos(p * 2) * 0.45, 0, 1.15 - Math.cos(p) * 0.78);
          setRigRot("torso", 0, Math.sin(p) * 0.24, Math.sin(p * 0.5) * 0.08);
          setRigRot("head", Math.sin(p * 2) * 0.08, -Math.sin(p) * 0.14);
        }
      } else if (anim === "jump_joy") {
        visual.animPhase += dt * 12;
        const bounce = Math.abs(Math.sin(visual.animPhase));
        bodyPivot.position.y = 0.88 + bounce * 0.36;
        leftArmPivot.rotation.z = 2.4;
        rightArmPivot.rotation.z = -2.4;
        leftLegPivot.rotation.x = bounce * -0.3;
        rightLegPivot.rotation.x = bounce * 0.3;
        bodyPivot.rotation.y = visual.animPhase * 1.1;
        if (blenderChar) {
          setRigRot("lArm", 0, 0, -2.45);
          setRigRot("rArm", 0, 0, 2.45);
          setRigRot("lLeg", bounce * 0.35);
          setRigRot("rLeg", bounce * -0.35);
          setRigRot("torso", 0);
        }
      } else {
        visual.animPhase += dt * 2.2;
        const breath = Math.sin(visual.animPhase) * 0.025;
        bodyPivot.position.y = 0.88 + breath;
        leftLegPivot.rotation.x *= 0.82;
        rightLegPivot.rotation.x *= 0.82;
        leftArmPivot.rotation.x *= 0.82;
        leftArmPivot.rotation.z = 0.08 + Math.sin(visual.animPhase) * 0.03;
        if (activeWeapon !== "none") {
          rightArmPivot.rotation.x = -1.48 - recoilAmount;
          rightArmPivot.rotation.z = -0.04;
        } else {
          rightArmPivot.rotation.x *= 0.82;
          rightArmPivot.rotation.z = -0.08 - Math.sin(visual.animPhase) * 0.03;
        }
        if (blenderChar) {
          setRigRot("lLeg", 0);
          setRigRot("rLeg", 0);
          setRigRot("lArm", 0.03, 0, -0.06 - Math.sin(visual.animPhase) * 0.025);
          setRigRot("rArm", activeWeapon !== "none" ? 1.48 + recoilAmount : 0.03, 0, 0.06 + Math.sin(visual.animPhase) * 0.025);
          setRigRot("torso", Math.sin(visual.animPhase) * 0.02, 0, 0);
          setRigRot("head", 0, Math.sin(visual.animPhase * 0.6) * 0.06, 0);
          if (rig.pelvis) rig.pelvis.node.position.y = rig.pelvis.basePos.y;
        }
      }
    },
    dispose: () => {
      shadowDisc.dispose();
      root.dispose(false, true);
    },
  };

  return visual;
}
