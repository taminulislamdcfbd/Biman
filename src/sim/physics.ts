import { AircraftSpec, FlightControlInput, WeatherType } from '../types/sim';
import { getGroundHeight, getRunwayAt } from './textures';

const G = 9.80665;
const KTS_TO_MS = 0.514444;
const MS_TO_KTS = 1 / KTS_TO_MS;
const M_TO_FT = 3.28084;
const MS_TO_FPM = 196.85;

export interface PhysicsState {
  // Position in Three.js world (meters, +Y up, -Z north)
  x: number;
  y: number;
  z: number;
  // Ground-relative velocity components (m/s)
  vx: number;
  vy: number;
  vz: number;
  // Euler orientation (radians): yaw 0 = North (-Z), positive clockwise (heading!)
  headingRad: number;
  pitchRad: number; // + nose up
  rollRad: number; // + right wing down
  // Controls & systems
  throttle: number; // 0..1
  engineN1: number; // 0..100
  engineOn: boolean;
  fuelKg: number;
  flaps: number; // 0, 1, 2, 3
  gearDown: boolean;
  brakesOn: boolean;
  // Derived aerodynamic state
  airspeedMs: number;
  groundSpeedMs: number;
  aoaRad: number;
  gForce: number;
  onGround: boolean;
  stallWarning: boolean;
  overSpeed: boolean;
  crashed: boolean;
  verticalSpeedFpm: number;
  flightTimeSec: number;
  distanceFlownM: number;
  // Landing telemetry
  prevOnGround: boolean;
  lastLandingFpm: number | null;
  lastLandingRating: 'Butter' | 'Smooth' | 'Firm' | 'Hard' | null;
  lastTouchdownAirport: string | null;
  justTouchedDown: boolean;
  justLiftedOff: boolean;
  // Active weather wind vector (m/s)
  windSpeedMs: number;
  windDirRad: number;
}

export function createInitialPhysicsState(
  spec: AircraftSpec,
  spawnX: number,
  spawnZ: number,
  headingDeg: number,
  airborne = false,
  startAltFt = 1200,
  startSpeedKts = 150
): PhysicsState {
  const groundY = getGroundHeight(spawnX, spawnZ);
  const headingRad = ((headingDeg % 360) + 360) % 360 * (Math.PI / 180);
  const y = airborne ? Math.max(groundY + 120, startAltFt / M_TO_FT) : groundY + spec.gearHeight;
  const speedMs = airborne ? startSpeedKts * KTS_TO_MS : 0;
  const fx = Math.sin(headingRad);
  const fz = -Math.cos(headingRad);

  return {
    x: spawnX,
    y,
    z: spawnZ,
    vx: fx * speedMs,
    vy: 0,
    vz: fz * speedMs,
    headingRad,
    pitchRad: airborne ? 0.035 : 0,
    rollRad: 0,
    throttle: airborne ? 0.58 : 0.0,
    engineN1: airborne ? 62 : 22,
    engineOn: true,
    fuelKg: spec.maxFuelKg * 0.85,
    flaps: airborne ? 1 : 0,
    gearDown: !airborne,
    brakesOn: !airborne,
    airspeedMs: speedMs,
    groundSpeedMs: speedMs,
    aoaRad: airborne ? 0.03 : 0,
    gForce: 1.0,
    onGround: !airborne,
    stallWarning: false,
    overSpeed: false,
    crashed: false,
    verticalSpeedFpm: 0,
    flightTimeSec: 0,
    distanceFlownM: 0,
    prevOnGround: !airborne,
    lastLandingFpm: null,
    lastLandingRating: null,
    lastTouchdownAirport: null,
    justTouchedDown: false,
    justLiftedOff: false,
    windSpeedMs: 2.0,
    windDirRad: 2.1,
  };
}

