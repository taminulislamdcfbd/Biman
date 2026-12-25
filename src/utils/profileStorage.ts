import { FlightLogEntry, GameSettings, PlayerProfile } from '../types/sim';

const PROFILE_KEY = 'bfs_player_profile_v1';
const SETTINGS_KEY = 'bfs_game_settings_v1';

function generatePlayerId(): string {
  const num = Math.floor(10000 + Math.random() * 90000);
  return `BFS-${num}`;
}

export function getDefaultProfile(): PlayerProfile {
  return {
    playerId: generatePlayerId(),
    callsign: `S2-BD${Math.floor(10 + Math.random() * 89)}`,
    totalFlightSec: 0,
    totalFlights: 0,
    successfulLandings: 0,
    completedMissionIds: [],
    multiplayerFlights: 0,
    recentFlights: [],
  };
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return getDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      ...getDefaultProfile(),
      ...parsed,
      completedMissionIds: Array.isArray(parsed.completedMissionIds) ? parsed.completedMissionIds : [],
      recentFlights: Array.isArray(parsed.recentFlights) ? parsed.recentFlights : [],
    };
  } catch {
    return getDefaultProfile();
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordFlightLanding(
  profile: PlayerProfile,
  entry: FlightLogEntry
): PlayerProfile {
  const isSuccess = entry.rating && entry.rating !== 'Aborted';
  const nextCompleted =
    entry.missionId && isSuccess && !profile.completedMissionIds.includes(entry.missionId)
      ? [...profile.completedMissionIds, entry.missionId]
      : profile.completedMissionIds;

  const updated: PlayerProfile = {
    ...profile,
    totalFlightSec: profile.totalFlightSec + Math.round(entry.durationSec),
    totalFlights: profile.totalFlights + 1,
    successfulLandings: profile.successfulLandings + (isSuccess ? 1 : 0),
    completedMissionIds: nextCompleted,
    recentFlights: [entry, ...profile.recentFlights].slice(0, 20),
  };
  saveProfile(updated);
  return updated;
}

export function getDefaultSettings(): GameSettings {
  const isTouch = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  return {
    graphics: 'high',
    weather: 'clear',
    timeOfDay: 'morning',
    showTouchControls: isTouch,
    autoTouchDetect: true,
    invertPitch: false,
    cameraMode: 'chase',
    units: 'aviation',
    showHud: true,
    showMinimap: true,
    audio: {
      master: 0.75,
      engine: 0.72,
      wind: 0.45,
      weather: 0.5,
      effects: 0.8,
      ui: 0.45,
    },
  };
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return getDefaultSettings();
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const defaults = getDefaultSettings();
    return {
      ...defaults,
      ...parsed,
      audio: { ...defaults.audio, ...(parsed.audio ?? {}) },
    };
  } catch {
    return getDefaultSettings();
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}
