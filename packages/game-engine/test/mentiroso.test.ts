import { describe, expect, it } from 'vitest';
import { MentirosoBot, MentirosoEngine, type EnginePlayer } from '../src/index.js';

function makePlayers(count: number): EnginePlayer[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `p${index + 1}`,
    name: `Jugador ${index + 1}`,
    isBot: true,
    seatIndex: index,
  }));
}

describe('MentirosoEngine', () => {
  const engine = new MentirosoEngine();
  const bot = new MentirosoBot();

  it('validates player count (2 to 4 players) and deals all 40 cards', () => {
    expect(() => engine.init(makePlayers(1), {})).toThrow();
    expect(() => engine.init(makePlayers(5), {})).toThrow();

    const state = engine.init(makePlayers(4), {}, 42);
    const totalCards =
      Object.values(state.hands).reduce((sum, h) => sum + h.length, 0) +
      state.discardedRanks.length * 4;
    expect(totalCards).toBe(40);
    expect(state.pile).toHaveLength(0);
    expect(state.currentClaimRank).toBeNull();
  });

  it('automatically discards 4-of-a-kind sets after picking up the pile and prevents declaring discarded ranks', () => {
    const base = engine.init(makePlayers(2), {}, 12);
    // p1 has 3 tens + 1 seven; p2 has the 4th ten + 1 ace
    const custom = {
      ...base,
      discardedRanks: [],
      hands: {
        p1: [
          { id: 'oros-7', suit: 'oros' as const, rank: 7 as const },
          { id: 'oros-10', suit: 'oros' as const, rank: 10 as const },
          { id: 'copas-10', suit: 'copas' as const, rank: 10 as const },
          { id: 'espadas-10', suit: 'espadas' as const, rank: 10 as const },
        ],
        p2: [
          { id: 'bastos-1', suit: 'bastos' as const, rank: 1 as const },
          { id: 'bastos-10', suit: 'bastos' as const, rank: 10 as const },
        ],
      },
      currentTurnIndex: 1,
    };

    // p2 plays bastos-10 truthfully declaring 10
    const afterP2 = engine.applyAction(custom, 'p2', {
      type: 'PLAY_CARDS',
      cardIds: ['bastos-10'],
      declaredRank: 10,
    });

    // p1 wrongly calls "¡Mentiroso!" -> p1 picks up bastos-10, completing all four 10s!
    // All four 10s must be automatically removed from p1's hand and added to discardedRanks.
    const afterChallenge = engine.applyAction(afterP2, 'p1', { type: 'CALL_LIAR' });
    expect(afterChallenge.discardedRanks).toEqual([10]);
    expect(afterChallenge.hands['p1']!.map((c) => c.id)).toEqual(['oros-7']);

    // Declaring 10 on the next round is rejected because all four 10s are out of the deck
    expect(() =>
      engine.applyAction(afterChallenge, 'p2', {
        type: 'PLAY_CARDS',
        cardIds: ['bastos-1'],
        declaredRank: 10,
      }),
    ).toThrow();

    // Duplicate cardIds are rejected
    expect(() =>
      engine.applyAction(afterChallenge, 'p2', {
        type: 'PLAY_CARDS',
        cardIds: ['bastos-1', 'bastos-1'],
        declaredRank: 1,
      }),
    ).toThrow();
  });

  it('hides rival hands and face-down pile cards in getPlayerView', () => {
    const state = engine.init(makePlayers(3), {}, 77);
    const p1Card = state.hands['p1']![0]!;
    const afterPlay = engine.applyAction(state, 'p1', {
      type: 'PLAY_CARDS',
      cardIds: [p1Card.id],
      declaredRank: p1Card.rank,
    });

    const viewP2 = engine.getPlayerView(afterPlay, 'p2');
    expect(viewP2.pileCount).toBe(1);
    expect(viewP2.currentClaimRank).toBe(p1Card.rank);
    expect(viewP2.lastPlay).toEqual({
      playerId: 'p1',
      count: 1,
      declaredRank: p1Card.rank,
      turn: 1,
    });
    expect(viewP2.canCallLiar).toBe(true);
    expect('pile' in viewP2).toBe(false);
    expect('hands' in viewP2).toBe(false);
    expect('cards' in (viewP2.lastPlay ?? {})).toBe(false);
  });

  it('resolves a truthful vs lying "¡Mentiroso!" challenge (including out-of-turn accusations)', () => {
    const state = engine.init(makePlayers(3), {}, 10);
    const p1Card = state.hands['p1']![0]!;
    const lieRank = p1Card.rank === 12 ? 1 : 12;

    // p1 lies about the card rank
    const afterLie = engine.applyAction(state, 'p1', {
      type: 'PLAY_CARDS',
      cardIds: [p1Card.id],
      declaredRank: lieRank,
    });

    // p3 (out of turn!) calls "¡Mentiroso!"
    expect(engine.canPlayerCallLiar(afterLie, 'p3')).toBe(true);
    expect(engine.canPlayerCallLiar(afterLie, 'p1')).toBe(false);

    const afterCatch = engine.applyAction(afterLie, 'p3', { type: 'CALL_LIAR' });
    expect(afterCatch.lastResolution?.wasLie).toBe(true);
    expect(afterCatch.lastResolution?.loserId).toBe('p1');
    expect(afterCatch.pile).toHaveLength(0);
    expect(afterCatch.currentClaimRank).toBeNull();
    // p1 took the pile back, and p3 (the accuser) starts the next round
    expect(afterCatch.players[afterCatch.currentTurnIndex]?.id).toBe('p3');

    // Now p3 tells the truth, and p2 wrongly calls "¡Mentiroso!"
    const p3Card = afterCatch.hands['p3']![0]!;
    const afterTruth = engine.applyAction(afterCatch, 'p3', {
      type: 'PLAY_CARDS',
      cardIds: [p3Card.id],
      declaredRank: p3Card.rank,
    });
    const afterWrongCall = engine.applyAction(afterTruth, 'p2', { type: 'CALL_LIAR' });
    expect(afterWrongCall.lastResolution?.wasLie).toBe(false);
    expect(afterWrongCall.lastResolution?.loserId).toBe('p2');
    expect(afterWrongCall.players[afterWrongCall.currentTurnIndex]?.id).toBe('p3');
  });

  it('handles final-card challenge: winning on ACCEPT_WIN or honest CALL_LIAR, continuing if caught lying', () => {
    const base = engine.init(makePlayers(2), {}, 5);
    const custom = {
      ...base,
      hands: {
        p1: [{ id: 'oros-7', suit: 'oros' as const, rank: 7 as const }],
        p2: [
          { id: 'copas-1', suit: 'copas' as const, rank: 1 as const },
          { id: 'copas-2', suit: 'copas' as const, rank: 2 as const },
        ],
      },
    };

    // Case A: p1 plays last card truthfully, p2 accepts -> p1 wins
    const pendingHonest = engine.applyAction(custom, 'p1', {
      type: 'PLAY_CARDS',
      cardIds: ['oros-7'],
      declaredRank: 7,
    });
    expect(pendingHonest.pendingWinnerId).toBe('p1');
    expect(engine.isGameOver(pendingHonest)).toBe(false);

    const accepted = engine.applyAction(pendingHonest, 'p2', { type: 'ACCEPT_WIN' });
    expect(engine.isGameOver(accepted)).toBe(true);
    expect(accepted.winnerId).toBe('p1');

    // Case B: p2 calls liar on honest final card -> p1 still wins immediately
    const challengedHonest = engine.applyAction(pendingHonest, 'p2', { type: 'CALL_LIAR' });
    expect(engine.isGameOver(challengedHonest)).toBe(true);
    expect(challengedHonest.winnerId).toBe('p1');

    // Case C: p1 lies on final card, p2 catches -> p1 takes pile and game continues
    const pendingLie = engine.applyAction(custom, 'p1', {
      type: 'PLAY_CARDS',
      cardIds: ['oros-7'],
      declaredRank: 12,
    });
    const caught = engine.applyAction(pendingLie, 'p2', { type: 'CALL_LIAR' });
    expect(engine.isGameOver(caught)).toBe(false);
    expect(caught.hands['p1']).toHaveLength(1);
    expect(caught.players[caught.currentTurnIndex]?.id).toBe('p2');
  });

  it('completes full simulated bot-vs-bot games cleanly for 2, 3, and 4 players', () => {
    for (const count of [2, 3, 4]) {
      const players = makePlayers(count);
      let state = engine.init(players, {}, 2000 + count * 31);
      let safety = 0;

      while (!engine.isGameOver(state) && safety < 600) {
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
      expect(result!.standings[0]!.cardsRemaining).toBe(0);
    }
  });
});
