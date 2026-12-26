export type EmoteId = "wave" | "jump_joy" | "dance" | "cheer";

export type AnimationState =
  | "idle"
  | "walk"
  | "run"
  | "jump"
  | "fall"
  | "swim"
  | "drive_car"
  | "drive_bike"
  | "drive_heli"
  | "drive_boat"
  | EmoteId;

export type WeaponId = "none" | "pulse" | "smg" | "shotgun";

export type VehicleKind = "supercar" | "suv" | "muscle" | "sportbike" | "hoverbike" | "helicopter" | "boat";

export type TimeOfDayMode = "sunset" | "night" | "day";

export type CameraMode = "third" | "far" | "action" | "first" | "top";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PlayerInput {
  sequence: number;
  moveX: number;
  moveZ: number;
  sprint: boolean;
  jump: boolean;
  yaw: number;
  weapon: WeaponId;
  aiming: boolean;
  /** Optional smooth client-predicted position for zero-rubberband sync */
  pos?: Vec3;
  animation?: AnimationState;
  grounded?: boolean;
  timestamp: number;
}

export interface VehicleInput {
  vehicleId: string;
  throttle: number; // -1..1
  steer: number; // -1..1
  brake: boolean;
  boost: boolean;
  climb?: number; // -1..1 for helicopter altitude
  pos?: Vec3;
  rotY?: number;
  speed?: number;
  drifting?: boolean;
  airborne?: boolean;
  timestamp: number;
}

export interface PlayerSnapshot {
  sessionId: string;
  name: string;
  color: string;
  position: Vec3;
  rotationY: number;
  animation: AnimationState;
  emote: string;
  grounded: boolean;
  lastSeq: number;
  vehicleId: string;
  seatIndex: number;
  weapon: WeaponId;
  hp: number;
  maxHp: number;
  score: number;
}

export interface VehicleSnapshot {
  id: string;
  kind: VehicleKind;
  name: string;
  color: string;
  position: Vec3;
  rotationY: number;
  speed: number;
  steerAngle: number;
  boosting: boolean;
  drifting: boolean;
  airborne: boolean;
  driverId: string;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  senderName: string;
  senderColor: string;
  text: string;
  timestamp: number;
  kind: "chat" | "system";
}

export interface JoinOptions {
  name: string;
  color: string;
}

export interface EmoteMessage {
  emote: EmoteId;
}

export interface ChatSendMessage {
  text: string;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  recipientId: string;
  senderName: string;
  text: string;
  timestamp: number;
  location?: { x: number; z: number };
}

export interface CallSignal {
  to: string;
  callId: string;
  kind: "offer" | "answer" | "end" | "decline";
  sdp?: string;
}

export interface ReceivedCallSignal extends Omit<CallSignal, "to"> {
  from: string;
  senderName: string;
}

export interface ShootMessage {
  weapon: WeaponId;
  origin: Vec3;
  direction: Vec3;
}

export interface HitReportMessage {
  kind: "drone" | "player";
  targetId: string;
  weapon: WeaponId;
  damage: number;
  hitPos: Vec3;
}

export interface MinimapBlip {
  x: number;
  z: number;
  kind: "player" | "remote" | "car" | "bike" | "heli" | "boat" | "npc" | "drone" | "parkour" | "race" | "treasure" | "ramp" | "airport" | "forest";
  rotY?: number;
  color?: string;
}

export type WorldEventId = "none" | "golden_surge" | "drone_swarm" | "turbo_drift" | "neon_party";

export interface ActiveWorldEvent {
  id: WorldEventId;
  title: string;
  subtitle: string;
  color: string;
  endsAt: number;
}

export type GameEvent =
  | { type: "PLAYER_JOINED"; sessionId: string; name: string }
  | { type: "PLAYER_LEFT"; sessionId: string; name: string }
  | { type: "PLAYER_EMOTE"; sessionId: string; emote: EmoteId }
  | { type: "PARKOUR_COMPLETE"; sessionId: string; name: string; elapsedMs: number }
  | { type: "RACE_COMPLETE"; sessionId: string; name: string; elapsedMs: number }
  | { type: "TREASURE_FOUND"; sessionId: string; name: string; count: number; total: number }
  | { type: "WORLD_EVENT"; event: ActiveWorldEvent }
  | { type: "SHOT_FIRED"; sessionId: string; weapon: WeaponId; origin: Vec3; direction: Vec3 }
  | { type: "PLAYER_HIT"; targetId: string; attackerName: string; damage: number; hp: number; ko: boolean }
  | { type: "HONK"; vehicleId: string; position: Vec3 }
  | { type: "RATE_LIMITED"; message: string }
  | { type: "ERROR"; message: string };

