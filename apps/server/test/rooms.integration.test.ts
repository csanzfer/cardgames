import 'reflect-metadata';
import type { AddressInfo } from 'node:net';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { io, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HealthController } from '../src/app.module.js';
import { GameGateway } from '../src/gateway/game.gateway.js';
import {
  ROOMS_TIMING_OPTIONS,
  type GameStatePayload,
  type RoomAck,
  type RoomErrorPayload,
  type RoomPublicState,
  type RoomReactionPayload,
} from '../src/rooms/room.types.js';
import { RoomsService } from '../src/rooms/rooms.service.js';

@Module({
  controllers: [HealthController],
  providers: [
    {
      provide: ROOMS_TIMING_OPTIONS,
      useValue: {
        botDelayMinMs: 15,
        botDelayMaxMs: 25,
        reconnectGraceMs: 120,
        roomIdleTtlMs: 60_000,
        turnTimerOverrideMs: 120,
      },
    },
    RoomsService,
    GameGateway,
  ],
})
class FastTestAppModule {}

function emitWithAck<T>(socket: Socket, event: string, payload?: unknown): Promise<RoomAck<T>> {
  return new Promise((resolve) => {
    socket.emit(event, payload ?? {}, (response: RoomAck<T>) => resolve(response));
  });
}

function waitForEvent<T>(
  socket: Socket,
  event: string,
  predicate?: (data: T) => boolean,
  timeoutMs = 3000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, listener);
      reject(new Error(`Timed out waiting for event "${event}"`));
    }, timeoutMs);

    const listener = (data: T) => {
      if (!predicate || predicate(data)) {
        clearTimeout(timer);
        socket.off(event, listener);
        resolve(data);
      }
    };

    socket.on(event, listener);
  });
}

