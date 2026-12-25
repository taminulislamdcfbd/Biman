import { ChatMessage, FlightTelemetry, MultiplayerPlayer, MultiplayerRoomInfo, TimeOfDayPreset, WeatherType } from '../types/sim';

export interface MultiplayerEvents {
  onStatusChange: (status: 'disconnected' | 'connecting' | 'connected') => void;
  onRoomsList: (rooms: MultiplayerRoomInfo[]) => void;
  onRoomJoined: (room: MultiplayerRoomInfo, players: MultiplayerPlayer[]) => void;
  onRoomLeft: () => void;
  onPlayersUpdate: (players: MultiplayerPlayer[]) => void;
  onChatMessage: (msg: ChatMessage) => void;
  onError: (msg: string) => void;
  onSelfId: (id: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private events: MultiplayerEvents;
  private selfId = '';
  private currentRoom: MultiplayerRoomInfo | null = null;

  constructor(events: MultiplayerEvents) {
    this.events = events;
  }

  public getPlayerId(): string {
    return this.selfId;
  }

  public getCurrentRoom(): MultiplayerRoomInfo | null {
    return this.currentRoom;
  }

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.events.onStatusChange('connecting');
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/multiplayer`;
    try {
      this.ws = new WebSocket(url);
    } catch {
      this.events.onStatusChange('disconnected');
      this.events.onError('Could not connect to multiplayer server.');
      return;
    }

    this.ws.onopen = () => {
      this.events.onStatusChange('connected');
    };

    this.ws.onmessage = (evt) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(String(evt.data));
      } catch {
        return;
      }

      switch (data.type) {
        case 'connected':
          this.selfId = String(data.playerId || '');
          this.events.onSelfId(this.selfId);
          if (Array.isArray(data.rooms)) {
            this.events.onRoomsList(data.rooms as MultiplayerRoomInfo[]);
          }
          break;
        case 'rooms_list':
          if (Array.isArray(data.rooms)) {
            this.events.onRoomsList(data.rooms as MultiplayerRoomInfo[]);
          }
          break;
        case 'room_joined':
          this.currentRoom = data.room as MultiplayerRoomInfo;
          this.events.onRoomJoined(this.currentRoom, (data.players as MultiplayerPlayer[]) || []);
          break;
        case 'room_left':
          this.currentRoom = null;
          this.events.onRoomLeft();
          break;
        case 'room_players':
          if (Array.isArray(data.players)) {
            this.events.onPlayersUpdate(data.players as MultiplayerPlayer[]);
          }
          break;
        case 'chat':
          if (data.message) {
            this.events.onChatMessage(data.message as ChatMessage);
          }
          break;
        case 'error':
          this.events.onError(String(data.message || 'Multiplayer error'));
          break;
      }
    };

    this.ws.onerror = () => {
      this.events.onError('WebSocket connection error.');
    };

    this.ws.onclose = () => {
      this.events.onStatusChange('disconnected');
      this.ws = null;
    };
  }

  private send(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public refreshRooms(): void {
    this.send({ type: 'list_rooms' });
  }

  public createRoom(params: {
    name: string;
    isPrivate: boolean;
    callsign: string;
    aircraftId: string;
    weather: WeatherType;
    timeOfDay: TimeOfDayPreset;
  }): void {
    this.send({ type: 'create_room', ...params });
  }

  public joinRoom(roomId: string, callsign: string, aircraftId: string): void {
    this.send({ type: 'join_room', roomId, callsign, aircraftId });
  }

  public leaveRoom(): void {
    this.send({ type: 'leave_room' });
    this.currentRoom = null;
  }

  public sendState(t: FlightTelemetry, callsign: string, aircraftId: string): void {
    if (!this.currentRoom) return;
    this.send({
      type: 'state_update',
      callsign,
      aircraftId,
      x: t.x,
      y: t.y,
      z: t.z,
      headingDeg: t.headingDeg,
      pitchDeg: t.pitchDeg,
      rollDeg: t.rollDeg,
      speedKts: t.airspeedKts,
      gearDown: t.gearDown,
      flaps: t.flaps,
    });
  }

  public sendChat(text: string): void {
    if (!this.currentRoom) return;
    this.send({ type: 'chat', text });
  }

  public disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.currentRoom = null;
  }
}
