import React, { useRef, useState } from 'react';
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

const BORDER_PATH =
  BANGLADESH_BORDER.map(([la, lo], i) => {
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
  const joyPointerId = useRef<number | null>(null);
  const thrRef = useRef<HTMLDivElement | null>(null);
  const thrPointerId = useRef<number | null>(null);
  const latestStateRef = useRef({ jx: 0, jy: 0, rudder: 0, thr: t.throttle, brk: t.brakesOn });

  latestStateRef.current.thr = t.throttle;
  latestStateRef.current.brk = t.brakesOn;

  const emitTouch = (jx: number, jy: number, rudder: number, thr: number, brk: boolean) => {
    latestStateRef.current = { jx, jy, rudder, thr, brk };
    onTouchInput({
      roll: jx,
      pitch: jy, // dragging down pulls stick back -> pitch up
      yaw: rudder,
      throttle: thr,
      brakes: brk,
    });
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    if (!joyRef.current) return;
    const rect = joyRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = Math.max(18, rect.width * 0.4);
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const scale = dist > maxR ? maxR / dist : 1;
    const nx = (dx * scale) / maxR;
    const ny = (dy * scale) / maxR;
    setJoyVec({ x: nx, y: ny });
    emitTouch(nx, ny, latestStateRef.current.rudder, latestStateRef.current.thr, latestStateRef.current.brk);
  };

  const releaseJoystick = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (e && joyPointerId.current !== null && e.pointerId !== joyPointerId.current) return;
    if (joyPointerId.current === null) return;
    joyPointerId.current = null;
    setJoyVec({ x: 0, y: 0 });
    emitTouch(0, 0, latestStateRef.current.rudder, latestStateRef.current.thr, latestStateRef.current.brk);
  };

  const updateThrottleFromPointer = (clientY: number) => {
    if (!thrRef.current) return;
    const rect = thrRef.current.getBoundingClientRect();
    const pad = 10;
    const usable = Math.max(1, rect.height - pad * 2);
    const ratio = 1 - (clientY - rect.top - pad) / usable;
    const clamped = Math.max(0, Math.min(1, ratio));
    onSetThrottle(clamped);
    emitTouch(latestStateRef.current.jx, latestStateRef.current.jy, latestStateRef.current.rudder, clamped, latestStateRef.current.brk);
  };

  const releaseThrottle = (e: React.PointerEvent<HTMLDivElement>) => {
    if (thrPointerId.current !== null && e.pointerId !== thrPointerId.current) return;
    thrPointerId.current = null;
  };

  const setRudder = (val: number) => {
    setRudderVal(val);
    emitTouch(latestStateRef.current.jx, latestStateRef.current.jy, val, latestStateRef.current.thr, latestStateRef.current.brk);
  };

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
  const thrPct = Math.round(t.throttle * 100);

  const ratingBn = (r: string | null) => {
    if (r === 'Butter') return 'অসাধারণ মসৃণ (Butter)';
    if (r === 'Smooth') return 'মসৃণ অবতরণ (Smooth)';
    if (r === 'Firm') return 'স্বাভাবিক (Firm)';
    if (r === 'Hard') return 'শক্ত অবতরণ (Hard)';
    return r ?? 'মসৃণ';
  };

  // Single highest-priority Bengali warning so the sky stays clean and top controls never clip
  const activeAlert: { text: string; tone: 'red' | 'amber' | 'rose' } | null = t.crashed
    ? null
    : t.stallWarning
    ? { text: 'স্টল সতর্কতা · নাক নিচে নামান ও গতি বাড়ান', tone: 'red' }
    : t.terrainWarning
    ? { text: 'খুব নিচু উচ্চতা · দ্রুত উপরে উঠুন', tone: 'red' }
    : t.gearWarning
    ? { text: 'সতর্কতা · ল্যান্ডিং গিয়ার নামানো হয়নি', tone: 'amber' }
    : t.overSpeed
    ? { text: 'অতিরিক্ত গতি · থ্রটল কমান', tone: 'amber' }
    : t.lowFuelWarning
    ? { text: `জ্বালানি কম (${Math.round(t.fuelPct)}%)`, tone: 'rose' }
    : null;

  const isTouch = settings.showTouchControls;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none">
      {/* 1. Top Bar: Locked strictly to screen edges so alerts can NEVER push buttons off-screen */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2"
        style={{
          paddingTop: 'max(6px, env(safe-area-inset-top))',
          paddingLeft: 'max(10px, env(safe-area-inset-left))',
          paddingRight: 'max(10px, env(safe-area-inset-right))',
        }}
      >
        {/* Left: Compact Aircraft & Route Strip */}
        <div
          className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-lg border border-slate-400/20 px-2 py-1"
          style={{ backgroundColor: 'rgba(11, 17, 23, 0.86)' }}
        >
          <button
            type="button"
            onClick={onReturnMenu}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-200 hover:bg-slate-700/60 active:scale-95"
            title="Main Menu"
            aria-label="Main Menu"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="font-display text-sm font-semibold tracking-wide text-slate-100">
                {spec.shortName}
              </span>
              <span className="text-[10px] font-mono-num text-emerald-400">
                {t.destIcao} {destDistDisplay}
              </span>
            </div>
            <div className="font-mono-num text-[10px] text-slate-400 whitespace-nowrap">
              {t.nearestAirportIcao} · HDG {String(hdg).padStart(3, '0')}° · BRG {String(Math.round(t.destBearingDeg)).padStart(3, '0')}°
            </div>
          </div>
          {t.activeWaypointName && (
            <>
              <div className="hidden lg:block h-5 w-px bg-slate-500/25" />
              <div className="hidden lg:block text-[11px] font-mono-num text-amber-300 whitespace-nowrap">
                WPT {t.activeWaypointName} ({t.activeWaypointDistKm.toFixed(0)} km)
              </div>
            </>
          )}
        </div>

        {/* Right: Quick Action Controls (always fully visible) */}
        <div
          className="pointer-events-auto flex shrink-0 items-center gap-0.5 rounded-lg border border-slate-400/20 p-1"
          style={{ backgroundColor: 'rgba(11, 17, 23, 0.86)' }}
        >
          {activeRoomName && (
            <button
              type="button"
              onClick={onOpenMultiplayer}
              className="flex h-8 items-center gap-1 rounded-md px-2 text-xs text-emerald-300 hover:bg-slate-700/60 active:scale-95 whitespace-nowrap"
              title="Multiplayer Lobby"
            >
              <Users className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{multiplayerPlayers.length}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenMap}
            className="flex h-8 items-center gap-1 rounded-md px-2 text-xs text-slate-100 hover:bg-slate-700/60 active:scale-95 whitespace-nowrap"
            title="Open Bangladesh Map"
          >
            <MapIcon className="h-3.5 w-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Map</span>
          </button>
          <button
            type="button"
            onClick={cycleCamera}
            className="flex h-8 items-center gap-1 rounded-md px-2 text-xs text-slate-100 hover:bg-slate-700/60 active:scale-95 whitespace-nowrap"
            title="Switch Camera (C)"
          >
            <Camera className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{CAMERA_LABELS[settings.cameraMode]}</span>
          </button>
          <button
            type="button"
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
            className="hidden sm:flex h-8 w-8 items-center justify-center rounded-md text-slate-200 hover:bg-slate-700/60 active:scale-95"
            title="Fullscreen Landscape"
            aria-label="Fullscreen Landscape"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-200 hover:bg-slate-700/60 active:scale-95"
            title="Settings"
            aria-label="Settings"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleHud}
            className="flex h-8 items-center justify-center rounded-md px-2 text-[11px] font-medium text-slate-200 hover:bg-slate-700/60 active:scale-95 whitespace-nowrap"
            title="Toggle Instruments"
          >
            {settings.showHud ? 'HUD' : 'Zen'}
          </button>
        </div>
      </div>

      {/* 2. Floating Bengali Alerts / Autopilot / Mission Banner (strictly BELOW the top bar) */}
      {(activeAlert || (t.autopilotOn && !t.crashed) || missionBanner) && (
        <div
          className="pointer-events-none fixed left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1"
          style={{
            top: 'max(50px, calc(env(safe-area-inset-top) + 46px))',
            maxWidth: 'min(520px, calc(100vw - 230px))',
          }}
        >
          {activeAlert && (
            <div
              className={`rounded-md border px-2.5 py-1 text-center text-[11px] sm:text-xs font-bold leading-tight shadow-lg ${
                activeAlert.tone === 'red'
                  ? 'border-red-400/80 text-red-50'
                  : activeAlert.tone === 'amber'
                  ? 'border-amber-400/80 text-amber-50'
                  : 'border-rose-400/80 text-rose-50'
              }`}
              style={{
                backgroundColor:
                  activeAlert.tone === 'red'
                    ? 'rgba(136, 19, 28, 0.94)'
                    : activeAlert.tone === 'amber'
                    ? 'rgba(122, 64, 10, 0.94)'
                    : 'rgba(112, 22, 42, 0.94)',
              }}
            >
              {activeAlert.text}
            </div>
          )}
          {t.autopilotOn && !t.crashed && (
            <div
              className="rounded-md border border-emerald-400/70 px-2.5 py-0.5 text-center text-[10px] sm:text-xs font-semibold text-emerald-100 leading-tight"
              style={{ backgroundColor: 'rgba(8, 62, 46, 0.9)' }}
            >
              অটোপাইলট চালু · {t.destIcao} ({Math.round(t.targetAltFt)} ft)
            </div>
          )}
          {missionBanner && !activeAlert && (
            <div
              className="rounded-md border border-emerald-500/40 px-2.5 py-0.5 text-center text-[10px] sm:text-xs text-emerald-200 leading-tight"
              style={{ backgroundColor: 'rgba(9, 28, 22, 0.88)' }}
            >
              {missionBanner}
            </div>
          )}
        </div>
      )}

      {/* 3. Top-Right Compact Bangladesh Route Minimap (tappable to open full map) */}
      {settings.showHud && settings.showMinimap && (
        <button
          type="button"
          onClick={onOpenMap}
          className="pointer-events-auto fixed z-20 rounded-lg border border-slate-400/25 p-1 text-left transition-transform active:scale-95"
          style={{
            top: 'max(50px, calc(env(safe-area-inset-top) + 46px))',
            right: 'max(10px, env(safe-area-inset-right))',
            backgroundColor: 'rgba(11, 17, 23, 0.84)',
          }}
          title="মানচিত্র বড় করতে ট্যাপ করুন"
        >
          <svg viewBox="0 0 120 140" className="block h-[92px] w-[78px] sm:h-[104px] sm:w-[88px] lg:h-[126px] lg:w-[108px]">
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
            <rect x="0" y="0" width="120" height="140" fill="#0d1822" rx="3" />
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
            {routeArrowEnd && (
              <line
                x1={selfMini.x}
                y1={selfMini.y}
                x2={routeArrowEnd.x}
                y2={routeArrowEnd.y}
                stroke="#f59e0b"
                strokeWidth="1.8"
                strokeDasharray="3.5 2.5"
                markerEnd="url(#miniRouteArrow)"
              />
            )}
            {LANDMARKS.slice(0, 6).map((lm) => {
              const p = latLonToMini(lm.lat, lm.lon);
              return <circle key={lm.id} cx={p.x} cy={p.y} r="1.3" fill="#e59a28" opacity="0.8" />;
            })}
            {AIRPORTS.map((ap) => {
              const p = latLonToMini(ap.lat, ap.lon);
              const isDest = ap.icao === t.destIcao;
              return (
                <g key={ap.icao}>
                  {isDest && (
                    <circle cx={p.x} cy={p.y} r="5.5" fill="none" stroke="#f43f5e" strokeWidth="1.1" opacity="0.9" />
                  )}
                  <circle cx={p.x} cy={p.y} r={isDest ? 2.6 : 1.7} fill={isDest ? '#f43f5e' : '#e2e8f0'} />
                  {(ap.iata === 'DAC' || ap.iata === 'CGP' || ap.iata === 'CXB' || ap.iata === 'ZYL' || isDest) && (
                    <text x={p.x + 3} y={p.y + 2} fill="#cbd5e1" fontSize="6.5" fontFamily="monospace">
                      {ap.iata}
                    </text>
                  )}
                </g>
              );
            })}
            {multiplayerPlayers.map((mp) => {
              if (mp.id === selfPlayerId) return null;
              const lat = 23.8433 - mp.z / 12800;
              const lon = 90.3978 + mp.x / (12800 * Math.cos((23.8433 * Math.PI) / 180));
              const p = latLonToMini(lat, lon);
              return <circle key={mp.id} cx={p.x} cy={p.y} r="2.2" fill="#38bdf8" />;
            })}
            <g transform={`translate(${selfMini.x}, ${selfMini.y}) rotate(${t.headingDeg})`}>
              <polygon points="0,-5 3.5,4 0,2 -3.5,4" fill="#34d399" />
            </g>
          </svg>
          <div className="mt-0.5 flex items-center justify-between text-[8px] sm:text-[9px] font-mono-num text-slate-300">
            <span className="text-amber-300">{t.destIcao}</span>
            <span>{Math.round(t.windSpeedKts)}KT</span>
          </div>
        </button>
      )}

      {/* 4. Left Thumb Zone: Multi-touch Steering Joystick + Rudder */}
      {isTouch && (
        <div
          className="pointer-events-auto fixed z-20 flex flex-col items-center gap-1.5"
          style={{
            bottom: 'max(8px, env(safe-area-inset-bottom))',
            left: 'max(10px, env(safe-area-inset-left))',
          }}
        >
          <div
            ref={joyRef}
            onPointerDown={(e) => {
              if (joyPointerId.current !== null) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              joyPointerId.current = e.pointerId;
              updateJoystick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (e.pointerId !== joyPointerId.current) return;
              updateJoystick(e.clientX, e.clientY);
            }}
            onPointerUp={releaseJoystick}
            onPointerCancel={releaseJoystick}
            className="relative flex h-24 w-24 sm:h-28 sm:w-28 touch-none items-center justify-center rounded-full border border-slate-300/30"
            style={{ backgroundColor: 'rgba(11, 17, 23, 0.72)' }}
          >
            <div className="pointer-events-none absolute h-px w-full bg-slate-400/15" />
            <div className="pointer-events-none absolute h-full w-px bg-slate-400/15" />
            <div className="pointer-events-none h-14 w-14 sm:h-16 sm:w-16 rounded-full border border-dashed border-slate-400/35" />
            <div
              className="pointer-events-none absolute h-10 w-10 sm:h-11 sm:w-11 rounded-full border border-emerald-200/80 shadow-lg"
              style={{
                backgroundColor: 'rgba(10, 122, 88, 0.85)',
                transform: `translate(${joyVec.x * 28}px, ${joyVec.y * 28}px)`,
              }}
            />
          </div>
          <div className="flex w-24 sm:w-28 gap-1">
            <button
              type="button"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setRudder(-1);
              }}
              onPointerUp={() => setRudder(0)}
              onPointerCancel={() => setRudder(0)}
              className={`flex-1 touch-none rounded-md border py-1.5 text-[10px] font-semibold ${
                rudderVal === -1
                  ? 'border-emerald-400 bg-emerald-700 text-white'
                  : 'border-slate-400/25 text-slate-200'
              }`}
              style={{ backgroundColor: rudderVal === -1 ? undefined : 'rgba(11, 17, 23, 0.84)' }}
            >
              L Rud
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setRudder(1);
              }}
              onPointerUp={() => setRudder(0)}
              onPointerCancel={() => setRudder(0)}
              className={`flex-1 touch-none rounded-md border py-1.5 text-[10px] font-semibold ${
                rudderVal === 1
                  ? 'border-emerald-400 bg-emerald-700 text-white'
                  : 'border-slate-400/25 text-slate-200'
              }`}
              style={{ backgroundColor: rudderVal === 1 ? undefined : 'rgba(11, 17, 23, 0.84)' }}
            >
              R Rud
            </button>
          </div>
        </div>
      )}

      {/* 5. Right Thumb Zone: 2×2 Quick Flight Buttons + Vertical Thrust Lever */}
      {isTouch && (
        <div
          className="pointer-events-auto fixed z-20 flex items-end gap-2"
          style={{
            bottom: 'max(8px, env(safe-area-inset-bottom))',
            right: 'max(10px, env(safe-area-inset-right))',
          }}
        >
          {/* Quick-reach thumb actions right next to throttle */}
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={onToggleAutopilot}
              className={`flex h-9 w-[48px] sm:w-[54px] items-center justify-center rounded-md border text-[10px] font-bold active:scale-95 whitespace-nowrap ${
                t.autopilotOn
                  ? 'border-emerald-300 bg-emerald-700/90 text-white'
                  : 'border-slate-400/30 text-slate-100'
              }`}
              style={{ backgroundColor: t.autopilotOn ? undefined : 'rgba(11, 17, 23, 0.84)' }}
            >
              {t.autopilotOn ? 'AP ON' : 'AP'}
            </button>
            <button
              type="button"
              onClick={onToggleGear}
              className={`flex h-9 w-[48px] sm:w-[54px] items-center justify-center rounded-md border text-[10px] font-semibold active:scale-95 whitespace-nowrap ${
                t.gearDown
                  ? 'border-emerald-400/70 bg-emerald-900/75 text-emerald-100'
                  : 'border-slate-400/30 text-slate-200'
              }`}
              style={{ backgroundColor: t.gearDown ? undefined : 'rgba(11, 17, 23, 0.84)' }}
            >
              G {t.gearDown ? 'DN' : 'UP'}
            </button>
            <button
              type="button"
              onClick={onCycleFlaps}
              className={`flex h-9 w-[48px] sm:w-[54px] items-center justify-center rounded-md border text-[10px] font-semibold active:scale-95 whitespace-nowrap ${
                t.flaps > 0
                  ? 'border-amber-400/70 bg-amber-900/65 text-amber-100'
                  : 'border-slate-400/30 text-slate-200'
              }`}
              style={{ backgroundColor: t.flaps > 0 ? undefined : 'rgba(11, 17, 23, 0.84)' }}
            >
              FL {t.flaps}/3
            </button>
            <button
              type="button"
              onClick={onToggleBrakes}
              className={`flex h-9 w-[48px] sm:w-[54px] items-center justify-center rounded-md border text-[10px] font-semibold active:scale-95 whitespace-nowrap ${
                t.brakesOn
                  ? 'border-red-400/80 bg-red-900/75 text-red-100'
                  : 'border-slate-400/30 text-slate-200'
              }`}
              style={{ backgroundColor: t.brakesOn ? undefined : 'rgba(11, 17, 23, 0.84)' }}
            >
              Brake
            </button>
          </div>

          {/* Vertical Aircraft Thrust Lever (slide up/down with right thumb) */}
          <div
            className="flex flex-col items-center gap-1 rounded-lg border border-slate-400/25 px-1.5 py-1.5"
            style={{ backgroundColor: 'rgba(11, 17, 23, 0.84)' }}
          >
            <span className="font-mono-num text-[9px] font-semibold text-emerald-300">
              {thrPct}%
            </span>
            <div
              ref={thrRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                thrPointerId.current = e.pointerId;
                updateThrottleFromPointer(e.clientY);
              }}
              onPointerMove={(e) => {
                if (e.pointerId !== thrPointerId.current) return;
                updateThrottleFromPointer(e.clientY);
              }}
              onPointerUp={releaseThrottle}
              onPointerCancel={releaseThrottle}
              className="relative flex h-[96px] sm:h-[108px] w-9 touch-none justify-center rounded-md bg-slate-900/90 border border-slate-500/25"
            >
              {/* Detent ticks */}
              <div className="pointer-events-none absolute inset-x-1.5 top-[25%] h-px bg-slate-500/30" />
              <div className="pointer-events-none absolute inset-x-1.5 top-[50%] h-px bg-slate-500/30" />
              <div className="pointer-events-none absolute inset-x-1.5 top-[75%] h-px bg-slate-500/30" />
              {/* Active fill */}
              <div
                className="pointer-events-none absolute inset-x-1 bottom-1 rounded-sm bg-emerald-600/45"
                style={{ height: `calc((100% - 8px) * ${Math.max(0, Math.min(1, t.throttle)).toFixed(4)})` }}
              />
              {/* Lever handle */}
              <div
                className="pointer-events-none absolute inset-x-0.5 h-5 rounded border border-emerald-200/90 bg-emerald-500 shadow"
                style={{
                  bottom: `calc((100% - 22px) * ${Math.max(0, Math.min(1, t.throttle)).toFixed(4)} + 1px)`,
                }}
              />
            </div>
            <span className="font-mono-num text-[9px] text-slate-400">THR</span>
          </div>
        </div>
      )}

      {/* 6. Bottom-Center Instrument Dock (fits cleanly between left & right thumbs on mobile, full strip on desktop) */}
      {settings.showHud && (
        <div
          className="pointer-events-none fixed left-1/2 z-20 flex -translate-x-1/2 flex-col items-center"
          style={{
            bottom: 'max(8px, env(safe-area-inset-bottom))',
            maxWidth: isTouch ? 'calc(100vw - 310px)' : 'min(940px, calc(100vw - 24px))',
          }}
        >
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="pointer-events-auto mb-0.5 flex items-center gap-1 rounded-t-md border border-b-0 border-slate-400/20 px-2.5 py-0.5 text-[10px] text-slate-300 hover:text-white active:scale-95 whitespace-nowrap"
            style={{ backgroundColor: 'rgba(11, 17, 23, 0.86)' }}
          >
            {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            <span>{dockOpen ? 'Hide' : 'Instruments'}</span>
          </button>

          {dockOpen && (
            <div
              className="pointer-events-auto flex items-center gap-2.5 sm:gap-3 rounded-lg border border-slate-400/25 px-2.5 py-1.5"
              style={{ backgroundColor: 'rgba(11, 17, 23, 0.9)' }}
            >
              {/* Artificial Horizon */}
              <div className="relative h-9 w-9 sm:h-11 sm:w-11 lg:h-12 lg:w-12 shrink-0 overflow-hidden rounded-full border border-slate-400/40 bg-[#0d1926]">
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

              {/* Primary Readouts — single crisp row on phones, 2 rows with extras on wide screens */}
              <div className="flex items-center gap-2.5 sm:gap-3.5 font-mono-num">
                <div className="leading-tight">
                  <div className="text-[8px] text-slate-400">IAS</div>
                  <div className="text-xs sm:text-sm font-semibold text-white whitespace-nowrap">
                    {speedDisplay}
                    <span className="hidden sm:inline text-[9px] font-normal text-slate-400"> {speedUnit}</span>
                  </div>
                </div>
                <div className="leading-tight">
                  <div className="text-[8px] text-slate-400">ALT</div>
                  <div className="text-xs sm:text-sm font-semibold text-white whitespace-nowrap">
                    {altDisplay}
                    <span className="hidden sm:inline text-[9px] font-normal text-slate-400"> {altUnit}</span>
                  </div>
                </div>
                <div className="leading-tight">
                  <div className="text-[8px] text-slate-400">VSI</div>
                  <div className={`text-xs sm:text-sm font-semibold whitespace-nowrap ${vsiDisplay < -600 ? 'text-amber-400' : 'text-white'}`}>
                    {vsiDisplay > 0 ? '+' : ''}
                    {vsiDisplay}
                  </div>
                </div>
                <div className="hidden min-[740px]:block leading-tight">
                  <div className="text-[8px] text-slate-400">HDG</div>
                  <div className="flex items-center gap-0.5 text-xs sm:text-sm font-semibold text-white whitespace-nowrap">
                    <Compass className="h-3 w-3 text-emerald-400" />
                    {String(hdg).padStart(3, '0')}°
                  </div>
                </div>
                <div className="hidden xl:block leading-tight">
                  <div className="text-[8px] text-slate-400">N1</div>
                  <div className="text-xs font-semibold text-emerald-300">{Math.round(t.engineN1)}%</div>
                </div>
                <div className="hidden xl:block leading-tight">
                  <div className="text-[8px] text-slate-400">FUEL</div>
                  <div className={`text-xs font-semibold ${t.fuelPct < 15 ? 'text-red-400' : 'text-slate-200'}`}>
                    {Math.round(t.fuelPct)}%
                  </div>
                </div>
                <div className="hidden xl:block leading-tight">
                  <div className="text-[8px] text-slate-400">AGL</div>
                  <div className="text-xs font-semibold text-slate-200">{Math.round(t.aglFt)}ft</div>
                </div>
              </div>

              {/* Desktop inline Throttle & System Buttons (when touch controls are off) */}
              {!isTouch && (
                <>
                  <div className="hidden lg:flex items-center gap-2 border-l border-slate-500/25 pl-3">
                    <span className="font-mono-num text-[10px] text-slate-400">THR</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={thrPct}
                      onChange={(e) => onSetThrottle(Number(e.target.value) / 100)}
                      className="bfs-slider w-24"
                    />
                    <span className="w-8 font-mono-num text-[11px] text-slate-200">{thrPct}%</span>
                  </div>
                  <div className="flex items-center gap-1 border-l border-slate-500/25 pl-2">
                    <button
                      type="button"
                      onClick={onToggleAutopilot}
                      className={`rounded-md border px-2 py-1 text-[10px] font-semibold whitespace-nowrap ${
                        t.autopilotOn
                          ? 'border-emerald-400 bg-emerald-700/85 text-white'
                          : 'border-slate-500/35 bg-slate-800/70 text-slate-200 hover:bg-slate-700/70'
                      }`}
                    >
                      {t.autopilotOn ? 'AP চালু' : 'AP বন্ধ'}
                    </button>
                    <button
                      type="button"
                      onClick={onToggleGear}
                      className={`rounded-md border px-2 py-1 text-[10px] font-medium whitespace-nowrap ${
                        t.gearDown
                          ? 'border-emerald-500/60 bg-emerald-900/50 text-emerald-200'
                          : 'border-slate-500/35 bg-slate-800/70 text-slate-300'
                      }`}
                    >
                      Gear {t.gearDown ? 'DN' : 'UP'}
                    </button>
                    <button
                      type="button"
                      onClick={onCycleFlaps}
                      className={`rounded-md border px-2 py-1 text-[10px] font-medium whitespace-nowrap ${
                        t.flaps > 0
                          ? 'border-amber-500/60 bg-amber-900/40 text-amber-200'
                          : 'border-slate-500/35 bg-slate-800/70 text-slate-300'
                      }`}
                    >
                      Flaps {t.flaps}/3
                    </button>
                    <button
                      type="button"
                      onClick={onToggleBrakes}
                      className={`rounded-md border px-2 py-1 text-[10px] font-medium whitespace-nowrap ${
                        t.brakesOn
                          ? 'border-red-500/60 bg-red-900/50 text-red-200'
                          : 'border-slate-500/35 bg-slate-800/70 text-slate-300'
                      }`}
                    >
                      Brake
                    </button>
                  </div>
                </>
              )}

              {/* Compact Engine & Reset Icons (always accessible inside dock) */}
              <div className="flex items-center gap-1 border-l border-slate-500/25 pl-2">
                <button
                  type="button"
                  onClick={onToggleEngine}
                  className={`flex h-7 items-center gap-1 rounded-md border px-1.5 text-[10px] font-medium active:scale-95 whitespace-nowrap ${
                    t.engineOn
                      ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300'
                      : 'border-slate-500/40 bg-slate-900/70 text-slate-400'
                  }`}
                  title="Start / Shutdown Engine (E)"
                >
                  <Power className="h-3 w-3" />
                  <span className="hidden sm:inline">{t.engineOn ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={onRestartFlight}
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-500/35 bg-slate-800/70 text-slate-300 hover:text-white active:scale-95"
                  title="রানওয়েতে রিসেট"
                  aria-label="রানওয়েতে রিসেট"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {!isTouch && dockOpen && (
            <div className="mt-1 hidden lg:block text-[10px] text-slate-400/80 whitespace-nowrap">
              W/S Pitch · A/D Roll · Q/X Rudder · Shift/Ctrl Throttle · P অটোপাইলট · G Gear · F Flaps · B Brake · C Camera · E Engine
            </div>
          )}
        </div>
      )}

      {/* 7. Touchdown / Crash Evaluation Overlay */}
      {(landingResult || t.crashed) && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4">
          <div
            className="w-full max-w-md rounded-xl border border-slate-400/30 p-5 text-slate-100 shadow-2xl"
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
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={onRestartFlight}
                className="flex-1 rounded-lg bg-[#0a7a58] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#129970] active:scale-[0.98]"
              >
                আবার উড়ুন
              </button>
              {!t.crashed && (
                <button
                  type="button"
                  onClick={onDismissLanding}
                  className="rounded-lg border border-slate-500/40 px-4 py-2.5 text-sm text-slate-200 hover:bg-slate-800 active:scale-[0.98]"
                >
                  চালিয়ে যান
                </button>
              )}
              <button
                type="button"
                onClick={onReturnMenu}
                className="rounded-lg border border-slate-500/40 px-4 py-2.5 text-sm text-slate-200 hover:bg-slate-800 active:scale-[0.98]"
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
