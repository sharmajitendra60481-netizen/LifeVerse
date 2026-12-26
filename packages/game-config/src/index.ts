import type { ActiveWorldEvent, EmoteId, Vec3, VehicleKind, WeaponId, WorldEventId } from "@lifeverse/shared-types";
import { ISLAND_CONFIG, getIslandHeight, getRawIslandHeight, getRiverCenterZ } from "./terrain.ts";

export * from "./terrain.ts";

export const NETWORK_CONFIG = {
  DEFAULT_REALTIME_PORT: 2567,
  DEFAULT_MAX_PLAYERS: 16,
  HARD_MAX_PLAYERS: 20,
  SERVER_TICK_RATE: 20,
  INPUT_SEND_RATE: 20,
  PATCH_RATE_MS: 50,
  MAX_CHAT_LENGTH: 180,
  CHAT_HISTORY_LIMIT: 40,
  CHAT_MIN_INTERVAL_MS: 600,
  MAX_NAME_LENGTH: 20,
  MIN_NAME_LENGTH: 2,
  EMOTE_DURATION_MS: 2200,
  CHAT_BUBBLE_DURATION_MS: 5500,
} as const;

export const PHYSICS_CONFIG = {
  WALK_SPEED: 6.4,
  RUN_SPEED: 11.4,
  GRAVITY: 23.5,
  JUMP_VELOCITY: 10.6,
  PLAYER_RADIUS: 0.42,
  PLAYER_HEIGHT: 1.75,
  STEP_HEIGHT: 0.62,
  WORLD_HALF_SIZE: ISLAND_CONFIG.HALF_SIZE,
  RESPAWN_Y_THRESHOLD: -14,
  FIXED_DT: 1 / 60,
  MAX_DT: 0.05,
  COYOTE_TIME_MS: 140,
  JUMP_BUFFER_MS: 130,
} as const;

export interface AvatarColorPreset {
  id: string;
  label: string;
  hex: string;
}

export const AVATAR_COLORS: AvatarColorPreset[] = [
  { id: "cobalt", label: "Cobalt Pulse", hex: "#3B82F6" },
  { id: "cyan", label: "Sky Cyan", hex: "#22D3EE" },
  { id: "violet", label: "Neon Violet", hex: "#8B5CF6" },
  { id: "coral", label: "Sunset Coral", hex: "#FB7185" },
  { id: "mint", label: "Electric Mint", hex: "#10B981" },
  { id: "amber", label: "Solar Amber", hex: "#F59E0B" },
  { id: "fuchsia", label: "Holo Pink", hex: "#E879F9" },
  { id: "crimson", label: "Apex Red", hex: "#EF4444" },
];

export interface EmoteDefinition {
  id: EmoteId;
  label: string;
  shortcut: string;
  icon: string;
}

export const EMOTES: EmoteDefinition[] = [
  { id: "wave", label: "Wave", shortcut: "F1", icon: "👋" },
  { id: "cheer", label: "Cheer", shortcut: "F2", icon: "🙌" },
  { id: "dance", label: "Dance", shortcut: "F3", icon: "💃" },
  { id: "jump_joy", label: "Celebrate", shortcut: "F4", icon: "✨" },
];

export interface WeaponConfig {
  id: WeaponId;
  label: string;
  slot: string;
  fireRateMs: number;
  damage: number;
  pellets: number;
  spread: number;
  range: number;
  magSize: number;
  reloadMs: number;
  color: string;
  speed: number;
}

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  none: {
    id: "none",
    label: "Hands",
    slot: "1",
    fireRateMs: 400,
    damage: 0,
    pellets: 0,
    spread: 0,
    range: 0,
    magSize: 0,
    reloadMs: 0,
    color: "#94A3B8",
    speed: 0,
  },
  pulse: {
    id: "pulse",
    label: "Pulse Pistol",
    slot: "2",
    fireRateMs: 210,
    damage: 34,
    pellets: 1,
    spread: 0.012,
    range: 120,
    magSize: 16,
    reloadMs: 1150,
    color: "#22D3EE",
    speed: 145,
  },
  smg: {
    id: "smg",
    label: "Neon SMG",
    slot: "3",
    fireRateMs: 92,
    damage: 18,
    pellets: 1,
    spread: 0.036,
    range: 95,
    magSize: 36,
    reloadMs: 1350,
    color: "#E879F9",
    speed: 135,
  },
  shotgun: {
    id: "shotgun",
    label: "Apex Scatter",
    slot: "4",
    fireRateMs: 560,
    damage: 20,
    pellets: 6,
    spread: 0.075,
    range: 52,
    magSize: 8,
    reloadMs: 1500,
    color: "#FBBF24",
    speed: 115,
  },
};

export const WEAPON_LIST: WeaponConfig[] = [
  WEAPONS.none,
  WEAPONS.pulse,
  WEAPONS.smg,
  WEAPONS.shotgun,
];

export interface VehicleSpec {
  kind: VehicleKind;
  label: string;
  maxSpeed: number; // m/s
  boostSpeed: number; // m/s
  reverseSpeed: number;
  accel: number;
  brakeDecel: number;
  turnRate: number;
  width: number;
  length: number;
  height: number;
  isBike: boolean;
  isAircraft?: boolean;
  isWatercraft?: boolean;
}

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  supercar: {
    kind: "supercar",
    label: "Apex GT Coupe",
    maxSpeed: 31,
    boostSpeed: 44,
    reverseSpeed: 12,
    accel: 21,
    brakeDecel: 32,
    turnRate: 2.25,
    width: 2.15,
    length: 4.75,
    height: 1.32,
    isBike: false,
  },
  muscle: {
    kind: "muscle",
    label: "Viper V8 GT",
    maxSpeed: 28,
    boostSpeed: 40,
    reverseSpeed: 11,
    accel: 19,
    brakeDecel: 28,
    turnRate: 2.15,
    width: 2.12,
    length: 4.85,
    height: 1.42,
    isBike: false,
  },
  suv: {
    kind: "suv",
    label: "Titan Urban SUV",
    maxSpeed: 24,
    boostSpeed: 34,
    reverseSpeed: 10,
    accel: 16,
    brakeDecel: 26,
    turnRate: 1.9,
    width: 2.32,
    length: 5.05,
    height: 1.92,
    isBike: false,
  },
  sportbike: {
    kind: "sportbike",
    label: "Volt R1 Bike",
    maxSpeed: 33,
    boostSpeed: 47,
    reverseSpeed: 8,
    accel: 26,
    brakeDecel: 36,
    turnRate: 2.85,
    width: 0.92,
    length: 2.45,
    height: 1.25,
    isBike: true,
  },
  hoverbike: {
    kind: "hoverbike",
    label: "Nova Moto X",
    maxSpeed: 35,
    boostSpeed: 50,
    reverseSpeed: 9,
    accel: 28,
    brakeDecel: 38,
    turnRate: 2.95,
    width: 0.96,
    length: 2.55,
    height: 1.2,
    isBike: true,
  },
  helicopter: {
    kind: "helicopter",
    label: "SkyHawk Chopper",
    maxSpeed: 42,
    boostSpeed: 62,
    reverseSpeed: 18,
    accel: 24,
    brakeDecel: 26,
    turnRate: 2.1,
    width: 3.4,
    length: 8.8,
    height: 3.1,
    isBike: false,
    isAircraft: true,
  },
  boat: {
    kind: "boat",
    label: "AquaJet Speedboat",
    maxSpeed: 30,
    boostSpeed: 44,
    reverseSpeed: 10,
    accel: 18,
    brakeDecel: 16,
    turnRate: 2.1,
    width: 2.4,
    length: 6.8,
    height: 1.6,
    isBike: false,
    isWatercraft: true,
  },
};

