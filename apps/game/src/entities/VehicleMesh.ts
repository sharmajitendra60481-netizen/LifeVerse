import {
  AbstractMesh,
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import type { VehicleKind } from "@lifeverse/shared-types";
import { spawnBlenderModel, type BlenderModelName } from "../graphics/ModelLoader";

export interface VehicleVisual {
  root: TransformNode;
  bodyTilt: TransformNode;
  wheels: TransformNode[];
  frontSteerPivots: TransformNode[];
  nitroFlames: Mesh[];
  brakeLights: Mesh[];
  seatAnchor: Vector3;
  isBike: boolean;
  updateVisual: (speed: number, steerAngle: number, boosting: boolean, dt: number) => void;
  dispose: () => void;
}

function makePaintMat(scene: Scene, name: string, hex: string, metallic = 0.84, roughness = 0.16): PBRMaterial {
  const mat = new PBRMaterial(name, scene);
  mat.albedoColor = Color3.FromHexString(hex);
  mat.metallic = metallic;
  mat.roughness = roughness;
  mat.clearCoat.isEnabled = true;
  mat.clearCoat.intensity = 1.0;
  mat.clearCoat.roughness = 0.05;
  return mat;
}

function makeCarbonMat(scene: Scene, name: string): PBRMaterial {
  const mat = new PBRMaterial(name, scene);
  mat.albedoColor = new Color3(0.06, 0.07, 0.09);
  mat.metallic = 0.45;
  mat.roughness = 0.32;
  mat.clearCoat.isEnabled = true;
  mat.clearCoat.intensity = 0.5;
  return mat;
}

function makeAlloyMat(scene: Scene, name: string): PBRMaterial {
  const mat = new PBRMaterial(name, scene);
  mat.albedoColor = new Color3(0.82, 0.86, 0.92);
  mat.metallic = 0.96;
  mat.roughness = 0.14;
  return mat;
}

function makeGlassMat(scene: Scene, name: string): PBRMaterial {
  const mat = new PBRMaterial(name, scene);
  mat.albedoColor = new Color3(0.03, 0.06, 0.12);
  mat.metallic = 0.92;
  mat.roughness = 0.04;
  mat.alpha = 0.84;
  mat.clearCoat.isEnabled = true;
  mat.clearCoat.intensity = 1.0;
  return mat;
}

function makeTireMat(scene: Scene, name: string): PBRMaterial {
  const mat = new PBRMaterial(name, scene);
  mat.albedoColor = new Color3(0.05, 0.06, 0.07);
  mat.metallic = 0.05;
  mat.roughness = 0.84;
  return mat;
}

function makeGlowMat(scene: Scene, name: string, hex: string, intensity = 2.0): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.emissiveColor = Color3.FromHexString(hex).scale(intensity);
  mat.diffuseColor = Color3.FromHexString(hex);
  mat.disableLighting = true;
  return mat;
}

/**
 * Generates a smooth, closed cross-section lofted vehicle body using CreateRibbon.
 * Each station specifies [z, halfWidthBottom, halfWidthMid, halfWidthTop, yBottom, yMid, yTop, crownLift].
 * This produces genuinely curved, aerodynamic wedge/fastback car silhouettes instead of boxes!
 */
interface BodyStation {
  z: number;
  wb: number;
  wm: number;
  wt: number;
  yb: number;
  ym: number;
  yt: number;
  crown?: number;
}

function buildLoftedCarShell(
  scene: Scene,
  name: string,
  stations: BodyStation[],
  material: PBRMaterial,
  parent: TransformNode
): Mesh {
  const paths: Vector3[][] = [];
  for (const s of stations) {
    const cr = s.crown ?? 0.06;
    // Smooth 13-point closed ring around cross-section (CW looking along +Z)
    const ring = [
      new Vector3(0, s.yb, s.z),
      new Vector3(s.wb * 0.68, s.yb, s.z),
      new Vector3(s.wb, s.yb + (s.ym - s.yb) * 0.25, s.z),
      new Vector3(s.wm, s.ym, s.z),
      new Vector3(s.wm * 0.94, s.ym + (s.yt - s.ym) * 0.55, s.z),
      new Vector3(s.wt, s.yt, s.z),
      new Vector3(0, s.yt + cr, s.z),
      new Vector3(-s.wt, s.yt, s.z),
      new Vector3(-s.wm * 0.94, s.ym + (s.yt - s.ym) * 0.55, s.z),
      new Vector3(-s.wm, s.ym, s.z),
      new Vector3(-s.wb, s.yb + (s.ym - s.yb) * 0.25, s.z),
      new Vector3(-s.wb * 0.68, s.yb, s.z),
      new Vector3(0, s.yb, s.z),
    ];
    paths.push(ring);
  }

  const mesh = MeshBuilder.CreateRibbon(
    name,
    {
      pathArray: paths,
      closeArray: false,
      closePath: false,
      sideOrientation: Mesh.DOUBLESIDE,
    },
    scene
  );
  mesh.forceSharedVertices();
  mesh.createNormals(false);
  mesh.material = material;
  mesh.parent = parent;
  return mesh;
}

