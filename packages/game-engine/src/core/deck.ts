export const SUITS = ['oros', 'copas', 'espadas', 'bastos'] as const;
export type Suit = (typeof SUITS)[number];

export const RANKS_40 = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12] as const;
export const RANKS_48 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

export type CardRank = (typeof RANKS_48)[number];
export type DeckSize = 40 | 48;

export interface Card {
  readonly id: string;
  readonly suit: Suit;
  readonly rank: CardRank;
}

const SUIT_ORDER: Record<Suit, number> = {
  oros: 0,
  copas: 1,
  espadas: 2,
  bastos: 3,
};

export function createCardId(suit: Suit, rank: CardRank): string {
  return `${suit}-${rank}`;
}

export function getRanksForDeck(size: DeckSize = 40): readonly CardRank[] {
  return size === 48 ? RANKS_48 : RANKS_40;
}

export function createSpanishDeck(size: DeckSize = 40): Card[] {
  const ranks = getRanksForDeck(size);
  const deck: Card[] = [];

  for (const suit of SUITS) {
    for (const rank of ranks) {
      deck.push({
        id: createCardId(suit, rank),
        suit,
        rank,
      });
    }
  }

  return deck;
}

/**
 * Deterministic PRNG (Mulberry32) so tests and replays can reproduce exact shuffles.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleCards(cards: readonly Card[], seed?: number): Card[] {
  const result = [...cards];
  const random = seed !== undefined ? createSeededRng(seed) : Math.random;

  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const current = result[i]!;
    result[i] = result[j]!;
    result[j] = current;
  }

  return result;
}

export function sortCards(cards: readonly Card[]): Card[] {
  return [...cards].sort((a, b) => {
    const suitDiff = SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
    if (suitDiff !== 0) {
      return suitDiff;
    }
    return a.rank - b.rank;
  });
}

export function getPrevRank(rank: CardRank, deckSize: DeckSize = 40): CardRank | null {
  const ranks = getRanksForDeck(deckSize);
  const index = ranks.indexOf(rank);
  if (index <= 0) {
    return null;
  }
  return ranks[index - 1] ?? null;
}

export function getNextRank(rank: CardRank, deckSize: DeckSize = 40): CardRank | null {
  const ranks = getRanksForDeck(deckSize);
  const index = ranks.indexOf(rank);
  if (index === -1 || index >= ranks.length - 1) {
    return null;
  }
  return ranks[index + 1] ?? null;
}

export function getRankIndex(rank: CardRank, deckSize: DeckSize = 40): number {
  return getRanksForDeck(deckSize).indexOf(rank);
}
