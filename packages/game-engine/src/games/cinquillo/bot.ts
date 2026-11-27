import { getRankIndex, type Card } from '../../core/deck.js';
import type { BotStrategy } from '../../core/engine.js';
import type { CinquilloAction, CinquilloPlayerView } from './types.js';

/**
 * Heuristic bot for Cinquillo (both Classic and "Cinquillo cabrón" variants).
 *
 * Strategy:
 * - Prefer playing cards that unlock extreme cards (e.g. 1 or 12) we hold in the same suit.
 * - Prefer continuing suits where we have consecutive cards.
 * - Avoid opening a new suit with a 5 if we have no other cards in that suit (helping opponents).
 * - In "Cinquillo cabrón", if passing is legal and every playable move has a negative tactical score
 *   (e.g. only opening a suit we don't benefit from), choose PASS to block rivals.
 */
export class CinquilloBot implements BotStrategy<CinquilloPlayerView, CinquilloAction> {
  chooseAction(view: CinquilloPlayerView, validActions: readonly CinquilloAction[]): CinquilloAction {
    if (validActions.length === 0) {
      throw new Error('CinquilloBot received no valid actions.');
    }

    if (validActions.length === 1) {
      return validActions[0]!;
    }

    const deckSize = view.config.deckSize;
    const fiveIndex = getRankIndex(5, deckSize);
    const cardMap = new Map<string, Card>(view.hand.map((c) => [c.id, c]));

    let bestPlay: CinquilloAction | null = null;
    let bestScore = -Infinity;
    let passAction: CinquilloAction | null = null;

    for (const action of validActions) {
      if (action.type === 'PASS') {
        passAction = action;
        continue;
      }

      const card = cardMap.get(action.cardId);
      if (!card) {
        continue;
      }

      const score = this.scoreCardPlay(card, view, fiveIndex);
      if (score > bestScore) {
        bestScore = score;
        bestPlay = action;
      }
    }

    // In "Cinquillo cabrón", pass strategically if the only available plays hurt us
    // and we still have enough cards to afford holding back.
    if (
      passAction &&
      view.config.allowVoluntaryPass &&
      view.hand.length > 2 &&
      bestScore < -2
    ) {
      return passAction;
    }

    return bestPlay ?? validActions[0]!;
  }

  private scoreCardPlay(card: Card, view: CinquilloPlayerView, fiveIndex: number): number {
    const deckSize = view.config.deckSize;
    const cardIdx = getRankIndex(card.rank, deckSize);
    const sameSuitOtherCards = view.hand.filter(
      (c) => c.suit === card.suit && c.id !== card.id,
    );

    let score = 0;

    // 1. Opening a new suit with a 5
    if (card.rank === 5) {
      if (sameSuitOtherCards.length === 0) {
        // Opening a suit where we hold no other cards only helps opponents.
        score -= 8;
      } else {
        // Reward opening a suit where we hold several cards or far extremes.
        score += sameSuitOtherCards.length * 2.5;
      }
    } else {
      // 2. Extending an existing suit: check how many of our cards lie further in this direction
      const direction = cardIdx > fiveIndex ? 1 : -1;
      let cardsBehindThis = 0;
      let maxDistanceBehind = 0;
      let immediateFollowUp = false;

      for (const other of sameSuitOtherCards) {
        const otherIdx = getRankIndex(other.rank, deckSize);
        const delta = (otherIdx - cardIdx) * direction;
        if (delta > 0) {
          cardsBehindThis += 1;
          if (delta === 1) {
            immediateFollowUp = true;
          }
          if (delta > maxDistanceBehind) {
            maxDistanceBehind = delta;
          }
        }
      }

      // Unlocking our own extreme cards is very valuable
      score += cardsBehindThis * 3;
      score += maxDistanceBehind * 1.5;
      if (immediateFollowUp) {
        score += 2;
      }

      // If we have NO cards behind this one, playing an inner card may unblock opponents
      if (cardsBehindThis === 0) {
        const distanceFromFive = Math.abs(cardIdx - fiveIndex);
        // Extremes (1 or 12) don't unblock anyone; middle cards do
        if (distanceFromFive >= 4) {
          score += 3;
        } else {
          score -= 3;
        }
      }
    }

    // 3. When close to winning, prioritize emptying the hand aggressively
    if (view.hand.length <= 3) {
      score += 5;
    }

    return score;
  }
}

export const cinquilloBot = new CinquilloBot();
