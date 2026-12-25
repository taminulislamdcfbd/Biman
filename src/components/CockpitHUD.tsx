import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Map as MapIcon,
  Maximize2,
  Menu,
  Power,
  RotateCcw,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { AIRPORTS, BANGLADESH_BORDER, LANDMARKS, RIVERS } from '../data/airports';
import {
  AircraftSpec,
  CameraMode,
  FlightControlInput,
  FlightTelemetry,
  GameSettings,
  MultiplayerPlayer,
} from '../types/sim';

interface CockpitHUDProps {
  telemetry: FlightTelemetry;
  spec: AircraftSpec;
  settings: GameSettings;
  multiplayerPlayers: MultiplayerPlayer[];
  selfPlayerId: string;
  activeRoomName: string | null;
  missionBanner: string | null;
  landingResult: { fpm: number; rating: string; airport: string | null; missionComplete?: boolean } | null;
  onDismissLanding: () => void;
  onRestartFlight: () => void;
  onReturnMenu: () => void;
  onOpenSettings: () => void;
  onOpenMap: () => void;
  onOpenMultiplayer: () => void;
  onToggleGear: () => void;
  onCycleFlaps: () => void;
  onToggleBrakes: () => void;
  onToggleEngine: () => void;
  onToggleAutopilot: () => void;
  onSetThrottle: (v: number) => void;
  onSetCameraMode: (m: CameraMode) => void;
  onTouchInput: (input: FlightControlInput) => void;
  onToggleHud: () => void;
}

const CAMERA_ORDER: CameraMode[] = ['chase', 'cockpit', 'cabin', 'wing', 'orbit', 'tower'];
const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  cockpit: 'Cockpit',
  cabin: 'Window',
  wing: 'Wing',
  orbit: 'Orbit',
  tower: 'Tower',
};

function latLonToMini(lat: number, lon: number): { x: number; y: number } {
  const x = ((lon - 87.8) / (92.9 - 87.8)) * 120;
  const y = ((26.8 - lat) / (26.8 - 20.6)) * 140;
  return { x, y };
}

