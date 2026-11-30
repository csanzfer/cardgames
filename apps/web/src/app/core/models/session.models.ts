import type {
  CinquilloAction,
  CinquilloPlayerView,
  GameId,
  GameResult,
} from '@cardgames/game-engine';

export type GameMode = 'idle' | 'local' | 'online';
export type RoomStatus = 'WAITING' | 'PLAYING' | 'FINISHED';
export type SeatConnectionState = 'CONNECTED' | 'DISCONNECTED' | 'BOT_CONTROLLED';

export interface RoomConfig {
  allowVoluntaryPass: boolean;
  turnTimerSeconds: 0 | 30;
}

export interface RoomPublicSeat {
  id: string;
  name: string;
  seatIndex: number;
  isBot: boolean;
  isBotControlled: boolean;
  connectionState: SeatConnectionState;
}

export interface RoomPublicState {
  roomCode: string;
  gameId: GameId;
  status: RoomStatus;
  hostId: string;
  config: RoomConfig;
  seats: RoomPublicSeat[];
  turnDeadlineMs: number | null;
}

export interface GameStatePayload {
  roomCode: string;
  view: CinquilloPlayerView;
  validActions: CinquilloAction[];
  result: GameResult | null;
  turnDeadlineMs: number | null;
}

export interface RoomReactionPayload {
  roomCode: string;
  playerId: string;
  reactionId: string;
  timestamp: number;
}

export interface RoomErrorPayload {
  code: string;
  message: string;
}

export interface RoomAckOk<T = Record<string, unknown>> {
  ok: true;
  data: T;
}

export interface RoomAckError {
  ok: false;
  error: RoomErrorPayload;
}

export type RoomAck<T = Record<string, unknown>> = RoomAckOk<T> | RoomAckError;

export interface ActiveReaction {
  playerId: string;
  reactionId: string;
  timestamp: number;
}

export const QUICK_REACTIONS = [
  { id: '👏', label: 'Aplauso' },
  { id: '🔥', label: 'Fuego' },
  { id: '😅', label: 'Uf' },
  { id: '😈', label: 'Cabrón' },
  { id: '😤', label: 'Bloqueado' },
  { id: '¡Buena!', label: '¡Buena!' },
] as const;
