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
import { DRONE_ARENA_CENTER } from "@lifeverse/game-config";
import type { MinimapBlip } from "@lifeverse/shared-types";
import { createVehicleVisual, type VehicleVisual } from "../entities/VehicleMesh";

export interface DroneTarget {
  id: string;
  mesh: TransformNode;
  hitMesh: Mesh;
  ring: Mesh;
  rotors: Mesh[];
  coreMat: StandardMaterial;
  hpBar: Mesh;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnAt: number;
  home: Vector3;
  orbitRadius: number;
  orbitSpeed: number;
  phase: number;
  flashUntil: number;
  accentHex: string;
}

interface NpcPedestrian {
  root: TransformNode;
  leftLeg: TransformNode;
  rightLeg: TransformNode;
  leftArm: TransformNode;
  rightArm: TransformNode;
  waypoints: Vector3[];
  currentIdx: number;
  speed: number;
  phase: number;
  color: string;
}

interface TrafficCar {
  visual: VehicleVisual;
  waypoints: Vector3[];
  currentIdx: number;
  speed: number;
  x: number;
  z: number;
  rotY: number;
}

const NPC_COLORS = ["#F472B6", "#60A5FA", "#34D399", "#FBBF24", "#A78BFA", "#FB7185", "#22D3EE", "#F97316"];
const NPC_SKIN = ["#F2C49B", "#D9A077", "#8D5524", "#F7D9C4", "#C68642"];
const NPC_HAIR = ["#181526", "#4A2C2A", "#D4A373", "#27272A", "#7C2D12"];
const TRAFFIC_COLORS = ["#E2E8F0", "#3B82F6", "#EF4444", "#10B981", "#8B5CF6", "#F59E0B"];

export class WorldPopulation {
  private npcs: NpcPedestrian[] = [];
  private traffic: TrafficCar[] = [];
  readonly drones: DroneTarget[] = [];

  constructor(scene: Scene) {
    this.spawnNpcs(scene);
    this.spawnTraffic(scene);
    this.spawnDrones(scene);
  }

