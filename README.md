# LIFEVERSE — Open City CGI Edition

> **Your virtual life. Your world. Your rules.**  
> A browser-based 3D multiplayer open-world city built with a pnpm monorepo, React, TypeScript, Babylon.js (PBR + ACES Filmic + Bloom CGI pipeline), Web Audio SFX, and Colyseus.

## Features

- **Full Multi-Block 3D Open City (`@lifeverse/game`)**
  - **Central Plaza**, **Apex Boulevard**, **Downtown Skyline** (tall reflective glass towers + rooftop beacons), **Emerald Park** (gazebo + pond), **Neon Social Club** (animated DJ equalizer bars), **Cyber Drone Arena**, **Sky Parkour**, and **Horizon Waterfront**
  - **CGI Rendering Pipeline**: Procedural sky dome & cubemap environment reflections, PBR clearcoat metallic car paint, wet-look asphalt roads, ACES Filmic tone mapping, bloom, FXAA, sharpen, and 2K soft shadows
  - **Dynamic Time of Day (`N`)**: Switch seamlessly between **Sunset**, **Night**, and **Day**
- **Drivable Vehicles & Bikes (Multiplayer Synced)**
  - **Supercars (`Apex GT Coupe`)**, **Muscle Cars (`Viper V8 GT`)**, **Urban SUVs (`Titan Urban SUV`)**, **Sport Bikes (`Volt R1 Bike`)**, and **Hoverbikes (`Nova Moto X`)** with rotating wheels, steering lean, underglow, nitro boost (`Shift`), brake (`Space`), horn (`H`), and engine audio
- **Living City NPCs & Autonomous Traffic**
  - Walking pedestrian NPCs on sidewalks & plaza loops, autonomous cruising traffic along the ring avenues, and patrolling cyber drones to shoot
- **Weapons, Shooting & Drone Arena**
  - **4 Weapon Slots (`1–4`)**: Hands, **Pulse Pistol**, **Neon SMG**, and **Apex Scatter** shotgun
  - Left-click to shoot, Right-click (or `C`) to aim over-the-shoulder, `R` to reload, glowing tracers, hit markers, explosions, Web Audio SFX, and score/KO sync
- **Live Minimap Radar & Responsive Mobile Controls**
  - Real-time canvas minimap showing roads, buildings, player heading, cars, bikes, NPCs, drones, parkour start, and remote players
  - Touch joystick + `DRIVE`/`EXIT`, `FIRE`, `RUN`/`NITRO`, and `JUMP`/`BRAKE` buttons on phones & tablets

## Quick Start & Same-Wi-Fi LAN Access (Laptop + Mobile)

```bash
pnpm install
pnpm dev
```

Vite is configured with `host: "0.0.0.0"` and a single-port `/ws` reverse proxy (`http://127.0.0.1:2567` with `ws: true`), so **every device connected to the same Wi-Fi** (your phone, tablet, or another laptop) can open LIFEVERSE using just **one URL**:

```text
http://<YOUR-LAPTOP-WIFI-IP>:5173
```

Find your laptop's Wi-Fi IP anytime with:

```powershell
Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -like '*Wi-Fi*' }
```

> If your phone can't load the page, allow Node.js / port `5173` on **Private networks** in Windows Defender Firewall, and make sure both devices are on the exact same Wi-Fi network (not Guest/AP-isolated Wi-Fi).

## Player communication

In a multiplayer city room, open **Players & calls** and select another player.
Use the message field for a private conversation or select **Video call**.
The other player can accept or decline. Calls include microphone and camera
toggles and an end button. City Chat remains available for room-wide messages.
Private messages are kept in the current browser session only.

Video calls require camera and microphone permission and a browser running
on HTTPS or localhost. A plain HTTP LAN address generally cannot access
these devices. Both players must be in the same multiplayer room.

The client defaults to a public STUN discovery service. Some networks require
a TURN relay. You can supply an ICE server array through the
`VITE_ICE_SERVERS` build environment variable. The value is JSON matching
the browser's `RTCIceServer[]` format. The default does not include a TURN
relay, so calls may fail on restrictive networks.

For local testing, run `pnpm dev` and join with two browser profiles or
devices. For separate devices, use an HTTPS deployment for camera access.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / Arrows | Move / Drive |
| `Shift` | Sprint / Nitro Boost |
| `Space` | Jump / Brake |
| `E` | Enter / Exit nearby car or bike |
| `1` – `4` | Hands / Pulse Pistol / Neon SMG / Apex Scatter |
| `Click` / `F` | Shoot |
| `Right-Click` / `C` | Over-the-shoulder Aim |
| `R` / `H` | Reload weapon / Honk horn |
| `N` / `P` | Cycle Sunset/Night/Day lighting / Parkour Start |
| `F1` – `F4` | Wave / Cheer / Dance / Celebrate emotes |
| `Enter` | City Chat |
| `Esc` | Controls & Pause Menu |

## Verification

```bash
pnpm typecheck
pnpm build
```
# LifeVerse
