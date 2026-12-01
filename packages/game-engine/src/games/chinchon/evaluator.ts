import { getRankIndex, sortCards, type Card, type DeckSize } from '../../core/deck.js';
import type { ChinchonHandEvaluation, ChinchonMeld } from './types.js';

export function getChinchonCardPoints(card: Card): number {
  return card.rank <= 9 ? card.rank : 10;
}

interface CandidateMeld {
  readonly type: 'SET' | 'RUN';
  readonly mask: number;
  readonly cards: readonly Card[];
}

function generateCandidateMelds(cards: readonly Card[], deckSize: DeckSize): CandidateMeld[] {
  const candidates: CandidateMeld[] = [];
  const n = cards.length;

  // 1. Sets (3 or 4 cards of the same rank)
  const byRank = new Map<number, number[]>();
  for (let i = 0; i < n; i += 1) {
    const rank = cards[i]!.rank;
    const list = byRank.get(rank) ?? [];
    list.push(i);
    byRank.set(rank, list);
  }

  for (const indices of byRank.values()) {
    if (indices.length >= 3) {
      // All 3-card subsets
      for (let a = 0; a < indices.length; a += 1) {
        for (let b = a + 1; b < indices.length; b += 1) {
          for (let c = b + 1; c < indices.length; c += 1) {
            const ia = indices[a]!;
            const ib = indices[b]!;
            const ic = indices[c]!;
            candidates.push({
              type: 'SET',
              mask: (1 << ia) | (1 << ib) | (1 << ic),
              cards: [cards[ia]!, cards[ib]!, cards[ic]!],
            });
          }
        }
      }
    }
    if (indices.length === 4) {
      const mask = indices.reduce((m, idx) => m | (1 << idx), 0);
      candidates.push({
        type: 'SET',
        mask,
        cards: indices.map((idx) => cards[idx]!),
      });
    }
  }

  // 2. Runs (3..7 consecutive cards of the same suit in deck rank order)
  const bySuit = new Map<string, { idx: number; rankPos: number }[]>();
  for (let i = 0; i < n; i += 1) {
    const card = cards[i]!;
    const list = bySuit.get(card.suit) ?? [];
    list.push({ idx: i, rankPos: getRankIndex(card.rank, deckSize) });
    bySuit.set(card.suit, list);
  }

  for (const suited of bySuit.values()) {
    if (suited.length < 3) continue;
    suited.sort((a, b) => a.rankPos - b.rankPos);

    for (let start = 0; start < suited.length; start += 1) {
      let runMask = 1 << suited[start]!.idx;
      const runCards: Card[] = [cards[suited[start]!.idx]!];

      for (let end = start + 1; end < suited.length; end += 1) {
        const prev = suited[end - 1]!;
        const curr = suited[end]!;
        if (curr.rankPos !== prev.rankPos + 1) {
          break;
        }
        runMask |= 1 << curr.idx;
        runCards.push(cards[curr.idx]!);
        if (runCards.length >= 3) {
          candidates.push({
            type: 'RUN',
            mask: runMask,
            cards: [...runCards],
          });
        }
      }
    }
  }

  return candidates;
}

/**
 * Finds the optimal non-overlapping melds for a Chinchón hand (typically 7 cards)
 * that minimizes deadwood points (tie-break: fewest unmatched cards, then Chinchón).
 */
export function evaluateChinchonHand(
  hand: readonly Card[],
  deckSize: DeckSize = 40,
): ChinchonHandEvaluation {
  const ordered = sortCards(hand);
  const n = ordered.length;
  const pointValues = ordered.map((c) => getChinchonCardPoints(c));
  const totalPoints = pointValues.reduce((sum, v) => sum + v, 0);

  if (n === 0) {
    return { melds: [], unmatched: [], deadwoodPoints: 0, isChinchon: false };
  }

  const candidates = generateCandidateMelds(ordered, deckSize);

  // Quick check for a 7-card Chinchón (single 7-card same-suit run)
  if (n === 7) {
    const chinchon = candidates.find((c) => c.type === 'RUN' && c.cards.length === 7);
    if (chinchon) {
      return {
        melds: [{ type: 'RUN', cards: chinchon.cards }],
        unmatched: [],
        deadwoodPoints: 0,
        isChinchon: true,
      };
    }
  }

  let bestDeadwood = totalPoints;
  let bestUnmatchedCount = n;
  let bestMelds: CandidateMeld[] = [];
  let bestUsedMask = 0;

  const chosen: CandidateMeld[] = [];

  const search = (
    startIdx: number,
    usedMask: number,
    matchedPoints: number,
    matchedCount: number,
  ): void => {
    const deadwood = totalPoints - matchedPoints;
    const unmatchedCount = n - matchedCount;

    if (
      deadwood < bestDeadwood ||
      (deadwood === bestDeadwood && unmatchedCount < bestUnmatchedCount)
    ) {
      bestDeadwood = deadwood;
      bestUnmatchedCount = unmatchedCount;
      bestMelds = [...chosen];
      bestUsedMask = usedMask;
    }

    if (deadwood === 0 && unmatchedCount === 0) {
      return;
    }

    for (let i = startIdx; i < candidates.length; i += 1) {
      const cand = candidates[i]!;
      if ((usedMask & cand.mask) !== 0) {
        continue;
      }

      let candPoints = 0;
      for (let bit = 0; bit < n; bit += 1) {
        if ((cand.mask & (1 << bit)) !== 0) {
          candPoints += pointValues[bit]!;
        }
      }

      chosen.push(cand);
      search(
        i + 1,
        usedMask | cand.mask,
        matchedPoints + candPoints,
        matchedCount + cand.cards.length,
      );
      chosen.pop();
    }
  };

  search(0, 0, 0, 0);

  const melds: ChinchonMeld[] = bestMelds.map((m) => ({
    type: m.type,
    cards: m.cards,
  }));

  const unmatched: Card[] = [];
  for (let i = 0; i < n; i += 1) {
    if ((bestUsedMask & (1 << i)) === 0) {
      unmatched.push(ordered[i]!);
    }
  }

  return {
    melds,
    unmatched,
    deadwoodPoints: bestDeadwood,
    isChinchon: false,
  };
}

/**
 * Given an 8-card hand (after drawing), returns all card IDs that can be discarded
 * to legally close the round (leaving 7 cards with deadwood <= maxClosePoints).
 */
export function getClosableDiscardIds(
  hand: readonly Card[],
  maxClosePoints: number,
  deckSize: DeckSize = 40,
): string[] {
  if (hand.length !== 8) {
    return [];
  }

  const closable: string[] = [];
  for (let i = 0; i < hand.length; i += 1) {
    const remaining = hand.filter((_, idx) => idx !== i);
    const evaluation = evaluateChinchonHand(remaining, deckSize);
    if (evaluation.isChinchon || evaluation.deadwoodPoints <= maxClosePoints) {
      closable.push(hand[i]!.id);
    }
  }

  return closable;
}
