import type { Card, CardRank } from '../../core/deck.js';
import type { BotStrategy } from '../../core/engine.js';
import type { MentirosoAction, MentirosoPlayerView } from './types.js';

/**
 * Heuristic bot for "El Mentiroso".
 *
 * Strategy:
 * - Always calls "¡Mentiroso!" if mathematically certain (own copies of declaredRank + lastPlay.count > 4).
 * - On final win challenge (pendingWinnerId), calls liar if suspicious or if it's the only way to avoid losing.
 * - On a clean table, leads with its largest group of same-rank cards (truthfully).
 * - On an active round, plays truthful matching cards when available; otherwise decides between
 *   calling liar (especially on bold multi-card claims) or bluffing with a single card.
 */
export class MentirosoBot implements BotStrategy<MentirosoPlayerView, MentirosoAction> {
  chooseAction(
    view: MentirosoPlayerView,
    validActions: readonly MentirosoAction[],
  ): MentirosoAction {
    if (validActions.length === 0) {
      throw new Error('MentirosoBot received no valid actions.');
    }

    if (validActions.length === 1) {
      return validActions[0]!;
    }

    const callLiar = validActions.find((a) => a.type === 'CALL_LIAR');
    const acceptWin = validActions.find((a) => a.type === 'ACCEPT_WIN');
    const lastPlay = view.lastPlay;

    // 1. Check mathematical certainty of a lie (there are only 4 cards of each rank in a Spanish deck)
    if (callLiar && lastPlay) {
      const ownCountOfClaimed = view.hand.filter((c) => c.rank === lastPlay.declaredRank).length;
      if (ownCountOfClaimed + lastPlay.count > 4) {
        return callLiar;
      }
    }

    // 2. Pending winner challenge: always challenge if we'd lose anyway unless last play looked very honest
    if (view.pendingWinnerId && callLiar && acceptWin && lastPlay) {
      // If they played 2+ cards to win, challenge aggressively; if 1 card, challenge ~65% deterministically by turn
      if (lastPlay.count >= 2 || (view.turnNumber + view.hand.length) % 3 !== 0) {
        return callLiar;
      }
      return acceptWin;
    }

    // 3. Active round (currentClaimRank !== null)
    if (view.currentClaimRank !== null) {
      const rank = view.currentClaimRank;
      const matching = view.hand
        .filter((c) => c.rank === rank)
        .slice(0, view.config.maxCardsPerPlay);

      // If previous player claimed 3+ cards and we hold at least 1, very likely a lie
      if (callLiar && lastPlay && lastPlay.count >= 3 && matching.length >= 1) {
        return callLiar;
      }

      // If we have truthful cards, play them!
      if (matching.length > 0) {
        return {
          type: 'PLAY_CARDS',
          cardIds: matching.map((c) => c.id),
          declaredRank: rank,
        };
      }

      // No matching cards: decide between calling liar or bluffing 1 card
      if (callLiar && lastPlay) {
        const looksSuspicious =
          lastPlay.count >= 3 ||
          (lastPlay.count === 2 && view.pileCount <= 4) ||
          view.pileCount >= 10;

        if (looksSuspicious && (view.turnNumber + view.pileCount) % 2 === 0) {
          return callLiar;
        }
      }

      // Bluff with a single card (prefer a rank we only hold 1 copy of)
      const bluffCard = this.pickSingleCardToBluff(view.hand);
      if (bluffCard) {
        return {
          type: 'PLAY_CARDS',
          cardIds: [bluffCard.id],
          declaredRank: rank,
        };
      }
    }

    // 4. Clean table: play our largest group of same-rank cards truthfully
    const bestGroup = this.pickLargestRankGroup(view.hand, view.config.maxCardsPerPlay);
    if (bestGroup) {
      return {
        type: 'PLAY_CARDS',
        cardIds: bestGroup.cards.map((c) => c.id),
        declaredRank: bestGroup.rank,
      };
    }

    return validActions[0]!;
  }

  private pickLargestRankGroup(
    hand: readonly Card[],
    maxCards: number,
  ): { rank: CardRank; cards: Card[] } | null {
    if (hand.length === 0) return null;

    const groups = new Map<CardRank, Card[]>();
    for (const card of hand) {
      const list = groups.get(card.rank) ?? [];
      list.push(card);
      groups.set(card.rank, list);
    }

    let best: { rank: CardRank; cards: Card[] } | null = null;
    for (const [rank, cards] of groups.entries()) {
      const capped = cards.slice(0, maxCards);
      if (!best || capped.length > best.cards.length) {
        best = { rank, cards: capped };
      }
    }

    return best;
  }

  private pickSingleCardToBluff(hand: readonly Card[]): Card | null {
    if (hand.length === 0) return null;

    const counts = new Map<CardRank, number>();
    for (const card of hand) {
      counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
    }

    const singleton = hand.find((c) => counts.get(c.rank) === 1);
    return singleton ?? hand[0] ?? null;
  }
}

export const mentirosoBot = new MentirosoBot();
