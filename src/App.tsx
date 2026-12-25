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
  const [isLoadingEngine, setIsLoadingEngine] = useState(false);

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
  const settingsRef = useRef(settings);
  const profileRef = useRef(profile);
  const selectedAircraftRef = useRef(selectedAircraftId);
  const departureRef = useRef(departureIcao);
  const destRef = useRef(destinationIcao);
  const activeMissionRef = useRef(activeMission);
  const mpRoomRef = useRef(mpCurrentRoom);
  const mpSelfIdRef = useRef(mpSelfId);

  settingsRef.current = settings;
  profileRef.current = profile;
  selectedAircraftRef.current = selectedAircraftId;
  departureRef.current = departureIcao;
  destRef.current = destinationIcao;
  activeMissionRef.current = activeMission;
  mpRoomRef.current = mpCurrentRoom;
  mpSelfIdRef.current = mpSelfId;

  // Lazy-mount Three.js Flight Engine ONLY when starting a flight (keeps Main Menu 100% instant & crash-free on Android!)
  const ensureEngine = useCallback((aircraftIdOverride?: string): FlightEngine | null => {
    if (engineRef.current) return engineRef.current;
    const mount = canvasMountRef.current;
    if (!mount) return null;
    const spec =
      AIRCRAFT_BY_ID[aircraftIdOverride ?? selectedAircraftRef.current] ??
      AIRCRAFT_BY_ID[DEFAULT_AIRCRAFT_ID];
    try {
      const engine = new FlightEngine(mount, spec, settingsRef.current, {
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
      return engine;
    } catch (err) {
      console.error('FlightEngine init failed:', err);
      setEngineError('আপনার ফোনের 3D গ্রাফিক্স চালু হতে পারেনি। Play Store থেকে Chrome / WebView আপডেট করে আবার চেষ্টা করুন।');
      return null;
    }
  }, []);

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
      mpClientRef.current?.disconnect();
    };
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

      const startNow = () => {
        const engine = ensureEngine(acId);
        if (engine) {
          engine.startFlight(acId, dep, dest, mission ?? null);
          engine.setPaused(false);
          setHasActiveFlight(true);
          setScreen('flying');
        } else {
          setScreen('menu');
        }
        setIsLoadingEngine(false);
      };

      if (engineRef.current) {
        startNow();
      } else {
        setIsLoadingEngine(true);
        // Yield a frame so Bengali loading banner paints smoothly before heavy 3D world build
        window.setTimeout(startNow, 60);
      }
    },
    [selectedAircraftId, departureIcao, destinationIcao, activeMission, ensureEngine]
  );

  const handleContinueOrStart = useCallback(() => {
    engineRef.current?.playUiClick();
    if (hasActiveFlight && engineRef.current) {
      setScreen('flying');
      engineRef.current.setMenuMode(false);
      engineRef.current.setPaused(false);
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
        engineRef.current?.setPaused(true);
      }
      setScreen(target);
    },
    [ensureMpClient]
  );

  const handleReturnToMenu = useCallback(() => {
    engineRef.current?.playUiClick();
    engineRef.current?.setMenuMode(true);
    engineRef.current?.setPaused(true);
    setScreen('menu');
  }, []);

  const selectedAircraft = AIRCRAFT_BY_ID[selectedAircraftId] ?? AIRCRAFT_BY_ID[DEFAULT_AIRCRAFT_ID];
  const departureAirport = AIRPORT_BY_ICAO[departureIcao] ?? AIRPORTS[0];
  const destinationAirport = AIRPORT_BY_ICAO[destinationIcao] ?? AIRPORTS[1];

  const isOverlayOpen = screen !== 'flying';
  const missionBanner = activeMission
    ? `${activeMission.title}${telemetry.activeWaypointName ? ` · Next: ${telemetry.activeWaypointName}` : ''}`
    : null;

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{
        background: 'linear-gradient(180deg, #0c1f33 0%, #173a52 48%, #13312d 100%)',
      }}
    >
      {/* Permanent isolated WebGL 3D Canvas Container (lazy-mounted on first flight!) */}
      <div
        ref={canvasMountRef}
        className={`fixed inset-0 z-0 h-full w-full ${screen === 'flying' ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      />

      {engineError && (
        <div
          className="fixed bottom-3 right-3 z-50 flex max-w-xs items-center gap-2 rounded-lg border border-amber-500/60 px-3 py-2 text-xs text-amber-100"
          style={{ backgroundColor: 'rgba(11, 17, 23, 0.96)' }}
        >
          <span>{engineError}</span>
          <button
            type="button"
            onClick={() => setEngineError(null)}
            className="shrink-0 rounded border border-amber-400/50 px-2 py-0.5 text-[10px] font-semibold"
          >
            ঠিক আছে
          </button>
        </div>
      )}

      {/* Smooth Loading Screen while lazy-building 3D Bangladesh World */}
      {isLoadingEngine && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 text-center text-white"
          style={{ background: 'linear-gradient(180deg, #0c1f33 0%, #15374a 55%, #0e2420 100%)' }}
        >
          <div className="mb-3 h-10 w-10 rounded-full border-2 border-emerald-400/30 border-t-emerald-400 animate-spin" />
          <div className="font-display text-2xl font-bold tracking-wide">{selectedAircraft.name}</div>
          <div className="mt-1 text-xs text-emerald-200">
            রানওয়ে, শহর ও আকাশ তৈরি হচ্ছে…
          </div>
          <div className="mt-1 font-mono-num text-[11px] text-slate-400">
            {departureAirport.icao} → {destinationAirport.icao}
          </div>
        </div>
      )}

      {/* Main Menu Overlay (instant zero-WebGL start!) */}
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

      {/* Hangar Drawer */}
      {screen === 'aircraft' && (
        <HangarModal
          selectedId={selectedAircraftId}
          onSelect={(spec) => handleSelectAircraft(spec.id)}
          onConfirmFly={() => launchFlight()}
          onClose={() => setScreen(hasActiveFlight ? 'flying' : 'menu')}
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
            setActiveMission(null);
            const jumpNow = () => {
              const engine = ensureEngine();
              if (engine) {
                engine.jumpToLocation(lat, lon, altFt, headingDeg, true);
                engine.setPaused(false);
                setHasActiveFlight(true);
                setScreen('flying');
              }
              setIsLoadingEngine(false);
            };
            if (engineRef.current) {
              jumpNow();
            } else {
              setIsLoadingEngine(true);
              window.setTimeout(jumpNow, 60);
            }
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

      {/* Keep engine paused whenever not actively flying (saves battery & prevents Android WebView kills!) */}
      <PauseSync engineRef={engineRef} paused={isOverlayOpen} />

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
            type="button"
            onClick={() => {
              const el = document.documentElement;
              if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
              try {
                (window.screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape')?.catch(() => {});
              } catch {
                // Ignore unsupported browsers
              }
            }}
            className="mt-5 rounded-lg bg-[#0a7a58] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#129970]"
          >
            Enter Fullscreen Landscape
          </button>
          <button
            type="button"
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