export function vehicleSeatCapacity(kind: VehicleKind): number {
  if (kind === "sportbike" || kind === "hoverbike") return 3;
  if (kind === "helicopter" || kind === "boat") return 7;
  return 4;
}

// Local coordinates relative to the vehicle origin. Seat zero is the driver.
export function vehicleSeatOffset(kind: VehicleKind, seat: number): Vec3 {
  if (kind === "sportbike" || kind === "hoverbike") {
    return { x: 0, y: 0.78, z: -0.26 + seat * 0.62 };
  }
  if (kind === "helicopter" || kind === "boat") {
    const heli = kind === "helicopter";
    if (seat === 0) return heli ? { x: -0.32, y: 0.92, z: 0.72 } : { x: -0.42, y: 0.95, z: 0.16 };
    const row = Math.floor(seat / 2);
    return {
      x: seat % 2 ? 0.48 : -0.48,
      y: heli ? 0.92 : 0.95,
      z: (heli ? 0.72 : 0.16) + row * 0.9,
    };
  }
  const suv = kind === "suv";
  return {
    x: seat % 2 ? 0.4 : -0.4,
    y: suv ? 0.88 : 0.56,
    z: (suv ? -0.05 : -0.08) + (seat >= 2 ? 0.95 : 0),
  };
}

export function vehicleSeatPosition(kind: VehicleKind, seat: number, origin: Vec3, yaw: number): Vec3 {
  const offset = vehicleSeatOffset(kind, seat);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return {
    x: origin.x + offset.x * cos + offset.z * sin,
    y: origin.y + offset.y,
    z: origin.z - offset.x * sin + offset.z * cos,
  };
}

export interface VehicleSpawnDef {
  id: string;
  kind: VehicleKind;
  color: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
}

/**
 * Carefully placed right alongside the spawn plaza, boulevard, park, club, and drone arena
 * so players immediately see glistening cars & bikes within seconds of entering the world!
 */
export const INITIAL_VEHICLES: VehicleSpawnDef[] = [
  { id: "veh_super_cyan", kind: "supercar", color: "#06B6D4", x: 9, y: 0, z: 22.5, rotationY: Math.PI / 2 },
  { id: "veh_super_red", kind: "supercar", color: "#EF4444", x: -10, y: 0, z: 22.5, rotationY: -Math.PI / 2 },
  { id: "veh_bike_violet", kind: "sportbike", color: "#8B5CF6", x: 6.2, y: 0, z: 12.2, rotationY: -Math.PI * 0.65 },
  { id: "veh_bike_amber", kind: "hoverbike", color: "#F59E0B", x: -6.2, y: 0, z: 12.2, rotationY: Math.PI * 0.65 },
  { id: "veh_muscle_lime", kind: "muscle", color: "#10B981", x: 30, y: 0, z: 22.5, rotationY: Math.PI / 2 },
  { id: "veh_suv_white", kind: "suv", color: "#E2E8F0", x: -34, y: 0, z: 22.5, rotationY: Math.PI / 2 },
  { id: "veh_super_gold", kind: "supercar", color: "#FBBF24", x: 56, y: 0, z: -4, rotationY: 0 },
  { id: "veh_bike_pink", kind: "sportbike", color: "#EC4899", x: 51, y: 0, z: -18, rotationY: Math.PI / 4 },
  { id: "veh_muscle_blue", kind: "muscle", color: "#3B82F6", x: -56, y: 0, z: -14, rotationY: Math.PI },
  { id: "veh_suv_slate", kind: "suv", color: "#64748B", x: 18, y: 0, z: -56, rotationY: -Math.PI / 2 },
  // New Marina Pier, Stunt Park & Grand Prix vehicles!
  { id: "veh_super_neon", kind: "supercar", color: "#E879F9", x: 118, y: 0, z: 25.5, rotationY: -Math.PI / 2 },
  { id: "veh_bike_ice", kind: "hoverbike", color: "#22D3EE", x: -116, y: 0, z: 25.5, rotationY: Math.PI / 2 },
  { id: "veh_muscle_fire", kind: "muscle", color: "#F97316", x: 0, y: 0, z: 88, rotationY: 0 },
  { id: "veh_super_mint", kind: "supercar", color: "#34D399", x: 118, y: 0, z: -58, rotationY: Math.PI },
  // Airport Helicopters (one right near plaza edge too so you can try flying immediately!)
  { id: "veh_heli_plaza", kind: "helicopter", color: "#22D3EE", x: 34, y: 0, z: 62, rotationY: -Math.PI / 2 },
  { id: "veh_heli_airport", kind: "helicopter", color: "#F59E0B", x: 222, y: 0, z: -12, rotationY: Math.PI },
  // Forest Explorer SUV
  { id: "veh_suv_forest", kind: "suv", color: "#10B981", x: -205, y: 0, z: 18, rotationY: -Math.PI / 2 },
  // Airport Runway Supercar & Helicopter
  { id: "veh_super_runway", kind: "supercar", color: "#F43F5E", x: 105, y: 2.5, z: 420, rotationY: Math.PI / 2 },
  { id: "veh_heli_airfield", kind: "helicopter", color: "#FBBF24", x: 135, y: 2.5, z: 495, rotationY: Math.PI },
  // Highland Village SUV & Bike
  { id: "veh_suv_village", kind: "suv", color: "#F59E0B", x: -305, y: 12, z: -125, rotationY: Math.PI / 2 },
  { id: "veh_bike_village", kind: "sportbike", color: "#22D3EE", x: -292, y: 12, z: -128, rotationY: 0 },
  // Riverport Supercar & Bridge Cruiser
  { id: "veh_super_port", kind: "supercar", color: "#38BDF8", x: 255, y: 4, z: 112, rotationY: -Math.PI / 2 },
  { id: "veh_muscle_bridge", kind: "muscle", color: "#EF4444", x: ISLAND_CONFIG.BRIDGE_WEST_X, y: 6, z: 102, rotationY: Math.PI },
  // Observatory Peak Chopper
  { id: "veh_heli_peak", kind: "helicopter", color: "#E879F9", x: -60, y: 80, z: -410, rotationY: Math.PI },
  // Sunset Beach Hoverbike
  { id: "veh_bike_beach", kind: "hoverbike", color: "#34D399", x: -348, y: 4, z: 410, rotationY: Math.PI / 2 },
  // Speedboats in the winding river & open ocean bays!
  { id: "veh_boat_river_w", kind: "boat", color: "#0EA5E9", x: -115, y: 0, z: getRiverCenterZ(-115), rotationY: Math.PI / 2 },
  { id: "veh_boat_river_e", kind: "boat", color: "#F43F5E", x: 195, y: 0, z: getRiverCenterZ(195), rotationY: -Math.PI / 2 },
  { id: "veh_boat_sunset", kind: "boat", color: "#FBBF24", x: -380, y: 0, z: 545, rotationY: Math.PI * 0.65 },
  { id: "veh_boat_south", kind: "boat", color: "#22D3EE", x: 60, y: 0, z: 652, rotationY: Math.PI / 2 },
];

