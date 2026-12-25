import React, { useState } from 'react';
import { X } from 'lucide-react';
import { AIRCRAFT_LIST } from '../data/aircraft';
import { AircraftCategory, AircraftSpec } from '../types/sim';

interface HangarModalProps {
  selectedId: string;
  onSelect: (spec: AircraftSpec) => void;
  onConfirmFly: () => void;
  onClose: () => void;
}

const CATEGORIES: Array<{ id: 'all' | AircraftCategory; label: string }> = [
  { id: 'all', label: 'All (14)' },
  { id: 'commercial', label: 'Commercial' },
  { id: 'cargo', label: 'Cargo' },
  { id: 'training', label: 'Training' },
  { id: 'military', label: 'Air Force' },
];

export const HangarModal: React.FC<HangarModalProps> = ({
  selectedId,
  onSelect,
  onConfirmFly,
  onClose,
}) => {
  const [cat, setCat] = useState<'all' | AircraftCategory>('all');
  const filtered = cat === 'all' ? AIRCRAFT_LIST : AIRCRAFT_LIST.filter((a) => a.category === cat);
  const current = AIRCRAFT_LIST.find((a) => a.id === selectedId) ?? AIRCRAFT_LIST[0];

  return (
    <div className="fixed inset-y-0 left-0 z-30 flex w-full max-w-md flex-col border-r border-slate-400/20 text-slate-100"
      style={{ backgroundColor: 'rgba(11, 17, 23, 0.94)' }}>
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-400/15 px-4 py-3 sm:px-5 sm:py-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-white">Aircraft Hangar</h2>
          <div className="text-xs text-slate-400">Preview updates live on the runway</div>
        </div>
        <button onClick={onClose} className="rounded p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex gap-1 border-b border-slate-400/15 px-4 sm:px-5 py-2 overflow-x-auto">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            onClick={() => setCat(c.id)}
            className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              cat === c.id ? 'bg-[#0a7a58] text-white' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Aircraft List */}
      <div className="bfs-scroll min-h-0 flex-1 overflow-y-auto px-4 py-3 space-y-1.5">
        {filtered.map((a) => {
          const active = a.id === current.id;
          return (
            <button
              key={a.id}
              onClick={() => onSelect(a)}
              className={`w-full rounded border px-3.5 py-2.5 text-left transition-colors ${
                active
                  ? 'border-emerald-500/70 bg-emerald-950/40'
                  : 'border-slate-500/15 bg-slate-900/40 hover:border-slate-400/35'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-lg font-semibold text-white">{a.name}</span>
                <span className="font-mono-num text-[11px] text-slate-400">{a.cruiseSpeedKts} kts</span>
              </div>
              <div className="mt-0.5 text-xs text-slate-400">
                {a.operator} · {a.engineCount}× {a.engineType}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Specs Summary */}
      <div className="border-t border-slate-400/15 px-5 py-4">
        <p className="text-xs leading-relaxed text-slate-300">{current.description}</p>
        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-500/15 pt-3 font-mono-num text-xs">
          <div>
            <div className="text-[10px] text-slate-400">Stall / Vr</div>
            <div className="text-white">{current.stallSpeedKts} / {current.vRotateKts} kt</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Wingspan</div>
            <div className="text-white">{current.wingspan.toFixed(1)} m</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Ceiling</div>
            <div className="text-white">{current.serviceCeilingFt.toLocaleString()} ft</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Empty Mass</div>
            <div className="text-white">{(current.emptyMassKg / 1000).toFixed(1)} t</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Max Thrust</div>
            <div className="text-white">{Math.round(current.maxThrustN / 1000)} kN</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Max Speed</div>
            <div className="text-white">{current.maxSpeedKts} kt</div>
          </div>
        </div>
        <div className="mt-4 flex gap-2.5">
          <button
            onClick={onConfirmFly}
            className="flex-1 rounded bg-[#0a7a58] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#129970]"
          >
            Select &amp; Fly
          </button>
          <button
            onClick={onClose}
            className="rounded border border-slate-500/35 px-4 py-2.5 text-sm text-slate-200 hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
