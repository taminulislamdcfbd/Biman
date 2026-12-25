import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AIRPORT_BY_ICAO, AIRPORTS } from '../data/airports';
import { AIRCRAFT_BY_ID } from '../data/aircraft';
import {
  AircraftSpec,
  CameraMode,
  FlightControlInput,
  FlightTelemetry,
  GameSettings,
  GraphicsQuality,
  MissionDef,
  MultiplayerPlayer,
  TimeOfDayPreset,
  WeatherType,
} from '../types/sim';
import { buildAircraftModel, AircraftModelRig } from './aircraftModels';
import { FlightAudioEngine } from './audioEngine';
import { buildBangladeshWorld, BangladeshWorldRig } from './bangladeshWorld';
import { buildCockpit3D, CockpitRig } from './cockpit3D';
import { angleDiffDeg, bearingDeg, haversineKm, latLonToWorld, worldToLatLon } from './coords';
import {
  createInitialPhysicsState,
  getTelemetryAglFt,
  getTelemetryAltitudeFt,
  PhysicsState,
  stepFlightPhysics,
} from './physics';
import { createContactShadowTexture, getGroundHeight } from './textures';

const MS_TO_KTS = 1 / 0.514444;
const M_TO_FT = 3.28084;

// Pre-allocated math helpers (Zero GC in render loop)
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _aircraftPos = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _up = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function detectMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    Math.min(window.innerWidth, window.innerHeight) < 540
  );
}

export interface FlightEngineCallbacks {
  onTelemetry: (t: FlightTelemetry) => void;
  onTouchdown?: (fpm: number, rating: string, airportIcao: string | null) => void;
  onCrash?: () => void;
  onMissionComplete?: (missionId: string, fpm: number, rating: string) => void;
}

interface RemoteRig {
  rig: AircraftModelRig;
  targetPos: THREE.Vector3;
  targetEuler: THREE.Euler;
  aircraftId: string;
}

