import { describe, expect, it } from 'vitest';
import {
  buildPochaRoundSchedule,
  calculatePochaRoundDelta,
  getPochaPlayableCards,
  getPochaTrickWinner,
  pochaBot,
  pochaEngine,
  type Card,
  type EnginePlayer,
  type PochaTrickCard,
} from '../src/index.js';

function makePlayers(count: number): EnginePlayer[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `Jugador ${idx + 1}`,
    isBot: true,
    seatIndex: idx,
  }));
}

function card(suit: Card['suit'], rank: Card['rank']): Card {
  return { id: `${suit}-${rank}`, suit, rank };
}

describe('PochaEngine', () => {
  it('validates player count and builds up-and-down round schedule', () => {
    expect(() => pochaEngine.init(makePlayers(1))).toThrow();
    expect(() => pochaEngine.init(makePlayers(5))).toThrow();

    expect(buildPochaRoundSchedule(5)).toEqual([1, 2, 3, 4, 5, 4, 3, 2, 1]);
    expect(buildPochaRoundSchedule(1)).toEqual([1]);

    const state = pochaEngine.init(makePlayers(4), { maxHandSize: 5 }, 42);
    expect(state.roundNumber).toBe(1);
    expect(state.handSize).toBe(1);
    expect(state.roundSchedule).toEqual([1, 2, 3, 4, 5, 4, 3, 2, 1]);
    expect(state.phase).toBe('BIDDING');
    // Dealer is p1 (index 0), so mano (first to bid) is p2 (index 1)
    expect(state.currentTurnIndex).toBe(1);
    for (const p of state.players) {
      expect(state.hands[p.id]).toHaveLength(1);
    }
  });

  it('is deterministic when given the same seed', () => {
    const players = makePlayers(4);
    const a = pochaEngine.init(players, { maxHandSize: 5 }, 12345);
    const b = pochaEngine.init(players, { maxHandSize: 5 }, 12345);
    expect(a.hands).toEqual(b.hands);
    expect(a.trumpCard).toEqual(b.trumpCard);
  });

  it('enforces the dealer (postre) forbidden bid rule', () => {
    const players = makePlayers(3);
    let state = pochaEngine.init(players, { maxHandSize: 3 }, 99);
    // Round 1 has handSize = 1. Dealer is p1 (index 0). Order: p2, p3, p1.
    state = pochaEngine.applyAction(state, 'p2', { type: 'PLACE_BID', bid: 0 });
    state = pochaEngine.applyAction(state, 'p3', { type: 'PLACE_BID', bid: 0 });

    // Sum so far is 0, handSize is 1 => p1 (postre) cannot bid 1
    const viewP1 = pochaEngine.getPlayerView(state, 'p1');
    expect(viewP1.forbiddenBid).toBe(1);

    const validP1 = pochaEngine.getValidActions(state, 'p1');
    expect(validP1).toEqual([{ type: 'PLACE_BID', bid: 0 }]);

    expect(() => pochaEngine.applyAction(state, 'p1', { type: 'PLACE_BID', bid: 1 })).toThrow();

    state = pochaEngine.applyAction(state, 'p1', { type: 'PLACE_BID', bid: 0 });
    expect(state.phase).toBe('PLAYING');
    // Mano (p2) leads the first trick
    expect(state.currentTurnIndex).toBe(1);
  });

  it('evaluates trick winners using traditional Spanish card hierarchy', () => {
    const trick1: PochaTrickCard[] = [
      { playerId: 'p1', card: card('oros', 12) }, // Rey
      { playerId: 'p2', card: card('oros', 3) }, // 3 beats Rey
      { playerId: 'p3', card: card('oros', 1) }, // As beats 3
    ];
    expect(getPochaTrickWinner(trick1, 'copas').playerId).toBe('p3');

    const trick2: PochaTrickCard[] = [
      { playerId: 'p1', card: card('oros', 1) }, // As of lead suit
      { playerId: 'p2', card: card('copas', 2) }, // Lowest trump beats As of lead suit
      { playerId: 'p3', card: card('espadas', 1) }, // Off-suit As loses
    ];
    expect(getPochaTrickWinner(trick2, 'copas').playerId).toBe('p2');
  });

  it('enforces follow-suit, mount, trump, and over-trump rules', () => {
    const trumpSuit = 'espadas';

    // 1. Must follow lead suit and mount if possible
    const trickLeadOros: PochaTrickCard[] = [{ playerId: 'p1', card: card('oros', 10) }];
    const hand1 = [card('oros', 4), card('oros', 12), card('espadas', 1)];
    expect(getPochaPlayableCards(hand1, trickLeadOros, trumpSuit).map((c) => c.id)).toEqual([
      'oros-12',
    ]);

    // 2. If holding lead suit but cannot beat current winner, play any lead suit card
    const trickLeadAs: PochaTrickCard[] = [{ playerId: 'p1', card: card('oros', 1) }];
    const hand2 = [card('oros', 4), card('oros', 12), card('espadas', 1)];
    expect(getPochaPlayableCards(hand2, trickLeadAs, trumpSuit).map((c) => c.id)).toEqual([
      'oros-4',
      'oros-12',
    ]);

    // 3. If trick is already trumped and player has lead suit, any lead suit card is legal
    const trickAlreadyTrumped: PochaTrickCard[] = [
      { playerId: 'p1', card: card('oros', 4) },
      { playerId: 'p2', card: card('espadas', 5) },
    ];
    const hand3 = [card('oros', 2), card('oros', 1)];
    expect(getPochaPlayableCards(hand3, trickAlreadyTrumped, trumpSuit).map((c) => c.id)).toEqual([
      'oros-2',
      'oros-1',
    ]);

    // 4. Void in lead suit, trick not trumped yet => must trump
    const hand4 = [card('copas', 1), card('espadas', 2), card('espadas', 10)];
    expect(getPochaPlayableCards(hand4, trickLeadOros, trumpSuit).map((c) => c.id)).toEqual([
      'espadas-2',
      'espadas-10',
    ]);

    // 5. Void in lead suit, trick already trumped => must over-trump if possible
    const hand5 = [card('copas', 1), card('espadas', 2), card('espadas', 10)];
    expect(getPochaPlayableCards(hand5, trickAlreadyTrumped, trumpSuit).map((c) => c.id)).toEqual([
      'espadas-10',
    ]);

    // 6. Void in lead suit, trick already trumped, only lower trumps => any card allowed
    const hand6 = [card('copas', 1), card('espadas', 2), card('bastos', 4)];
    expect(getPochaPlayableCards(hand6, trickAlreadyTrumped, trumpSuit).map((c) => c.id)).toEqual([
      'copas-1',
      'espadas-2',
      'bastos-4',
    ]);
  });

  it('scores hits and misses accurately', () => {
    expect(calculatePochaRoundDelta(0, 0)).toBe(10);
    expect(calculatePochaRoundDelta(1, 1)).toBe(15);
    expect(calculatePochaRoundDelta(3, 3)).toBe(25);
    expect(calculatePochaRoundDelta(2, 1)).toBe(-5);
    expect(calculatePochaRoundDelta(0, 2)).toBe(-10);
  });

  it('hides opponent hands in getPlayerView', () => {
    const state = pochaEngine.init(makePlayers(4), { maxHandSize: 5 }, 77);
    const view = pochaEngine.getPlayerView(state, 'p2');
    expect(view.hand).toEqual(state.hands['p2']);
    expect(view.selfId).toBe('p2');
    expect(view.players.find((p) => p.id === 'p1')?.cardCount).toBe(1);
    expect('hands' in view).toBe(false);
  });

  it('completes full bot-vs-bot matches cleanly across player counts and seeds', () => {
    const scenarios = [
      { playerCount: 2, maxHandSize: 5, seed: 101 },
      { playerCount: 3, maxHandSize: 5, seed: 202 },
      { playerCount: 4, maxHandSize: 5, seed: 303 },
      { playerCount: 4, maxHandSize: 10, seed: 404 }, // Full 40-card peak round!
    ];

    for (const { playerCount, maxHandSize, seed } of scenarios) {
      let state = pochaEngine.init(makePlayers(playerCount), { maxHandSize }, seed);
      let safetySteps = 0;

      while (!pochaEngine.isGameOver(state)) {
        safetySteps += 1;
        expect(safetySteps).toBeLessThan(2000);

        const activePlayer = state.players[state.currentTurnIndex]!;
        const view = pochaEngine.getPlayerView(state, activePlayer.id);
        const valid = pochaEngine.getValidActions(state, activePlayer.id);
        expect(valid.length).toBeGreaterThan(0);

        const action = pochaBot.chooseAction(view, valid);
        state = pochaEngine.applyAction(state, activePlayer.id, action);
      }

      const result = pochaEngine.getResult(state);
      expect(result).not.toBeNull();
      expect(result!.standings).toHaveLength(playerCount);
      expect(result!.winnerId).toBe(result!.standings[0]!.playerId);
      expect(state.roundNumber).toBe(state.roundSchedule.length);
    }
  });
});
