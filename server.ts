import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

type WeatherType = 'clear' | 'cloudy' | 'rain' | 'thunderstorm' | 'fog' | 'mist' | 'windy';
type TimeOfDayPreset = 'sunrise' | 'morning' | 'noon' | 'afternoon' | 'sunset' | 'night';

interface PlayerState {
  id: string;
  callsign: string;
  aircraftId: string;
  x: number;
  y: number;
  z: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  speedKts: number;
  gearDown: boolean;
  flaps: number;
  updatedAt: number;
}

interface RoomState {
  id: string;
  name: string;
  isPrivate: boolean;
  hostName: string;
  maxPlayers: number;
  weather: WeatherType;
  timeOfDay: TimeOfDayPreset;
  createdAt: number;
  players: Map<string, { ws: WebSocket; state: PlayerState }>;
}

const VALID_WEATHER = new Set<WeatherType>(['clear', 'cloudy', 'rain', 'thunderstorm', 'fog', 'mist', 'windy']);
const VALID_TIME = new Set<TimeOfDayPreset>(['sunrise', 'morning', 'noon', 'afternoon', 'sunset', 'night']);

function safeString(v: unknown, maxLen: number, fallback: string): string {
  if (typeof v !== 'string') return fallback;
  return v.trim().slice(0, maxLen) || fallback;
}

function safeNum(v: unknown, min: number, max: number, fallback = 0): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'BD';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

const rooms = new Map<string, RoomState>();

// Seed one persistent public Bangladesh Free Flight airspace room so lobbies are immediately joinable
const DEFAULT_ROOM_ID = 'DHAKA1';
rooms.set(DEFAULT_ROOM_ID, {
  id: DEFAULT_ROOM_ID,
  name: 'Bangladesh Open Airspace',
  isPrivate: false,
  hostName: 'BFS ATC',
  maxPlayers: 24,
  weather: 'clear',
  timeOfDay: 'morning',
  createdAt: Date.now(),
  players: new Map(),
});

function serializeRoomInfo(r: RoomState) {
  return {
    id: r.id,
    name: r.name,
    isPrivate: r.isPrivate,
    hostName: r.hostName,
    playerCount: r.players.size,
    maxPlayers: r.maxPlayers,
    weather: r.weather,
    timeOfDay: r.timeOfDay,
    createdAt: r.createdAt,
  };
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: RoomState, payload: unknown): void {
  const msg = JSON.stringify(payload);
  for (const entry of room.players.values()) {
    if (entry.ws.readyState === WebSocket.OPEN) {
      entry.ws.send(msg);
    }
  }
}