export class FlightEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private world: BangladeshWorldRig;
  private audio: FlightAudioEngine;
  private cockpit: CockpitRig;
  private aircraftRig: AircraftModelRig;
  private contactShadow: THREE.Mesh;
  private waypointMarker: THREE.Mesh;
  private routeLine: THREE.Line;
  private routeGateGroup: THREE.Group;
  private remoteAircraft: Map<string, RemoteRig> = new Map();
  private lastPitchIn = 0;
  private lastRollIn = 0;
  private autopilotOn = false;
  private targetAltFt = 2800;
  private lastBnAlertTime = 0;
  private lastBnAlertKey = '';

  private spec: AircraftSpec;
  private state: PhysicsState;
  private settings: GameSettings;
  private callbacks: FlightEngineCallbacks;

  private departureIcao = 'VGHS';
  private destinationIcao = 'VGEG';
  private activeMission: MissionDef | null = null;
  private activeWaypointIdx = 0;

  private isMenuShowcase = true;
  private isPaused = false;
  private isSoftwareGl: boolean;
  private isMobile: boolean;
  private contextLost = false;
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private simTime = 0;
  private telemetryAccum = 0;
  private orbitAngle = 0.6;
  private thunderAccum = 0;

  private camSmoothPos = new THREE.Vector3(0, 20, 60);
  private camSmoothLook = new THREE.Vector3(0, 10, 0);

  // Input state
  private keys: Set<string> = new Set();
  private touchInput: FlightControlInput = { pitch: 0, roll: 0, yaw: 0, throttle: 0, brakes: true };
  private usingTouchThrottle = false;
  private throttleLevel = 0.0;
  private brakesActive = true;

  // Bindings
  private onResizeBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;
  private onVisibilityBound: () => void;

  constructor(
    container: HTMLElement,
    initialSpec: AircraftSpec,
    initialSettings: GameSettings,
    callbacks: FlightEngineCallbacks
  ) {
    this.container = container;
    this.spec = initialSpec;
    this.settings = initialSettings;
    this.callbacks = callbacks;
    this.isMobile = detectMobileDevice();
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.6,
      this.isMobile ? 42000 : 58000
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobile,
      powerPreference: this.isMobile ? 'default' : 'high-performance',
      alpha: false,
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !this.isMobile && initialSettings.graphics !== 'very_low' && initialSettings.graphics !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : this.isMobile ? Math.min(window.devicePixelRatio || 1, 1.35) : Math.min(window.devicePixelRatio || 1, 2.0)
    );
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    // Studio IBL environment for desktop GPUs (skip on mobile WebView to prevent GPU stalls & OOM)
    if (!this.isSoftwareGl && !this.isMobile) {
      try {
        const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
        this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
        pmremGenerator.dispose();
      } catch {
        // Fallback to hemisphere + directional fill light cleanly
      }
    }

    const rawAniso = this.renderer.capabilities.getMaxAnisotropy();
    const maxAniso = this.isMobile ? Math.min(4, rawAniso) : rawAniso;
    this.world = buildBangladeshWorld(this.scene, maxAniso);
    this.audio = new FlightAudioEngine();
    this.audio.setEngineType(initialSpec.engineType);

    // Mount real 3D Glass Cockpit & Passenger Cabin Window Seat directly to the camera rig
    this.cockpit = buildCockpit3D();
    this.cockpit.setStyle(initialSpec);
    this.camera.add(this.cockpit.group);
    this.camera.add(this.cockpit.cabinGroup);
    this.scene.add(this.camera);

    // Contact shadow plane grounded under aircraft
    const shTex = createContactShadowTexture();
    const shMat = new THREE.MeshBasicMaterial({ map: shTex, transparent: true, opacity: 0.52, depthWrite: false });
    const shGeo = new THREE.PlaneGeometry(1, 1);
    shGeo.rotateX(-Math.PI / 2);
    this.contactShadow = new THREE.Mesh(shGeo, shMat);
    this.scene.add(this.contactShadow);

    // Subtle navigation waypoint beacon ring
    const wpGeo = new THREE.TorusGeometry(65, 6, 8, 28);
    const wpMat = new THREE.MeshBasicMaterial({ color: 0xe59a28, transparent: true, opacity: 0.78 });
    this.waypointMarker = new THREE.Mesh(wpGeo, wpMat);
    this.waypointMarker.visible = false;
    this.scene.add(this.waypointMarker);

    // Glowing 3D sky route path line guiding pilot clearly from aircraft toward destination
    const routeGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const routeMat = new THREE.LineDashedMaterial({
      color: 0x34d399,
      dashSize: 110,
      gapSize: 65,
      transparent: true,
      opacity: 0.85,
    });
    this.routeLine = new THREE.Line(routeGeo, routeMat);
    this.routeLine.frustumCulled = false;
    this.routeLine.visible = false;
    this.scene.add(this.routeLine);

    // Floating 3D approach guidance corridor gates leading toward destination runway
    this.routeGateGroup = new THREE.Group();
    const gateGeo = new THREE.TorusGeometry(95, 5.2, 6, 28);
    const gateMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.62 });
    for (let i = 0; i < 4; i++) {
      const gate = new THREE.Mesh(gateGeo, gateMat);
      this.routeGateGroup.add(gate);
    }
    this.routeGateGroup.visible = false;
    this.scene.add(this.routeGateGroup);

    // Initial aircraft rig at Hazrat Shahjalal (DAC)
    this.aircraftRig = buildAircraftModel(initialSpec);
    this.scene.add(this.aircraftRig.root);

    const dac = AIRPORT_BY_ICAO['VGHS'];
    const p = latLonToWorld(dac.lat, dac.lon);
    this.state = createInitialPhysicsState(initialSpec, p.x, p.z, dac.runwayHeadingDeg, false);
    this.applyGraphics(initialSettings.graphics);
    this.world.applyEnvironment(initialSettings.timeOfDay, initialSettings.weather);
    this.syncAircraftTransform(0);

    if (!this.isSoftwareGl && !this.isMobile) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Proceed with lazy shader compilation
      }
    }

    this.onResizeBound = () => this.handleResize();
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onContextLostBound = (e) => {
      e.preventDefault();
      this.contextLost = true;
    };
    this.onContextRestoredBound = () => {
      this.contextLost = false;
      this.lastTime = performance.now();
    };
    this.onVisibilityBound = () => {
      if (this.disposed) return;
      if (document.hidden) {
        cancelAnimationFrame(this.frameId);
        window.clearTimeout(this.frameId);
        this.frameId = 0;
        this.audio.update(0, 0, 0, 0, this.settings.weather, false, false, true, true, this.settings.audio);
      } else {
        this.lastTime = performance.now();
        if (!this.frameId) {
          this.frameId = requestAnimationFrame(this.tick);
        }
      }
    };

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    document.addEventListener('visibilitychange', this.onVisibilityBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.lastTime = performance.now();
    // Defer first render frame slightly so UI buttons paint and respond instantaneously on Android WebView
    this.frameId = requestAnimationFrame(this.tick);
  }

  public unlockAudio(): void {
    try {
      this.audio.unlock();
    } catch {
      // Ignore WebView audio unlock failures
    }
  }

  public playUiClick(): void {
    try {
      this.audio.unlock();
      this.audio.playClick();
    } catch {
      // Never block UI navigation on audio errors
    }
  }

  public setMenuMode(inMenu: boolean): void {
    this.isMenuShowcase = inMenu;
    this.isPaused = false;
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  public setSettings(next: GameSettings): void {
    const gfxChanged = next.graphics !== this.settings.graphics;
    const envChanged = next.timeOfDay !== this.settings.timeOfDay || next.weather !== this.settings.weather;
    this.settings = next;
    if (gfxChanged) this.applyGraphics(next.graphics);
    if (envChanged) this.world.applyEnvironment(next.timeOfDay, next.weather);
  }

  public setEnvironment(time: TimeOfDayPreset, weather: WeatherType): void {
    this.settings = { ...this.settings, timeOfDay: time, weather };
    this.world.applyEnvironment(time, weather);
  }

  public setCameraMode(mode: CameraMode): void {
    this.settings = { ...this.settings, cameraMode: mode };
  }

  public setAircraft(aircraftId: string): void {
    const nextSpec = AIRCRAFT_BY_ID[aircraftId];
    if (!nextSpec || nextSpec.id === this.spec.id) return;
    this.spec = nextSpec;
    this.scene.remove(this.aircraftRig.root);
    this.aircraftRig.dispose();
    this.aircraftRig = buildAircraftModel(nextSpec);
    this.scene.add(this.aircraftRig.root);
    this.cockpit.setStyle(nextSpec);
    this.audio.setEngineType(nextSpec.engineType);

    const gY = getGroundHeight(this.state.x, this.state.z);
    if (this.state.onGround) {
      this.state.y = gY + nextSpec.gearHeight;
    }
    this.state.fuelKg = nextSpec.maxFuelKg * 0.85;
    this.syncAircraftTransform(0);
  }

  public startFlight(
    aircraftId: string,
    departureIcao: string,
    destinationIcao: string,
    mission: MissionDef | null = null
  ): void {
    this.audio.unlock();
    this.setAircraft(aircraftId);
    this.departureIcao = departureIcao;
    this.destinationIcao = destinationIcao;
    this.activeMission = mission;
    this.activeWaypointIdx = 0;

    const dep = AIRPORT_BY_ICAO[departureIcao] ?? AIRPORTS[0];
    const depPos = latLonToWorld(dep.lat, dep.lon);
    const hRad = (dep.runwayHeadingDeg * Math.PI) / 180;
    const fx = Math.sin(hRad);
    const fz = -Math.cos(hRad);

    if (mission?.startAirborne) {
      const dist = mission.startDistanceM ?? 2600;
      this.state = createInitialPhysicsState(
        this.spec,
        depPos.x - fx * dist,
        depPos.z - fz * dist,
        dep.runwayHeadingDeg,
        true,
        mission.startAltFt ?? 1200,
        mission.startSpeedKts ?? this.spec.vApproachKts + 12
      );
      this.throttleLevel = 0.56;
      this.brakesActive = false;
    } else {
      // Spawn cleanly on threshold end of runway ready for takeoff roll!
      const back = dep.runwayLengthM * 0.42;
      this.state = createInitialPhysicsState(
        this.spec,
        depPos.x - fx * back,
        depPos.z - fz * back,
        dep.runwayHeadingDeg,
        false
      );
      this.throttleLevel = 0;
      this.brakesActive = true;
    }

    if (mission) {
      this.settings = { ...this.settings, weather: mission.weather, timeOfDay: mission.timeOfDay };
      this.world.applyEnvironment(mission.timeOfDay, mission.weather);
    }

    this.isMenuShowcase = false;
    this.isPaused = false;
    this.autopilotOn = false;
    this.targetAltFt = mission?.startAltFt ?? (this.spec.category === 'training' ? 1800 : 3200);
    this.updateRouteVisuals();
    this.camSmoothPos.set(
      this.state.x - fx * this.spec.length * 1.6,
      this.state.y + this.spec.height * 0.9,
      this.state.z - fz * this.spec.length * 1.6
    );
    this.camSmoothLook.set(this.state.x, this.state.y, this.state.z);
    this.syncAircraftTransform(0);
    this.emitTelemetry();
  }

  public jumpToLocation(lat: number, lon: number, altFt = 1800, headingDeg = 140, airborne = true): void {
    this.audio.unlock();
    const pos = latLonToWorld(lat, lon);
    this.state = createInitialPhysicsState(
      this.spec,
      pos.x,
      pos.z,
      headingDeg,
      airborne,
      altFt,
      airborne ? Math.max(125, this.spec.cruiseSpeedKts * 0.62) : 0
    );
    this.throttleLevel = airborne ? 0.64 : 0;
    this.brakesActive = !airborne;
    this.isMenuShowcase = false;
    this.isPaused = false;
    this.updateRouteVisuals();
    this.syncAircraftTransform(0);
    this.emitTelemetry();
  }

  public setTouchControls(input: FlightControlInput): void {
    this.touchInput = input;
    this.usingTouchThrottle = true;
    this.throttleLevel = input.throttle;
    this.brakesActive = input.brakes;
  }

  public toggleGear(): boolean {
    if (this.state.onGround && !this.state.gearDown) return this.state.gearDown;
    this.state.gearDown = !this.state.gearDown;
    this.audio.playGearToggle();
    return this.state.gearDown;
  }

  public cycleFlaps(): number {
    this.state.flaps = (this.state.flaps + 1) % 4;
    this.audio.playFlapsToggle();
    return this.state.flaps;
  }

  public toggleBrakes(): boolean {
    this.brakesActive = !this.brakesActive;
    return this.brakesActive;
  }

  public toggleEngine(): boolean {
    this.state.engineOn = !this.state.engineOn;
    if (!this.state.engineOn) {
      this.throttleLevel = 0;
      this.autopilotOn = false;
    }
    this.audio.playClick();
    return this.state.engineOn;
  }

  public toggleAutopilot(): boolean {
    this.autopilotOn = !this.autopilotOn;
    if (this.autopilotOn) {
      if (!this.state.engineOn) this.state.engineOn = true;
      const curAlt = getTelemetryAltitudeFt(this.state);
      this.targetAltFt = Math.max(1800, Math.round(curAlt / 200) * 200);
      this.speakBengali('অটোপাইলট চালু করা হয়েছে', 'ap_on');
    } else {
      this.speakBengali('অটোপাইলট বন্ধ, ম্যানুয়াল কন্ট্রোল চালু', 'ap_off');
    }
    this.audio.playClick();
    return this.autopilotOn;
  }

  public setDestination(icao: string): void {
    this.destinationIcao = icao;
    this.updateRouteVisuals();
  }

  private speakBengali(text: string, key: string): void {
    const now = performance.now();
    if (key === this.lastBnAlertKey && now - this.lastBnAlertTime < 5500) return;
    if (this.settings.audio.effects < 0.08) return;
    this.lastBnAlertKey = key;
    this.lastBnAlertTime = now;
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'bn-BD';
      u.rate = 0.98;
      u.volume = Math.min(1, this.settings.audio.master * this.settings.audio.effects);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch {
      // Ignore unsupported speech synthesis
    }
  }

  private updateRouteVisuals(): void {
    const dest = AIRPORT_BY_ICAO[this.destinationIcao];
    if (!dest) {
      this.routeLine.visible = false;
      this.routeGateGroup.visible = false;
      return;
    }
    const dPos = latLonToWorld(dest.lat, dest.lon);
    const dElev = dest.elevationFt * 0.3048;
    const hRad = (dest.runwayHeadingDeg * Math.PI) / 180;
    const fx = Math.sin(hRad);
    const fz = -Math.cos(hRad);

    // Position 4 floating approach gates leading onto destination runway centerline
    for (let i = 0; i < this.routeGateGroup.children.length; i++) {
      const gate = this.routeGateGroup.children[i];
      const backDist = 1100 + i * 950;
      const gateAlt = dElev + 95 + i * 85;
      gate.position.set(dPos.x - fx * backDist, gateAlt, dPos.z - fz * backDist);
      gate.rotation.y = -hRad;
    }
    this.routeGateGroup.visible = !this.isMenuShowcase;
  }

  public setThrottle(val: number): void {
    this.throttleLevel = Math.max(0, Math.min(1, val));
    this.usingTouchThrottle = false;
  }

  public getTelemetrySnapshot(): FlightTelemetry {
    return this.computeTelemetry();
  }

  public updateMultiplayerPlayers(players: MultiplayerPlayer[], selfId: string): void {
    const alive = new Set<string>();
    for (const p of players) {
      if (p.id === selfId) continue;
      alive.add(p.id);
      let existing = this.remoteAircraft.get(p.id);
      if (!existing || existing.aircraftId !== p.aircraftId) {
        if (existing) {
          this.scene.remove(existing.rig.root);
          existing.rig.dispose();
        }
        const sp = AIRCRAFT_BY_ID[p.aircraftId] ?? AIRCRAFT_BY_ID['b737_800'];
        const rig = buildAircraftModel(sp);
        rig.root.position.set(p.x, p.y, p.z);
        this.scene.add(rig.root);
        existing = {
          rig,
          targetPos: new THREE.Vector3(p.x, p.y, p.z),
          targetEuler: new THREE.Euler(0, 0, 0, 'YXZ'),
          aircraftId: p.aircraftId,
        };
        this.remoteAircraft.set(p.id, existing);
      }
      existing.targetPos.set(p.x, p.y, p.z);
      existing.targetEuler.set(
        (p.pitchDeg * Math.PI) / 180,
        (-p.headingDeg * Math.PI) / 180,
        (-p.rollDeg * Math.PI) / 180,
        'YXZ'
      );
      existing.rig.gearGroup.visible = p.gearDown;
    }

    for (const [id, entry] of this.remoteAircraft.entries()) {
      if (!alive.has(id)) {
        this.scene.remove(entry.rig.root);
        entry.rig.dispose();
        this.remoteAircraft.delete(id);
      }
    }
  }

  private applyGraphics(q: GraphicsQuality): void {
    const rawPr =
      q === 'very_low'
        ? 0.75
        : q === 'low'
        ? 1.0
        : q === 'medium'
        ? Math.min(window.devicePixelRatio || 1, 1.25)
        : q === 'high'
        ? Math.min(window.devicePixelRatio || 1, 1.6)
        : Math.min(window.devicePixelRatio || 1, 2.0);
    const pr = this.isSoftwareGl ? 1 : this.isMobile ? Math.min(rawPr, q === 'medium' ? 1.25 : 1.35) : rawPr;
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !this.isMobile && q !== 'very_low' && q !== 'low';
    this.world.cloudGroup.visible = q !== 'very_low';
    const farDist = q === 'very_low' ? 24000 : q === 'low' ? 32000 : q === 'medium' ? 42000 : 58000;
    this.camera.far = farDist;
    this.camera.updateProjectionMatrix();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const code = e.code;
    this.keys.add(code);

    if (this.isMenuShowcase || this.isPaused) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    if (code === 'KeyG') this.toggleGear();
    if (code === 'KeyF') this.cycleFlaps();
    if (code === 'KeyB') this.toggleBrakes();
    if (code === 'KeyE') this.toggleEngine();
    if (code === 'KeyP') this.toggleAutopilot();
    if (code === 'KeyC') {
      const order: CameraMode[] = ['chase', 'cockpit', 'cabin', 'wing', 'orbit', 'tower'];
      const next = order[(order.indexOf(this.settings.cameraMode) + 1) % order.length];
      this.setCameraMode(next);
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private readCombinedInput(dt: number): FlightControlInput {
    let pitch = 0;
    let roll = 0;
    let yaw = 0;

    // Keyboard flight controls (W/S or ArrowUp/Down for pitch, A/D or Left/Right for roll, Q/E rudder? Q/Z rudder)
    const invert = this.settings.invertPitch ? -1 : 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) pitch += 1 * invert;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) pitch -= 1 * invert;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) roll -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) roll += 1;
    if (this.keys.has('KeyQ')) yaw -= 1;
    if (this.keys.has('KeyR') || this.keys.has('KeyX')) yaw += 1;

    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('Equal')) {
      this.throttleLevel = Math.min(1, this.throttleLevel + dt * 0.65);
      this.usingTouchThrottle = false;
    }
    if (this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('Minus')) {
      this.throttleLevel = Math.max(0, this.throttleLevel - dt * 0.65);
      this.usingTouchThrottle = false;
    }
    const spaceBrake = this.keys.has('Space');

    const manualPitch = Math.max(-1, Math.min(1, pitch + this.touchInput.pitch * invert));
    const manualRoll = Math.max(-1, Math.min(1, roll + this.touchInput.roll));
    const manualYaw = Math.max(-1, Math.min(1, yaw + this.touchInput.yaw));

    // Real Autopilot PID guidance toward active waypoint or destination airport
    if (this.autopilotOn && !this.state.crashed) {
      const ll = worldToLatLon(this.state.x, this.state.z);
      const dest = AIRPORT_BY_ICAO[this.destinationIcao] ?? AIRPORTS[0];
      let tgtLat = dest.lat;
      let tgtLon = dest.lon;
      let tgtAltFt = this.targetAltFt;

      if (this.activeMission?.waypoints && this.activeWaypointIdx < this.activeMission.waypoints.length) {
        const wp = this.activeMission.waypoints[this.activeWaypointIdx];
        tgtLat = wp.lat;
        tgtLon = wp.lon;
        tgtAltFt = wp.altFt;
      }

      const distKm = haversineKm(ll.lat, ll.lon, tgtLat, tgtLon);
      const destDistKm = haversineKm(ll.lat, ll.lon, dest.lat, dest.lon);
      const desiredHdg = bearingDeg(ll.lat, ll.lon, tgtLat, tgtLon);
      const curHdg = ((this.state.headingRad * 180) / Math.PI + 360) % 360;
      const hdgErr = angleDiffDeg(desiredHdg, curHdg);

      // Smooth approach descent profile when nearing destination runway
      if (destDistKm < 28) {
        tgtAltFt = Math.max(dest.elevationFt + 220, destDistKm * 125);
        if (destDistKm < 14 && !this.state.gearDown) {
          this.state.gearDown = true;
          this.state.flaps = 2;
        }
      } else if (!this.state.onGround && getTelemetryAglFt(this.state, this.spec) > 250 && this.state.gearDown) {
        this.state.gearDown = false;
        this.state.flaps = 0;
      }

      const curAltFt = getTelemetryAltitudeFt(this.state);
      const altErrFt = tgtAltFt - curAltFt;
      const desiredPitchDeg = Math.max(-10, Math.min(12, altErrFt * 0.025));
      const curPitchDeg = (this.state.pitchRad * 180) / Math.PI;
      const desiredRollDeg = this.state.onGround ? 0 : Math.max(-28, Math.min(28, hdgErr * 0.9));
      const curRollDeg = (this.state.rollRad * 180) / Math.PI;

      const targetKts = destDistKm < 18 ? this.spec.vApproachKts + 15 : this.spec.cruiseSpeedKts * 0.72;
      const curKts = this.state.airspeedMs * MS_TO_KTS;
      const autoThr = this.state.onGround
        ? 0.95
        : Math.max(0.28, Math.min(0.95, 0.56 + (targetKts - curKts) * 0.015 + (altErrFt > 350 ? 0.16 : 0)));
      this.throttleLevel = autoThr;

      const autoPitch = this.state.onGround
        ? (curKts >= this.spec.vRotateKts * 0.95 ? 0.55 : 0)
        : Math.max(-0.75, Math.min(0.75, (desiredPitchDeg - curPitchDeg) * 0.14));
      const autoRoll = this.state.onGround
        ? 0
        : Math.max(-0.85, Math.min(0.85, (desiredRollDeg - curRollDeg) * 0.08));
      const autoYaw = this.state.onGround
        ? Math.max(-0.6, Math.min(0.6, hdgErr * 0.04))
        : 0;

      // Softly disengage AP if pilot pulls hard on stick manually
      if (Math.abs(manualPitch) > 0.65 || Math.abs(manualRoll) > 0.65) {
        this.autopilotOn = false;
        this.speakBengali('ম্যানুয়াল কন্ট্রোল নেওয়া হয়েছে', 'ap_override');
      } else {
        return {
          pitch: autoPitch,
          roll: autoRoll,
          yaw: autoYaw,
          throttle: autoThr,
          brakes: this.state.onGround && distKm < 0.8 && curKts < 20,
        };
      }
    }

    return {
      pitch: manualPitch,
      roll: manualRoll,
      yaw: manualYaw,
      throttle: this.usingTouchThrottle ? this.touchInput.throttle : this.throttleLevel,
      brakes: this.brakesActive || spaceBrake || this.touchInput.brakes,
    };
  }

  private syncAircraftTransform(dt: number): void {
    const s = this.state;
    this.aircraftRig.root.position.set(s.x, s.y, s.z);
    _euler.set(s.pitchRad, -s.headingRad, -s.rollRad, 'YXZ');
    this.aircraftRig.root.quaternion.setFromEuler(_euler);

    // Gear visibility
    this.aircraftRig.gearGroup.visible = s.gearDown;

    // Spinning propellers / turbine fans
    const spinRate = (s.engineN1 / 100) * (this.spec.engineType === 'piston' ? 42 : 24);
    for (const p of this.aircraftRig.propellers) {
      p.rotation.z += spinRate * dt;
    }

    // Flap deflection visual
    const flapAngle = (s.flaps / 3) * 0.55;
    if (this.aircraftRig.flapsLeft) this.aircraftRig.flapsLeft.rotation.x = flapAngle;
    if (this.aircraftRig.flapsRight) this.aircraftRig.flapsRight.rotation.x = flapAngle;

    // Afterburners for BAF jets at high throttle
    const abActive = s.engineOn && s.throttle > 0.85 && this.spec.engineType === 'afterburner';
    for (const ab of this.aircraftRig.afterburners) {
      ab.visible = abActive;
      if (abActive) {
        const flicker = 0.85 + Math.random() * 0.35;
        ab.scale.set(1, flicker, 1);
      }
    }

    // Anti-collision strobe flash
    const strobeOn = Math.sin(this.simTime * 6.5) > 0.86;
    for (const st of this.aircraftRig.strobeLights) {
      st.visible = strobeOn;
    }

    // Ground contact shadow beneath aircraft
    const gY = getGroundHeight(s.x, s.z);
    const agl = Math.max(0, s.y - this.spec.gearHeight - gY);
    this.contactShadow.position.set(s.x, gY + 0.32, s.z);
    const shScale = Math.max(0.5, 1 + agl * 0.015);
    this.contactShadow.scale.set(this.spec.wingspan * 0.9 * shScale, 1, this.spec.length * 0.9 * shScale);
    this.contactShadow.rotation.y = -s.headingRad;
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.48 - agl * 0.008);
  }

  private updateCamera(dt: number): void {
    const s = this.state;
    _aircraftPos.set(s.x, s.y, s.z);

    if (this.isMenuShowcase) {
      this.orbitAngle += dt * 0.14;
      const dist = Math.max(46, this.spec.wingspan * 1.45);
      _targetCamPos.set(
        s.x + Math.cos(this.orbitAngle) * dist,
        s.y + Math.max(10, this.spec.height * 0.95),
        s.z + Math.sin(this.orbitAngle) * dist
      );
      _targetLookAt.set(s.x, s.y + this.spec.height * 0.12, s.z);
      const damp = 1 - Math.exp(-3.5 * dt);
      this.camSmoothPos.lerp(_targetCamPos, damp);
      this.camSmoothLook.lerp(_targetLookAt, damp);
      this.camera.position.copy(this.camSmoothPos);
      this.camera.lookAt(this.camSmoothLook);
      this.aircraftRig.root.visible = true;
      this.cockpit.group.visible = false;
      this.cockpit.cabinGroup.visible = false;
      return;
    }

    const mode = this.settings.cameraMode;
    this.aircraftRig.root.visible = mode !== 'cockpit';
    this.cockpit.group.visible = mode === 'cockpit';
    this.cockpit.cabinGroup.visible = mode === 'cabin';
    _quat.copy(this.aircraftRig.root.quaternion);
    _fwd.set(0, 0, -1).applyQuaternion(_quat);
    _up.set(0, 1, 0).applyQuaternion(_quat);

    if (mode === 'cockpit') {
      _targetCamPos
        .copy(_aircraftPos)
        .addScaledVector(_fwd, this.spec.length * 0.36)
        .addScaledVector(_up, this.spec.fuselageRadius * 0.96);
      _targetLookAt.copy(_targetCamPos).addScaledVector(_fwd, 200);
      this.camera.position.copy(_targetCamPos);
      this.camera.lookAt(_targetLookAt);
      this.cockpit.update(this.computeTelemetry(), this.lastPitchIn, this.lastRollIn, dt, this.spec);
      return;
    }

    if (mode === 'cabin') {
      // Realistic passenger window seat looking straight out over the right wing & engine nacelle!
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(_quat);
      _targetCamPos
        .copy(_aircraftPos)
        .addScaledVector(right, this.spec.fuselageRadius * 1.15)
        .addScaledVector(_up, this.spec.fuselageRadius * 0.25)
        .addScaledVector(_fwd, -this.spec.length * 0.04);
      _targetLookAt
        .copy(_targetCamPos)
        .addScaledVector(right, 60)
        .addScaledVector(_fwd, -26)
        .addScaledVector(_up, -10);
      this.camera.position.copy(_targetCamPos);
      this.camera.lookAt(_targetLookAt);
      return;
    }

    if (mode === 'chase') {
      const dist = Math.max(22, this.spec.length * 0.95);
      const elev = Math.max(5.5, this.spec.height * 0.55);
      const hRad = s.headingRad;
      _targetCamPos.set(
        s.x - Math.sin(hRad) * dist,
        s.y + elev - Math.sin(s.pitchRad) * dist * 0.45,
        s.z + Math.cos(hRad) * dist
      );
      _targetLookAt.set(s.x + Math.sin(hRad) * 28, s.y + 1.5, s.z - Math.cos(hRad) * 28);
    } else if (mode === 'wing') {
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(_quat);
      _targetCamPos
        .copy(_aircraftPos)
        .addScaledVector(right, this.spec.wingspan * 0.46)
        .addScaledVector(_up, this.spec.fuselageRadius * 1.1)
        .addScaledVector(_fwd, -this.spec.length * 0.14);
      _targetLookAt.copy(_aircraftPos).addScaledVector(_fwd, 90);
    } else if (mode === 'orbit') {
      this.orbitAngle += dt * 0.25;
      const d = Math.max(36, this.spec.wingspan * 1.25);
      _targetCamPos.set(s.x + Math.cos(this.orbitAngle) * d, s.y + 14, s.z + Math.sin(this.orbitAngle) * d);
      _targetLookAt.copy(_aircraftPos);
    } else {
      // Tower camera overlooking nearest airport
      const nearest = this.findNearestAirport();
      const np = latLonToWorld(nearest.airport.lat, nearest.airport.lon);
      _targetCamPos.set(np.x + 280, nearest.airport.elevationFt * 0.3048 + 65, np.z - 220);
      _targetLookAt.copy(_aircraftPos);
    }

    const damp = 1 - Math.exp(-(mode === 'wing' ? 16 : 6.5) * dt);
    this.camSmoothPos.lerp(_targetCamPos, damp);
    this.camSmoothLook.lerp(_targetLookAt, damp);
    this.camera.position.copy(this.camSmoothPos);
    this.camera.lookAt(this.camSmoothLook);

    // Subtle speed FOV cue
    const targetFov = 60 + Math.min(12, (s.airspeedMs * MS_TO_KTS) / 110);
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    }
  }

  private findNearestAirport() {
    const ll = worldToLatLon(this.state.x, this.state.z);
    let best = AIRPORTS[0];
    let bestKm = Infinity;
    for (const a of AIRPORTS) {
      const d = haversineKm(ll.lat, ll.lon, a.lat, a.lon);
      if (d < bestKm) {
        bestKm = d;
        best = a;
      }
    }
    return { airport: best, distKm: bestKm };
  }

  private computeTelemetry(): FlightTelemetry {
    const s = this.state;
    const ll = worldToLatLon(s.x, s.z);
    const nearest = this.findNearestAirport();
    const dest = AIRPORT_BY_ICAO[this.destinationIcao] ?? nearest.airport;
    const destDistKm = haversineKm(ll.lat, ll.lon, dest.lat, dest.lon);
    const destBearing = bearingDeg(ll.lat, ll.lon, dest.lat, dest.lon);

    let activeWpName: string | null = null;
    let activeWpDist = 0;
    let activeWpBearing = 0;
    if (this.activeMission?.waypoints && this.activeWaypointIdx < this.activeMission.waypoints.length) {
      const wp = this.activeMission.waypoints[this.activeWaypointIdx];
      activeWpName = wp.name;
      activeWpDist = haversineKm(ll.lat, ll.lon, wp.lat, wp.lon);
      activeWpBearing = bearingDeg(ll.lat, ll.lon, wp.lat, wp.lon);
      if (activeWpDist < 6) {
        this.activeWaypointIdx++;
      }
      const wPos = latLonToWorld(wp.lat, wp.lon);
      this.waypointMarker.position.set(wPos.x, wp.altFt / M_TO_FT, wPos.z);
      this.waypointMarker.visible = !this.isMenuShowcase;
    } else {
      this.waypointMarker.visible = false;
    }

    const airspeedKts = s.airspeedMs * MS_TO_KTS;
    const aglFt = getTelemetryAglFt(s, this.spec);
    const fuelPct = Math.max(0, Math.min(100, (s.fuelKg / this.spec.maxFuelKg) * 100));
    const lowFuelWarning = fuelPct < 15;
    const terrainWarning = !s.onGround && aglFt < 260 && s.verticalSpeedFpm < -550;
    const gearWarning = !s.onGround && aglFt < 420 && !s.gearDown && s.verticalSpeedFpm < -200;

    // Trigger Bengali voice warnings for real safety risks
    if (!this.isMenuShowcase && !this.isPaused && !s.crashed) {
      if (s.stallWarning) this.speakBengali('সতর্কতা! স্টল হচ্ছে, নাক নিচে নামান', 'stall');
      else if (terrainWarning) this.speakBengali('সতর্কতা! খুব নিচু উচ্চতা, উপরে উঠুন', 'terrain');
      else if (gearWarning) this.speakBengali('সতর্কতা! ল্যান্ডিং গিয়ার নামানো হয়নি', 'gear');
      else if (s.overSpeed) this.speakBengali('সতর্কতা! অতিরিক্ত গতি, থ্রটল কমান', 'overspeed');
      else if (lowFuelWarning) this.speakBengali('সতর্কতা! জ্বালানি কমে গেছে', 'fuel');
    }

    return {
      x: s.x,
      y: s.y,
      z: s.z,
      lat: ll.lat,
      lon: ll.lon,
      altitudeFt: getTelemetryAltitudeFt(s),
      aglFt,
      airspeedKts,
      groundSpeedKts: s.groundSpeedMs * MS_TO_KTS,
      mach: airspeedKts / 661,
      verticalSpeedFpm: s.verticalSpeedFpm,
      headingDeg: ((s.headingRad * 180) / Math.PI + 360) % 360,
      pitchDeg: (s.pitchRad * 180) / Math.PI,
      rollDeg: (s.rollRad * 180) / Math.PI,
      throttle: s.throttle,
      engineN1: s.engineN1,
      engineOn: s.engineOn,
      fuelPct,
      flaps: s.flaps,
      gearDown: s.gearDown,
      brakesOn: s.brakesOn,
      stallWarning: s.stallWarning,
      onGround: s.onGround,
      overSpeed: s.overSpeed,
      crashed: s.crashed,
      autopilotOn: this.autopilotOn,
      targetAltFt: this.targetAltFt,
      lowFuelWarning,
      terrainWarning,
      gearWarning,
      aoaDeg: (s.aoaRad * 180) / Math.PI,
      gForce: s.gForce,
      windSpeedKts: s.windSpeedMs * MS_TO_KTS,
      windDirDeg: ((s.windDirRad * 180) / Math.PI + 360) % 360,
      nearestAirportIcao: nearest.airport.icao,
      nearestAirportDistKm: nearest.distKm,
      destIcao: dest.icao,
      destDistKm,
      destBearingDeg: destBearing,
      flightTimeSec: s.flightTimeSec,
      distanceFlownKm: (s.distanceFlownM * 8.68) / 1000,
      lastLandingFpm: s.lastLandingFpm,
      lastLandingRating: s.lastLandingRating,
      lastTouchdownAirport: s.lastTouchdownAirport,
      activeWaypointName: activeWpName,
      activeWaypointDistKm: activeWpDist,
      activeWaypointBearingDeg: activeWpBearing,
    };
  }

  private emitTelemetry(): void {
    this.callbacks.onTelemetry(this.computeTelemetry());
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.simTime += dt;

    if (!this.isMenuShowcase && !this.isPaused) {
      const input = this.readCombinedInput(dt);
      this.lastPitchIn = input.pitch;
      this.lastRollIn = input.roll;
      stepFlightPhysics(this.state, this.spec, input, this.settings.weather, dt, this.simTime);

      if (this.state.justTouchedDown) {
        const intensity = Math.min(1, (this.state.lastLandingFpm ?? 250) / 700);
        this.audio.playTouchdown(intensity);
        if (this.state.crashed) {
          this.speakBengali('সতর্কতা! দুর্ঘটনা ঘটেছে, অবতরণ গতি বা গিয়ার সঠিক ছিল না', 'crash');
          this.callbacks.onCrash?.();
        } else {
          this.speakBengali('অভিনন্দন! সফলভাবে অবতরণ সম্পন্ন হয়েছে', 'touchdown');
          this.callbacks.onTouchdown?.(
            this.state.lastLandingFpm ?? 200,
            this.state.lastLandingRating ?? 'Smooth',
            this.state.lastTouchdownAirport
          );
          if (
            this.activeMission &&
            this.state.lastTouchdownAirport === this.destinationIcao
          ) {
            this.callbacks.onMissionComplete?.(
              this.activeMission.id,
              this.state.lastLandingFpm ?? 200,
              this.state.lastLandingRating ?? 'Smooth'
            );
          }
        }
      }
    }

    // Smoothly interpolate remote multiplayer aircraft
    const interpAlpha = 1 - Math.exp(-9 * dt);
    for (const remote of this.remoteAircraft.values()) {
      remote.rig.root.position.lerp(remote.targetPos, interpAlpha);
      _quat.setFromEuler(remote.targetEuler);
      remote.rig.root.quaternion.slerp(_quat, interpAlpha);
    }

    this.syncAircraftTransform(dt);
    this.updateCamera(dt);

    _aircraftPos.set(this.state.x, this.state.y, this.state.z);
    this.world.updateDynamic(this.simTime, dt, _aircraftPos, this.settings.weather);

    // Subtle thunderstorm audio crack
    if (this.settings.weather === 'thunderstorm' && !this.isMenuShowcase && !this.isPaused) {
      this.thunderAccum += dt;
      if (this.thunderAccum > 9 + Math.random() * 8) {
        this.thunderAccum = 0;
        this.audio.playThunder();
      }
    }

    this.audio.update(
      this.state.engineN1,
      this.state.airspeedMs * MS_TO_KTS,
      getTelemetryAglFt(this.state, this.spec),
      this.state.verticalSpeedFpm,
      this.settings.weather,
      this.state.stallWarning,
      this.settings.cameraMode === 'cockpit' || this.settings.cameraMode === 'cabin',
      this.state.onGround,
      this.isMenuShowcase || this.isPaused,
      this.settings.audio
    );

    if (this.waypointMarker.visible) {
      this.waypointMarker.rotation.y += dt * 0.8;
    }

    // Update live 3D glowing dashed route line from aircraft nose to active waypoint / destination
    if (!this.isMenuShowcase) {
      const dest = AIRPORT_BY_ICAO[this.destinationIcao];
      const tgt =
        this.activeMission?.waypoints && this.activeWaypointIdx < this.activeMission.waypoints.length
          ? this.activeMission.waypoints[this.activeWaypointIdx]
          : dest
          ? { lat: dest.lat, lon: dest.lon, altFt: dest.elevationFt + 220 }
          : null;
      if (tgt) {
        const tp = latLonToWorld(tgt.lat, tgt.lon);
        const posAttr = this.routeLine.geometry.attributes.position as THREE.BufferAttribute;
        const hRad = this.state.headingRad;
        posAttr.setXYZ(0, this.state.x + Math.sin(hRad) * 45, this.state.y + 4, this.state.z - Math.cos(hRad) * 45);
        posAttr.setXYZ(1, tp.x, tgt.altFt / M_TO_FT, tp.z);
        posAttr.needsUpdate = true;
        this.routeLine.computeLineDistances();
        this.routeLine.visible = true;
        this.routeGateGroup.visible = true;
      } else {
        this.routeLine.visible = false;
        this.routeGateGroup.visible = false;
      }
    } else {
      this.routeLine.visible = false;
      this.routeGateGroup.visible = false;
    }

    if (!this.contextLost) {
      try {
        this.renderer.render(this.scene, this.camera);
      } catch {
        // Avoid locking UI loop on transient mobile GL errors
      }
    }

    // Emit telemetry to React HUD at ~18 Hz (zero per-frame React overhead)
    this.telemetryAccum += dt;
    if (this.telemetryAccum >= 0.055) {
      this.telemetryAccum = 0;
      this.emitTelemetry();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    document.removeEventListener('visibilitychange', this.onVisibilityBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
    this.audio.dispose();
    this.cockpit.dispose();
    this.aircraftRig.dispose();
    for (const r of this.remoteAircraft.values()) {
      r.rig.dispose();
    }
    this.remoteAircraft.clear();
    this.world.dispose();
    this.routeLine.geometry.dispose();
    (this.routeLine.material as THREE.Material).dispose();
    if (this.routeGateGroup.children.length > 0) {
      const sample = this.routeGateGroup.children[0] as THREE.Mesh;
      sample.geometry.dispose();
      (sample.material as THREE.Material).dispose();
    }
    this.waypointMarker.geometry.dispose();
    (this.waypointMarker.material as THREE.Material).dispose();
    this.contactShadow.geometry.dispose();
    (this.contactShadow.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
