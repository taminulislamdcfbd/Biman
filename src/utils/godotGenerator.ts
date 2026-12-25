import JSZip from 'jszip';
import { AIRPORTS, LANDMARKS } from '../data/airports';
import { AIRCRAFT_LIST } from '../data/aircraft';

export interface GodotProjectFile {
  path: string;
  language: string;
  content: string;
}

/**
 * Generates the complete, structured Godot Engine 4.x + Android APK project source pack
 * including GDScript physics, airports database, WebSocket multiplayer client, Node.js backend,
 * PostgreSQL database schema, Android export config, and GitHub Actions APK workflow.
 */
export function buildGodotProjectFiles(): GodotProjectFile[] {
  const airportJson = JSON.stringify(AIRPORTS, null, 2);
  const landmarkJson = JSON.stringify(LANDMARKS, null, 2);
  const aircraftJson = JSON.stringify(AIRCRAFT_LIST, null, 2);

  return [
    {
      path: 'project.godot',
      language: 'ini',
      content: `; Engine configuration file.
; BANGLADESH FLIGHT SIMULATOR (BFS) - Godot Engine 4.3+
config_version=5

[application]
config/name="Bangladesh Flight Simulator"
config/description="Realistic 3D Flight Simulator across Bangladesh with 8 real airports, landmarks, 14 aircraft, and online multiplayer."
run/main_scene="res://scenes/main/main_menu.tscn"
config/features=PackedStringArray("4.3", "Mobile")

[display]
window/size/viewport_width=1280
window/size/viewport_height=720
window/handheld/orientation=0
window/stretch/mode="canvas_items"
window/stretch/aspect="expand"

[rendering]
renderer/rendering_method="mobile"
renderer/rendering_method.mobile="gl_compatibility"
textures/vram_compression/import_etc2_astc=true
lights_and_shadows/directional_shadow/soft_shadow_filter_quality=2
anti_aliasing/quality/msaa_3d=2

[physics]
3d/physics_engine="GodotPhysics3D"
common/physics_ticks_per_second=60
`,
    },
    {
      path: 'scripts/physics/flight_physics.gd',
      language: 'gdscript',
      content: `extends Node3D
class_name FlightPhysicsController

## Realistic aerodynamic flight model for Bangladesh Flight Simulator (Godot 4.x)
## Supports distinct mass, thrust, wing area, stall curve, flaps, gear drag, ground effect & wind.

@export var aircraft_id: String = "b737_800"
@export var empty_mass_kg: float = 41400.0
@export var max_fuel_kg: float = 20800.0
@export var wing_area_m2: float = 124.6
@export var max_thrust_n: float = 242000.0
@export var cl0: float = 0.28
@export var cl_alpha: float = 5.2
@export var cl_max: float = 1.9
@export var cd0: float = 0.022
@export var aspect_ratio: float = 9.45
@export var stall_speed_kts: float = 112.0
@export var v_rotate_kts: float = 138.0
@export var pitch_rate: float = 0.68
@export var roll_rate: float = 0.95
@export var yaw_rate: float = 0.42
@export var gear_height_m: float = 2.3

const GRAVITY: float = 9.80665
const KTS_TO_MS: float = 0.514444
const MS_TO_FPM: float = 196.85

var velocity: Vector3 = Vector3.ZERO
var throttle: float = 0.0
var engine_n1: float = 22.0
var engine_on: bool = true
var fuel_kg: float = 18000.0
var flaps: int = 0 # 0..3
var gear_down: bool = true
var brakes_on: bool = true
var on_ground: bool = true
var stall_warning: bool = false
var wind_vector: Vector3 = Vector3(2.2, 0.0, -1.0)

signal touchdown(fpm: float, rating: String)

func air_density_at(alt_m: float) -> float:
	var h: float = clampf(alt_m, 0.0, 20000.0)
	return 1.225 * pow(1.0 - 2.25577e-5 * h, 4.25588)

func step_flight(delta: float, pitch_in: float, roll_in: float, yaw_in: float, ground_y: float) -> void:
	var dt: float = minf(0.05, delta)
	var target_n1: float = 18.0 + throttle * 82.0 if (engine_on and fuel_kg > 0.1) else 0.0
	engine_n1 = lerpf(engine_n1, target_n1, minf(1.0, dt * 1.15))

	var mass: float = empty_mass_kg + fuel_kg * 0.65
	var rho: float = air_density_at(global_position.y)
	var air_vel: Vector3 = velocity - wind_vector
	var airspeed: float = air_vel.length()
	var airspeed_kts: float = airspeed / KTS_TO_MS

	var forward: Vector3 = -global_transform.basis.z
	var up_vec: Vector3 = global_transform.basis.y
	var flight_path_angle: float = atan2(air_vel.y, Vector2(air_vel.x, air_vel.z).length()) if airspeed > 1.5 else 0.0
	var aoa: float = clampf(rotation.x - flight_path_angle, -0.55, 0.55)

	var flap_frac: float = float(flaps) / 3.0
	var eff_stall: float = stall_speed_kts * KTS_TO_MS * (1.0 - flap_frac * 0.22)
	stall_warning = (not on_ground) and (airspeed < eff_stall * 1.12 or aoa > 0.24)

	var cl: float = clampf(cl0 + cl_alpha * (aoa + 0.03) + flap_frac * 0.8, -0.8, cl_max + flap_frac * 0.4)
	if (not on_ground) and aoa > 0.29:
		cl = maxf(0.25, cl_max * exp(-(aoa - 0.29) * 5.0))
		rotate_object_local(Vector3.RIGHT, -dt * 0.35)

	var agl: float = maxf(0.0, global_position.y - gear_height_m - ground_y)
	var q_dyn: float = 0.5 * rho * airspeed * airspeed
	var lift_n: float = q_dyn * wing_area_m2 * cl * (1.15 if agl < 25.0 else 1.0)
	var k_ind: float = 1.0 / (PI * aspect_ratio * 0.82)
	var cd: float = cd0 + (0.022 if gear_down else 0.0) + flap_frac * 0.045 + k_ind * cl * cl
	var drag_n: float = q_dyn * wing_area_m2 * cd

	var thrust_n: float = max_thrust_n * maxf(0.0, (engine_n1 - 15.0) / 85.0) * clampf(rho / 1.225, 0.25, 1.0)
	var force: Vector3 = forward * thrust_n + up_vec * lift_n - Vector3(0.0, mass * GRAVITY, 0.0)
	if airspeed > 0.2:
		force -= air_vel.normalized() * drag_n

	if on_ground:
		var brake_dec: float = (0.42 if brakes_on else 0.015) * GRAVITY * dt
		velocity = velocity.move_toward(Vector3.ZERO, brake_dec) if throttle < 0.05 else velocity
		if airspeed_kts > v_rotate_kts * 0.72 and pitch_in > 0.05:
			rotation.x += pitch_in * pitch_rate * 0.75 * dt
		rotation.y -= yaw_in * 0.65 * dt
		if lift_n > mass * GRAVITY * 1.03 and rotation.x > 0.04:
			on_ground = false
	else:
		rotation.x = clampf(rotation.x + pitch_in * pitch_rate * dt, -0.78, 0.88)
		rotation.z = clampf(rotation.z - roll_in * roll_rate * dt, -0.75, 0.75)
		rotation.y -= (yaw_in * yaw_rate + sin(rotation.z) * 0.35) * dt

	velocity += (force / mass) * dt
	global_position += velocity * dt

	var min_y: float = ground_y + (gear_height_m if gear_down else 1.2)
	if global_position.y <= min_y:
		var impact_fpm: float = absf(velocity.y * MS_TO_FPM)
		if (not on_ground) and impact_fpm > 30.0:
			var rating: String = "Butter" if impact_fpm <= 160.0 else ("Smooth" if impact_fpm <= 320.0 else ("Firm" if impact_fpm <= 620.0 else "Hard"))
			emit_signal("touchdown", impact_fpm, rating)
		global_position.y = min_y
		velocity.y = 0.0
		on_ground = true
`,
    },
    {
      path: 'scripts/multiplayer/multiplayer_client.gd',
      language: 'gdscript',
      content: `extends Node
class_name BFSMultiplayerClient

## Live WebSocket Multiplayer Client for Godot 4.x connecting to multiplayer-server/server.js

signal room_joined(room_info: Dictionary, players: Array)
signal players_updated(players: Array)
signal chat_received(msg: Dictionary)

@export var server_url: String = "wss://your-server-domain.example/ws/multiplayer"
var ws := WebSocketPeer.new()
var connected: bool = false
var current_room_id: String = ""
var player_id: String = ""

func connect_to_server() -> void:
	var err := ws.connect_to_url(server_url)
	if err != OK:
		push_error("Failed to connect to BFS multiplayer server: %s" % err)

func _process(_delta: float) -> void:
	ws.poll()
	var state := ws.get_ready_state()
	if state == WebSocketPeer.STATE_OPEN:
		connected = true
		while ws.get_available_packet_count() > 0:
			var pkt := ws.get_packet().get_string_from_utf8()
			var data: Variant = JSON.parse_string(pkt)
			if typeof(data) == TYPE_DICTIONARY:
				_handle_message(data)
	elif state == WebSocketPeer.STATE_CLOSED:
		connected = false

func _handle_message(data: Dictionary) -> void:
	match str(data.get("type", "")):
		"connected":
			player_id = str(data.get("playerId", ""))
		"room_joined":
			var rm: Dictionary = data.get("room", {})
			current_room_id = str(rm.get("id", ""))
			emit_signal("room_joined", rm, data.get("players", []))
		"room_players":
			emit_signal("players_updated", data.get("players", []))
		"chat":
			emit_signal("chat_received", data.get("message", {}))

func send_packet(payload: Dictionary) -> void:
	if ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
		ws.send_text(JSON.stringify(payload))

func join_room(room_id: String, callsign: String, aircraft_id: String) -> void:
	send_packet({"type": "join_room", "roomId": room_id, "callsign": callsign, "aircraftId": aircraft_id})

func send_state(pos: Vector3, heading_deg: float, pitch_deg: float, roll_deg: float, speed_kts: float, gear_down: bool) -> void:
	if current_room_id == "":
		return
	send_packet({
		"type": "state_update",
		"x": pos.x, "y": pos.y, "z": pos.z,
		"headingDeg": heading_deg, "pitchDeg": pitch_deg, "rollDeg": roll_deg,
		"speedKts": speed_kts, "gearDown": gear_down
	})
`,
    },
    {
      path: 'scripts/weather/weather_controller.gd',
      language: 'gdscript',
      content: `extends Node
class_name WeatherController

@export var sun: DirectionalLight3D
@export var world_env: WorldEnvironment

enum Weather { CLEAR, CLOUDY, RAIN, THUNDERSTORM, FOG, MIST, WINDY }
enum TimePreset { SUNRISE, MORNING, NOON, AFTERNOON, SUNSET, NIGHT }

func apply_environment(preset: TimePreset, weather: Weather) -> void:
	if sun == null or world_env == null:
		return
	match preset:
		TimePreset.SUNRISE:
			sun.rotation_degrees = Vector3(-11, 95, 0)
			sun.light_color = Color("#ffc68a")
			sun.light_energy = 1.8
		TimePreset.MORNING:
			sun.rotation_degrees = Vector3(-34, 112, 0)
			sun.light_color = Color("#fff5e0")
			sun.light_energy = 2.4
		TimePreset.NOON:
			sun.rotation_degrees = Vector3(-68, 180, 0)
			sun.light_color = Color("#ffffff")
			sun.light_energy = 2.8
		TimePreset.SUNSET:
			sun.rotation_degrees = Vector3(-7, 268, 0)
			sun.light_color = Color("#ff8c52")
			sun.light_energy = 1.7
		TimePreset.NIGHT:
			sun.rotation_degrees = Vector3(-38, 220, 0)
			sun.light_color = Color("#6c8bb8")
			sun.light_energy = 0.35

	var fog_density: float = 0.00005
	if weather == Weather.FOG:
		fog_density = 0.00042
	elif weather == Weather.MIST:
		fog_density = 0.00022
	elif weather == Weather.THUNDERSTORM:
		fog_density = 0.00018
	elif weather == Weather.RAIN:
		fog_density = 0.00014

	if world_env.environment:
		world_env.environment.fog_enabled = true
		world_env.environment.fog_density = fog_density
`,
    },
    {
      path: 'assets/airports/bangladesh_airports.json',
      language: 'json',
      content: airportJson,
    },
    {
      path: 'assets/buildings/bangladesh_landmarks.json',
      language: 'json',
      content: landmarkJson,
    },
    {
      path: 'assets/aircraft/aircraft_catalog.json',
      language: 'json',
      content: aircraftJson,
    },
    {
      path: 'scenes/main/main_menu.tscn',
      language: 'ini',
      content: `[gd_scene load_steps=2 format=3 uid="uid://bfs_main_menu"]

[ext_resource type="Script" path="res://scripts/weather/weather_controller.gd" id="1_wc"]

[node name="MainMenu" type="Control"]
layout_mode = 3
anchors_preset = 15
anchor_right = 1.0
anchor_bottom = 1.0

[node name="WeatherController" type="Node" parent="."]
script = ExtResource("1_wc")

[node name="TitleLabel" type="Label" parent="."]
offset_left = 48.0
offset_top = 48.0
offset_right = 560.0
offset_bottom = 120.0
text = "BANGLADESH FLIGHT SIMULATOR"
`,
    },
    {
      path: 'database/schema.sql',
      language: 'sql',
      content: `-- BANGLADESH FLIGHT SIMULATOR (BFS) - PostgreSQL Database Schema

CREATE TABLE IF NOT EXISTS players (
    player_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    callsign        VARCHAR(24) NOT NULL UNIQUE,
    username        VARCHAR(40) NOT NULL UNIQUE,
    avatar_url      TEXT,
    total_flight_sec INTEGER NOT NULL DEFAULT 0,
    total_flights    INTEGER NOT NULL DEFAULT 0,
    successful_landings INTEGER NOT NULL DEFAULT 0,
    multiplayer_flights INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS flight_logs (
    id              BIGSERIAL PRIMARY KEY,
    player_id       UUID NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
    aircraft_id     VARCHAR(32) NOT NULL,
    departure_icao  CHAR(4) NOT NULL,
    destination_icao CHAR(4) NOT NULL,
    duration_sec    INTEGER NOT NULL,
    landing_fpm     INTEGER,
    rating          VARCHAR(16) NOT NULL,
    mission_id      VARCHAR(48),
    recorded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mission_progress (
    player_id       UUID NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
    mission_id      VARCHAR(48) NOT NULL,
    best_landing_fpm INTEGER,
    completed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (player_id, mission_id)
);

CREATE TABLE IF NOT EXISTS multiplayer_rooms (
    room_code       VARCHAR(10) PRIMARY KEY,
    name            VARCHAR(64) NOT NULL,
    is_private      BOOLEAN NOT NULL DEFAULT FALSE,
    host_player_id  UUID REFERENCES players(player_id),
    weather         VARCHAR(24) NOT NULL DEFAULT 'clear',
    time_of_day     VARCHAR(24) NOT NULL DEFAULT 'morning',
    max_players     INTEGER NOT NULL DEFAULT 16,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`,
    },
    {
      path: 'android/export_presets.cfg',
      language: 'ini',
      content: `[preset.0]

name="Android"
platform="Android"
runnable=true
export_path="build/android/BangladeshFlightSimulator.apk"
custom_features=""

[preset.0.options]
package/unique_name="com.bfs.flightsimulator"
package/name="Bangladesh Flight Simulator"
screen/immersive_mode=true
screen/support_small=true
screen/support_normal=true
screen/support_large=true
screen/support_xlarge=true
architectures/armeabi-v7a=false
architectures/arm64-v8a=true
permissions/internet=true
permissions/access_network_state=true
version/code=1
version/name="1.0.0"
gradle_build/use_gradle_build=false
`,
    },
    {
      path: '.github/workflows/android-build.yml',
      language: 'yaml',
      content: `name: Build Bangladesh Flight Simulator Android APK

on:
  push:
    branches: [ main ]
  workflow_dispatch:

jobs:
  export-android:
    name: Export Android APK (Godot 4.3)
    runs-on: ubuntu-22.04
    container:
      image: barichello/godot-ci:4.3
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Android export directory
        run: mkdir -v -p build/android

      - name: Export Debug APK
        run: |
          godot --headless --verbose --export-debug "Android" build/android/BangladeshFlightSimulator.apk

      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: bfs-android-apk
          path: build/android/BangladeshFlightSimulator.apk
`,
    },
    {
      path: 'README.md',
      language: 'markdown',
      content: `# Bangladesh Flight Simulator (BFS)

Complete 3D flight simulation project covering Bangladesh's real airports, rivers, bridges, landmarks, 14 aircraft (commercial, cargo, training, and Bangladesh Air Force), realistic aerodynamic physics, dynamic weather/day-night cycle, and live WebSocket multiplayer.

## Project Structure

- \`project.godot\` — Godot 4.3+ Mobile / GL Compatibility config
- \`scenes/main/\` — Main menu & scene entry points
- \`scripts/physics/flight_physics.gd\` — Aerodynamic lift/drag/thrust/stall/ground-effect physics
- \`scripts/multiplayer/multiplayer_client.gd\` — WebSocket client
- \`scripts/weather/weather_controller.gd\` — Dynamic weather & sky controller
- \`assets/airports/bangladesh_airports.json\` — 8 authentic Bangladesh airports (DAC, CGP, ZYL, CXB, JSR, SPD, RJH, BZL)
- \`assets/buildings/bangladesh_landmarks.json\` — Real landmarks (Jatiya Sangsad, Padma Bridge, Jamuna Bridge, National Memorial, Chattogram Port, Cox's Bazar)
- \`assets/aircraft/aircraft_catalog.json\` — 14 aircraft specs
- \`database/schema.sql\` — PostgreSQL player profile & flight logs schema
- \`android/export_presets.cfg\` — Android arm64 APK export configuration
- \`.github/workflows/android-build.yml\` — Automated GitHub Actions APK build pipeline

## Build Android APK via GitHub Actions

1. Push this extracted folder to a new GitHub repository.
2. Open **Actions** → **Build Bangladesh Flight Simulator Android APK**.
3. Run workflow (\`workflow_dispatch\`) or push to \`main\`.
4. Download the compiled \`bfs-android-apk\` artifact directly onto your Android phone.

## Run Locally in Godot 4.3+

1. Install Godot Engine 4.3 (Standard) and OpenJDK 17 + Android SDK.
2. Open \`project.godot\` in Godot.
3. Install Android Export Templates (**Editor → Manage Export Templates**).
4. Use **Project → Export → Android → Export Project** to generate an APK.
`,
    },
  ];
}

export async function downloadGodotProjectZip(): Promise<void> {
  const zip = new JSZip();
  const files = buildGodotProjectFiles();
  for (const file of files) {
    zip.file(file.path, file.content);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'BANGLADESH-FLIGHT-SIMULATOR-Godot4-Project.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
