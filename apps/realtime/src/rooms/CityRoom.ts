import { Room, type Client } from "@colyseus/core";
import {
  EMOTES,
  INITIAL_VEHICLES,
  NETWORK_CONFIG,
  PARKOUR_CHECKPOINTS,
  PHYSICS_CONFIG,
  SPAWN_POINTS,
  TREASURE_LOCATIONS,
  VEHICLE_SPECS,
  vehicleSeatCapacity,
  vehicleSeatPosition,
  WEAPONS,
  pickWorldEvent,
  sanitizeAvatarColor,
  sanitizeChatText,
  sanitizeDisplayName,
  stepCharacterPhysics,
  stepVehiclePhysics,
  type KinematicState,
  type VehiclePhysicsState,
} from "@lifeverse/game-config";
import {
  MSG_TYPES,
  type ActiveWorldEvent,
  type ChatMessage,
  type ChatSendMessage,
  type CallSignal,
  type DirectMessage,
  type EmoteId,
  type EmoteMessage,
  type GameEvent,
  type HitReportMessage,
  type JoinOptions,
  type PlayerInput,
  type ShootMessage,
  type VehicleInput,
  type VehicleKind,
  type WeaponId,
} from "@lifeverse/shared-types";
import { CityState, PlayerSchema, VehicleSchema } from "../schemas/CityState.js";

const VALID_EMOTES = new Set<string>(EMOTES.map((e) => e.id));
const VALID_WEAPONS = new Set<string>(Object.keys(WEAPONS));

interface PlayerRuntime {
  kinematic: KinematicState;
  moveX: number;
  moveZ: number;
  sprint: boolean;
  pendingJump: boolean;
  yaw: number;
  lastSeq: number;
  lastInputAt: number;
  lastChatAt: number;
  lastEmoteAt: number;
  lastShotAt: number;
  lastHitReportAt: number;
  lastHonkAt: number;
  emoteUntil: number;
  activeEmote: EmoteId | "";
  respawnAt: number;
}

