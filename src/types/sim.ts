export type AircraftCategory = 'commercial' | 'cargo' | 'training' | 'military';

export type EngineType = 'turbofan' | 'turboprop' | 'piston' | 'afterburner';

export type WeatherType = 'clear' | 'cloudy' | 'rain' | 'thunderstorm' | 'fog' | 'mist' | 'windy';

export type TimeOfDayPreset = 'sunrise' | 'morning' | 'noon' | 'afternoon' | 'sunset' | 'night';

export type GraphicsQuality = 'very_low' | 'low' | 'medium' | 'high' | 'ultra';

export type CameraMode = 'chase' | 'cockpit' | 'cabin' | 'wing' | 'orbit' | 'tower';

export type GameMode =
  | 'menu'
  | 'free_flight'
  | 'training'
  | 'landing_practice'
  | 'takeoff_practice'
  | 'navigation'
  | 'multiplayer'
  | 'explore';

export interface AircraftSpec {
  id: string;
  name: string;
  shortName: string;
  manufacturer: string;
  category: AircraftCategory;
  operator: string;
  engineType: EngineType;
  engineCount: number;
  // Physical dimensions (meters)
  length: number;
  wingspan: number;
  height: number;
  wingArea: number; // m^2
  fuselageRadius: number;
  gearHeight: number;
  // Mass & propulsion
  emptyMassKg: number;
  maxFuelKg: number;
  maxThrustN: number; // total static thrust at sea level
  fuelBurnKgPerSec: number; // at full thrust
  // Performance & aerodynamics
  cruiseSpeedKts: number;
  stallSpeedKts: number;
  vRotateKts: number;
  vApproachKts: number;
  maxSpeedKts: number;
  serviceCeilingFt: number;
  cl0: number;
  clAlpha: number; // per radian
  clMax: number;
  cd0: number;
  aspectRatio: number;
  flapLiftBonus: number;
  flapDragBonus: number;
  pitchRate: number; // rad/s responsive control authority
  rollRate: number;
  yawRate: number;
  maxBankDeg: number;
  // Visual styling
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  tailColor: string;
  wingColor: string;
  wingStyle: 'swept' | 'straight' | 'delta' | 'high';
  description: string;
}

export interface AirportData {
  icao: string;
  iata: string;
  name: string;
  city: string;
  lat: number;
  lon: number;
  elevationFt: number;
  runwayHeadingDeg: number; // primary runway true heading
  runwayDesignator: string; // e.g. "14/32"
  runwayLengthM: number;
  runwayWidthM: number;
  towerFreq: string;
  hasTerminal3?: boolean;
  isCoastal?: boolean;
  description: string;
}

export interface LandmarkData {
  id: string;
  name: string;
  city: string;
  lat: number;
  lon: number;
  type:
    | 'parliament'
    | 'bridge_padma'
    | 'bridge_jamuna'
    | 'memorial'
    | 'port'
    | 'beach'
    | 'skyline'
    | 'agargaon'
    | 'airport_t3';
  headingDeg?: number;
  description: string;
}

export interface CityMarker {
  name: string;
  lat: number;
  lon: number;
  size: 'major' | 'medium' | 'town';
  hasSkyline?: boolean;
}

export interface MissionDef {
  id: string;
  title: string;
  subtitle: string;
  mode: GameMode;
  departureIcao: string;
  destinationIcao: string;
  recommendedAircraftId: string;
  weather: WeatherType;
  timeOfDay: TimeOfDayPreset;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  description: string;
  image?: string;
  waypoints?: Array<{ name: string; lat: number; lon: number; altFt: number }>;
  startAirborne?: boolean;
  startAltFt?: number;
  startDistanceM?: number;
  startSpeedKts?: number;
}

export interface AudioSettings {
  master: number;
  engine: number;
  wind: number;
  weather: number;
  effects: number;
  ui: number;
}

export interface GameSettings {
  graphics: GraphicsQuality;
  weather: WeatherType;
  timeOfDay: TimeOfDayPreset;
  showTouchControls: boolean;
  autoTouchDetect: boolean;
  invertPitch: boolean;
  audio: AudioSettings;
  cameraMode: CameraMode;
  units: 'aviation' | 'metric';
  showHud: boolean;
  showMinimap: boolean;
}

export interface FlightLogEntry {
  id: string;
  timestamp: number;
  aircraftId: string;
  fromIcao: string;
  toIcao: string;
  durationSec: number;
  landingFpm?: number;
  rating?: 'Butter' | 'Smooth' | 'Firm' | 'Hard' | 'Aborted';
  missionId?: string;
}

export interface PlayerProfile {
  playerId: string;
  callsign: string;
  totalFlightSec: number;
  totalFlights: number;
  successfulLandings: number;
  completedMissionIds: string[];
  multiplayerFlights: number;
  recentFlights: FlightLogEntry[];
}

export interface FlightTelemetry {
  x: number;
  y: number;
  z: number;
  lat: number;
  lon: number;
  altitudeFt: number;
  aglFt: number;
  airspeedKts: number;
  groundSpeedKts: number;
  mach: number;
  verticalSpeedFpm: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  throttle: number; // 0..1
  engineN1: number; // 0..100
  engineOn: boolean;
  fuelPct: number;
  flaps: number; // 0, 1, 2, 3
  gearDown: boolean;
  brakesOn: boolean;
  stallWarning: boolean;
  onGround: boolean;
  overSpeed: boolean;
  crashed: boolean;
  autopilotOn: boolean;
  targetAltFt: number;
  lowFuelWarning: boolean;
  terrainWarning: boolean;
  gearWarning: boolean;
  aoaDeg: number;
  gForce: number;
  windSpeedKts: number;
  windDirDeg: number;
  nearestAirportIcao: string;
  nearestAirportDistKm: number;
  destIcao: string;
  destDistKm: number;
  destBearingDeg: number;
  flightTimeSec: number;
  distanceFlownKm: number;
  lastLandingFpm: number | null;
  lastLandingRating: string | null;
  lastTouchdownAirport: string | null;
  activeWaypointName: string | null;
  activeWaypointDistKm: number;
  activeWaypointBearingDeg: number;
}

export interface FlightControlInput {
  pitch: number; // -1..1 (+1 pitch up)
  roll: number; // -1..1 (+1 roll right)
  yaw: number; // -1..1 (+1 yaw right)
  throttle: number; // 0..1
  brakes: boolean;
}

export interface MultiplayerPlayer {
  id: string;
  callsign: string;
  aircraftId: string;
  x: number;
  y: number;
  z: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  speedKts: number;
  gearDown: boolean;
  flaps: number;
  updatedAt: number;
}

export interface MultiplayerRoomInfo {
  id: string;
  name: string;
  isPrivate: boolean;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  weather: WeatherType;
  timeOfDay: TimeOfDayPreset;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  timestamp: number;
}

export type AppScreen =
  | 'menu'
  | 'flying'
  | 'aircraft'
  | 'airports'
  | 'missions'
  | 'multiplayer'
  | 'settings'
  | 'godot_export'
  | 'profile'
  | 'about';
