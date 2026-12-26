import { Schema, MapSchema, defineTypes } from "@colyseus/schema";

export class PlayerSchema extends Schema {
  sessionId = "";
  name = "Explorer";
  color = "#3B82F6";
  x = 0;
  y = 0.05;
  z = 11.5;
  rotationY = Math.PI;
  animation = "idle";
  emote = "";
  grounded = true;
  lastSeq = 0;
  parkourActive = false;
  parkourStartTime = 0;
  parkourBestMs = 0;
  vehicleId = "";
  seatIndex = -1;
  weapon = "pulse";
  hp = 100;
  maxHp = 100;
  score = 0;
}

defineTypes(PlayerSchema, {
  sessionId: "string",
  name: "string",
  color: "string",
  x: "number",
  y: "number",
  z: "number",
  rotationY: "number",
  animation: "string",
  emote: "string",
  grounded: "boolean",
  lastSeq: "number",
  parkourActive: "boolean",
  parkourStartTime: "number",
  parkourBestMs: "number",
  vehicleId: "string",
  seatIndex: "number",
  weapon: "string",
  hp: "number",
  maxHp: "number",
  score: "number",
});

export class VehicleSchema extends Schema {
  id = "";
  kind = "supercar";
  name = "Apex GT Coupe";
  color = "#06B6D4";
  x = 0;
  y = 0;
  z = 0;
  rotationY = 0;
  speed = 0;
  steerAngle = 0;
  boosting = false;
  drifting = false;
  airborne = false;
  driverId = "";
}

defineTypes(VehicleSchema, {
  id: "string",
  kind: "string",
  name: "string",
  color: "string",
  x: "number",
  y: "number",
  z: "number",
  rotationY: "number",
  speed: "number",
  steerAngle: "number",
  boosting: "boolean",
  drifting: "boolean",
  airborne: "boolean",
  driverId: "string",
});

export class CityState extends Schema {
  players = new MapSchema<PlayerSchema>();
  vehicles = new MapSchema<VehicleSchema>();
  maxPlayers = 16;
  playerCount = 0;
  worldName = "LIFEVERSE — Open City";
  serverTime = 0;
}

defineTypes(CityState, {
  players: { map: PlayerSchema },
  vehicles: { map: VehicleSchema },
  maxPlayers: "number",
  playerCount: "number",
  worldName: "string",
  serverTime: "number",
});
