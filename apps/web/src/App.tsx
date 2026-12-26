import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Camera,
  Car,
  Compass,
  Crosshair,
  Eye,
  Flag,
  HelpCircle,
  Loader2,
  LogOut,
  Moon,
  RotateCcw,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Sunset,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  Zap,
} from "lucide-react";
import { LifeverseGame } from "@lifeverse/game";
import { AVATAR_COLORS, EMOTES, ISLAND_POIS, NETWORK_CONFIG, WEAPON_LIST } from "@lifeverse/game-config";
import type {
  CameraMode,
  ChatMessage,
  EmoteId,
  GameEvent,
  HudTelemetry,
  RoomStatus,
  TimeOfDayMode,
  UserProfile,
  WeaponId,
} from "@lifeverse/shared-types";

const CAMERA_LABELS: Record<CameraMode, string> = {
  third: "3rd Person",
  action: "Shoulder",
  far: "Wide",
  first: "1st Person",
  top: "Overhead",
};
import { ChatPanel } from "./components/ChatPanel";
import { PlayerCommunications, type CityPlayer, type CommunicationsHandle, type PlayerWaypoint } from "./components/PlayerCommunications";
import { Minimap } from "./components/Minimap";
import { MobileControls } from "./components/MobileControls";
import { SocialHub, type SocialTab } from "./components/SocialHub";
import { getStoredToken, socialApi } from "./services/api";

function getDefaultRealtimeUrl(): string {
  const fromEnv = import.meta.env.VITE_REALTIME_URL as string | undefined;
  if (fromEnv) return fromEnv;
  if (window.location.hostname.endsWith("github.io")) return "";
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  // Use Vite's /ws reverse proxy when on dev port 5173 so phones & laptops on the same Wi-Fi
  // work over ONE single port (no extra firewall rule needed for port 2567).
  if (import.meta.env.DEV || window.location.port === "5173") {
    return `${proto}://${window.location.host}/ws`;
  }
  const host = window.location.hostname || "localhost";
  return `${proto}://${host}:${NETWORK_CONFIG.DEFAULT_REALTIME_PORT}`;
}

function toHealthUrl(wsUrl: string): string {
  try {
    const u = new URL(wsUrl);
    u.protocol = u.protocol === "wss:" ? "https:" : "http:";
    const base = u.pathname.replace(/\/+$/, "");
    u.pathname = `${base}/health`;
    u.search = "";
    return u.toString();
  } catch {
    return `/health`;
  }
}

function formatMs(ms: number): string {
  return `${(ms / 1000).toFixed(2)}s`;
}