  private spawnNpcs(scene: Scene): void {
    const routes: Vector3[][] = [
      [new Vector3(-14, 0, -14), new Vector3(14, 0, -14), new Vector3(14, 0, 14), new Vector3(-14, 0, 14)],
      [new Vector3(15, 0, -12), new Vector3(-15, 0, -12), new Vector3(-15, 0, 12), new Vector3(15, 0, 12)],
      [new Vector3(-48, 0, 17), new Vector3(48, 0, 17)],
      [new Vector3(46, 0, 34), new Vector3(-46, 0, 34)],
      [new Vector3(-24, 0, 10), new Vector3(-44, 0, 10), new Vector3(-44, 0, -24), new Vector3(-24, 0, -24)],
      [new Vector3(22, 0, 12), new Vector3(22, 0, -24), new Vector3(46, 0, -24), new Vector3(46, 0, 12)],
      [new Vector3(-52, 0, 70), new Vector3(52, 0, 70)],
    ];

    const pantsMat = new PBRMaterial("npc_pants", scene);
    pantsMat.albedoColor = Color3.FromHexString("#1F2937");
    pantsMat.roughness = 0.68;
    pantsMat.metallic = 0.08;

    const shoeMat = new PBRMaterial("npc_shoe", scene);
    shoeMat.albedoColor = Color3.FromHexString("#E2E8F0");
    shoeMat.roughness = 0.35;
    shoeMat.metallic = 0.12;

    const torsoProfile = [
      new Vector3(0.0, -0.2, 0),
      new Vector3(0.18, -0.18, 0),
      new Vector3(0.19, -0.04, 0),
      new Vector3(0.17, 0.08, 0),
      new Vector3(0.23, 0.25, 0),
      new Vector3(0.23, 0.36, 0),
      new Vector3(0.12, 0.41, 0),
    ];

    let count = 0;
    routes.forEach((route, rIdx) => {
      const perRoute = rIdx < 2 ? 3 : 2;
      for (let i = 0; i < perRoute; i++) {
        const color = NPC_COLORS[count % NPC_COLORS.length];
        const root = new TransformNode(`npc_${count}`, scene);
        const start = route[i % route.length];
        root.position.set(start.x + (i - 1) * 1.1, 0, start.z);

        const bodyMat = new PBRMaterial(`npc_bm_${count}`, scene);
        bodyMat.albedoColor = Color3.FromHexString(color);
        bodyMat.roughness = 0.42;
        bodyMat.metallic = 0.18;

        const skinMat = new PBRMaterial(`npc_sk_${count}`, scene);
        skinMat.albedoColor = Color3.FromHexString(NPC_SKIN[count % NPC_SKIN.length]);
        skinMat.roughness = 0.58;
        skinMat.metallic = 0;

        const hairMat = new PBRMaterial(`npc_hr_${count}`, scene);
        hairMat.albedoColor = Color3.FromHexString(NPC_HAIR[count % NPC_HAIR.length]);
        hairMat.roughness = 0.48;
        hairMat.metallic = 0.1;

        // Sculpted athletic lathe torso
        const torso = MeshBuilder.CreateLathe(`npc_t_${count}`, { shape: torsoProfile, tessellation: 14, sideOrientation: Mesh.DOUBLESIDE }, scene);
        torso.parent = root;
        torso.position.y = 0.94;
        torso.scaling.set(1.0, 1.0, 0.7);
        torso.material = bodyMat;

        const hips = MeshBuilder.CreateSphere(`npc_hp_${count}`, { diameter: 0.36, segments: 10 }, scene);
        hips.parent = root;
        hips.position.y = 0.78;
        hips.scaling.set(1.04, 0.52, 0.72);
        hips.material = pantsMat;

        // Neck, head & layered hair
        const neck = MeshBuilder.CreateCylinder(`npc_nk_${count}`, { height: 0.1, diameter: 0.12, tessellation: 8 }, scene);
        neck.parent = root;
        neck.position.y = 1.38;
        neck.material = skinMat;

        const head = MeshBuilder.CreateSphere(`npc_h_${count}`, { diameter: 0.37, segments: 14 }, scene);
        head.parent = root;
        head.position.y = 1.56;
        head.scaling.set(0.94, 1.06, 0.96);
        head.material = skinMat;

        const hair = MeshBuilder.CreateSphere(`npc_hc_${count}`, { diameter: 0.4, segments: 12, slice: 0.56 }, scene);
        hair.parent = root;
        hair.position.set(0, 1.6, -0.02);
        hair.rotation.x = -0.22;
        hair.material = hairMat;

        // Sculpted capsule limbs + rounded shoes
        const leftLeg = new TransformNode(`npc_ll_${count}`, scene);
        leftLeg.parent = root;
        leftLeg.position.set(-0.12, 0.72, 0);
        const llm = MeshBuilder.CreateCapsule(`npc_llm_${count}`, { height: 0.64, radius: 0.088, tessellation: 10 }, scene);
        llm.parent = leftLeg;
        llm.position.y = -0.32;
        llm.material = pantsMat;
        const lsh = MeshBuilder.CreateSphere(`npc_lsh_${count}`, { diameter: 0.2, segments: 8 }, scene);
        lsh.parent = leftLeg;
        lsh.position.set(0, -0.66, 0.05);
        lsh.scaling.set(0.84, 0.46, 1.36);
        lsh.material = shoeMat;

        const rightLeg = new TransformNode(`npc_rl_${count}`, scene);
        rightLeg.parent = root;
        rightLeg.position.set(0.12, 0.72, 0);
        const rlm = MeshBuilder.CreateCapsule(`npc_rlm_${count}`, { height: 0.64, radius: 0.088, tessellation: 10 }, scene);
        rlm.parent = rightLeg;
        rlm.position.y = -0.32;
        rlm.material = pantsMat;
        const rsh = MeshBuilder.CreateSphere(`npc_rsh_${count}`, { diameter: 0.2, segments: 8 }, scene);
        rsh.parent = rightLeg;
        rsh.position.set(0, -0.66, 0.05);
        rsh.scaling.set(0.84, 0.46, 1.36);
        rsh.material = shoeMat;

        const leftArm = new TransformNode(`npc_la_${count}`, scene);
        leftArm.parent = root;
        leftArm.position.set(-0.27, 1.24, 0);
        const lam = MeshBuilder.CreateCapsule(`npc_lam_${count}`, { height: 0.52, radius: 0.068, tessellation: 10 }, scene);
        lam.parent = leftArm;
        lam.position.y = -0.24;
        lam.material = bodyMat;
        const lhd = MeshBuilder.CreateSphere(`npc_lhd_${count}`, { diameter: 0.12, segments: 8 }, scene);
        lhd.parent = leftArm;
        lhd.position.y = -0.49;
        lhd.material = skinMat;

        const rightArm = new TransformNode(`npc_ra_${count}`, scene);
        rightArm.parent = root;
        rightArm.position.set(0.27, 1.24, 0);
        const ram = MeshBuilder.CreateCapsule(`npc_ram_${count}`, { height: 0.52, radius: 0.068, tessellation: 10 }, scene);
        ram.parent = rightArm;
        ram.position.y = -0.24;
        ram.material = bodyMat;
        const rhd = MeshBuilder.CreateSphere(`npc_rhd_${count}`, { diameter: 0.12, segments: 8 }, scene);
        rhd.parent = rightArm;
        rhd.position.y = -0.49;
        rhd.material = skinMat;

        this.npcs.push({
          root,
          leftLeg,
          rightLeg,
          leftArm,
          rightArm,
          waypoints: route,
          currentIdx: (i + 1) % route.length,
          speed: 1.9 + (count % 4) * 0.45,
          phase: count * 1.1,
          color,
        });
        count += 1;
      }
    });
  }