interface VehicleRuntime {
  phys: VehiclePhysicsState;
  throttle: number;
  steer: number;
  brake: boolean;
  boost: boolean;
  lastInputAt: number;
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(min, Math.min(max, val));
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export class CityRoom extends Room<CityState> {
  private lastDirectAt = new Map<string, number>();
  private runtimes = new Map<string, PlayerRuntime>();
  private vehicleRuntimes = new Map<string, VehicleRuntime>();
  private chatHistory: ChatMessage[] = [];
  private spawnCounter = 0;
  private activeWorldEvent: ActiveWorldEvent | null = null;
  private nextEventAt = Date.now() + 25_000;

  override onCreate(options?: { maxPlayers?: number }): void {
    const requestedMax = Number(options?.maxPlayers ?? NETWORK_CONFIG.DEFAULT_MAX_PLAYERS);
    const maxPlayers = Math.max(
      2,
      Math.min(
        NETWORK_CONFIG.HARD_MAX_PLAYERS,
        Number.isFinite(requestedMax) ? requestedMax : NETWORK_CONFIG.DEFAULT_MAX_PLAYERS
      )
    );

    this.maxClients = maxPlayers;
    this.patchRate = NETWORK_CONFIG.PATCH_RATE_MS;

    const state = new CityState();
    state.maxPlayers = maxPlayers;
    state.worldName = "LIFEVERSE — Open City";
    state.serverTime = Date.now();
    this.setState(state);

    // Spawn all shared vehicles across the city map
    for (const def of INITIAL_VEHICLES) {
      const spec = VEHICLE_SPECS[def.kind];
      const veh = new VehicleSchema();
      veh.id = def.id;
      veh.kind = def.kind;
      veh.name = spec.label;
      veh.color = def.color;
      veh.x = def.x;
      veh.y = def.y;
      veh.z = def.z;
      veh.rotationY = def.rotationY;
      veh.speed = 0;
      veh.steerAngle = 0;
      veh.boosting = false;
      veh.driverId = "";
      this.state.vehicles.set(def.id, veh);

      this.vehicleRuntimes.set(def.id, {
        phys: {
          x: def.x,
          y: def.y,
          z: def.z,
          rotationY: def.rotationY,
          speed: 0,
          steerAngle: 0,
          boosting: false,
        },
        throttle: 0,
        steer: 0,
        brake: false,
        boost: false,
        lastInputAt: Date.now(),
      });
    }

    this.registerMessageHandlers();

    this.setSimulationInterval(
      (deltaTime) => this.stepSimulation(deltaTime),
      1000 / NETWORK_CONFIG.SERVER_TICK_RATE
    );

    console.log(
      `[CityRoom ${this.roomId}] created (maxClients=${maxPlayers}, vehicles=${this.state.vehicles.size})`
    );
  }

  private registerMessageHandlers(): void {
    this.onMessage<{ to: string; text?: string; shareLocation?: boolean }>(MSG_TYPES.DIRECT_MESSAGE, (client, payload) => {
      const sender = this.state.players.get(client.sessionId);
      const target = typeof payload?.to === "string"
        ? this.clients.find((c) => c.sessionId === payload.to && c.sessionId !== client.sessionId)
        : undefined;
      const text = payload?.shareLocation === true ? "Shared a game location." :
        typeof payload?.text === "string" ? sanitizeChatText(payload.text).slice(0, 180) : "";
      const now = Date.now();
      if (!sender || !target || !text || now - (this.lastDirectAt.get(client.sessionId) ?? 0) < 400) return;
      this.lastDirectAt.set(client.sessionId, now);
      const message: DirectMessage = {
        id: makeId("dm"), senderId: client.sessionId, recipientId: target.sessionId,
        senderName: sender.name, text, timestamp: now,
        ...(payload.shareLocation === true ? { location: { x: sender.x, z: sender.z } } : {}),
      };
      target.send(MSG_TYPES.DIRECT_MESSAGE, message);
      client.send(MSG_TYPES.DIRECT_MESSAGE, message);
    });

    this.onMessage<CallSignal>(MSG_TYPES.CALL_SIGNAL, (client, payload) => {
      const sender = this.state.players.get(client.sessionId);
      if (!sender || !payload || typeof payload.to !== "string" ||
          typeof payload.callId !== "string" || payload.callId.length > 100 ||
          !["offer", "answer", "end", "decline"].includes(payload.kind)) return;
      if ((payload.kind === "offer" || payload.kind === "answer") &&
          (typeof payload.sdp !== "string" || payload.sdp.length > 64_000)) return;
      const target = this.clients.find((c) => c.sessionId === payload.to && c.sessionId !== client.sessionId);
      target?.send(MSG_TYPES.CALL_SIGNAL, {
        from: client.sessionId, senderName: sender.name, callId: payload.callId,
        kind: payload.kind, sdp: payload.sdp,
      });
    });
    this.onMessage<PlayerInput>(MSG_TYPES.INPUT, (client, payload) => {
      const rt = this.runtimes.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      if (!rt || !player || !payload || typeof payload !== "object") return;

      const seq = Number(payload.sequence);
      if (!Number.isFinite(seq) || seq < rt.lastSeq) return;

      rt.lastSeq = seq;
      rt.moveX = clamp(Number(payload.moveX), -1, 1);
      rt.moveZ = clamp(Number(payload.moveZ), -1, 1);
      rt.sprint = Boolean(payload.sprint);
      if (payload.jump) rt.pendingJump = true;
      if (Number.isFinite(payload.yaw)) rt.yaw = payload.yaw;
      if (typeof payload.weapon === "string" && VALID_WEAPONS.has(payload.weapon)) {
        player.weapon = payload.weapon;
      }
      // Smooth client-predicted position sync (sanity-checked within world bounds & max speed delta)
      if (!player.vehicleId && payload.pos && Number.isFinite(payload.pos.x) && Number.isFinite(payload.pos.z)) {
        const px = clamp(payload.pos.x, -725, 725);
        const py = clamp(payload.pos.y, -12, 160);
        const pz = clamp(payload.pos.z, -695, 695);
        if (Math.hypot(px - rt.kinematic.x, pz - rt.kinematic.z) < 40) {
          rt.kinematic.x = px;
          rt.kinematic.y = py;
          rt.kinematic.z = pz;
          rt.kinematic.grounded = Boolean(payload.grounded ?? rt.kinematic.grounded);
          player.x = px;
          player.y = py;
          player.z = pz;
          player.grounded = rt.kinematic.grounded;
          player.rotationY = rt.yaw;
          if (payload.animation) player.animation = payload.animation;
        }
      }
      rt.lastInputAt = Date.now();
    });

    this.onMessage<{ x: number; y: number; z: number; rotY?: number }>(MSG_TYPES.TELEPORT_SYNC, (client, payload) => {
      const rt = this.runtimes.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      if (!rt || !player || !payload) return;
      if (player.vehicleId && player.seatIndex !== 0) return;
      const px = clamp(Number(payload.x), -725, 725);
      const py = clamp(Number(payload.y), -12, 160);
      const pz = clamp(Number(payload.z), -695, 695);
      if (player.vehicleId) {
        const vrt = this.vehicleRuntimes.get(player.vehicleId);
        const veh = this.state.vehicles.get(player.vehicleId);
        if (vrt && veh) {
          vrt.phys.x = px;
          vrt.phys.y = py;
          vrt.phys.z = pz;
          vrt.phys.speed = 0;
          if (Number.isFinite(payload.rotY)) vrt.phys.rotationY = Number(payload.rotY);
          veh.x = px;
          veh.y = py;
          veh.z = pz;
          veh.speed = 0;
          veh.rotationY = vrt.phys.rotationY;
        }
      }
      rt.kinematic.x = px;
      rt.kinematic.y = py;
      rt.kinematic.z = pz;
      rt.kinematic.vy = 0;
      player.x = px;
      player.y = py;
      player.z = pz;
      if (Number.isFinite(payload.rotY)) {
        rt.yaw = Number(payload.rotY);
        player.rotationY = rt.yaw;
      }
    });

    this.onMessage<{ kind: VehicleKind; color?: string }>(MSG_TYPES.SPAWN_VEHICLE, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || !payload?.kind || !VEHICLE_SPECS[payload.kind]) return;
      const spec = VEHICLE_SPECS[payload.kind];
      const vid = `spawn_${client.sessionId.slice(0, 5)}_${Date.now().toString(36).slice(-4)}`;
      const sx = clamp(player.x + Math.sin(player.rotationY) * 5.2, -715, 715);
      const sz = clamp(player.z + Math.cos(player.rotationY) * 5.2, -685, 685);
      const col = sanitizeAvatarColor(String(payload.color ?? player.color));

      const veh = new VehicleSchema();
      veh.id = vid;
      veh.kind = payload.kind;
      veh.name = spec.label;
      veh.color = col;
      veh.x = sx;
      veh.y = 0;
      veh.z = sz;
      veh.rotationY = player.rotationY;
      this.state.vehicles.set(vid, veh);
      this.vehicleRuntimes.set(vid, {
        phys: { x: sx, y: 0, z: sz, rotationY: player.rotationY, speed: 0, steerAngle: 0, boosting: false },
        throttle: 0,
        steer: 0,
        brake: false,
        boost: false,
        lastInputAt: Date.now(),
      });
    });

