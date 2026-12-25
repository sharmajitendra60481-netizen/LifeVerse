/**
 * LIFEVERSE Solaris Island — Shared 1600m × 1600m Heightfield Terrain & River Math
 * Used identically by BOTH Babylon.js terrain rendering AND character/vehicle/NPC physics
 * so ground height, river beds, bridges, beaches, forests, and mountain peaks match 1:1!
 */

export const ISLAND_CONFIG = {
  HALF_SIZE: 780, // total world = 1560m × 1560m (~2.4 km² playable island!)
  WATER_LEVEL: 0,
  RIVER_BASE_Z: 215,
  BRIDGE_WEST_X: -145,
  BRIDGE_EAST_X: 165,
  BRIDGE_DECK_Y: 4.8,
  BRIDGE_HALF_WIDTH: 9.5,
} as const;

export function getRiverCenterZ(x: number): number {
  return ISLAND_CONFIG.RIVER_BASE_Z + Math.sin(x * 0.0052) * 72 + Math.cos(x * 0.011) * 26;
}

export function getRiverHalfWidth(x: number): number {
  return 28 + Math.sin(x * 0.008 + 1.1) * 8;
}

export function isOnBridge(x: number, z: number): boolean {
  for (const bx of [ISLAND_CONFIG.BRIDGE_WEST_X, ISLAND_CONFIG.BRIDGE_EAST_X]) {
    const rz = getRiverCenterZ(bx);
    const rw = getRiverHalfWidth(bx) + 28;
    if (Math.abs(x - bx) <= ISLAND_CONFIG.BRIDGE_HALF_WIDTH && Math.abs(z - rz) <= rw) {
      return true;
    }
  }
  return false;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Deterministic smooth value noise for rolling hills & ridges */
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise2(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, z: number): number {
  return (
    noise2(x * 0.0045, z * 0.0045) * 0.55 +
    noise2(x * 0.011, z * 0.011) * 0.3 +
    noise2(x * 0.024, z * 0.024) * 0.15
  );
}

/**
 * Pure ground height (without bridges). Negative values are underwater (ocean/river bed).
 */
export function getRawIslandHeight(x: number, z: number): number {
  // Flat curated urban core around Metro Central (x=-125..125, z=-125..115) so skyscrapers, roads & plaza sit flush
  const cityDist = Math.max(Math.abs(x) - 115, Math.abs(z + 5) - 105);
  const cityFlatten = 1 - smoothstep(0, 72, Math.max(0, cityDist));

  // Flat Southern Airfield Plateau (around x=0..240, z=370..560)
  const afDist = Math.max(Math.abs(x - 105) - 185, Math.abs(z - 465) - 82);
  const airfieldFlatten = 1 - smoothstep(0, 62, Math.max(0, afDist));

  // Base organic coastline mask (keeps entire island smoothly surrounded by ocean)
  const rx = x / 690;
  const rz = z / 660;
  const coastWarp = (fbm(x * 0.8 + 40, z * 0.8 - 25) - 0.5) * 0.24;
  const radial = Math.hypot(rx, rz) + coastWarp;
  const landMask = 1 - smoothstep(0.76, 1.02, radial);

  // Rolling meadow & forest hills
  let h = 2.0 + fbm(x + 120, z - 80) * 18.0;

  // Dramatic Northern Alpine Mountain Range (z < -220, peaks up to +78m!)
  const northFactor = smoothstep(-160, -490, z);
  const ridge = Math.pow(fbm(x * 1.4 - 200, z * 1.4 + 90), 1.45) * 76.0;
  const peakObservatory = Math.exp(-((x + 60) ** 2 + (z + 440) ** 2) / (135 * 135)) * 46.0;
  const peakEast = Math.exp(-((x - 310) ** 2 + (z + 390) ** 2) / (155 * 155)) * 52.0;
  h += northFactor * ridge + peakObservatory + peakEast;

  // Gentle Western Forest Hills (Redwood Ridge)
  const westForest = Math.exp(-((x + 360) ** 2 + (z + 20) ** 2) / (230 * 230));
  h += westForest * 14.0;

  // Blend smoothly into flat Metro Central & Airfield plateaus
  h = h * (1 - cityFlatten) + 0.0 * cityFlatten;
  h = h * (1 - airfieldFlatten) + 2.4 * airfieldFlatten;

  // Apply coastline drop into deep seabed (-8m)
  h = -8.0 + (h + 8.0) * landMask;

  // Carve winding River channel west-to-east across the island!
  const rzCenter = getRiverCenterZ(x);
  const rHalfW = getRiverHalfWidth(x);
  const dRiver = Math.abs(z - rzCenter);
  if (dRiver < rHalfW + 34 && Math.abs(x) < 690) {
    const carve = 1 - smoothstep(rHalfW * 0.58, rHalfW + 30, dRiver);
    const bedDepth = -4.2;
    h = h * (1 - carve) + bedDepth * carve;
  }

  return h;
}

/**
 * Walkable / drivable surface height INCLUDING the two river highway bridge decks!
 */
export function getIslandHeight(x: number, z: number): number {
  const raw = getRawIslandHeight(x, z);
  for (const bx of [ISLAND_CONFIG.BRIDGE_WEST_X, ISLAND_CONFIG.BRIDGE_EAST_X]) {
    const rz = getRiverCenterZ(bx);
    const rw = getRiverHalfWidth(bx) + 34;
    if (Math.abs(x - bx) <= ISLAND_CONFIG.BRIDGE_HALF_WIDTH && Math.abs(z - rz) <= rw) {
      const edgeT = Math.abs(z - rz) / rw;
      // Smooth arch ramp connecting bank to flat bridge deck
      const arch = ISLAND_CONFIG.BRIDGE_DECK_Y + Math.cos(edgeT * Math.PI * 0.5) * 1.4;
      if (arch > raw) return arch;
    }
  }
  return raw;
}

export interface IslandPOI {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  color: string;
  icon: string;
  frame?: string;
}

export const ISLAND_POIS: IslandPOI[] = [
  { id: "metro", name: "Neon Social Plaza", subtitle: "Fountain, Sky-Bridges & Kiosks", x: 0, z: 12, color: "#22D3EE", icon: "🏙️", frame: "/frames/neon_plaza.jpg" },
  { id: "sky_islands", name: "Floating Sky Islands", subtitle: "Waterfalls, Rainbow & Airship", x: -72, z: -60, color: "#38BDF8", icon: "🏝️", frame: "/frames/sky_islands.jpg" },
  { id: "race_blvd", name: "Neon Racing Highway", subtitle: "Chevrons & Holo Ring Gate", x: 0, z: 25.5, color: "#E879F9", icon: "🏎️", frame: "/frames/neon_race.jpg" },
  { id: "forest", name: "Enchanted Forest", subtitle: "Ruins, Bridge & Fireflies", x: -355, z: 20, color: "#22C55E", icon: "🌲", frame: "/frames/enchanted_forest.jpg" },
  { id: "volcano", name: "Volcano Dragon Boss", subtitle: "Magma Crater Raid", x: 358, z: -190, color: "#F97316", icon: "🐉", frame: "/frames/dragon_boss.jpg" },
  { id: "villas", name: "Walk-In Villas", subtitle: "Furnished Interior Homes", x: -24, z: 72, color: "#34D399", icon: "🏠", frame: "/frames/hero_world.jpg" },
  { id: "concert", name: "Live Concert Stage", subtitle: "Lasers, Stage & Fireworks", x: 78, z: -14, color: "#F472B6", icon: "🎤" },
  { id: "train", name: "Cyber Bullet Train", subtitle: "Elevated Maglev Overpass", x: 0, z: -68, color: "#38BDF8", icon: "🚄" },
  { id: "crystal", name: "Crystal Cavern", subtitle: "Glowing Spires & Pool", x: -310, z: -310, color: "#A855F7", icon: "💎" },
  { id: "desert", name: "Desert Oasis Ruins", subtitle: "Pyramid, Tents & Lagoon", x: 410, z: 258, color: "#FBBF24", icon: "🏜️" },
  { id: "pirate", name: "Pirate Cove", subtitle: "Galleon Ship & Skull Rock", x: -450, z: 280, color: "#F59E0B", icon: "🏴‍☠️" },
  { id: "mecha", name: "Mecha Hangar", subtitle: "20m Heroic Giant Robot", x: 195, z: 472, color: "#3B82F6", icon: "🤖" },
  { id: "academy", name: "Magic Academy Castle", subtitle: "Blue Spires & Rune Rings", x: 245, z: -340, color: "#60A5FA", icon: "🏰" },
  { id: "peak", name: "Snow Aurora Peak", subtitle: "Aurora Borealis Summit", x: -60, z: -415, color: "#34D399", icon: "🌌" },
  { id: "riverport", name: "Riverport Docks", subtitle: "Cargo, Pier & Boats", x: 195, z: getRiverCenterZ(195) - 44, color: "#38BDF8", icon: "⚓" },
  { id: "beach", name: "Sunset Boat Pier", subtitle: "Speedboats & Deep Sea", x: -380, z: 492, color: "#FB7185", icon: "🚤" },
  { id: "village", name: "Highland Village", subtitle: "Walk-In Townhouses", x: -305, z: -135, color: "#F59E0B", icon: "🏘️" },
  { id: "airfield", name: "Solaris Airfield", subtitle: "Runway, Jet & Chopper", x: 105, z: 455, color: "#FBBF24", icon: "✈️" },
];