  private spawnTraffic(scene: Scene): void {
    const outerCW: Vector3[] = [
      new Vector3(54, 0, -54),
      new Vector3(54, 0, 58),
      new Vector3(-54, 0, 58),
      new Vector3(-54, 0, -54),
    ];
    const outerCCW: Vector3[] = [
      new Vector3(-62, 0, -62),
      new Vector3(-62, 0, 66),
      new Vector3(62, 0, 66),
      new Vector3(62, 0, -62),
    ];

    for (let i = 0; i < 6; i++) {
      const loop = i % 2 === 0 ? outerCW : outerCCW;
      const startIdx = i % loop.length;
      const p = loop[startIdx];
      const next = loop[(startIdx + 1) % loop.length];
      const rotY = Math.atan2(next.x - p.x, next.z - p.z);
      const kind = i % 3 === 0 ? "suv" : i % 3 === 1 ? "muscle" : "supercar";
      const visual = createVehicleVisual(scene, `traffic_${i}`, kind, TRAFFIC_COLORS[i % TRAFFIC_COLORS.length]);
      visual.root.position.set(p.x, 0, p.z);
      visual.root.rotation.y = rotY;

      this.traffic.push({
        visual,
        waypoints: loop,
        currentIdx: (startIdx + 1) % loop.length,
        speed: 10 + (i % 3) * 2.5,
        x: p.x,
        z: p.z,
        rotY,
      });
    }
  }

