import { Client, Room, getStateCallbacks } from "colyseus.js";
import {
  MSG_TYPES,
  ROOM_NAMES,
  type ChatMessage,
  type CallSignal,
  type DirectMessage,
  type ReceivedCallSignal,
  type EmoteId,
  type GameEvent,
  type HitReportMessage,
  type JoinOptions,
  type PlayerInput,
  type PlayerSnapshot,
  type RoomStatus,
  type ShootMessage,
  type VehicleInput,
  type VehicleKind,
  type VehicleSnapshot,
  type WeaponId,
} from "@lifeverse/shared-types";

export interface ConnectionCallbacks {
  onStatus: (status: RoomStatus) => void;
  onPlayerAdd: (player: PlayerSnapshot, isLocal: boolean) => void;
  onPlayerUpdate: (
    player: PlayerSnapshot,
    isLocal: boolean,
    parkourActive: boolean,
    parkourStartTime: number,
    parkourBestMs: number
  ) => void;
  onPlayerRemove: (sessionId: string) => void;
  onVehicleAdd: (vehicle: VehicleSnapshot) => void;
  onVehicleUpdate: (vehicle: VehicleSnapshot) => void;
  onVehicleRemove: (vehicleId: string) => void;
  onChatHistory: (messages: ChatMessage[]) => void;
  onChatMessage: (message: ChatMessage) => void;
  onDirectMessage: (message: DirectMessage) => void;
  onCallSignal: (signal: ReceivedCallSignal) => void;
  onEvent: (event: GameEvent) => void;
}

interface RawPlayerState {
  sessionId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  animation: string;
  emote: string;
  grounded: boolean;
  lastSeq: number;
  parkourActive: boolean;
  parkourStartTime: number;
  parkourBestMs: number;
  vehicleId: string;
  seatIndex: number;
  weapon: string;
  hp: number;
  maxHp: number;
  score: number;
}

interface RawVehicleState {
  id: string;
  kind: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  speed: number;
  steerAngle: number;
  boosting: boolean;
  drifting: boolean;
  airborne: boolean;
  driverId: string;
}

interface RawCityState {
  players: Map<string, RawPlayerState>;
  vehicles: Map<string, RawVehicleState>;
  maxPlayers: number;
  playerCount: number;
}

function toPlayerSnapshot(sessionId: string, raw: RawPlayerState): PlayerSnapshot {
  return {
    sessionId,
    name: raw.name ?? "Explorer",
    color: raw.color ?? "#3B82F6",
    position: { x: raw.x ?? 0, y: raw.y ?? 0, z: raw.z ?? 0 },
    rotationY: raw.rotationY ?? Math.PI,
    animation: (raw.animation ?? "idle") as PlayerSnapshot["animation"],
    emote: raw.emote ?? "",
    grounded: Boolean(raw.grounded ?? true),
    lastSeq: raw.lastSeq ?? 0,
    vehicleId: raw.vehicleId ?? "",
    seatIndex: Number(raw.seatIndex ?? -1),
    weapon: (raw.weapon ?? "pulse") as WeaponId,
    hp: Number(raw.hp ?? 100),
    maxHp: Number(raw.maxHp ?? 100),
    score: Number(raw.score ?? 0),
  };
}

function toVehicleSnapshot(id: string, raw: RawVehicleState): VehicleSnapshot {
  return {
    id,
    kind: (raw.kind ?? "supercar") as VehicleKind,
    name: raw.name ?? "Car",
    color: raw.color ?? "#06B6D4",
    position: { x: raw.x ?? 0, y: raw.y ?? 0, z: raw.z ?? 0 },
    rotationY: Number(raw.rotationY ?? 0),
    speed: Number(raw.speed ?? 0),
    steerAngle: Number(raw.steerAngle ?? 0),
    boosting: Boolean(raw.boosting),
    drifting: Boolean(raw.drifting),
    airborne: Boolean(raw.airborne),
    driverId: raw.driverId ?? "",
  };
}

export class GameConnection {
  private client: Client;
  private room: Room<RawCityState> | null = null;
  private callbacks: ConnectionCallbacks;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private status: RoomStatus = {
    roomId: "",
    connected: false,
    connecting: false,
    playerCount: 0,
    maxPlayers: 16,
    pingMs: null,
    error: null,
  };

  constructor(serverUrl: string, callbacks: ConnectionCallbacks) {
    this.client = new Client(serverUrl);
    this.callbacks = callbacks;
  }

  get sessionId(): string {
    return this.room?.sessionId ?? "";
  }