export interface RoomStatus {
  roomId: string;
  connected: boolean;
  connecting: boolean;
  playerCount: number;
  maxPlayers: number;
  pingMs: number | null;
  error: string | null;
}

export interface HudTelemetry {
  fps: number;
  zone: string;
  position: Vec3;
  heading: number;
  grounded: boolean;
  parkourActive: boolean;
  parkourTimeMs: number;
  parkourBestMs: number | null;
  nearbyPlayers: number;
  hp: number;
  maxHp: number;
  score: number;
  dronesDestroyed: number;
  weapon: WeaponId;
  ammo: number;
  maxAmmo: number;
  reloading: boolean;
  vehicle: {
    id: string;
    name: string;
    kind: VehicleKind;
    speedKmh: number;
    boostEnergy: number;
    boosting: boolean;
    drifting: boolean;
    airborne: boolean;
  } | null;
  race: {
    active: boolean;
    countdown: number; // 3, 2, 1, 0 = GO
    checkpointIndex: number;
    totalCheckpoints: number;
    elapsedMs: number;
    bestMs: number | null;
    nextGate: Vec3 | null;
  };
  treasure: {
    collected: number;
    total: number;
  };
  worldEvent: ActiveWorldEvent | null;
  interactPrompt: string | null;
  blips: MinimapBlip[];
  hitMarkerAt: number;
  hitKill: boolean;
  aiming: boolean;
  cameraMode: CameraMode;
}

export const ROOM_NAMES = {
  CITY: "city_room",
} as const;

export const MSG_TYPES = {
  INPUT: "input",
  VEHICLE_INPUT: "vehicle_input",
  VEHICLE_ENTER: "vehicle_enter",
  VEHICLE_EXIT: "vehicle_exit",
  HONK: "honk",
  WEAPON_SET: "weapon_set",
  SHOOT: "shoot",
  HIT_REPORT: "hit_report",
  CHAT: "chat",
  CHAT_HISTORY: "chat_history",
  DIRECT_MESSAGE: "direct_message",
  CALL_SIGNAL: "call_signal",
  EMOTE: "emote",
  PING: "ping",
  PONG: "pong",
  EVENT: "event",
  PARKOUR_START: "parkour_start",
  PARKOUR_RESET: "parkour_reset",
  RACE_COMPLETE: "race_complete",
  TREASURE_CLAIM: "treasure_claim",
  TRIGGER_WORLD_EVENT: "trigger_world_event",
  TELEPORT_SYNC: "teleport_sync",
  SPAWN_VEHICLE: "spawn_vehicle",
} as const;

// ============================================================
// Stage 3: Social Platform, Profiles, Achievements & API Types
// ============================================================

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarColor: string;
  level: number;
  xp: number;
  nextLevelXp: number;
  dronesDestroyed: number;
  bestParkourMs: number | null;
  postsCount: number;
  followersCount: number;
  followingCount: number;
  isFollowing?: boolean;
  isBlocked?: boolean;
  createdAt: string;
}

export interface AuthSession {
  token: string;
  user: UserProfile;
}

export type PostTag = "City" | "Parkour" | "Supercar" | "Bike" | "Arena" | "Social";

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorColor: string;
  authorLevel: number;
  text: string;
  createdAt: string;
}

export interface SocialPost {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorColor: string;
  authorLevel: number;
  caption: string;
  tag: PostTag;
  imageUrl: string | null;
  zone: string;
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
  authorFollowedByMe: boolean;
  createdAt: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: string;
  xpReward: number;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  level: number;
  xp: number;
  dronesDestroyed: number;
  bestParkourMs: number | null;
}

export interface SocialNotification {
  id: string;
  type: "like" | "comment" | "follow" | "achievement";
  actorName: string;
  actorColor: string;
  message: string;
  postId: string | null;
  read: boolean;
  createdAt: string;
}

export interface GameEventRewardPayload {
  kind: "drone_kill" | "parkour_complete" | "drive_start" | "social_post" | "chat_hello";
  elapsedMs?: number;
  count?: number;
}

export interface GameEventRewardResponse {
  profile: UserProfile;
  xpGained: number;
  leveledUp: boolean;
  unlockedAchievements: AchievementDef[];
}

