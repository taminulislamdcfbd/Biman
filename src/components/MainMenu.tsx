import React from 'react';
import {
  Compass,
  Download,
  Info,
  MapPin,
  Plane,
  Play,
  Settings,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import { AircraftSpec, AirportData, AppScreen, PlayerProfile } from '../types/sim';

interface MainMenuProps {
  selectedAircraft: AircraftSpec;
  departureAirport: AirportData;
  destinationAirport: AirportData;
  profile: PlayerProfile;
  hasActiveFlight: boolean;
  onStartFlight: () => void;
  onStartTraining: () => void;
  onNavigate: (screen: AppScreen) => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  selectedAircraft,
  departureAirport,
  destinationAirport,
  profile,
  hasActiveFlight,
  onStartFlight,
  onStartTraining,
  onNavigate,
}) => {
  const flightHours = (profile.totalFlightSec / 3600).toFixed(1);

  return (
    <div className="bfs-scroll fixed inset-0 z-20 overflow-y-auto overflow-x-hidden">
      {/* Lightweight atmospheric Dhaka twilight skyline backdrop (zero WebGL on menu -> instant response!) */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(ellipse at 72% 28%, rgba(245, 166, 91, 0.24) 0%, rgba(15, 42, 66, 0) 48%), linear-gradient(180deg, #0c1f33 0%, #173a52 46%, #1f4d4f 78%, #0d211d 100%)',
        }}
      >
        {/* Crisp SVG city skyline silhouette + aircraft horizon glint */}
        <svg
          viewBox="0 0 1200 320"
          preserveAspectRatio="xMidYMax slice"
          className="absolute inset-x-0 bottom-0 h-[56vh] w-full opacity-55"
        >
          <defs>
            <linearGradient id="skylineFade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f2536" />
              <stop offset="100%" stopColor="#081219" />
            </linearGradient>
          </defs>
          {/* Distant horizon bridge silhouette (Padma-inspired truss) */}
          <path
            d="M0 245 H420 L460 220 L500 245 L540 220 L580 245 L620 220 L660 245 L700 220 L740 245 H1200 V320 H0 Z"
            fill="#0d2230"
            opacity="0.55"
          />
          {/* Foreground Dhaka skyline towers & mosque dome */}
          <path
            d="M0 320 V260 H45 V230 H75 V260 H110 V205 H155 V260 H190 V220 H225 V178 H258 V162 H276 V178 H292 V250 H325 V195 H365 V142 H392 V112 H418 V142 H440 V245 H475 V215 H515 V260 H548 V186 H590 V240 H625 V170 H655 V125 H692 V94 H712 V72 H722 V94 H742 V125 H768 V220 H795 V196 H835 V240 H865 V160 H905 V135 H945 V160 H968 V238 H995 Q1025 198 1055 238 V260 H1072 V190 H1080 V260 H1105 V218 H1155 V260 H1200 V320 Z"
            fill="url(#skylineFade)"
          />
          {/* Warm window specks on key skyscrapers */}
          <g fill="#f5c97a" opacity="0.55">
            <rect x="374" y="128" width="4" height="5" />
            <rect x="384" y="128" width="4" height="5" />
            <rect x="402" y="148" width="4" height="5" />
            <rect x="374" y="162" width="4" height="5" />
            <rect x="412" y="176" width="4" height="5" />
            <rect x="665" y="138" width="5" height="6" />
            <rect x="680" y="138" width="5" height="6" />
            <rect x="702" y="114" width="5" height="6" />
            <rect x="720" y="144" width="5" height="6" />
            <rect x="688" y="168" width="5" height="6" />
            <rect x="712" y="182" width="5" height="6" />
            <rect x="916" y="150" width="5" height="5" />
            <rect x="932" y="168" width="5" height="5" />
            <rect x="880" y="182" width="5" height="5" />
            <rect x="240" y="190" width="4" height="5" />
            <rect x="262" y="206" width="4" height="5" />
          </g>
          {/* Red aviation beacons atop tallest towers */}
          <circle cx="717" cy="70" r="2.6" fill="#ff4d4f" opacity="0.9" />
          <circle cx="405" cy="110" r="2.2" fill="#ff4d4f" opacity="0.85" />
        </svg>

        {/* Left contrast scrim */}
        <div
          className="absolute inset-y-0 left-0 w-full max-w-2xl"
          style={{
            background:
              'linear-gradient(90deg, rgba(8,13,18,0.82) 0%, rgba(8,13,18,0.45) 56%, rgba(8,13,18,0) 100%)',
          }}
        />
      </div>

      <div className="relative z-10 flex min-h-full flex-col justify-between gap-4 p-4 sm:p-5 lg:p-9">
        {/* Top Row: Clean Brand Header & Pilot Callsign */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[11px] sm:text-xs text-slate-300">
              <span className="relative inline-block h-2.5 w-4 overflow-hidden rounded-[1px] bg-[#006a4e]">
                <span className="absolute left-[38%] top-[20%] h-1.5 w-1.5 rounded-full bg-[#f42a41]" />
              </span>
              <span>Civil &amp; Air Force Aviation Simulation</span>
            </div>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl lg:text-6xl font-bold leading-[0.95] tracking-tight text-white">
              Bangladesh
              <br />
              Flight Simulator
            </h1>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-400/25 px-3 py-1.5 text-left transition-colors hover:border-slate-300/45 active:scale-[0.98]"
            style={{ backgroundColor: 'rgba(11, 17, 23, 0.86)' }}
          >
            <User className="h-4 w-4 shrink-0 text-emerald-400" />
            <div className="leading-tight">
              <div className="font-mono-num text-xs font-medium text-white">{profile.callsign}</div>
              <div className="font-mono-num text-[10px] sm:text-[11px] text-slate-400">
                {flightHours} hrs · {profile.successfulLandings} landings
              </div>
            </div>
          </button>
        </div>

        {/* Responsive Main Menu Grid: Fits neatly on landscape phones AND stays wide & clean on desktop */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between lg:flex-col lg:items-start lg:max-w-sm">
          {/* Selected Flight Brief */}
          <div className="border-b border-slate-400/20 pb-2 text-sm text-slate-200 sm:max-w-[230px] sm:border-b-0 sm:border-l sm:border-emerald-500/60 sm:pl-3 sm:pb-0 lg:w-full lg:max-w-none lg:border-l-0 lg:border-b lg:pl-0 lg:pb-3">
            <div className="text-[11px] text-slate-400">Ready for departure</div>
            <div className="font-display text-lg sm:text-xl font-semibold text-white">
              {selectedAircraft.name}
            </div>
            <div className="font-mono-num text-[11px] sm:text-xs text-slate-300">
              {departureAirport.iata} ({departureAirport.city}) → {destinationAirport.iata} ({destinationAirport.city})
            </div>
          </div>

          {/* Primary & Mode Buttons */}
          <div className="flex w-full max-w-md flex-col gap-1.5 sm:max-w-[390px] lg:max-w-sm">
            <button
              type="button"
              onClick={onStartFlight}
              className="flex w-full cursor-pointer items-center justify-between rounded-lg bg-[#0a7a58] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#129970] active:scale-[0.98]"
            >
              <span className="flex items-center gap-2">
                <Play className="h-4 w-4 fill-current" />
                {hasActiveFlight ? 'Continue Flight' : 'Free Flight'}
              </span>
              <span className="font-mono-num text-xs text-emerald-100">{departureAirport.icao}</span>
            </button>

            <div className="grid grid-cols-3 gap-1.5 lg:grid-cols-2">
              <button
                type="button"
                onClick={() => onNavigate('multiplayer')}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/20 px-2.5 py-2 text-xs sm:text-[13px] text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80 active:scale-[0.98]"
                style={{ backgroundColor: 'rgba(13, 20, 27, 0.88)' }}
              >
                <Users className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="truncate">Multiplayer</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('missions')}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/20 px-2.5 py-2 text-xs sm:text-[13px] text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80 active:scale-[0.98]"
                style={{ backgroundColor: 'rgba(13, 20, 27, 0.88)' }}
              >
                <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span className="truncate">Missions</span>
              </button>
              <button
                type="button"
                onClick={onStartTraining}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/20 px-2.5 py-2 text-xs sm:text-[13px] text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80 active:scale-[0.98]"
                style={{ backgroundColor: 'rgba(13, 20, 27, 0.88)' }}
              >
                <Compass className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                <span className="truncate">Training</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('aircraft')}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/20 px-2.5 py-2 text-xs sm:text-[13px] text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80 active:scale-[0.98]"
                style={{ backgroundColor: 'rgba(13, 20, 27, 0.88)' }}
              >
                <Plane className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                <span className="truncate">Aircraft (14)</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('airports')}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/20 px-2.5 py-2 text-xs sm:text-[13px] text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80 active:scale-[0.98]"
                style={{ backgroundColor: 'rgba(13, 20, 27, 0.88)' }}
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                <span className="truncate">Airports (8)</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/20 px-2.5 py-2 text-xs sm:text-[13px] text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80 active:scale-[0.98]"
                style={{ backgroundColor: 'rgba(13, 20, 27, 0.88)' }}
              >
                <Settings className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                <span className="truncate">Settings</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('godot_export')}
              className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-400/25 px-3 py-1.5 text-[11px] sm:text-xs text-slate-200 transition-colors hover:border-emerald-500/50 hover:text-white active:scale-[0.98]"
              style={{ backgroundColor: 'rgba(13, 20, 27, 0.85)' }}
            >
              <span className="flex items-center gap-2">
                <Download className="h-3.5 w-3.5 text-emerald-400" />
                <span>Android APK &amp; Godot 4.x Source</span>
              </span>
              <span className="text-slate-400">.zip</span>
            </button>
          </div>
        </div>

        {/* Bottom Quiet Utility Links */}
        <div className="flex items-center justify-between text-[11px] sm:text-xs text-slate-300">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="flex cursor-pointer items-center gap-1.5 hover:text-white"
            >
              <User className="h-3.5 w-3.5" />
              <span>Profile</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="flex cursor-pointer items-center gap-1.5 hover:text-white"
            >
              <Info className="h-3.5 w-3.5" />
              <span>About</span>
            </button>
          </div>
          <span className="hidden sm:inline font-mono-num text-slate-300/85">
            {departureAirport.name}
          </span>
        </div>
      </div>
    </div>
  );
};