/** Smooth end cap for front nose / rear diffuser using CreateDisc scaled smoothly. */
function buildCap(
  scene: Scene,
  name: string,
  z: number,
  yCenter: number,
  rx: number,
  ry: number,
  material: PBRMaterial,
  parent: TransformNode
): Mesh {
  const cap = MeshBuilder.CreateSphere(name, { diameter: 2, segments: 12 }, scene);
  cap.scaling.set(rx, ry, 0.14);
  cap.position.set(0, yCenter, z);
  cap.material = material;
  cap.parent = parent;
  return cap;
}

/** Builds a detailed realistic wheel: sculpted torus tire + deep dish alloy rim + 5 spokes + red brake caliper! */
function buildDetailedWheel(
  scene: Scene,
  name: string,
  x: number,
  y: number,
  z: number,
  radius: number,
  width: number,
  tireMat: PBRMaterial,
  alloyMat: PBRMaterial,
  caliperMat: PBRMaterial,
  neonMat: StandardMaterial,
  parent: TransformNode,
  steerable: boolean
): { pivot: TransformNode; spinNode: TransformNode } {
  const pivot = new TransformNode(`${name}_pivot`, scene);
  pivot.parent = parent;
  pivot.position.set(x, y, z);

  // Brake rotor & glowing sport caliper (fixed — does not spin!)
  const caliper = MeshBuilder.CreateBox(`${name}_caliper`, { width: width * 0.34, height: radius * 0.38, depth: radius * 0.24 }, scene);
  caliper.parent = pivot;
  caliper.position.set(x >= 0 ? width * 0.14 : -width * 0.14, 0.04, -radius * 0.38);
  caliper.material = caliperMat;

  const spinNode = new TransformNode(`${name}_spin`, scene);
  spinNode.parent = pivot;

  // Rounded realistic tire profile via CreateTorus
  const tubeThick = Math.min(width * 0.56, radius * 0.34);
  const tire = MeshBuilder.CreateTorus(
    `${name}_tire`,
    { diameter: (radius - tubeThick * 0.42) * 2, thickness: tubeThick, tessellation: 24 },
    scene
  );
  tire.parent = spinNode;
  tire.rotation.y = Math.PI / 2;
  tire.scaling.set(1.0, 1.0, Math.max(0.75, width / tubeThick));
  tire.material = tireMat;

  // Inner tire sidewall cylinder so no daylight leaks through rim center
  const sidewall = MeshBuilder.CreateCylinder(
    `${name}_barrel`,
    { diameter: radius * 1.46, height: width * 0.88, tessellation: 20 },
    scene
  );
  sidewall.parent = spinNode;
  sidewall.rotation.z = Math.PI / 2;
  sidewall.material = tireMat;

  // Outer metallic rim dish & neon accent lip
  const rimLip = MeshBuilder.CreateTorus(
    `${name}_rim_lip`,
    { diameter: radius * 1.38, thickness: 0.045, tessellation: 24 },
    scene
  );
  rimLip.parent = spinNode;
  rimLip.rotation.y = Math.PI / 2;
  rimLip.position.x = x >= 0 ? width * 0.36 : -width * 0.36;
  rimLip.material = alloyMat;

  const neonLip = MeshBuilder.CreateTorus(
    `${name}_neon`,
    { diameter: radius * 1.32, thickness: 0.022, tessellation: 24 },
    scene
  );
  neonLip.parent = spinNode;
  neonLip.rotation.y = Math.PI / 2;
  neonLip.position.x = x >= 0 ? width * 0.38 : -width * 0.38;
  neonLip.material = neonMat;

  // Central alloy hub cap
  const hub = MeshBuilder.CreateCylinder(`${name}_hub`, { diameter: radius * 0.34, height: width * 0.84, tessellation: 12 }, scene);
  hub.parent = spinNode;
  hub.rotation.z = Math.PI / 2;
  hub.material = alloyMat;

  // 5 sporty angled alloy spokes
  const sideX = x >= 0 ? width * 0.28 : -width * 0.28;
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const spoke = MeshBuilder.CreateBox(
      `${name}_sp_${i}`,
      { width: 0.04, height: radius * 0.62, depth: 0.055 },
      scene
    );
    spoke.parent = spinNode;
    spoke.position.set(sideX, Math.cos(angle) * radius * 0.35, Math.sin(angle) * radius * 0.35);
    spoke.rotation.x = -angle;
    spoke.material = alloyMat;
  }

  void steerable;
  return { pivot, spinNode };
}