export const AIRPORT_CENTER = { x: 105, z: 465 } as const;
export const FOREST_CENTER = { x: -355, z: 20 } as const;

export interface StuntRampDef {
  id: string;
  /** Center X, Z */
  x: number;
  z: number;
  width: number;
  length: number;
  maxHeight: number;
  /** Direction the ramp rises along: +x, -x, +z, or -z */
  dir: "+x" | "-x" | "+z" | "-z";
  accent: string;
}

export const STUNT_RAMPS: StuntRampDef[] = [
  { id: "ramp_blvd_e", x: 86, z: 25.5, width: 8.5, length: 14, maxHeight: 4.2, dir: "+x", accent: "#22D3EE" },
  { id: "ramp_blvd_w", x: -86, z: 25.5, width: 8.5, length: 14, maxHeight: 4.2, dir: "-x", accent: "#E879F9" },
  { id: "ramp_stunt_1", x: 96, z: 82, width: 9, length: 15, maxHeight: 5.0, dir: "-z", accent: "#FBBF24" },
  { id: "ramp_north_1", x: -24, z: -118, width: 8.5, length: 14, maxHeight: 4.6, dir: "+x", accent: "#34D399" },
  { id: "ramp_marina_1", x: -88, z: 82, width: 8.5, length: 14, maxHeight: 4.4, dir: "+z", accent: "#F43F5E" },
];

export function getRampSurfaceHeight(x: number, z: number): number {
  let highest = -Infinity;
  for (const r of STUNT_RAMPS) {
    const halfW = r.dir === "+x" || r.dir === "-x" ? r.length / 2 : r.width / 2;
    const halfD = r.dir === "+x" || r.dir === "-x" ? r.width / 2 : r.length / 2;
    if (x < r.x - halfW || x > r.x + halfW || z < r.z - halfD || z > r.z + halfD) continue;
    let t = 0;
    if (r.dir === "+x") t = (x - (r.x - halfW)) / r.length;
    else if (r.dir === "-x") t = ((r.x + halfW) - x) / r.length;
    else if (r.dir === "+z") t = (z - (r.z - halfD)) / r.length;
    else t = ((r.z + halfD) - z) / r.length;
    const h = Math.max(0, Math.min(1, t)) * r.maxHeight;
    if (h > highest) highest = h;
  }
  return highest;
}

export interface RaceCheckpointDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  radius: number;
}

/** 8-gate Grand Prix Street Race loop around the expanded metropolis! */
export const RACE_CHECKPOINTS: RaceCheckpointDef[] = [
  { id: "rc_0", x: 18, z: 25.5, rotY: Math.PI / 2, radius: 10 },
  { id: "rc_1", x: 58, z: 25.5, rotY: 0, radius: 10 },
  { id: "rc_2", x: 58, z: -58, rotY: -Math.PI / 2, radius: 10 },
  { id: "rc_3", x: 0, z: -118, rotY: -Math.PI / 2, radius: 10 },
  { id: "rc_4", x: -118, z: -58, rotY: Math.PI, radius: 10 },
  { id: "rc_5", x: -118, z: 62, rotY: Math.PI / 2, radius: 10 },
  { id: "rc_6", x: 0, z: 62, rotY: Math.PI / 2, radius: 10 },
  { id: "rc_7", x: 0, z: 25.5, rotY: Math.PI / 2, radius: 10 },
];

export interface TreasureLocation {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
}

export const TREASURE_LOCATIONS: TreasureLocation[] = [
  { id: "tr_plaza", label: "Central Plaza Fountain", x: 0, y: 2.2, z: -5.2 },
  { id: "tr_park", label: "Emerald Park Gazebo", x: -34, y: 1.8, z: -8 },
  { id: "tr_club", label: "Social Club DJ Stage", x: 40, y: 2.6, z: -5 },
  { id: "tr_parkour", label: "Sky Parkour Summit", x: 11.5, y: 9.0, z: -36 },
  { id: "tr_arena", label: "Drone Arena Core", x: -72, y: 2.1, z: -72 },
  { id: "tr_marina", label: "Marina Pier Tip", x: 0, y: 1.6, z: 122 },
  { id: "tr_beach_e", label: "Sunset Beach East", x: 74, y: 1.6, z: 106 },
  { id: "tr_ramp_e", label: "East Stunt Ramp Peak", x: 96, y: 6.2, z: 76 },
  { id: "tr_downtown", label: "Skyscraper North Ring", x: 118, y: 1.8, z: -98 },
  { id: "tr_west", label: "West Expressway Arch", x: -118, y: 1.8, z: -18 },
];

export const WORLD_EVENT_CATALOG: Omit<ActiveWorldEvent, "endsAt">[] = [
  {
    id: "golden_surge",
    title: "⚡ Golden Surge",
    subtitle: "Supercharged Nitro & 2× XP Bonus!",
    color: "#FBBF24",
  },
  {
    id: "turbo_drift",
    title: "🏎️ Turbo Drift Festival",
    subtitle: "Hit the Grand Prix gates & stunt ramps!",
    color: "#22D3EE",
  },
  {
    id: "drone_swarm",
    title: "🤖 Cyber Drone Alert",
    subtitle: "Patrolling drones active — clear the arena!",
    color: "#F43F5E",
  },
  {
    id: "neon_party",
    title: "🌃 Midnight Neon Party",
    subtitle: "Meet at Social Club & Marina Pier!",
    color: "#E879F9",
  },
];

export function pickWorldEvent(id?: WorldEventId): ActiveWorldEvent {
  const match = id ? WORLD_EVENT_CATALOG.find((e) => e.id === id) : undefined;
  const chosen = match ?? WORLD_EVENT_CATALOG[Math.floor(Math.random() * WORLD_EVENT_CATALOG.length)];
  return { ...chosen, endsAt: Date.now() + 45_000 };
}

export interface BoxCollider {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  kind:
    | "building"
    | "parkour"
    | "parkour_start"
    | "parkour_finish"
    | "plaza"
    | "lounge"
    | "step"
    | "prop"
    | "barrier"
    | "arena";
  color?: string;
  accent?: string;
  walkable?: boolean;
  /** Decorative taller skyscraper style */
  glass?: boolean;
}