    this.onMessage<VehicleInput>(MSG_TYPES.VEHICLE_INPUT, (client, payload) => {
      if (!payload || typeof payload !== "object" || typeof payload.vehicleId !== "string") return;
      const veh = this.state.vehicles.get(payload.vehicleId);
      const vrt = this.vehicleRuntimes.get(payload.vehicleId);
      if (!veh || !vrt || veh.driverId !== client.sessionId) return;

      vrt.throttle = clamp(Number(payload.throttle), -1, 1);
      vrt.steer = clamp(Number(payload.steer), -1, 1);
      vrt.brake = Boolean(payload.brake);
      vrt.boost = Boolean(payload.boost);
      if (payload.pos && Number.isFinite(payload.pos.x) && Number.isFinite(payload.pos.z)) {
        const px = clamp(payload.pos.x, -725, 725);
        const py = clamp(payload.pos.y, -2, 160);
        const pz = clamp(payload.pos.z, -695, 695);
        if (Math.hypot(px - vrt.phys.x, pz - vrt.phys.z) < 60) {
          vrt.phys.x = px;
          vrt.phys.y = py;
          vrt.phys.z = pz;
          if (Number.isFinite(payload.rotY)) vrt.phys.rotationY = Number(payload.rotY);
          if (Number.isFinite(payload.speed)) vrt.phys.speed = Number(payload.speed);
          vrt.phys.drifting = Boolean(payload.drifting);
          vrt.phys.airborne = Boolean(payload.airborne);
          veh.x = px;
          veh.y = py;
          veh.z = pz;
          veh.rotationY = vrt.phys.rotationY;
          veh.speed = vrt.phys.speed;
          veh.drifting = vrt.phys.drifting;
          veh.airborne = vrt.phys.airborne;
        }
      }
      vrt.lastInputAt = Date.now();
    });

