import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3 } from "@babylonjs/core";

interface TracerBolt {
  mesh: Mesh;
  velocity: Vector3;
  life: number;
  maxLife: number;
}

interface BurstSphere {
  mesh: Mesh;
  life: number;
  maxLife: number;
  growSpeed: number;
}

interface SparkParticle {
  mesh: Mesh;
  velocity: Vector3;
  life: number;
  maxLife: number;
}

export class WeaponEffects {
  private scene: Scene;
  private tracers: TracerBolt[] = [];
  private bursts: BurstSphere[] = [];
  private sparks: SparkParticle[] = [];

  constructor(scene: Scene) {
    this.scene = scene;
  }

  spawnTracer(origin: Vector3, direction: Vector3, speed: number, colorHex: string, maxDist = 110): void {
    const bolt = MeshBuilder.CreateCylinder("tracer", { height: 2.2, diameter: 0.09, tessellation: 6 }, this.scene);
    bolt.position.copyFrom(origin);

    const dir = direction.normalize();
    bolt.lookAt(origin.add(dir));
    bolt.rotate(Vector3.Right(), Math.PI / 2);

    const mat = new StandardMaterial("tracer_mat", this.scene);
    mat.emissiveColor = Color3.FromHexString(colorHex).scale(2.6);
    mat.disableLighting = true;
    bolt.material = mat;
    bolt.isPickable = false;

    const maxLife = Math.min(0.9, maxDist / Math.max(20, speed));
    this.tracers.push({
      mesh: bolt,
      velocity: dir.scale(speed),
      life: 0,
      maxLife,
    });

    // Tiny muzzle flash glow
    this.spawnBurst(origin, 0.42, colorHex, 0.09, 3.2);
  }

  spawnBurst(pos: Vector3, size: number, colorHex: string, duration = 0.28, growSpeed = 7.5): void {
    const sphere = MeshBuilder.CreateSphere("fx_burst", { diameter: size, segments: 10 }, this.scene);
    sphere.position.copyFrom(pos);
    const mat = new StandardMaterial("fx_burst_mat", this.scene);
    mat.emissiveColor = Color3.FromHexString(colorHex).scale(2.5);
    mat.alpha = 0.9;
    mat.disableLighting = true;
    sphere.material = mat;
    sphere.isPickable = false;

    this.bursts.push({ mesh: sphere, life: 0, maxLife: duration, growSpeed });
  }

  spawnExplosion(pos: Vector3, colorHex = "#F97316"): void {
    this.spawnBurst(pos, 1.4, "#FEF08A", 0.34, 11);
    this.spawnBurst(pos, 1.8, colorHex, 0.48, 8.5);
    for (let i = 0; i < 12; i++) {
      const sp = MeshBuilder.CreateBox("fx_spark", { size: 0.22 }, this.scene);
      sp.position.copyFrom(pos);
      const mat = new StandardMaterial("fx_sp_mat", this.scene);
      mat.emissiveColor = Color3.FromHexString(i % 2 === 0 ? colorHex : "#FDE68A").scale(2.4);
      mat.disableLighting = true;
      sp.material = mat;
      sp.isPickable = false;

      const v = new Vector3((Math.random() - 0.5) * 20, 3 + Math.random() * 14, (Math.random() - 0.5) * 20);
      this.sparks.push({ mesh: sp, velocity: v, life: 0, maxLife: 0.45 + Math.random() * 0.35 });
    }
  }

  spawnImpact(pos: Vector3, colorHex = "#22D3EE"): void {
    this.spawnBurst(pos, 0.35, colorHex, 0.16, 4.5);
    for (let i = 0; i < 5; i++) {
      const sp = MeshBuilder.CreateBox("fx_imp", { size: 0.1 }, this.scene);
      sp.position.copyFrom(pos);
      const mat = new StandardMaterial("fx_imp_mat", this.scene);
      mat.emissiveColor = Color3.FromHexString(colorHex).scale(2.2);
      mat.disableLighting = true;
      sp.material = mat;
      sp.isPickable = false;
      this.sparks.push({
        mesh: sp,
        velocity: new Vector3((Math.random() - 0.5) * 10, 2 + Math.random() * 6, (Math.random() - 0.5) * 10),
        life: 0,
        maxLife: 0.26,
      });
    }
  }

  update(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life += dt;
      t.mesh.position.addInPlace(t.velocity.scale(dt));
      if (t.life >= t.maxLife) {
        t.mesh.dispose();
        this.tracers.splice(i, 1);
      }
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life += dt;
      const s = 1 + b.life * b.growSpeed;
      b.mesh.scaling.setAll(s);
      if (b.mesh.material) {
        b.mesh.material.alpha = Math.max(0, 0.9 * (1 - b.life / b.maxLife));
      }
      if (b.life >= b.maxLife) {
        b.mesh.dispose();
        this.bursts.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life += dt;
      sp.velocity.y -= 24 * dt;
      sp.mesh.position.addInPlace(sp.velocity.scale(dt));
      sp.mesh.rotation.x += dt * 10;
      sp.mesh.rotation.y += dt * 8;
      if (sp.life >= sp.maxLife) {
        sp.mesh.dispose();
        this.sparks.splice(i, 1);
      }
    }
  }

  dispose(): void {
    for (const t of this.tracers) t.mesh.dispose();
    for (const b of this.bursts) b.mesh.dispose();
    for (const s of this.sparks) s.mesh.dispose();
    this.tracers = [];
    this.bursts = [];
    this.sparks = [];
  }
}
