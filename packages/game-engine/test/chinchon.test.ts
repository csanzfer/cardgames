import { describe, expect, it } from 'vitest';
import {
  ChinchonBot,
  ChinchonEngine,
  evaluateChinchonHand,
  type Card,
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

function card(suit: Card['suit'], rank: Card['rank']): Card {
  return { id: `${suit}-${rank}`, suit, rank };
}

describe('ChinchonEvaluator', () => {
  it('detects a 7-card Chinchón (including the 7 -> 10 jump in a 40-card deck)', () => {
    const hand: Card[] = [
      card('oros', 3),
      card('oros', 4),
      card('oros', 5),
      card('oros', 6),
      card('oros', 7),
      card('oros', 10),
      card('oros', 11),
    ];

    const evalResult = evaluateChinchonHand(hand, 40);
    expect(evalResult.isChinchon).toBe(true);
    expect(evalResult.deadwoodPoints).toBe(0);
    expect(evalResult.melds).toHaveLength(1);
    expect(evalResult.unmatched).toHaveLength(0);
  });

  it('finds optimal melds combining a run and a set with 0 deadwood', () => {
    const hand: Card[] = [
      card('copas', 1),
      card('copas', 2),
      card('copas', 3),
      card('copas', 4),
      card('oros', 12),
      card('espadas', 12),
      card('bastos', 12),
    ];

    const evalResult = evaluateChinchonHand(hand, 40);
    expect(evalResult.isChinchon).toBe(false);
    expect(evalResult.deadwoodPoints).toBe(0);
    expect(evalResult.melds).toHaveLength(2);
    expect(evalResult.unmatched).toHaveLength(0);
  });

  it('computes deadwood using 10 points for figures (10, 11, 12)', () => {
    const hand: Card[] = [
      card('oros', 1),
      card('oros', 2),
      card('oros', 3),
      card('copas', 5),
      card('espadas', 5),
      card('bastos', 5),
      card('espadas', 12),
    ];

    const evalResult = evaluateChinchonHand(hand, 40);
    expect(evalResult.deadwoodPoints).toBe(10);
    expect(evalResult.unmatched.map((c) => c.id)).toEqual(['espadas-12']);
  });
});

describe('ChinchonEngine', () => {
  const engine = new ChinchonEngine();
  const bot = new ChinchonBot();

  it('validates player count and deals 7 cards per player + 1 face-up discard', () => {
    expect(() => engine.init(makePlayers(1), {})).toThrow();
    expect(() => engine.init(makePlayers(5), {})).toThrow();

    const state = engine.init(makePlayers(3), {}, 42);
    expect(state.hands['p1']).toHaveLength(7);
    expect(state.hands['p2']).toHaveLength(7);
    expect(state.hands['p3']).toHaveLength(7);
    expect(state.discardPile).toHaveLength(1);
    expect(state.drawPile).toHaveLength(40 - 21 - 1);
    expect(state.phase).toBe('DRAW');

    const viewP1 = engine.getPlayerView(state, 'p1');
    expect('drawPile' in viewP1).toBe(false);
    expect('hands' in viewP1).toBe(false);
    expect(viewP1.topDiscard).toEqual(state.discardPile[0]);

    // 4-player Chinchón defaults to the 48-card deck (28 dealt + 1 discard + 19 drawPile)
    const state4 = engine.init(makePlayers(4), {}, 42);
    expect(state4.config.deckSize).toBe(48);
    expect(state4.drawPile).toHaveLength(48 - 28 - 1);
  });

  it('awards -10 on a 0-deadwood close and eliminates players exceeding targetScore', () => {
    const base = engine.init(makePlayers(2), { targetScore: 20, maxClosePoints: 5 }, 11);
    const custom = {
      ...base,
      phase: 'DISCARD' as const,
      currentTurnIndex: 0,
      scores: { p1: 5, p2: 15 },
      hands: {
        p1: [
          card('oros', 1),
          card('oros', 2),
          card('oros', 3),
          card('copas', 5),
          card('espadas', 5),
          card('bastos', 5),
          card('oros', 4),
          card('bastos', 12), // discard this to close with 0 deadwood!
        ],
        p2: [
          card('copas', 10),
          card('espadas', 11),
          card('bastos', 7),
          card('oros', 12),
          card('copas', 6),
          card('espadas', 2),
          card('bastos', 4),
        ],
      },
    };

    const closed = engine.applyAction(custom, 'p1', {
      type: 'CLOSE_ROUND',
      cardId: 'bastos-12',
    });

    expect(closed.scores['p1']).toBe(-5); // 5 + (-10)
    expect(closed.scores['p2']!).toBeGreaterThan(20);
    expect(closed.eliminatedIds).toContain('p2');
    expect(engine.isGameOver(closed)).toBe(true);
    expect(closed.winnerId).toBe('p1');
  });

  it('wins the entire match immediately on a 7-card Chinchón', () => {
    const base = engine.init(makePlayers(2), { targetScore: 100 }, 22);
    const custom = {
      ...base,
      phase: 'DISCARD' as const,
      currentTurnIndex: 0,
      hands: {
        p1: [
          card('espadas', 1),
          card('espadas', 2),
          card('espadas', 3),
          card('espadas', 4),
          card('espadas', 5),
          card('espadas', 6),
          card('espadas', 7),
          card('oros', 12),
        ],
        p2: base.hands['p2']!,
      },
    };

    const closed = engine.applyAction(custom, 'p1', {
      type: 'CLOSE_ROUND',
      cardId: 'oros-12',
    });

    expect(closed.lastRoundSummary?.wasChinchon).toBe(true);
    expect(engine.isGameOver(closed)).toBe(true);
    expect(closed.winnerId).toBe('p1');
  });

  it('forbids discarding the exact same card just drawn from the discard pile', () => {
    const state = engine.init(makePlayers(2), {}, 55);
    const topDiscard = state.discardPile[state.discardPile.length - 1]!;
    const afterDraw = engine.applyAction(state, 'p1', { type: 'DRAW_DISCARD' });

    expect(afterDraw.drawnFromDiscardId).toBe(topDiscard.id);
    expect(() =>
      engine.applyAction(afterDraw, 'p1', { type: 'DISCARD', cardId: topDiscard.id }),
    ).toThrow();
  });

  it('ends the match immediately when the human player is eliminated against multiple bots', () => {
    const players: EnginePlayer[] = [
      { id: 'human', name: 'Tú', isBot: false, seatIndex: 0 },
      { id: 'bot1', name: 'Bot 1', isBot: true, seatIndex: 1 },
      { id: 'bot2', name: 'Bot 2', isBot: true, seatIndex: 2 },
    ];
    const base = engine.init(players, { targetScore: 50, maxClosePoints: 5 }, 77);
    const custom = {
      ...base,
      phase: 'DISCARD' as const,
      currentTurnIndex: 1, // bot1 closes
      scores: { human: 45, bot1: 10, bot2: 20 },
      hands: {
        human: [
          card('oros', 12),
          card('copas', 11),
          card('espadas', 10),
          card('bastos', 7),
          card('oros', 6),
          card('copas', 4),
          card('espadas', 2),
        ],
        bot1: [
          card('oros', 1),
          card('oros', 2),
          card('oros', 3),
          card('copas', 5),
          card('espadas', 5),
          card('bastos', 5),
          card('oros', 4),
          card('bastos', 12),
        ],
        bot2: [
          card('bastos', 1),
          card('bastos', 2),
          card('bastos', 3),
          card('copas', 1),
          card('copas', 2),
          card('copas', 3),
          card('oros', 5),
        ],
      },
    };

    const closed = engine.applyAction(custom, 'bot1', {
      type: 'CLOSE_ROUND',
      cardId: 'bastos-12',
    });

    expect(closed.eliminatedIds).toContain('human');
    expect(engine.isGameOver(closed)).toBe(true);
    // bot1 has 0 pts (10 - 10) vs bot2 with 25 pts (20 + 5) -> bot1 wins immediately
    expect(closed.winnerId).toBe('bot1');
  });

  it('enforces default maxClosePoints of 3 (rejects 4 deadwood, allows 3 deadwood)', () => {
    const base = engine.init(makePlayers(2), {}, 88);
    expect(base.config.maxClosePoints).toBe(3);

    const withFourDeadwood = {
      ...base,
      phase: 'DISCARD' as const,
      currentTurnIndex: 0,
      hands: {
        p1: [
          card('oros', 1),
          card('oros', 2),
          card('oros', 3),
          card('copas', 5),
          card('espadas', 5),
          card('bastos', 5),
          card('bastos', 4), // 4 deadwood -> cannot close!
          card('oros', 12),
        ],
        p2: base.hands['p2']!,
      },
    };

    expect(() =>
      engine.applyAction(withFourDeadwood, 'p1', { type: 'CLOSE_ROUND', cardId: 'oros-12' }),
    ).toThrow();

    const withThreeDeadwood = {
      ...withFourDeadwood,
      hands: {
        ...withFourDeadwood.hands,
        p1: [
          card('oros', 1),
          card('oros', 2),
          card('oros', 3),
          card('copas', 5),
          card('espadas', 5),
          card('bastos', 5),
          card('bastos', 3), // 3 deadwood -> legal close!
          card('oros', 12),
        ],
      },
    };

    const closed = engine.applyAction(withThreeDeadwood, 'p1', {
      type: 'CLOSE_ROUND',
      cardId: 'oros-12',
    });
    expect(closed.phase).toBe('ROUND_END');
    expect(closed.lastRoundSummary?.closedByDeckLimit).toBe(false);
    expect(closed.scores['p1']).toBe(3);
  });

  it('rejects NEXT_ROUND from eliminated or unknown players and allows active players', () => {
    const base = engine.init(makePlayers(3), { targetScore: 30, maxClosePoints: 3 }, 99);
    const custom = {
      ...base,
      phase: 'DISCARD' as const,
      currentTurnIndex: 0,
      scores: { p1: 0, p2: 0, p3: 25 },
      hands: {
        p1: [
          card('oros', 1),
          card('oros', 2),
          card('oros', 3),
          card('copas', 5),
          card('espadas', 5),
          card('bastos', 5),
          card('bastos', 2),
          card('oros', 12),
        ],
        p2: [
          card('copas', 1),
          card('copas', 2),
          card('copas', 3),
          card('espadas', 1),
          card('espadas', 2),
          card('espadas', 3),
          card('oros', 4),
        ],
        p3: [
          card('bastos', 12),
          card('copas', 11),
          card('espadas', 10),
          card('oros', 7),
          card('bastos', 6),
          card('copas', 4),
          card('espadas', 7),
        ],
      },
    };

    const roundEnd = engine.applyAction(custom, 'p1', {
      type: 'CLOSE_ROUND',
      cardId: 'oros-12',
    });

    expect(roundEnd.phase).toBe('ROUND_END');
    expect(roundEnd.eliminatedIds).toEqual(['p3']);
    expect(engine.getValidActions(roundEnd, 'p3')).toEqual([]);
    expect(engine.getValidActions(roundEnd, 'p2')).toEqual([{ type: 'NEXT_ROUND' }]);
    expect(() => engine.applyAction(roundEnd, 'p3', { type: 'NEXT_ROUND' })).toThrow();
    expect(() => engine.applyAction(roundEnd, 'ghost', { type: 'NEXT_ROUND' })).toThrow();

    const round2 = engine.applyAction(roundEnd, 'p2', { type: 'NEXT_ROUND' });
    expect(round2.roundNumber).toBe(2);
    expect(round2.phase).toBe('DRAW');
  });

  it('completes full multi-round bot-vs-bot games cleanly for 2, 3, and 4 players', () => {
    for (const count of [2, 3, 4]) {
      const players = makePlayers(count);
      let state = engine.init(players, { targetScore: 60 }, 3000 + count * 41);
      let safety = 0;

      while (!engine.isGameOver(state) && safety < 1500) {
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
    }
  });
});
