import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  AudioSettings,
  GameSettings,
  GraphicsQuality,
  PlayerProfile,
  TimeOfDayPreset,
  WeatherType,
} from '../types/sim';

interface SettingsModalProps {
  initialTab?: 'environment' | 'graphics' | 'audio' | 'controls' | 'profile' | 'about';
  settings: GameSettings;
  profile: PlayerProfile;
  onUpdateSettings: (next: GameSettings) => void;
  onUpdateCallsign: (callsign: string) => void;
  onClose: () => void;
}

const WEATHER_OPTIONS: Array<{ id: WeatherType; label: string }> = [
  { id: 'clear', label: 'Clear Sky' },
  { id: 'cloudy', label: 'Cloudy' },
  { id: 'mist', label: 'Mist' },
  { id: 'fog', label: 'Fog' },
  { id: 'windy', label: 'Strong Wind' },
  { id: 'rain', label: 'Rain' },
  { id: 'thunderstorm', label: 'Thunderstorm' },
];

const TIME_OPTIONS: Array<{ id: TimeOfDayPreset; label: string }> = [
  { id: 'sunrise', label: 'Sunrise' },
  { id: 'morning', label: 'Morning' },
  { id: 'noon', label: 'Noon' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'night', label: 'Night' },
];

const GRAPHICS_OPTIONS: Array<{ id: GraphicsQuality; label: string; desc: string }> = [
  { id: 'very_low', label: 'Very Low', desc: 'Max FPS for low-end mobile devices; clouds & shadows off' },
  { id: 'low', label: 'Low', desc: '1.0x pixel ratio, shadows off, shorter draw distance' },
  { id: 'medium', label: 'Medium', desc: 'Balanced 1.25x scaling with soft terrain fog' },
  { id: 'high', label: 'High', desc: 'Crisp shadows, volumetric clouds, full horizon' },
  { id: 'ultra', label: 'Ultra', desc: 'Native Retina pixel ratio & maximum terrain visibility' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  initialTab = 'environment',
  settings,
  profile,
  onUpdateSettings,
  onUpdateCallsign,
  onClose,
}) => {
  const [tab, setTab] = useState(initialTab);
  const [callsignDraft, setCallsignDraft] = useState(profile.callsign);

  const setAudio = (key: keyof AudioSettings, val: number) => {
    onUpdateSettings({
      ...settings,
      audio: { ...settings.audio, [key]: val },
    });
  };

  const flightHours = (profile.totalFlightSec / 3600).toFixed(2);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
      <div
        className="flex max-h-[94dvh] w-full max-w-3xl flex-col rounded border border-slate-400/20 text-slate-100"
        style={{ backgroundColor: 'rgba(11, 17, 23, 0.96)' }}
      >
        <div className="flex items-center justify-between border-b border-slate-400/15 px-4 py-3 sm:px-6 sm:py-4">
          <h2 className="font-display text-2xl font-bold text-white">Settings &amp; Pilot Profile</h2>
          <button onClick={onClose} className="rounded p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 overflow-x-auto border-b border-slate-400/15 px-4 sm:px-6 py-2">
          {(
            [
              ['environment', 'Weather & Time'],
              ['graphics', 'Graphics'],
              ['audio', 'Audio'],
              ['controls', 'Controls'],
              ['profile', 'Profile'],
              ['about', 'About'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                tab === id ? 'bg-[#0a7a58] text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="bfs-scroll min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {tab === 'environment' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-xs font-medium text-slate-400">Weather Condition</h3>
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {WEATHER_OPTIONS.map((w) => (
                    <button
                      key={w.id}
                      onClick={() => onUpdateSettings({ ...settings, weather: w.id })}
                      className={`rounded border px-3 py-2 text-xs font-medium transition-colors ${
                        settings.weather === w.id
                          ? 'border-emerald-500 bg-emerald-950/50 text-emerald-200'
                          : 'border-slate-500/25 bg-slate-900/40 text-slate-300 hover:border-slate-400/50'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-medium text-slate-400">Time of Day</h3>
                <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {TIME_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => onUpdateSettings({ ...settings, timeOfDay: t.id })}
                      className={`rounded border px-3 py-2 text-xs font-medium transition-colors ${
                        settings.timeOfDay === t.id
                          ? 'border-emerald-500 bg-emerald-950/50 text-emerald-200'
                          : 'border-slate-500/25 bg-slate-900/40 text-slate-300 hover:border-slate-400/50'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'graphics' && (
            <div className="space-y-4">
              {GRAPHICS_OPTIONS.map((g) => (
                <button
                  key={g.id}
                  onClick={() => onUpdateSettings({ ...settings, graphics: g.id })}
                  className={`flex w-full items-center justify-between rounded border px-4 py-3 text-left ${
                    settings.graphics === g.id
                      ? 'border-emerald-500 bg-emerald-950/40'
                      : 'border-slate-500/20 bg-slate-900/40 hover:border-slate-400/40'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-white">{g.label}</div>
                    <div className="text-xs text-slate-400">{g.desc}</div>
                  </div>
                  {settings.graphics === g.id && (
                    <span className="text-xs font-medium text-emerald-400">Active</span>
                  )}
                </button>
              ))}
              <div className="flex items-center justify-between border-t border-slate-500/20 pt-4 text-xs">
                <span className="text-slate-300">Instrument Units</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => onUpdateSettings({ ...settings, units: 'aviation' })}
                    className={`rounded px-3 py-1.5 ${settings.units === 'aviation' ? 'bg-[#0a7a58] text-white' : 'bg-slate-800 text-slate-300'}`}
                  >
                    Aviation (KTS / FT / NM)
                  </button>
                  <button
                    onClick={() => onUpdateSettings({ ...settings, units: 'metric' })}
                    className={`rounded px-3 py-1.5 ${settings.units === 'metric' ? 'bg-[#0a7a58] text-white' : 'bg-slate-800 text-slate-300'}`}
                  >
                    Metric (KM/H / M / KM)
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'audio' && (
            <div className="space-y-4">
              {(
                [
                  ['master', 'Master Volume'],
                  ['engine', 'Engine Turbine / Prop'],
                  ['wind', 'Airspeed Wind Rush'],
                  ['weather', 'Rain & Thunder'],
                  ['effects', 'Landing, Gear, Flaps & Stall Horn'],
                  ['ui', 'UI Clicks'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="flex items-center gap-4">
                  <span className="w-52 text-xs text-slate-200">{label}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(settings.audio[key] * 100)}
                    onChange={(e) => setAudio(key, Number(e.target.value) / 100)}
                    className="bfs-slider flex-1"
                  />
                  <span className="w-10 text-right font-mono-num text-xs text-slate-400">
                    {Math.round(settings.audio[key] * 100)}%
                  </span>
                </div>
              ))}
            </div>
          )}

          {tab === 'controls' && (
            <div className="space-y-4">
              <label className="flex items-center justify-between rounded border border-slate-500/20 bg-slate-900/40 px-4 py-3 text-sm">
                <div>
                  <div className="font-medium text-white">On-Screen Touch Controls</div>
                  <div className="text-xs text-slate-400">Enable virtual joystick, rudder buttons, and throttle slider</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.showTouchControls}
                  onChange={(e) => onUpdateSettings({ ...settings, showTouchControls: e.target.checked })}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>

              <label className="flex items-center justify-between rounded border border-slate-500/20 bg-slate-900/40 px-4 py-3 text-sm">
                <div>
                  <div className="font-medium text-white">Invert Pitch Axis</div>
                  <div className="text-xs text-slate-400">Swap nose-up and nose-down input direction</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.invertPitch}
                  onChange={(e) => onUpdateSettings({ ...settings, invertPitch: e.target.checked })}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>

              <label className="flex items-center justify-between rounded border border-slate-500/20 bg-slate-900/40 px-4 py-3 text-sm">
                <div>
                  <div className="font-medium text-white">Show Minimap Radar</div>
                  <div className="text-xs text-slate-400">Display Bangladesh airspace radar with airports and online pilots</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.showMinimap}
                  onChange={(e) => onUpdateSettings({ ...settings, showMinimap: e.target.checked })}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>

              <div className="rounded border border-slate-500/20 bg-slate-900/40 p-4 text-xs text-slate-300">
                <div className="mb-2 font-medium text-white">Keyboard Bindings</div>
                <div className="grid grid-cols-2 gap-y-1.5 font-mono-num">
                  <span>W / Arrow Up</span><span className="text-slate-400">Pitch Down</span>
                  <span>S / Arrow Down</span><span className="text-slate-400">Pitch Up (Rotate)</span>
                  <span>A / D</span><span className="text-slate-400">Roll / Bank</span>
                  <span>Q / X</span><span className="text-slate-400">Rudder Yaw</span>
                  <span>Shift / Ctrl</span><span className="text-slate-400">Throttle +/-</span>
                  <span>G / F / B / E</span><span className="text-slate-400">Gear / Flaps / Brake / Engine</span>
                  <span>C</span><span className="text-slate-400">Switch Camera</span>
                </div>
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <div className="space-y-5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="text-xs text-slate-400">Pilot Callsign</label>
                  <input
                    value={callsignDraft}
                    onChange={(e) => setCallsignDraft(e.target.value.toUpperCase())}
                    maxLength={14}
                    className="mt-1 w-full rounded border border-slate-500/30 bg-slate-950/70 px-3 py-2 font-mono-num text-sm text-white outline-none focus:border-emerald-500"
                  />
                </div>
                <button
                  onClick={() => callsignDraft.trim() && onUpdateCallsign(callsignDraft.trim())}
                  className="rounded bg-[#0a7a58] px-4 py-2 text-xs font-semibold text-white hover:bg-[#129970]"
                >
                  Save Callsign
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono-num">
                <div className="rounded border border-slate-500/20 bg-slate-900/40 p-3">
                  <div className="text-[10px] text-slate-400">Pilot ID</div>
                  <div className="mt-1 text-sm font-semibold text-white">{profile.playerId}</div>
                </div>
                <div className="rounded border border-slate-500/20 bg-slate-900/40 p-3">
                  <div className="text-[10px] text-slate-400">Flight Hours</div>
                  <div className="mt-1 text-sm font-semibold text-emerald-300">{flightHours} h</div>
                </div>
                <div className="rounded border border-slate-500/20 bg-slate-900/40 p-3">
                  <div className="text-[10px] text-slate-400">Landings</div>
                  <div className="mt-1 text-sm font-semibold text-white">{profile.successfulLandings}</div>
                </div>
                <div className="rounded border border-slate-500/20 bg-slate-900/40 p-3">
                  <div className="text-[10px] text-slate-400">Missions Done</div>
                  <div className="mt-1 text-sm font-semibold text-amber-300">{profile.completedMissionIds.length}</div>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-xs font-medium text-slate-400">Recent Flight Log</h3>
                {profile.recentFlights.length === 0 ? (
                  <div className="rounded border border-slate-500/20 p-4 text-xs text-slate-500">
                    Complete a takeoff and landing to populate your logbook.
                  </div>
                ) : (
                  <div className="space-y-1.5 font-mono-num text-xs">
                    {profile.recentFlights.slice(0, 8).map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between rounded border border-slate-500/15 bg-slate-900/35 px-3 py-2"
                      >
                        <span className="text-white">
                          {f.fromIcao} → {f.toIcao} · {f.aircraftId}
                        </span>
                        <span className="text-slate-400">
                          {f.landingFpm ? `${f.landingFpm} fpm (${f.rating})` : f.rating}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'about' && (
            <div className="space-y-3 text-sm leading-relaxed text-slate-300">
              <h3 className="font-display text-xl font-bold text-white">Bangladesh Flight Simulator (BFS)</h3>
              <p>
                A realistic 3D aviation simulation centered on Bangladesh&apos;s geography, featuring 8 real airports
                (DAC, CGP, ZYL, CXB, JSR, SPD, RJH, BZL), major delta rivers (Padma, Jamuna, Meghna, Buriganga,
                Karnaphuli, Surma), iconic landmarks including Jatiya Sangsad Bhaban, Padma Bridge, Jamuna Bridge,
                National Martyrs&apos; Memorial, Chattogram Port, and Cox&apos;s Bazar Sea Beach.
              </p>
              <p className="text-xs text-slate-400">
                Includes 14 commercial, cargo, training, and Bangladesh Air Force aircraft with per-aircraft
                aerodynamic physics, real-time WebSocket multiplayer rooms, dynamic weather &amp; time cycles, and a
                complete downloadable Godot 4.x / Android APK source package.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