    this.onMessage<{ vehicleId: string }>(MSG_TYPES.VEHICLE_ENTER, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      const rt = this.runtimes.get(client.sessionId);
      if (!player || !rt || typeof payload?.vehicleId !== "string") return;
      if (player.vehicleId) return;

      const veh = this.state.vehicles.get(payload.vehicleId);
      if (!veh) return;

      const dist = Math.hypot(player.x - veh.x, player.z - veh.z);
      if (dist > 7.5) return;

      const occupied = new Set<number>();
      this.state.players.forEach((p) => { if (p.vehicleId === veh.id) occupied.add(p.seatIndex); });
      let seat = 0;
      while (occupied.has(seat) && seat < vehicleSeatCapacity(veh.kind as VehicleKind)) seat++;
      if (seat >= vehicleSeatCapacity(veh.kind as VehicleKind)) return;
      if (seat === 0) veh.driverId = client.sessionId;
      player.vehicleId = veh.id;
      player.seatIndex = seat;
      rt.moveX = 0;
      rt.moveZ = 0;
      rt.activeEmote = "";
      player.emote = "";
      const spec = VEHICLE_SPECS[veh.kind as VehicleKind];
      player.animation = spec?.isAircraft
        ? "drive_heli"
        : spec?.isWatercraft
        ? "drive_boat"
        : spec?.isBike
        ? "drive_bike"
        : "drive_car";
    });

    this.onMessage(MSG_TYPES.VEHICLE_EXIT, (client) => {
      this.exitVehicle(client.sessionId);
    });

    this.onMessage<{ vehicleId?: string }>(MSG_TYPES.HONK, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      const rt = this.runtimes.get(client.sessionId);
      if (!player || !rt) return;
      const now = Date.now();
      if (now - rt.lastHonkAt < 600) return;
      rt.lastHonkAt = now;

      const vid = player.vehicleId || payload?.vehicleId || "";
      const veh = vid ? this.state.vehicles.get(vid) : undefined;
      if (!veh) return;

      this.broadcast(MSG_TYPES.EVENT, {
        type: "HONK",
        vehicleId: veh.id,
        position: { x: veh.x, y: veh.y, z: veh.z },
      } satisfies GameEvent);
    });

    this.onMessage<{ weapon: WeaponId }>(MSG_TYPES.WEAPON_SET, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || typeof payload?.weapon !== "string") return;
      if (VALID_WEAPONS.has(payload.weapon)) {
        player.weapon = payload.weapon;
      }
    });

    this.onMessage<ShootMessage>(MSG_TYPES.SHOOT, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      const rt = this.runtimes.get(client.sessionId);
      if (!player || !rt || !payload || typeof payload !== "object") return;
      if (typeof payload.weapon !== "string" || !VALID_WEAPONS.has(payload.weapon)) return;
      const cfg = WEAPONS[payload.weapon as WeaponId];
      if (!cfg || cfg.id === "none") return;

      const now = Date.now();
      if (now - rt.lastShotAt < Math.max(60, cfg.fireRateMs * 0.72)) return;
      rt.lastShotAt = now;

      const ox = clamp(Number(payload.origin?.x), -730, 730);
      const oy = clamp(Number(payload.origin?.y), -12, 160);
      const oz = clamp(Number(payload.origin?.z), -700, 700);
      const dx = Number(payload.direction?.x);
      const dy = Number(payload.direction?.y);
      const dz = Number(payload.direction?.z);
      const dLen = Math.hypot(dx, dy, dz);
      if (!Number.isFinite(dLen) || dLen < 0.01) return;

      this.broadcast(
        MSG_TYPES.EVENT,
        {
          type: "SHOT_FIRED",
          sessionId: client.sessionId,
          weapon: cfg.id,
          origin: { x: ox, y: oy, z: oz },
          direction: { x: dx / dLen, y: dy / dLen, z: dz / dLen },
        } satisfies GameEvent,
        { except: client }
      );
    });

    this.onMessage<HitReportMessage>(MSG_TYPES.HIT_REPORT, (client, payload) => {
      const attacker = this.state.players.get(client.sessionId);
      const rt = this.runtimes.get(client.sessionId);
      if (!attacker || !rt || !payload || typeof payload !== "object") return;

      const now = Date.now();
      if (now - rt.lastHitReportAt < 55) return;
      rt.lastHitReportAt = now;

      if (payload.kind === "drone") {
        attacker.score += 100;
        return;
      }

      if (payload.kind === "player" && typeof payload.targetId === "string" && payload.targetId !== client.sessionId) {
        const target = this.state.players.get(payload.targetId);
        const trt = this.runtimes.get(payload.targetId);
        if (!target || !trt) return;
        const dmg = clamp(Number(payload.damage), 5, 45);
        target.hp = Math.max(0, target.hp - dmg);
        let ko = false;
        if (target.hp <= 0) {
          ko = true;
          attacker.score += 250;
          target.hp = target.maxHp;
          this.exitVehicle(target.sessionId);
          const sp = SPAWN_POINTS[Math.floor(Math.random() * SPAWN_POINTS.length)];
          trt.kinematic = { x: sp.x, y: sp.y, z: sp.z, vy: 0, grounded: true };
          target.x = sp.x;
          target.y = sp.y;
          target.z = sp.z;

          this.pushChatMessage({
            id: makeId("ko"),
            sessionId: "system",
            senderName: "ARENA",
            senderColor: "#F43F5E",
            text: `${attacker.name} tagged out ${target.name}! (+250)`,
            timestamp: now,
            kind: "system",
          });
        }
        this.broadcast(MSG_TYPES.EVENT, {
          type: "PLAYER_HIT",
          targetId: target.sessionId,
          attackerName: attacker.name,
          damage: dmg,
          hp: target.hp,
          ko,
        } satisfies GameEvent);
      }
    });

    this.onMessage<ChatSendMessage>(MSG_TYPES.CHAT, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      const rt = this.runtimes.get(client.sessionId);
      if (!player || !rt || !payload || typeof payload.text !== "string") return;

      const now = Date.now();
      if (now - rt.lastChatAt < NETWORK_CONFIG.CHAT_MIN_INTERVAL_MS) {
        this.sendEvent(client, {
          type: "RATE_LIMITED",
          message: "Slow down a bit before sending another message.",
        });
        return;
      }

      const text = sanitizeChatText(payload.text);
      if (!text) return;
      rt.lastChatAt = now;

      this.pushChatMessage({
        id: makeId("msg"),
        sessionId: client.sessionId,
        senderName: player.name,
        senderColor: player.color,
        text,
        timestamp: now,
        kind: "chat",
      });
    });

    this.onMessage<EmoteMessage>(MSG_TYPES.EMOTE, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      const rt = this.runtimes.get(client.sessionId);
      if (!player || !rt || !payload || typeof payload.emote !== "string") return;
      if (player.vehicleId) return;
      if (!VALID_EMOTES.has(payload.emote)) return;

      const now = Date.now();
      if (now - rt.lastEmoteAt < 650) return;

      rt.lastEmoteAt = now;
      rt.activeEmote = payload.emote as EmoteId;
      rt.emoteUntil = now + NETWORK_CONFIG.EMOTE_DURATION_MS;
      player.emote = payload.emote;
      player.animation = payload.emote;

      this.broadcast(MSG_TYPES.EVENT, {
        type: "PLAYER_EMOTE",
        sessionId: client.sessionId,
        emote: payload.emote as EmoteId,
      } satisfies GameEvent);
    });

    this.onMessage<{ clientTime: number }>(MSG_TYPES.PING, (client, payload) => {
      client.send(MSG_TYPES.PONG, {
        clientTime: Number(payload?.clientTime ?? 0),
        serverTime: Date.now(),
      });
    });

    this.onMessage<{ elapsedMs: number }>(MSG_TYPES.RACE_COMPLETE, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      const elapsedMs = Math.max(4000, Math.round(Number(payload?.elapsedMs ?? 0)));
      player.score += 600;
      this.pushChatMessage({
        id: makeId("race"),
        sessionId: "system",
        senderName: "GRAND PRIX",
        senderColor: "#22D3EE",
        text: `🏁 ${player.name} finished the Grand Prix Street Race in ${(elapsedMs / 1000).toFixed(2)}s! (+600)`,
        timestamp: Date.now(),
        kind: "system",
      });
      this.broadcast(MSG_TYPES.EVENT, {
        type: "RACE_COMPLETE",
        sessionId: client.sessionId,
        name: player.name,
        elapsedMs,
      } satisfies GameEvent);
    });

    this.onMessage<{ count: number }>(MSG_TYPES.TREASURE_CLAIM, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      const count = Math.max(1, Math.min(TREASURE_LOCATIONS.length, Number(payload?.count ?? 1)));
      player.score += count === TREASURE_LOCATIONS.length ? 500 : 80;
      if (count === TREASURE_LOCATIONS.length) {
        this.pushChatMessage({
          id: makeId("tr"),
          sessionId: "system",
          senderName: "TREASURE",
          senderColor: "#FBBF24",
          text: `💎 ${player.name} collected ALL ${TREASURE_LOCATIONS.length} Golden Relics! (+500)`,
          timestamp: Date.now(),
          kind: "system",
        });
      }
      this.broadcast(MSG_TYPES.EVENT, {
        type: "TREASURE_FOUND",
        sessionId: client.sessionId,
        name: player.name,
        count,
        total: TREASURE_LOCATIONS.length,
      } satisfies GameEvent);
    });

    this.onMessage(MSG_TYPES.TRIGGER_WORLD_EVENT, () => {
      this.launchRandomWorldEvent();
    });

    this.onMessage(MSG_TYPES.PARKOUR_RESET, (client) => {
      const player = this.state.players.get(client.sessionId);
      const rt = this.runtimes.get(client.sessionId);
      if (!player || !rt) return;

      this.exitVehicle(client.sessionId);
      const sp = PARKOUR_CHECKPOINTS.startPos;
      rt.kinematic.x = sp.x;
      rt.kinematic.y = sp.y + 0.55;
      rt.kinematic.z = sp.z;
      rt.kinematic.vy = 0;
      rt.kinematic.grounded = true;
      player.x = rt.kinematic.x;
      player.y = rt.kinematic.y;
      player.z = rt.kinematic.z;
      player.parkourActive = true;
      player.parkourStartTime = Date.now();
    });
  }

  private exitVehicle(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    const rt = this.runtimes.get(sessionId);
    if (!player || !rt || !player.vehicleId) return;

    const veh = this.state.vehicles.get(player.vehicleId);
    const vrt = this.vehicleRuntimes.get(player.vehicleId);
    if (veh) {
      if (veh.driverId === sessionId) {
        veh.driverId = "";
        if (vrt) {
          vrt.throttle = 0;
          vrt.steer = 0;
          vrt.brake = false;
          vrt.boost = false;
        }
      }
      // Step player out to the left side of the vehicle
      const exitX = veh.x - Math.cos(veh.rotationY) * 2.2;
      const exitZ = veh.z + Math.sin(veh.rotationY) * 2.2;
      rt.kinematic.x = exitX;
      rt.kinematic.y = 0.08;
      rt.kinematic.z = exitZ;
      rt.kinematic.vy = 0;
      rt.kinematic.grounded = true;
      player.x = exitX;
      player.y = 0.08;
      player.z = exitZ;
    }

    player.vehicleId = "";
    player.seatIndex = -1;
    player.animation = "idle";
  }

  override onJoin(client: Client, options?: Partial<JoinOptions>): void {
    const safeName = sanitizeDisplayName(String(options?.name ?? "Explorer"));
    const safeColor = sanitizeAvatarColor(String(options?.color ?? "#3B82F6"));

    const spawn = SPAWN_POINTS[this.spawnCounter % SPAWN_POINTS.length];
    this.spawnCounter += 1;

    const player = new PlayerSchema();
    player.sessionId = client.sessionId;
    player.name = safeName;
    player.color = safeColor;
    player.x = spawn.x;
    player.y = spawn.y;
    player.z = spawn.z;
    player.rotationY = Math.PI;
    player.animation = "idle";
    player.grounded = true;
    player.weapon = "pulse";
    player.hp = 100;
    player.maxHp = 100;
    player.score = 0;

    this.state.players.set(client.sessionId, player);
    this.state.playerCount = this.state.players.size;

    const now = Date.now();
    this.runtimes.set(client.sessionId, {
      kinematic: { x: spawn.x, y: spawn.y, z: spawn.z, vy: 0, grounded: true },
      moveX: 0,
      moveZ: 0,
      sprint: false,
      pendingJump: false,
      yaw: Math.PI,
      lastSeq: 0,
      lastInputAt: now,
      lastChatAt: 0,
      lastEmoteAt: 0,
      lastShotAt: 0,
      lastHitReportAt: 0,
      lastHonkAt: 0,
      emoteUntil: 0,
      activeEmote: "",
      respawnAt: 0,
    });

    client.send(MSG_TYPES.CHAT_HISTORY, this.chatHistory);

    this.pushChatMessage({
      id: makeId("sys"),
      sessionId: "system",
      senderName: "LIFEVERSE",
      senderColor: "#22D3EE",
      text: `${safeName} entered the city.`,
      timestamp: now,
      kind: "system",
    });

    this.broadcast(MSG_TYPES.EVENT, {
      type: "PLAYER_JOINED",
      sessionId: client.sessionId,
      name: safeName,
    } satisfies GameEvent);

    if (this.activeWorldEvent && this.activeWorldEvent.endsAt > Date.now()) {
      client.send(MSG_TYPES.EVENT, {
        type: "WORLD_EVENT",
        event: this.activeWorldEvent,
      } satisfies GameEvent);
    }
  }

  private launchRandomWorldEvent(): void {
    const ev = pickWorldEvent();
    this.activeWorldEvent = ev;
    this.nextEventAt = ev.endsAt + 12_000;
    this.broadcast(MSG_TYPES.EVENT, {
      type: "WORLD_EVENT",
      event: ev,
    } satisfies GameEvent);
    this.pushChatMessage({
      id: makeId("ev"),
      sessionId: "system",
      senderName: "CITY EVENT",
      senderColor: ev.color,
      text: `${ev.title} — ${ev.subtitle}`,
      timestamp: Date.now(),
      kind: "system",
    });
  }

  override onLeave(client: Client): void {
    this.lastDirectAt.delete(client.sessionId);
    this.exitVehicle(client.sessionId);
    const player = this.state.players.get(client.sessionId);
    const name = player?.name ?? "Explorer";

    this.state.players.delete(client.sessionId);
    this.runtimes.delete(client.sessionId);
    this.state.playerCount = this.state.players.size;

    this.pushChatMessage({
      id: makeId("sys"),
      sessionId: "system",
      senderName: "LIFEVERSE",
      senderColor: "#94A3B8",
      text: `${name} left the city.`,
      timestamp: Date.now(),
      kind: "system",
    });

    this.broadcast(MSG_TYPES.EVENT, {
      type: "PLAYER_LEFT",
      sessionId: client.sessionId,
      name,
    } satisfies GameEvent);
  }

  private stepSimulation(deltaTimeMs: number): void {
    const dt = Math.min(deltaTimeMs / 1000, PHYSICS_CONFIG.MAX_DT);
    const now = Date.now();
    this.state.serverTime = now;

    // 1. Step vehicles (only integrate server physics when no driver is actively syncing client pos)
    for (const [vid, vrt] of this.vehicleRuntimes.entries()) {
      const veh = this.state.vehicles.get(vid);
      if (!veh) continue;

      const spec = VEHICLE_SPECS[veh.kind as VehicleKind];
      const stale = now - vrt.lastInputAt > 500 || !veh.driverId;
      if (stale) {
        stepVehiclePhysics(vrt.phys, spec, 0, 0, false, false, dt);
        veh.x = vrt.phys.x;
        veh.y = vrt.phys.y;
        veh.z = vrt.phys.z;
        veh.rotationY = vrt.phys.rotationY;
        veh.speed = vrt.phys.speed;
        veh.steerAngle = vrt.phys.steerAngle;
        veh.boosting = vrt.phys.boosting;
        veh.drifting = Boolean(vrt.phys.drifting);
        veh.airborne = Boolean(vrt.phys.airborne);
      } else {
        veh.boosting = vrt.boost && Math.abs(vrt.phys.speed) > 2;
        veh.steerAngle = vrt.steer * 0.5;
      }
    }

    // Gentle vehicle-to-vehicle bumper collision pushback
    const vList = Array.from(this.vehicleRuntimes.entries());
    for (let i = 0; i < vList.length; i++) {
      for (let j = i + 1; j < vList.length; j++) {
        const [, a] = vList[i];
        const [, b] = vList[j];
        const dx = b.phys.x - a.phys.x;
        const dz = b.phys.z - a.phys.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.01 && dist < 3.4 && Math.abs(a.phys.y - b.phys.y) < 1.5) {
          const push = (3.4 - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          a.phys.x -= nx * push;
          a.phys.z -= nz * push;
          b.phys.x += nx * push;
          b.phys.z += nz * push;
          a.phys.speed *= 0.72;
          b.phys.speed *= 0.72;
        }
      }
    }

    // Scheduled dynamic world events
    if (this.state.playerCount > 0 && now >= this.nextEventAt) {
      this.launchRandomWorldEvent();
    }

    // 2. Step players
    for (const [sessionId, rt] of this.runtimes.entries()) {
      const player = this.state.players.get(sessionId);
      if (!player) continue;

      if (player.vehicleId) {
        const veh = this.state.vehicles.get(player.vehicleId);
        if (veh) {
          const spec = VEHICLE_SPECS[veh.kind as VehicleKind];
          const seat = vehicleSeatPosition(veh.kind as VehicleKind, Math.max(0, player.seatIndex),
            { x: veh.x, y: veh.y, z: veh.z }, veh.rotationY);
          player.x = seat.x;
          player.y = seat.y;
          player.z = seat.z;
          player.rotationY = veh.rotationY;
          player.animation = spec?.isAircraft ? "drive_heli" : spec?.isWatercraft ? "drive_boat" : spec?.isBike ? "drive_bike" : "drive_car";
          player.grounded = true;
          rt.kinematic.x = player.x;
          rt.kinematic.y = player.y;
          rt.kinematic.z = player.z;
          continue;
        }
        player.vehicleId = "";
        player.seatIndex = -1;
      }

      const stale = now - rt.lastInputAt > 450;
      if (stale) {
        stepCharacterPhysics(rt.kinematic, 0, 0, false, rt.pendingJump, dt);
        rt.pendingJump = false;
        player.x = rt.kinematic.x;
        player.y = rt.kinematic.y;
        player.z = rt.kinematic.z;
        player.grounded = rt.kinematic.grounded;
      } else {
        rt.pendingJump = false;
      }
      player.lastSeq = rt.lastSeq;

      const moving = !stale && Math.hypot(rt.moveX, rt.moveZ) > 0.08;
      if (moving && rt.activeEmote) {
        rt.activeEmote = "";
        rt.emoteUntil = 0;
        player.emote = "";
      }

      if (rt.activeEmote && now >= rt.emoteUntil) {
        rt.activeEmote = "";
        player.emote = "";
      }

      if (rt.activeEmote) {
        player.animation = rt.activeEmote;
      } else if (stale) {
        player.animation = "idle";
      }

      this.checkParkourProgress(player, rt, now);
    }
  }

  private checkParkourProgress(player: PlayerSchema, rt: PlayerRuntime, now: number): void {
    const startDist = Math.hypot(
      rt.kinematic.x - PARKOUR_CHECKPOINTS.startPos.x,
      rt.kinematic.z - PARKOUR_CHECKPOINTS.startPos.z
    );
    if (
      startDist <= PARKOUR_CHECKPOINTS.startRadius &&
      rt.kinematic.y <= 1.2 &&
      !player.parkourActive
    ) {
      player.parkourActive = true;
      player.parkourStartTime = now;
    }

    if (player.parkourActive) {
      const finishDist = Math.hypot(
        rt.kinematic.x - PARKOUR_CHECKPOINTS.finishPos.x,
        rt.kinematic.z - PARKOUR_CHECKPOINTS.finishPos.z
      );
      if (
        finishDist <= PARKOUR_CHECKPOINTS.finishRadius &&
        Math.abs(rt.kinematic.y - PARKOUR_CHECKPOINTS.finishPos.y) <= 1.5
      ) {
        const elapsedMs = Math.max(100, now - player.parkourStartTime);
        player.parkourActive = false;
        player.parkourStartTime = 0;
        player.score += 500;

        if (player.parkourBestMs === 0 || elapsedMs < player.parkourBestMs) {
          player.parkourBestMs = elapsedMs;
        }

        const seconds = (elapsedMs / 1000).toFixed(2);
        this.pushChatMessage({
          id: makeId("pk"),
          sessionId: "system",
          senderName: "PARKOUR",
          senderColor: "#FBBF24",
          text: `${player.name} conquered Sky Parkour in ${seconds}s! (+500)`,
          timestamp: now,
          kind: "system",
        });

        this.broadcast(MSG_TYPES.EVENT, {
          type: "PARKOUR_COMPLETE",
          sessionId: player.sessionId,
          name: player.name,
          elapsedMs,
        } satisfies GameEvent);
      }
    }
  }

  private pushChatMessage(message: ChatMessage): void {
    this.chatHistory.push(message);
    if (this.chatHistory.length > NETWORK_CONFIG.CHAT_HISTORY_LIMIT) {
      this.chatHistory.shift();
    }
    this.broadcast(MSG_TYPES.CHAT, message);
  }

  private sendEvent(client: Client, event: GameEvent): void {
    client.send(MSG_TYPES.EVENT, event);
  }
}
