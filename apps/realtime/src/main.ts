import http from "node:http";
import express from "express";
import cors from "cors";
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { NETWORK_CONFIG } from "@lifeverse/game-config";
import { ROOM_NAMES } from "@lifeverse/shared-types";
import { CityRoom } from "./rooms/CityRoom.js";

const PORT = Number(process.env.PORT ?? NETWORK_CONFIG.DEFAULT_REALTIME_PORT);
const HOST = process.env.HOST ?? "0.0.0.0";

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "lifeverse-realtime",
    room: ROOM_NAMES.CITY,
    uptimeSec: Math.round(process.uptime()),
  });
});

app.get("/", (_req, res) => {
  res.json({
    name: "LIFEVERSE Realtime Server",
    version: "0.1.0",
    room: ROOM_NAMES.CITY,
    health: "/health",
  });
});

const server = http.createServer(app);
const gameServer = new Server({
  transport: new WebSocketTransport({
    server,
  }),
});

gameServer.define(ROOM_NAMES.CITY, CityRoom);

gameServer.listen(PORT, HOST).then(() => {
  console.log(`
================================================
  LIFEVERSE Realtime Server (Prototype 0.1)
  HTTP Health: http://localhost:${PORT}/health
  WebSocket:   ws://localhost:${PORT}
  Room:        ${ROOM_NAMES.CITY}
================================================
`);
}).catch((err: unknown) => {
  console.error("Failed to start LIFEVERSE realtime server:", err);
  process.exit(1);
});
