import type {
  ChinchonAction,
  ChinchonPlayerView,
  ChinchonState,
  CinquilloAction,
  CinquilloPlayerView,
  CinquilloState,
  GameId,
  GameResult,
  MentirosoAction,
  MentirosoPlayerView,
  MentirosoState,
  PochaAction,
  PochaPlayerView,
  PochaState,
} from '@cardgames/game-engine';

export type SupportedGameId = 'cinquillo' | 'mentiroso' | 'chinchon' | 'pocha';
export type AnyGameState = CinquilloState | MentirosoState | ChinchonState | PochaState;
export type AnyPlayerView =
  CinquilloPlayerView | MentirosoPlayerView | ChinchonPlayerView | PochaPlayerView;
export type AnyGameAction = CinquilloAction | MentirosoAction | ChinchonAction | PochaAction;

export type RoomStatus = 'WAITING' | 'PLAYING' | 'FINISHED';
export type SeatConnectionState = 'CONNECTED' | 'DISCONNECTED' | 'BOT_CONTROLLED';

export interface RoomConfig {
  allowVoluntaryPass: boolean;
  /** 0 = sin límite, 30 = 30 segundos por turno */
  turnTimerSeconds: 0 | 30;
}

export const DEFAULT_ROOM_CONFIG: RoomConfig = {
  allowVoluntaryPass: false,
  turnTimerSeconds: 0,
};

export interface RoomSeat {
  id: string;
  name: string;
  seatIndex: number;
  /** True if this seat was created as a bot originally */
  originalIsBot: boolean;
  /** True when currently controlled by bot (original bot or disconnected human after grace period) */
  isBotControlled: boolean;
  sessionToken: string | null;
  socketId: string | null;
  connectionState: SeatConnectionState;
  disconnectedAt: number | null;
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

export interface RoomRecord {
  roomCode: string;
  gameId: SupportedGameId;
  status: RoomStatus;
  hostId: string;
  config: RoomConfig;
  seats: RoomSeat[];
  gameState: AnyGameState | null;
  turnDeadlineMs: number | null;
  createdAt: number;
  lastActivityAt: number;
}

export interface GameStatePayload {
  roomCode: string;
  view: AnyPlayerView;
  validActions: AnyGameAction[];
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

export interface CreateRoomPayload {
  nickname: string;
  gameId?: GameId;
  config?: Partial<RoomConfig>;
}

export interface JoinRoomPayload {
  roomCode: string;
  nickname: string;
  sessionToken?: string;
}

export interface UpdateConfigPayload {
  config: Partial<RoomConfig>;
}

export interface ManageBotsPayload {
  action: 'add' | 'remove';
  seatIndex?: number;
}

export interface GameActionPayload {
  action: AnyGameAction;
}

export interface ReactionPayload {
  reactionId: string;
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

export interface RoomsTimingOptions {
  botDelayMinMs: number;
  botDelayMaxMs: number;
  reconnectGraceMs: number;
  roomIdleTtlMs: number;
  /** Maximum concurrent rooms kept in memory to protect against memory exhaustion */
  maxRooms?: number;
  /** Optional override in ms for the 30s turn timer (useful in integration tests) */
  turnTimerOverrideMs?: number;
}

export const DEFAULT_MAX_ROOMS = 500;

export const ALLOWED_REACTION_IDS: ReadonlySet<string> = new Set([
  // Classic theme
  '👏',
  '🔥',
  '😅',
  '😈',
  '😤',
  '¡Buena!',
  // Pirate theme
  '🏴‍☠️',
  '🍺',
  '💰',
  '🦜',
  '⚓',
  '¡Al abordaje!',
]);

export const DEFAULT_ROOMS_TIMING: RoomsTimingOptions = {
  botDelayMinMs: 700,
  botDelayMaxMs: 1300,
  reconnectGraceMs: 60_000,
  roomIdleTtlMs: 30 * 60_000,
  maxRooms: DEFAULT_MAX_ROOMS,
};

export const ROOMS_TIMING_OPTIONS = Symbol('ROOMS_TIMING_OPTIONS');

export class RoomDomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'RoomDomainError';
  }
}