  private spawnDrones(scene: Scene): void {
    const configs: Array<{ pos: Vector3; r: number; speed: number; color: string }> = [
      { pos: new Vector3(DRONE_ARENA_CENTER.x, 3.2, DRONE_ARENA_CENTER.z), r: 10, speed: 0.75, color: "#F43F5E" },
      { pos: new Vector3(DRONE_ARENA_CENTER.x + 8, 4.4, DRONE_ARENA_CENTER.z - 8), r: 7, speed: 0.9, color: "#E879F9" },
      { pos: new Vector3(DRONE_ARENA_CENTER.x - 10, 3.6, DRONE_ARENA_CENTER.z + 6), r: 9, speed: 0.65, color: "#22D3EE" },
      { pos: new Vector3(DRONE_ARENA_CENTER.x, 5.2, DRONE_ARENA_CENTER.z + 12), r: 8, speed: 1.0, color: "#FBBF24" },
      { pos: new Vector3(0, 5.2, 25.5), r: 12, speed: 0.5, color: "#F43F5E" },
      { pos: new Vector3(28, 4.8, 16), r: 7, speed: 0.7, color: "#E879F9" },
      { pos: new Vector3(-28, 4.6, 16), r: 8, speed: 0.68, color: "#22D3EE" },
      { pos: new Vector3(0, 6.2, -14), r: 10, speed: 0.6, color: "#FBBF24" },
    ];

    const armorMat = new PBRMaterial("drone_armor", scene);
    armorMat.albedoColor = Color3.FromHexString("#111827");
    armorMat.metallic = 0.9;
    armorMat.roughness = 0.2;
    armorMat.clearCoat.isEnabled = true;

    const strutMat = new PBRMaterial("drone_strut", scene);
    strutMat.albedoColor = Color3.FromHexString("#475569");
    strutMat.metallic = 0.85;
    strutMat.roughness = 0.28;

    configs.forEach((cfg, idx) => {
      const id = `drone_${idx}`;
      const mesh = new TransformNode(id, scene);
      mesh.position.copyFrom(cfg.pos);

      // Sculpted armored fuselage hull
      const shell = MeshBuilder.CreateSphere(`${id}_shell`, { diameter: 1.45, segments: 18 }, scene);
      shell.parent = mesh;
      shell.scaling.set(1.12, 0.72, 1.26);
      shell.material = armorMat;
      shell.metadata = { targetKind: "drone", targetId: id };

      // Glowing sensor eye lens & metallic bezel
      const coreMat = new StandardMaterial(`${id}_core_mat`, scene);
      coreMat.emissiveColor = Color3.FromHexString(cfg.color).scale(2.0);
      coreMat.disableLighting = true;

      const bezel = MeshBuilder.CreateTorus(`${id}_bz`, { diameter: 0.72, thickness: 0.08, tessellation: 18 }, scene);
      bezel.parent = mesh;
      bezel.position.set(0, 0, 0.76);
      bezel.rotation.x = Math.PI / 2;
      bezel.material = strutMat;

      const eye = MeshBuilder.CreateSphere(`${id}_eye`, { diameter: 0.56, segments: 12 }, scene);
      eye.parent = mesh;
      eye.position.set(0, 0, 0.72);
      eye.material = coreMat;
      eye.metadata = { targetKind: "drone", targetId: id };

      // 4 angled quad-rotor thruster arms + spinning glowing ducts!
      const rotors: Mesh[] = [];
      for (const [rx, rz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const arm = MeshBuilder.CreateCylinder(`${id}_arm_${rx}_${rz}`, { diameter: 0.1, height: 1.35, tessellation: 8 }, scene);
        arm.parent = mesh;
        arm.rotation.z = Math.PI / 2;
        arm.rotation.y = Math.atan2(rz, rx);
        arm.position.set(rx * 0.62, 0.12, rz * 0.62);
        arm.material = strutMat;

        const shroud = MeshBuilder.CreateTorus(`${id}_sh_${rx}_${rz}`, { diameter: 0.74, thickness: 0.075, tessellation: 18 }, scene);
        shroud.parent = mesh;
        shroud.position.set(rx * 1.02, 0.18, rz * 1.02);
        shroud.material = coreMat;
        shroud.metadata = { targetKind: "drone", targetId: id };

        const blade = MeshBuilder.CreateBox(`${id}_bl_${rx}_${rz}`, { width: 0.64, height: 0.025, depth: 0.09 }, scene);
        blade.parent = mesh;
        blade.position.set(rx * 1.02, 0.18, rz * 1.02);
        blade.material = strutMat;
        rotors.push(blade);
      }

      // Outer gyroscopic halo ring
      const ring = MeshBuilder.CreateTorus(`${id}_ring`, { diameter: 2.35, thickness: 0.07, tessellation: 28 }, scene);
      ring.parent = mesh;
      ring.material = coreMat;
      ring.metadata = { targetKind: "drone", targetId: id };

      // Floating HP bar
      const hpBar = MeshBuilder.CreateBox(`${id}_hp`, { width: 1.8, height: 0.14, depth: 0.08 }, scene);
      hpBar.parent = mesh;
      hpBar.position.y = 1.55;
      hpBar.billboardMode = Mesh.BILLBOARDMODE_ALL;
      const hpMat = new StandardMaterial(`${id}_hp_mat`, scene);
      hpMat.emissiveColor = Color3.FromHexString("#34D399").scale(1.25);
      hpMat.disableLighting = true;
      hpBar.material = hpMat;

      this.drones.push({
        id,
        mesh,
        hitMesh: shell,
        ring,
        rotors,
        coreMat,
        hpBar,
        hp: 100,
        maxHp: 100,
        alive: true,
        respawnAt: 0,
        home: cfg.pos,
        orbitRadius: cfg.r,
        orbitSpeed: cfg.speed,
        phase: idx * 1.3,
        flashUntil: 0,
        accentHex: cfg.color,
      });
    });
  }

  hitDrone(id: string, damage: number): { killed: boolean; pos: Vector3 | null } {
    const d = this.drones.find((x) => x.id === id);
    if (!d || !d.alive) return { killed: false, pos: null };

    d.hp -= damage;
    d.flashUntil = performance.now() + 90;
    d.hpBar.scaling.x = Math.max(0.05, d.hp / d.maxHp);

    if (d.hp <= 0) {
      d.alive = false;
      d.mesh.setEnabled(false);
      d.respawnAt = performance.now() + 5500;
      return { killed: true, pos: d.mesh.position.clone() };
    }
    return { killed: false, pos: d.mesh.position.clone() };
  }

  update(dt: number, timeSec: number, playerPos: Vector3 | null): void {
    const now = performance.now();

    for (const npc of this.npcs) {
      const target = npc.waypoints[npc.currentIdx];
      const dx = target.x - npc.root.position.x;
      const dz = target.z - npc.root.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 1.1) {
        npc.currentIdx = (npc.currentIdx + 1) % npc.waypoints.length;
      } else {
        let spd = npc.speed;
        if (playerPos && Vector3.Distance(npc.root.position, playerPos) < 2.4) spd *= 0.25;
        const nx = dx / dist;
        const nz = dz / dist;
        npc.root.position.x += nx * spd * dt;
        npc.root.position.z += nz * spd * dt;
        npc.root.rotation.y = Math.atan2(nx, nz);

        npc.phase += dt * spd * 3.4;
        const swing = Math.sin(npc.phase) * 0.55;
        npc.leftLeg.rotation.x = swing;
        npc.rightLeg.rotation.x = -swing;
        npc.leftArm.rotation.x = -swing * 0.7;
        npc.rightArm.rotation.x = swing * 0.7;
      }
    }

    for (const car of this.traffic) {
      const target = car.waypoints[car.currentIdx];
      const dx = target.x - car.x;
      const dz = target.z - car.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 3.5) {
        car.currentIdx = (car.currentIdx + 1) % car.waypoints.length;
      } else {
        const desiredRot = Math.atan2(dx, dz);
        let diff = desiredRot - car.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        car.rotY += diff * Math.min(1, dt * 4.5);

        let spd = car.speed;
        if (playerPos && Math.hypot(car.x - playerPos.x, car.z - playerPos.z) < 7.5) spd = 1.5;
        car.x += Math.sin(car.rotY) * spd * dt;
        car.z += Math.cos(car.rotY) * spd * dt;
        car.visual.root.position.set(car.x, 0, car.z);
        car.visual.root.rotation.y = car.rotY;
        car.visual.updateVisual(spd, diff * 0.35, false, dt);
      }
    }