function makeRandomName(): string {
  const prefixes = ["Nova", "Sky", "Vibe", "Apex", "Pixel", "Echo", "Aero", "Luna"];
  return `${prefixes[Math.floor(Math.random() * prefixes.length)]}_${Math.floor(10 + Math.random() * 89)}`;
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<LifeverseGame | null>(null);

  const [inWorld, setInWorld] = useState(false);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [muted, setMuted] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDayMode>("day");
  const [cameraMode, setCameraMode] = useState<CameraMode>("third");
  const [socialOpen, setSocialOpen] = useState(false);
  const [socialTab, setSocialTab] = useState<SocialTab>("feed");
  const [garageOpen, setGarageOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [pendingSnapshot, setPendingSnapshot] = useState<string | null>(null);

  const [playerName, setPlayerName] = useState(() => localStorage.getItem("lifeverse.name") || makeRandomName());
  const [avatarColor, setAvatarColor] = useState(() => localStorage.getItem("lifeverse.color") || AVATAR_COLORS[0].hex);
  const [serverUrl, setServerUrl] = useState(() => getDefaultRealtimeUrl());
  const [serverHealth, setServerHealth] = useState<"checking" | "online" | "offline">("checking");

  const [status, setStatus] = useState<RoomStatus>({
    roomId: "",
    connected: false,
    connecting: false,
    playerCount: 0,
    maxPlayers: NETWORK_CONFIG.DEFAULT_MAX_PLAYERS,
    pingMs: null,
    error: null,
  });

  const [telemetry, setTelemetry] = useState<HudTelemetry>({
    fps: 60,
    zone: "Central Plaza",
    position: { x: 0, y: 0, z: 11.5 },
    heading: Math.PI,
    grounded: true,
    parkourActive: false,
    parkourTimeMs: 0,
    parkourBestMs: null,
    nearbyPlayers: 0,
    hp: 100,
    maxHp: 100,
    score: 0,
    dronesDestroyed: 0,
    weapon: "pulse",
    ammo: 16,
    maxAmmo: 16,
    reloading: false,
    vehicle: null,
    race: {
      active: false,
      countdown: 0,
      checkpointIndex: 0,
      totalCheckpoints: 8,
      elapsedMs: 0,
      bestMs: null,
      nextGate: null,
    },
    treasure: {
      collected: 0,
      total: 10,
    },
    worldEvent: null,
    interactPrompt: null,
    blips: [],
    hitMarkerAt: 0,
    hitKill: false,
    aiming: false,
    cameraMode: "third",
  });

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [cityPlayers, setCityPlayers] = useState<CityPlayer[]>([]);
  const [waypoint, setWaypoint] = useState<PlayerWaypoint | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState("");
  const communicationsRef = useRef<CommunicationsHandle>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  // Restore saved Social API session on load
  useEffect(() => {
    if (!getStoredToken()) return;
    socialApi
      .me()
      .then((res) => {
        setCurrentUser(res.user);
      })
      .catch(() => {
        // Ignore expired token
      });
  }, []);

  const reportReward = useCallback(
    (kind: "drone_kill" | "parkour_complete" | "drive_start" | "chat_hello", elapsedMs?: number) => {
      if (!getStoredToken()) return;
      socialApi
        .reportGameEvent({ kind, elapsedMs })
        .then((res) => {
          setCurrentUser(res.profile);
          if (res.unlockedAchievements.length > 0) {
            const a = res.unlockedAchievements[0];
            pushToast(`🏅 Badge Unlocked: ${a.icon} ${a.title} (+${a.xpReward} XP)`);
          } else if (res.leveledUp) {
            pushToast(`⬆️ Level Up! You are now Level ${res.profile.level}!`);
          }
        })
        .catch(() => {
          // ignore network errors silently during gameplay
        });
    },
    [pushToast]
  );

  const openSnapAndShare = useCallback(() => {
    const shot = gameRef.current?.captureSnapshot() ?? null;
    setPendingSnapshot(shot);
    setSocialTab("share");
    setSocialOpen(true);
  }, []);

  useEffect(() => {
    if (inWorld) return;
    if (!serverUrl.trim()) {
      setServerHealth("offline");
      return;
    }
    let cancelled = false;
    const check = async () => {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 2500);
        const res = await fetch(toHealthUrl(serverUrl), { signal: ctrl.signal });
        clearTimeout(t);
        if (!cancelled) setServerHealth(res.ok ? "online" : "offline");
      } catch {
        if (!cancelled) setServerHealth("offline");
      }
    };
    setServerHealth("checking");
    void check();
    const id = setInterval(check, 5000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [serverUrl, inWorld]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = new LifeverseGame(canvas, {
      onStatus: (next) => {
        setStatus(next);
        if (!next.connected && !next.connecting) {
          setCityPlayers([]);
          setLocalPlayerId("");
        }
      },
      onPlayerPresence: (player, joined, isLocal) => {
        if (isLocal) {
          setLocalPlayerId(player.sessionId);
          return;
        }
        setCityPlayers((old) => joined
          ? [...old.filter((p) => p.sessionId !== player.sessionId), player]
          : old.filter((p) => p.sessionId !== player.sessionId));
      },
      onPlayerLocation: (id, position) => {
        setCityPlayers((old) => old.map((p) => p.sessionId === id ? { ...p, position } : p));
      },
      onDirectMessage: (message) => communicationsRef.current?.receiveMessage(message),
      onCallSignal: (signal) => communicationsRef.current?.receiveSignal(signal),
      onChatHistory: (messages) => setChatMessages(messages),
      onChatMessage: (message) => {
        setChatMessages((prev) => [...prev.slice(-(NETWORK_CONFIG.CHAT_HISTORY_LIMIT - 1)), message]);
      },
      onEvent: (event: GameEvent) => {
        if (event.type === "PLAYER_JOINED") pushToast(`${event.name} joined the city`);
        else if (event.type === "PLAYER_LEFT") pushToast(`${event.name} left the city`);
        else if (event.type === "PARKOUR_COMPLETE") {
          pushToast(`🏆 ${event.name} finished Parkour in ${formatMs(event.elapsedMs)}!`);
          reportReward("parkour_complete", event.elapsedMs);
        } else if (event.type === "RACE_COMPLETE") {
          pushToast(`🏁 ${event.name} won Grand Prix Race in ${formatMs(event.elapsedMs)}! (+600)`);
        } else if (event.type === "TREASURE_FOUND") {
          pushToast(`💎 ${event.name} found relic ${event.count}/${event.total}!`);
        } else if (event.type === "WORLD_EVENT") {
          pushToast(`${event.event.title}: ${event.event.subtitle}`);
        } else if (event.type === "PLAYER_HIT" && event.ko) pushToast(`${event.attackerName} scored a KO!`);
        else if (event.type === "RATE_LIMITED") pushToast(event.message);
      },
      onTelemetry: (t) => setTelemetry(t),
      onEscape: () => setMenuOpen((o) => !o),
      onTimeOfDayChange: (mode) => setTimeOfDay(mode),
      onCameraModeChange: (mode) => {
        setCameraMode(mode);
        pushToast(`Camera: ${CAMERA_LABELS[mode]}`);
      },
      onDroneKilled: () => reportReward("drone_kill"),
      onVehicleDriveStart: () => reportReward("drive_start"),
      onRaceComplete: (ms) => {
        pushToast(`🏁 Grand Prix Complete in ${formatMs(ms)}! (+600 pts)`);
        reportReward("parkour_complete", ms);
      },
      onTreasureFound: (label, count, total) => {
        pushToast(`💎 Found ${label}! (${count}/${total})`);
      },
    });
    gameRef.current = game;
    return () => {
      game.dispose();
      gameRef.current = null;
    };
  }, [pushToast, reportReward]);

  const handleEnter = async () => {
    if (!gameRef.current || joining) return;
    const cleanName = playerName.trim() || "Explorer";
    localStorage.setItem("lifeverse.name", cleanName);
    localStorage.setItem("lifeverse.color", avatarColor);
    setJoining(true);
    setJoinError(null);
    setChatMessages([]);

    const trimmedUrl = serverUrl.trim();
    if (!trimmedUrl) {
      await gameRef.current.enterSoloWorld({ name: cleanName, color: avatarColor });
      setInWorld(true);
      setMenuOpen(false);
      setJoining(false);
      pushToast(`Welcome to LIFEVERSE, ${cleanName}! Solo Open World ready — press E to drive/sail/fly.`);
      return;
    }

    try {
      await gameRef.current.enterWorld(trimmedUrl, { name: cleanName, color: avatarColor });
      setInWorld(true);
      setMenuOpen(false);
      pushToast(`Welcome to LIFEVERSE Open City, ${cleanName}! Press E near cars/bikes to drive.`);
    } catch {
      // Seamless automatic fallback to Solo Open World so players are never blocked!
      await gameRef.current.enterSoloWorld({ name: cleanName, color: avatarColor });
      setInWorld(true);
      setMenuOpen(false);
      pushToast(`Server unreachable — launched Solo Open World! Press E to drive cars, boats & choppers.`);
    } finally {
      setJoining(false);
    }
  };

  const handleLeave = async () => {
    setMenuOpen(false);
    setInWorld(false);
    await gameRef.current?.leaveWorld();
    setChatMessages([]);
    setWaypoint(null);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    gameRef.current?.setMuted(next);
  };

  const cycleTime = () => {
    gameRef.current?.cycleTimeOfDay();
  };

  const selectWeapon = (w: WeaponId) => {
    gameRef.current?.selectWeapon(w);
  };

  const handleEmote = (emote: EmoteId) => {
    gameRef.current?.sendEmote(emote);
  };

  const selectedColorLabel = useMemo(
    () => AVATAR_COLORS.find((c) => c.hex === avatarColor)?.label ?? "Cobalt Pulse",
    [avatarColor]
  );

  const hitActive = performance.now() - telemetry.hitMarkerAt < 180;
  const trackedPlayer = waypoint?.playerId ? cityPlayers.find((p) => p.sessionId === waypoint.playerId) : undefined;
  const trackedPosition = trackedPlayer?.position ?? waypoint?.position;
  const trackedDistance = trackedPosition
    ? Math.round(Math.hypot(trackedPosition.x - telemetry.position.x, trackedPosition.z - telemetry.position.z))
    : 0;
  const trackedDirection = trackedPosition
    ? ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][
      (Math.round(Math.atan2(trackedPosition.x - telemetry.position.x, telemetry.position.z - trackedPosition.z) / (Math.PI / 4)) + 8) % 8
    ]
    : "";

  return (
    <div className="lv-root">
      <canvas ref={canvasRef} className="lv-canvas" />

      {/* LANDING / ENTRY OVERLAY */}
      {!inWorld && (
        <div
          className="lv-landing-backdrop"
          style={{
            backgroundImage: `linear-gradient(135deg, rgba(6,10,24,0.72), rgba(14,22,48,0.52)), url('${import.meta.env.BASE_URL}frames/hero_world.jpg')`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <div className="lv-landing-card">
            <div className="lv-brand-row">
              <span className="lv-badge">
                <Sparkles size={12} /> Open City CGI Edition
              </span>
              <span className="lv-status-pill">
                <span className={`lv-dot ${serverUrl.trim() ? serverHealth : "online"}`} />
                {!serverUrl.trim()
                  ? "Solo Play Ready"
                  : serverHealth === "online"
                  ? "Server Online"
                  : serverHealth === "checking"
                  ? "Checking…"
                  : "Solo Fallback"}
              </span>
            </div>

            <h1 className="lv-title">LIFEVERSE</h1>
            <p className="lv-subtitle">
              Full 3D open-world city with supercars, sport bikes, living NPCs, drone arena, blasters & multiplayer.
            </p>

            <div style={{ marginBottom: 14 }}>
              <label className="lv-field-label" htmlFor="lv-name-input">
                <span>Display Name</span>
                <span style={{ color: "var(--muted)" }}>
                  {playerName.length}/{NETWORK_CONFIG.MAX_NAME_LENGTH}
                </span>
              </label>
              <input
                id="lv-name-input"
                className="lv-input"
                maxLength={NETWORK_CONFIG.MAX_NAME_LENGTH}
                placeholder="Enter your name"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleEnter();
                }}
              />
            </div>

            <div>
              <div className="lv-field-label">
                <span>Avatar Color</span>
                <span style={{ color: avatarColor }}>{selectedColorLabel}</span>
              </div>
              <div className="lv-color-grid">
                {AVATAR_COLORS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.label}
                    className={`lv-swatch ${avatarColor === preset.hex ? "selected" : ""}`}
                    style={{ background: preset.hex }}
                    onClick={() => setAvatarColor(preset.hex)}
                  />
                ))}
              </div>
            </div>

            <button type="button" className="lv-primary-btn" disabled={joining} onClick={() => void handleEnter()}>
              {joining ? (
                <>
                  <Loader2 size={18} style={{ animation: "spin 1s linear infinite" }} /> Entering City…
                </>
              ) : (
                <>
                  <Compass size={18} /> {serverUrl.trim() ? "Enter LIFEVERSE City" : "Play LIFEVERSE (Solo)"}
                </>
              )}
            </button>

            {joinError && <div className="lv-error-box">{joinError}</div>}

            <button type="button" className="lv-adv-toggle" onClick={() => setShowAdvanced((s) => !s)}>
              <Settings size={13} />
              {showAdvanced ? "Hide server settings" : "Server connection settings"}
            </button>

            {showAdvanced && (
              <div style={{ marginTop: 8 }}>
                <input
                  className="lv-input"
                  placeholder="Optional multiplayer ws:// or wss:// URL (blank = Solo Mode)"
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="lv-feature-strip">
            <button
              type="button"
              className="lv-feature-chip"
              style={{ cursor: "pointer", borderColor: "rgba(34,211,238,0.5)" }}
              onClick={() => {
                setSocialTab("feed");
                setSocialOpen(true);
              }}
            >
              <Sparkles size={13} color="#22d3ee" /> Open Social Feed & Ranks
            </button>
            <span className="lv-feature-chip">
              <Car size={13} color="#22d3ee" /> Cars & Sport Bikes
            </span>
            <span className="lv-feature-chip">
              <Crosshair size={13} color="#f43f5e" /> Blasters & Drone Arena
            </span>
          </div>
        </div>
      )}

      {/* IN-WORLD HUD */}
      {inWorld && (
        <div className="lv-hud">
          {/* Top Bar (Flex row — zero overlap at any width) */}
          <div className="lv-top-bar">
            <div className="lv-top-left">
              <div className="lv-pill">
                <Users size={13} color="#34d399" />
                {status.playerCount}/{status.maxPlayers}
              </div>
              <div className="lv-pill">
                <Shield size={13} color="#38bdf8" />
                {telemetry.hp}
              </div>
              <div className="lv-pill score">
                <Trophy size={13} color="#fbbf24" />
                {telemetry.score}
              </div>
              <div className="lv-pill" style={{ borderColor: "rgba(253,224,71,0.45)", color: "#fef08a" }} title="Golden Relics Found">
                💎 {telemetry.treasure.collected}/{telemetry.treasure.total}
              </div>
              <div className="lv-pill" style={{ color: "#cbd5e1" }}>
                <Activity size={13} color="#818cf8" />
                {telemetry.fps} FPS
                {status.pingMs !== null && (
                  <>
                    <span style={{ opacity: 0.35 }}>•</span>
                    <Wifi size={12} color={status.pingMs < 90 ? "#34d399" : "#fbbf24"} />
                    {status.pingMs}ms
                  </>
                )}
              </div>
            </div>

            <div className="lv-top-right lv-hud-interactive">
              <button type="button" className="lv-icon-btn" style={{ borderColor: "rgba(232,121,249,0.55)" }} title="Open Social Feed, Ranks & Badges" onClick={() => { setSocialTab("feed"); setSocialOpen(true); }}>
                <Sparkles size={14} color="#e879f9" />
                Social
              </button>
              <button type="button" className="lv-icon-btn" style={{ borderColor: "rgba(34,211,238,0.55)" }} title="Snap & Share 3D Moment" onClick={openSnapAndShare}>
                <Camera size={14} color="#22d3ee" />
                Snap
              </button>
              <button type="button" className="lv-icon-btn" title="Cycle Camera View (V)" onClick={() => gameRef.current?.cycleCameraMode()}>
                <Eye size={14} color="#67e8f9" />
                {CAMERA_LABELS[cameraMode]}
              </button>
              <button type="button" className="lv-icon-btn" title="Cycle Lighting: Sunset / Night / Day (N)" onClick={cycleTime}>
                {timeOfDay === "sunset" ? <Sunset size={14} color="#fb923c" /> : timeOfDay === "night" ? <Moon size={14} color="#818cf8" /> : <Sun size={14} color="#fde047" />}
                {timeOfDay === "sunset" ? "Sunset" : timeOfDay === "night" ? "Night" : "Day"}
              </button>
              <button type="button" className="lv-icon-btn" style={{ borderColor: "rgba(34,211,238,0.55)" }} title="Open Solaris Island Fast-Travel Map (1560m × 1560m)" onClick={() => setMapOpen((m) => !m)}>
                <Compass size={14} color="#34d399" />
                Map
              </button>
              <button type="button" className="lv-icon-btn" style={{ borderColor: "rgba(34,211,238,0.55)" }} title="Spawn Supercar, Bike or Helicopter!" onClick={() => setGarageOpen((g) => !g)}>
                <Car size={14} color="#22d3ee" />
                Garage
              </button>
              <button type="button" className="lv-icon-btn" style={{ borderColor: "rgba(251,191,36,0.55)" }} title="Start Grand Prix Street Race" onClick={() => (telemetry.race.active ? gameRef.current?.cancelStreetRace() : gameRef.current?.startStreetRace())}>
                <Flag size={14} color="#fbbf24" />
                {telemetry.race.active ? "Stop" : "Race"}
              </button>
              <button type="button" className="lv-icon-btn" title="Jump to Mega Stunt Park" onClick={() => gameRef.current?.teleportToStuntPark()}>
                <Zap size={14} color="#fb923c" />
                Stunts
              </button>
              <button type="button" className="lv-icon-btn" title="Trigger Live City Event" onClick={() => gameRef.current?.triggerWorldEvent()}>
                <Sparkles size={14} color="#34d399" />
                Event
              </button>
              <button type="button" className="lv-icon-btn" title="Teleport to Drone Arena" onClick={() => gameRef.current?.teleportToArena()}>
                <Crosshair size={14} color="#f43f5e" />
                Arena
              </button>
              <button type="button" className="lv-icon-btn" title="Teleport to Sky Parkour (P)" onClick={() => gameRef.current?.resetParkour()}>
                <RotateCcw size={14} color="#38bdf8" />
                Parkour
              </button>
              <button type="button" className="lv-icon-btn" title={muted ? "Unmute Audio" : "Mute Audio"} onClick={toggleMute}>
                {muted ? <VolumeX size={14} color="#fb7185" /> : <Volume2 size={14} color="#34d399" />}
              </button>
              <button type="button" className="lv-icon-btn" title="Controls & Menu (Esc)" onClick={() => setMenuOpen((o) => !o)}>
                <HelpCircle size={14} />
                Menu
              </button>
            </div>
          </div>

          {/* Below Top Bar: Live World Event, Race, Parkour Timer & Toasts */}
          <div className="lv-top-center">
            {telemetry.worldEvent && telemetry.worldEvent.endsAt > Date.now() && (
              <div className="lv-pill" style={{ borderColor: telemetry.worldEvent.color, background: "rgba(10,15,32,0.92)", color: "#f8fafc" }}>
                <strong style={{ color: telemetry.worldEvent.color }}>{telemetry.worldEvent.title}</strong>
                <span style={{ opacity: 0.78, fontSize: 11 }}>{telemetry.worldEvent.subtitle}</span>
              </div>
            )}
            {telemetry.race.active && (
              <div className="lv-pill timer" style={{ borderColor: "#22d3ee", color: "#67e8f9" }}>
                <Flag size={13} />
                {telemetry.race.countdown > 0
                  ? `GO IN ${telemetry.race.countdown}...`
                  : `GATE ${telemetry.race.checkpointIndex + 1}/${telemetry.race.totalCheckpoints} • ${formatMs(telemetry.race.elapsedMs)}`}
              </div>
            )}
            {telemetry.parkourActive && (
              <div className="lv-pill timer">
                <Flag size={13} /> Parkour: {formatMs(telemetry.parkourTimeMs)}
              </div>
            )}
            {toast && <div className="lv-toast">{toast}</div>}
          </div>

          {/* Live Minimap Radar */}
          <Minimap position={telemetry.position} heading={telemetry.heading} blips={telemetry.blips} zone={telemetry.zone} waypoint={trackedPosition} />
          {waypoint && trackedPosition && <div className="lv-tracking-card lv-hud-interactive">
            <strong>📍 {waypoint.name}</strong>
            <span>{trackedDistance} m {trackedDirection} · X {Math.round(trackedPosition.x)} · Z {Math.round(trackedPosition.z)}
              {waypoint.playerId && !trackedPlayer ? " · Last known" : ""}</span>
            <button onClick={() => setWaypoint(null)}>Stop tracking</button>
          </div>}

          {/* Crosshair when on foot with a weapon */}
          {!telemetry.vehicle && telemetry.weapon !== "none" && (
            <div
              className={`lv-crosshair ${telemetry.aiming ? "aiming" : ""} ${hitActive ? (telemetry.hitKill ? "kill" : "hit") : ""}`}
            />
          )}

          {/* Vehicle/Interaction prompt */}
          {telemetry.interactPrompt && <div className="lv-interact-prompt">{telemetry.interactPrompt}</div>}

          {/* Vehicle Speedometer */}
          {telemetry.vehicle && (
            <div className="lv-speedo">
              <div className="lv-speedo-name" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>{telemetry.vehicle.name}</span>
                {telemetry.vehicle.airborne && <span style={{ color: "#fbbf24" }}>AIR</span>}
                {!telemetry.vehicle.airborne && telemetry.vehicle.drifting && <span style={{ color: "#e879f9" }}>DRIFT</span>}
              </div>
              <div className="lv-speedo-val">
                {telemetry.vehicle.speedKmh}
                <span className="lv-speedo-unit">KM/H</span>
                {telemetry.vehicle.boosting && <Zap size={16} color="#22d3ee" style={{ marginLeft: "auto" }} />}
              </div>
              <div className="lv-boost-track">
                <div className="lv-boost-fill" style={{ width: `${telemetry.vehicle.boostEnergy}%` }} />
              </div>
            </div>
          )}

          {/* Bottom-left Chat */}
          <PlayerCommunications
            ref={communicationsRef}
            players={cityPlayers}
            connected={status.connected}
            localId={localPlayerId}
            position={telemetry.position}
            onTrack={setWaypoint}
            onShareLocation={(to) => gameRef.current?.shareLocation(to)}
            sendMessage={(to, text) => gameRef.current?.sendDirect(to, text)}
            sendSignal={(signal) => gameRef.current?.sendCallSignal(signal)}
          />
          <ChatPanel
            messages={chatMessages}
            localId={localPlayerId}
            connected={status.connected}
            shortcutsEnabled={!menuOpen && !socialOpen && !garageOpen && !mapOpen}
            onReply={status.connected ? (id) => communicationsRef.current?.openPlayer(id) : undefined}
            onSend={(text) => {
              gameRef.current?.sendChat(text);
              reportReward("chat_hello");
            }}
          />

          {/* Bottom-right Weapons + Emotes */}
          <div className="lv-bottom-right lv-hud-interactive">
            {!telemetry.vehicle && (
              <div className="lv-weapon-bar">
                {WEAPON_LIST.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    className={`lv-weapon-btn ${telemetry.weapon === w.id ? "active" : ""}`}
                    onClick={() => selectWeapon(w.id)}
                  >
                    <span style={{ opacity: 0.65 }}>{w.slot}</span>
                    {w.label}
                  </button>
                ))}
                {telemetry.weapon !== "none" && (
                  <span className="lv-ammo-pill">
                    {telemetry.reloading ? "RELOAD…" : `${telemetry.ammo}/${telemetry.maxAmmo}`}
                  </span>
                )}
              </div>
            )}

            <div className="lv-emote-bar">
              {EMOTES.map((emote) => (
                <button
                  key={emote.id}
                  type="button"
                  className="lv-emote-btn"
                  title={`${emote.label} (${emote.shortcut})`}
                  onClick={() => handleEmote(emote.id)}
                >
                  <span>{emote.icon}</span>
                  <span>{emote.label}</span>
                </button>
              ))}
            </div>
          </div>

            <MobileControls
            inVehicle={Boolean(telemetry.vehicle)}
            isAircraft={telemetry.vehicle?.kind === "helicopter"}
            canInteract={Boolean(
              telemetry.interactPrompt &&
                (telemetry.interactPrompt.includes("drive") || telemetry.interactPrompt.includes("board"))
            )}
            hasWeapon={telemetry.weapon !== "none"}
            cameraLabel={CAMERA_LABELS[cameraMode]}
            onMove={(x, y) => gameRef.current?.setMobileMove(x, y)}
            onLook={(dx, dy) => gameRef.current?.rotateCamera(dx, dy)}
            onJump={() => gameRef.current?.triggerJump()}
            onJumpHold={(held) => gameRef.current?.setMobileJumpHeld(held)}
            onDescendHold={(held) => gameRef.current?.setMobileDescend(held)}
            onSprint={(active) => gameRef.current?.setMobileSprint(active)}
            onAim={(active) => gameRef.current?.setMobileAim(active)}
            onFire={() => gameRef.current?.triggerFire()}
            onReload={() => gameRef.current?.startReload()}
            onHorn={() => gameRef.current?.honk()}
            onInteract={() => gameRef.current?.toggleVehicle()}
            onCycleCamera={() => gameRef.current?.cycleCameraMode()}
          />
        </div>
      )}

      {/* PAUSE / CONTROLS MODAL */}
      {inWorld && menuOpen && (
        <div className="lv-modal-backdrop" onClick={() => setMenuOpen(false)}>
          <div className="lv-modal" onClick={(e) => e.stopPropagation()}>
            <h2>LIFEVERSE Controls</h2>
            <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>
              Room <code style={{ color: "#67e8f9" }}>{status.roomId || "—"}</code> • {status.playerCount}/{status.maxPlayers} online • Drones destroyed: {telemetry.dronesDestroyed}
            </p>

            <div className="lv-key-grid">
              <div className="lv-key-item"><span>Move / Drive</span><span className="lv-kbd">W A S D</span></div>
              <div className="lv-key-item"><span>Sprint / Nitro</span><span className="lv-kbd">Shift</span></div>
              <div className="lv-key-item"><span>Jump / Brake</span><span className="lv-kbd">Space</span></div>
              <div className="lv-key-item"><span>Enter / Exit Car</span><span className="lv-kbd">E</span></div>
              <div className="lv-key-item"><span>Weapons</span><span className="lv-kbd">1 – 4</span></div>
              <div className="lv-key-item"><span>Shoot / Aim</span><span className="lv-kbd">Click / R-Click</span></div>
              <div className="lv-key-item"><span>Reload / Horn</span><span className="lv-kbd">R / H</span></div>
              <div className="lv-key-item"><span>Camera Views</span><span className="lv-kbd">V</span></div>
              <div className="lv-key-item"><span>Heli Climb / Descend</span><span className="lv-kbd">Space / Q</span></div>
              <div className="lv-key-item"><span>Lighting / Parkour</span><span className="lv-kbd">N / P</span></div>
              <div className="lv-key-item"><span>Emotes</span><span className="lv-kbd">F1 – F4</span></div>
              <div className="lv-key-item"><span>Chat</span><span className="lv-kbd">Enter</span></div>
            </div>

            <div className="lv-modal-actions">
              <button type="button" className="lv-secondary-btn" onClick={() => setMenuOpen(false)}>Resume</button>
              <button type="button" className="lv-danger-btn" onClick={() => void handleLeave()}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <LogOut size={14} /> Leave City
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SOLARIS ISLAND — 18 PLAYABLE WORLDS & CONCEPT FRAMES GALLERY */}
      {inWorld && mapOpen && (
        <div className="lv-modal-backdrop" onClick={() => setMapOpen(false)}>
          <div
            className="lv-modal"
            style={{ width: "min(720px, 100%)", maxHeight: "86vh", display: "flex", flexDirection: "column" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2>LIFEVERSE Worlds ({ISLAND_POIS.length} Playable Zones)</h2>
            <p style={{ margin: "0 0 12px", fontSize: 12, color: "var(--muted)" }}>
              Click any world or concept frame to travel straight there inside the live 3D island — or drive, fly &amp; sail yourself!
            </p>
            <div
              className="lv-key-grid"
              style={{
                overflowY: "auto",
                paddingRight: 4,
                margin: "0 0 14px",
                gridTemplateColumns: "repeat(auto-fill, minmax(195px, 1fr))",
                gap: 8,
              }}
            >
              {ISLAND_POIS.map((poi) => (
                <button
                  key={poi.id}
                  type="button"
                  className="lv-secondary-btn"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "stretch",
                    padding: 0,
                    overflow: "hidden",
                    textAlign: "left",
                    borderColor: `${poi.color}66`,
                    minHeight: poi.frame ? 128 : 64,
                  }}
                  onClick={() => {
                    gameRef.current?.teleportTo(poi.x, poi.z);
                    setMapOpen(false);
                    pushToast(`${poi.icon} Arrived at ${poi.name}!`);
                  }}
                >
                  {poi.frame && (
                    <div
                      style={{
                        height: 74,
                        backgroundImage: `linear-gradient(to top, rgba(7,11,24,0.85), rgba(7,11,24,0.08)), url('${import.meta.env.BASE_URL}${poi.frame.replace(/^\//, "")}')`,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                      }}
                    />
                  )}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px" }}>
                    <span style={{ fontSize: 18 }}>{poi.icon}</span>
                    <span>
                      <div style={{ fontWeight: 700, fontSize: 12, color: "#f8fafc" }}>{poi.name}</div>
                      <div style={{ fontSize: 10, color: "var(--muted)" }}>{poi.subtitle}</div>
                    </span>
                  </div>
                </button>
              ))}
            </div>
            <button type="button" className="lv-primary-btn" style={{ padding: "10px 14px" }} onClick={() => setMapOpen(false)}>
              Close Worlds Gallery
            </button>
          </div>
        </div>
      )}

      {/* GARAGE VEHICLE SPAWNER MODAL */}
      {inWorld && garageOpen && (
        <div className="lv-modal-backdrop" onClick={() => setGarageOpen(false)}>
          <div className="lv-modal" onClick={(e) => e.stopPropagation()}>
            <h2>LIFEVERSE Garage</h2>
            <p style={{ margin: "0 0 12px", fontSize: 12, color: "var(--muted)" }}>
              Spawn any vehicle right in front of you (press E to board!).
            </p>
            <div className="lv-key-grid">
              {[
                { kind: "supercar" as const, label: "Apex GT Supercar", icon: "🏎️" },
                { kind: "muscle" as const, label: "Viper V8 Muscle", icon: "🚗" },
                { kind: "suv" as const, label: "Titan Urban SUV", icon: "🚙" },
                { kind: "sportbike" as const, label: "Volt R1 Sport Bike", icon: "🏍️" },
                { kind: "hoverbike" as const, label: "Nova Moto X", icon: "⚡" },
                { kind: "helicopter" as const, label: "SkyHawk Helicopter", icon: "🚁" },
                { kind: "boat" as const, label: "AquaJet Speedboat", icon: "🚤" },
              ].map((v) => (
                <button
                  key={v.kind}
                  type="button"
                  className="lv-secondary-btn"
                  style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "flex-start" }}
                  onClick={() => {
                    gameRef.current?.spawnVehicle(v.kind, avatarColor);
                    setGarageOpen(false);
                    pushToast(`${v.icon} ${v.label} delivered right ahead! Press E to drive/fly.`);
                  }}
                >
                  <span style={{ fontSize: 18 }}>{v.icon}</span>
                  <span>{v.label}</span>
                </button>
              ))}
            </div>
            <button type="button" className="lv-primary-btn" style={{ padding: "10px 14px" }} onClick={() => setGarageOpen(false)}>
              Close Garage
            </button>
          </div>
        </div>
      )}

      <SocialHub
        open={socialOpen}
        initialTab={socialTab}
        currentUser={currentUser}
        currentZone={telemetry.zone}
        pendingSnapshot={pendingSnapshot}
        onCaptureSnapshot={() => gameRef.current?.captureSnapshot() ?? null}
        onClearPendingSnapshot={() => setPendingSnapshot(null)}
        onUserChange={(u) => setCurrentUser(u)}
        onToast={pushToast}
        onClose={() => setSocialOpen(false)}
      />

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
