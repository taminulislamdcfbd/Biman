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
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8 lg:p-10">
      {/* Subtle scrim on left so typography reads sharply over the live 3D rotating aircraft */}
      <div
        className="pointer-events-none fixed inset-y-0 left-0 w-full max-w-xl"
        style={{
          background:
            'linear-gradient(90deg, rgba(8,13,18,0.88) 0%, rgba(8,13,18,0.58) 58%, rgba(8,13,18,0) 100%)',
        }}
      />

      {/* Top Row: Clean Brand Header & Pilot Callsign */}
      <div className="relative z-10 flex items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 text-xs text-slate-300">
            <span className="inline-block h-2.5 w-4 rounded-[1px] bg-[#006a4e] relative overflow-hidden">
              <span className="absolute left-[38%] top-[20%] h-1.5 w-1.5 rounded-full bg-[#f42a41]" />
            </span>
            <span>Civil &amp; Air Force Aviation Simulation</span>
          </div>
          <h1 className="mt-1 font-display text-4xl sm:text-5xl lg:text-6xl font-bold leading-[0.96] tracking-tight text-white">
            Bangladesh
            <br />
            Flight Simulator
          </h1>
        </div>

        <button
          onClick={() => onNavigate('profile')}
          className="pointer-events-auto hidden sm:flex items-center gap-3 rounded border border-slate-400/20 px-3.5 py-2 text-left hover:border-slate-300/40"
          style={{ backgroundColor: 'rgba(11, 17, 23, 0.84)' }}
        >
          <User className="h-4 w-4 text-emerald-400" />
          <div className="leading-tight">
            <div className="font-mono-num text-xs font-medium text-white">{profile.callsign}</div>
            <div className="font-mono-num text-[11px] text-slate-400">
              {flightHours} hrs · {profile.successfulLandings} landings
            </div>
          </div>
        </button>
      </div>

      {/* Main Left Menu Navigation Column */}
      <div className="relative z-10 my-auto flex max-w-sm flex-col gap-5 py-6">
        {/* Selected Flight Brief */}
        <div className="border-b border-slate-400/20 pb-3 text-sm text-slate-200">
          <div className="text-xs text-slate-400">Ready for departure</div>
          <div className="mt-0.5 font-display text-xl font-semibold text-white">
            {selectedAircraft.name}
          </div>
          <div className="mt-0.5 font-mono-num text-xs text-slate-300">
            {departureAirport.iata} ({departureAirport.city}) → {destinationAirport.iata} ({destinationAirport.city})
          </div>
        </div>

        {/* Primary CTA */}
        <div className="pointer-events-auto flex flex-col gap-2">
          <button
            onClick={onStartFlight}
            className="flex w-full items-center justify-between rounded bg-[#0a7a58] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#129970]"
          >
            <span className="flex items-center gap-2.5">
              <Play className="h-4 w-4 fill-current" />
              {hasActiveFlight ? 'Continue Flight' : 'Free Flight'}
            </span>
            <span className="font-mono-num text-xs text-emerald-100">{departureAirport.icao}</span>
          </button>

          {/* Secondary Mode Buttons Grid */}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => onNavigate('multiplayer')}
              className="flex items-center gap-2 rounded border border-slate-400/20 px-3.5 py-2.5 text-sm text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80"
              style={{ backgroundColor: 'rgba(13, 20, 27, 0.85)' }}
            >
              <Users className="h-4 w-4 text-emerald-400" />
              <span>Multiplayer</span>
            </button>
            <button
              onClick={() => onNavigate('missions')}
              className="flex items-center gap-2 rounded border border-slate-400/20 px-3.5 py-2.5 text-sm text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80"
              style={{ backgroundColor: 'rgba(13, 20, 27, 0.85)' }}
            >
              <Trophy className="h-4 w-4 text-amber-400" />
              <span>Missions</span>
            </button>
            <button
              onClick={onStartTraining}
              className="flex items-center gap-2 rounded border border-slate-400/20 px-3.5 py-2.5 text-sm text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80"
              style={{ backgroundColor: 'rgba(13, 20, 27, 0.85)' }}
            >
              <Compass className="h-4 w-4 text-slate-300" />
              <span>Training</span>
            </button>
            <button
              onClick={() => onNavigate('aircraft')}
              className="flex items-center gap-2 rounded border border-slate-400/20 px-3.5 py-2.5 text-sm text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80"
              style={{ backgroundColor: 'rgba(13, 20, 27, 0.85)' }}
            >
              <Plane className="h-4 w-4 text-slate-300" />
              <span>Aircraft (14)</span>
            </button>
            <button
              onClick={() => onNavigate('airports')}
              className="flex items-center gap-2 rounded border border-slate-400/20 px-3.5 py-2.5 text-sm text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80"
              style={{ backgroundColor: 'rgba(13, 20, 27, 0.85)' }}
            >
              <MapPin className="h-4 w-4 text-slate-300" />
              <span>Airports (8)</span>
            </button>
            <button
              onClick={() => onNavigate('settings')}
              className="flex items-center gap-2 rounded border border-slate-400/20 px-3.5 py-2.5 text-sm text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-slate-800/80"
              style={{ backgroundColor: 'rgba(13, 20, 27, 0.85)' }}
            >
              <Settings className="h-4 w-4 text-slate-300" />
              <span>Settings</span>
            </button>
          </div>

          <button
            onClick={() => onNavigate('godot_export')}
            className="mt-1 flex items-center justify-between rounded border border-slate-400/25 px-3.5 py-2 text-xs text-slate-200 transition-colors hover:border-emerald-500/50 hover:text-white"
            style={{ backgroundColor: 'rgba(13, 20, 27, 0.82)' }}
          >
            <span className="flex items-center gap-2">
              <Download className="h-3.5 w-3.5 text-emerald-400" />
              <span>Godot 4.x &amp; Android APK Project</span>
            </span>
            <span className="text-slate-400">.zip</span>
          </button>
        </div>
      </div>

      {/* Bottom Quiet Utility Links */}
      <div className="relative z-10 flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-4">
          <button
            onClick={() => onNavigate('profile')}
            className="pointer-events-auto flex items-center gap-1.5 hover:text-white"
          >
            <User className="h-3.5 w-3.5" />
            <span>Profile</span>
          </button>
          <button
            onClick={() => onNavigate('about')}
            className="pointer-events-auto flex items-center gap-1.5 hover:text-white"
          >
            <Info className="h-3.5 w-3.5" />
            <span>About</span>
          </button>
        </div>
        <span className="hidden sm:inline font-mono-num">
          Live 3D Showcase · {departureAirport.name}
        </span>
      </div>
    </div>
  );
};