export function createVehicleVisual(
  scene: Scene,
  id: string,
  kind: VehicleKind,
  colorHex: string
): VehicleVisual {
  const root = new TransformNode(`veh_${id}`, scene);
  const bodyTilt = new TransformNode(`veh_tilt_${id}`, scene);
  bodyTilt.parent = root;

  const paintMat = makePaintMat(scene, `vp_${id}`, colorHex);
  const carbonMat = makeCarbonMat(scene, `vc_${id}`);
  const alloyMat = makeAlloyMat(scene, `va_${id}`);
  const glassMat = makeGlassMat(scene, `vg_${id}`);
  const tireMat = makeTireMat(scene, `vt_${id}`);
  const caliperMat = makePaintMat(scene, `vcal_${id}`, "#EF4444", 0.5, 0.25);
  const headMat = makeGlowMat(scene, `vh_${id}`, "#F0F9FF", 2.3);
  const tailMat = makeGlowMat(scene, `vtl_${id}`, "#F43F5E", 2.1);
  const neonMat = makeGlowMat(scene, `vn_${id}`, kind === "hoverbike" ? "#22D3EE" : colorHex, 1.7);
  const flameMat = makeGlowMat(scene, `vf_${id}`, "#38BDF8", 2.5);

  const wheels: TransformNode[] = [];
  const frontSteerPivots: TransformNode[] = [];
  const nitroFlames: Mesh[] = [];
  const brakeLights: Mesh[] = [];
  const isBike = kind === "sportbike" || kind === "hoverbike";
  const isHeli = kind === "helicopter";
  const isBoat = kind === "boat";
  const isSuv = kind === "suv";
  const rotors: TransformNode[] = [];

  if (isBoat) {
    // Lightweight invisible fallback hull while Blender speedboat.glb streams in
    const tmpHull = MeshBuilder.CreateBox(`boat_fb_${id}`, { width: 2.2, height: 0.7, depth: 5.8 }, scene);
    tmpHull.parent = bodyTilt;
    tmpHull.position.y = 0.35;
    tmpHull.material = paintMat;
  } else if (isHeli) {
    // --- Sculpted Realistic SkyHawk Helicopter ---
    const fuselage = MeshBuilder.CreateSphere(`heli_fuse_${id}`, { diameter: 2.3, segments: 18 }, scene);
    fuselage.parent = bodyTilt;
    fuselage.scaling.set(0.95, 0.78, 1.85);
    fuselage.position.set(0, 1.48, 0.35);
    fuselage.material = paintMat;

    // Curved tinted glass cockpit canopy bubble
    const cockpit = MeshBuilder.CreateSphere(`heli_glass_${id}`, { diameter: 2.02, segments: 16, slice: 0.65 }, scene);
    cockpit.parent = bodyTilt;
    cockpit.scaling.set(0.92, 0.72, 1.15);
    cockpit.position.set(0, 1.56, 1.25);
    cockpit.rotation.x = Math.PI / 2 - 0.15;
    cockpit.material = glassMat;

    // Tapered tail boom
    const boom = MeshBuilder.CreateCylinder(`heli_boom_${id}`, { diameterTop: 0.26, diameterBottom: 0.68, height: 5.2, tessellation: 14 }, scene);
    boom.parent = bodyTilt;
    boom.rotation.x = Math.PI / 2;
    boom.position.set(0, 1.65, -3.1);
    boom.material = paintMat;

    // Vertical tail fin & horizontal stabilizer
    const fin = MeshBuilder.CreateBox(`heli_fin_${id}`, { width: 0.14, height: 1.45, depth: 0.95 }, scene);
    fin.parent = bodyTilt;
    fin.position.set(0, 2.25, -5.55);
    fin.rotation.x = -0.3;
    fin.material = paintMat;

    const stab = MeshBuilder.CreateBox(`heli_stab_${id}`, { width: 1.85, height: 0.08, depth: 0.45 }, scene);
    stab.parent = bodyTilt;
    stab.position.set(0, 1.72, -4.6);
    stab.material = carbonMat;

    // Twin turbine nacelles & exhausts
    for (const tx of [-0.55, 0.55]) {
      const pod = MeshBuilder.CreateCapsule(`heli_turb_${id}_${tx}`, { height: 1.8, radius: 0.34, tessellation: 12 }, scene);
      pod.parent = bodyTilt;
      pod.rotation.x = Math.PI / 2;
      pod.position.set(tx, 2.25, 0.15);
      pod.material = carbonMat;
    }

    // Metallic tubular landing skids & cross struts
    for (const sx of [-1.05, 1.05]) {
      const skid = MeshBuilder.CreateCylinder(`heli_skid_${id}_${sx}`, { diameter: 0.12, height: 3.8, tessellation: 10 }, scene);
      skid.parent = bodyTilt;
      skid.rotation.x = Math.PI / 2;
      skid.position.set(sx, 0.12, 0.35);
      skid.material = alloyMat;
      for (const sz of [-0.7, 1.1]) {
        const leg = MeshBuilder.CreateCylinder(`heli_leg_${id}_${sx}_${sz}`, { diameter: 0.09, height: 0.95, tessellation: 8 }, scene);
        leg.parent = bodyTilt;
        leg.position.set(sx * 0.8, 0.52, sz);
        leg.rotation.z = sx > 0 ? 0.36 : -0.36;
        leg.material = carbonMat;
      }
    }

    // Main overhead spinning 4-blade rotor
    const mainMast = MeshBuilder.CreateCylinder(`heli_mast_${id}`, { diameter: 0.22, height: 0.85, tessellation: 10 }, scene);
    mainMast.parent = bodyTilt;
    mainMast.position.set(0, 2.65, 0.25);
    mainMast.material = alloyMat;

    const mainHub = new TransformNode(`heli_mrotor_${id}`, scene);
    mainHub.parent = bodyTilt;
    mainHub.position.set(0, 3.05, 0.25);
    for (let i = 0; i < 4; i++) {
      const blade = MeshBuilder.CreateBox(`heli_mb_${id}_${i}`, { width: 0.26, height: 0.04, depth: 4.5 }, scene);
      blade.parent = mainHub;
      const a = (i / 4) * Math.PI * 2;
      blade.rotation.y = a;
      blade.position.set(Math.sin(a) * 2.15, 0, Math.cos(a) * 2.15);
      blade.material = carbonMat;
    }
    rotors.push(mainHub);

    // Tail rotor
    const tailHub = new TransformNode(`heli_trotor_${id}`, scene);
    tailHub.parent = bodyTilt;
    tailHub.position.set(0.2, 2.32, -5.75);
    for (let i = 0; i < 2; i++) {
      const tb = MeshBuilder.CreateBox(`heli_tb_${id}_${i}`, { width: 0.05, height: 1.45, depth: 0.14 }, scene);
      tb.parent = tailHub;
      tb.rotation.x = i === 0 ? 0 : Math.PI / 2;
      tb.material = alloyMat;
    }
    rotors.push(tailHub);

    // Nav lights & spotlight
    const redNav = MeshBuilder.CreateSphere(`heli_nr_${id}`, { diameter: 0.16, segments: 8 }, scene);
    redNav.parent = bodyTilt;
    redNav.position.set(-1.12, 1.35, 0.4);
    redNav.material = makeGlowMat(scene, `hnr_${id}`, "#EF4444", 2.4);

    const grnNav = MeshBuilder.CreateSphere(`heli_ng_${id}`, { diameter: 0.16, segments: 8 }, scene);
    grnNav.parent = bodyTilt;
    grnNav.position.set(1.12, 1.35, 0.4);
    grnNav.material = makeGlowMat(scene, `hng_${id}`, "#22C55E", 2.4);

    const spot = MeshBuilder.CreateSphere(`heli_sp_${id}`, { diameter: 0.28, segments: 8 }, scene);
    spot.parent = bodyTilt;
    spot.position.set(0, 0.96, 2.22);
    spot.material = headMat;
  } else if (isBike) {
    // --- Sculpted Aerodynamic Sportbike / Futuristic Moto ---
    const bikeStations: BodyStation[] = [
      { z: -1.16, wb: 0.08, wm: 0.14, wt: 0.06, yb: 0.86, ym: 0.94, yt: 1.0, crown: 0.02 },
      { z: -0.78, wb: 0.16, wm: 0.24, wt: 0.15, yb: 0.62, ym: 0.8, yt: 0.94, crown: 0.04 },
      { z: -0.22, wb: 0.18, wm: 0.23, wt: 0.16, yb: 0.44, ym: 0.68, yt: 0.8, crown: 0.03 },
      { z: 0.28, wb: 0.22, wm: 0.34, wt: 0.22, yb: 0.42, ym: 0.78, yt: 1.06, crown: 0.07 },
      { z: 0.78, wb: 0.19, wm: 0.3, wt: 0.18, yb: 0.48, ym: 0.78, yt: 0.98, crown: 0.05 },
      { z: 1.18, wb: 0.07, wm: 0.14, wt: 0.06, yb: 0.62, ym: 0.74, yt: 0.82, crown: 0.02 },
    ];
    buildLoftedCarShell(scene, `bike_shell_${id}`, bikeStations, paintMat, bodyTilt);

    // Lower carbon belly pan & engine block
    const belly = MeshBuilder.CreateCylinder(`bike_belly_${id}`, { diameter: 0.42, height: 0.98, tessellation: 14 }, scene);
    belly.parent = bodyTilt;
    belly.rotation.x = Math.PI / 2;
    belly.scaling.set(0.82, 1.0, 0.78);
    belly.position.set(0, 0.42, 0.05);
    belly.material = carbonMat;

    // Curved tinted aero windscreen
    const screen = MeshBuilder.CreateSphere(`bike_ws_${id}`, { diameter: 0.56, segments: 12, slice: 0.5 }, scene);
    screen.parent = bodyTilt;
    screen.scaling.set(0.68, 0.45, 0.95);
    screen.position.set(0, 0.98, 0.7);
    screen.rotation.x = -0.35;
    screen.material = glassMat;

    // Contoured leather saddle
    const seat = MeshBuilder.CreateSphere(`bike_seat_${id}`, { diameter: 0.5, segments: 10 }, scene);
    seat.parent = bodyTilt;
    seat.scaling.set(0.68, 0.18, 1.4);
    seat.position.set(0, 0.81, -0.32);
    seat.material = carbonMat;

    // Twin front inverted metallic forks connecting wheel axle to triple clamp
    for (const fx of [-0.14, 0.14]) {
      const fork = MeshBuilder.CreateCylinder(`bike_fork_${id}_${fx}`, { diameter: 0.055, height: 0.72, tessellation: 10 }, scene);
      fork.parent = bodyTilt;
      fork.position.set(fx, 0.68, 0.76);
      fork.rotation.x = 0.44;
      fork.material = alloyMat;
    }

    // Rear swingarm connecting rear wheel
    for (const sx of [-0.16, 0.16]) {
      const arm = MeshBuilder.CreateBox(`bike_sw_${id}_${sx}`, { width: 0.05, height: 0.11, depth: 0.76 }, scene);
      arm.parent = bodyTilt;
      arm.position.set(sx, 0.43, -0.58);
      arm.material = carbonMat;
    }

    // Curved handlebars & grips
    const bar = MeshBuilder.CreateTube(
      `bike_bar_${id}`,
      {
        path: [
          new Vector3(-0.44, 0.96, 0.42),
          new Vector3(-0.22, 1.01, 0.52),
          new Vector3(0.22, 1.01, 0.52),
          new Vector3(0.44, 0.96, 0.42),
        ],
        radius: 0.025,
        tessellation: 8,
      },
      scene
    );
    bar.parent = bodyTilt;
    bar.material = alloyMat;

    // Curved side mirrors
    for (const mx of [-0.36, 0.36]) {
      const mir = MeshBuilder.CreateSphere(`bm_${id}_${mx}`, { diameter: 0.12, segments: 8 }, scene);
      mir.parent = bodyTilt;
      mir.scaling.set(1.2, 0.55, 0.55);
      mir.position.set(mx, 1.06, 0.64);
      mir.material = carbonMat;
    }

    // LED headlight halo & crimson tail strip
    const hl = MeshBuilder.CreateTorus(`bhl_${id}`, { diameter: 0.24, thickness: 0.04, tessellation: 18 }, scene);
    hl.parent = bodyTilt;
    hl.position.set(0, 0.76, 1.18);
    hl.material = headMat;

    const tl = MeshBuilder.CreateBox(`btl_${id}`, { width: 0.24, height: 0.05, depth: 0.08 }, scene);
    tl.parent = bodyTilt;
    tl.position.set(0, 0.96, -1.16);
    tl.material = tailMat;
    brakeLights.push(tl);

    // Exhaust muffler & nitro flame
    const muff = MeshBuilder.CreateCylinder(`bmuff_${id}`, { diameter: 0.12, height: 0.62, tessellation: 12 }, scene);
    muff.parent = bodyTilt;
    muff.rotation.x = Math.PI / 2 - 0.16;
    muff.position.set(0.22, 0.46, -0.78);
    muff.material = alloyMat;

    const flame = MeshBuilder.CreateCylinder(`bflame_${id}`, { height: 1.05, diameterTop: 0.01, diameterBottom: 0.18, tessellation: 10 }, scene);
    flame.parent = bodyTilt;
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(0.22, 0.52, -1.52);
    flame.material = flameMat;
    flame.isVisible = false;
    nitroFlames.push(flame);

    const wf = buildDetailedWheel(scene, `bw_f_${id}`, 0, 0.41, 0.96, 0.41, 0.22, tireMat, alloyMat, caliperMat, neonMat, bodyTilt, true);
    const wr = buildDetailedWheel(scene, `bw_r_${id}`, 0, 0.43, -0.92, 0.43, 0.3, tireMat, alloyMat, caliperMat, neonMat, bodyTilt, false);
    frontSteerPivots.push(wf.pivot);
    wheels.push(wf.spinNode, wr.spinNode);
  } else {
    // --- Sculpted Aerodynamic Cars (Supercar / Muscle Fastback / Luxury SUV) ---
    const isSuv = kind === "suv";
    const isMuscle = kind === "muscle";

    const stations: BodyStation[] = isSuv
      ? [
          { z: -2.46, wb: 0.88, wm: 0.96, wt: 0.84, yb: 0.38, ym: 0.92, yt: 1.24, crown: 0.05 },
          { z: -2.15, wb: 1.06, wm: 1.14, wt: 0.96, yb: 0.34, ym: 1.06, yt: 1.32, crown: 0.06 },
          { z: -1.45, wb: 1.14, wm: 1.22, wt: 1.02, yb: 0.32, ym: 1.08, yt: 1.3, crown: 0.05 },
          { z: 0.0, wb: 1.12, wm: 1.2, wt: 1.02, yb: 0.32, ym: 1.08, yt: 1.26, crown: 0.05 },
          { z: 1.45, wb: 1.14, wm: 1.22, wt: 1.0, yb: 0.32, ym: 1.04, yt: 1.24, crown: 0.07 },
          { z: 2.25, wb: 1.02, wm: 1.1, wt: 0.92, yb: 0.34, ym: 0.92, yt: 1.1, crown: 0.06 },
          { z: 2.52, wb: 0.82, wm: 0.9, wt: 0.78, yb: 0.38, ym: 0.74, yt: 0.94, crown: 0.04 },
        ]
      : isMuscle
      ? [
          { z: -2.4, wb: 0.84, wm: 0.94, wt: 0.78, yb: 0.28, ym: 0.74, yt: 0.96, crown: 0.04 },
          { z: -2.02, wb: 1.04, wm: 1.12, wt: 0.92, yb: 0.24, ym: 0.82, yt: 1.02, crown: 0.05 },
          { z: -1.25, wb: 1.08, wm: 1.18, wt: 0.96, yb: 0.22, ym: 0.84, yt: 1.02, crown: 0.05 },
          { z: 0.05, wb: 1.02, wm: 1.08, wt: 0.9, yb: 0.22, ym: 0.8, yt: 0.96, crown: 0.04 },
          { z: 1.38, wb: 1.06, wm: 1.14, wt: 0.92, yb: 0.22, ym: 0.8, yt: 0.96, crown: 0.08 },
          { z: 2.15, wb: 0.96, wm: 1.04, wt: 0.84, yb: 0.24, ym: 0.68, yt: 0.82, crown: 0.06 },
          { z: 2.42, wb: 0.76, wm: 0.84, wt: 0.7, yb: 0.26, ym: 0.56, yt: 0.68, crown: 0.03 },
        ]
      : [
          // Sleek Lamborghini / McLaren wedge supercar!
          { z: -2.38, wb: 0.86, wm: 0.96, wt: 0.78, yb: 0.24, ym: 0.66, yt: 0.86, crown: 0.03 },
          { z: -1.85, wb: 1.08, wm: 1.16, wt: 0.94, yb: 0.2, ym: 0.76, yt: 0.94, crown: 0.04 },
          { z: -1.15, wb: 1.12, wm: 1.2, wt: 0.96, yb: 0.18, ym: 0.78, yt: 0.92, crown: 0.03 },
          { z: 0.05, wb: 1.04, wm: 1.06, wt: 0.86, yb: 0.18, ym: 0.7, yt: 0.82, crown: 0.02 },
          { z: 1.32, wb: 1.08, wm: 1.16, wt: 0.92, yb: 0.18, ym: 0.66, yt: 0.78, crown: 0.04 },
          { z: 2.08, wb: 0.92, wm: 1.0, wt: 0.78, yb: 0.2, ym: 0.48, yt: 0.58, crown: 0.03 },
          { z: 2.42, wb: 0.68, wm: 0.76, wt: 0.62, yb: 0.22, ym: 0.36, yt: 0.42, crown: 0.02 },
        ];

    buildLoftedCarShell(scene, `car_shell_${id}`, stations, paintMat, bodyTilt);
    buildCap(scene, `car_cap_f_${id}`, isSuv ? 2.5 : 2.38, isSuv ? 0.68 : 0.4, 0.78, isSuv ? 0.3 : 0.18, carbonMat, bodyTilt);
    buildCap(scene, `car_cap_r_${id}`, isSuv ? -2.44 : -2.35, isSuv ? 0.8 : 0.54, 0.86, isSuv ? 0.4 : 0.26, carbonMat, bodyTilt);

    // Sculpted fastback glass greenhouse canopy (smooth curved lofted glass dome!)
    const cabStations: BodyStation[] = isSuv
      ? [
          { z: -2.02, wb: 0.9, wm: 0.92, wt: 0.76, yb: 1.2, ym: 1.62, yt: 1.9, crown: 0.06 },
          { z: -0.95, wb: 0.95, wm: 0.96, wt: 0.78, yb: 1.22, ym: 1.64, yt: 1.94, crown: 0.07 },
          { z: 0.35, wb: 0.94, wm: 0.95, wt: 0.77, yb: 1.2, ym: 1.62, yt: 1.92, crown: 0.06 },
          { z: 1.28, wb: 0.88, wm: 0.88, wt: 0.72, yb: 1.18, ym: 1.38, yt: 1.48, crown: 0.03 },
        ]
      : [
          { z: -1.68, wb: 0.74, wm: 0.72, wt: 0.58, yb: 0.88, ym: 0.98, yt: 1.04, crown: 0.03 },
          { z: -0.82, wb: 0.84, wm: 0.82, wt: 0.64, yb: 0.88, ym: 1.16, yt: 1.31, crown: 0.06 },
          { z: 0.12, wb: 0.84, wm: 0.82, wt: 0.64, yb: 0.82, ym: 1.14, yt: 1.3, crown: 0.06 },
          { z: 0.92, wb: 0.76, wm: 0.74, wt: 0.6, yb: 0.74, ym: 0.92, yt: 0.98, crown: 0.03 },
          { z: 1.34, wb: 0.72, wm: 0.68, wt: 0.54, yb: 0.72, ym: 0.78, yt: 0.82, crown: 0.02 },
        ];
    buildLoftedCarShell(scene, `car_glass_${id}`, cabStations, glassMat, bodyTilt);

    // Painted curved roof arch cap above greenhouse
    const roofPlate = MeshBuilder.CreateSphere(`car_roof_${id}`, { diameter: 1.4, segments: 12 }, scene);
    roofPlate.parent = bodyTilt;
    roofPlate.scaling.set(isSuv ? 1.06 : 0.88, 0.1, isSuv ? 1.8 : 0.85);
    roofPlate.position.set(0, isSuv ? 1.94 : 1.34, isSuv ? -0.45 : -0.35);
    roofPlate.material = paintMat;

    // Carbon front splitter & rear diffuser
    const splitter = MeshBuilder.CreateSphere(`car_split_${id}`, { diameter: 2, segments: 10 }, scene);
    splitter.parent = bodyTilt;
    splitter.scaling.set(isSuv ? 0.96 : 0.98, 0.06, 0.25);
    splitter.position.set(0, isSuv ? 0.34 : 0.21, isSuv ? 2.42 : 2.34);
    splitter.material = carbonMat;

    // Side mirrors on sculpted stalks
    for (const mx of [-1, 1]) {
      const mXPos = mx * (isSuv ? 1.24 : 1.12);
      const mY = isSuv ? 1.26 : 0.9;
      const stalk = MeshBuilder.CreateBox(`ms_${id}_${mx}`, { width: 0.22, height: 0.05, depth: 0.08 }, scene);
      stalk.parent = bodyTilt;
      stalk.position.set(mXPos - mx * 0.1, mY, 0.62);
      stalk.material = carbonMat;
      const housing = MeshBuilder.CreateSphere(`mh_${id}_${mx}`, { diameter: 0.2, segments: 10 }, scene);
      housing.parent = bodyTilt;
      housing.scaling.set(1.15, 0.52, 0.72);
      housing.position.set(mXPos, mY + 0.03, 0.62);
      housing.material = paintMat;
    }

    // Swept aerodynamic GT Wing (supercar & muscle)
    if (!isSuv) {
      const wing = MeshBuilder.CreateSphere(`car_wing_${id}`, { diameter: 1, segments: 12 }, scene);
      wing.parent = bodyTilt;
      wing.scaling.set(2.02, 0.07, 0.42);
      wing.position.set(0, isMuscle ? 1.18 : 1.16, -2.14);
      wing.material = carbonMat;
      for (const sx of [-0.62, 0.62]) {
        const strut = MeshBuilder.CreateBox(`car_ws_${id}_${sx}`, { width: 0.06, height: 0.34, depth: 0.24 }, scene);
        strut.parent = bodyTilt;
        strut.position.set(sx, 1.0, -2.12);
        strut.rotation.x = 0.24;
        strut.material = carbonMat;
      }
    }

    // Subtle neon underglow blade
    const ug = MeshBuilder.CreateBox(`car_ug_${id}`, { width: 1.48, height: 0.03, depth: 2.9 }, scene);
    ug.parent = bodyTilt;
    ug.position.set(0, isSuv ? 0.31 : 0.17, 0);
    ug.material = neonMat;

    // Sleek wrap-around LED headlights
    for (const hx of [-0.66, 0.66]) {
      const hl = MeshBuilder.CreateBox(`chl_${id}_${hx}`, { width: 0.48, height: 0.085, depth: 0.12 }, scene);
      hl.parent = bodyTilt;
      hl.position.set(hx, isSuv ? 0.9 : 0.49, isSuv ? 2.48 : 2.28);
      hl.rotation.y = hx > 0 ? 0.22 : -0.22;
      hl.material = headMat;
    }

    // Continuous laser-blade LED taillight bar
    const tailBar = MeshBuilder.CreateBox(`ctl_${id}`, { width: isSuv ? 1.76 : 1.82, height: 0.085, depth: 0.08 }, scene);
    tailBar.parent = bodyTilt;
    tailBar.position.set(0, isSuv ? 1.04 : 0.72, isSuv ? -2.44 : -2.35);
    tailBar.material = tailMat;
    brakeLights.push(tailBar);

    // Quad chrome exhaust tips + twin nitro flames
    for (const ex of [-0.56, -0.34, 0.34, 0.56]) {
      const pipe = MeshBuilder.CreateCylinder(`cex_${id}_${ex}`, { diameter: 0.12, height: 0.24, tessellation: 12 }, scene);
      pipe.parent = bodyTilt;
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(ex, isSuv ? 0.42 : 0.3, isSuv ? -2.45 : -2.36);
      pipe.material = alloyMat;
    }
    for (const fx of [-0.46, 0.46]) {
      const flame = MeshBuilder.CreateCylinder(`cflame_${id}_${fx}`, { height: 1.55, diameterTop: 0.02, diameterBottom: 0.26, tessellation: 10 }, scene);
      flame.parent = bodyTilt;
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(fx, isSuv ? 0.42 : 0.3, isSuv ? -3.15 : -3.08);
      flame.material = flameMat;
      flame.isVisible = false;
      nitroFlames.push(flame);
    }

    // Detailed multi-spoke wheels tucked cleanly into the flared arches
    const wR = isSuv ? 0.47 : 0.4;
    const wX = isSuv ? 1.08 : 1.06;
    const wZf = isSuv ? 1.58 : 1.48;
    const wZr = isSuv ? -1.56 : -1.46;
    const wfl = buildDetailedWheel(scene, `cw_fl_${id}`, wX, wR, wZf, wR, 0.32, tireMat, alloyMat, caliperMat, neonMat, root, true);
    const wfr = buildDetailedWheel(scene, `cw_fr_${id}`, -wX, wR, wZf, wR, 0.32, tireMat, alloyMat, caliperMat, neonMat, root, true);
    const wrl = buildDetailedWheel(scene, `cw_rl_${id}`, wX, wR, wZr, wR, 0.36, tireMat, alloyMat, caliperMat, neonMat, root, false);
    const wrr = buildDetailedWheel(scene, `cw_rr_${id}`, -wX, wR, wZr, wR, 0.36, tireMat, alloyMat, caliperMat, neonMat, root, false);
    frontSteerPivots.push(wfl.pivot, wfr.pivot);
    wheels.push(wfl.spinNode, wfr.spinNode, wrl.spinNode, wrr.spinNode);
  }

  // Upgrade seamlessly to the sculpted Blender 5.3 GLB model when loaded!
  const glbName: BlenderModelName =
    isHeli
      ? "helicopter"
      : isBoat
      ? "speedboat"
      : isBike
      ? "sportbike"
      : isSuv
      ? "suv"
      : "supercar";

  let blenderRoot: TransformNode | null = null;
  let blenderRotorPivot: TransformNode | null = null;
  let blenderWheelMeshes: AbstractMesh[] = [];
  const fallbackChildren = bodyTilt.getChildren().slice();
  const fallbackWheelPivots = root.getChildren().filter((c) => c !== bodyTilt);

  void spawnBlenderModel(scene, glbName, `bveh_${id}`, {
    parent: bodyTilt,
    paintHex: colorHex,
    rotateY: Math.PI, // align Blender +Y forward with Babylon +Z forward
  }).then((node) => {
    if (!node || root.isDisposed()) return;
    blenderRoot = node;
    // Hide primitive fallback meshes so the crisp Blender GLB takes center stage!
    for (const fc of fallbackChildren) fc.setEnabled(false);
    for (const wp of fallbackWheelPivots) wp.setEnabled(false);
    if (isHeli) {
      const rotorMeshes = node.getChildMeshes().filter((m) => /MainRotor/i.test(m.name));
      if (rotorMeshes.length > 0) {
        root.computeWorldMatrix(true);
        bodyTilt.computeWorldMatrix(true);
        node.computeWorldMatrix(true);
        // Compute exact mast center in bodyTilt local space from RotorMast or blade bounding centers
        const mast = node.getChildMeshes().find((m) => /RotorMast/i.test(m.name));
        let localCenter = new Vector3(0, 3.08, 0.25);
        const invBody = bodyTilt.getWorldMatrix().clone().invert();
        if (mast) {
          mast.computeWorldMatrix(true);
          const mastWorld = mast.getBoundingInfo().boundingBox.centerWorld;
          localCenter = Vector3.TransformCoordinates(mastWorld, invBody);
          localCenter.y = 3.08;
        } else {
          const avg = Vector3.Zero();
          for (const rm of rotorMeshes) {
            rm.computeWorldMatrix(true);
            avg.addInPlace(rm.getBoundingInfo().boundingBox.centerWorld);
          }
          avg.scaleInPlace(1 / rotorMeshes.length);
          localCenter = Vector3.TransformCoordinates(avg, invBody);
        }
        const pivot = new TransformNode(`brotor_pivot_${id}`, scene);
        pivot.parent = bodyTilt;
        pivot.position.copyFrom(localCenter);
        pivot.computeWorldMatrix(true);
        for (const rm of rotorMeshes) {
          rm.computeWorldMatrix(true);
          rm.setParent(pivot);
        }
        blenderRotorPivot = pivot;
      }
    } else {
      blenderWheelMeshes = node.getChildMeshes().filter((m) => /_tire|_rim|_sp|_hub/i.test(m.name));
    }
  });

  return {
    root,
    bodyTilt,
    wheels,
    frontSteerPivots,
    nitroFlames,
    brakeLights,
    seatAnchor: isBike
      ? new Vector3(0, 0.78, -0.26)
      : isHeli
      ? new Vector3(-0.32, 0.92, 0.72)
      : isBoat
      ? new Vector3(-0.42, 0.95, 0.16)
      : isSuv
      ? new Vector3(-0.42, 0.88, -0.05)
      : new Vector3(-0.38, 0.56, -0.08),
    isBike,
    updateVisual: (speed, steerAngle, boosting, dt) => {
      if (isBoat) {
        const tNow = performance.now() * 0.001;
        // Authentic wave bobbing + bow-up planing pitch + banking turn roll!
        const bowLift = -Math.min(0.16, Math.abs(speed) * 0.0045 + (boosting ? 0.04 : 0));
        const turnBank = -steerAngle * Math.min(1, Math.abs(speed) / 14) * 0.22;
        bodyTilt.position.y = Math.sin(tNow * 2.1 + root.position.x * 0.1) * 0.11;
        bodyTilt.rotation.x += (bowLift - bodyTilt.rotation.x) * Math.min(1, dt * 6);
        bodyTilt.rotation.z += (turnBank + Math.sin(tNow * 1.4) * 0.03 - bodyTilt.rotation.z) * Math.min(1, dt * 7);
        return;
      }
      if (isHeli) {
        const spin = (root.position.y > 0.3 || Math.abs(speed) > 0.5 ? 24 : 5.5) * dt;
        if (rotors[0]) rotors[0].rotation.y += spin;
        if (rotors[1]) rotors[1].rotation.x += spin * 1.4;
        if (blenderRotorPivot) {
          blenderRotorPivot.rotation.y += spin;
        }
        const targetPitch = Math.max(-0.22, Math.min(0.22, speed * 0.006));
        const targetRoll = -steerAngle * 0.35;
        bodyTilt.rotation.x += (targetPitch - bodyTilt.rotation.x) * Math.min(1, dt * 6);
        bodyTilt.rotation.z += (targetRoll - bodyTilt.rotation.z) * Math.min(1, dt * 6);
        return;
      }
      const spinDelta = (speed / (isBike ? 0.42 : 0.4)) * dt;
      if (!blenderRoot) {
        for (const w of wheels) w.rotation.x += spinDelta;
        for (const p of frontSteerPivots) p.rotation.y = steerAngle;
      } else if (blenderWheelMeshes.length > 0 && Math.abs(speed) > 0.1) {
        // Subtle live tire-motion shimmer on Blender GLB vehicle while moving
        bodyTilt.position.y = Math.sin(performance.now() * 0.04) * Math.min(0.015, Math.abs(speed) * 0.0005);
      }

      if (isBike) {
        const targetLean = -steerAngle * Math.min(1, Math.abs(speed) / 14) * 0.45;
        bodyTilt.rotation.z += (targetLean - bodyTilt.rotation.z) * Math.min(1, dt * 10);
      } else {
        const targetRoll = -steerAngle * Math.min(1, Math.abs(speed) / 18) * 0.075;
        bodyTilt.rotation.z += (targetRoll - bodyTilt.rotation.z) * Math.min(1, dt * 9);
        const targetPitch = boosting ? -0.045 : 0;
        bodyTilt.rotation.x += (targetPitch - bodyTilt.rotation.x) * Math.min(1, dt * 8);
      }
      for (const f of nitroFlames) {
        f.isVisible = boosting;
        if (boosting) f.scaling.set(1, 0.8 + Math.random() * 0.55, 1);
      }
    },
    dispose: () => root.dispose(false, true),
  };
}