export interface ZoneDef {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const CITY_ZONES: ZoneDef[] = [
  { id: "airfield", name: "Solaris Airfield", minX: -120, maxX: 320, minZ: 340, maxZ: 600 },
  { id: "riverport", name: "Riverport Docks", minX: 160, maxX: 400, minZ: 30, maxZ: 210 },
  { id: "peak", name: "Observatory Peak", minX: -240, maxX: 140, minZ: -640, maxZ: -260 },
  { id: "village", name: "Highland Village", minX: -430, maxX: -200, minZ: -280, maxZ: -60 },
  { id: "forest", name: "Redwood Forest", minX: -660, maxX: -170, minZ: -240, maxZ: 220 },
  { id: "beach", name: "Sunset Beach", minX: -620, maxX: -150, minZ: 260, maxZ: 580 },
  { id: "parkour", name: "Sky Parkour", minX: -20, maxX: 20, minZ: -50, maxZ: -17 },
  { id: "arena", name: "Cyber Drone Arena", minX: -98, maxX: -46, minZ: -98, maxZ: -46 },
  { id: "stunt_park", name: "Mega Stunt Park", minX: 70, maxX: 126, minZ: 60, maxZ: 108 },
  { id: "park", name: "Emerald Park", minX: -52, maxX: -18, minZ: -34, maxZ: 16 },
  { id: "social_club", name: "Neon Social Club", minX: 20, maxX: 48, minZ: -26, maxZ: 16 },
  { id: "boulevard", name: "Apex Boulevard", minX: -152, maxX: 152, minZ: 17, maxZ: 34 },
  { id: "plaza", name: "Metro Central Plaza", minX: -18, maxX: 20, minZ: -17, maxZ: 17 },
];

export function getZoneName(x: number, z: number): string {
  for (const zone of CITY_ZONES) {
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      return zone.name;
    }
  }
  return "Solaris Island";
}

export const SPAWN_POINTS: Vec3[] = [
  { x: 0, y: 0.05, z: 11.5 },
  { x: -3.2, y: 0.05, z: 12.2 },
  { x: 3.2, y: 0.05, z: 12.2 },
  { x: -5.0, y: 0.05, z: 9.5 },
  { x: 5.0, y: 0.05, z: 9.5 },
  { x: 0, y: 0.05, z: 14.2 },
];

export const PARKOUR_CHECKPOINTS = {
  startPos: { x: -11, y: 0.1, z: -20 },
  startRadius: 2.3,
  finishPos: { x: 11.5, y: 7.4, z: -36 },
  finishRadius: 3.0,
} as const;

export const DRONE_ARENA_CENTER = { x: -72, z: -72 };

/**
 * Major city avenue centers for minimap & autonomous traffic & NPCs.
 * Main ring roads at x = ±58, z = ±58 plus central Apex Boulevard at z = 25.5.
 */
export const ROAD_NETWORK = {
  EW_ROADS: [-118, -58, 25.5, 62], // Z centers — expanded Grand Prix loop!
  NS_ROADS: [-118, -58, 58, 118], // X centers
  ROAD_WIDTH: 14,
} as const;

export interface BuildingLot {
  id: string;
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: string;
  accent: string;
  glass?: boolean;
}

/**
 * Rich multi-block city skyline! Every building sits cleanly outside the wide 14m road corridors
 * so cars & bikes can cruise freely around every block without awkward dead-ends.
 */
export const CITY_BUILDINGS: BuildingLot[] = [
  // --- North-East Downtown Financial Towers (tall dramatic CGI skyline) ---
  { id: "dt_1", x: 76, z: -78, w: 18, h: 52, d: 18, color: "#0F172A", accent: "#22D3EE", glass: true },
  { id: "dt_2", x: 96, z: -74, w: 16, h: 38, d: 18, color: "#1E1B4B", accent: "#A78BFA", glass: true },
  { id: "dt_3", x: 78, z: -98, w: 20, h: 64, d: 16, color: "#172554", accent: "#38BDF8", glass: true },
  { id: "dt_4", x: 96, z: -98, w: 14, h: 30, d: 16, color: "#2E1065", accent: "#E879F9", glass: true },
  { id: "dt_5", x: 82, z: -38, w: 22, h: 42, d: 18, color: "#0F172A", accent: "#34D399", glass: true },
  { id: "dt_6", x: 82, z: -12, w: 20, h: 30, d: 20, color: "#1E293B", accent: "#FBBF24", glass: true },
  { id: "dt_7", x: 82, z: 12, w: 18, h: 24, d: 14, color: "#27274D", accent: "#818CF8", glass: true },
  { id: "dt_8", x: 84, z: 44, w: 22, h: 26, d: 16, color: "#1E293B", accent: "#FB7185", glass: true },

  // --- North Central Mid-rise District (behind Parkour) ---
  { id: "nc_1", x: -34, z: -78, w: 18, h: 32, d: 16, color: "#1E1B4B", accent: "#818CF8", glass: true },
  { id: "nc_2", x: -10, z: -82, w: 20, h: 44, d: 18, color: "#0F172A", accent: "#22D3EE", glass: true },
  { id: "nc_3", x: 16, z: -80, w: 18, h: 36, d: 16, color: "#1E293B", accent: "#E879F9", glass: true },
  { id: "nc_4", x: 38, z: -80, w: 16, h: 28, d: 18, color: "#172554", accent: "#34D399", glass: true },

  // --- West Urban Strip (along x = -84, flanking Park & Boulevard) ---
  { id: "ws_1", x: -84, z: -34, w: 20, h: 28, d: 18, color: "#1E293B", accent: "#38BDF8", glass: true },
  { id: "ws_2", x: -84, z: -10, w: 18, h: 22, d: 18, color: "#27274D", accent: "#A78BFA", glass: true },
  { id: "ws_3", x: -84, z: 12, w: 18, h: 18, d: 14, color: "#1F2937", accent: "#FBBF24", glass: true },
  { id: "ws_4", x: -84, z: 44, w: 22, h: 24, d: 16, color: "#0F172A", accent: "#22D3EE", glass: true },

  // --- South Midtown Strip (between Apex Boulevard z=25.5 and Waterfront z=62) ---
  { id: "sm_1", x: -34, z: 44, w: 18, h: 20, d: 14, color: "#1E293B", accent: "#38BDF8", glass: true },
  { id: "sm_2", x: -12, z: 44, w: 16, h: 26, d: 14, color: "#27274D", accent: "#A78BFA", glass: true },
  { id: "sm_3", x: 16, z: 44, w: 16, h: 22, d: 14, color: "#172554", accent: "#22D3EE", glass: true },
  { id: "sm_4", x: 38, z: 44, w: 16, h: 30, d: 14, color: "#2E1065", accent: "#E879F9", glass: true },

  // --- Inner Corner Accents (north edge of Central city block) ---
  { id: "ic_nw", x: -36, z: -40, w: 14, h: 22, d: 12, color: "#1E293B", accent: "#34D399", glass: true },
  { id: "ic_ne", x: 36, z: -40, w: 14, h: 26, d: 12, color: "#0F172A", accent: "#22D3EE", glass: true },
];