function leaveCurrentRoom(playerId: string, roomId: string | null): void {
  if (!roomId) return;
  const room = rooms.get(roomId);
  if (!room) return;
  room.players.delete(playerId);
  broadcastRoom(room, {
    type: 'room_players',
    roomId: room.id,
    players: Array.from(room.players.values()).map((p) => p.state),
  });
  if (room.players.size === 0 && room.id !== DEFAULT_ROOM_ID) {
    rooms.delete(room.id);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, uptimeSec: Math.round(process.uptime()) });
  });

  app.get('/api/rooms', (_req, res) => {
    const publicRooms = Array.from(rooms.values())
      .filter((r) => !r.isPrivate)
      .map(serializeRoomInfo);
    res.json({ rooms: publicRooms });
  });

  // Mount Vite middleware in development or static dist in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/multiplayer' });

  wss.on('connection', (ws: WebSocket) => {
    let clientId = `P-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    let currentRoomId: string | null = null;
    let callsign = 'S2-BFS';
    let aircraftId = 'b737_800';

    sendJson(ws, {
      type: 'connected',
      playerId: clientId,
      rooms: Array.from(rooms.values()).filter((r) => !r.isPrivate).map(serializeRoomInfo),
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'list_rooms') {
        sendJson(ws, {
          type: 'rooms_list',
          rooms: Array.from(rooms.values()).filter((r) => !r.isPrivate).map(serializeRoomInfo),
        });
        return;
      }

      if (type === 'create_room') {
        leaveCurrentRoom(clientId, currentRoomId);
        callsign = safeString(msg.callsign, 16, callsign);
        aircraftId = safeString(msg.aircraftId, 24, aircraftId);
        const roomName = safeString(msg.name, 40, `${callsign} Airspace`);
        const isPrivate = Boolean(msg.isPrivate);
        const weather = VALID_WEATHER.has(msg.weather as WeatherType) ? (msg.weather as WeatherType) : 'clear';
        const timeOfDay = VALID_TIME.has(msg.timeOfDay as TimeOfDayPreset)
          ? (msg.timeOfDay as TimeOfDayPreset)
          : 'morning';

        let roomId = makeRoomCode();
        while (rooms.has(roomId)) roomId = makeRoomCode();

        const room: RoomState = {
          id: roomId,
          name: roomName,
          isPrivate,
          hostName: callsign,
          maxPlayers: 16,
          weather,
          timeOfDay,
          createdAt: Date.now(),
          players: new Map(),
        };
        rooms.set(roomId, room);

        const initialState: PlayerState = {
          id: clientId,
          callsign,
          aircraftId,
          x: 0,
          y: 12,
          z: 0,
          headingDeg: 141,
          pitchDeg: 0,
          rollDeg: 0,
          speedKts: 0,
          gearDown: true,
          flaps: 0,
          updatedAt: Date.now(),
        };
        room.players.set(clientId, { ws, state: initialState });
        currentRoomId = roomId;

        sendJson(ws, {
          type: 'room_joined',
          room: serializeRoomInfo(room),
          players: [initialState],
        });
        return;
      }

      if (type === 'join_room') {
        const reqRoomId = safeString(msg.roomId, 16, '').toUpperCase();
        const room = rooms.get(reqRoomId);
        if (!room) {
          sendJson(ws, { type: 'error', message: `Room ${reqRoomId} not found.` });
          return;
        }
        if (room.players.size >= room.maxPlayers) {
          sendJson(ws, { type: 'error', message: 'Room is full.' });
          return;
        }
        leaveCurrentRoom(clientId, currentRoomId);
        callsign = safeString(msg.callsign, 16, callsign);
        aircraftId = safeString(msg.aircraftId, 24, aircraftId);

        const initialState: PlayerState = {
          id: clientId,
          callsign,
          aircraftId,
          x: 0,
          y: 12,
          z: 0,
          headingDeg: 141,
          pitchDeg: 0,
          rollDeg: 0,
          speedKts: 0,
          gearDown: true,
          flaps: 0,
          updatedAt: Date.now(),
        };
        room.players.set(clientId, { ws, state: initialState });
        currentRoomId = room.id;

        const playerList = Array.from(room.players.values()).map((p) => p.state);
        sendJson(ws, {
          type: 'room_joined',
          room: serializeRoomInfo(room),
          players: playerList,
        });
        broadcastRoom(room, {
          type: 'room_players',
          roomId: room.id,
          players: playerList,
        });
        return;
      }

      if (type === 'leave_room') {
        leaveCurrentRoom(clientId, currentRoomId);
        currentRoomId = null;
        sendJson(ws, { type: 'room_left' });
        return;
      }

      if (type === 'state_update' && currentRoomId) {
        const room = rooms.get(currentRoomId);
        const entry = room?.players.get(clientId);
        if (!room || !entry) return;

        entry.state = {
          id: clientId,
          callsign: safeString(msg.callsign, 16, entry.state.callsign),
          aircraftId: safeString(msg.aircraftId, 24, entry.state.aircraftId),
          x: safeNum(msg.x, -45000, 45000, entry.state.x),
          y: safeNum(msg.y, -20, 20000, entry.state.y),
          z: safeNum(msg.z, -50000, 50000, entry.state.z),
          headingDeg: safeNum(msg.headingDeg, 0, 360, entry.state.headingDeg),
          pitchDeg: safeNum(msg.pitchDeg, -90, 90, entry.state.pitchDeg),
          rollDeg: safeNum(msg.rollDeg, -180, 180, entry.state.rollDeg),
          speedKts: safeNum(msg.speedKts, 0, 1800, entry.state.speedKts),
          gearDown: Boolean(msg.gearDown),
          flaps: Math.round(safeNum(msg.flaps, 0, 3, 0)),
          updatedAt: Date.now(),
        };
        return;
      }

      if (type === 'chat' && currentRoomId) {
        const room = rooms.get(currentRoomId);
        if (!room) return;
        const text = safeString(msg.text, 180, '');
        if (!text) return;
        broadcastRoom(room, {
          type: 'chat',
          message: {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: callsign,
            text,
            timestamp: Date.now(),
          },
        });
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(clientId, currentRoomId);
      currentRoomId = null;
    });
  });

  // Authoritative state broadcast tick at ~12 Hz for active rooms
  setInterval(() => {
    for (const room of rooms.values()) {
      if (room.players.size === 0) continue;
      const players = Array.from(room.players.values()).map((p) => p.state);
      broadcastRoom(room, { type: 'room_players', roomId: room.id, players });
    }
  }, 85);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Bangladesh Flight Simulator server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
