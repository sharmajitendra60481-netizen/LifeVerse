import { useEffect, useRef } from "react";
import {
  ISLAND_CONFIG,
  ISLAND_POIS,
  getRawIslandHeight,
  getRiverCenterZ,
  getRiverHalfWidth,
} from "@lifeverse/game-config";
import type { MinimapBlip, Vec3 } from "@lifeverse/shared-types";

interface MinimapProps {
  position: Vec3;
  heading: number;
  blips: MinimapBlip[];
  zone: string;
  waypoint?: { x: number; z: number };
}

const SIZE = 152;
const SPAN = ISLAND_CONFIG.HALF_SIZE * 2; // 1560m × 1560m!

let cachedBaseMap: HTMLCanvasElement | null = null;

function getTerrainBaseCanvas(): HTMLCanvasElement {
  if (cachedBaseMap) return cachedBaseMap;
  const c = document.createElement("canvas");
  c.width = SIZE;
  c.height = SIZE;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(SIZE, SIZE);

  for (let py = 0; py < SIZE; py++) {
    const wz = -ISLAND_CONFIG.HALF_SIZE + (py / (SIZE - 1)) * SPAN;
    for (let px = 0; px < SIZE; px++) {
      const wx = -ISLAND_CONFIG.HALF_SIZE + (px / (SIZE - 1)) * SPAN;
      const h = getRawIslandHeight(wx, wz);
      const i = (py * SIZE + px) * 4;
      if (h < 0) {
        // Ocean / carved river water
        const deep = Math.max(0, Math.min(1, -h / 8));
        img.data[i] = Math.round(14 - deep * 8);
        img.data[i + 1] = Math.round(116 - deep * 56);
        img.data[i + 2] = Math.round(182 - deep * 58);
      } else if (h < 2.2) {
        // Sandy beaches / river banks
        img.data[i] = 194;
        img.data[i + 1] = 166;
        img.data[i + 2] = 114;
      } else if (h > 54) {
        // Snow peaks
        img.data[i] = 226;
        img.data[i + 1] = 234;
        img.data[i + 2] = 244;
      } else if (h > 28) {
        // Mountain rock
        img.data[i] = 94;
        img.data[i + 1] = 100;
        img.data[i + 2] = 110;
      } else if (Math.abs(wx) < 128 && Math.abs(wz + 5) < 118) {
        // Metro Central urban grid
        img.data[i] = 52;
        img.data[i + 1] = 64;
        img.data[i + 2] = 86;
      } else if (wx > -55 && wx < 265 && wz > 410 && wz < 525) {
        // Solaris Airfield plateau
        img.data[i] = 74;
        img.data[i + 1] = 84;
        img.data[i + 2] = 100;
      } else if (wx < -175) {
        // Redwood Forest
        img.data[i] = 24;
        img.data[i + 1] = 74;
        img.data[i + 2] = 36;
      } else {
        // Meadow plains
        img.data[i] = 38;
        img.data[i + 1] = 106;
        img.data[i + 2] = 48;
      }
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const toPx = (wx: number) => ((wx + ISLAND_CONFIG.HALF_SIZE) / SPAN) * SIZE;
  const toPy = (wz: number) => ((wz + ISLAND_CONFIG.HALF_SIZE) / SPAN) * SIZE;

  // Draw the two iconic steel river bridges
  ctx.fillStyle = "#E2E8F0";
  for (const bx of [ISLAND_CONFIG.BRIDGE_WEST_X, ISLAND_CONFIG.BRIDGE_EAST_X]) {
    const rz = getRiverCenterZ(bx);
    const rw = getRiverHalfWidth(bx) + 26;
    ctx.fillRect(toPx(bx) - 1.5, toPy(rz - rw), 3, (rw * 2 / SPAN) * SIZE);
  }

  // Draw runway stripe
  ctx.fillStyle = "#FBBF24";
  ctx.fillRect(toPx(-30), toPy(460), (275 / SPAN) * SIZE, 2.2);

  // POI initials
  ctx.font = "700 6.5px Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.fillText("CITY", toPx(0), toPy(0));
  ctx.fillText("FOREST", toPx(-355), toPy(30));
  ctx.fillText("VILLAGE", toPx(-305), toPy(-145));
  ctx.fillText("AIRFIELD", toPx(105), toPy(455));
  ctx.fillText("PEAK", toPx(-60), toPy(-425));
  ctx.fillText("PORT", toPx(265), toPy(112));

  cachedBaseMap = c;
  return c;
}

export function Minimap({ position, heading, blips, zone, waypoint }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== SIZE * dpr || canvas.height !== SIZE * dpr) {
      canvas.width = SIZE * dpr;
      canvas.height = SIZE * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Blit pre-rendered terrain + river + bridges + labels in 0.05ms!
    ctx.drawImage(getTerrainBaseCanvas(), 0, 0);

    const toPx = (wx: number) => ((wx + ISLAND_CONFIG.HALF_SIZE) / SPAN) * SIZE;
    const toPy = (wz: number) => ((wz + ISLAND_CONFIG.HALF_SIZE) / SPAN) * SIZE;

    // Subtle POI dots
    for (const p of ISLAND_POIS) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.arc(toPx(p.x), toPy(p.z), 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Dynamic blips
    for (const b of blips) {
      const bx = toPx(b.x);
      const by = toPy(b.z);
      if (b.kind === "heli") {
        ctx.fillStyle = "#22D3EE";
        ctx.fillRect(bx - 2.3, by - 2.3, 4.6, 4.6);
      } else if (b.kind === "boat") {
        ctx.fillStyle = "#0EA5E9";
        ctx.beginPath();
        ctx.moveTo(bx, by - 3.2);
        ctx.lineTo(bx + 2.6, by);
        ctx.lineTo(bx, by + 3.2);
        ctx.lineTo(bx - 2.6, by);
        ctx.closePath();
        ctx.fill();
      } else if (b.kind === "car") {
        ctx.fillStyle = "#38BDF8";
        ctx.fillRect(bx - 1.5, by - 1.5, 3, 3);
      } else if (b.kind === "bike") {
        ctx.fillStyle = "#A78BFA";
        ctx.beginPath();
        ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === "drone") {
        ctx.fillStyle = "#F43F5E";
        ctx.beginPath();
        ctx.arc(bx, by, 2.0, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === "treasure") {
        ctx.fillStyle = "#FDE047";
        ctx.beginPath();
        ctx.arc(bx, by, 1.9, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === "race") {
        ctx.strokeStyle = "#FBBF24";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (b.kind === "remote") {
        ctx.fillStyle = "#34D399";
        ctx.beginPath();
        ctx.arc(bx, by, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (waypoint) {
      const wx = toPx(waypoint.x);
      const wy = toPy(waypoint.z);
      ctx.strokeStyle = "#F472B6";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(wx, wy, 5, 0, Math.PI * 2);
      ctx.moveTo(wx - 7, wy);
      ctx.lineTo(wx + 7, wy);
      ctx.moveTo(wx, wy - 7);
      ctx.lineTo(wx, wy + 7);
      ctx.stroke();
    }

    // Local player arrow
    const px = toPx(position.x);
    const py = toPy(position.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(Math.sin(heading), Math.cos(heading)));
    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = "#22D3EE";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 5.2);
    ctx.lineTo(-3.4, -3.6);
    ctx.lineTo(0, -1.8);
    ctx.lineTo(3.4, -3.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [position, heading, blips, waypoint]);

  return (
    <div className="lv-minimap-card">
      <canvas ref={canvasRef} className="lv-minimap-canvas" style={{ width: SIZE, height: SIZE }} />
      <div className="lv-minimap-footer">
        <span className="lv-minimap-zone">{zone}</span>
        <span className="lv-minimap-legend">
          <i style={{ background: "#22D3EE" }} /> Heli
          <i style={{ background: "#FDE047", marginLeft: 5 }} /> Relic
          <i style={{ background: "#34D399", marginLeft: 5 }} /> Player
        </span>
      </div>
    </div>
  );
}