export interface VillaSpot {
  id: string;
  x: number;
  z: number;
  /** 0 = doorway faces -Z (North), Math.PI = doorway faces +Z (South) */
  rotY: number;
  scale?: number;
}

/**
 * Shared walk-in furnished modern villas!
 * Both SolarisIsland.ts (Blender house_villa.glb) AND WORLD_COLLIDERS (exact solid wall & floor AABBs)
 * read this single source of truth so you walk straight through the open front doorway and bounce off real walls!
 */
export const HOUSE_VILLA_SPOTS: VillaSpot[] = [
  // Two showcase furnished walk-in villas on the sunny South Boulevard greenbelt (zero overlap!)
  { id: "metro_w", x: -24, z: 82, rotY: 0, scale: 1.0 },
  { id: "metro_e", x: 24, z: 82, rotY: 0, scale: 1.0 },
  // Highland Village (north & south rows facing the village street)
  { id: "vil_1", x: -335, z: -165, rotY: Math.PI, scale: 1.05 },
  { id: "vil_2", x: -305, z: -165, rotY: Math.PI, scale: 1.05 },
  { id: "vil_3", x: -275, z: -165, rotY: Math.PI, scale: 1.05 },
  { id: "vil_4", x: -245, z: -165, rotY: Math.PI, scale: 1.05 },
  { id: "vil_5", x: -335, z: -125, rotY: 0, scale: 1.05 },
  { id: "vil_6", x: -305, z: -125, rotY: 0, scale: 1.05 },
  { id: "vil_7", x: -275, z: -125, rotY: 0, scale: 1.05 },
  { id: "vil_8", x: -245, z: -125, rotY: 0, scale: 1.05 },
  // River-crossing & Riverport cottages
  { id: "riv_1", x: -185, z: 92, rotY: Math.PI, scale: 1.0 },
  { id: "riv_2", x: -155, z: 92, rotY: Math.PI, scale: 1.0 },
  { id: "port_1", x: 215, z: 68, rotY: Math.PI, scale: 1.0 },
  { id: "port_2", x: 250, z: 68, rotY: Math.PI, scale: 1.0 },
];

function buildVillaColliders(v: VillaSpot): BoxCollider[] {
  const s = v.scale ?? 1.0;
  const baseY = Math.max(0.0, getRawIslandHeight(v.x, v.z));
  // Blender +Y front becomes glTF -Z -> at rotY=0 front is -Z (doorSign=-1), at rotY=PI front is +Z (doorSign=+1)
  const doorSign = v.rotY === 0 ? -1 : 1;
  const t = 0.34 * s;
  const wh = 3.4 * s;
  const wy = baseY + 0.36 * s + wh / 2;
  const frontZ = v.z + doorSign * 3.84 * s;
  const backZ = v.z - doorSign * 3.84 * s;
  return [
    // Solid raised floor slab (walkable!)
    { id: `${v.id}_floor`, x: v.x, y: baseY + 0.18 * s, z: v.z, w: 10.0 * s, h: 0.36 * s, d: 8.0 * s, kind: "plaza", walkable: true },
    // Front wall left & right leaving an OPEN 2.2m walk-in doorway!
    { id: `${v.id}_wf_l`, x: v.x - 2.97 * s, y: wy, z: frontZ, w: 3.74 * s, h: wh, d: t, kind: "barrier" },
    { id: `${v.id}_wf_r`, x: v.x + 2.97 * s, y: wy, z: frontZ, w: 3.74 * s, h: wh, d: t, kind: "barrier" },
    // Back wall (solid)
    { id: `${v.id}_wb`, x: v.x, y: wy, z: backZ, w: 10.0 * s, h: wh, d: t, kind: "barrier" },
    // Left & Right solid exterior walls
    { id: `${v.id}_wl`, x: v.x - 4.84 * s, y: wy, z: v.z, w: t, h: wh, d: 8.0 * s, kind: "barrier" },
    { id: `${v.id}_wr`, x: v.x + 4.84 * s, y: wy, z: v.z, w: t, h: wh, d: 8.0 * s, kind: "barrier" },
  ];
}

