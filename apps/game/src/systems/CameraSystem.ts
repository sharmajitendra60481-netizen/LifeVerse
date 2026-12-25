import { FreeCamera, Scene, Vector3 } from "@babylonjs/core";
import type { CameraMode } from "@lifeverse/shared-types";

export const CAMERA_MODE_ORDER: CameraMode[] = ["third", "action", "far", "first", "top"];

export const CAMERA_MODE_LABELS: Record<CameraMode, string> = {
  third: "3rd Person",
  action: "Shoulder",
  far: "Wide",
  first: "1st Person",
  top: "Overhead",
};

export class CameraSystem {
  readonly camera: FreeCamera;
  /** Yaw in radians. At yaw = 0 camera sits at +Z looking toward -Z (North). */
  yaw = 0;
  pitch = 0.26;
  distance = 8.4;
  mode: CameraMode = "third";

  private isOrbiting = false;
  private dragDist = 0;
  private lastX = 0;
  private lastY = 0;
  private canvas: HTMLCanvasElement;
  private currentPos = new Vector3(0, 6, 22);
  private currentTarget = new Vector3(0, 1.5, 10);
  private onQuickClick?: () => void;

  private onPointerDown = (e: PointerEvent) => {
    if (e.button === 0 || e.button === 2) {
      this.isOrbiting = true;
      this.dragDist = 0;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isOrbiting) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.dragDist += Math.hypot(dx, dy);

    // Intuitive look direction in Babylon left-handed space:
    // dragging right turns camera look RIGHT (positive yaw!)
    this.yaw += dx * 0.0062;
    const minPitch = this.mode === "first" ? -0.75 : 0.06;
    const maxPitch = this.mode === "first" ? 0.72 : 1.05;
    this.pitch = Math.max(minPitch, Math.min(maxPitch, this.pitch + dy * 0.0052));
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.isOrbiting && e.button === 0 && this.dragDist < 6) {
      this.onQuickClick?.();
    }
    this.isOrbiting = false;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.distance = Math.max(4.4, Math.min(18.0, this.distance + e.deltaY * 0.006));
  };

  private onContextMenu = (e: MouseEvent) => e.preventDefault();

  constructor(scene: Scene, canvas: HTMLCanvasElement, onQuickClick?: () => void) {
    this.canvas = canvas;
    this.onQuickClick = onQuickClick;
    this.camera = new FreeCamera("third_person_cam", new Vector3(0, 6, 22), scene);
    this.camera.fov = 0.96;
    this.camera.minZ = 0.25;
    this.camera.maxZ = 3400;

    canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    canvas.addEventListener("contextmenu", this.onContextMenu);
  }

  rotateByDelta(dx: number, dy: number): void {
    this.yaw += dx * 0.007;
    const minPitch = this.mode === "first" ? -0.75 : 0.06;
    const maxPitch = this.mode === "first" ? 0.72 : 1.05;
    this.pitch = Math.max(minPitch, Math.min(maxPitch, this.pitch + dy * 0.006));
  }

  setMode(mode: CameraMode): void {
    this.mode = mode;
    if (mode === "first") {
      this.pitch = Math.max(-0.25, Math.min(0.25, this.pitch));
    } else if (this.pitch < 0.08) {
      this.pitch = 0.24;
    }
  }

  cycleMode(): CameraMode {
    const idx = CAMERA_MODE_ORDER.indexOf(this.mode);
    const next = CAMERA_MODE_ORDER[(idx + 1) % CAMERA_MODE_ORDER.length];
    this.setMode(next);
    return next;
  }

  getMode(): CameraMode {
    return this.mode;
  }

  updatePreviewOrbit(timeSec: number): void {
    const angle = timeSec * 0.11 + 0.72;
    const r = 38;
    this.camera.position.set(
      Math.sin(angle) * r,
      14.5 + Math.sin(timeSec * 0.35) * 2.2,
      Math.cos(angle) * r + 6
    );
    this.camera.setTarget(new Vector3(0, 3.0, -4));
  }

  updateFollow(
    targetPos: Vector3,
    dt: number,
    opts?: { driving?: boolean; vehicleYaw?: number; vehicleSpeed?: number; aiming?: boolean }
  ): void {
    const driving = Boolean(opts?.driving);
    const aiming = Boolean(opts?.aiming);
    const activeMode = aiming && this.mode !== "first" ? "action" : this.mode;

    // Smooth auto-follow behind driving vehicle when user isn't manually dragging
    if (driving && !this.isOrbiting && opts?.vehicleYaw !== undefined && activeMode !== "top") {
      // Camera sits behind vehicle's heading (+π because camera looks from +sin/+cos toward -sin/-cos)
      const desiredCamYaw = opts.vehicleYaw + Math.PI;
      let diff = desiredCamYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const followRate = Math.abs(opts.vehicleSpeed ?? 0) > 1.5 ? 4.8 : 1.4;
      this.yaw += diff * Math.min(1, dt * followRate);
    }

    const { fwdX, fwdZ, rightX, rightZ } = this.getBasisXZ();

    let desiredPos: Vector3;
    let lookTarget: Vector3;
    let smoothRate = aiming ? -18 : -11;

    if (activeMode === "first") {
      // Crisp 1st-person eye-level / cockpit camera
      const eyeY = targetPos.y + (driving ? 1.72 : 1.66);
      const fwdPush = driving ? 0.55 : 0.22;
      desiredPos = new Vector3(targetPos.x + fwdX * fwdPush, eyeY, targetPos.z + fwdZ * fwdPush);
      lookTarget = new Vector3(
        desiredPos.x + fwdX * 14,
        desiredPos.y - Math.sin(this.pitch) * 14,
        desiredPos.z + fwdZ * 14
      );
      smoothRate = -24;
    } else if (activeMode === "top") {
      // Dramatic overhead tactical / drone camera
      const h = driving ? 34 : 24;
      const back = driving ? 14 : 9;
      lookTarget = new Vector3(targetPos.x, targetPos.y + 1.2, targetPos.z);
      desiredPos = new Vector3(
        targetPos.x + Math.sin(this.yaw) * back,
        targetPos.y + h,
        targetPos.z + Math.cos(this.yaw) * back
      );
      smoothRate = -9;
    } else {
      const modeDist =
        activeMode === "action"
          ? driving
            ? 7.2
            : aiming
            ? 3.8
            : 4.5
          : activeMode === "far"
          ? driving
            ? 19.5
            : 14.5
          : driving
          ? Math.min(14.5, 9.8 + Math.abs(opts?.vehicleSpeed ?? 0) * 0.08)
          : this.distance;

      const pitch =
        activeMode === "action"
          ? Math.max(0.05, Math.min(0.65, this.pitch * 0.78))
          : activeMode === "far"
          ? Math.max(0.28, this.pitch + 0.12)
          : driving
          ? Math.max(0.18, this.pitch * 0.92)
          : this.pitch;

      const shoulderOffset = activeMode === "action" && !driving ? 0.92 : 0;

      lookTarget = new Vector3(
        targetPos.x + rightX * shoulderOffset,
        targetPos.y + (driving ? 1.55 : activeMode === "action" ? 1.72 : 1.55),
        targetPos.z + rightZ * shoulderOffset
      );

      const horiz = Math.cos(pitch) * modeDist;
      const vert = Math.sin(pitch) * modeDist;

      desiredPos = new Vector3(
        lookTarget.x + Math.sin(this.yaw) * horiz,
        Math.max(targetPos.y + 0.9, lookTarget.y + vert),
        lookTarget.z + Math.cos(this.yaw) * horiz
      );
    }

    const smooth = 1 - Math.exp(smoothRate * dt);
    this.currentPos = Vector3.Lerp(this.currentPos, desiredPos, smooth);
    this.currentTarget = Vector3.Lerp(this.currentTarget, lookTarget, smooth);

    this.camera.position.copyFrom(this.currentPos);
    this.camera.setTarget(this.currentTarget);
  }

  /**
   * Mathematically verified Babylon.js LEFT-HANDED basis vectors:
   *  - fwd   = normalize(target - cam) = (-sin(yaw), 0, -cos(yaw))
   *  - right = up × fwd               = (-cos(yaw), 0,  sin(yaw))
   */
  getBasisXZ(): { fwdX: number; fwdZ: number; rightX: number; rightZ: number } {
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = -Math.cos(this.yaw);
    const rightZ = Math.sin(this.yaw);
    return { fwdX, fwdZ, rightX, rightZ };
  }

  getAimRay(): { origin: Vector3; direction: Vector3 } {
    const origin = this.camera.position.clone();
    const direction = this.camera.getForwardRay(1).direction.normalize();
    return { origin, direction };
  }

  dispose(): void {
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
  }
}
