import { Engine, Ray, Scene, Vector3 } from "@babylonjs/core";
import {
  AIRPORT_CENTER,
  DRONE_ARENA_CENTER,
  FOREST_CENTER,
  INITIAL_VEHICLES,
  NETWORK_CONFIG,
  PARKOUR_CHECKPOINTS,
  PHYSICS_CONFIG,
  RACE_CHECKPOINTS,
  SPAWN_POINTS,
  STUNT_RAMPS,
  TREASURE_LOCATIONS,
  VEHICLE_SPECS,
  vehicleSeatCapacity,
  vehicleSeatPosition,
  WEAPONS,
  getIslandHeight,
  getZoneName,
  pickWorldEvent,
  sanitizeAvatarColor,
  sanitizeDisplayName,
  stepCharacterPhysics,
  stepVehiclePhysics,
  type KinematicState,
  type VehiclePhysicsState,
} from "@lifeverse/game-config";
import type {
  ActiveWorldEvent,
  AnimationState,
  CameraMode,
  ChatMessage,
  CallSignal,
  DirectMessage,
  ReceivedCallSignal,
  EmoteId,
  GameEvent,
  HudTelemetry,
  JoinOptions,
  MinimapBlip,
  PlayerSnapshot,
  RoomStatus,
  TimeOfDayMode,
  VehicleKind,
  VehicleSnapshot,
  WeaponId,
} from "@lifeverse/shared-types";
import { SoundEngine } from "../audio/SoundEngine";
import { createAvatarVisual, type AvatarVisual } from "../entities/AvatarMesh";
import { createVehicleVisual, type VehicleVisual } from "../entities/VehicleMesh";
import { GameConnection } from "../multiplayer/GameConnection";
import { buildCityScene, type BuiltCity } from "../scenes/CityScene";
import { CameraSystem } from "../systems/CameraSystem";
import { InputSystem } from "../systems/InputSystem";
import { WeaponEffects } from "../systems/WeaponEffects";
import { WorldPopulation } from "../systems/WorldPopulation";

export interface LifeverseGameCallbacks {
  onPlayerPresence?: (player: Pick<PlayerSnapshot, "sessionId" | "name" | "position">, joined: boolean, isLocal: boolean) => void;
  onPlayerLocation?: (sessionId: string, position: PlayerSnapshot["position"]) => void;
  onDirectMessage?: (message: DirectMessage) => void;
  onCallSignal?: (signal: ReceivedCallSignal) => void;
  onStatus?: (status: RoomStatus) => void;
  onChatHistory?: (messages: ChatMessage[]) => void;
  onChatMessage?: (message: ChatMessage) => void;
  onEvent?: (event: GameEvent) => void;
  onTelemetry?: (telemetry: HudTelemetry) => void;
  onEscape?: () => void;
  onTimeOfDayChange?: (mode: TimeOfDayMode) => void;
  onCameraModeChange?: (mode: CameraMode) => void;
  onDroneKilled?: () => void;
  onVehicleDriveStart?: () => void;
  onRaceComplete?: (elapsedMs: number) => void;
  onTreasureFound?: (label: string, count: number, total: number) => void;
}

interface RemoteEntity {
  visual: AvatarVisual;
  targetPos: Vector3;
  targetRotY: number;
  animation: AnimationState;
  vehicleId: string;
  weapon: WeaponId;
}

interface VehicleEntity {
  visual: VehicleVisual;
  data: VehicleSnapshot;
  localPhys: VehiclePhysicsState;
  targetPos: Vector3;
  targetRotY: number;
}

export class LifeverseGame {
  private lastLocationUpdate = new Map<string, number>();
  private engine: Engine;
  private scene: Scene;
  private city: BuiltCity;
  private population: WorldPopulation;
  private fx: WeaponEffects;
  private sound: SoundEngine;
  private cameraSystem: CameraSystem;
  private inputSystem: InputSystem;
  private connection: GameConnection | null = null;
  private callbacks: LifeverseGameCallbacks;

  private mode: "preview" | "playing" = "preview";
  private soloMode = false;
  private soloName = "Explorer";
  private soloColor = "#38BDF8";
  private localVisual: AvatarVisual | null = null;
  private localKinematic: KinematicState = {
    x: SPAWN_POINTS[0].x,
    y: SPAWN_POINTS[0].y,
    z: SPAWN_POINTS[0].z,
    vy: 0,
    grounded: true,
  };
  private localRotY = Math.PI;
  private localAnim: AnimationState = "idle";
  private localEmote: EmoteId | "" = "";
  private localEmoteUntil = 0;

  private localVehicleId = "";
  private localSeatIndex = -1;
  private boostEnergy = 100;
  private activeWeapon: WeaponId = "pulse";
  private ammoByWeapon: Record<WeaponId, number> = {
    none: 0,
    pulse: WEAPONS.pulse.magSize,
    smg: WEAPONS.smg.magSize,
    shotgun: WEAPONS.shotgun.magSize,
  };
  private lastShotAt = 0;
  private reloadingUntil = 0;
  private localHp = 100;
  private localMaxHp = 100;
  private localScore = 0;
  private dronesDestroyed = 0;
  private hitMarkerAt = 0;
  private hitKill = false;
  private currentAiming = false;

  private parkourActive = false;
  private parkourStartTime = 0;
  private parkourBestMs: number | null = null;

  // Coyote time & jump buffer + landing squash reflex for responsive physics
  private lastGroundedAt = 0;
  private jumpBufferedUntil = 0;
  private prevGrounded = true;
  private landingSquash = 0;
  private prevRotY = Math.PI;

  // Grand Prix Street Race state
  private raceActive = false;
  private raceStartAt = 0; // when GO happens
  private raceCheckpointIdx = 0;
  private raceBestMs: number | null = null;

  // Treasure Hunt state
  private collectedTreasures = new Set<string>();

  // Active World Event
  private activeWorldEvent: ActiveWorldEvent | null = null;

  private remotes = new Map<string, RemoteEntity>();
  private vehicles = new Map<string, VehicleEntity>();

