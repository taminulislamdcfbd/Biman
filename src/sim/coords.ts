/**
 * Bangladesh Geographic Coordinate Projection
 *
 * Uses true geographic origin at Hazrat Shahjalal International Airport (DAC)
 * with realistic local proportions (runways, terminals, bridges, aircraft are 1:1 meters)
 * and a playable macro scale across Bangladesh so inter-city flights feel authentic yet engaging.
 * Real-world distance/bearing calculations always use Haversine on true lat/lon!
 */

export const ORIGIN_LAT = 23.8433;
export const ORIGIN_LON = 90.3978;

// 1 degree latitude = ~111,132 m real world.
// In simulation space we compress inter-city cruise by ~9x so Dhaka -> Cox's Bazar
// takes ~3-5 minutes of scenic flight while HUD displays true real-world NM/km.
export const SIM_METERS_PER_DEG_LAT = 12800;
export const SIM_METERS_PER_DEG_LON = SIM_METERS_PER_DEG_LAT * Math.cos((ORIGIN_LAT * Math.PI) / 180);

export const REAL_NM_PER_KM = 0.539957;
export const SIM_TO_REAL_DIST_RATIO = 111132 / SIM_METERS_PER_DEG_LAT; // ~8.68

export function latLonToWorld(lat: number, lon: number): { x: number; z: number } {
  const x = (lon - ORIGIN_LON) * SIM_METERS_PER_DEG_LON;
  const z = -(lat - ORIGIN_LAT) * SIM_METERS_PER_DEG_LAT; // North is -Z in Three.js
  return { x, z };
}

export function worldToLatLon(x: number, z: number): { lat: number; lon: number } {
  const lat = ORIGIN_LAT - z / SIM_METERS_PER_DEG_LAT;
  const lon = ORIGIN_LON + x / SIM_METERS_PER_DEG_LON;
  return { lat, lon };
}

/** Real-world Haversine distance in kilometers */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/** True bearing in degrees (0 = North, 90 = East) */
export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Normalize heading delta to [-180, 180] */
export function angleDiffDeg(target: number, current: number): number {
  return ((target - current + 540) % 360) - 180;
}