    for (const d of this.drones) {
      if (!d.alive) {
        if (now >= d.respawnAt) {
          d.alive = true;
          d.hp = d.maxHp;
          d.hpBar.scaling.x = 1;
          d.mesh.setEnabled(true);
        }
        continue;
      }
      const a = timeSec * d.orbitSpeed + d.phase;
      d.mesh.position.set(
        d.home.x + Math.cos(a) * d.orbitRadius,
        d.home.y + Math.sin(timeSec * 2.1 + d.phase) * 0.65,
        d.home.z + Math.sin(a) * d.orbitRadius
      );
      d.mesh.rotation.y = -a;
      d.ring.rotation.x = timeSec * 1.4 + d.phase;
      for (const r of d.rotors) r.rotation.y += dt * 34;

      d.coreMat.emissiveColor =
        now < d.flashUntil
          ? Color3.White().scale(2.5)
          : Color3.FromHexString(d.accentHex).scale(1.9);
    }
  }

  getMinimapBlips(): MinimapBlip[] {
    const out: MinimapBlip[] = [];
    for (const n of this.npcs) out.push({ x: n.root.position.x, z: n.root.position.z, kind: "npc" });
    for (const d of this.drones) {
      if (d.alive) out.push({ x: d.mesh.position.x, z: d.mesh.position.z, kind: "drone" });
    }
    return out;
  }

  dispose(): void {
    for (const n of this.npcs) n.root.dispose(false, true);
    for (const c of this.traffic) c.visual.dispose();
    for (const d of this.drones) d.mesh.dispose(false, true);
  }
}