describe('Server WebSocket Integration (Rooms & Cinquillo)', () => {
  let app: INestApplication;
  let baseUrl: string;
  const openSockets: Socket[] = [];

  async function connectClient(): Promise<Socket> {
    const socket = io(baseUrl, {
      transports: ['websocket'],
      forceNew: true,
    });
    openSockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', (err) => reject(err));
    });
    return socket;
  }

  beforeEach(async () => {
    app = await NestFactory.create(FastTestAppModule, { logger: false });
    await app.listen(0);
    const address = app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    for (const s of openSockets) {
      s.disconnect();
    }
    openSockets.length = 0;
    await app.close();
  });

  it('creates a room, configures cabrón mode, joins a second player, starts, and plays valid/invalid actions', async () => {
    const host = await connectClient();
    const guest = await connectClient();

    const created = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
    }>(host, 'room:create', { nickname: 'Carlos' });

    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const { roomCode, playerId: hostId } = created.data;

    // Update config to Cinquillo cabrón
    const updated = await emitWithAck(host, 'room:update_config', {
      config: { allowVoluntaryPass: true },
    });
    expect(updated.ok).toBe(true);

    // Join second player
    const joined = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
      reconnected: boolean;
    }>(guest, 'room:join', { roomCode, nickname: 'Lucía' });

    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    expect(joined.data.reconnected).toBe(false);

    // Start game and capture each player's personalized game:state
    const hostStatePromise = waitForEvent<GameStatePayload>(host, 'game:state');
    const guestStatePromise = waitForEvent<GameStatePayload>(guest, 'game:state');

    const started = await emitWithAck(host, 'room:start');
    expect(started.ok).toBe(true);

    const [hostState, guestState] = await Promise.all([hostStatePromise, guestStatePromise]);

    // Hidden information check: each player gets 20 cards and disjoint hands
    expect(hostState.view.hand).toHaveLength(20);
    expect(guestState.view.hand).toHaveLength(20);
    expect(hostState.view.config.allowVoluntaryPass).toBe(true);

    const hostCardIds = new Set(hostState.view.hand.map((c) => c.id));
    const overlap = guestState.view.hand.some((c) => hostCardIds.has(c.id));
    expect(overlap).toBe(false);

    // Out-of-turn player attempting an action gets rejected with room:error
    const starterIsHost = hostState.view.currentPlayerId === hostId;
    const starterSocket = starterIsHost ? host : guest;
    const waitingSocket = starterIsHost ? guest : host;

    const errorPromise = waitForEvent<RoomErrorPayload>(waitingSocket, 'room:error');
    const badMove = await emitWithAck(waitingSocket, 'game:action', {
      action: { type: 'PASS' },
    });
    expect(badMove.ok).toBe(false);
    const errPayload = await errorPromise;
    expect(errPayload.code).toBe('INVALID_ACTION');

    // Starter plays 5 de Oros
    const nextStatePromise = waitForEvent<GameStatePayload>(waitingSocket, 'game:state');
    const goodMove = await emitWithAck(starterSocket, 'game:action', {
      action: { type: 'PLAY_CARD', cardId: 'oros-5' },
    });
    expect(goodMove.ok).toBe(true);

    const nextState = await nextStatePromise;
    expect(nextState.view.board.oros.cards.map((c) => c.id)).toEqual(['oros-5']);
    expect(nextState.view.turnNumber).toBe(2);

    // Quick reaction broadcast
    const reactionPromise = waitForEvent<RoomReactionPayload>(guest, 'room:reaction');
    const reactionAck = await emitWithAck(host, 'room:reaction', { reactionId: '👏' });
    expect(reactionAck.ok).toBe(true);
    const reaction = await reactionPromise;
    expect(reaction.playerId).toBe(hostId);
    expect(reaction.reactionId).toBe('👏');
  });

  it('reconnects a disconnected player with sessionToken within grace window', async () => {
    const host = await connectClient();
    const guest = await connectClient();

    const created = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
    }>(host, 'room:create', { nickname: 'Ana' });
    if (!created.ok) throw new Error('create failed');
    const { roomCode } = created.data;

    const joined = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
      reconnected: boolean;
    }>(guest, 'room:join', { roomCode, nickname: 'Luis' });
    if (!joined.ok) throw new Error('join failed');
    const guestToken = joined.data.sessionToken;
    const guestId = joined.data.playerId;

    const startState = waitForEvent<GameStatePayload>(host, 'game:state');
    await emitWithAck(host, 'room:start');
    await startState;

    // Disconnect guest and wait for DISCONNECTED state on host
    const disconnectedRoom = waitForEvent<RoomPublicState>(host, 'room:state', (state) =>
      state.seats.some((s) => s.id === guestId && s.connectionState === 'DISCONNECTED'),
    );
    guest.disconnect();
    await disconnectedRoom;

    // Reconnect immediately with a new socket using guestToken
    const guestReconnected = await connectClient();
    const gameSyncPromise = waitForEvent<GameStatePayload>(guestReconnected, 'game:state');
    const rejoin = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
      reconnected: boolean;
    }>(guestReconnected, 'room:join', {
      roomCode,
      nickname: 'Luis',
      sessionToken: guestToken,
    });

    expect(rejoin.ok).toBe(true);
    if (!rejoin.ok) return;
    expect(rejoin.data.reconnected).toBe(true);
    expect(rejoin.data.playerId).toBe(guestId);

    const synced = await gameSyncPromise;
    expect(synced.view.selfId).toBe(guestId);
    expect(synced.view.hand).toHaveLength(20);
  });

  it('replaces a permanently disconnected player with a bot after grace window', async () => {
    const host = await connectClient();
    const guest = await connectClient();

    const created = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
    }>(host, 'room:create', { nickname: 'HostHuman' });
    if (!created.ok) throw new Error('create failed');
    const { roomCode } = created.data;

    const joined = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
    }>(guest, 'room:join', { roomCode, nickname: 'Leaver' });
    if (!joined.ok) throw new Error('join failed');
    const leaverId = joined.data.playerId;

    await emitWithAck(host, 'room:start');

    const botTakeoverPromise = waitForEvent<RoomPublicState>(
      host,
      'room:state',
      (state) =>
        state.seats.some(
          (s) =>
            s.id === leaverId &&
            s.connectionState === 'BOT_CONTROLLED' &&
            s.isBotControlled === true,
        ),
      3000,
    );

    guest.disconnect();

    const roomAfterTakeover = await botTakeoverPromise;
    const replacedSeat = roomAfterTakeover.seats.find((s) => s.id === leaverId);
    expect(replacedSeat?.connectionState).toBe('BOT_CONTROLLED');
    expect(replacedSeat?.isBotControlled).toBe(true);
  });

  it('completes a full match automatically when turn timer + bot takeover are active, then allows rematch', async () => {
    const host = await connectClient();
    const created = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
    }>(host, 'room:create', {
      nickname: 'PlayerTimer',
      config: { turnTimerSeconds: 30, allowVoluntaryPass: false },
    });
    if (!created.ok) throw new Error('create failed');

    await emitWithAck(host, 'room:manage_bots', { action: 'add' });

    const finishedPromise = waitForEvent<GameStatePayload>(
      host,
      'game:state',
      (payload) => payload.view.isGameOver && payload.result !== null,
      5000,
    );

    const started = await emitWithAck(host, 'room:start');
    expect(started.ok).toBe(true);

    const finishedPayload = await finishedPromise;
    expect(finishedPayload.view.isGameOver).toBe(true);
    expect(finishedPayload.result?.standings[0]?.cardsRemaining).toBe(0);

    // Request rematch
    const rematchStatePromise = waitForEvent<GameStatePayload>(
      host,
      'game:state',
      (payload) => !payload.view.isGameOver && payload.view.turnNumber <= 2,
      3000,
    );
    const rematchAck = await emitWithAck(host, 'room:rematch');
    expect(rematchAck.ok).toBe(true);
    const rematchState = await rematchStatePromise;
    expect(rematchState.view.isGameOver).toBe(false);
  });

  it('rejects malformed actions with INVALID_ACTION and does not reset the turn timer on invalid actions', async () => {
    const host = await connectClient();
    const guest = await connectClient();

    const created = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
    }>(host, 'room:create', {
      nickname: 'TimerHost',
      config: { turnTimerSeconds: 30, allowVoluntaryPass: false },
    });
    if (!created.ok) throw new Error('create failed');
    const { roomCode, playerId: hostId } = created.data;

    await emitWithAck(guest, 'room:join', { roomCode, nickname: 'TimerGuest' });

    const hostStatePromise = waitForEvent<GameStatePayload>(host, 'game:state');
    await emitWithAck(host, 'room:start');
    const initialState = await hostStatePromise;
    expect(initialState.turnDeadlineMs).not.toBeNull();

    const waitingSocket = initialState.view.currentPlayerId === hostId ? guest : host;

    // Malformed payload should return INVALID_ACTION (not INTERNAL_ERROR)
    const malformedAck = await emitWithAck(waitingSocket, 'game:action', {});
    expect(malformedAck.ok).toBe(false);
    if (!malformedAck.ok) {
      expect(malformedAck.error.code).toBe('INVALID_ACTION');
    }

    // Spamming invalid actions should NOT stall the 120ms turn timer
    const autoAdvancePromise = waitForEvent<GameStatePayload>(
      host,
      'game:state',
      (payload) => payload.view.turnNumber >= 2,
      1000,
    );

    for (let i = 0; i < 3; i += 1) {
      const badAck = await emitWithAck(waitingSocket, 'game:action', {
        action: { type: 'PASS' },
      });
      expect(badAck.ok).toBe(false);
      await new Promise((r) => setTimeout(r, 45));
    }

    const advancedState = await autoAdvancePromise;
    expect(advancedState.view.turnNumber).toBeGreaterThanOrEqual(2);
  });

  it('detaches a socket from its previous room when creating a new room', async () => {
    const host = await connectClient();
    const guest = await connectClient();

    const firstRoom = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
    }>(host, 'room:create', { nickname: 'RoomHopper' });
    if (!firstRoom.ok) throw new Error('first create failed');

    await emitWithAck(guest, 'room:join', {
      roomCode: firstRoom.data.roomCode,
      nickname: 'Stayer',
    });

    const guestHostPromoted = waitForEvent<RoomPublicState>(
      guest,
      'room:state',
      (state) => state.seats.length === 1 && state.seats[0]?.name === 'Stayer',
    );

    const secondRoom = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
    }>(host, 'room:create', { nickname: 'RoomHopper' });
    expect(secondRoom.ok).toBe(true);
    if (!secondRoom.ok) return;
    expect(secondRoom.data.roomCode).not.toBe(firstRoom.data.roomCode);

    const updatedFirstRoom = await guestHostPromoted;
    expect(updatedFirstRoom.hostId).toBe(updatedFirstRoom.seats[0]?.id);
  });

  it('supports El Mentiroso end-to-end: face-down plays, hidden pile, and "¡Mentiroso!" accusation', async () => {
    const host = await connectClient();
    const guest = await connectClient();

    const created = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
    }>(host, 'room:create', { nickname: 'MentirosoHost', gameId: 'mentiroso' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await emitWithAck(guest, 'room:join', {
      roomCode: created.data.roomCode,
      nickname: 'MentirosoGuest',
    });

    const hostStatePromise = waitForEvent<GameStatePayload>(host, 'game:state');
    const guestStatePromise = waitForEvent<GameStatePayload>(guest, 'game:state');
    const started = await emitWithAck(host, 'room:start');
    expect(started.ok).toBe(true);

    const [hostState, guestState] = await Promise.all([hostStatePromise, guestStatePromise]);
    expect(hostState.view.gameId).toBe('mentiroso');
    expect(guestState.view.gameId).toBe('mentiroso');
    if (hostState.view.gameId !== 'mentiroso' || guestState.view.gameId !== 'mentiroso') return;

    expect(
      hostState.view.hand.length +
        guestState.view.hand.length +
        hostState.view.discardedRanks.length * 4,
    ).toBe(40);
    expect(hostState.view.pileCount).toBe(0);

    // Host plays 1 card lying about its rank (choosing a non-discarded rank)
    const firstCard = hostState.view.hand[0]!;
    const liedRank =
      ([1, 2, 3, 4, 5, 6, 7, 10, 11, 12] as const).find(
        (r) => r !== firstCard.rank && !hostState.view.discardedRanks.includes(r),
      ) ?? 12;

    const afterPlayGuest = waitForEvent<GameStatePayload>(guest, 'game:state');
    const playAck = await emitWithAck(host, 'game:action', {
      action: { type: 'PLAY_CARDS', cardIds: [firstCard.id], declaredRank: liedRank },
    });
    expect(playAck.ok).toBe(true);

    const guestAfterPlay = await afterPlayGuest;
    if (guestAfterPlay.view.gameId !== 'mentiroso') return;
    expect(guestAfterPlay.view.pileCount).toBe(1);
    expect(guestAfterPlay.view.canCallLiar).toBe(true);
    expect('pile' in guestAfterPlay.view).toBe(false);

    // Guest calls "¡Mentiroso!" and catches the lie
    const afterChallengeHost = waitForEvent<GameStatePayload>(host, 'game:state');
    const callAck = await emitWithAck(guest, 'game:action', {
      action: { type: 'CALL_LIAR' },
    });
    expect(callAck.ok).toBe(true);

    const hostAfterChallenge = await afterChallengeHost;
    if (hostAfterChallenge.view.gameId !== 'mentiroso') return;
    expect(hostAfterChallenge.view.lastResolution?.wasLie).toBe(true);
    expect(hostAfterChallenge.view.lastResolution?.loserId).toBe(created.data.playerId);
    expect(hostAfterChallenge.view.pileCount).toBe(0);
  });

  it('supports Chinchón end-to-end: 7-card deal, draw from deck, and discard turn cycle', async () => {
    const host = await connectClient();
    const guest = await connectClient();

    const created = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
    }>(host, 'room:create', { nickname: 'ChinchonHost', gameId: 'chinchon' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await emitWithAck(guest, 'room:join', {
      roomCode: created.data.roomCode,
      nickname: 'ChinchonGuest',
    });

    const hostStatePromise = waitForEvent<GameStatePayload>(host, 'game:state');
    const guestStatePromise = waitForEvent<GameStatePayload>(guest, 'game:state');
    const started = await emitWithAck(host, 'room:start');
    expect(started.ok).toBe(true);

    const [hostState, guestState] = await Promise.all([hostStatePromise, guestStatePromise]);
    expect(hostState.view.gameId).toBe('chinchon');
    expect(guestState.view.gameId).toBe('chinchon');
    if (hostState.view.gameId !== 'chinchon' || guestState.view.gameId !== 'chinchon') return;

    expect(hostState.view.hand).toHaveLength(7);
    expect(guestState.view.hand).toHaveLength(7);
    expect(hostState.view.phase).toBe('DRAW');
    expect(hostState.view.topDiscard).not.toBeNull();
    expect('drawPile' in hostState.view).toBe(false);

    // Host draws from deck -> 8 cards & DISCARD phase
    const afterDrawPromise = waitForEvent<GameStatePayload>(host, 'game:state');
    const drawAck = await emitWithAck(host, 'game:action', {
      action: { type: 'DRAW_DECK' },
    });
    expect(drawAck.ok).toBe(true);

    const afterDraw = await afterDrawPromise;
    if (afterDraw.view.gameId !== 'chinchon') return;
    expect(afterDraw.view.hand).toHaveLength(8);
    expect(afterDraw.view.phase).toBe('DISCARD');

    // Host discards a card -> 7 cards & turn passes to guest
    const cardToDrop = afterDraw.view.hand[0]!;
    const guestTurnPromise = waitForEvent<GameStatePayload>(
      guest,
      'game:state',
      (payload) => payload.view.gameId === 'chinchon' && payload.view.phase === 'DRAW',
    );
    const discardAck = await emitWithAck(host, 'game:action', {
      action: { type: 'DISCARD', cardId: cardToDrop.id },
    });
    expect(discardAck.ok).toBe(true);

    const guestTurn = await guestTurnPromise;
    if (guestTurn.view.gameId !== 'chinchon') return;
    expect(guestTurn.view.phase).toBe('DRAW');
    expect(guestTurn.view.topDiscard?.id).toBe(cardToDrop.id);
    expect(guestTurn.view.currentPlayerId).toBe(guestTurn.view.selfId);
  });

  it('pauses Chinchón ROUND_END for a connected human even against a bot and advances on NEXT_ROUND', async () => {
    const host = await connectClient();

    const created = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
    }>(host, 'room:create', {
      nickname: 'ChinchonHuman',
      gameId: 'chinchon',
      config: { turnTimerSeconds: 0 },
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const botAdded = await emitWithAck(host, 'room:manage_bots', { action: 'add' });
    expect(botAdded.ok).toBe(true);

    let latest: GameStatePayload | null = null;
    host.on('game:state', (payload: GameStatePayload) => {
      latest = payload;
    });

    const firstStatePromise = waitForEvent<GameStatePayload>(host, 'game:state');
    const started = await emitWithAck(host, 'room:start');
    expect(started.ok).toBe(true);
    latest = await firstStatePromise;

    // Play turns until round 1 ends (either human/bot closes or deck limit is reached)
    let safety = 0;
    while (safety < 120) {
      safety += 1;
      const current = latest;
      if (!current || current.view.gameId !== 'chinchon') break;
      if (current.view.isGameOver || current.view.phase === 'ROUND_END') break;

      if (current.view.currentPlayerId === current.view.selfId) {
        const nextPromise = waitForEvent<GameStatePayload>(host, 'game:state');
        if (current.view.phase === 'DRAW') {
          await emitWithAck(host, 'game:action', { action: { type: 'DRAW_DECK' } });
        } else {
          const closable = current.view.closableDiscardIds[0];
          if (closable) {
            await emitWithAck(host, 'game:action', {
              action: { type: 'CLOSE_ROUND', cardId: closable },
            });
          } else {
            const droppable = current.view.hand.find(
              (c) => c.id !== current.view.drawnFromDiscardId,
            )!;
            await emitWithAck(host, 'game:action', {
              action: { type: 'DISCARD', cardId: droppable.id },
            });
          }
        }
        latest = await nextPromise;
      } else {
        // Wait for bot turn to hand control back or end the round
        latest = await waitForEvent<GameStatePayload>(
          host,
          'game:state',
          (p) =>
            p.view.gameId === 'chinchon' &&
            (p.view.isGameOver ||
              p.view.phase === 'ROUND_END' ||
              p.view.currentPlayerId === p.view.selfId),
        );
      }
    }

    expect(latest).not.toBeNull();
    if (!latest || latest.view.gameId !== 'chinchon') return;
    expect(latest.view.phase).toBe('ROUND_END');
    expect(latest.view.lastRoundSummary).not.toBeNull();

    if (!latest.view.isGameOver) {
      // Wait well past botDelayMaxMs (25ms) and verify the bot did NOT auto-skip ROUND_END
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(latest.view.phase).toBe('ROUND_END');
      expect(latest.view.roundNumber).toBe(1);

      // Human clicks NEXT_ROUND -> cleanly advances to round 2
      const round2Promise = waitForEvent<GameStatePayload>(
        host,
        'game:state',
        (p) => p.view.gameId === 'chinchon' && p.view.roundNumber === 2,
      );
      const nextAck = await emitWithAck(host, 'game:action', { action: { type: 'NEXT_ROUND' } });
      expect(nextAck.ok).toBe(true);

      const round2 = await round2Promise;
      if (round2.view.gameId !== 'chinchon') return;
      expect(round2.view.roundNumber).toBe(2);
      expect(round2.view.phase).toBe('DRAW');
    }
  }, 10_000);

  it('supports La Pocha end-to-end: bidding with dealer rule, trick play, ROUND_END pause, and NEXT_ROUND', async () => {
    const host = await connectClient();
    const guest = await connectClient();

    const created = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
    }>(host, 'room:create', { nickname: 'PochaHost', gameId: 'pocha' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await emitWithAck(guest, 'room:join', {
      roomCode: created.data.roomCode,
      nickname: 'PochaGuest',
    });

    const hostStatePromise = waitForEvent<GameStatePayload>(host, 'game:state');
    const guestStatePromise = waitForEvent<GameStatePayload>(guest, 'game:state');
    const started = await emitWithAck(host, 'room:start');
    expect(started.ok).toBe(true);

    const [hostState, guestState] = await Promise.all([hostStatePromise, guestStatePromise]);
    expect(hostState.view.gameId).toBe('pocha');
    expect(guestState.view.gameId).toBe('pocha');
    if (hostState.view.gameId !== 'pocha' || guestState.view.gameId !== 'pocha') return;

    expect(hostState.view.roundNumber).toBe(1);
    expect(hostState.view.handSize).toBe(1);
    expect(hostState.view.phase).toBe('BIDDING');
    // Host is dealer (seat 0), so guest (seat 1) bids first
    expect(guestState.view.currentPlayerId).toBe(guestState.view.selfId);

    // Guest bids 0
    const hostBidTurnPromise = waitForEvent<GameStatePayload>(host, 'game:state');
    const guestBidAck = await emitWithAck(guest, 'game:action', {
      action: { type: 'PLACE_BID', bid: 0 },
    });
    expect(guestBidAck.ok).toBe(true);

    const hostBidTurn = await hostBidTurnPromise;
    if (hostBidTurn.view.gameId !== 'pocha') return;
    expect(hostBidTurn.view.forbiddenBid).toBe(1);

    // Host cannot bid forbidden 1
    const badBidAck = await emitWithAck(host, 'game:action', {
      action: { type: 'PLACE_BID', bid: 1 },
    });
    expect(badBidAck.ok).toBe(false);

    // Host bids 0 -> phase transitions to PLAYING, guest leads
    const guestPlayTurnPromise = waitForEvent<GameStatePayload>(guest, 'game:state');
    const hostBidAck = await emitWithAck(host, 'game:action', {
      action: { type: 'PLACE_BID', bid: 0 },
    });
    expect(hostBidAck.ok).toBe(true);

    const guestPlayTurn = await guestPlayTurnPromise;
    if (guestPlayTurn.view.gameId !== 'pocha') return;
    expect(guestPlayTurn.view.phase).toBe('PLAYING');

    // Guest plays their only card
    const hostPlayTurnPromise = waitForEvent<GameStatePayload>(host, 'game:state');
    const guestPlayAck = await emitWithAck(guest, 'game:action', {
      action: { type: 'PLAY_CARD', cardId: guestPlayTurn.view.hand[0]!.id },
    });
    expect(guestPlayAck.ok).toBe(true);

    const hostPlayTurn = await hostPlayTurnPromise;
    if (hostPlayTurn.view.gameId !== 'pocha') return;

    // Host plays their only card -> round 1 ends (ROUND_END)
    const roundEndPromise = waitForEvent<GameStatePayload>(host, 'game:state');
    const hostPlayAck = await emitWithAck(host, 'game:action', {
      action: { type: 'PLAY_CARD', cardId: hostPlayTurn.view.hand[0]!.id },
    });
    expect(hostPlayAck.ok).toBe(true);

    const roundEnd = await roundEndPromise;
    if (roundEnd.view.gameId !== 'pocha') return;
    expect(roundEnd.view.phase).toBe('ROUND_END');
    expect(roundEnd.view.lastRoundSummary).not.toBeNull();

    // Advance to round 2 (handSize = 2)
    const round2Promise = waitForEvent<GameStatePayload>(host, 'game:state');
    const nextRoundAck = await emitWithAck(host, 'game:action', {
      action: { type: 'NEXT_ROUND' },
    });
    expect(nextRoundAck.ok).toBe(true);

    const round2 = await round2Promise;
    if (round2.view.gameId !== 'pocha') return;
    expect(round2.view.roundNumber).toBe(2);
    expect(round2.view.handSize).toBe(2);
    expect(round2.view.hand).toHaveLength(2);
    expect(round2.view.phase).toBe('BIDDING');
  });

  it('pauses La Pocha ROUND_END for a connected human against a bot and advances on NEXT_ROUND', async () => {
    const host = await connectClient();

    const created = await emitWithAck<{
      roomCode: string;
      playerId: string;
      sessionToken: string;
    }>(host, 'room:create', {
      nickname: 'PochaHuman',
      gameId: 'pocha',
      config: { turnTimerSeconds: 0 },
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const botAdded = await emitWithAck(host, 'room:manage_bots', { action: 'add' });
    expect(botAdded.ok).toBe(true);

    let latest: GameStatePayload | null = null;
    host.on('game:state', (payload: GameStatePayload) => {
      latest = payload;
    });

    const firstStatePromise = waitForEvent<GameStatePayload>(host, 'game:state');
    const started = await emitWithAck(host, 'room:start');
    expect(started.ok).toBe(true);
    latest = await firstStatePromise;

    // Play round 1 (1 card each) until ROUND_END
    let safety = 0;
    while (safety < 20) {
      safety += 1;
      const current = latest;
      if (!current || current.view.gameId !== 'pocha') break;
      if (current.view.isGameOver || current.view.phase === 'ROUND_END') break;

      if (current.view.currentPlayerId === current.view.selfId) {
        const nextPromise = waitForEvent<GameStatePayload>(host, 'game:state');
        const chosenAction = current.validActions[0]!;
        const ack = await emitWithAck(host, 'game:action', { action: chosenAction });
        expect(ack.ok).toBe(true);
        latest = await nextPromise;
      } else {
        latest = await waitForEvent<GameStatePayload>(
          host,
          'game:state',
          (p) =>
            p.view.gameId === 'pocha' &&
            (p.view.isGameOver ||
              p.view.phase === 'ROUND_END' ||
              p.view.currentPlayerId === p.view.selfId),
        );
      }
    }

    expect(latest).not.toBeNull();
    if (!latest || latest.view.gameId !== 'pocha') return;
    expect(latest.view.phase).toBe('ROUND_END');
    expect(latest.view.lastRoundSummary).not.toBeNull();

    // Wait well past botDelayMaxMs (25ms) and verify the bot did NOT auto-skip ROUND_END
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(latest.view.phase).toBe('ROUND_END');
    expect(latest.view.roundNumber).toBe(1);

    // Human clicks NEXT_ROUND -> cleanly advances to round 2
    const round2Promise = waitForEvent<GameStatePayload>(
      host,
      'game:state',
      (p) => p.view.gameId === 'pocha' && p.view.roundNumber === 2,
    );
    const nextAck = await emitWithAck(host, 'game:action', { action: { type: 'NEXT_ROUND' } });
    expect(nextAck.ok).toBe(true);

    const round2 = await round2Promise;
    if (round2.view.gameId !== 'pocha') return;
    expect(round2.view.roundNumber).toBe(2);
    expect(round2.view.handSize).toBe(2);
    expect(round2.view.phase).toBe('BIDDING');
  }, 10_000);
});