const BORDER_PATH = BANGLADESH_BORDER.map(([la, lo], i) => {
  const p = latLonToMini(la, lo);
  return `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
}).join(' ') + ' Z';

export const CockpitHUD: React.FC<CockpitHUDProps> = ({
  telemetry: t,
  spec,
  settings,
  multiplayerPlayers,
  selfPlayerId,
  activeRoomName,
  missionBanner,
  landingResult,
  onDismissLanding,
  onRestartFlight,
  onReturnMenu,
  onOpenSettings,
  onOpenMap,
  onOpenMultiplayer,
  onToggleGear,
  onCycleFlaps,
  onToggleBrakes,
  onToggleEngine,
  onToggleAutopilot,
  onSetThrottle,
  onSetCameraMode,
  onTouchInput,
  onToggleHud,
}) => {
  const [dockOpen, setDockOpen] = useState(true);
  const [joyVec, setJoyVec] = useState({ x: 0, y: 0 });
  const [rudderVal, setRudderVal] = useState(0);
  const joyRef = useRef<HTMLDivElement | null>(null);
  const draggingJoy = useRef(false);

  const pushTouch = (jx: number, jy: number, rudder: number, thr: number, brk: boolean) => {
    onTouchInput({
      roll: jx,
      pitch: jy, // dragging down pulls stick back -> pitch up
      yaw: rudder,
      throttle: thr,
      brakes: brk,
    });
  };

  const handleJoyPointer = (clientX: number, clientY: number) => {
    if (!joyRef.current) return;
    const rect = joyRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const scale = dist > maxR ? maxR / dist : 1;
    const nx = (dx * scale) / maxR;
    const ny = (dy * scale) / maxR;
    setJoyVec({ x: nx, y: ny });
    pushTouch(nx, ny, rudderVal, t.throttle, t.brakesOn);
  };

  useEffect(() => {
    const onUp = () => {
      if (!draggingJoy.current) return;
      draggingJoy.current = false;
      setJoyVec({ x: 0, y: 0 });
      onTouchInput({
        roll: 0,
        pitch: 0,
        yaw: rudderVal,
        throttle: t.throttle,
        brakes: t.brakesOn,
      });
    };
    const onMove = (e: PointerEvent) => {
      if (!draggingJoy.current) return;
      handleJoyPointer(e.clientX, e.clientY);
    };
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointermove', onMove);
    return () => {
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointermove', onMove);
    };
  });

  const cycleCamera = () => {
    const next = CAMERA_ORDER[(CAMERA_ORDER.indexOf(settings.cameraMode) + 1) % CAMERA_ORDER.length];
    onSetCameraMode(next);
  };

  const isMetric = settings.units === 'metric';
  const speedDisplay = isMetric ? Math.round(t.airspeedKts * 1.852) : Math.round(t.airspeedKts);
  const speedUnit = isMetric ? 'KM/H' : 'KTS';
  const altDisplay = isMetric ? Math.round(t.altitudeFt * 0.3048) : Math.round(t.altitudeFt);
  const altUnit = isMetric ? 'M' : 'FT';
  const vsiDisplay = Math.round(t.verticalSpeedFpm);
  const destDistDisplay = isMetric ? `${t.destDistKm.toFixed(1)} km` : `${(t.destDistKm * 0.54).toFixed(1)} NM`;
  const hdg = Math.round(t.headingDeg) % 360;
  const selfMini = latLonToMini(t.lat, t.lon);
  const destAp = AIRPORTS.find((a) => a.icao === t.destIcao);
  const destMini = destAp ? latLonToMini(destAp.lat, destAp.lon) : null;
  let routeArrowEnd: { x: number; y: number } | null = null;
  if (destMini) {
    const dx = destMini.x - selfMini.x;
    const dy = destMini.y - selfMini.y;
    const len = Math.hypot(dx, dy);
    if (len > 7) {
      routeArrowEnd = {
        x: destMini.x - (dx / len) * 5,
        y: destMini.y - (dy / len) * 5,
      };
    }
  }
  const pitchOffset = Math.max(-36, Math.min(36, t.pitchDeg * 1.3));
  const ratingBn = (r: string | null) => {
    if (r === 'Butter') return 'অসাধারণ মসৃণ (Butter)';
    if (r === 'Smooth') return 'মসৃণ অবতরণ (Smooth)';
    if (r === 'Firm') return 'স্বাভাবিক (Firm)';
    if (r === 'Hard') return 'শক্ত অবতরণ (Hard)';
    return r ?? 'মসৃণ';
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Subtle Top Bar: Flight strip + actions (clean solid matte backing, zero backdrop-blur) */}
      <div className="flex items-start justify-between gap-3">
        {/* Left: Compact Aircraft & Flight Strip */}
        <div
          className="pointer-events-auto flex items-center gap-3 rounded border border-slate-400/20 px-3 py-1.5"
          style={{ backgroundColor: 'rgba(11, 17, 23, 0.86)' }}
        >
          <button
            onClick={onReturnMenu}
            className="flex h-8 w-8 items-center justify-center rounded text-slate-300 hover:bg-slate-700/60 hover:text-white"
            title="Main Menu"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="leading-tight">
            <div className="font-display text-sm font-semibold tracking-wide text-slate-100 whitespace-nowrap">
              {spec.shortName}
            </div>
            <div className="font-mono-num text-[11px] text-slate-400 whitespace-nowrap">
              {t.nearestAirportIcao} · HDG {String(hdg).padStart(3, '0')}°
            </div>
          </div>
          <div className="hidden sm:block h-6 w-px bg-slate-500/25" />
          <div className="hidden sm:flex items-center gap-3 text-[11px] font-mono-num text-slate-300 whitespace-nowrap">
            <span>
              DEST <strong className="text-emerald-400">{t.destIcao}</strong> {destDistDisplay}
            </span>
            <span>BRG {String(Math.round(t.destBearingDeg)).padStart(3, '0')}°</span>
            {t.activeWaypointName && (
              <span className="text-amber-300">
                WPT {t.activeWaypointName} ({t.activeWaypointDistKm.toFixed(0)} km)
              </span>
            )}
          </div>
        </div>

        {/* Center: Mission, Autopilot & Bengali Warning / Risk Notices */}
        <div className="flex flex-col items-center gap-1.5">
          {missionBanner && (
            <div
              className="rounded border border-emerald-500/40 px-3 py-1 text-xs text-emerald-200 whitespace-nowrap"
              style={{ backgroundColor: 'rgba(9, 28, 22, 0.9)' }}
            >
              {missionBanner}
            </div>
          )}
          {t.autopilotOn && !t.crashed && (
            <div
              className="rounded border border-emerald-400/70 px-3 py-1 text-xs font-semibold text-emerald-100 whitespace-nowrap"
              style={{ backgroundColor: 'rgba(8, 62, 46, 0.92)' }}
            >
              অটোপাইলট চালু · {t.destIcao} গন্তব্যে নির্দেশনা চলছে (উচ্চতা {Math.round(t.targetAltFt)} ft)
            </div>
          )}
          {t.stallWarning && !t.crashed && (
            <div
              className="rounded border border-red-500/80 px-3 py-1 text-xs sm:text-sm font-bold text-red-100 whitespace-nowrap"
              style={{ backgroundColor: 'rgba(130, 18, 26, 0.94)' }}
            >
              স্টল সতর্কতা · নাক নিচে নামান ও গতি বাড়ান
            </div>
          )}
          {t.terrainWarning && !t.crashed && (
            <div
              className="rounded border border-red-500/80 px-3 py-1 text-xs sm:text-sm font-bold text-red-100 whitespace-nowrap"
              style={{ backgroundColor: 'rgba(130, 18, 26, 0.94)' }}
            >
              খুব নিচু উচ্চতা · দ্রুত উপরে উঠুন
            </div>
          )}
          {t.gearWarning && !t.crashed && (
            <div
              className="rounded border border-amber-500/80 px-3 py-1 text-xs font-semibold text-amber-100 whitespace-nowrap"
              style={{ backgroundColor: 'rgba(120, 62, 10, 0.94)' }}
            >
              সতর্কতা · ল্যান্ডিং গিয়ার নামানো হয়নি (G চাপুন)
            </div>
          )}
          {t.overSpeed && !t.crashed && (
            <div
              className="rounded border border-amber-500/70 px-3 py-1 text-xs font-semibold text-amber-100 whitespace-nowrap"
              style={{ backgroundColor: 'rgba(110, 68, 12, 0.92)' }}
            >
              অতিরিক্ত গতি · থ্রটল কমান
            </div>
          )}
          {t.lowFuelWarning && !t.crashed && (
            <div
              className="rounded border border-rose-500/70 px-3 py-1 text-xs font-semibold text-rose-100 whitespace-nowrap"
              style={{ backgroundColor: 'rgba(108, 20, 38, 0.92)' }}
            >
              সতর্কতা · জ্বালানি কমে গেছে ({Math.round(t.fuelPct)}%)
            </div>
          )}
        </div>

        {/* Right: Quick Action Icons */}
        <div
          className="pointer-events-auto flex items-center gap-1 rounded border border-slate-400/20 p-1"
          style={{ backgroundColor: 'rgba(11, 17, 23, 0.86)' }}
        >
          {activeRoomName && (
            <button
              onClick={onOpenMultiplayer}
              className="flex h-8 items-center gap-1.5 rounded px-2 text-xs text-emerald-300 hover:bg-slate-700/60 whitespace-nowrap"
              title="Multiplayer Lobby"
            >
              <Users className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{multiplayerPlayers.length}</span>
            </button>
          )}
          <button
            onClick={onOpenMap}
            className="flex h-8 items-center gap-1 rounded px-2 text-xs text-slate-200 hover:bg-slate-700/60 whitespace-nowrap"
            title="Open Bangladesh Map"
          >
            <MapIcon className="h-3.5 w-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Map</span>
          </button>
          <button
            onClick={cycleCamera}
            className="flex h-8 items-center gap-1 rounded px-2 text-xs text-slate-200 hover:bg-slate-700/60 whitespace-nowrap"
            title="Switch Camera (C)"
          >
            <Camera className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{CAMERA_LABELS[settings.cameraMode]}</span>
          </button>
          <button
            onClick={() => {
              const el = document.documentElement;
              if (!document.fullscreenElement && el.requestFullscreen) {
                el.requestFullscreen().catch(() => {});
                try {
                  (window.screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape')?.catch(() => {});
                } catch {
                  // Ignore
                }
              } else if (document.fullscreenElement) {
                document.exitFullscreen().catch(() => {});
              }
            }}
            className="hidden sm:flex h-8 w-8 items-center justify-center rounded text-slate-300 hover:bg-slate-700/60 hover:text-white"
            title="Fullscreen Landscape"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onOpenSettings}
            className="flex h-8 w-8 items-center justify-center rounded text-slate-300 hover:bg-slate-700/60 hover:text-white"
            title="Settings"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <button
            onClick={onToggleHud}
            className="flex h-8 px-2 items-center justify-center rounded text-xs text-slate-300 hover:bg-slate-700/60 hover:text-white"
            title="Toggle Instruments"
          >
            {settings.showHud ? 'HUD' : 'Zen'}
          </button>
        </div>
      </div>

      {/* Middle layer: Minimap Radar (top-right corner) & Mobile Joystick flanks */}
      <div className="flex flex-1 items-center justify-between py-2">
        {/* Left touch joystick when enabled */}
        <div className="flex items-end self-end pb-1">
          {settings.showTouchControls && (
            <div className="pointer-events-auto flex flex-col items-center gap-2">
              <div
                ref={joyRef}
                onPointerDown={(e) => {
                  draggingJoy.current = true;
                  handleJoyPointer(e.clientX, e.clientY);
                }}
                className="relative flex h-32 w-32 touch-none items-center justify-center rounded-full border border-slate-400/30"
                style={{ backgroundColor: 'rgba(11, 17, 23, 0.72)' }}
              >
                <div className="h-20 w-20 rounded-full border border-dashed border-slate-500/35" />
                <div
                  className="absolute h-12 w-12 rounded-full border border-emerald-300/70 shadow-lg"
                  style={{
                    backgroundColor: 'rgba(10, 122, 88, 0.78)',
                    transform: `translate(${joyVec.x * 42}px, ${joyVec.y * 42}px)`,
                  }}
                />
              </div>
              <div className="flex gap-1.5">
                <button
                  onPointerDown={() => {
                    setRudderVal(-1);
                    pushTouch(joyVec.x, joyVec.y, -1, t.throttle, t.brakesOn);
                  }}
                  onPointerUp={() => {
                    setRudderVal(0);
                    pushTouch(joyVec.x, joyVec.y, 0, t.throttle, t.brakesOn);
                  }}
                  className="rounded border border-slate-400/25 px-3 py-1.5 text-xs text-slate-200 active:bg-emerald-700"
                  style={{ backgroundColor: 'rgba(11, 17, 23, 0.85)' }}
                >
                  L Rud
                </button>
                <button
                  onPointerDown={() => {
                    setRudderVal(1);
                    pushTouch(joyVec.x, joyVec.y, 1, t.throttle, t.brakesOn);
                  }}
                  onPointerUp={() => {
                    setRudderVal(0);
                    pushTouch(joyVec.x, joyVec.y, 0, t.throttle, t.brakesOn);
                  }}
                  className="rounded border border-slate-400/25 px-3 py-1.5 text-xs text-slate-200 active:bg-emerald-700"
                  style={{ backgroundColor: 'rgba(11, 17, 23, 0.85)' }}
                >
                  R Rud
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right column: Compact Bangladesh Minimap + Touch Throttle */}
        <div className="flex flex-col items-end justify-between self-stretch py-1">
          {settings.showHud && settings.showMinimap && (
            <div
              className="pointer-events-auto rounded border border-slate-400/20 p-1.5"
              style={{ backgroundColor: 'rgba(11, 17, 23, 0.82)' }}
            >
              <svg width="108" height="124" viewBox="0 0 120 140" className="block">
                <defs>
                  <marker
                    id="miniRouteArrow"
                    viewBox="0 0 10 10"
                    refX="7"
                    refY="5"
                    markerWidth="5"
                    markerHeight="5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b" />
                  </marker>
                </defs>
                <rect x="0" y="0" width="120" height="140" fill="#0d1822" rx="2" />
                <path d={BORDER_PATH} fill="#183329" stroke="#3b6e56" strokeWidth="1" />
                {RIVERS.slice(0, 3).map((r) => (
                  <path
                    key={r.name}
                    d={r.points
                      .map(([la, lo], i) => {
                        const p = latLonToMini(la, lo);
                        return `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                      })
                      .join(' ')}
                    fill="none"
                    stroke="#2a6880"
                    strokeWidth="1.2"
                  />
                ))}
                {/* Directional Route Line from player to destination */}
                {routeArrowEnd && (
                  <line
                    x1={selfMini.x}
                    y1={selfMini.y}
                    x2={routeArrowEnd.x}
                    y2={routeArrowEnd.y}
                    stroke="#f59e0b"
                    strokeWidth="1.6"
                    strokeDasharray="3.5 2.5"
                    markerEnd="url(#miniRouteArrow)"
                  />
                )}
                {/* Landmarks */}
                {LANDMARKS.slice(0, 6).map((lm) => {
                  const p = latLonToMini(lm.lat, lm.lon);
                  return <circle key={lm.id} cx={p.x} cy={p.y} r="1.3" fill="#e59a28" opacity="0.8" />;
                })}
                {/* Airports */}
                {AIRPORTS.map((ap) => {
                  const p = latLonToMini(ap.lat, ap.lon);
                  const isDest = ap.icao === t.destIcao;
                  return (
                    <g key={ap.icao}>
                      {isDest && (
                        <circle cx={p.x} cy={p.y} r="5.2" fill="none" stroke="#f43f5e" strokeWidth="1" opacity="0.85" />
                      )}
                      <circle cx={p.x} cy={p.y} r={isDest ? 2.6 : 1.7} fill={isDest ? '#f43f5e' : '#e2e8f0'} />
                      {(ap.iata === 'DAC' || ap.iata === 'CGP' || ap.iata === 'CXB' || ap.iata === 'ZYL' || isDest) && (
                        <text x={p.x + 3} y={p.y + 2} fill="#cbd5e1" fontSize="6" fontFamily="monospace">
                          {ap.iata}
                        </text>
                      )}
                    </g>
                  );
                })}
                {/* Multiplayer pilots */}
                {multiplayerPlayers.map((mp) => {
                  if (mp.id === selfPlayerId) return null;
                  const lat = 23.8433 - mp.z / 12800;
                  const lon = 90.3978 + mp.x / (12800 * Math.cos((23.8433 * Math.PI) / 180));
                  const p = latLonToMini(lat, lon);
                  return <circle key={mp.id} cx={p.x} cy={p.y} r="2.2" fill="#38bdf8" />;
                })}
                {/* Player arrow */}
                <g transform={`translate(${selfMini.x}, ${selfMini.y}) rotate(${t.headingDeg})`}>
                  <polygon points="0,-5 3.5,4 0,2 -3.5,4" fill="#34d399" />
                </g>
              </svg>
              <div className="mt-1 flex items-center justify-between text-[9px] font-mono-num text-slate-300">
                <span className="text-amber-300">গন্তব্য {t.destIcao}</span>
                <span>{destDistDisplay}</span>
              </div>
              <div className="flex items-center justify-between text-[9px] font-mono-num text-slate-400">
                <span>WIND {Math.round(t.windSpeedKts)}KT</span>
                <span>BRG {String(Math.round(t.destBearingDeg)).padStart(3, '0')}°</span>
              </div>
            </div>
          )}

          {settings.showTouchControls && (
            <div
              className="pointer-events-auto flex flex-col items-center gap-1 rounded border border-slate-400/25 px-2.5 py-2"
              style={{ backgroundColor: 'rgba(11, 17, 23, 0.82)' }}
            >
              <span className="font-mono-num text-[10px] text-slate-300">THR {Math.round(t.throttle * 100)}%</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(t.throttle * 100)}
                onChange={(e) => {
                  const val = Number(e.target.value) / 100;
                  onSetThrottle(val);
                  pushTouch(joyVec.x, joyVec.y, rudderVal, val, t.brakesOn);
                }}
                className="bfs-slider w-24"
              />
            </div>
          )}
        </div>
      </div>

      {/* Bottom Consolidated Flight Instrument Dock (Collapsible for Zen View) */}
      {settings.showHud && (
        <div className="flex flex-col items-center">
          <button
            onClick={() => setDockOpen((v) => !v)}
            className="pointer-events-auto mb-1 flex items-center gap-1 rounded-t border border-b-0 border-slate-400/20 px-3 py-0.5 text-[11px] text-slate-300 hover:text-white"
            style={{ backgroundColor: 'rgba(11, 17, 23, 0.86)' }}
          >
            {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            <span>{dockOpen ? 'Hide Instruments' : 'Show Instruments'}</span>
          </button>

          {dockOpen && (
            <div
              className="pointer-events-auto flex w-full max-w-[920px] flex-wrap items-center justify-between gap-3 rounded border border-slate-400/20 px-3.5 py-2"
              style={{ backgroundColor: 'rgba(11, 17, 23, 0.9)' }}
            >
              {/* Primary Flight Instruments */}
              <div className="flex items-center gap-3 sm:gap-4">
                {/* Artificial Horizon / Attitude Indicator */}
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border border-slate-400/40 bg-[#0d1926]">
                  <svg viewBox="-30 -30 60 60" className="h-full w-full">
                    <g transform={`rotate(${-t.rollDeg}) translate(0, ${pitchOffset})`}>
                      <rect x="-60" y="-70" width="120" height="70" fill="#245c8a" />
                      <rect x="-60" y="0" width="120" height="70" fill="#5b4628" />
                      <line x1="-50" y1="0" x2="50" y2="0" stroke="#ffffff" strokeWidth="1.2" />
                      <line x1="-10" y1="-10" x2="10" y2="-10" stroke="#e2e8f0" strokeWidth="0.8" />
                      <line x1="-10" y1="10" x2="10" y2="10" stroke="#e2e8f0" strokeWidth="0.8" />
                    </g>
                    <path d="M-12,0 L-4,0 L0,3 L4,0 L12,0" fill="none" stroke="#f59e0b" strokeWidth="1.8" />
                  </svg>
                </div>

                {/* Numeric Readouts (Tabular Monospace) */}
                <div className="grid grid-cols-4 gap-x-4 gap-y-0.5 font-mono-num">
                  <div>
                    <div className="text-[9px] text-slate-400">IAS</div>
                    <div className="text-sm font-semibold text-white">
                      {speedDisplay} <span className="text-[10px] font-normal text-slate-400">{speedUnit}</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] text-slate-400">ALT</div>
                    <div className="text-sm font-semibold text-white">
                      {altDisplay} <span className="text-[10px] font-normal text-slate-400">{altUnit}</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] text-slate-400">VSI</div>
                    <div className={`text-sm font-semibold ${vsiDisplay < -600 ? 'text-amber-400' : 'text-white'}`}>
                      {vsiDisplay > 0 ? '+' : ''}
                      {vsiDisplay}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] text-slate-400">HDG</div>
                    <div className="flex items-center gap-1 text-sm font-semibold text-white">
                      <Compass className="h-3 w-3 text-emerald-400" />
                      {String(hdg).padStart(3, '0')}°
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] text-slate-400">N1</div>
                    <div className="text-xs text-emerald-300">{Math.round(t.engineN1)}%</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-slate-400">FUEL</div>
                    <div className={`text-xs ${t.fuelPct < 15 ? 'text-red-400' : 'text-slate-200'}`}>
                      {Math.round(t.fuelPct)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] text-slate-400">AGL</div>
                    <div className="text-xs text-slate-200">{Math.round(t.aglFt)} ft</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-slate-400">G-LOAD</div>
                    <div className="text-xs text-slate-200">{t.gForce.toFixed(1)}G</div>
                  </div>
                </div>
              </div>

              {/* Throttle Slider (Desktop) */}
              <div className="hidden md:flex items-center gap-2">
                <span className="font-mono-num text-[10px] text-slate-400">THR</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(t.throttle * 100)}
                  onChange={(e) => onSetThrottle(Number(e.target.value) / 100)}
                  className="bfs-slider w-24"
                />
                <span className="w-8 font-mono-num text-[11px] text-slate-200">{Math.round(t.throttle * 100)}%</span>
              </div>

              {/* Functional System Toggle Buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={onToggleAutopilot}
                  className={`rounded border px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap ${
                    t.autopilotOn
                      ? 'border-emerald-400 bg-emerald-700/80 text-white'
                      : 'border-slate-500/35 bg-slate-800/70 text-slate-200 hover:bg-slate-700/70'
                  }`}
                  title="অটোপাইলট চালু/বন্ধ (P)"
                >
                  {t.autopilotOn ? 'AP চালু' : 'AP বন্ধ'}
                </button>
                <button
                  onClick={onToggleGear}
                  className={`rounded border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap ${
                    t.gearDown
                      ? 'border-emerald-500/60 bg-emerald-900/50 text-emerald-200'
                      : 'border-slate-500/35 bg-slate-800/70 text-slate-300'
                  }`}
                >
                  Gear {t.gearDown ? 'DN' : 'UP'}
                </button>
                <button
                  onClick={onCycleFlaps}
                  className={`rounded border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap ${
                    t.flaps > 0
                      ? 'border-amber-500/60 bg-amber-900/40 text-amber-200'
                      : 'border-slate-500/35 bg-slate-800/70 text-slate-300'
                  }`}
                >
                  Flaps {t.flaps}/3
                </button>
                <button
                  onClick={onToggleBrakes}
                  className={`rounded border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap ${
                    t.brakesOn
                      ? 'border-red-500/60 bg-red-900/50 text-red-200'
                      : 'border-slate-500/35 bg-slate-800/70 text-slate-300'
                  }`}
                >
                  Brake
                </button>
                <button
                  onClick={onToggleEngine}
                  className={`flex items-center gap-1 rounded border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap ${
                    t.engineOn
                      ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300'
                      : 'border-slate-500/40 bg-slate-900/70 text-slate-400'
                  }`}
                  title="Start / Shutdown Engine (E)"
                >
                  <Power className="h-3 w-3" />
                  <span>{t.engineOn ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  onClick={onRestartFlight}
                  className="flex h-7 w-7 items-center justify-center rounded border border-slate-500/35 bg-slate-800/70 text-slate-300 hover:text-white"
                  title="রানওয়েতে রিসেট"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Subtle keyboard hint line */}
          {!settings.showTouchControls && dockOpen && (
            <div className="mt-1 hidden sm:block text-[10px] text-slate-400/80">
              W/S Pitch · A/D Roll · Q/X Rudder · Shift/Ctrl Throttle · P অটোপাইলট · G Gear · F Flaps · B Brake · C Camera · E Engine
            </div>
          )}
        </div>
      )}

      {/* Touchdown / Crash Evaluation Overlay */}
      {(landingResult || t.crashed) && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
          <div
            className="w-full max-w-md rounded border border-slate-400/30 p-6 text-slate-100 shadow-2xl"
            style={{ backgroundColor: 'rgba(11, 17, 23, 0.96)' }}
          >
            <div className="text-xs text-slate-400">
              {landingResult?.airport ?? t.nearestAirportIcao} · ফ্লাইট সময় {Math.round(t.flightTimeSec)} সেকেন্ড
            </div>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight">
              {t.crashed
                ? 'হার্ড ইমপ্যাক্ট / ক্র্যাশ সতর্কতা'
                : landingResult?.missionComplete
                ? 'মিশন সম্পন্ন হয়েছে!'
                : 'সফল অবতরণ'}
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              {t.crashed
                ? 'ল্যান্ডিং গিয়ার বন্ধ ছিল অথবা নামার গতি নিরাপদ সীমার চেয়ে বেশি ছিল।'
                : `অবতরণের গতি: ${landingResult?.fpm ?? t.lastLandingFpm ?? 0} fpm · মান: ${ratingBn(landingResult?.rating ?? t.lastLandingRating)}.`}
            </p>
            <div className="mt-6 flex gap-3">
              <button
                onClick={onRestartFlight}
                className="flex-1 rounded bg-[#0a7a58] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#129970]"
              >
                আবার উড়ুন
              </button>
              {!t.crashed && (
                <button
                  onClick={onDismissLanding}
                  className="rounded border border-slate-500/40 px-4 py-2.5 text-sm text-slate-200 hover:bg-slate-800"
                >
                  চালিয়ে যান
                </button>
              )}
              <button
                onClick={onReturnMenu}
                className="rounded border border-slate-500/40 px-4 py-2.5 text-sm text-slate-200 hover:bg-slate-800"
              >
                মেনু
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