export const WORLD_COLLIDERS: BoxCollider[] = [
  // --- Central Plaza centerpiece fountain base ---
  { id: "fountain_base", x: 0, y: 0.45, z: 0, w: 6.8, h: 0.9, d: 6.8, kind: "plaza", walkable: true },
  { id: "fountain_core", x: 0, y: 1.5, z: 0, w: 2.0, h: 2.2, d: 2.0, kind: "plaza", walkable: true },

  // --- Plaza planters ---
  { id: "planter_nw", x: -12, y: 0.35, z: -12, w: 3.4, h: 0.7, d: 3.4, kind: "prop", walkable: true },
  { id: "planter_ne", x: 12, y: 0.35, z: -12, w: 3.4, h: 0.7, d: 3.4, kind: "prop", walkable: true },
  { id: "planter_sw", x: -12, y: 0.35, z: 12, w: 3.4, h: 0.7, d: 3.4, kind: "prop", walkable: true },
  { id: "planter_se", x: 12, y: 0.35, z: 12, w: 3.4, h: 0.7, d: 3.4, kind: "prop", walkable: true },

  // --- Parkour District ---
  { id: "pk_start", x: -11, y: 0.25, z: -20, w: 4.4, h: 0.5, d: 4.4, kind: "parkour_start", color: "#0EA5E9", accent: "#38BDF8", walkable: true },
  { id: "pk_1", x: -11, y: 0.7, z: -25.2, w: 3.6, h: 1.4, d: 3.6, kind: "parkour", color: "#6366F1", accent: "#A5B4FC", walkable: true },
  { id: "pk_2", x: -11, y: 1.15, z: -30.5, w: 3.4, h: 2.3, d: 3.4, kind: "parkour", color: "#8B5CF6", accent: "#C4B5FD", walkable: true },
  { id: "pk_3", x: -10.8, y: 1.65, z: -36.0, w: 3.8, h: 3.3, d: 3.8, kind: "parkour", color: "#A855F7", accent: "#E9D5FF", walkable: true },
  { id: "pk_4", x: -5.4, y: 2.15, z: -36.0, w: 3.4, h: 4.3, d: 3.4, kind: "parkour", color: "#EC4899", accent: "#FBCFE8", walkable: true },
  { id: "pk_5", x: -0.2, y: 2.65, z: -35.8, w: 3.5, h: 5.3, d: 3.5, kind: "parkour", color: "#F43F5E", accent: "#FECDD3", walkable: true },
  { id: "pk_6", x: 0.0, y: 3.1, z: -30.2, w: 3.4, h: 6.2, d: 3.4, kind: "parkour", color: "#F59E0B", accent: "#FDE68A", walkable: true },
  { id: "pk_7", x: 5.5, y: 3.45, z: -30.2, w: 3.4, h: 6.9, d: 3.4, kind: "parkour", color: "#10B981", accent: "#6EE7B7", walkable: true },
  { id: "pk_finish", x: 11.5, y: 3.7, z: -36.0, w: 5.6, h: 7.4, d: 5.6, kind: "parkour_finish", color: "#06B6D4", accent: "#FBBF24", walkable: true },
  { id: "pk_return_1", x: 11.5, y: 2.4, z: -28.0, w: 3.2, h: 4.8, d: 3.2, kind: "parkour", color: "#3B82F6", accent: "#93C5FD", walkable: true },
  { id: "pk_return_2", x: 11.5, y: 1.25, z: -22.5, w: 3.4, h: 2.5, d: 3.4, kind: "parkour", color: "#38BDF8", accent: "#BAE6FD", walkable: true },

  // --- Social Club Lounge Deck (east side of central block) ---
  { id: "club_deck", x: 34, y: 0.3, z: -5, w: 18, h: 0.6, d: 22, kind: "lounge", color: "#1E293B", accent: "#8B5CF6", walkable: true },
  { id: "club_step_1", x: 23.8, y: 0.14, z: -5, w: 2.6, h: 0.28, d: 8.5, kind: "step", color: "#334155", walkable: true },
  { id: "club_dj_stage", x: 40, y: 0.9, z: -5, w: 4.2, h: 1.2, d: 7.5, kind: "lounge", color: "#312E81", accent: "#22D3EE", walkable: true },
  { id: "club_dj_booth", x: 39.2, y: 1.85, z: -5, w: 1.3, h: 0.9, d: 3.4, kind: "prop", walkable: false },
  { id: "club_bar", x: 33, y: 1.15, z: -13.5, w: 8.5, h: 1.1, d: 1.6, kind: "prop", walkable: true },
  { id: "club_table", x: 31.5, y: 0.95, z: -1.5, w: 3.0, h: 0.7, d: 3.0, kind: "prop", walkable: true },

  // --- Park Features (west side of central block) ---
  { id: "park_gazebo_deck", x: -34, y: 0.22, z: -8, w: 9, h: 0.44, d: 9, kind: "lounge", color: "#78350F", accent: "#34D399", walkable: true },

  // --- Cyber Drone Arena Cover Barriers (NW quadrant -72, -72) ---
  { id: "arena_c1", x: -72, y: 1.0, z: -62, w: 8, h: 2.0, d: 1.2, kind: "arena", color: "#1E293B", accent: "#22D3EE", walkable: true },
  { id: "arena_c2", x: -72, y: 1.0, z: -82, w: 8, h: 2.0, d: 1.2, kind: "arena", color: "#1E293B", accent: "#E879F9", walkable: true },
  { id: "arena_c3", x: -62, y: 1.0, z: -72, w: 1.2, h: 2.0, d: 8, kind: "arena", color: "#1E293B", accent: "#34D399", walkable: true },
  { id: "arena_c4", x: -82, y: 1.0, z: -72, w: 1.2, h: 2.0, d: 8, kind: "arena", color: "#1E293B", accent: "#FBBF24", walkable: true },
  { id: "arena_center_pad", x: -72, y: 0.35, z: -72, w: 7, h: 0.7, d: 7, kind: "arena", color: "#0F172A", accent: "#F43F5E", walkable: true },

  // --- All City Skyscrapers & Mid-rise Blocks ---
  ...CITY_BUILDINGS.map((b) => ({
    id: b.id,
    x: b.x,
    y: b.h / 2,
    z: b.z,
    w: b.w,
    h: b.h,
    d: b.d,
    kind: "building" as const,
    color: b.color,
    accent: b.accent,
    glass: b.glass,
  })),

  // --- Solaris Island Outer Coast Bounds & Walk-In Villa Solid Walls ---
  ...HOUSE_VILLA_SPOTS.flatMap(buildVillaColliders),
  { id: "airport_terminal", x: 235, y: 9, z: 425, w: 58, h: 14, d: 22, kind: "building", color: "#0F172A", accent: "#22D3EE", glass: true },
  { id: "airport_tower_base", x: 278, y: 20, z: 432, w: 9, h: 36, d: 9, kind: "building", color: "#1E293B", accent: "#FBBF24", glass: true },
];

export const DRIVE_BOUNDS = {
  minX: -720,
  maxX: 720,
  minZ: -690,
  maxZ: 690,
} as const;

export function sanitizeDisplayName(raw: string): string {
  const cleaned = raw.replace(/[^\p{L}\p{N}_ \-]/gu, "").trim().replace(/\s+/g, " ");
  if (cleaned.length < NETWORK_CONFIG.MIN_NAME_LENGTH) {
    return "Explorer";
  }
  return cleaned.slice(0, NETWORK_CONFIG.MAX_NAME_LENGTH);
}

export function sanitizeAvatarColor(raw: string): string {
  const match = AVATAR_COLORS.find((c) => c.hex.toLowerCase() === raw.trim().toLowerCase());
  return match ? match.hex : AVATAR_COLORS[0].hex;
}

export function sanitizeChatText(raw: string): string {
  return raw.replace(/[\r\n\t]+/g, " ").trim().slice(0, NETWORK_CONFIG.MAX_CHAT_LENGTH);
}

export interface KinematicState {
  x: number;
  y: number;
  z: number;
  vy: number;
  grounded: boolean;
}

export function resolveHorizontalCollision(
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  colliders: BoxCollider[] = WORLD_COLLIDERS
): { x: number; z: number } {
  let outX = Math.max(DRIVE_BOUNDS.minX + radius, Math.min(DRIVE_BOUNDS.maxX - radius, x));
  let outZ = Math.max(DRIVE_BOUNDS.minZ + radius, Math.min(DRIVE_BOUNDS.maxZ - radius, z));

  for (const box of colliders) {
    const minY = box.y - box.h / 2;
    const maxY = box.y + box.h / 2;
    if (maxY <= y + PHYSICS_CONFIG.STEP_HEIGHT || minY >= y + height) continue;

    const halfW = box.w / 2;
    const halfD = box.d / 2;
    const closestX = Math.max(box.x - halfW, Math.min(outX, box.x + halfW));
    const closestZ = Math.max(box.z - halfD, Math.min(outZ, box.z + halfD));

    const dx = outX - closestX;
    const dz = outZ - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        outX += (dx / dist) * push;
        outZ += (dz / dist) * push;
      } else {
        const penLeft = outX - (box.x - halfW);
        const penRight = box.x + halfW - outX;
        const penBack = outZ - (box.z - halfD);
        const penFront = box.z + halfD - outZ;
        const minPen = Math.min(penLeft, penRight, penBack, penFront);
        if (minPen === penLeft) outX = box.x - halfW - radius;
        else if (minPen === penRight) outX = box.x + halfW + radius;
        else if (minPen === penBack) outZ = box.z - halfD - radius;
        else outZ = box.z + halfD + radius;
      }
    }
  }

  return { x: outX, z: outZ };
}

