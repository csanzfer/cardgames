import { describe, expect, it } from 'vitest';
import {
  SUITS,
  createSpanishDeck,
  getNextRank,
  getPrevRank,
  shuffleCards,
  sortCards,
} from '../src/index.js';

describe('Spanish Deck utilities', () => {
  it('creates a 40-card Spanish deck without 8s and 9s', () => {
    const deck = createSpanishDeck(40);
    expect(deck).toHaveLength(40);
    expect(deck.some((c) => c.rank === 8 || c.rank === 9)).toBe(false);

    for (const suit of SUITS) {
      expect(deck.filter((c) => c.suit === suit)).toHaveLength(10);
    }
  });

  it('creates a 48-card Spanish deck including 8s and 9s', () => {
    const deck = createSpanishDeck(48);
    expect(deck).toHaveLength(48);
    expect(deck.filter((c) => c.rank === 8)).toHaveLength(4);
    expect(deck.filter((c) => c.rank === 9)).toHaveLength(4);
  });

  it('handles 7 <-> 10 jump in 40-card deck and normal sequence in 48-card deck', () => {
    expect(getNextRank(7, 40)).toBe(10);
    expect(getPrevRank(10, 40)).toBe(7);
    expect(getPrevRank(1, 40)).toBeNull();
    expect(getNextRank(12, 40)).toBeNull();

    expect(getNextRank(7, 48)).toBe(8);
    expect(getPrevRank(10, 48)).toBe(9);
  });

  it('shuffles deterministically when given a seed and does not mutate input', () => {
    const original = createSpanishDeck(40);
    const snapshot = original.map((c) => c.id);

    const shuffleA = shuffleCards(original, 12345);
    const shuffleB = shuffleCards(original, 12345);
    const shuffleC = shuffleCards(original, 99999);

    expect(original.map((c) => c.id)).toEqual(snapshot);
    expect(shuffleA.map((c) => c.id)).toEqual(shuffleB.map((c) => c.id));
    expect(shuffleA.map((c) => c.id)).not.toEqual(shuffleC.map((c) => c.id));
    expect(sortCards(shuffleA).map((c) => c.id)).toEqual(snapshot);
  });
});
