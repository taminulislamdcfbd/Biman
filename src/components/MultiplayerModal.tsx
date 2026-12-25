import React, { useState } from 'react';
import { Lock, Play, RefreshCw, Send, Users, X } from 'lucide-react';
import { AIRCRAFT_BY_ID } from '../data/aircraft';
import {
  ChatMessage,
  MultiplayerPlayer,
  MultiplayerRoomInfo,
  TimeOfDayPreset,
  WeatherType,
} from '../types/sim';

interface MultiplayerModalProps {
  status: 'disconnected' | 'connecting' | 'connected';
  rooms: MultiplayerRoomInfo[];
  currentRoom: MultiplayerRoomInfo | null;
  players: MultiplayerPlayer[];
  selfId: string;
  callsign: string;
  aircraftId: string;
  weather: WeatherType;
  timeOfDay: TimeOfDayPreset;
  chatMessages: ChatMessage[];
  errorMsg: string | null;
  onRefresh: () => void;
  onCreateRoom: (name: string, isPrivate: boolean) => void;
  onJoinRoom: (roomId: string) => void;
  onLeaveRoom: () => void;
  onSendChat: (text: string) => void;
  onEnterFlight: () => void;
  onClose: () => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  status,
  rooms,
  currentRoom,
  players,
  selfId,
  callsign,
  errorMsg,
  chatMessages,
  onRefresh,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onSendChat,
  onEnterFlight,
  onClose,
}) => {
  const [newRoomName, setNewRoomName] = useState(`${callsign} BD Flight`);
  const [isPrivate, setIsPrivate] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [chatInput, setChatInput] = useState('');

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput.trim());
    setChatInput('');
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
      <div
        className="flex max-h-[94dvh] w-full max-w-4xl flex-col rounded border border-slate-400/20 text-slate-100"
        style={{ backgroundColor: 'rgba(11, 17, 23, 0.96)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-400/15 px-4 py-3 sm:px-6 sm:py-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Online Multiplayer Airspace</h2>
            <div className="text-xs text-slate-400">
              Connection: {status === 'connected' ? 'Connected to live WebSocket server' : status === 'connecting' ? 'Connecting...' : 'Disconnected'} · Callsign {callsign}
            </div>
          </div>
          <button onClick={onClose} className="rounded p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mx-6 mt-3 rounded border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        {/* Active Room View vs Lobby View */}
        {currentRoom ? (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 sm:gap-5 overflow-y-auto md:overflow-hidden p-4 sm:p-6 md:grid-cols-12 bfs-scroll">
            <div className="flex min-h-0 flex-col gap-3 md:col-span-7 md:overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-500/20 pb-3">
                <div>
                  <div className="font-display text-xl font-semibold text-white">{currentRoom.name}</div>
                  <div className="font-mono-num text-xs text-slate-400">
                    Room Code: <strong className="text-emerald-300">{currentRoom.id}</strong> · {currentRoom.weather} · {currentRoom.timeOfDay}
                  </div>
                </div>
                <button
                  onClick={onLeaveRoom}
                  className="rounded border border-slate-500/40 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                >
                  Leave Room
                </button>
              </div>

              <div className="bfs-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
                <div className="mb-1 text-xs text-slate-400">Active Pilots ({players.length})</div>
                {players.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded border border-slate-500/20 bg-slate-900/50 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 text-emerald-400" />
                      <span className="font-mono-num font-semibold text-white">
                        {p.callsign} {p.id === selfId ? '(You)' : ''}
                      </span>
                    </div>
                    <div className="font-mono-num text-slate-400">
                      {AIRCRAFT_BY_ID[p.aircraftId]?.shortName ?? p.aircraftId} · {Math.round(p.speedKts)} kts
                    </div>
                  </div>
                ))}
              </div>

              <button
                onClick={onEnterFlight}
                className="flex w-full items-center justify-center gap-2 rounded bg-[#0a7a58] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#129970]"
              >
                <Play className="h-4 w-4 fill-current" />
                Enter Shared Airspace
              </button>
            </div>

            {/* Live Room Radio Chat */}
            <div className="flex flex-col rounded border border-slate-500/20 bg-slate-900/40 md:col-span-5 overflow-hidden">
              <div className="border-b border-slate-500/20 px-3.5 py-2.5 text-xs font-medium text-slate-300">
                Room Radio Chat
              </div>
              <div className="bfs-scroll flex-1 space-y-2 overflow-y-auto p-3 text-xs">
                {chatMessages.length === 0 ? (
                  <div className="text-slate-500">No messages yet. Say hello to pilots in this room.</div>
                ) : (
                  chatMessages.map((m) => (
                    <div key={m.id}>
                      <span className="font-mono-num font-semibold text-emerald-400">{m.sender}: </span>
                      <span className="text-slate-200">{m.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={submitChat} className="flex gap-1.5 border-t border-slate-500/20 p-2">
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Transmit message..."
                  className="flex-1 rounded border border-slate-500/25 bg-slate-950/70 px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  className="flex items-center justify-center rounded bg-[#0a7a58] px-3 py-1.5 text-white hover:bg-[#129970]"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 sm:gap-6 overflow-y-auto md:overflow-hidden p-4 sm:p-6 md:grid-cols-12 bfs-scroll">
            {/* Public Rooms List */}
            <div className="flex min-h-0 flex-col md:col-span-7 md:overflow-hidden">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">Public Airspace Rooms ({rooms.length})</span>
                <button
                  onClick={onRefresh}
                  className="flex items-center gap-1 text-xs text-slate-400 hover:text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
              </div>
              <div className="bfs-scroll min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                {rooms.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded border border-slate-500/20 bg-slate-900/45 px-4 py-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-lg font-semibold text-white">{r.name}</span>
                        {r.isPrivate && <Lock className="h-3.5 w-3.5 text-amber-400" />}
                      </div>
                      <div className="font-mono-num text-[11px] text-slate-400">
                        Code {r.id} · {r.playerCount}/{r.maxPlayers} pilots · {r.weather} · {r.timeOfDay}
                      </div>
                    </div>
                    <button
                      onClick={() => onJoinRoom(r.id)}
                      disabled={status !== 'connected'}
                      className="rounded bg-[#0a7a58] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#129970] disabled:opacity-40"
                    >
                      Join
                    </button>
                  </div>
                ))}
                {rooms.length === 0 && (
                  <div className="rounded border border-slate-500/20 p-6 text-center text-xs text-slate-400">
                    No public rooms found. Create one on the right.
                  </div>
                )}
              </div>
            </div>

            {/* Create Room / Join Private Room */}
            <div className="flex flex-col gap-5 md:col-span-5">
              <div className="rounded border border-slate-500/20 bg-slate-900/40 p-4">
                <h3 className="font-display text-lg font-semibold text-white">Create Room</h3>
                <div className="mt-3 space-y-3">
                  <div>
                    <label className="text-[11px] text-slate-400">Room Name</label>
                    <input
                      value={newRoomName}
                      onChange={(e) => setNewRoomName(e.target.value)}
                      maxLength={38}
                      className="mt-1 w-full rounded border border-slate-500/30 bg-slate-950/70 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPrivate}
                      onChange={(e) => setIsPrivate(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    Private room (join by code only)
                  </label>
                  <button
                    onClick={() => onCreateRoom(newRoomName.trim() || `${callsign} Room`, isPrivate)}
                    disabled={status !== 'connected'}
                    className="w-full rounded bg-[#0a7a58] px-4 py-2 text-xs font-semibold text-white hover:bg-[#129970] disabled:opacity-40"
                  >
                    Create &amp; Host
                  </button>
                </div>
              </div>

              <div className="rounded border border-slate-500/20 bg-slate-900/40 p-4">
                <h3 className="font-display text-lg font-semibold text-white">Join by Room Code</h3>
                <div className="mt-3 flex gap-2">
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="e.g. DHAKA1"
                    maxLength={8}
                    className="flex-1 rounded border border-slate-500/30 bg-slate-950/70 px-3 py-2 font-mono-num text-xs text-white outline-none focus:border-emerald-500"
                  />
                  <button
                    onClick={() => joinCode.trim() && onJoinRoom(joinCode.trim())}
                    disabled={status !== 'connected' || !joinCode.trim()}
                    className="rounded border border-slate-400/30 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    Join
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
