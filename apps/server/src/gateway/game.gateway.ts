import { Inject } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayDisconnect,
  type OnGatewayInit,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { getCorsOrigin } from '../config/cors.js';
import {
  RoomDomainError,
  type CreateRoomPayload,
  type GameActionPayload,
  type GameStatePayload,
  type JoinRoomPayload,
  type ManageBotsPayload,
  type ReactionPayload,
  type RoomAck,
  type RoomErrorPayload,
  type RoomPublicState,
  type UpdateConfigPayload,
} from '../rooms/room.types.js';
import { RoomsService } from '../rooms/rooms.service.js';

interface RateLimitRule {
  maxHits: number;
  windowMs: number;
}

const RATE_LIMITS: Record<string, RateLimitRule> = {
  'room:create': { maxHits: 10, windowMs: 60_000 },
  'room:join': { maxHits: 20, windowMs: 60_000 },
  'room:reaction': { maxHits: 8, windowMs: 10_000 },
  'game:action': { maxHits: 30, windowMs: 10_000 },
  default: { maxHits: 30, windowMs: 10_000 },
};

@WebSocketGateway({
  cors: {
    origin: getCorsOrigin(),
  },
  maxHttpBufferSize: 16_384,
})
export class GameGateway implements OnGatewayInit, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly rateBuckets = new Map<string, Map<string, number[]>>();

  constructor(@Inject(RoomsService) private readonly roomsService: RoomsService) {}

  afterInit(): void {
    this.roomsService.setBroadcaster({
      emitRoomState: (roomCode: string, state: RoomPublicState) => {
        this.server.to(roomCode).emit('room:state', state);
      },
      emitGameStateToSocket: (socketId: string, payload: GameStatePayload) => {
        this.server.to(socketId).emit('game:state', payload);
      },
    });
  }

  handleDisconnect(client: Socket): void {
    this.rateBuckets.delete(client.id);
    const roomCode = this.roomsService.getSocketRoomCode(client.id);
    const updatedState = this.roomsService.handleDisconnect(client.id);
    if (roomCode && updatedState) {
      this.server.to(roomCode).emit('room:state', updatedState);
    }
  }

  @SubscribeMessage('room:create')
  async handleCreateRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: CreateRoomPayload,
  ): Promise<RoomAck<{ roomCode: string; playerId: string; sessionToken: string }>> {
    try {
      this.enforceRateLimit(client.id, 'room:create');
      await this.detachFromPreviousRoom(client);
      const result = this.roomsService.createRoom(client.id, payload);
      await client.join(result.roomCode);
      this.server.to(result.roomCode).emit('room:state', result.roomState);

      return {
        ok: true,
        data: {
          roomCode: result.roomCode,
          playerId: result.playerId,
          sessionToken: result.sessionToken,
        },
      };
    } catch (error) {
      return this.handleError(client, error);
    }
  }

  @SubscribeMessage('room:join')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: JoinRoomPayload,
  ): Promise<
    RoomAck<{ roomCode: string; playerId: string; sessionToken: string; reconnected: boolean }>
  > {
    try {
      this.enforceRateLimit(client.id, 'room:join');
      const targetCode =
        typeof payload?.roomCode === 'string' ? payload.roomCode.trim().toUpperCase() : '';
      await this.detachFromPreviousRoom(client, targetCode);
      const result = this.roomsService.joinRoom(client.id, payload);

      if (result.replacedSocketId) {
        const replacedSocket = this.server.sockets.sockets.get(result.replacedSocketId);
        if (replacedSocket) {
          await replacedSocket.leave(result.roomCode);
        }
      }

      await client.join(result.roomCode);
      this.server.to(result.roomCode).emit('room:state', result.roomState);

      if (result.gamePayload) {
        client.emit('game:state', result.gamePayload);
      }

      return {
        ok: true,
        data: {
          roomCode: result.roomCode,
          playerId: result.playerId,
          sessionToken: result.sessionToken,
          reconnected: result.reconnected,
        },
      };
    } catch (error) {
      return this.handleError(client, error);
    }
  }

  @SubscribeMessage('room:update_config')
  handleUpdateConfig(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: UpdateConfigPayload,
  ): RoomAck<{ updated: true }> {
    try {
      this.enforceRateLimit(client.id, 'default');
      const updatedState = this.roomsService.updateConfig(client.id, payload);
      this.server.to(updatedState.roomCode).emit('room:state', updatedState);
      return { ok: true, data: { updated: true } };
    } catch (error) {
      return this.handleError(client, error);
    }
  }

  @SubscribeMessage('room:manage_bots')
  handleManageBots(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: ManageBotsPayload,
  ): RoomAck<{ updated: true }> {
    try {
      this.enforceRateLimit(client.id, 'default');
      const updatedState = this.roomsService.manageBots(client.id, payload);
      this.server.to(updatedState.roomCode).emit('room:state', updatedState);
      return { ok: true, data: { updated: true } };
    } catch (error) {
      return this.handleError(client, error);
    }
  }

  @SubscribeMessage('room:start')
  handleStartGame(@ConnectedSocket() client: Socket): RoomAck<{ started: true }> {
    try {
      this.enforceRateLimit(client.id, 'default');
      const room = this.roomsService.startGame(client.id);
      this.roomsService.broadcastRoomAndGame(room);
      return { ok: true, data: { started: true } };
    } catch (error) {
      return this.handleError(client, error);
    }
  }

  @SubscribeMessage('game:action')
  handleGameAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: GameActionPayload | undefined,
  ): RoomAck<{ applied: true }> {
    try {
      this.enforceRateLimit(client.id, 'game:action');
      const room = this.roomsService.applyPlayerAction(client.id, payload?.action);
      this.roomsService.broadcastRoomAndGame(room);
      return { ok: true, data: { applied: true } };
    } catch (error) {
      return this.handleError(client, error);
    }
  }

  @SubscribeMessage('room:reaction')
  handleReaction(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: ReactionPayload | undefined,
  ): RoomAck<{ sent: true }> {
    try {
      this.enforceRateLimit(client.id, 'room:reaction');
      const reaction = this.roomsService.getReactionPayload(client.id, payload?.reactionId ?? '');
      this.server.to(reaction.roomCode).emit('room:reaction', reaction);
      return { ok: true, data: { sent: true } };
    } catch (error) {
      return this.handleError(client, error);
    }
  }

  @SubscribeMessage('room:rematch')
  handleRematch(@ConnectedSocket() client: Socket): RoomAck<{ started: true }> {
    try {
      this.enforceRateLimit(client.id, 'default');
      const room = this.roomsService.requestRematch(client.id);
      this.roomsService.broadcastRoomAndGame(room);
      return { ok: true, data: { started: true } };
    } catch (error) {
      return this.handleError(client, error);
    }
  }

  private enforceRateLimit(socketId: string, event: string): void {
    const rule = RATE_LIMITS[event] ?? RATE_LIMITS['default']!;
    const now = Date.now();
    const cutoff = now - rule.windowMs;

    let socketBuckets = this.rateBuckets.get(socketId);
    if (!socketBuckets) {
      socketBuckets = new Map<string, number[]>();
      this.rateBuckets.set(socketId, socketBuckets);
    }

    const recent = (socketBuckets.get(event) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= rule.maxHits) {
      socketBuckets.set(event, recent);
      throw new RoomDomainError(
        'RATE_LIMITED',
        'Demasiadas peticiones seguidas. Espera unos segundos.',
      );
    }

    recent.push(now);
    socketBuckets.set(event, recent);
  }

  private async detachFromPreviousRoom(client: Socket, exceptRoomCode?: string): Promise<void> {
    const prevRoomCode = this.roomsService.getSocketRoomCode(client.id);
    if (!prevRoomCode || prevRoomCode === exceptRoomCode) {
      return;
    }

    const updatedPrevState = this.roomsService.handleDisconnect(client.id);
    await client.leave(prevRoomCode);
    if (updatedPrevState) {
      this.server.to(prevRoomCode).emit('room:state', updatedPrevState);
    }
  }

  private handleError(client: Socket, error: unknown): RoomAck<never> {
    const payload: RoomErrorPayload =
      error instanceof RoomDomainError
        ? { code: error.code, message: error.message }
        : { code: 'INTERNAL_ERROR', message: 'Error interno del servidor.' };

    client.emit('room:error', payload);
    return { ok: false, error: payload };
  }
}