export function stepCharacterPhysics(
  state: KinematicState,
  moveX: number,
  moveZ: number,
  sprint: boolean,
  jump: boolean,
  dt: number,
  colliders: BoxCollider[] = WORLD_COLLIDERS
): void {
  const clampedDt = Math.min(Math.max(dt, 0), PHYSICS_CONFIG.MAX_DT);
  const mag = Math.hypot(moveX, moveZ);
  const nx = mag > 1 ? moveX / mag : moveX;
  const nz = mag > 1 ? moveZ / mag : moveZ;
  const terrainHere = getIslandHeight(state.x, state.z);
  const inDeepWater = state.y < -0.35 && terrainHere < -0.6;
  const baseSpeed = sprint ? PHYSICS_CONFIG.RUN_SPEED : PHYSICS_CONFIG.WALK_SPEED;
  const speed = inDeepWater ? baseSpeed * 0.62 : baseSpeed;

  const resolved = resolveHorizontalCollision(
    state.x + nx * speed * clampedDt,
    state.y,
    state.z + nz * speed * clampedDt,
    PHYSICS_CONFIG.PLAYER_RADIUS,
    PHYSICS_CONFIG.PLAYER_HEIGHT,
    colliders
  );
  state.x = resolved.x;
  state.z = resolved.z;

  if (inDeepWater) {
    // REAL DEEP SEA PHYSICS: player actually falls/sinks down to the seabed (-8m),
    // and can hold Space to kick upward and swim back to the surface or beach!
    if (jump) {
      state.vy = 5.4;
      state.grounded = false;
    } else {
      state.vy -= PHYSICS_CONFIG.GRAVITY * 0.24 * clampedDt;
      state.vy *= Math.exp(-2.2 * clampedDt);
    }
  } else {
    if (jump && state.grounded) {
      state.vy = PHYSICS_CONFIG.JUMP_VELOCITY;
      state.grounded = false;
    }
    state.vy -= PHYSICS_CONFIG.GRAVITY * clampedDt;
  }

  const prevY = state.y;
  let nextY = state.y + state.vy * clampedDt;

  // No invisible floor at -1.0! Players genuinely drop into the deep river & ocean seabed!
  let floorY = Math.max(getIslandHeight(state.x, state.z), getRampSurfaceHeight(state.x, state.z));
  let ceilingY = Infinity;
  const footRadius = PHYSICS_CONFIG.PLAYER_RADIUS * 0.85;

  for (const box of colliders) {
    const halfW = box.w / 2;
    const halfD = box.d / 2;
    const overlapsXZ =
      state.x + footRadius > box.x - halfW &&
      state.x - footRadius < box.x + halfW &&
      state.z + footRadius > box.z - halfD &&
      state.z - footRadius < box.z + halfD;
    if (!overlapsXZ) continue;

    const topY = box.y + box.h / 2;
    const bottomY = box.y - box.h / 2;

    if (prevY >= topY - PHYSICS_CONFIG.STEP_HEIGHT - 0.08 && topY > floorY) {
      floorY = topY;
    }
    if (prevY + PHYSICS_CONFIG.PLAYER_HEIGHT <= bottomY + 0.08 && bottomY < ceilingY) {
      ceilingY = bottomY;
    }
  }

  if (state.vy > 0 && nextY + PHYSICS_CONFIG.PLAYER_HEIGHT >= ceilingY) {
    nextY = ceilingY - PHYSICS_CONFIG.PLAYER_HEIGHT;
    state.vy = 0;
  }

  if (nextY <= floorY) {
    state.y = floorY;
    state.vy = 0;
    state.grounded = true;
  } else {
    state.y = nextY;
    state.grounded = false;
  }

  if (state.y < PHYSICS_CONFIG.RESPAWN_Y_THRESHOLD) {
    state.x = SPAWN_POINTS[0].x;
    state.y = SPAWN_POINTS[0].y;
    state.z = SPAWN_POINTS[0].z;
    state.vy = 0;
    state.grounded = true;
  }
}

export interface VehiclePhysicsState {
  x: number;
  y: number;
  z: number;
  vy?: number;
  rotationY: number;
  speed: number;
  steerAngle: number;
  boosting: boolean;
  drifting?: boolean;
  airborne?: boolean;
}

