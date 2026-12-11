import { afterEach, describe, expect, it } from 'vitest';
import { getCorsOrigin } from '../src/config/cors.js';
import { RoomDomainError } from '../src/rooms/room.types.js';
import { RoomsService } from '../src/rooms/rooms.service.js';

describe('RoomsService security & reliability', () => {
  const services: RoomsService[] = [];

  function createService(maxRooms?: number): RoomsService {
    const svc = new RoomsService({
      botDelayMinMs: 10,
      botDelayMaxMs: 20,
      reconnectGraceMs: 100,
      maxRooms,
    });
    services.push(svc);
    return svc;
  }

  afterEach(() => {
    while (services.length > 0) {
      services.pop()?.onModuleDestroy();
    }
    delete process.env.CORS_ORIGIN;
  });

  it('enforces maxRooms cap to prevent memory exhaustion', () => {
    const svc = createService(2);
    svc.createRoom('s1', { nickname: 'Ana', gameId: 'cinquillo' });
    svc.createRoom('s2', { nickname: 'Luis', gameId: 'cinquillo' });

    expect(() => svc.createRoom('s3', { nickname: 'Marta', gameId: 'cinquillo' })).toThrow(
      RoomDomainError,
    );
    try {
      svc.createRoom('s3', { nickname: 'Marta', gameId: 'cinquillo' });
    } catch (err) {
      expect((err as RoomDomainError).code).toBe('SERVER_FULL');
    }
  });

  it('generates high-entropy session tokens (192 bits / 48 hex chars)', () => {
    const svc = createService();
    const res = svc.createRoom('s1', { nickname: 'Ana', gameId: 'cinquillo' });
    expect(res.sessionToken).toMatch(/^tok_[0-9a-f]{48}$/);
  });

  it('handles non-string payloads safely without throwing TypeError', () => {
    const svc = createService();

    expect(() =>
      svc.createRoom('s1', { nickname: 12345 as unknown as string, gameId: 'cinquillo' }),
    ).toThrow(RoomDomainError);

    expect(() =>
      svc.joinRoom('s2', {
        roomCode: { bad: true } as unknown as string,
        nickname: 'Luis',
      }),
    ).toThrow(RoomDomainError);
  });

  it('validates reactionId against closed allowlist', () => {
    const svc = createService();
    svc.createRoom('s1', { nickname: 'Ana', gameId: 'cinquillo' });

    const valid = svc.getReactionPayload('s1', '👏');
    expect(valid.reactionId).toBe('👏');

    const pirateValid = svc.getReactionPayload('s1', '¡Al abordaje!');
    expect(pirateValid.reactionId).toBe('¡Al abordaje!');

    expect(() => svc.getReactionPayload('s1', 'custom-spam-text')).toThrow(RoomDomainError);
    expect(() => svc.getReactionPayload('s1', 999 as unknown as string)).toThrow(RoomDomainError);
  });

  it('reports replacedSocketId when a player reconnects from a new socket', () => {
    const svc = createService();
    const created = svc.createRoom('s1', { nickname: 'Ana', gameId: 'cinquillo' });

    const reconnected = svc.joinRoom('s2', {
      roomCode: created.roomCode,
      nickname: 'Ana',
      sessionToken: created.sessionToken,
    });

    expect(reconnected.reconnected).toBe(true);
    expect(reconnected.replacedSocketId).toBe('s1');
    expect(svc.getSocketRoomCode('s1')).toBeNull();
    expect(svc.getSocketRoomCode('s2')).toBe(created.roomCode);
  });

  it('rejects non-integer declaredRank in Mentiroso actions', () => {
    const svc = createService();
    svc.createRoom('s1', { nickname: 'Ana', gameId: 'mentiroso' });
    svc.manageBots('s1', { action: 'add' });
    svc.startGame('s1');

    expect(() =>
      svc.applyPlayerAction('s1', {
        type: 'PLAY_CARDS',
        cardIds: ['oros-1'],
        declaredRank: Number.NaN as unknown as 1,
      }),
    ).toThrow(RoomDomainError);
  });

  it('parses CORS_ORIGIN single and comma-separated values', () => {
    delete process.env.CORS_ORIGIN;
    expect(getCorsOrigin()).toBe('*');

    process.env.CORS_ORIGIN = 'https://baraja.vercel.app';
    expect(getCorsOrigin()).toBe('https://baraja.vercel.app');

    process.env.CORS_ORIGIN = 'https://baraja.vercel.app, https://www.baraja.es';
    expect(getCorsOrigin()).toEqual(['https://baraja.vercel.app', 'https://www.baraja.es']);
  });
});