  private seq = 0;
  private inputSendAccum = 0;
  private vehicleSendAccum = 0;
  private pendingJumpSend = false;
  private telemetryAccum = 0;
  private lastTime = performance.now();
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, callbacks: LifeverseGameCallbacks) {
    this.callbacks = callbacks;

    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    // Adaptive resolution scaling keeps FPS buttery smooth on high-DPI laptops & phones!
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.engine.setHardwareScalingLevel(Math.max(1, (window.devicePixelRatio || 1) / dpr));

    this.scene = new Scene(this.engine);
    this.city = buildCityScene(this.scene);
    this.population = new WorldPopulation(this.scene);
    this.fx = new WeaponEffects(this.scene);
    this.sound = new SoundEngine();

    this.cameraSystem = new CameraSystem(this.scene, canvas, () => {
      // Quick left-click on canvas fires equipped weapon!
      if (this.mode === "playing" && !this.localVehicleId && this.activeWeapon !== "none") {
        this.sound.unlock();
        this.tryFireWeapon();
      }
    });

    this.inputSystem = new InputSystem({
      onEmote: (emote) => this.sendEmote(emote),
      onEscape: () => this.callbacks.onEscape?.(),
      onParkourReset: () => this.resetParkour(),
      onInteract: () => this.toggleVehicle(),
      onWeaponSelect: (w) => this.selectWeapon(w),
      onReload: () => this.startReload(),
      onHorn: () => this.honk(),
      onCycleTimeOfDay: () => this.cycleTimeOfDay(),
      onCycleCamera: () => this.cycleCameraMode(),
      onFirePress: () => {
        this.sound.unlock();
        this.tryFireWeapon();
      },
    });

    const handleResize = () => this.engine.resize();
    window.addEventListener("resize", handleResize);
    this.scene.onDisposeObservable.add(() => window.removeEventListener("resize", handleResize));

    this.engine.runRenderLoop(() => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;
      this.tick(dt, now / 1000);
      this.scene.render();
    });
  }

  async enterWorld(serverUrl: string, options: JoinOptions): Promise<void> {
    this.sound.unlock();
    await this.leaveWorld();
    this.soloMode = false;

    const connection = new GameConnection(serverUrl, {
      onStatus: (status) => this.callbacks.onStatus?.(status),
      onPlayerAdd: (player, isLocal) => {
        this.handlePlayerAdd(player, isLocal);
        this.callbacks.onPlayerPresence?.(player, true, isLocal);
      },
      onPlayerUpdate: (player, isLocal, pkActive, pkStart, pkBest) => {
        this.handlePlayerUpdate(player, isLocal, pkActive, pkStart, pkBest);
        const now = Date.now();
        if (!isLocal && now - (this.lastLocationUpdate.get(player.sessionId) ?? 0) >= 1000) {
          this.lastLocationUpdate.set(player.sessionId, now);
          this.callbacks.onPlayerLocation?.(player.sessionId, player.position);
        }
      },
      onPlayerRemove: (sessionId) => {
        this.handlePlayerRemove(sessionId);
        this.lastLocationUpdate.delete(sessionId);
        this.callbacks.onPlayerPresence?.({ sessionId, name: "", position: { x: 0, y: 0, z: 0 } }, false, false);
      },
      onVehicleAdd: (veh) => this.handleVehicleAdd(veh),
      onVehicleUpdate: (veh) => this.handleVehicleUpdate(veh),
      onVehicleRemove: (id) => this.handleVehicleRemove(id),
      onChatHistory: (messages) => this.callbacks.onChatHistory?.(messages),
      onDirectMessage: (message) => this.callbacks.onDirectMessage?.(message),
      onCallSignal: (signal) => this.callbacks.onCallSignal?.(signal),
      onChatMessage: (message) => {
        this.callbacks.onChatMessage?.(message);
        if (message.kind === "chat") {
          this.showChatBubbleFor(message.sessionId, message.text);
        }
      },
      onEvent: (event) => this.handleGameEvent(event),
    });

    this.connection = connection;
    await connection.connect(options);
    this.mode = "playing";
  }

  /**
   * Full client-side Solo / Open World mode for static hosting (e.g. GitHub Pages)
   * or when no multiplayer server is running — spawns all 29 vehicles, boats, choppers,
   * Dragon Boss, Parkour, Race, Treasure Hunt, and World Events right in the browser!
   */
  async enterSoloWorld(options: JoinOptions): Promise<void> {
    this.sound.unlock();
    await this.leaveWorld();
    this.soloMode = true;
    this.soloName = sanitizeDisplayName(options.name);
    this.soloColor = sanitizeAvatarColor(options.color);

    const sp = SPAWN_POINTS[0];
    this.handlePlayerAdd(
      {
        sessionId: "solo",
        name: this.soloName,
        color: this.soloColor,
        position: { x: sp.x, y: sp.y, z: sp.z },
        rotationY: Math.PI,
        animation: "idle",
        emote: "",
        grounded: true,
        lastSeq: 0,
        vehicleId: "",
        seatIndex: -1,
        weapon: "pulse",
        hp: 100,
        maxHp: 100,
        score: 0,
      },
      true
    );

    for (const v of INITIAL_VEHICLES) {
      const spec = VEHICLE_SPECS[v.kind];
      const spawnY = spec.isWatercraft ? 0 : Math.max(v.y, getIslandHeight(v.x, v.z));
      this.handleVehicleAdd({
        id: v.id,
        kind: v.kind,
        name: spec.label,
        color: v.color,
        position: { x: v.x, y: spawnY, z: v.z },
        rotationY: v.rotationY,
        speed: 0,
        steerAngle: 0,
        boosting: false,
        drifting: false,
        airborne: false,
        driverId: "",
      });
    }

    this.callbacks.onStatus?.({
      roomId: "SOLO",
      connected: true,
      connecting: false,
      playerCount: 1,
      maxPlayers: 1,
      pingMs: null,
      error: null,
    });
    this.callbacks.onChatHistory?.([
      {
        id: "solo_welcome",
        sessionId: "system",
        senderName: "LIFEVERSE",
        senderColor: "#22D3EE",
        text: `Solo Open World active! Explore 18 worlds, drive cars/bikes/boats/choppers & fight the Volcano Dragon Boss.`,
        timestamp: Date.now(),
        kind: "system",
      },
    ]);
    this.mode = "playing";
  }

  async leaveWorld(): Promise<void> {
    this.mode = "preview";
    this.soloMode = false;
    this.sound.updateEngine(false, 0, false, false);
    if (this.connection) {
      await this.connection.disconnect();
      this.connection = null;
    }
    this.clearDynamicEntities();
    this.localVehicleId = "";
    this.localSeatIndex = -1;
    this.parkourActive = false;
    this.parkourStartTime = 0;
  }

  sendDirect(to: string, text: string): void {
    this.connection?.sendDirect(to, text);
  }
  shareLocation(to: string): void {
    this.connection?.shareLocation(to);
  }

  sendCallSignal(signal: CallSignal): void {
    this.connection?.sendCallSignal(signal);
  }

  sendChat(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (this.soloMode) {
      this.callbacks.onChatMessage?.({
        id: `solo_${Date.now()}`,
        sessionId: "solo",
        senderName: this.soloName,
        senderColor: this.soloColor,
        text: trimmed,
        timestamp: Date.now(),
        kind: "chat",
      });
      this.localVisual?.showChatBubble(trimmed, NETWORK_CONFIG.CHAT_BUBBLE_DURATION_MS);
      return;
    }
    this.connection?.sendChat(trimmed);
  }

  sendEmote(emote: EmoteId): void {
    if (this.mode !== "playing" || this.localVehicleId) return;
    this.localEmote = emote;
    this.localEmoteUntil = performance.now() + NETWORK_CONFIG.EMOTE_DURATION_MS;
    this.connection?.sendEmote(emote);
  }

  resetParkour(): void {
    if (this.mode !== "playing") return;
    if (this.localVehicleId) {
      const prev = this.vehicles.get(this.localVehicleId);
      if (prev) prev.data.driverId = "";
      this.localVehicleId = "";
    }
    if (this.soloMode) {
      const p = PARKOUR_CHECKPOINTS.startPos;
      this.localKinematic = { x: p.x, y: p.y + 0.5, z: p.z, vy: 0, grounded: true };
      this.parkourActive = true;
      this.parkourStartTime = Date.now();
      return;
    }
    this.connection?.sendParkourReset();
  }

  teleportToArena(): void {
    if (this.mode !== "playing") return;
    if (this.localVehicleId) {
      this.connection?.sendVehicleExit();
      this.localVehicleId = "";
    }
    this.localKinematic.x = DRONE_ARENA_CENTER.x;
    this.localKinematic.y = 0.2;
    this.localKinematic.z = DRONE_ARENA_CENTER.z + 16;
    this.localKinematic.vy = 0;
    this.cameraSystem.yaw = 0;
    this.selectWeapon("smg");
    this.connection?.sendTeleportSync(this.localKinematic.x, this.localKinematic.y, this.localKinematic.z, 0);
  }

  teleportToAirport(): void {
    this.teleportTo(105, 455);
  }

  teleportToForest(): void {
    this.teleportTo(-355, 20);
  }

  teleportTo(tx: number, tz: number, rotY = Math.PI): void {
    if (this.mode !== "playing") return;
    if (this.localVehicleId && this.localSeatIndex > 0) return;
    const ty = Math.max(0.2, getIslandHeight(tx, tz) + 0.35);
    if (this.localVehicleId) {
      const v = this.vehicles.get(this.localVehicleId);
      if (v) {
        v.localPhys.x = tx;
        v.localPhys.y = ty;
        v.localPhys.z = tz;
        v.localPhys.vy = 0;
        v.localPhys.speed = 0;
        v.localPhys.airborne = false;
        v.localPhys.rotationY = rotY;
      }
    } else {
      this.localKinematic.x = tx;
      this.localKinematic.y = ty;
      this.localKinematic.z = tz;
      this.localKinematic.vy = 0;
      this.localKinematic.grounded = true;
    }
    this.connection?.sendTeleportSync(tx, ty, tz, rotY);
  }

  spawnVehicle(kind: VehicleKind, color?: string): void {
    if (this.mode !== "playing") return;
    if (this.soloMode) {
      const spec = VEHICLE_SPECS[kind];
      if (!spec) return;
      const sx = this.localKinematic.x + Math.sin(this.localRotY) * 5.2;
      const sz = this.localKinematic.z + Math.cos(this.localRotY) * 5.2;
      const sy = spec.isWatercraft ? 0 : Math.max(0, getIslandHeight(sx, sz) + 0.15);
      const vid = `solo_${kind}_${Date.now().toString(36).slice(-4)}`;
      this.handleVehicleAdd({
        id: vid,
        kind,
        name: spec.label,
        color: color ?? this.soloColor,
        position: { x: sx, y: sy, z: sz },
        rotationY: this.localRotY,
        speed: 0,
        steerAngle: 0,
        boosting: false,
        drifting: false,
        airborne: false,
        driverId: "",
      });
      return;
    }
    this.connection?.sendSpawnVehicle(kind, color);
  }

  startStreetRace(): void {
    if (this.mode !== "playing") return;
    this.sound.unlock();
    this.raceActive = true;
    this.raceCheckpointIdx = 0;
    this.raceStartAt = performance.now() + 3000; // 3-second countdown!
    this.city.setActiveRaceGate(0);

    // If not already in a car/bike, place player right at the start straightaway facing Gate 0!
    if (!this.localVehicleId) {
      const nearest = this.vehicles.get("veh_super_cyan") ?? this.findNearestAvailableVehicle();
      if (nearest && !nearest.data.driverId) {
        nearest.localPhys.x = 0;
        nearest.localPhys.y = 0;
        nearest.localPhys.z = 25.5;
        nearest.localPhys.rotationY = Math.PI / 2;
        nearest.localPhys.speed = 0;
        nearest.visual.root.position.set(0, 0, 25.5);
        nearest.visual.root.rotation.y = Math.PI / 2;
        this.localKinematic.x = 0;
        this.localKinematic.z = 25.5;
        if (this.soloMode) {
          nearest.data.driverId = "solo";
          this.localVehicleId = nearest.data.id;
          this.localSeatIndex = 0;
        } else {
          this.connection?.sendVehicleEnter(nearest.data.id);
        }
        this.sound.playEnterVehicle();
      } else {
        this.localKinematic.x = 0;
        this.localKinematic.y = 0.2;
        this.localKinematic.z = 25.5;
        this.localRotY = Math.PI / 2;
      }
    }
  }

  cancelStreetRace(): void {
    this.raceActive = false;
    this.city.setActiveRaceGate(null);
  }

  triggerWorldEvent(): void {
    if (this.soloMode) {
      const evt = pickWorldEvent();
      this.activeWorldEvent = evt;
      this.callbacks.onEvent?.({ type: "WORLD_EVENT", event: evt });
      return;
    }
    this.connection?.sendTriggerWorldEvent();
  }

  teleportToStuntPark(): void {
    if (this.mode !== "playing") return;
    if (this.localVehicleId) {
      const v = this.vehicles.get(this.localVehicleId);
      if (v) {
        v.localPhys.x = 96;
        v.localPhys.y = 0.2;
        v.localPhys.z = 104;
        v.localPhys.rotationY = Math.PI;
        v.localPhys.speed = 0;
        return;
      }
    }
    this.localKinematic.x = 96;
    this.localKinematic.y = 0.2;
    this.localKinematic.z = 104;
    this.localKinematic.vy = 0;
  }

  selectWeapon(weapon: WeaponId): void {
    if (this.activeWeapon === weapon) return;
    this.activeWeapon = weapon;
    this.reloadingUntil = 0;
    this.localVisual?.setWeapon(weapon);
    this.connection?.sendWeaponSet(weapon);
  }

  startReload(): void {
    const cfg = WEAPONS[this.activeWeapon];
    if (!cfg || cfg.id === "none" || this.reloadingUntil > 0) return;
    if (this.ammoByWeapon[cfg.id] >= cfg.magSize) return;
    this.reloadingUntil = performance.now() + cfg.reloadMs;
  }

  toggleVehicle(): void {
    if (this.mode !== "playing") return;
    this.sound.unlock();
    if (this.localVehicleId) {
      if (this.soloMode) {
        const cur = this.vehicles.get(this.localVehicleId);
        if (cur) cur.data.driverId = "";
      } else {
        this.connection?.sendVehicleExit();
      }
      this.localVehicleId = "";
      this.localSeatIndex = -1;
      this.sound.updateEngine(false, 0, false, false);
      return;
    }
    const nearest = this.findNearestAvailableVehicle();
    if (nearest) {
      if (this.soloMode) {
        nearest.data.driverId = "solo";
        this.localVehicleId = nearest.data.id;
        this.localSeatIndex = 0;
      } else {
        this.connection?.sendVehicleEnter(nearest.data.id);
      }
      this.sound.playEnterVehicle();
      this.callbacks.onVehicleDriveStart?.();
    }
  }

  honk(): void {
    if (!this.localVehicleId) return;
    this.sound.unlock();
    this.sound.playHorn();
    this.connection?.sendHonk(this.localVehicleId);
  }

  setTimeOfDay(mode: TimeOfDayMode): void {
    this.city.setTimeOfDay(mode);
    this.callbacks.onTimeOfDayChange?.(mode);
  }

  cycleTimeOfDay(): void {
    const order: TimeOfDayMode[] = ["sunset", "night", "day"];
    const next = order[(order.indexOf(this.city.lighting.getMode()) + 1) % order.length];
    this.setTimeOfDay(next);
  }

  setCameraMode(mode: CameraMode): void {
    this.cameraSystem.setMode(mode);
    this.localVisual?.root.setEnabled(mode !== "first");
    this.callbacks.onCameraModeChange?.(mode);
  }

  cycleCameraMode(): CameraMode {
    const next = this.cameraSystem.cycleMode();
    this.localVisual?.root.setEnabled(next !== "first");
    this.callbacks.onCameraModeChange?.(next);
    return next;
  }

  getCameraMode(): CameraMode {
    return this.cameraSystem.getMode();
  }

  setMuted(muted: boolean): void {
    this.sound.setMuted(muted);
  }

  setMobileMove(x: number, y: number): void {
    this.inputSystem.setMobileMove(x, y);
  }

  setMobileSprint(sprint: boolean): void {
    this.inputSystem.setMobileSprint(sprint);
  }

  setMobileAim(aim: boolean): void {
    this.inputSystem.setMobileAim(aim);
  }

  setMobileJumpHeld(held: boolean): void {
    this.inputSystem.setMobileJumpHeld(held);
  }

  setMobileDescend(descend: boolean): void {
    this.inputSystem.setMobileDescend(descend);
  }

  triggerJump(): void {
    this.sound.unlock();
    this.inputSystem.triggerJump();
  }

  triggerFire(): void {
    this.sound.unlock();
    this.tryFireWeapon();
  }

  rotateCamera(dx: number, dy: number): void {
    this.cameraSystem.rotateByDelta(dx, dy);
  }

  /** Captures the current live Babylon.js 3D WebGL frame as a compressed JPEG data URL for Social Feed sharing. */
  captureSnapshot(maxWidth = 960): string | null {
    const src = this.engine.getRenderingCanvas();
    if (!src) return null;
    try {
      this.scene.render();
      const ratio = src.height > 0 ? src.width / src.height : 16 / 9;
      const outW = Math.min(maxWidth, src.width || maxWidth);
      const outH = Math.max(180, Math.round(outW / ratio));
      const tmp = document.createElement("canvas");
      tmp.width = outW;
      tmp.height = outH;
      const ctx = tmp.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(src, 0, 0, outW, outH);
      return tmp.toDataURL("image/jpeg", 0.82);
    } catch {
      return null;
    }
  }

  private handleGameEvent(event: GameEvent): void {
    if (event.type === "SHOT_FIRED") {
      const cfg = WEAPONS[event.weapon];
      if (cfg && cfg.id !== "none") {
        this.fx.spawnTracer(
          new Vector3(event.origin.x, event.origin.y, event.origin.z),
          new Vector3(event.direction.x, event.direction.y, event.direction.z),
          cfg.speed,
          cfg.color,
          cfg.range
        );
        this.sound.playShot(event.weapon);
        this.remotes.get(event.sessionId)?.visual.triggerRecoil();
      }
      return;
    }
    if (event.type === "HONK") {
      this.sound.playHorn();
      return;
    }
    if (event.type === "WORLD_EVENT") {
      this.activeWorldEvent = event.event;
      this.callbacks.onEvent?.(event);
      return;
    }
    this.callbacks.onEvent?.(event);
  }

  private handlePlayerAdd(player: PlayerSnapshot, isLocal: boolean): void {
    if (isLocal) {
      this.localVisual?.dispose();
      this.localKinematic = {
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
        vy: 0,
        grounded: player.grounded,
      };
      this.localRotY = player.rotationY;
      this.localVehicleId = player.vehicleId;
      this.localSeatIndex = player.seatIndex;
      this.localHp = player.hp;
      this.localMaxHp = player.maxHp;
      this.localScore = player.score;
      this.activeWeapon = player.weapon || "pulse";
      this.localVisual = createAvatarVisual(this.scene, player.sessionId, player.name, player.color, true);
      this.localVisual.setWeapon(this.activeWeapon);
      this.localVisual.root.position.set(player.position.x, player.position.y, player.position.z);
      this.localVisual.root.rotation.y = player.rotationY;
      return;
    }

    this.remotes.get(player.sessionId)?.visual.dispose();
    const visual = createAvatarVisual(this.scene, player.sessionId, player.name, player.color, false);
    visual.setWeapon(player.weapon);
    visual.root.position.set(player.position.x, player.position.y, player.position.z);
    visual.root.rotation.y = player.rotationY;
    // Tag remote mesh for laser-tag hits
    visual.root.getChildMeshes().forEach((m) => {
      m.metadata = { targetKind: "player", targetId: player.sessionId };
    });

    this.remotes.set(player.sessionId, {
      visual,
      targetPos: new Vector3(player.position.x, player.position.y, player.position.z),
      targetRotY: player.rotationY,
      animation: player.animation,
      vehicleId: player.vehicleId,
      weapon: player.weapon,
    });
  }

  private handlePlayerUpdate(
    player: PlayerSnapshot,
    isLocal: boolean,
    pkActive: boolean,
    pkStart: number,
    pkBest: number
  ): void {
    if (isLocal) {
      this.localSeatIndex = player.seatIndex;
      this.parkourActive = pkActive;
      this.parkourStartTime = pkStart;
      this.parkourBestMs = pkBest > 0 ? pkBest : null;
      this.localHp = player.hp;
      this.localMaxHp = player.maxHp;
      this.localScore = player.score;

      if (player.vehicleId !== this.localVehicleId) {
        this.localVehicleId = player.vehicleId;
        if (player.vehicleId && player.seatIndex === 0) {
          const vehicle = this.vehicles.get(player.vehicleId);
          if (vehicle) {
            Object.assign(vehicle.localPhys, vehicle.data.position, {
              rotationY: vehicle.data.rotationY, speed: vehicle.data.speed,
              steerAngle: vehicle.data.steerAngle, vy: 0, airborne: vehicle.data.airborne,
            });
          }
        }
        if (!player.vehicleId) {
          this.localKinematic.x = player.position.x;
          this.localKinematic.y = player.position.y;
          this.localKinematic.z = player.position.z;
          this.localKinematic.grounded = true;
        }
      }
      // ZERO rubberbanding: client owns smooth movement & server relays validated client pose to others.
      // Only snap if an explicit huge mismatch (> 80m, e.g. server parkour reset / KO respawn).
      if (!this.localVehicleId) {
        const dist = Math.hypot(
          player.position.x - this.localKinematic.x,
          player.position.z - this.localKinematic.z
        );
        if (dist > 80) {
          this.localKinematic.x = player.position.x;
          this.localKinematic.y = player.position.y;
          this.localKinematic.z = player.position.z;
          this.localKinematic.vy = 0;
          this.localKinematic.grounded = player.grounded;
        }
      }
      return;
    }

    const remote = this.remotes.get(player.sessionId);
    if (!remote) return;
    remote.targetPos.set(player.position.x, player.position.y, player.position.z);
    remote.targetRotY = player.rotationY;
    remote.animation = player.animation;
    remote.vehicleId = player.vehicleId;
    if (remote.weapon !== player.weapon) {
      remote.weapon = player.weapon;
      remote.visual.setWeapon(player.weapon);
    }
  }

  private handlePlayerRemove(sessionId: string): void {
    const remote = this.remotes.get(sessionId);
    if (remote) {
      remote.visual.dispose();
      this.remotes.delete(sessionId);
    }
  }

  private handleVehicleAdd(veh: VehicleSnapshot): void {
    this.vehicles.get(veh.id)?.visual.dispose();
    const visual = createVehicleVisual(this.scene, veh.id, veh.kind, veh.color);
    visual.root.position.set(veh.position.x, veh.position.y, veh.position.z);
    visual.root.rotation.y = veh.rotationY;

    this.vehicles.set(veh.id, {
      visual,
      data: veh,
      localPhys: {
        x: veh.position.x,
        y: veh.position.y,
        z: veh.position.z,
        rotationY: veh.rotationY,
        speed: veh.speed,
        steerAngle: veh.steerAngle,
        boosting: veh.boosting,
      },
      targetPos: new Vector3(veh.position.x, veh.position.y, veh.position.z),
      targetRotY: veh.rotationY,
    });
  }

  private handleVehicleUpdate(veh: VehicleSnapshot): void {
    const ent = this.vehicles.get(veh.id);
    if (!ent) return;
    ent.data = veh;
    if (veh.id === this.localVehicleId && this.localSeatIndex === 0) {
      // Zero vehicle rubberbanding: client owns smooth driving/flying physics!
      return;
    }
    ent.targetPos.set(veh.position.x, veh.position.y, veh.position.z);
    ent.targetRotY = veh.rotationY;
  }

  private handleVehicleRemove(id: string): void {
    const ent = this.vehicles.get(id);
    if (ent) {
      ent.visual.dispose();
      this.vehicles.delete(id);
    }
  }

  private findNearestAvailableVehicle(): VehicleEntity | null {
    let best: VehicleEntity | null = null;
    let bestDist = 5.4;
    for (const v of this.vehicles.values()) {
      let occupied = v.data.driverId ? 1 : 0;
      for (const [id, remote] of this.remotes) {
        if (remote.vehicleId === v.data.id && id !== v.data.driverId) occupied++;
      }
      if (occupied >= vehicleSeatCapacity(v.data.kind)) continue;
      const dist = Math.hypot(
        v.visual.root.position.x - this.localKinematic.x,
        v.visual.root.position.z - this.localKinematic.z
      );
      if (dist < bestDist) {
        bestDist = dist;
        best = v;
      }
    }
    return best;
  }

  private tryFireWeapon(): void {
    if (this.mode !== "playing" || this.localVehicleId) return;
    const cfg = WEAPONS[this.activeWeapon];
    if (!cfg || cfg.id === "none") return;

    const now = performance.now();
    if (this.reloadingUntil > 0 || now - this.lastShotAt < cfg.fireRateMs) return;

    if (this.ammoByWeapon[cfg.id] <= 0) {
      this.startReload();
      return;
    }

    this.lastShotAt = now;
    this.ammoByWeapon[cfg.id] -= 1;
    if (this.ammoByWeapon[cfg.id] <= 0) {
      this.reloadingUntil = now + cfg.reloadMs;
    }

    this.localVisual?.triggerRecoil();
    this.sound.playShot(cfg.id);

    const aim = this.cameraSystem.getAimRay();
    // Face character toward camera aim yaw cleanly
    this.localRotY = Math.atan2(aim.direction.x, aim.direction.z);

    const muzzlePos = this.localVisual
      ? this.localVisual.muzzleNode.getAbsolutePosition().clone()
      : new Vector3(this.localKinematic.x, this.localKinematic.y + 1.3, this.localKinematic.z);

    for (let p = 0; p < cfg.pellets; p++) {
      const spreadX = (Math.random() - 0.5) * cfg.spread;
      const spreadY = (Math.random() - 0.5) * cfg.spread;
      const spreadZ = (Math.random() - 0.5) * cfg.spread;
      const dir = new Vector3(aim.direction.x + spreadX, aim.direction.y + spreadY, aim.direction.z + spreadZ).normalize();

      this.fx.spawnTracer(muzzlePos, dir, cfg.speed, cfg.color, cfg.range);

      if (p === 0) {
        this.connection?.sendShoot({
          weapon: cfg.id,
          origin: { x: muzzlePos.x, y: muzzlePos.y, z: muzzlePos.z },
          direction: { x: dir.x, y: dir.y, z: dir.z },
        });
      }

      // Raycast from camera aim line for accurate crisp hit detection
      const ray = new Ray(aim.origin, dir, cfg.range);
      const hit = this.scene.pickWithRay(ray, (m) => Boolean(m.metadata?.targetKind) && m.isEnabled());
      if (hit?.hit && hit.pickedMesh && hit.pickedPoint) {
        const meta = hit.pickedMesh.metadata as { targetKind: "drone" | "player"; targetId: string };
        if (meta.targetKind === "drone") {
          const res = this.population.hitDrone(meta.targetId, cfg.damage);
          this.hitMarkerAt = performance.now();
          this.hitKill = res.killed;
          this.sound.playHit(res.killed);
          if (res.killed && res.pos) {
            this.dronesDestroyed += 1;
            if (this.soloMode) this.localScore += 100;
            this.sound.playExplosion();
            this.fx.spawnExplosion(res.pos, "#F43F5E");
            this.callbacks.onDroneKilled?.();
            this.connection?.sendHitReport({
              kind: "drone",
              targetId: meta.targetId,
              weapon: cfg.id,
              damage: cfg.damage,
              hitPos: { x: hit.pickedPoint.x, y: hit.pickedPoint.y, z: hit.pickedPoint.z },
            });
          } else {
            this.fx.spawnImpact(hit.pickedPoint, cfg.color);
          }
        } else if (meta.targetKind === "player" && meta.targetId !== this.connection?.sessionId) {
          this.hitMarkerAt = performance.now();
          this.hitKill = false;
          this.sound.playHit(false);
          this.fx.spawnImpact(hit.pickedPoint, cfg.color);
          this.connection?.sendHitReport({
            kind: "player",
            targetId: meta.targetId,
            weapon: cfg.id,
            damage: cfg.damage,
            hitPos: { x: hit.pickedPoint.x, y: hit.pickedPoint.y, z: hit.pickedPoint.z },
          });
        }
      }
    }
  }

  private showChatBubbleFor(sessionId: string, text: string): void {
    if ((this.soloMode || this.connection?.sessionId === sessionId) && this.localVisual) {
      this.localVisual.showChatBubble(text, NETWORK_CONFIG.CHAT_BUBBLE_DURATION_MS);
      return;
    }
    this.remotes.get(sessionId)?.visual.showChatBubble(text, NETWORK_CONFIG.CHAT_BUBBLE_DURATION_MS);
  }

  private clearDynamicEntities(): void {
    this.localVisual?.dispose();
    this.localVisual = null;
    for (const r of this.remotes.values()) r.visual.dispose();
    this.remotes.clear();
    for (const v of this.vehicles.values()) v.visual.dispose();
    this.vehicles.clear();
  }

  private tick(dt: number, timeSec: number): void {
    this.city.update(timeSec);
    this.fx.update(dt);

    const playerPos = this.localVisual ? this.localVisual.root.position : null;
    this.population.update(dt, timeSec, this.mode === "playing" ? playerPos : null);

    if (this.mode === "preview" || !this.localVisual) {
      this.cameraSystem.updatePreviewOrbit(timeSec);
      return;
    }

    // Complete reload timer
    if (this.reloadingUntil > 0 && performance.now() >= this.reloadingUntil) {
      const cfg = WEAPONS[this.activeWeapon];
      if (cfg && cfg.id !== "none") {
        this.ammoByWeapon[cfg.id] = cfg.magSize;
      }
      this.reloadingUntil = 0;
    }

    const sample = this.inputSystem.consumeSample();
    this.currentAiming = sample.aiming && !this.localVehicleId && this.activeWeapon !== "none";

    let interactPrompt: string | null = null;
    let activeVehicleHud: HudTelemetry["vehicle"] = null;

    if (this.localVehicleId && this.localSeatIndex > 0) {
      const veh = this.vehicles.get(this.localVehicleId);
      if (veh) {
        const root = veh.visual.root;
        const seat = vehicleSeatPosition(veh.data.kind, this.localSeatIndex, root.position, root.rotation.y);
        this.localKinematic.x = seat.x;
        this.localKinematic.y = seat.y;
        this.localKinematic.z = seat.z;
        this.localRotY = root.rotation.y;
        this.localAnim = veh.data.kind === "helicopter" ? "drive_heli" : veh.data.kind === "boat" ? "drive_boat" :
          VEHICLE_SPECS[veh.data.kind].isBike ? "drive_bike" : "drive_car";
        this.localVisual.root.position.set(seat.x, seat.y, seat.z);
        this.localVisual.root.rotation.y = this.localRotY;
        this.localVisual.updateAnimation(this.localAnim, dt, 0);
        this.cameraSystem.updateFollow(this.localVisual.root.position, dt, { driving: true, vehicleYaw: root.rotation.y, vehicleSpeed: veh.data.speed });
        interactPrompt = "Passenger · Press E to exit";
        activeVehicleHud = { id: veh.data.id, name: veh.data.name, kind: veh.data.kind,
          speedKmh: Math.round(Math.abs(veh.data.speed) * 3.6), boostEnergy: 0,
          boosting: veh.data.boosting, drifting: veh.data.drifting, airborne: veh.data.airborne };
      }
    } else if (this.localVehicleId) {
      const veh = this.vehicles.get(this.localVehicleId);
      if (veh) {
        const spec = VEHICLE_SPECS[veh.data.kind];
        const wantsBoost = sample.sprint && sample.forward > 0.1 && this.boostEnergy > 4;
        const brake = this.inputSystem.isJumpHeld();

        const isGoldenSurge = this.activeWorldEvent?.id === "golden_surge" && this.activeWorldEvent.endsAt > Date.now();
        if (wantsBoost) {
          this.boostEnergy = Math.max(0, this.boostEnergy - dt * (isGoldenSurge ? 12 : 26));
        } else {
          this.boostEnergy = Math.min(100, this.boostEnergy + dt * (isGoldenSurge ? 32 : 17));
        }

        stepVehiclePhysics(
          veh.localPhys,
          spec,
          sample.forward,
          sample.right,
          brake,
          wantsBoost,
          dt,
          undefined,
          sample.descend
        );

        veh.visual.root.position.set(veh.localPhys.x, veh.localPhys.y, veh.localPhys.z);
        veh.visual.root.rotation.y = veh.localPhys.rotationY;
        // Subtle airborne pitch tilt for dramatic stunt jump feel
        if (veh.localPhys.airborne) {
          const pitch = Math.max(-0.35, Math.min(0.35, -(veh.localPhys.vy ?? 0) * 0.025));
          veh.visual.bodyTilt.rotation.x += (pitch - veh.visual.bodyTilt.rotation.x) * Math.min(1, dt * 8);
        }
        veh.visual.updateVisual(veh.localPhys.speed, veh.localPhys.steerAngle, veh.localPhys.boosting, dt);

        // Seat local player cleanly inside/on vehicle using exact rotated seatAnchor!
        const anchor = veh.visual.seatAnchor;
        const cosR = Math.cos(veh.localPhys.rotationY);
        const sinR = Math.sin(veh.localPhys.rotationY);
        this.localKinematic.x = veh.localPhys.x + anchor.x * cosR + anchor.z * sinR;
        this.localKinematic.y = veh.localPhys.y + anchor.y;
        this.localKinematic.z = veh.localPhys.z - anchor.x * sinR + anchor.z * cosR;
        this.localRotY = veh.localPhys.rotationY;
        this.localAnim = spec.isAircraft
          ? "drive_heli"
          : spec.isWatercraft
          ? "drive_boat"
          : spec.isBike
          ? "drive_bike"
          : "drive_car";

        this.localVisual.root.position.set(this.localKinematic.x, this.localKinematic.y, this.localKinematic.z);
        this.localVisual.root.rotation.y = this.localRotY;
        this.localVisual.updateAnimation(this.localAnim, dt, 0, {
          steer: veh.localPhys.steerAngle / 0.58,
          speed: veh.localPhys.speed,
        });

        this.sound.updateEngine(!spec.isWatercraft, Math.abs(veh.localPhys.speed), spec.isBike, veh.localPhys.boosting);

        this.cameraSystem.updateFollow(veh.visual.root.position, dt, {
          driving: true,
          vehicleYaw: veh.localPhys.rotationY,
          vehicleSpeed: veh.localPhys.speed,
        });

        this.vehicleSendAccum += dt;
        if (this.vehicleSendAccum >= 1 / NETWORK_CONFIG.INPUT_SEND_RATE) {
          this.vehicleSendAccum = 0;
          this.connection?.sendVehicleInput({
            vehicleId: veh.data.id,
            throttle: sample.forward,
            steer: sample.right,
            brake,
            boost: wantsBoost,
            pos: { x: veh.localPhys.x, y: veh.localPhys.y, z: veh.localPhys.z },
            rotY: veh.localPhys.rotationY,
            speed: veh.localPhys.speed,
            drifting: Boolean(veh.localPhys.drifting),
            airborne: Boolean(veh.localPhys.airborne),
            timestamp: Date.now(),
          });
        }

        interactPrompt = spec.isAircraft
          ? "🚁 E Exit • W/S Fly • A/D Turn • Space Climb • Q Descend • Shift Turbo"
          : spec.isWatercraft
          ? "🚤 E Exit • W/S Sail • A/D Steer • Shift Boost • Space Brake"
          : veh.localPhys.airborne
          ? "✈️ STUNT AIRTIME!"
          : veh.localPhys.drifting
          ? "💨 DRIFTING! Release Space to boost out"
          : "Press E to Exit • Shift Nitro • Space Drift/Brake • H Horn";
        activeVehicleHud = {
          id: veh.data.id,
          name: spec.label,
          kind: veh.data.kind,
          speedKmh: Math.round(Math.abs(veh.localPhys.speed) * 3.6),
          boostEnergy: Math.round(this.boostEnergy),
          boosting: veh.localPhys.boosting,
          drifting: Boolean(veh.localPhys.drifting),
          airborne: Boolean(veh.localPhys.airborne),
        };
      }
    } else {
      // On-foot movement using corrected Babylon LH camera basis + coyote time + jump buffering!
      this.sound.updateEngine(false, 0, false, false);
      this.boostEnergy = Math.min(100, this.boostEnergy + dt * 10);

      const nowMs = performance.now();
      if (this.localKinematic.grounded) this.lastGroundedAt = nowMs;
      if (sample.jump) this.jumpBufferedUntil = nowMs + PHYSICS_CONFIG.JUMP_BUFFER_MS;

      const canCoyoteJump =
        nowMs <= this.jumpBufferedUntil &&
        (this.localKinematic.grounded || nowMs - this.lastGroundedAt <= PHYSICS_CONFIG.COYOTE_TIME_MS);

      const terrainHere = getIslandHeight(this.localKinematic.x, this.localKinematic.z);
      const inDeepWater = this.localKinematic.y < -0.35 && terrainHere < -0.6;
      const doJump = inDeepWater ? this.inputSystem.isJumpHeld() || sample.jump : canCoyoteJump;
      if (doJump && !inDeepWater) {
        this.jumpBufferedUntil = 0;
        this.lastGroundedAt = 0;
        this.localKinematic.grounded = true; // allow stepCharacterPhysics to trigger jump cleanly during coyote window
        this.sound.playJump();
      }

      const { fwdX, fwdZ, rightX, rightZ } = this.cameraSystem.getBasisXZ();
      const moveX = fwdX * sample.forward + rightX * sample.right;
      const moveZ = fwdZ * sample.forward + rightZ * sample.right;
      const moving = Math.hypot(moveX, moveZ) > 0.08;

      if (moving && this.localEmote) this.localEmote = "";
      if (this.localEmote && nowMs >= this.localEmoteUntil) this.localEmote = "";

      stepCharacterPhysics(this.localKinematic, moveX, moveZ, sample.sprint, doJump, dt);

      // Landing squash reflex when touching down after jump/fall!
      if (!this.prevGrounded && this.localKinematic.grounded && !inDeepWater) {
        this.landingSquash = 1.0;
      }
      this.prevGrounded = this.localKinematic.grounded;
      this.landingSquash = Math.max(0, this.landingSquash - dt * 5.2);

      if (this.currentAiming) {
        const aimDir = this.cameraSystem.getAimRay().direction;
        this.localRotY = Math.atan2(aimDir.x, aimDir.z);
      } else if (moving) {
        const targetYaw = Math.atan2(moveX, moveZ);
        let diff = targetYaw - this.localRotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.localRotY += diff * Math.min(1, dt * 14);
      }

      let yawDelta = this.localRotY - this.prevRotY;
      while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      this.prevRotY = this.localRotY;
      const turnSteer = Math.max(-1, Math.min(1, yawDelta / Math.max(0.01, dt) * 0.25));

      if (sample.fireHeld) this.tryFireWeapon();

      if (this.localEmote) this.localAnim = this.localEmote;
      else if (inDeepWater) this.localAnim = "swim";
      else if (!this.localKinematic.grounded) this.localAnim = this.localKinematic.vy >= 0 ? "jump" : "fall";
      else if (moving) this.localAnim = sample.sprint ? "run" : "walk";
      else this.localAnim = "idle";

      this.localVisual.root.position.set(this.localKinematic.x, this.localKinematic.y, this.localKinematic.z);
      this.localVisual.root.rotation.y = this.localRotY;
      const localGroundY = this.city.getGroundHeightAt(this.localKinematic.x, this.localKinematic.y, this.localKinematic.z);
      this.localVisual.updateAnimation(this.localAnim, dt, localGroundY, {
        steer: turnSteer,
        landingSquash: this.landingSquash,
      });

      this.cameraSystem.updateFollow(this.localVisual.root.position, dt, { aiming: this.currentAiming });

      if (sample.jump) this.pendingJumpSend = true;
      this.inputSendAccum += dt;
      if (this.inputSendAccum >= 1 / NETWORK_CONFIG.INPUT_SEND_RATE || this.pendingJumpSend) {
        this.inputSendAccum = 0;
        this.seq += 1;
        this.connection?.sendInput({
          sequence: this.seq,
          moveX,
          moveZ,
          sprint: sample.sprint,
          jump: this.pendingJumpSend,
          yaw: this.localRotY,
          weapon: this.activeWeapon,
          aiming: this.currentAiming,
          pos: { x: this.localKinematic.x, y: this.localKinematic.y, z: this.localKinematic.z },
          animation: this.localAnim,
          grounded: this.localKinematic.grounded,
          timestamp: Date.now(),
        });
        this.pendingJumpSend = false;
      }

      const nearVeh = this.findNearestAvailableVehicle();
      if (nearVeh) {
        interactPrompt = `Press E to board ${nearVeh.data.name} · ${vehicleSeatCapacity(nearVeh.data.kind)} seats`;
      } else if (inDeepWater) {
        interactPrompt = `🌊 Swimming (Depth ${Math.max(0.5, -this.localKinematic.y).toFixed(1)}m) • Hold Space to swim up`;
      }
    }

    // --- Grand Prix Street Race Checkpoint Progression ---
    const nowPerf = performance.now();
    if (this.raceActive && nowPerf >= this.raceStartAt) {
      const cp = RACE_CHECKPOINTS[this.raceCheckpointIdx];
      if (cp) {
        const d = Math.hypot(this.localKinematic.x - cp.x, this.localKinematic.z - cp.z);
        if (d <= cp.radius) {
          this.sound.playHit(false);
          if (this.raceCheckpointIdx + 1 >= RACE_CHECKPOINTS.length) {
            const elapsedMs = Math.max(1000, Math.round(nowPerf - this.raceStartAt));
            this.raceActive = false;
            this.city.setActiveRaceGate(null);
            if (this.raceBestMs === null || elapsedMs < this.raceBestMs) this.raceBestMs = elapsedMs;
            this.sound.playHit(true);
            if (this.soloMode) this.localScore += 600;
            this.connection?.sendRaceComplete(elapsedMs);
            this.callbacks.onRaceComplete?.(elapsedMs);
          } else {
            this.raceCheckpointIdx += 1;
            this.city.setActiveRaceGate(this.raceCheckpointIdx);
          }
        }
      }
    }

    // --- Treasure Hunt Relic Pickup ---
    for (const loc of TREASURE_LOCATIONS) {
      if (this.collectedTreasures.has(loc.id)) continue;
      const d = Math.hypot(
        this.localKinematic.x - loc.x,
        this.localKinematic.y + 0.9 - loc.y,
        this.localKinematic.z - loc.z
      );
      if (d <= 3.1) {
        this.collectedTreasures.add(loc.id);
        this.city.setTreasureCollected(loc.id, true);
        this.sound.playHit(true);
        this.fx.spawnExplosion(new Vector3(loc.x, loc.y, loc.z), "#FBBF24");
        if (this.soloMode) this.localScore += 200;
        this.connection?.sendTreasureClaim(this.collectedTreasures.size);
        this.callbacks.onTreasureFound?.(loc.label, this.collectedTreasures.size, TREASURE_LOCATIONS.length);
      }
    }

    // Clear expired world event
    if (this.activeWorldEvent && this.activeWorldEvent.endsAt <= Date.now()) {
      this.activeWorldEvent = null;
    }

    // Interpolate remote vehicles
    const vehLerp = 1 - Math.exp(-12 * dt);
    for (const v of this.vehicles.values()) {
      if (v.data.id === this.localVehicleId && this.localSeatIndex === 0) continue;
      v.visual.root.position = Vector3.Lerp(v.visual.root.position, v.targetPos, vehLerp);
      let diff = v.targetRotY - v.visual.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      v.visual.root.rotation.y += diff * vehLerp;
      v.visual.updateVisual(v.data.speed, v.data.steerAngle, v.data.boosting, dt);
    }

    // Interpolate remote players
    const lerpFactor = 1 - Math.exp(-13 * dt);
    let nearby = 0;
    for (const remote of this.remotes.values()) {
      remote.visual.root.position = Vector3.Lerp(remote.visual.root.position, remote.targetPos, lerpFactor);
      let diff = remote.targetRotY - remote.visual.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      remote.visual.root.rotation.y += diff * lerpFactor;
      const rGroundY = this.city.getGroundHeightAt(
        remote.visual.root.position.x,
        remote.visual.root.position.y,
        remote.visual.root.position.z
      );
      remote.visual.updateAnimation(remote.animation, dt, rGroundY);
      if (Vector3.Distance(remote.visual.root.position, this.localVisual.root.position) <= 22) nearby += 1;
    }

    // Push HUD telemetry at ~10 Hz
    this.telemetryAccum += dt;
    if (this.telemetryAccum >= 0.1) {
      this.telemetryAccum = 0;

      const blips: MinimapBlip[] = [
        { x: PARKOUR_CHECKPOINTS.startPos.x, z: PARKOUR_CHECKPOINTS.startPos.z, kind: "parkour" },
        { x: AIRPORT_CENTER.x, z: AIRPORT_CENTER.z, kind: "airport" },
        { x: FOREST_CENTER.x, z: FOREST_CENTER.z, kind: "forest" },
        ...STUNT_RAMPS.map((r) => ({ x: r.x, z: r.z, kind: "ramp" as const })),
        ...TREASURE_LOCATIONS.filter((t) => !this.collectedTreasures.has(t.id)).map((t) => ({
          x: t.x,
          z: t.z,
          kind: "treasure" as const,
        })),
        ...this.population.getMinimapBlips(),
      ];
      if (this.raceActive && RACE_CHECKPOINTS[this.raceCheckpointIdx]) {
        const cp = RACE_CHECKPOINTS[this.raceCheckpointIdx];
        blips.push({ x: cp.x, z: cp.z, kind: "race" });
      }
      for (const v of this.vehicles.values()) {
        blips.push({
          x: v.visual.root.position.x,
          z: v.visual.root.position.z,
          kind:
            v.data.kind === "helicopter"
              ? "heli"
              : v.data.kind === "boat"
              ? "boat"
              : v.visual.isBike
              ? "bike"
              : "car",
          color: v.data.color,
        });
      }
      for (const r of this.remotes.values()) {
        blips.push({
          x: r.visual.root.position.x,
          z: r.visual.root.position.z,
          kind: "remote",
          rotY: r.visual.root.rotation.y,
        });
      }

      const wCfg = WEAPONS[this.activeWeapon];
      this.callbacks.onTelemetry?.({
        fps: Math.round(this.engine.getFps()),
        zone: getZoneName(this.localKinematic.x, this.localKinematic.z),
        position: {
          x: Math.round(this.localKinematic.x * 10) / 10,
          y: Math.round(this.localKinematic.y * 10) / 10,
          z: Math.round(this.localKinematic.z * 10) / 10,
        },
        heading: this.localRotY,
        grounded: this.localKinematic.grounded,
        parkourActive: this.parkourActive,
        parkourTimeMs: this.parkourActive ? Math.max(0, Date.now() - this.parkourStartTime) : 0,
        parkourBestMs: this.parkourBestMs,
        nearbyPlayers: nearby,
        hp: this.localHp,
        maxHp: this.localMaxHp,
        score: this.localScore,
        dronesDestroyed: this.dronesDestroyed,
        weapon: this.activeWeapon,
        ammo: this.ammoByWeapon[this.activeWeapon],
        maxAmmo: wCfg.magSize,
        reloading: this.reloadingUntil > 0,
        vehicle: activeVehicleHud,
        race: {
          active: this.raceActive,
          countdown: this.raceActive ? Math.max(0, Math.ceil((this.raceStartAt - performance.now()) / 1000)) : 0,
          checkpointIndex: this.raceCheckpointIdx,
          totalCheckpoints: RACE_CHECKPOINTS.length,
          elapsedMs: this.raceActive && performance.now() > this.raceStartAt ? Math.round(performance.now() - this.raceStartAt) : 0,
          bestMs: this.raceBestMs,
          nextGate:
            this.raceActive && RACE_CHECKPOINTS[this.raceCheckpointIdx]
              ? { x: RACE_CHECKPOINTS[this.raceCheckpointIdx].x, y: 0, z: RACE_CHECKPOINTS[this.raceCheckpointIdx].z }
              : null,
        },
        treasure: {
          collected: this.collectedTreasures.size,
          total: TREASURE_LOCATIONS.length,
        },
        worldEvent: this.activeWorldEvent,
        interactPrompt,
        blips,
        hitMarkerAt: this.hitMarkerAt,
        hitKill: this.hitKill,
        aiming: this.currentAiming,
        cameraMode: this.cameraSystem.getMode(),
      });
    }
  }

  dispose(): void {
    this.disposed = true;
    this.sound.dispose();
    this.fx.dispose();
    this.population.dispose();
    this.inputSystem.dispose();
    this.cameraSystem.dispose();
    this.clearDynamicEntities();
    if (this.connection) {
      void this.connection.disconnect();
      this.connection = null;
    }
    this.city.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
