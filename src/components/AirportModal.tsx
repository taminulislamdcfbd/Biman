import React from 'react';
import { CheckCircle2, Play, X } from 'lucide-react';
import { AIRPORTS, BANGLADESH_BORDER, LANDMARKS, RIVERS } from '../data/airports';
import { MISSIONS } from '../data/missions';
import { haversineKm } from '../sim/coords';
import { AirportData, MissionDef, PlayerProfile } from '../types/sim';

interface AirportModalProps {
  mode: 'airports' | 'missions';
  departureIcao: string;
  destinationIcao: string;
  profile: PlayerProfile;
  onSelectDeparture: (icao: string) => void;
  onSelectDestination: (icao: string) => void;
  onLaunchFreeFlight: () => void;
  onLaunchMission: (mission: MissionDef) => void;
  onJumpToLocation?: (lat: number, lon: number, altFt: number, headingDeg: number, destIcao?: string) => void;
  onClose: () => void;
}

function projectMap(lat: number, lon: number): { x: number; y: number } {
  const x = ((lon - 87.8) / (92.9 - 87.8)) * 340;
  const y = ((26.8 - lat) / (26.8 - 20.6)) * 410;
  return { x, y };
}

const BD_PATH =
  BANGLADESH_BORDER.map(([la, lo], i) => {
    const p = projectMap(la, lo);
    return `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  }).join(' ') + ' Z';

export const AirportModal: React.FC<AirportModalProps> = ({
  mode,
  departureIcao,
  destinationIcao,
  profile,
  onSelectDeparture,
  onSelectDestination,
  onLaunchFreeFlight,
  onLaunchMission,
  onJumpToLocation,
  onClose,
}) => {
  const dep = AIRPORTS.find((a) => a.icao === departureIcao) ?? AIRPORTS[0];
  const dest = AIRPORTS.find((a) => a.icao === destinationIcao) ?? AIRPORTS[1];
  const routeKm = haversineKm(dep.lat, dep.lon, dest.lat, dest.lon);
  const routeNm = routeKm * 0.539957;

  const pDep = projectMap(dep.lat, dep.lon);
  const pDest = projectMap(dest.lat, dest.lon);
  const rdx = pDest.x - pDep.x;
  const rdy = pDest.y - pDep.y;
  const rlen = Math.hypot(rdx, rdy);
  const pLineEnd =
    rlen > 16
      ? { x: pDest.x - (rdx / rlen) * 10, y: pDest.y - (rdy / rlen) * 10 }
      : pDest;
  const pMid = { x: (pDep.x + pDest.x) / 2, y: (pDep.y + pDest.y) / 2 };
  const routeAngleDeg = (Math.atan2(rdy, rdx) * 180) / Math.PI;

  if (mode === 'missions') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
        <div
          className="flex max-h-[94dvh] w-full max-w-5xl flex-col rounded border border-slate-400/20 text-slate-100"
          style={{ backgroundColor: 'rgba(11, 17, 23, 0.96)' }}
        >
          <div className="flex items-center justify-between border-b border-slate-400/15 px-4 py-3 sm:px-6 sm:py-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Missions &amp; Flight Training</h2>
              <div className="text-xs text-slate-400">
                Completed {profile.completedMissionIds.length} of {MISSIONS.length} · Select a route to launch immediately
              </div>
            </div>
            <button onClick={onClose} className="rounded p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="bfs-scroll grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:p-6 md:grid-cols-2">
            {MISSIONS.map((m) => {
              const done = profile.completedMissionIds.includes(m.id);
              return (
                <div
                  key={m.id}
                  className="group flex flex-col overflow-hidden rounded border border-slate-500/20 bg-slate-900/50"
                >
                  {m.image && (
                    <div className="relative h-36 w-full overflow-hidden bg-slate-800">
                      <img
                        src={m.image}
                        alt={m.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(to top, rgba(11,17,23,0.92) 0%, rgba(11,17,23,0.2) 60%, transparent 100%)',
                        }}
                      />
                      <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-end justify-between">
                        <div>
                          <div className="font-mono-num text-[11px] text-slate-300">{m.subtitle}</div>
                          <h3 className="font-display text-xl font-bold text-white">{m.title}</h3>
                        </div>
                        {done && <CheckCircle2 className="h-5 w-5 text-emerald-400" />}
                      </div>
                    </div>
                  )}
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="text-xs text-slate-400">
                        {m.difficulty} · {m.weather} · {m.timeOfDay}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{m.description}</p>
                    </div>
                    <button
                      onClick={() => onLaunchMission(m)}
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded bg-[#0a7a58] px-4 py-2 text-xs font-semibold text-white hover:bg-[#129970]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Start Flight
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const AirportCard = ({ ap }: { ap: AirportData }) => {
    const isDep = ap.icao === departureIcao;
    const isDest = ap.icao === destinationIcao;
    return (
      <div
        className={`rounded border p-3 transition-colors ${
          isDep
            ? 'border-emerald-500/70 bg-emerald-950/30'
            : isDest
            ? 'border-rose-500/60 bg-rose-950/25'
            : 'border-slate-500/20 bg-slate-900/40'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-display text-lg font-semibold leading-tight text-white">
              {ap.name}
            </div>
            <div className="mt-0.5 font-mono-num text-[11px] text-slate-400">
              {ap.icao} / {ap.iata} · RWY {ap.runwayDesignator} ({ap.runwayLengthM}m) · {ap.elevationFt} ft · TWR {ap.towerFreq}
            </div>
          </div>
        </div>
        <div className="mt-2.5 flex gap-2">
          <button
            onClick={() => onSelectDeparture(ap.icao)}
            className={`rounded px-2.5 py-1 text-xs font-medium ${
              isDep ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {isDep ? 'Departure Selected' : 'Set Departure'}
          </button>
          <button
            onClick={() => onSelectDestination(ap.icao)}
            className={`rounded px-2.5 py-1 text-xs font-medium ${
              isDest ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {isDest ? 'Destination Selected' : 'Set Destination'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
      <div
        className="flex max-h-[94dvh] w-full max-w-5xl flex-col rounded border border-slate-400/20 text-slate-100"
        style={{ backgroundColor: 'rgba(11, 17, 23, 0.96)' }}
      >
        <div className="flex items-center justify-between border-b border-slate-400/15 px-4 py-3 sm:px-6 sm:py-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Bangladesh Airports &amp; Route Map</h2>
            <div className="font-mono-num text-xs text-slate-400">
              {dep.iata} → {dest.iata} · Great Circle {routeNm.toFixed(0)} NM ({routeKm.toFixed(0)} km)
            </div>
          </div>
          <button onClick={onClose} className="rounded p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 sm:gap-6 overflow-hidden p-4 sm:p-6 lg:grid-cols-12">
          {/* Geographic SVG Map */}
          <div className="hidden lg:flex lg:col-span-5 flex-col items-center justify-center rounded border border-slate-500/20 bg-[#0c1620] p-4">
            <svg viewBox="0 0 340 410" className="w-full max-w-[330px]">
              <defs>
                <marker
                  id="mapRouteArrow"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b" />
                </marker>
              </defs>
              <path d={BD_PATH} fill="#163329" stroke="#3c755a" strokeWidth="1.6" />
              {RIVERS.map((r) => (
                <path
                  key={r.name}
                  d={r.points
                    .map(([la, lo], i) => {
                      const p = projectMap(la, lo);
                      return `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                    })
                    .join(' ')}
                  fill="none"
                  stroke="#2c6f89"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              ))}
              {/* Directional Route Line with Arrowhead */}
              {rlen > 10 && (
                <g>
                  <line
                    x1={pDep.x}
                    y1={pDep.y}
                    x2={pLineEnd.x}
                    y2={pLineEnd.y}
                    stroke="#f59e0b"
                    strokeWidth="2.8"
                    strokeDasharray="7 5"
                    markerEnd="url(#mapRouteArrow)"
                  />
                  {/* Midpoint directional chevron */}
                  <g transform={`translate(${pMid.x}, ${pMid.y}) rotate(${routeAngleDeg})`}>
                    <polygon points="7,0 -4,-4.5 -1.5,0 -4,4.5" fill="#fbbf24" stroke="#0b1117" strokeWidth="0.8" />
                  </g>
                </g>
              )}
              {/* Landmarks (Click to teleport right over!) */}
              {LANDMARKS.map((lm) => {
                const p = projectMap(lm.lat, lm.lon);
                return (
                  <g
                    key={lm.id}
                    className="cursor-pointer"
                    onClick={() => onJumpToLocation?.(lm.lat - 0.03, lm.lon, 1400, lm.headingDeg ?? 15)}
                  >
                    <circle cx={p.x} cy={p.y} r="3.4" fill="#e59a28" opacity="0.95" />
                    <title>{lm.name} — Click to Fly Over</title>
                  </g>
                );
              })}
              {/* Airports */}
              {AIRPORTS.map((ap) => {
                const p = projectMap(ap.lat, ap.lon);
                const isDep = ap.icao === departureIcao;
                const isDest = ap.icao === destinationIcao;
                return (
                  <g
                    key={ap.icao}
                    onClick={() => onSelectDeparture(ap.icao)}
                    className="cursor-pointer"
                  >
                    {isDest && (
                      <circle cx={p.x} cy={p.y} r="10.5" fill="none" stroke="#f43f5e" strokeWidth="1.4" opacity="0.8" />
                    )}
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isDep || isDest ? 6.5 : 4.5}
                      fill={isDep ? '#10b981' : isDest ? '#f43f5e' : '#e2e8f0'}
                      stroke="#0b1117"
                      strokeWidth="1.5"
                    />
                    <text
                      x={p.x + 9}
                      y={p.y + 4}
                      fill="#f1f5f9"
                      fontSize="11"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="600"
                    >
                      {ap.iata}
                    </text>
                  </g>
                );
              })}
            </svg>
            <div className="mt-3 text-center text-[11px] font-medium text-amber-300">
              সবুজ বিন্দু থেকে তীর চিহ্ন অনুসরণ করে লাল গন্তব্যে যান
            </div>
            <div className="mt-1.5 flex flex-wrap justify-center gap-3 text-[10px] text-slate-400">
              <span>সবুজ: যাত্রা শুরু</span>
              <span>লাল: গন্তব্য</span>
              <span>হলুদ: দর্শনীয় স্থান</span>
            </div>
          </div>

          {/* Scrollable Airport & Landmarks Fast-Travel List */}
          <div className="bfs-scroll min-h-0 lg:col-span-7 space-y-2.5 overflow-y-auto pr-1">
            {AIRPORTS.map((ap) => (
              <AirportCard key={ap.icao} ap={ap} />
            ))}
            {onJumpToLocation && (
              <div className="pt-3 border-t border-slate-500/20">
                <div className="mb-2 text-xs font-medium text-amber-300">Jump Straight Over Iconic Landmarks</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {LANDMARKS.map((lm) => (
                    <button
                      key={lm.id}
                      onClick={() => onJumpToLocation(lm.lat - 0.025, lm.lon, 1300, lm.headingDeg ?? 10)}
                      className="rounded border border-amber-500/25 bg-slate-900/50 px-3 py-2 text-left hover:border-amber-400/60"
                    >
                      <div className="font-display text-sm font-semibold text-white">{lm.name}</div>
                      <div className="text-[11px] text-slate-400">{lm.city} · Airborne Tour</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-400/15 px-6 py-4">
          <button
            onClick={onClose}
            className="rounded border border-slate-500/35 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
          >
            Back
          </button>
          <button
            onClick={onLaunchFreeFlight}
            className="flex items-center gap-2 rounded bg-[#0a7a58] px-5 py-2 text-sm font-semibold text-white hover:bg-[#129970]"
          >
            <Play className="h-4 w-4 fill-current" />
            Depart {dep.iata}
          </button>
        </div>
      </div>
    </div>
  );
};
