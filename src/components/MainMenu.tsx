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
      {/* Subtle scrim on left so typography reads sharply over the live 3D rotating aircraft */}
      <div
        className="pointer-events-none fixed inset-y-0 left-0 z-0 w-full max-w-2xl"
        style={{
          background:
            'linear-gradient(90deg, rgba(8,13,18,0.88) 0%, rgba(8,13,18,0.56) 56%, rgba(8,13,18,0) 100%)',
        }}
      />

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
            className="flex cursor-pointer items-center gap-2.5 rounded border border-slate-400/25 px-3 py-1.5 text-left transition-colors hover:border-slate-300/45 active:scale-[0.98]"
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
              className="flex w-full cursor-pointer items-center justify-between rounded bg-[#0a7a58] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#129970] active:scale-[0.98]"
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
                className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-400/20 px-2.5 py-2 text-xs sm:text-[13px] text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80 active:scale-[0.98]"
                style={{ backgroundColor: 'rgba(13, 20, 27, 0.88)' }}
              >
                <Users className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="truncate">Multiplayer</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('missions')}
                className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-400/20 px-2.5 py-2 text-xs sm:text-[13px] text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80 active:scale-[0.98]"
                style={{ backgroundColor: 'rgba(13, 20, 27, 0.88)' }}
              >
                <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span className="truncate">Missions</span>
              </button>
              <button
                type="button"
                onClick={onStartTraining}
                className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-400/20 px-2.5 py-2 text-xs sm:text-[13px] text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80 active:scale-[0.98]"
                style={{ backgroundColor: 'rgba(13, 20, 27, 0.88)' }}
              >
                <Compass className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                <span className="truncate">Training</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('aircraft')}
                className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-400/20 px-2.5 py-2 text-xs sm:text-[13px] text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80 active:scale-[0.98]"
                style={{ backgroundColor: 'rgba(13, 20, 27, 0.88)' }}
              >
                <Plane className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                <span className="truncate">Aircraft (14)</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('airports')}
                className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-400/20 px-2.5 py-2 text-xs sm:text-[13px] text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80 active:scale-[0.98]"
                style={{ backgroundColor: 'rgba(13, 20, 27, 0.88)' }}
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                <span className="truncate">Airports (8)</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-400/20 px-2.5 py-2 text-xs sm:text-[13px] text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80 active:scale-[0.98]"
                style={{ backgroundColor: 'rgba(13, 20, 27, 0.88)' }}
              >
                <Settings className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                <span className="truncate">Settings</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('godot_export')}
              className="flex cursor-pointer items-center justify-between rounded border border-slate-400/25 px-3 py-1.5 text-[11px] sm:text-xs text-slate-200 transition-colors hover:border-emerald-500/50 hover:text-white active:scale-[0.98]"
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
        <div className="flex items-center justify-between text-[11px] sm:text-xs text-slate-400">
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
          <span className="hidden sm:inline font-mono-num">
            {departureAirport.name}
          </span>
        </div>
      </div>
    </div>
  );
};