  async connect(options: JoinOptions): Promise<void> {
    this.updateStatus({ connecting: true, error: null });

    try {
      const room = await this.client.joinOrCreate<RawCityState>(ROOM_NAMES.CITY, options);
      this.room = room;

      this.updateStatus({
        roomId: room.roomId,
        connected: true,
        connecting: false,
        error: null,
      });

      const $ = getStateCallbacks(room);

      $(room.state).players.onAdd((player: RawPlayerState, sessionId: string) => {
        const isLocal = sessionId === room.sessionId;
        this.callbacks.onPlayerAdd(toPlayerSnapshot(sessionId, player), isLocal);
        this.updateStatus({
          playerCount: room.state.playerCount || this.countPlayers(room.state),
          maxPlayers: room.state.maxPlayers || 16,
        });

        $(player).onChange(() => {
          this.callbacks.onPlayerUpdate(
            toPlayerSnapshot(sessionId, player),
            isLocal,
            Boolean(player.parkourActive),
            Number(player.parkourStartTime ?? 0),
            Number(player.parkourBestMs ?? 0)
          );
        });
      });

      $(room.state).players.onRemove((_player: RawPlayerState, sessionId: string) => {
        this.callbacks.onPlayerRemove(sessionId);
        this.updateStatus({ playerCount: Math.max(0, this.countPlayers(room.state)) });
      });

      $(room.state).vehicles.onAdd((veh: RawVehicleState, id: string) => {
        this.callbacks.onVehicleAdd(toVehicleSnapshot(id, veh));
        $(veh).onChange(() => {
          this.callbacks.onVehicleUpdate(toVehicleSnapshot(id, veh));
        });
      });

      $(room.state).vehicles.onRemove((_veh: RawVehicleState, id: string) => {
        this.callbacks.onVehicleRemove(id);
      });

      $(room.state).listen("playerCount", (count: number) => {
        this.updateStatus({ playerCount: count });
      });

      $(room.state).listen("maxPlayers", (max: number) => {
        this.updateStatus({ maxPlayers: max });
      });

      room.onMessage(MSG_TYPES.CHAT_HISTORY, (history: ChatMessage[]) => {
        if (Array.isArray(history)) this.callbacks.onChatHistory(history);
      });
      room.onMessage(MSG_TYPES.CHAT, (message: ChatMessage) => {
        this.callbacks.onChatMessage(message);
      });
      room.onMessage(MSG_TYPES.DIRECT_MESSAGE, (message: DirectMessage) => this.callbacks.onDirectMessage(message));
      room.onMessage(MSG_TYPES.CALL_SIGNAL, (signal: ReceivedCallSignal) => this.callbacks.onCallSignal(signal));
      room.onMessage(MSG_TYPES.EVENT, (event: GameEvent) => {
        this.callbacks.onEvent(event);
      });
      room.onMessage(MSG_TYPES.PONG, (payload: { clientTime: number }) => {
        if (payload?.clientTime) {
          this.updateStatus({ pingMs: Math.max(1, Math.round(performance.now() - payload.clientTime)) });
        }
      });

      room.onLeave(() => {
        this.stopPing();
        this.updateStatus({ connected: false, connecting: false, pingMs: null });
      });

      room.onError((code, message) => {
        this.updateStatus({ error: `Connection error (${code}): ${message ?? "Unknown"}` });
      });

      this.startPing();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not connect to multiplayer server.";
      this.updateStatus({ connected: false, connecting: false, error: msg });
      throw err;
    }
  }

  sendInput(input: PlayerInput): void {
    this.room?.send(MSG_TYPES.INPUT, input);
  }
  sendVehicleInput(input: VehicleInput): void {
    this.room?.send(MSG_TYPES.VEHICLE_INPUT, input);
  }
  sendVehicleEnter(vehicleId: string): void {
    this.room?.send(MSG_TYPES.VEHICLE_ENTER, { vehicleId });
  }
  sendVehicleExit(): void {
    this.room?.send(MSG_TYPES.VEHICLE_EXIT);
  }
  sendHonk(vehicleId: string): void {
    this.room?.send(MSG_TYPES.HONK, { vehicleId });
  }
  sendWeaponSet(weapon: WeaponId): void {
    this.room?.send(MSG_TYPES.WEAPON_SET, { weapon });
  }
  sendShoot(msg: ShootMessage): void {
    this.room?.send(MSG_TYPES.SHOOT, msg);
  }
  sendHitReport(msg: HitReportMessage): void {
    this.room?.send(MSG_TYPES.HIT_REPORT, msg);
  }
  sendChat(text: string): void {
    this.room?.send(MSG_TYPES.CHAT, { text });
  }
  sendDirect(to: string, text: string): void {
    this.room?.send(MSG_TYPES.DIRECT_MESSAGE, { to, text });
  }
  shareLocation(to: string): void {
    this.room?.send(MSG_TYPES.DIRECT_MESSAGE, { to, shareLocation: true });
  }
  sendCallSignal(signal: CallSignal): void {
    this.room?.send(MSG_TYPES.CALL_SIGNAL, signal);
  }
  sendEmote(emote: EmoteId): void {
    this.room?.send(MSG_TYPES.EMOTE, { emote });
  }
  sendParkourReset(): void {
    this.room?.send(MSG_TYPES.PARKOUR_RESET);
  }
  sendRaceComplete(elapsedMs: number): void {
    this.room?.send(MSG_TYPES.RACE_COMPLETE, { elapsedMs });
  }
  sendTreasureClaim(count: number): void {
    this.room?.send(MSG_TYPES.TREASURE_CLAIM, { count });
  }
  sendTriggerWorldEvent(): void {
    this.room?.send(MSG_TYPES.TRIGGER_WORLD_EVENT);
  }
  sendTeleportSync(x: number, y: number, z: number, rotY?: number): void {
    this.room?.send(MSG_TYPES.TELEPORT_SYNC, { x, y, z, rotY });
  }
  sendSpawnVehicle(kind: VehicleKind, color?: string): void {
    this.room?.send(MSG_TYPES.SPAWN_VEHICLE, { kind, color });
  }

  async disconnect(): Promise<void> {
    this.stopPing();
    if (this.room) {
      try {
        await this.room.leave();
      } catch {
        // ignore
      }
      this.room = null;
    }
    this.updateStatus({ roomId: "", connected: false, connecting: false, playerCount: 0, pingMs: null });
  }

  private countPlayers(state: RawCityState): number {
    let count = 0;
    state.players.forEach(() => {
      count += 1;
    });
    return count;
  }

  private startPing(): void {
    this.stopPing();
    const send = () => this.room?.send(MSG_TYPES.PING, { clientTime: performance.now() });
    send();
    this.pingTimer = setInterval(send, 3000);
  }

  private stopPing(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private updateStatus(partial: Partial<RoomStatus>): void {
    this.status = { ...this.status, ...partial };
    this.callbacks.onStatus(this.status);
  }
}
