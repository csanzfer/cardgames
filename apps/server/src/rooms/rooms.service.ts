import { randomBytes } from 'node:crypto';
import { Inject, Injectable, Optional, type OnModuleDestroy } from '@nestjs/common';
import {
  chinchonBot,
  chinchonEngine,
  cinquilloBot,
  cinquilloEngine,
  mentirosoBot,
  mentirosoEngine,
  pochaBot,
  pochaEngine,
  type ChinchonAction,
  type ChinchonState,
  type CinquilloAction,
  type CinquilloState,
  type EnginePlayer,
  type GameResult,
  type MentirosoAction,
  type MentirosoState,
  type PochaAction,
  type PochaState,
} from '@cardgames/game-engine';
import {
  ALLOWED_REACTION_IDS,
  DEFAULT_MAX_ROOMS,
  DEFAULT_ROOMS_TIMING,
  DEFAULT_ROOM_CONFIG,
  ROOMS_TIMING_OPTIONS,
  RoomDomainError,
  type AnyGameAction,
  type AnyGameState,
  type AnyPlayerView,
  type CreateRoomPayload,
  type GameStatePayload,
  type JoinRoomPayload,
  type ManageBotsPayload,
  type RoomConfig,
  type RoomPublicState,
  type RoomReactionPayload,
  type RoomRecord,
  type RoomSeat,
  type RoomsTimingOptions,
  type SupportedGameId,
  type UpdateConfigPayload,
} from './room.types.js';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 4;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;
const BOT_NAMES = ['Bot Paco', 'Bot Carmen', 'Bot Manolo', 'Bot Lola'];

export interface RoomsBroadcaster {
  emitRoomState(roomCode: string, state: RoomPublicState): void;
  emitGameStateToSocket(socketId: string, payload: GameStatePayload): void;
}

@Injectable()
export class RoomsService implements OnModuleDestroy {
  private readonly rooms = new Map<string, RoomRecord>();
  private readonly socketToRoom = new Map<string, { roomCode: string; playerId: string }>();
  private readonly turnTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly botTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly reconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly timing: RoomsTimingOptions;
  private readonly maxRooms: number;
  private broadcaster: RoomsBroadcaster | null = null;
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;

  constructor(
    @Optional()
    @Inject(ROOMS_TIMING_OPTIONS)
    timing?: Partial<RoomsTimingOptions>,
  ) {
    this.timing = { ...DEFAULT_ROOMS_TIMING, ...timing };
    const envMaxRooms = Number(process.env.MAX_ROOMS);
    const configuredMaxRooms =
      timing?.maxRooms ??
      (Number.isInteger(envMaxRooms) && envMaxRooms > 0 ? envMaxRooms : DEFAULT_MAX_ROOMS);
    this.maxRooms = configuredMaxRooms;
    this.cleanupInterval = setInterval(() => this.cleanupIdleRooms(), 5 * 60_000);
    this.cleanupInterval.unref?.();
  }

  setBroadcaster(broadcaster: RoomsBroadcaster): void {
    this.broadcaster = broadcaster;
  }

  onModuleDestroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    for (const timer of this.turnTimers.values()) clearTimeout(timer);
    for (const timer of this.botTimers.values()) clearTimeout(timer);
    for (const timer of this.reconnectTimers.values()) clearTimeout(timer);
    this.turnTimers.clear();
    this.botTimers.clear();
    this.reconnectTimers.clear();
  }

  createRoom(
    socketId: string,
    payload: CreateRoomPayload,
  ): { roomCode: string; playerId: string; sessionToken: string; roomState: RoomPublicState } {
    if (this.rooms.size >= this.maxRooms) {
      this.cleanupIdleRooms();
      if (this.rooms.size >= this.maxRooms) {
        throw new RoomDomainError(
          'SERVER_FULL',
          'El servidor ha alcanzado el límite temporal de salas activas. Inténtalo en unos minutos.',
        );
      }
    }

    const safePayload =
      payload && typeof payload === 'object' ? payload : ({} as CreateRoomPayload);
    const nickname = this.normalizeNickname(safePayload.nickname);
    const gameId = safePayload.gameId ?? 'cinquillo';
    if (
      gameId !== 'cinquillo' &&
      gameId !== 'mentiroso' &&
      gameId !== 'chinchon' &&
      gameId !== 'pocha'
    ) {
      throw new RoomDomainError(
        'UNSUPPORTED_GAME',
        'El juego seleccionado aún no está disponible.',
      );
    }

    const roomCode = this.generateUniqueRoomCode();
    const playerId = this.generateId('p');
    const sessionToken = this.generateSessionToken();
    const now = Date.now();

    const hostSeat: RoomSeat = {
      id: playerId,
      name: nickname,
      seatIndex: 0,
      originalIsBot: false,
      isBotControlled: false,
      sessionToken,
      socketId,
      connectionState: 'CONNECTED',
      disconnectedAt: null,
    };

    const config: RoomConfig = {
      allowVoluntaryPass:
        safePayload.config?.allowVoluntaryPass ?? DEFAULT_ROOM_CONFIG.allowVoluntaryPass,
      turnTimerSeconds:
        safePayload.config?.turnTimerSeconds === 30 ? 30 : DEFAULT_ROOM_CONFIG.turnTimerSeconds,
    };

    const room: RoomRecord = {
      roomCode,
      gameId,
      status: 'WAITING',
      hostId: playerId,
      config,
      seats: [hostSeat],
      gameState: null,
      turnDeadlineMs: null,
      createdAt: now,
      lastActivityAt: now,
    };

    this.rooms.set(roomCode, room);
    this.socketToRoom.set(socketId, { roomCode, playerId });

    return {
      roomCode,
      playerId,
      sessionToken,
      roomState: this.toPublicState(room),
    };
  }

  joinRoom(
    socketId: string,
    payload: JoinRoomPayload,
  ): {
    roomCode: string;
    playerId: string;
    sessionToken: string;
    reconnected: boolean;
    replacedSocketId: string | null;
    roomState: RoomPublicState;
    gamePayload: GameStatePayload | null;
  } {
    const safePayload = payload && typeof payload === 'object' ? payload : ({} as JoinRoomPayload);
    const roomCode =
      typeof safePayload.roomCode === 'string' ? safePayload.roomCode.trim().toUpperCase() : '';
    const room = this.rooms.get(roomCode);
    if (!room) {
      throw new RoomDomainError('ROOM_NOT_FOUND', `La sala "${roomCode}" no existe.`);
    }

    room.lastActivityAt = Date.now();

    // 1. Check reconnection via sessionToken
    if (typeof safePayload.sessionToken === 'string' && safePayload.sessionToken.length > 0) {
      const existingSeat = room.seats.find(
        (seat) => !seat.originalIsBot && seat.sessionToken === safePayload.sessionToken,
      );
      if (existingSeat) {
        let replacedSocketId: string | null = null;
        if (existingSeat.socketId && existingSeat.socketId !== socketId) {
          replacedSocketId = existingSeat.socketId;
          this.socketToRoom.delete(existingSeat.socketId);
        }

        const wasBotControlled = existingSeat.isBotControlled;
        this.clearReconnectTimer(roomCode, existingSeat.id);
        existingSeat.socketId = socketId;
        existingSeat.connectionState = 'CONNECTED';
        existingSeat.isBotControlled = false;
        existingSeat.disconnectedAt = null;
        this.socketToRoom.set(socketId, { roomCode, playerId: existingSeat.id });

        // If a bot timer was running for this player's active turn, cancel it and restore human turn timer
        if (
          wasBotControlled &&
          room.status === 'PLAYING' &&
          room.gameState?.players[room.gameState.currentTurnIndex]?.id === existingSeat.id
        ) {
          this.scheduleNextTurnIfNeeded(room);
        }

        return {
          roomCode,
          playerId: existingSeat.id,
          sessionToken: existingSeat.sessionToken!,
          reconnected: true,
          replacedSocketId,
          roomState: this.toPublicState(room),
          gamePayload: this.buildGameStatePayload(room, existingSeat.id),
        };
      }
    }

    // 2. New player joining
    if (room.status !== 'WAITING') {
      throw new RoomDomainError('GAME_ALREADY_STARTED', 'La partida ya ha comenzado.');
    }

    if (room.seats.length >= MAX_PLAYERS) {
      throw new RoomDomainError('ROOM_FULL', 'La sala está llena.');
    }

    const nickname = this.normalizeNickname(safePayload.nickname);
    const playerId = this.generateId('p');
    const sessionToken = this.generateSessionToken();

    const seat: RoomSeat = {
      id: playerId,
      name: nickname,
      seatIndex: this.nextAvailableSeatIndex(room),
      originalIsBot: false,
      isBotControlled: false,
      sessionToken,
      socketId,
      connectionState: 'CONNECTED',
      disconnectedAt: null,
    };

    room.seats.push(seat);
    room.seats.sort((a, b) => a.seatIndex - b.seatIndex);
    this.socketToRoom.set(socketId, { roomCode, playerId });

    return {
      roomCode,
      playerId,
      sessionToken,
      reconnected: false,
      replacedSocketId: null,
      roomState: this.toPublicState(room),
      gamePayload: null,
    };
  }

  updateConfig(socketId: string, payload: UpdateConfigPayload): RoomPublicState {
    const { room, seat } = this.requireSocketContext(socketId);
    this.requireHost(room, seat.id);
    if (room.status !== 'WAITING') {
      throw new RoomDomainError(
        'INVALID_ROOM_STATE',
        'Solo se puede cambiar la configuración en la sala de espera.',
      );
    }
    if (!payload?.config) {
      throw new RoomDomainError('INVALID_CONFIG', 'Configuración no válida.');
    }

    if (typeof payload.config.allowVoluntaryPass === 'boolean') {
      room.config.allowVoluntaryPass = payload.config.allowVoluntaryPass;
    }
    if (payload.config.turnTimerSeconds === 0 || payload.config.turnTimerSeconds === 30) {
      room.config.turnTimerSeconds = payload.config.turnTimerSeconds;
    }

    room.lastActivityAt = Date.now();
    return this.toPublicState(room);
  }

  manageBots(socketId: string, payload: ManageBotsPayload): RoomPublicState {
    const { room, seat } = this.requireSocketContext(socketId);
    this.requireHost(room, seat.id);
    if (room.status !== 'WAITING') {
      throw new RoomDomainError(
        'INVALID_ROOM_STATE',
        'Solo se pueden añadir o quitar bots en la sala de espera.',
      );
    }
    if (!payload || (payload.action !== 'add' && payload.action !== 'remove')) {
      throw new RoomDomainError('INVALID_ACTION', 'Acción de bots no válida.');
    }

    if (payload.action === 'add') {
      if (room.seats.length >= MAX_PLAYERS) {
        throw new RoomDomainError('ROOM_FULL', 'La sala ya tiene el máximo de jugadores.');
      }

      const existingBotNames = new Set(room.seats.map((s) => s.name));
      const botName =
        BOT_NAMES.find((name) => !existingBotNames.has(name)) ?? `Bot ${room.seats.length + 1}`;

      room.seats.push({
        id: this.generateId('bot'),
        name: botName,
        seatIndex: this.nextAvailableSeatIndex(room),
        originalIsBot: true,
        isBotControlled: true,
        sessionToken: null,
        socketId: null,
        connectionState: 'BOT_CONTROLLED',
        disconnectedAt: null,
      });
      room.seats.sort((a, b) => a.seatIndex - b.seatIndex);
    } else if (payload.action === 'remove') {
      const botIndex =
        payload.seatIndex !== undefined
          ? room.seats.findIndex((s) => s.originalIsBot && s.seatIndex === payload.seatIndex)
          : [...room.seats].reverse().findIndex((s) => s.originalIsBot);

      if (botIndex === -1) {
        throw new RoomDomainError('BOT_NOT_FOUND', 'No hay ningún bot para eliminar.');
      }

      const realIndex =
        payload.seatIndex !== undefined ? botIndex : room.seats.length - 1 - botIndex;
      room.seats.splice(realIndex, 1);
    }

    room.lastActivityAt = Date.now();
    return this.toPublicState(room);
  }

  startGame(socketId: string): RoomRecord {
    const { room, seat } = this.requireSocketContext(socketId);
    this.requireHost(room, seat.id);
    if (room.status !== 'WAITING') {
      throw new RoomDomainError('GAME_ALREADY_STARTED', 'La partida ya está en curso.');
    }
    if (room.seats.length < MIN_PLAYERS) {
      throw new RoomDomainError(
        'NOT_ENOUGH_PLAYERS',
        `Se necesitan al menos ${MIN_PLAYERS} participantes para empezar.`,
      );
    }

    this.initializeMatch(room);
    return room;
  }

  applyPlayerAction(socketId: string, action: AnyGameAction | undefined): RoomRecord {
    const { room, seat } = this.requireSocketContext(socketId);
    if (room.status !== 'PLAYING' || !room.gameState) {
      throw new RoomDomainError('GAME_NOT_PLAYING', 'No hay una partida activa.');
    }
    if (!this.isActionShapeValid(room.gameId, action)) {
      throw new RoomDomainError('INVALID_ACTION', 'Jugada no válida.');
    }

    this.executeAction(room, seat.id, action);
    return room;
  }

  requestRematch(socketId: string): RoomRecord {
    const { room, seat } = this.requireSocketContext(socketId);
    if (room.status !== 'FINISHED') {
      throw new RoomDomainError('GAME_NOT_FINISHED', 'La partida aún no ha terminado.');
    }
    // Host or any connected human can trigger rematch
    if (seat.originalIsBot) {
      throw new RoomDomainError('FORBIDDEN', 'Acción no permitida.');
    }

    this.initializeMatch(room);
    return room;
  }

  getReactionPayload(socketId: string, reactionId: unknown): RoomReactionPayload {
    const { room, seat } = this.requireSocketContext(socketId);
    const cleaned = typeof reactionId === 'string' ? reactionId.trim() : '';
    if (!cleaned || !ALLOWED_REACTION_IDS.has(cleaned)) {
      throw new RoomDomainError('INVALID_REACTION', 'Reacción no válida.');
    }

    room.lastActivityAt = Date.now();
    return {
      roomCode: room.roomCode,
      playerId: seat.id,
      reactionId: cleaned,
      timestamp: Date.now(),
    };
  }

  handleDisconnect(socketId: string): RoomPublicState | null {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) {
      return null;
    }

    this.socketToRoom.delete(socketId);
    const room = this.rooms.get(ref.roomCode);
    if (!room) {
      return null;
    }

    const seat = room.seats.find((s) => s.id === ref.playerId);
    if (!seat || seat.socketId !== socketId) {
      return null;
    }

    seat.socketId = null;
    room.lastActivityAt = Date.now();

    if (room.status === 'WAITING') {
      // Remove human from lobby; promote another connected human if host left
      room.seats = room.seats.filter((s) => s.id !== seat.id);
      const remainingHumans = room.seats.filter((s) => !s.originalIsBot);

      if (remainingHumans.length === 0) {
        this.destroyRoom(room.roomCode);
        return null;
      }

      if (room.hostId === seat.id) {
        room.hostId = remainingHumans[0]!.id;
      }

      return this.toPublicState(room);
    }

    // During PLAYING or FINISHED, keep the seat with a grace window for reconnection
    seat.connectionState = 'DISCONNECTED';
    seat.disconnectedAt = Date.now();

    if (room.status === 'PLAYING') {
      this.scheduleReconnectTakeover(room.roomCode, seat.id);
    }

    return this.toPublicState(room);
  }

  getSocketRoomCode(socketId: string): string | null {
    return this.socketToRoom.get(socketId)?.roomCode ?? null;
  }

  broadcastRoomAndGame(room: RoomRecord): void {
    if (!this.broadcaster) {
      return;
    }

    this.broadcaster.emitRoomState(room.roomCode, this.toPublicState(room));

    if (room.gameState) {
      for (const seat of room.seats) {
        if (seat.socketId && seat.connectionState === 'CONNECTED') {
          const payload = this.buildGameStatePayload(room, seat.id);
          if (payload) {
            this.broadcaster.emitGameStateToSocket(seat.socketId, payload);
          }
        }
      }
    }
  }

  toPublicState(room: RoomRecord): RoomPublicState {
    return {
      roomCode: room.roomCode,
      gameId: room.gameId,
      status: room.status,
      hostId: room.hostId,
      config: { ...room.config },
      seats: room.seats.map((seat) => ({
        id: seat.id,
        name: seat.name,
        seatIndex: seat.seatIndex,
        isBot: seat.originalIsBot,
        isBotControlled: seat.isBotControlled,
        connectionState: seat.connectionState,
      })),
      turnDeadlineMs: room.turnDeadlineMs,
    };
  }

  buildGameStatePayload(room: RoomRecord, playerId: string): GameStatePayload | null {
    if (!room.gameState) {
      return null;
    }

    const view = this.getViewForPlayer(room.gameId, room.gameState, playerId);
    const validActions = this.getValidActionsForPlayer(room.gameId, room.gameState, playerId);
    const result = this.getStateResult(room.gameId, room.gameState);

    return {
      roomCode: room.roomCode,
      view,
      validActions,
      result,
      turnDeadlineMs: room.turnDeadlineMs,
    };
  }

  private initializeMatch(room: RoomRecord): void {
    this.clearRoomGameTimers(room.roomCode);

    const enginePlayers: EnginePlayer[] = room.seats.map((seat) => ({
      id: seat.id,
      name: seat.name,
      isBot: seat.isBotControlled,
      seatIndex: seat.seatIndex,
    }));

    room.gameState = this.initGameState(room.gameId, enginePlayers, room.config);
    room.lastActivityAt = Date.now();

    if (this.isStateGameOver(room.gameId, room.gameState)) {
      room.status = 'FINISHED';
      room.turnDeadlineMs = null;
      return;
    }

    room.status = 'PLAYING';
    this.scheduleNextTurnIfNeeded(room);
  }

  private executeAction(room: RoomRecord, playerId: string, action: AnyGameAction): void {
    if (!room.gameState) {
      throw new RoomDomainError('GAME_NOT_PLAYING', 'No hay partida en curso.');
    }

    let nextState: AnyGameState;
    try {
      nextState = this.applyActionToState(room.gameId, room.gameState, playerId, action);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Jugada no válida.';
      throw new RoomDomainError('INVALID_ACTION', message);
    }

    this.clearRoomGameTimers(room.roomCode);
    room.gameState = nextState;
    room.lastActivityAt = Date.now();

    if (this.isStateGameOver(room.gameId, room.gameState)) {
      room.status = 'FINISHED';
      room.turnDeadlineMs = null;
      this.clearAllReconnectTimersForRoom(room.roomCode);
      return;
    }

    this.scheduleNextTurnIfNeeded(room);
  }

  private scheduleNextTurnIfNeeded(room: RoomRecord): void {
    this.clearRoomGameTimers(room.roomCode);

    if (
      room.status !== 'PLAYING' ||
      !room.gameState ||
      this.isStateGameOver(room.gameId, room.gameState)
    ) {
      room.turnDeadlineMs = null;
      return;
    }

    const currentPlayer = room.gameState.players[room.gameState.currentTurnIndex];
    if (!currentPlayer) {
      return;
    }

    const seat = room.seats.find((s) => s.id === currentPlayer.id);
    if (!seat) {
      return;
    }

    // In Chinchón / La Pocha ROUND_END, wait for a connected active human to review the round
    // summary instead of letting a bot immediately auto-advance past the scorecard.
    if (
      (room.gameId === 'chinchon' && (room.gameState as ChinchonState).phase === 'ROUND_END') ||
      (room.gameId === 'pocha' && (room.gameState as PochaState).phase === 'ROUND_END')
    ) {
      const eliminatedIds =
        room.gameId === 'chinchon' ? (room.gameState as ChinchonState).eliminatedIds : [];
      const hasConnectedActiveHuman = room.seats.some(
        (s) =>
          !s.isBotControlled && s.connectionState === 'CONNECTED' && !eliminatedIds.includes(s.id),
      );
      if (hasConnectedActiveHuman) {
        if (room.config.turnTimerSeconds > 0) {
          const durationMs = this.timing.turnTimerOverrideMs ?? room.config.turnTimerSeconds * 1000;
          room.turnDeadlineMs = Date.now() + durationMs;
          const timer = setTimeout(() => {
            this.turnTimers.delete(room.roomCode);
            this.runBotTurn(room.roomCode, currentPlayer.id);
          }, durationMs);
          this.turnTimers.set(room.roomCode, timer);
        } else {
          room.turnDeadlineMs = null;
        }
        return;
      }
    }

    if (seat.isBotControlled) {
      room.turnDeadlineMs = null;
      const delay = this.randomBotDelayMs();
      const timer = setTimeout(() => {
        this.botTimers.delete(room.roomCode);
        this.runBotTurn(room.roomCode, seat.id);
      }, delay);
      this.botTimers.set(room.roomCode, timer);
      return;
    }

    // Human turn: optionally start turn timer
    if (room.config.turnTimerSeconds > 0) {
      const durationMs = this.timing.turnTimerOverrideMs ?? room.config.turnTimerSeconds * 1000;
      room.turnDeadlineMs = Date.now() + durationMs;
      const timer = setTimeout(() => {
        this.turnTimers.delete(room.roomCode);
        this.runBotTurn(room.roomCode, seat.id);
      }, durationMs);
      this.turnTimers.set(room.roomCode, timer);
    } else {
      room.turnDeadlineMs = null;
    }
  }

  private runBotTurn(roomCode: string, expectedPlayerId: string): void {
    const room = this.rooms.get(roomCode);
    if (!room || room.status !== 'PLAYING' || !room.gameState) {
      return;
    }

    const currentPlayer = room.gameState.players[room.gameState.currentTurnIndex];
    if (!currentPlayer || currentPlayer.id !== expectedPlayerId) {
      return;
    }

    const chosen = this.chooseBotMove(room.gameId, room.gameState, expectedPlayerId);
    if (!chosen) {
      return;
    }

    this.executeAction(room, expectedPlayerId, chosen);
    this.broadcastRoomAndGame(room);
  }

  private isActionShapeValid(
    gameId: SupportedGameId,
    action: AnyGameAction | undefined,
  ): action is AnyGameAction {
    if (!action || typeof action !== 'object') {
      return false;
    }
    if (gameId === 'cinquillo') {
      if (action.type === 'PASS') return true;
      if (action.type === 'PLAY_CARD') {
        return typeof action.cardId === 'string' && action.cardId.length > 0;
      }
      return false;
    }
    if (gameId === 'chinchon') {
      if (
        action.type === 'DRAW_DECK' ||
        action.type === 'DRAW_DISCARD' ||
        action.type === 'NEXT_ROUND'
      ) {
        return true;
      }
      if (action.type === 'DISCARD' || action.type === 'CLOSE_ROUND') {
        return typeof action.cardId === 'string' && action.cardId.length > 0;
      }
      return false;
    }
    if (gameId === 'pocha') {
      if (action.type === 'NEXT_ROUND') {
        return true;
      }
      if (action.type === 'PLACE_BID') {
        return typeof action.bid === 'number' && Number.isInteger(action.bid);
      }
      if (action.type === 'PLAY_CARD') {
        return typeof action.cardId === 'string' && action.cardId.length > 0;
      }
      return false;
    }
    if (action.type === 'CALL_LIAR' || action.type === 'ACCEPT_WIN') {
      return true;
    }
    if (action.type === 'PLAY_CARDS') {
      return (
        Array.isArray(action.cardIds) &&
        action.cardIds.length >= 1 &&
        action.cardIds.length <= 4 &&
        action.cardIds.every((id) => typeof id === 'string' && id.length > 0) &&
        typeof action.declaredRank === 'number' &&
        Number.isInteger(action.declaredRank)
      );
    }
    return false;
  }

  private initGameState(
    gameId: SupportedGameId,
    players: readonly EnginePlayer[],
    config: RoomConfig,
  ): AnyGameState {
    if (gameId === 'mentiroso') {
      return mentirosoEngine.init(players, { deckSize: 40, maxCardsPerPlay: 4 });
    }
    if (gameId === 'chinchon') {
      return chinchonEngine.init(players, { targetScore: 100, maxClosePoints: 3 });
    }
    if (gameId === 'pocha') {
      return pochaEngine.init(players, { deckSize: 40, maxHandSize: 5 });
    }
    return cinquilloEngine.init(players, {
      allowVoluntaryPass: config.allowVoluntaryPass,
      deckSize: 40,
    });
  }

  private applyActionToState(
    gameId: SupportedGameId,
    state: AnyGameState,
    playerId: string,
    action: AnyGameAction,
  ): AnyGameState {
    if (gameId === 'mentiroso') {
      return mentirosoEngine.applyAction(
        state as MentirosoState,
        playerId,
        action as MentirosoAction,
      );
    }
    if (gameId === 'chinchon') {
      return chinchonEngine.applyAction(state as ChinchonState, playerId, action as ChinchonAction);
    }
    if (gameId === 'pocha') {
      return pochaEngine.applyAction(state as PochaState, playerId, action as PochaAction);
    }
    return cinquilloEngine.applyAction(
      state as CinquilloState,
      playerId,
      action as CinquilloAction,
    );
  }

  private getViewForPlayer(
    gameId: SupportedGameId,
    state: AnyGameState,
    playerId: string,
  ): AnyPlayerView {
    if (gameId === 'mentiroso') {
      return mentirosoEngine.getPlayerView(state as MentirosoState, playerId);
    }
    if (gameId === 'chinchon') {
      return chinchonEngine.getPlayerView(state as ChinchonState, playerId);
    }
    if (gameId === 'pocha') {
      return pochaEngine.getPlayerView(state as PochaState, playerId);
    }
    return cinquilloEngine.getPlayerView(state as CinquilloState, playerId);
  }

  private getValidActionsForPlayer(
    gameId: SupportedGameId,
    state: AnyGameState,
    playerId: string,
  ): AnyGameAction[] {
    if (gameId === 'mentiroso') {
      return mentirosoEngine.getValidActions(state as MentirosoState, playerId);
    }
    if (gameId === 'chinchon') {
      return chinchonEngine.getValidActions(state as ChinchonState, playerId);
    }
    if (gameId === 'pocha') {
      return pochaEngine.getValidActions(state as PochaState, playerId);
    }
    return cinquilloEngine.getValidActions(state as CinquilloState, playerId);
  }

  private isStateGameOver(gameId: SupportedGameId, state: AnyGameState): boolean {
    if (gameId === 'mentiroso') {
      return mentirosoEngine.isGameOver(state as MentirosoState);
    }
    if (gameId === 'chinchon') {
      return chinchonEngine.isGameOver(state as ChinchonState);
    }
    if (gameId === 'pocha') {
      return pochaEngine.isGameOver(state as PochaState);
    }
    return cinquilloEngine.isGameOver(state as CinquilloState);
  }

  private getStateResult(gameId: SupportedGameId, state: AnyGameState): GameResult | null {
    if (gameId === 'mentiroso') {
      return mentirosoEngine.getResult(state as MentirosoState);
    }
    if (gameId === 'chinchon') {
      return chinchonEngine.getResult(state as ChinchonState);
    }
    if (gameId === 'pocha') {
      return pochaEngine.getResult(state as PochaState);
    }
    return cinquilloEngine.getResult(state as CinquilloState);
  }

  private chooseBotMove(
    gameId: SupportedGameId,
    state: AnyGameState,
    playerId: string,
  ): AnyGameAction | null {
    if (gameId === 'mentiroso') {
      const mState = state as MentirosoState;
      const view = mentirosoEngine.getPlayerView(mState, playerId);
      const valid = mentirosoEngine.getValidActions(mState, playerId);
      return valid.length > 0 ? mentirosoBot.chooseAction(view, valid) : null;
    }
    if (gameId === 'chinchon') {
      const chState = state as ChinchonState;
      const view = chinchonEngine.getPlayerView(chState, playerId);
      const valid = chinchonEngine.getValidActions(chState, playerId);
      return valid.length > 0 ? chinchonBot.chooseAction(view, valid) : null;
    }
    if (gameId === 'pocha') {
      const pState = state as PochaState;
      const view = pochaEngine.getPlayerView(pState, playerId);
      const valid = pochaEngine.getValidActions(pState, playerId);
      return valid.length > 0 ? pochaBot.chooseAction(view, valid) : null;
    }
    const cState = state as CinquilloState;
    const view = cinquilloEngine.getPlayerView(cState, playerId);
    const valid = cinquilloEngine.getValidActions(cState, playerId);
    return valid.length > 0 ? cinquilloBot.chooseAction(view, valid) : null;
  }

  private scheduleReconnectTakeover(roomCode: string, playerId: string): void {
    this.clearReconnectTimer(roomCode, playerId);
    const key = `${roomCode}:${playerId}`;

    const timer = setTimeout(() => {
      this.reconnectTimers.delete(key);
      const room = this.rooms.get(roomCode);
      if (!room || room.status !== 'PLAYING') {
        return;
      }

      const seat = room.seats.find((s) => s.id === playerId);
      if (!seat || seat.connectionState !== 'DISCONNECTED') {
        return;
      }

      seat.connectionState = 'BOT_CONTROLLED';
      seat.isBotControlled = true;

      // If it's currently this player's turn (or the game is paused at ROUND_END waiting for
      // a connected human), let the bot take over immediately.
      const currentPlayer = room.gameState?.players[room.gameState.currentTurnIndex];
      const isRoundEndPause =
        (room.gameId === 'chinchon' && (room.gameState as ChinchonState)?.phase === 'ROUND_END') ||
        (room.gameId === 'pocha' && (room.gameState as PochaState)?.phase === 'ROUND_END');
      if (currentPlayer?.id === playerId || isRoundEndPause) {
        this.scheduleNextTurnIfNeeded(room);
      }

      this.broadcastRoomAndGame(room);
    }, this.timing.reconnectGraceMs);

    this.reconnectTimers.set(key, timer);
  }

  private clearReconnectTimer(roomCode: string, playerId: string): void {
    const key = `${roomCode}:${playerId}`;
    const existing = this.reconnectTimers.get(key);
    if (existing) {
      clearTimeout(existing);
      this.reconnectTimers.delete(key);
    }
  }

  private clearAllReconnectTimersForRoom(roomCode: string): void {
    for (const [key, timer] of this.reconnectTimers.entries()) {
      if (key.startsWith(`${roomCode}:`)) {
        clearTimeout(timer);
        this.reconnectTimers.delete(key);
      }
    }
  }

  private clearRoomGameTimers(roomCode: string): void {
    const turnTimer = this.turnTimers.get(roomCode);
    if (turnTimer) {
      clearTimeout(turnTimer);
      this.turnTimers.delete(roomCode);
    }

    const botTimer = this.botTimers.get(roomCode);
    if (botTimer) {
      clearTimeout(botTimer);
      this.botTimers.delete(roomCode);
    }
  }

  private destroyRoom(roomCode: string): void {
    this.clearRoomGameTimers(roomCode);
    this.clearAllReconnectTimersForRoom(roomCode);
    this.rooms.delete(roomCode);
  }

  private cleanupIdleRooms(): void {
    const cutoff = Date.now() - this.timing.roomIdleTtlMs;
    for (const [roomCode, room] of this.rooms.entries()) {
      const hasConnectedHumans = room.seats.some(
        (s) => !s.originalIsBot && s.connectionState === 'CONNECTED',
      );
      if (!hasConnectedHumans && room.lastActivityAt < cutoff) {
        this.destroyRoom(roomCode);
      }
    }
  }

  private requireSocketContext(socketId: string): { room: RoomRecord; seat: RoomSeat } {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) {
      throw new RoomDomainError('NOT_IN_ROOM', 'No estás conectado a ninguna sala.');
    }

    const room = this.rooms.get(ref.roomCode);
    if (!room) {
      throw new RoomDomainError('ROOM_NOT_FOUND', 'La sala ya no existe.');
    }

    const seat = room.seats.find((s) => s.id === ref.playerId);
    if (!seat) {
      throw new RoomDomainError('PLAYER_NOT_FOUND', 'Jugador no encontrado en la sala.');
    }

    return { room, seat };
  }

  private requireHost(room: RoomRecord, playerId: string): void {
    if (room.hostId !== playerId) {
      throw new RoomDomainError('HOST_ONLY', 'Solo el anfitrión puede realizar esta acción.');
    }
  }

  private normalizeNickname(raw: unknown): string {
    const trimmed = typeof raw === 'string' ? raw.trim().slice(0, 20) : '';
    if (trimmed.length < 2) {
      throw new RoomDomainError('INVALID_NICKNAME', 'El apodo debe tener al menos 2 caracteres.');
    }
    return trimmed;
  }

  private nextAvailableSeatIndex(room: RoomRecord): number {
    const used = new Set(room.seats.map((s) => s.seatIndex));
    for (let i = 0; i < MAX_PLAYERS; i += 1) {
      if (!used.has(i)) {
        return i;
      }
    }
    return room.seats.length;
  }

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      let code = '';
      const bytes = randomBytes(ROOM_CODE_LENGTH);
      for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
        code += ROOM_CODE_ALPHABET[bytes[i]! % ROOM_CODE_ALPHABET.length];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new RoomDomainError('CODE_GENERATION_FAILED', 'No se pudo generar un código de sala.');
  }

  private generateId(prefix: string): string {
    return `${prefix}_${randomBytes(8).toString('hex')}`;
  }

  private generateSessionToken(): string {
    return `tok_${randomBytes(24).toString('hex')}`;
  }

  private randomBotDelayMs(): number {
    const { botDelayMinMs, botDelayMaxMs } = this.timing;
    if (botDelayMaxMs <= botDelayMinMs) {
      return botDelayMinMs;
    }
    return botDelayMinMs + Math.floor(Math.random() * (botDelayMaxMs - botDelayMinMs + 1));
  }
}