export function getWeatherWind(weather: WeatherType, t: number): { speedMs: number; dirRad: number } {
  const gust = Math.sin(t * 0.37) * 0.35 + Math.cos(t * 0.83) * 0.15;
  switch (weather) {
    case 'thunderstorm':
      return { speedMs: Math.max(4, 12.5 + gust * 6.5), dirRad: 3.4 + Math.sin(t * 0.12) * 0.4 };
    case 'rain':
      return { speedMs: Math.max(2, 7.2 + gust * 3.0), dirRad: 2.9 };
    case 'windy':
      return { speedMs: Math.max(5, 11.0 + gust * 4.5), dirRad: 2.4 };
    case 'cloudy':
      return { speedMs: Math.max(1.5, 4.2 + gust * 1.4), dirRad: 2.1 };
    case 'fog':
    case 'mist':
      return { speedMs: Math.max(0.5, 1.8 + gust * 0.6), dirRad: 1.7 };
    case 'clear':
    default:
      return { speedMs: Math.max(0.5, 2.2 + gust * 0.8), dirRad: 2.0 };
  }
}

/** ISA atmospheric air density ratio with altitude */
function airDensityAt(altM: number): number {
  const h = Math.max(0, Math.min(20000, altM));
  return 1.225 * Math.pow(1 - 2.25577e-5 * h, 4.25588);
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Step realistic aircraft flight physics forward by dt seconds.
 * Distinct aircraft weight, wing area, thrust, aspect ratio, stall speed, and control authority.
 */
export function stepFlightPhysics(
  state: PhysicsState,
  spec: AircraftSpec,
  input: FlightControlInput,
  weather: WeatherType,
  dtRaw: number,
  simTime: number
): void {
  const dt = Math.min(0.05, Math.max(0.001, dtRaw));
  state.justTouchedDown = false;
  state.justLiftedOff = false;

  if (state.crashed) {
    state.vx *= 0.92;
    state.vz *= 0.92;
    state.vy = 0;
    state.engineN1 = Math.max(0, state.engineN1 - dt * 28);
    return;
  }

  state.prevOnGround = state.onGround;
  state.flightTimeSec += dt;

  // Update weather wind
  const wind = getWeatherWind(weather, simTime);
  state.windSpeedMs = wind.speedMs;
  state.windDirRad = wind.dirRad;

  const windVx = Math.sin(wind.dirRad) * wind.speedMs;
  const windVz = -Math.cos(wind.dirRad) * wind.speedMs;

  // Throttle & engine spool-up/down
  state.throttle = clamp(input.throttle, 0, 1);
  state.brakesOn = input.brakes;

  const hasFuel = state.fuelKg > 0.1;
  const targetN1 = state.engineOn && hasFuel ? 18 + state.throttle * 82 : 0;
  const spoolRate = spec.engineType === 'piston' ? 3.2 : spec.engineType === 'afterburner' ? 1.85 : 1.15;
  state.engineN1 += (targetN1 - state.engineN1) * Math.min(1, dt * spoolRate);

  // Fuel consumption
  if (state.engineOn && hasFuel) {
    const idleBurn = spec.fuelBurnKgPerSec * 0.08;
    const thrustBurn = spec.fuelBurnKgPerSec * Math.pow(state.throttle, 1.4);
    state.fuelKg = Math.max(0, state.fuelKg - (idleBurn + thrustBurn) * dt);
    if (state.fuelKg <= 0.1) state.engineOn = false;
  }

  const mass = spec.emptyMassKg + state.fuelKg * 0.65;
  const rho = airDensityAt(state.y);

  // Forward, right, up basis vectors (heading 0 = North = -Z)
  const sinH = Math.sin(state.headingRad);
  const cosH = Math.cos(state.headingRad);
  const cosP = Math.cos(state.pitchRad);
  const sinP = Math.sin(state.pitchRad);
  const fwdX = sinH * cosP;
  const fwdY = sinP;
  const fwdZ = -cosH * cosP;

  // Air-relative velocity
  const airVx = state.vx - windVx;
  const airVy = state.vy;
  const airVz = state.vz - windVz;
  const airspeed = Math.hypot(airVx, airVy, airVz);
  const horizAir = Math.hypot(airVx, airVz);
  const groundSpeed = Math.hypot(state.vx, state.vz);
  state.airspeedMs = airspeed;
  state.groundSpeedMs = groundSpeed;

  const airspeedKts = airspeed * MS_TO_KTS;
  state.overSpeed = airspeedKts > spec.maxSpeedKts * 1.03;

  // Angle of attack (pitch minus flight path angle)
  const flightPathAngle = horizAir > 1.5 ? Math.atan2(airVy, horizAir) : 0;
  let aoa = state.pitchRad - flightPathAngle;
  aoa = clamp(aoa, -0.55, 0.55);
  state.aoaRad = aoa;

  // Effective aerodynamic stall speed lowered by flaps
  const flapFrac = state.flaps / 3;
  const stallSpeedMs = spec.stallSpeedKts * KTS_TO_MS * (1 - flapFrac * 0.22);
  const controlAuthority = clamp(airspeed / (stallSpeedMs * 0.85), 0.15, 1.25);

  // Control surface rotation rates
  if (state.onGround) {
    // Nosewheel steering proportional to yaw + gentle roll coupling on ground
    const steerInput = input.yaw + input.roll * 0.35;
    const steerRate = clamp(groundSpeed / 8, 0, 1) * clamp(1 - groundSpeed / 95, 0.28, 1);
    state.headingRad += steerInput * 0.88 * steerRate * dt;
    // Gently return wings level on ground
    state.rollRad += (0 - state.rollRad) * Math.min(1, dt * 6);

    // Rotation on takeoff when pulling back near Vr
    const canRotate = airspeedKts > spec.vRotateKts * 0.72;
    if (input.pitch > 0.05 && canRotate) {
      state.pitchRad += input.pitch * spec.pitchRate * 0.8 * dt;
    } else {
      state.pitchRad += (0 - state.pitchRad) * Math.min(1, dt * 5);
    }
    state.pitchRad = clamp(state.pitchRad, -0.05, 0.28);
  } else {
    // Airborne responsive pitch, roll, yaw
    state.pitchRad += input.pitch * spec.pitchRate * controlAuthority * dt;
    state.rollRad += input.roll * spec.rollRate * controlAuthority * dt;

    // Gentle auto-leveling tendency when no roll input so flying on mobile/keys feels natural
    if (Math.abs(input.roll) < 0.04 && Math.abs(state.rollRad) < 0.7) {
      state.rollRad += (0 - state.rollRad) * Math.min(1, dt * 0.42);
    }

    const maxBankRad = (spec.maxBankDeg * Math.PI) / 180;
    state.rollRad = clamp(state.rollRad, -maxBankRad, maxBankRad);
    state.pitchRad = clamp(state.pitchRad, -0.78, 0.88);

    // Coordinated banked turn physics (g * tan(bank) / V) + rudder yaw
    const bankTurnRate =
      airspeed > 10 ? (G * Math.tan(clamp(state.rollRad, -1.2, 1.2))) / Math.max(22, airspeed) : 0;
    state.headingRad += (bankTurnRate * 0.92 + input.yaw * spec.yawRate * 0.85) * dt;
  }

  state.headingRad = ((state.headingRad % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

  // Lift coefficient (linear up to stall, then drop-off)
  const stallAoa = 0.27 + flapFrac * 0.06;
  let cl = spec.cl0 + spec.clAlpha * (aoa + 0.03) + flapFrac * spec.flapLiftBonus;
  const isStalling = !state.onGround && airspeed > 5 && (aoa > stallAoa || airspeed < stallSpeedMs * 0.96);
  state.stallWarning = !state.onGround && (aoa > stallAoa * 0.86 || airspeed < stallSpeedMs * 1.12);

  if (isStalling && airspeed > 10) {
    const excess = Math.max(0, aoa - stallAoa);
    cl = Math.max(0.25, spec.clMax * Math.exp(-excess * 5.0));
    // Natural stall nose drop
    state.pitchRad -= dt * 0.35;
  } else {
    cl = clamp(cl, -0.8, spec.clMax + flapFrac * 0.4);
  }

  // Ground effect boosts lift slightly when close to runway (< 1 wingspan)
  const groundY = getGroundHeight(state.x, state.z);
  const agl = Math.max(0, state.y - spec.gearHeight - groundY);
  const geFactor = agl < spec.wingspan ? 1 + (1 - agl / spec.wingspan) * 0.18 : 1;

  const qDyn = 0.5 * rho * airspeed * airspeed; // dynamic pressure
  const liftN = qDyn * spec.wingArea * cl * geFactor;

  // Aerodynamic drag (parasitic + induced + gear + flaps + speed/wheel)
  const e = 0.82; // Oswald efficiency
  const kInduced = 1 / (Math.PI * spec.aspectRatio * e);
  const gearDrag = state.gearDown ? 0.022 : 0;
  const flapDrag = flapFrac * spec.flapDragBonus;
  const cd = spec.cd0 + gearDrag + flapDrag + kInduced * cl * cl;
  const dragN = qDyn * spec.wingArea * cd;

  // Thrust force (decays slightly with altitude)
  const altThrustFactor = clamp(rho / 1.225, 0.25, 1.0);
  const thrustRatio = state.engineOn && hasFuel ? Math.max(0, (state.engineN1 - 15) / 85) : 0;
  const thrustN = spec.maxThrustN * thrustRatio * (spec.engineType === 'afterburner' ? 1.12 : 1.0) * altThrustFactor;

  // Resolve forces in world space
  // Lift vector points mostly up tilted by bank roll angle
  const liftUp = liftN * Math.cos(state.rollRad) * cosP;
  const thrustX = fwdX * thrustN;
  const thrustY = fwdY * thrustN;
  const thrustZ = fwdZ * thrustN;

  // Weather turbulence bump in rain/thunderstorm
  let turbY = 0;
  if (!state.onGround && (weather === 'thunderstorm' || weather === 'windy')) {
    const strength = weather === 'thunderstorm' ? 1.8 : 0.65;
    turbY = (Math.sin(simTime * 5.3 + state.x * 0.01) + Math.cos(simTime * 7.1)) * strength * mass;
  }

  let ax = thrustX / mass;
  let ay = (thrustY + liftUp + turbY) / mass - G;
  let az = thrustZ / mass;

  // Apply drag opposing air-relative velocity vector
  if (airspeed > 0.2) {
    const dragAcc = dragN / mass;
    ax -= (airVx / airspeed) * dragAcc;
    ay -= (airVy / airspeed) * dragAcc;
    az -= (airVz / airspeed) * dragAcc;
  }

  // Smooth lateral velocity alignment with aircraft nose while airborne (prevents sideways drift)
  if (!state.onGround && airspeed > 12) {
    const desiredVx = sinH * cosP * airspeed + windVx;
    const desiredVz = -cosH * cosP * airspeed + windVz;
    const weathercock = 3.2 * dt;
    state.vx += (desiredVx - state.vx) * Math.min(1, weathercock);
    state.vz += (desiredVz - state.vz) * Math.min(1, weathercock);
  }

  // Integrate velocity
  state.vx += ax * dt;
  state.vy += ay * dt;
  state.vz += az * dt;

  // Clamp excessive speed softly near aircraft limit
  const maxMs = spec.maxSpeedKts * KTS_TO_MS * 1.1;
  const curHoriz = Math.hypot(state.vx, state.vz);
  if (curHoriz > maxMs) {
    const s = maxMs / curHoriz;
    state.vx *= s;
    state.vz *= s;
  }

  // Clamp vertical speed smoothly for pleasant handling
  state.vy = clamp(state.vy, -85, 85);

  // Compute G-force load factor
  state.gForce = clamp((liftN / (mass * G)), -1.5, spec.category === 'military' ? 8.5 : 3.2);

  // On-ground rolling resistance, wheel braking, and nosewheel alignment
  if (state.onGround) {
    const rwyCheck = getRunwayAt(state.x, state.z);
    const onPaved = rwyCheck?.onRunway ?? false;
    const rollingFriction = onPaved ? 0.015 : 0.055;
    const brakeFriction = state.brakesOn ? 0.42 : 0;
    const totalDecel = (rollingFriction + brakeFriction) * G * dt;

    // Align velocity along heading (wheels resist sideways skidding)
    const speedAlong = state.vx * sinH - state.vz * cosH;
    let nextSpeed = speedAlong + (thrustN / mass - dragN / mass) * dt;
    if (nextSpeed > 0) {
      nextSpeed = Math.max(0, nextSpeed - totalDecel);
    } else if (nextSpeed < 0) {
      nextSpeed = Math.min(0, nextSpeed + totalDecel);
    }
    state.vx = sinH * nextSpeed;
    state.vz = -cosH * nextSpeed;

    // Lift off when upward aerodynamic force exceeds weight & nose is pitched up
    if (liftUp > mass * G * 1.03 && state.pitchRad > 0.04 && airspeedKts > spec.vRotateKts * 0.78) {
      state.onGround = false;
      state.justLiftedOff = true;
      state.vy = Math.max(2.2, state.vy);
    } else {
      state.vy = 0;
    }
  }

  // Integrate world position
  const prevX = state.x;
  const prevZ = state.z;
  state.x += state.vx * dt;
  state.y += state.vy * dt;
  state.z += state.vz * dt;
  state.distanceFlownM += Math.hypot(state.x - prevX, state.z - prevZ);

  // Service ceiling gentle cap
  const ceilingM = spec.serviceCeilingFt / M_TO_FT;
  if (state.y > ceilingM) {
    state.y = ceilingM;
    if (state.vy > 0) state.vy = 0;
  }

  // Keep player within navigable Bangladesh macro bounds with gentle pushback
  if (Math.abs(state.x) > 36000) state.x = Math.sign(state.x) * 36000;
  if (Math.abs(state.z) > 42000) state.z = Math.sign(state.z) * 42000;

  // Ground contact & landing detection
  const newGroundY = getGroundHeight(state.x, state.z);
  const minCenterY = newGroundY + (state.gearDown ? spec.gearHeight : spec.fuselageRadius * 0.85);
  state.verticalSpeedFpm = state.vy * MS_TO_FPM;

  if (state.y <= minCenterY) {
    const impactFpm = Math.abs(state.vy * MS_TO_FPM);
    state.y = minCenterY;

    if (!state.prevOnGround && impactFpm > 30) {
      state.justTouchedDown = true;
      state.lastLandingFpm = Math.round(impactFpm);

      const rwy = getRunwayAt(state.x, state.z);
      state.lastTouchdownAirport = rwy?.icao ?? null;

      if (!state.gearDown || impactFpm > 1250 || Math.abs(state.rollRad) > 0.65) {
        state.crashed = true;
        state.lastLandingRating = 'Hard';
      } else if (impactFpm <= 160) {
        state.lastLandingRating = 'Butter';
      } else if (impactFpm <= 320) {
        state.lastLandingRating = 'Smooth';
      } else if (impactFpm <= 620) {
        state.lastLandingRating = 'Firm';
      } else {
        state.lastLandingRating = 'Hard';
      }
    }

    state.onGround = true;
    state.vy = 0;
    if (state.pitchRad < -0.02) state.pitchRad = 0;
  }
}

export function getTelemetryAltitudeFt(state: PhysicsState): number {
  return Math.max(0, state.y * M_TO_FT);
}

export function getTelemetryAglFt(state: PhysicsState, spec: AircraftSpec): number {
  const g = getGroundHeight(state.x, state.z);
  return Math.max(0, (state.y - spec.gearHeight - g) * M_TO_FT);
}
