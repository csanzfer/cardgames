import { describe, expect, it } from 'vitest';
import {
  CinquilloBot,
  CinquilloEngine,
  type EnginePlayer,
} from '../src/index.js';

function makePlayers(count: number): EnginePlayer[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `p${index + 1}`,
    name: `Jugador ${index + 1}`,
    isBot: true,
    seatIndex: index,
  }));
}

describe('CinquilloEngine', () => {
  const engine = new CinquilloEngine();
  const bot = new CinquilloBot();

  it('validates player count (2 to 4 players)', () => {
    expect(() => engine.init(makePlayers(1), { allowVoluntaryPass: false })).toThrow();
    expect(() => engine.init(makePlayers(5), { allowVoluntaryPass: false })).toThrow();
  });

  it('deals all 40 cards and starts with the holder of 5 de Oros', () => {
    const players = makePlayers(4);
    const state = engine.init(players, { allowVoluntaryPass: false }, 42);

    const totalCards = Object.values(state.hands).reduce((sum, h) => sum + h.length, 0);
    expect(totalCards).toBe(40);

    for (const p of players) {
      expect(state.hands[p.id]).toHaveLength(10);
    }

    const startingPlayer = state.players[state.currentTurnIndex]!;
    expect(state.hands[startingPlayer.id]!.some((c) => c.id === 'oros-5')).toBe(true);

    // Turn 1 forces playing 5 de Oros
    const validActions = engine.getValidActions(state, startingPlayer.id);
    expect(validActions).toEqual([{ type: 'PLAY_CARD', cardId: 'oros-5' }]);

    // Other players have no valid actions
    const otherPlayer = state.players[(state.currentTurnIndex + 1) % 4]!;
    expect(engine.getValidActions(state, otherPlayer.id)).toEqual([]);
  });

  it('filters hidden information in getPlayerView', () => {
    const players = makePlayers(3);
    const state = engine.init(players, { allowVoluntaryPass: false }, 101);
    const viewP1 = engine.getPlayerView(state, 'p1');

    expect(viewP1.selfId).toBe('p1');
    expect(viewP1.hand).toEqual(state.hands['p1']);
    expect(viewP1.players).toHaveLength(3);
    expect(viewP1.players.find((p) => p.id === 'p2')?.cardCount).toBe(state.hands['p2']!.length);
    // Ensure rival hands are not leaked anywhere in view
    expect('hands' in viewP1).toBe(false);
  });

  it('enforces classic mode (cannot pass when holding playable cards)', () => {
    const players = makePlayers(4);
    let state = engine.init(players, { allowVoluntaryPass: false }, 7);
    const firstPlayer = state.players[state.currentTurnIndex]!;
    state = engine.applyAction(state, firstPlayer.id, { type: 'PLAY_CARD', cardId: 'oros-5' });

    const nextPlayer = state.players[state.currentTurnIndex]!;
    const valid = engine.getValidActions(state, nextPlayer.id);
    const hasCardPlay = valid.some((a) => a.type === 'PLAY_CARD');
    const hasPass = valid.some((a) => a.type === 'PASS');

    if (hasCardPlay) {
      expect(hasPass).toBe(false);
      expect(() => engine.applyAction(state, nextPlayer.id, { type: 'PASS' })).toThrow();
    } else {
      expect(valid).toEqual([{ type: 'PASS' }]);
    }
  });

  it('supports "Cinquillo cabrón" voluntary passing and prevents infinite deadlock', () => {
    const players = makePlayers(3);
    let state = engine.init(players, { allowVoluntaryPass: true }, 123);

    // Turn 1 still forces 5 de Oros even in cabrón mode
    const starter = state.players[state.currentTurnIndex]!;
    expect(engine.getValidActions(state, starter.id)).toEqual([
      { type: 'PLAY_CARD', cardId: 'oros-5' },
    ]);
    state = engine.applyAction(state, starter.id, { type: 'PLAY_CARD', cardId: 'oros-5' });

    // Next two players can pass voluntarily (2 consecutive passes for 3 players)
    const pA = state.players[state.currentTurnIndex]!;
    expect(engine.getValidActions(state, pA.id).some((a) => a.type === 'PASS')).toBe(true);
    state = engine.applyAction(state, pA.id, { type: 'PASS' });

    const pB = state.players[state.currentTurnIndex]!;
    expect(engine.getValidActions(state, pB.id).some((a) => a.type === 'PASS')).toBe(true);
    state = engine.applyAction(state, pB.id, { type: 'PASS' });

    // Now consecutivePasses === players.length - 1 (2): if current player has a playable card, PASS is forbidden
    const pC = state.players[state.currentTurnIndex]!;
    const viewC = engine.getPlayerView(state, pC.id);
    expect(viewC.mustPlayDueToDeadlock).toBe(true);

    const validC = engine.getValidActions(state, pC.id);
    if (validC.some((a) => a.type === 'PLAY_CARD')) {
      expect(validC.some((a) => a.type === 'PASS')).toBe(false);
    }
  });

  it('allows playing any card of an opened suit (with gaps) in Cinquillo cabrón, while keeping unopened suits locked', () => {
    const players = makePlayers(4);
    const baseState = engine.init(players, { allowVoluntaryPass: true }, 42);

    // Reproduce exact board state: Oros (5,6,7), Copas (4,5), Espadas (5), Bastos (empty)
    const customState = {
      ...baseState,
      turnNumber: 8,
      currentTurnIndex: 0,
      consecutivePasses: 0,
      board: {
        oros: {
          suit: 'oros' as const,
          low: 5 as const,
          high: 7 as const,
          cards: [
            { id: 'oros-5', suit: 'oros' as const, rank: 5 as const },
            { id: 'oros-6', suit: 'oros' as const, rank: 6 as const },
            { id: 'oros-7', suit: 'oros' as const, rank: 7 as const },
          ],
        },
        copas: {
          suit: 'copas' as const,
          low: 4 as const,
          high: 5 as const,
          cards: [
            { id: 'copas-4', suit: 'copas' as const, rank: 4 as const },
            { id: 'copas-5', suit: 'copas' as const, rank: 5 as const },
          ],
        },
        espadas: {
          suit: 'espadas' as const,
          low: 5 as const,
          high: 5 as const,
          cards: [{ id: 'espadas-5', suit: 'espadas' as const, rank: 5 as const }],
        },
        bastos: {
          suit: 'bastos' as const,
          low: null,
          high: null,
          cards: [],
        },
      },
      hands: {
        ...baseState.hands,
        p1: [
          { id: 'oros-1', suit: 'oros' as const, rank: 1 as const },
          { id: 'oros-3', suit: 'oros' as const, rank: 3 as const },
          { id: 'copas-11', suit: 'copas' as const, rank: 11 as const },
          { id: 'espadas-2', suit: 'espadas' as const, rank: 2 as const },
          { id: 'espadas-6', suit: 'espadas' as const, rank: 6 as const },
          { id: 'espadas-12', suit: 'espadas' as const, rank: 12 as const },
          { id: 'bastos-1', suit: 'bastos' as const, rank: 1 as const },
          { id: 'bastos-6', suit: 'bastos' as const, rank: 6 as const },
          { id: 'bastos-12', suit: 'bastos' as const, rank: 12 as const },
        ],
      },
    };

    const valid = engine.getValidActions(customState, 'p1');
    const playableIds = valid
      .filter((a): a is { type: 'PLAY_CARD'; cardId: string } => a.type === 'PLAY_CARD')
      .map((a) => a.cardId);

    // All cards of opened suits (oros, copas, espadas) are playable; bastos remains locked
    expect(playableIds).toEqual([
      'oros-1',
      'oros-3',
      'copas-11',
      'espadas-2',
      'espadas-6',
      'espadas-12',
    ]);
    expect(valid.some((a) => a.type === 'PASS')).toBe(true);

    // Playing a card leaving a gap (e.g. oros-1) succeeds and permanently locks intermediate cards (2, 3, 4)
    const afterPlay = engine.applyAction(customState, 'p1', {
      type: 'PLAY_CARD',
      cardId: 'oros-1',
    });
    expect(afterPlay.board.oros.cards.map((c) => c.rank)).toEqual([1, 5, 6, 7]);
    expect(afterPlay.board.oros.low).toBe(1);

    // Check that an intermediate card (oros-3) is now blocked
    const checkIntermediateState = {
      ...afterPlay,
      currentTurnIndex: 0,
    };
    const validAfterGap = engine.getValidActions(checkIntermediateState, 'p1');
    expect(validAfterGap.some((a) => a.type === 'PLAY_CARD' && a.cardId === 'oros-3')).toBe(false);
  });

  it('blocks intermediate cards and ends the game when all remaining cards are locked in Cinquillo cabrón', () => {
    const players = makePlayers(3);
    const baseState = engine.init(players, { allowVoluntaryPass: true }, 99);

    // Almost all suits closed (1..12); only oros-12 left playable by p1.
    // Once p1 plays oros-12, p1 has 1 dead card (oros-7), p2 has 2 dead cards, p3 has 3 dead cards -> p1 wins!
    const almostLocked = {
      ...baseState,
      turnNumber: 25,
      currentTurnIndex: 0,
      consecutivePasses: 0,
      board: {
        oros: {
          suit: 'oros' as const,
          low: 1 as const,
          high: 11 as const,
          cards: [
            { id: 'oros-1', suit: 'oros' as const, rank: 1 as const },
            { id: 'oros-5', suit: 'oros' as const, rank: 5 as const },
            { id: 'oros-11', suit: 'oros' as const, rank: 11 as const },
          ],
        },
        copas: {
          suit: 'copas' as const,
          low: 1 as const,
          high: 12 as const,
          cards: [
            { id: 'copas-1', suit: 'copas' as const, rank: 1 as const },
            { id: 'copas-5', suit: 'copas' as const, rank: 5 as const },
            { id: 'copas-12', suit: 'copas' as const, rank: 12 as const },
          ],
        },
        espadas: {
          suit: 'espadas' as const,
          low: 1 as const,
          high: 12 as const,
          cards: [
            { id: 'espadas-1', suit: 'espadas' as const, rank: 1 as const },
            { id: 'espadas-5', suit: 'espadas' as const, rank: 5 as const },
            { id: 'espadas-12', suit: 'espadas' as const, rank: 12 as const },
          ],
        },
        bastos: {
          suit: 'bastos' as const,
          low: 1 as const,
          high: 12 as const,
          cards: [
            { id: 'bastos-1', suit: 'bastos' as const, rank: 1 as const },
            { id: 'bastos-5', suit: 'bastos' as const, rank: 5 as const },
            { id: 'bastos-12', suit: 'bastos' as const, rank: 12 as const },
          ],
        },
      },
      hands: {
        p1: [
          { id: 'oros-7', suit: 'oros' as const, rank: 7 as const },
          { id: 'oros-12', suit: 'oros' as const, rank: 12 as const },
        ],
        p2: [
          { id: 'copas-6', suit: 'copas' as const, rank: 6 as const },
          { id: 'copas-7', suit: 'copas' as const, rank: 7 as const },
        ],
        p3: [
          { id: 'espadas-2', suit: 'espadas' as const, rank: 2 as const },
          { id: 'bastos-2', suit: 'bastos' as const, rank: 2 as const },
          { id: 'bastos-7', suit: 'bastos' as const, rank: 7 as const },
        ],
      },
    };

    // oros-7 is strictly between 1 and 11 -> blocked; only oros-12 (and PASS) is valid
    const valid = engine.getValidActions(almostLocked, 'p1');
    expect(valid).toEqual([
      { type: 'PLAY_CARD', cardId: 'oros-12' },
      { type: 'PASS' },
    ]);

    // Playing oros-12 locks the entire board -> game ends immediately and p1 wins with 1 card left
    const locked = engine.applyAction(almostLocked, 'p1', {
      type: 'PLAY_CARD',
      cardId: 'oros-12',
    });
    expect(engine.isGameOver(locked)).toBe(true);
    const result = engine.getResult(locked);
    expect(result?.winnerId).toBe('p1');
    expect(result?.standings.map((s) => [s.playerId, s.cardsRemaining])).toEqual([
      ['p1', 1],
      ['p2', 2],
      ['p3', 3],
    ]);
  });

  it('completes full simulated bot-vs-bot games cleanly in both Classic and Cabrón modes', () => {
    const modes = [false, true];
    const playerCounts = [2, 3, 4];

    for (const allowVoluntaryPass of modes) {
      for (const count of playerCounts) {
        const players = makePlayers(count);
        let state = engine.init(players, { allowVoluntaryPass }, 1000 + count * 17);
        let safety = 0;

        while (!engine.isGameOver(state) && safety < 500) {
          const current = state.players[state.currentTurnIndex]!;
          const view = engine.getPlayerView(state, current.id);
          const valid = engine.getValidActions(state, current.id);
          const chosen = bot.chooseAction(view, valid);
          state = engine.applyAction(state, current.id, chosen);
          safety += 1;
        }

        expect(engine.isGameOver(state)).toBe(true);
        const result = engine.getResult(state);
        expect(result).not.toBeNull();
        expect(result!.standings[0]!.playerId).toBe(result!.winnerId);
        if (!allowVoluntaryPass) {
          expect(result!.standings[0]!.cardsRemaining).toBe(0);
        } else {
          expect(result!.standings[0]!.cardsRemaining).toBeLessThanOrEqual(
            result!.standings[1]!.cardsRemaining,
          );
        }
      }
    }
  });
});