export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  spec: VehicleSpec,
  throttle: number,
  steer: number,
  brake: boolean,
  boost: boolean,
  dt: number,
  colliders: BoxCollider[] = WORLD_COLLIDERS,
  descend = false
): boolean {
  const clampedDt = Math.min(Math.max(dt, 0), PHYSICS_CONFIG.MAX_DT);
  const t = Math.max(-1, Math.min(1, throttle));
  const s = Math.max(-1, Math.min(1, steer));

  // Helicopter flight physics (smooth vertical climb/descend, hover damping, terrain collision!)
  if (spec.isAircraft) {
    const maxSpd = boost ? spec.boostSpeed : spec.maxSpeed;
    state.boosting = Boolean(boost && Math.abs(t) > 0.1);
    if (Math.abs(t) > 0.05) {
      state.speed = Math.max(-spec.reverseSpeed, Math.min(maxSpd, state.speed + t * spec.accel * (boost ? 1.5 : 1.0) * clampedDt));
    } else {
      state.speed *= Math.exp(-1.5 * clampedDt);
    }
    state.rotationY += s * spec.turnRate * clampedDt;
    state.steerAngle += (s * 0.6 - state.steerAngle) * Math.min(1, clampedDt * 8);

    const climb = brake ? 1 : descend ? -1 : 0; // Space climbs, Ctrl/Q descends; auto-hovers when released
    const nextX = Math.max(DRIVE_BOUNDS.minX + 4, Math.min(DRIVE_BOUNDS.maxX - 4, state.x + Math.sin(state.rotationY) * state.speed * clampedDt));
    const nextZ = Math.max(DRIVE_BOUNDS.minZ + 4, Math.min(DRIVE_BOUNDS.maxZ - 4, state.z + Math.cos(state.rotationY) * state.speed * clampedDt));
    state.x = nextX;
    state.z = nextZ;

    if (climb > 0) {
      state.vy = Math.min(18, (state.vy ?? 0) + 26 * clampedDt);
    } else if (climb < 0) {
      state.vy = Math.max(-18, (state.vy ?? 0) - 26 * clampedDt);
    } else {
      state.vy = (state.vy ?? 0) * Math.exp(-4.5 * clampedDt);
      if (Math.abs(state.vy) < 0.18) state.vy = 0; // stable auto-hover!
    }
    const minFloorY = Math.max(0, getIslandHeight(state.x, state.z));
    state.y = Math.max(minFloorY, Math.min(125, state.y + state.vy * clampedDt));
    if (state.y <= minFloorY + 0.02 && (state.vy ?? 0) < 0) state.vy = 0;
    state.airborne = state.y > minFloorY + 0.35;
    state.drifting = false;
    return false;
  }

  // Watercraft (Speedboat) buoyant sailing physics over rivers & open ocean!
  if (spec.isWatercraft) {
    const maxFwd = boost && t > 0 ? spec.boostSpeed : spec.maxSpeed;
    state.boosting = Boolean(boost && t > 0.1 && Math.abs(state.speed) > 2);
    if (brake) {
      const decel = spec.brakeDecel * clampedDt;
      state.speed = Math.abs(state.speed) <= decel ? 0 : state.speed - Math.sign(state.speed) * decel;
    } else if (t > 0.05) {
      state.speed = Math.min(maxFwd, state.speed + spec.accel * (boost ? 1.45 : 1.0) * t * clampedDt);
    } else if (t < -0.05) {
      state.speed = Math.max(-spec.reverseSpeed, state.speed + spec.accel * 0.65 * t * clampedDt);
    } else {
      state.speed *= Math.exp(-1.2 * clampedDt);
      if (Math.abs(state.speed) < 0.08) state.speed = 0;
    }
    state.steerAngle += (s * 0.55 - state.steerAngle) * Math.min(1, clampedDt * 8);
    if (Math.abs(state.speed) > 0.25) {
      const dirSign = state.speed >= 0 ? 1 : -1;
      const turnMul = Math.min(1, Math.abs(state.speed) / 6.0);
      state.rotationY += s * spec.turnRate * turnMul * dirSign * clampedDt;
    }
    const nextX = Math.max(DRIVE_BOUNDS.minX + 6, Math.min(DRIVE_BOUNDS.maxX - 6, state.x + Math.sin(state.rotationY) * state.speed * clampedDt));
    const nextZ = Math.max(DRIVE_BOUNDS.minZ + 6, Math.min(DRIVE_BOUNDS.maxZ - 6, state.z + Math.cos(state.rotationY) * state.speed * clampedDt));
    const nextBed = getRawIslandHeight(nextX, nextZ);
    // Keep boats in water — softly beach on shorelines instead of driving over mountains!
    if (nextBed < 0.25) {
      state.x = nextX;
      state.z = nextZ;
    } else {
      state.speed *= 0.45;
    }
    state.y = ISLAND_CONFIG.WATER_LEVEL;
    state.vy = 0;
    state.airborne = false;
    state.drifting = Math.abs(s) > 0.3 && Math.abs(state.speed) > 10;
    return false;
  }

  const maxFwd = boost && t > 0 ? spec.boostSpeed : spec.maxSpeed;
  state.boosting = Boolean(boost && t > 0.1 && state.speed > 2);

  // Real drifting physics: Space + steering at speed (> 9 m/s) slides smoothly & turns sharper!
  const isDrifting = Boolean(brake && Math.abs(state.speed) > 8.5 && Math.abs(s) > 0.15 && !state.airborne);
  state.drifting = isDrifting;

  if (brake && !isDrifting) {
    const decel = spec.brakeDecel * clampedDt;
    if (Math.abs(state.speed) <= decel) state.speed = 0;
    else state.speed -= Math.sign(state.speed) * decel;
  } else if (isDrifting) {
    state.speed *= Math.exp(-0.9 * clampedDt);
  } else if (t > 0.05) {
    const accelMul = boost ? 1.62 : 1.0;
    state.speed = Math.min(maxFwd, state.speed + spec.accel * accelMul * t * clampedDt);
  } else if (t < -0.05) {
    if (state.speed > 1.0) {
      state.speed = Math.max(0, state.speed - spec.brakeDecel * clampedDt);
    } else {
      state.speed = Math.max(-spec.reverseSpeed, state.speed + spec.accel * 0.72 * t * clampedDt);
    }
  } else {
    const drag = Math.exp(-1.75 * clampedDt);
    state.speed *= drag;
    if (Math.abs(state.speed) < 0.08) state.speed = 0;
  }

  state.steerAngle += (s * 0.58 - state.steerAngle) * Math.min(1, clampedDt * 11);

  if (Math.abs(state.speed) > 0.25) {
    const dirSign = state.speed >= 0 ? 1 : -1;
    const speedFactor = Math.min(1, Math.abs(state.speed) / 8.0);
    const highSpeedDamp = 1 / (1 + Math.abs(state.speed) * 0.02);
    const driftMul = isDrifting ? 1.48 : 1.0;
    state.rotationY += s * spec.turnRate * driftMul * speedFactor * highSpeedDamp * dirSign * clampedDt;
  }

  const prevX = state.x;
  const prevZ = state.z;
  const prevRampH = getRampSurfaceHeight(prevX, prevZ);

  // Add slight lateral slip when drifting for authentic arcade-sim feel
  const slipAngle = isDrifting ? -s * 0.22 : 0;
  const moveYaw = state.rotationY + slipAngle;
  const nextX = prevX + Math.sin(moveYaw) * state.speed * clampedDt;
  const nextZ = prevZ + Math.cos(moveYaw) * state.speed * clampedDt;

  const radius = Math.max(spec.width, spec.length * 0.56) * 0.58;
  const resolved = resolveHorizontalCollision(nextX, state.y + 0.15, nextZ, radius, spec.height, colliders);
  const collided = Math.hypot(resolved.x - nextX, resolved.z - nextZ) > 0.05;

  state.x = resolved.x;
  state.z = resolved.z;
  if (collided) state.speed *= 0.35;

  // Real vertical stunt ramp launch + smooth 3D terrain elevation + gravity airtime physics!
  // Compare rampH against prevRampH ONLY (NOT terrain height!) so driving up normal hills hugs the ground cleanly!
  const islandH = Math.max(0.0, getIslandHeight(state.x, state.z));
  const rampH = getRampSurfaceHeight(state.x, state.z);
  const groundH = Math.max(islandH, rampH);
  const prevVy = state.vy ?? 0;

  if (!state.airborne && rampH > prevRampH + 0.02 && state.speed > 4) {
    // Riding up an actual stunt ramp — preserve upward launch slope velocity!
    const slopeVy = (rampH - prevRampH) / Math.max(0.01, clampedDt);
    state.vy = Math.min(18, slopeVy);
    state.y = groundH;
    state.airborne = false;
  } else if (!state.airborne && rampH < prevRampH - 0.35 && prevRampH > 1.2 && Math.abs(state.speed) > 9) {
    // Launching right off the ramp lip into the sky!!
    state.airborne = true;
    state.vy = Math.max(prevVy, Math.min(16, Math.abs(state.speed) * 0.38));
    state.y += state.vy * clampedDt;
  } else if (state.airborne || state.y > groundH + 0.45) {
    state.airborne = true;
    state.vy = prevVy - PHYSICS_CONFIG.GRAVITY * 0.88 * clampedDt;
    state.y += state.vy * clampedDt;
    if (state.y <= groundH) {
      state.y = groundH;
      state.vy = 0;
      state.airborne = false;
    }
  } else {
    state.y = groundH;
    state.vy = 0;
    state.airborne = false;
  }

  return collided;
}
