import { useCallback, useEffect, useRef, useState } from 'react';
import { AIRPORT_BY_ICAO, AIRPORTS, DEFAULT_AIRPORT_ICAO } from './data/airports';
import { AIRCRAFT_BY_ID, DEFAULT_AIRCRAFT_ID } from './data/aircraft';
import { MISSIONS } from './data/missions';
import { FlightEngine } from './sim/flightEngine';
import { MultiplayerClient } from './utils/multiplayerClient';
import {
  loadProfile,
  loadSettings,
  recordFlightLanding,
  saveProfile,
  saveSettings,
} from './utils/profileStorage';
import {
  AppScreen,
  CameraMode,
  ChatMessage,
  FlightControlInput,
  FlightTelemetry,
  GameSettings,
  MissionDef,
  MultiplayerPlayer,
  MultiplayerRoomInfo,
  PlayerProfile,
} from './types/sim';
import { CockpitHUD } from './components/CockpitHUD';
import { MainMenu } from './components/MainMenu';
import { HangarModal } from './components/HangarModal';
import { AirportModal } from './components/AirportModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { SettingsModal } from './components/SettingsModal';
import { GodotExportModal } from './components/GodotExportModal';

const INITIAL_TELEMETRY: FlightTelemetry = {
  x: 0,
  y: 12,
  z: 0,
  lat: 23.8433,
  lon: 90.3978,
  altitudeFt: 30,
  aglFt: 0,
  airspeedKts: 0,
  groundSpeedKts: 0,
  mach: 0,
  verticalSpeedFpm: 0,
  headingDeg: 141,
  pitchDeg: 0,
  rollDeg: 0,
  throttle: 0,
  engineN1: 22,
  engineOn: true,
  fuelPct: 85,
  flaps: 0,
  gearDown: true,
  brakesOn: true,
  stallWarning: false,
  onGround: true,
  overSpeed: false,
  crashed: false,
  autopilotOn: false,
  targetAltFt: 2800,
  lowFuelWarning: false,
  terrainWarning: false,
  gearWarning: false,
  aoaDeg: 0,
  gForce: 1,
  windSpeedKts: 4,
  windDirDeg: 115,
  nearestAirportIcao: 'VGHS',
  nearestAirportDistKm: 0,
  destIcao: 'VGEG',
  destDistKm: 245,
  destBearingDeg: 142,
  flightTimeSec: 0,
  distanceFlownKm: 0,
  lastLandingFpm: null,
  lastLandingRating: null,
  lastTouchdownAirport: null,
  activeWaypointName: null,
  activeWaypointDistKm: 0,
  activeWaypointBearingDeg: 0,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FlightEngine | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const lastMpSendRef = useRef(0);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [selectedAircraftId, setSelectedAircraftId] = useState(DEFAULT_AIRCRAFT_ID);
  const [departureIcao, setDepartureIcao] = useState(DEFAULT_AIRPORT_ICAO);
  const [destinationIcao, setDestinationIcao] = useState('VGEG');
  const [activeMission, setActiveMission] = useState<MissionDef | null>(null);
  const [screen, setScreen] = useState<AppScreen>('menu');
  const [hasActiveFlight, setHasActiveFlight] = useState(false);

  const [telemetry, setTelemetry] = useState<FlightTelemetry>(INITIAL_TELEMETRY);
  const [landingResult, setLandingResult] = useState<{
    fpm: number;
    rating: string;
    airport: string | null;
    missionComplete?: boolean;
  } | null>(null);

  // Multiplayer live state
  const [mpStatus, setMpStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [mpSelfId, setMpSelfId] = useState('');
  const [mpRooms, setMpRooms] = useState<MultiplayerRoomInfo[]>([]);
  const [mpCurrentRoom, setMpCurrentRoom] = useState<MultiplayerRoomInfo | null>(null);
  const [mpPlayers, setMpPlayers] = useState<MultiplayerPlayer[]>([]);
  const [mpChat, setMpChat] = useState<ChatMessage[]>([]);
  const [mpError, setMpError] = useState<string | null>(null);
  const [isMobilePortrait, setIsMobilePortrait] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);

  useEffect(() => {
    const checkOrient = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setIsMobilePortrait(w < 680 && h > w * 1.15);
    };
    checkOrient();
    window.addEventListener('resize', checkOrient);
    window.addEventListener('orientationchange', checkOrient);
    return () => {
      window.removeEventListener('resize', checkOrient);
      window.removeEventListener('orientationchange', checkOrient);
    };
  }, []);

  // Mirror refs for engine callbacks so WebGL never tears down
  const profileRef = useRef(profile);
  const selectedAircraftRef = useRef(selectedAircraftId);
  const departureRef = useRef(departureIcao);
  const destRef = useRef(destinationIcao);
  const activeMissionRef = useRef(activeMission);
  const mpRoomRef = useRef(mpCurrentRoom);
  const mpSelfIdRef = useRef(mpSelfId);

  profileRef.current = profile;
  selectedAircraftRef.current = selectedAircraftId;
  departureRef.current = departureIcao;
  destRef.current = destinationIcao;
  activeMissionRef.current = activeMission;
  mpRoomRef.current = mpCurrentRoom;
  mpSelfIdRef.current = mpSelfId;

  // Mount Three.js Flight Engine once (safely guarded so UI always stays responsive)
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const spec = AIRCRAFT_BY_ID[selectedAircraftId] ?? AIRCRAFT_BY_ID[DEFAULT_AIRCRAFT_ID];
    let engine: FlightEngine | null = null;

    try {
      engine = new FlightEngine(mount, spec, settings, {
        onTelemetry: (t) => {
          setTelemetry(t);
          const now = performance.now();
          if (mpRoomRef.current && mpClientRef.current && now - lastMpSendRef.current > 95) {
            lastMpSendRef.current = now;
            mpClientRef.current.sendState(t, profileRef.current.callsign, selectedAircraftRef.current);
          }
        },
        onTouchdown: (fpm, rating, airportIcao) => {
          setLandingResult({ fpm, rating, airport: airportIcao });
          setProfile((prev) =>
            recordFlightLanding(prev, {
              id: `${Date.now()}`,
              timestamp: Date.now(),
              aircraftId: selectedAircraftRef.current,
              fromIcao: departureRef.current,
              toIcao: airportIcao ?? destRef.current,
              durationSec: engineRef.current?.getTelemetrySnapshot().flightTimeSec ?? 60,
              landingFpm: fpm,
              rating: rating as 'Butter' | 'Smooth' | 'Firm' | 'Hard',
              missionId: activeMissionRef.current?.id,
            })
          );
        },
        onMissionComplete: (missionId, fpm, rating) => {
          setLandingResult({ fpm, rating, airport: destRef.current, missionComplete: true });
          setProfile((prev) => {
            if (prev.completedMissionIds.includes(missionId)) return prev;
            const next = {
              ...prev,
              completedMissionIds: [...prev.completedMissionIds, missionId],
            };
            saveProfile(next);
            return next;
          });
        },
      });
      engineRef.current = engine;
      setEngineError(null);
    } catch (err) {
      console.error('FlightEngine init failed:', err);
      setEngineError('আপনার ডিভাইসে 3D WebGL চালু করা যায়নি। Chrome/WebView আপডেট করে পুনরায় চেষ্টা করুন।');
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Initialize Multiplayer WebSocket client lazily on demand
  const ensureMpClient = useCallback(() => {
    if (mpClientRef.current) {
      mpClientRef.current.connect();
      return mpClientRef.current;
    }
    const client = new MultiplayerClient({
      onStatusChange: (st) => setMpStatus(st),
      onSelfId: (id) => setMpSelfId(id),
      onRoomsList: (rooms) => setMpRooms(rooms),
      onRoomJoined: (room, players) => {
        setMpCurrentRoom(room);
        setMpPlayers(players);
        setMpError(null);
        setMpChat([]);
        engineRef.current?.setEnvironment(room.timeOfDay, room.weather);
      },
      onRoomLeft: () => {
        setMpCurrentRoom(null);
        setMpPlayers([]);
        engineRef.current?.updateMultiplayerPlayers([], mpSelfIdRef.current);
      },
      onPlayersUpdate: (players) => {
        setMpPlayers(players);
        engineRef.current?.updateMultiplayerPlayers(players, mpSelfIdRef.current);
      },
      onChatMessage: (msg) => setMpChat((prev) => [...prev.slice(-40), msg]),
      onError: (msg) => setMpError(msg),
    });
    mpClientRef.current = client;
    client.connect();
    return client;
  }, []);

  useEffect(() => {
    return () => {
      mpClientRef.current?.disconnect();
    };
  }, []);

  const updateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.setSettings(next);
  }, []);

  const handleUpdateCallsign = useCallback((callsign: string) => {
    setProfile((prev) => {
      const next = { ...prev, callsign };
      saveProfile(next);
      return next;
    });
  }, []);

  const handleSelectAircraft = useCallback((id: string) => {
    engineRef.current?.playUiClick();
    setSelectedAircraftId(id);
    engineRef.current?.setAircraft(id);
  }, []);

  const launchFlight = useCallback(
    (opts?: {
      aircraftId?: string;
      depIcao?: string;
      destIcao?: string;
      mission?: MissionDef | null;
    }) => {
      const acId = opts?.aircraftId ?? selectedAircraftId;
      const dep = opts?.depIcao ?? departureIcao;
      const dest = opts?.destIcao ?? destinationIcao;
      const mission = opts?.mission !== undefined ? opts.mission : activeMission;

      setSelectedAircraftId(acId);
      setDepartureIcao(dep);
      setDestinationIcao(dest);
      setActiveMission(mission ?? null);
      setLandingResult(null);
      setHasActiveFlight(true);
      setScreen('flying');
      engineRef.current?.startFlight(acId, dep, dest, mission ?? null);
    },
    [selectedAircraftId, departureIcao, destinationIcao, activeMission]
  );

  const handleContinueOrStart = useCallback(() => {
    engineRef.current?.playUiClick();
    if (hasActiveFlight) {
      setScreen('flying');
      engineRef.current?.setMenuMode(false);
    } else {
      launchFlight({ mission: null });
    }
  }, [hasActiveFlight, launchFlight]);

  const handleNavigate = useCallback(
    (target: AppScreen) => {
      engineRef.current?.playUiClick();
      if (target === 'multiplayer') {
        ensureMpClient();
      }
      if (target === 'menu') {
        engineRef.current?.setMenuMode(true);
      }
      setScreen(target);
    },
    [ensureMpClient]
  );

  const handleReturnToMenu = useCallback(() => {
    engineRef.current?.playUiClick();
    engineRef.current?.setMenuMode(true);
    setScreen('menu');
  }, []);

  const selectedAircraft = AIRCRAFT_BY_ID[selectedAircraftId] ?? AIRCRAFT_BY_ID[DEFAULT_AIRCRAFT_ID];
  const departureAirport = AIRPORT_BY_ICAO[departureIcao] ?? AIRPORTS[0];
  const destinationAirport = AIRPORT_BY_ICAO[destinationIcao] ?? AIRPORTS[1];

  const isOverlayOpen = screen !== 'flying' && screen !== 'menu';

  const missionBanner = activeMission
    ? `${activeMission.title}${telemetry.activeWaypointName ? ` · Next: ${telemetry.activeWaypointName}` : ''}`
    : null;

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{
        background: 'linear-gradient(180deg, #1b3a5c 0%, #3d6b8e 48%, #2b4a3e 100%)',
      }}
    >
      {/* Permanent isolated WebGL 3D Canvas Container */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0 h-full w-full" />

      {engineError && (
        <div
          className="fixed bottom-3 right-3 z-50 max-w-xs rounded border border-amber-500/60 px-3 py-2 text-xs text-amber-100"
          style={{ backgroundColor: 'rgba(11, 17, 23, 0.94)' }}
        >
          {engineError}
        </div>
      )}

      {/* Main Menu Overlay (over live 3D rotating showcase) */}
      {screen === 'menu' && (
        <MainMenu
          selectedAircraft={selectedAircraft}
          departureAirport={departureAirport}
          destinationAirport={destinationAirport}
          profile={profile}
          hasActiveFlight={hasActiveFlight}
          onStartFlight={handleContinueOrStart}
          onStartTraining={() => {
            const training = MISSIONS.find((m) => m.id === 'training_takeoff') ?? null;
            if (training) {
              launchFlight({
                aircraftId: training.recommendedAircraftId,
                depIcao: training.departureIcao,
                destIcao: training.destinationIcao,
                mission: training,
              });
            }
          }}
          onNavigate={handleNavigate}
        />
      )}

      {/* Active Flight HUD */}
      {screen === 'flying' && (
        <CockpitHUD
          telemetry={telemetry}
          spec={selectedAircraft}
          settings={settings}
          multiplayerPlayers={mpPlayers}
          selfPlayerId={mpSelfId}
          activeRoomName={mpCurrentRoom?.name ?? null}
          missionBanner={missionBanner}
          landingResult={landingResult}
          onDismissLanding={() => setLandingResult(null)}
          onRestartFlight={() => launchFlight()}
          onReturnMenu={handleReturnToMenu}
          onOpenSettings={() => handleNavigate('settings')}
          onOpenMap={() => handleNavigate('airports')}
          onOpenMultiplayer={() => handleNavigate('multiplayer')}
          onToggleGear={() => engineRef.current?.toggleGear()}
          onCycleFlaps={() => engineRef.current?.cycleFlaps()}
          onToggleBrakes={() => engineRef.current?.toggleBrakes()}
          onToggleEngine={() => engineRef.current?.toggleEngine()}
          onToggleAutopilot={() => engineRef.current?.toggleAutopilot()}
          onSetThrottle={(v) => engineRef.current?.setThrottle(v)}
          onSetCameraMode={(m: CameraMode) => {
            engineRef.current?.setCameraMode(m);
            updateSettings({ ...settings, cameraMode: m });
          }}
          onTouchInput={(input: FlightControlInput) => engineRef.current?.setTouchControls(input)}
          onToggleHud={() => updateSettings({ ...settings, showHud: !settings.showHud })}
        />
      )}

      {/* Hangar Drawer (left-docked so live 3D aircraft remains visible on the right!) */}
      {screen === 'aircraft' && (
        <HangarModal
          selectedId={selectedAircraftId}
          onSelect={(spec) => handleSelectAircraft(spec.id)}
          onConfirmFly={() => launchFlight()}
          onClose={() => setScreen(hasActiveFlight ? 'menu' : 'menu')}
        />
      )}

      {/* Airports & Missions Modals */}
      {(screen === 'airports' || screen === 'missions') && (
        <AirportModal
          mode={screen}
          departureIcao={departureIcao}
          destinationIcao={destinationIcao}
          profile={profile}
          onSelectDeparture={(icao) => setDepartureIcao(icao)}
          onSelectDestination={(icao) => {
            setDestinationIcao(icao);
            engineRef.current?.setDestination(icao);
          }}
          onLaunchFreeFlight={() => launchFlight({ mission: null })}
          onLaunchMission={(m) =>
            launchFlight({
              aircraftId: m.recommendedAircraftId,
              depIcao: m.departureIcao,
              destIcao: m.destinationIcao,
              mission: m,
            })
          }
          onJumpToLocation={(lat, lon, altFt, headingDeg) => {
            setLandingResult(null);
            setHasActiveFlight(true);
            setActiveMission(null);
            setScreen('flying');
            engineRef.current?.jumpToLocation(lat, lon, altFt, headingDeg, true);
          }}
          onClose={() => setScreen(hasActiveFlight ? 'flying' : 'menu')}
        />
      )}

      {/* Real WebSocket Multiplayer Lobby */}
      {screen === 'multiplayer' && (
        <MultiplayerModal
          status={mpStatus}
          rooms={mpRooms}
          currentRoom={mpCurrentRoom}
          players={mpPlayers}
          selfId={mpSelfId}
          callsign={profile.callsign}
          aircraftId={selectedAircraftId}
          weather={settings.weather}
          timeOfDay={settings.timeOfDay}
          chatMessages={mpChat}
          errorMsg={mpError}
          onRefresh={() => mpClientRef.current?.refreshRooms()}
          onCreateRoom={(name, isPrivate) => {
            mpClientRef.current?.createRoom({
              name,
              isPrivate,
              callsign: profile.callsign,
              aircraftId: selectedAircraftId,
              weather: settings.weather,
              timeOfDay: settings.timeOfDay,
            });
          }}
          onJoinRoom={(roomId) => {
            mpClientRef.current?.joinRoom(roomId, profile.callsign, selectedAircraftId);
          }}
          onLeaveRoom={() => mpClientRef.current?.leaveRoom()}
          onSendChat={(text) => mpClientRef.current?.sendChat(text)}
          onEnterFlight={() => {
            if (mpCurrentRoom) {
              updateSettings({
                ...settings,
                weather: mpCurrentRoom.weather,
                timeOfDay: mpCurrentRoom.timeOfDay,
              });
            }
            launchFlight({ mission: null });
          }}
          onClose={() => setScreen(hasActiveFlight ? 'flying' : 'menu')}
        />
      )}

      {/* Settings / Profile / About */}
      {(screen === 'settings' || screen === 'profile' || screen === 'about') && (
        <SettingsModal
          initialTab={screen === 'profile' ? 'profile' : screen === 'about' ? 'about' : 'environment'}
          settings={settings}
          profile={profile}
          onUpdateSettings={updateSettings}
          onUpdateCallsign={handleUpdateCallsign}
          onClose={() => setScreen(hasActiveFlight ? 'flying' : 'menu')}
        />
      )}

      {/* Godot 4.x & Android APK Project Export */}
      {screen === 'godot_export' && (
        <GodotExportModal onClose={() => setScreen(hasActiveFlight ? 'flying' : 'menu')} />
      )}

      {/* Keep engine paused when modal is open during flight */}
      <PauseSync engineRef={engineRef} paused={hasActiveFlight && isOverlayOpen} />

      {/* Mobile Portrait Rotate-to-Landscape Prompt */}
      {isMobilePortrait && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 text-center text-white"
          style={{ backgroundColor: 'rgba(8, 13, 18, 0.96)' }}
        >
          <div className="mb-4 flex h-16 w-24 items-center justify-center rounded-lg border-2 border-emerald-400">
            <span className="font-mono-num text-xs font-semibold text-emerald-300">16:9</span>
          </div>
          <h2 className="font-display text-3xl font-bold tracking-tight">Rotate Phone to Landscape</h2>
          <p className="mt-2 max-w-xs text-sm text-slate-300">
            Bangladesh Flight Simulator runs best in wide landscape orientation for full cockpit instruments and touch controls.
          </p>
          <button
            onClick={() => {
              const el = document.documentElement;
              if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
              try {
                (window.screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape')?.catch(() => {});
              } catch {
                // Ignore unsupported browsers
              }
            }}
            className="mt-5 rounded bg-[#0a7a58] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#129970]"
          >
            Enter Fullscreen Landscape
          </button>
          <button
            onClick={() => setIsMobilePortrait(false)}
            className="mt-3 text-xs text-slate-400 underline"
          >
            Continue anyway
          </button>
        </div>
      )}
    </div>
  );
}

function PauseSync({
  engineRef,
  paused,
}: {
  engineRef: React.MutableRefObject<FlightEngine | null>;
  paused: boolean;
}) {
  useEffect(() => {
    engineRef.current?.setPaused(paused);
  }, [engineRef, paused]);
  return null;
}
