import type { EmoteId, WeaponId } from "@lifeverse/shared-types";

export interface InputSample {
  forward: number;
  right: number;
  sprint: boolean;
  jump: boolean;
  descend: boolean;
  fireHeld: boolean;
  aiming: boolean;
}

export interface InputCallbacks {
  onEmote?: (emote: EmoteId) => void;
  onEscape?: () => void;
  onParkourReset?: () => void;
  onInteract?: () => void;
  onWeaponSelect?: (weapon: WeaponId) => void;
  onReload?: () => void;
  onHorn?: () => void;
  onCycleTimeOfDay?: () => void;
  onCycleCamera?: () => void;
  onFirePress?: () => void;
}

export class InputSystem {
  private keys = new Set<string>();
  private jumpQueued = false;
  private mouseLeftDown = false;
  private mouseRightDown = false;
  private mobileMove = { x: 0, y: 0 };
  private mobileSprint = false;
  private mobileAim = false;
  private mobileJumpHeld = false;
  private mobileDescend = false;
  private callbacks: InputCallbacks;

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.code === "Escape") {
      this.callbacks.onEscape?.();
      return;
    }
    if (this.isTypingTarget(e.target)) return;

    if (e.code === "Space" && !this.keys.has("Space")) {
      e.preventDefault();
      this.jumpQueued = true;
    }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
    }

    if (!e.repeat) {
      if (e.code === "KeyE") this.callbacks.onInteract?.();
      else if (e.code === "KeyH") this.callbacks.onHorn?.();
      else if (e.code === "KeyR") this.callbacks.onReload?.();
      else if (e.code === "KeyP") this.callbacks.onParkourReset?.();
      else if (e.code === "KeyN") this.callbacks.onCycleTimeOfDay?.();
      else if (e.code === "KeyV") this.callbacks.onCycleCamera?.();
      else if (e.code === "KeyF") this.callbacks.onFirePress?.();
      else if (e.code === "Digit1") this.callbacks.onWeaponSelect?.("none");
      else if (e.code === "Digit2") this.callbacks.onWeaponSelect?.("pulse");
      else if (e.code === "Digit3") this.callbacks.onWeaponSelect?.("smg");
      else if (e.code === "Digit4") this.callbacks.onWeaponSelect?.("shotgun");
      else if (e.code === "F1") {
        e.preventDefault();
        this.callbacks.onEmote?.("wave");
      } else if (e.code === "F2") {
        e.preventDefault();
        this.callbacks.onEmote?.("cheer");
      } else if (e.code === "F3") {
        e.preventDefault();
        this.callbacks.onEmote?.("dance");
      } else if (e.code === "F4") {
        e.preventDefault();
        this.callbacks.onEmote?.("jump_joy");
      }
    }

    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleMouseDown = (e: MouseEvent) => {
    if ((e.target as HTMLElement)?.tagName !== "CANVAS") return;
    if (e.button === 0) this.mouseLeftDown = true;
    if (e.button === 2) this.mouseRightDown = true;
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseLeftDown = false;
    if (e.button === 2) this.mouseRightDown = false;
  };

  private handleBlur = () => {
    this.keys.clear();
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
    this.mobileMove = { x: 0, y: 0 };
  };

  constructor(callbacks: InputCallbacks) {
    this.callbacks = callbacks;
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("mousedown", this.handleMouseDown);
    window.addEventListener("mouseup", this.handleMouseUp);
    window.addEventListener("blur", this.handleBlur);
  }

  setMobileMove(x: number, y: number): void {
    this.mobileMove = { x, y };
  }

  setMobileSprint(sprint: boolean): void {
    this.mobileSprint = sprint;
  }

  setMobileAim(aim: boolean): void {
    this.mobileAim = aim;
  }

  setMobileJumpHeld(held: boolean): void {
    this.mobileJumpHeld = held;
  }

  setMobileDescend(descend: boolean): void {
    this.mobileDescend = descend;
  }

  triggerJump(): void {
    this.jumpQueued = true;
  }

  isJumpHeld(): boolean {
    return this.keys.has("Space") || this.mobileJumpHeld;
  }

  consumeSample(): InputSample {
    let forward = 0;
    let right = 0;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) forward += 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) forward -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) right += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) right -= 1;

    forward += -this.mobileMove.y;
    right += this.mobileMove.x;

    const mag = Math.hypot(forward, right);
    if (mag > 1) {
      forward /= mag;
      right /= mag;
    }

    const sprint = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.mobileSprint;
    const jump = this.jumpQueued;
    this.jumpQueued = false;

    const descend = this.keys.has("ControlLeft") || this.keys.has("KeyQ") || this.mobileDescend;
    const aiming = this.mouseRightDown || this.keys.has("KeyC") || this.mobileAim;
    const fireHeld = this.keys.has("KeyF") || (this.mouseLeftDown && aiming);

    return { forward, right, sprint, jump, descend, fireHeld, aiming };
  }

  dispose(): void {
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    window.removeEventListener("mousedown", this.handleMouseDown);
    window.removeEventListener("mouseup", this.handleMouseUp);
    window.removeEventListener("blur", this.handleBlur);
  }
}
