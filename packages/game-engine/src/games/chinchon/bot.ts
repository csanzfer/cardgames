import { getRankIndex, type Card, type DeckSize } from '../../core/deck.js';
import type { BotStrategy } from '../../core/engine.js';
import { evaluateChinchonHand, getChinchonCardPoints } from './evaluator.js';
import type { ChinchonAction, ChinchonPlayerView } from './types.js';

/**
 * Evaluates a 7-card hand for bot decision-making (lower is better):
 * combines actual deadwood points with proto-meld synergy (pairs & adjacent suited cards)
 * so bots actively build sets and runs instead of looping on high figures.
 */
function scoreSevenCardHand(hand: readonly Card[], deckSize: DeckSize): number {
  const evalResult = evaluateChinchonHand(hand, deckSize);
  if (evalResult.isChinchon) return -100;
  if (evalResult.deadwoodPoints === 0) return -30;

  let score = evalResult.deadwoodPoints;
  const unmatched = evalResult.unmatched;

  // Reward pairs and consecutive suited proto-melds among unmatched cards
  for (let i = 0; i < unmatched.length; i += 1) {
    for (let j = i + 1; j < unmatched.length; j += 1) {
      const a = unmatched[i]!;
      const b = unmatched[j]!;
      if (a.rank === b.rank) {
        score -= 4.5;
      } else if (a.suit === b.suit) {
        const diff = Math.abs(getRankIndex(a.rank, deckSize) - getRankIndex(b.rank, deckSize));
        if (diff === 1) {
          score -= 4.5;
        } else if (diff === 2) {
          score -= 1.8;
        }
      }
    }
  }

  return score;
}

/**
 * Heuristic bot for Chinchón.
 *
 * Strategy:
 * - DRAW phase: takes topDiscard if it allows closing immediately or meaningfully improves
 *   hand score (deadwood + proto-melds). Otherwise draws from the deck.
 * - DISCARD phase: closes immediately if any legal discard yields Chinchón, -10, or <= maxClosePoints.
 *   Otherwise discards the card that leaves the lowest heuristic hand score.
 * - ROUND_END phase: advances to the next round.
 */
export class ChinchonBot implements BotStrategy<ChinchonPlayerView, ChinchonAction> {
  chooseAction(view: ChinchonPlayerView, validActions: readonly ChinchonAction[]): ChinchonAction {
    if (validActions.length === 0) {
      throw new Error('ChinchonBot received no valid actions.');
    }

    if (validActions.length === 1) {
      return validActions[0]!;
    }

    if (view.phase === 'ROUND_END') {
      return { type: 'NEXT_ROUND' };
    }

    const deckSize = view.config.deckSize;

    if (view.phase === 'DRAW') {
      const drawDiscard = validActions.find((a) => a.type === 'DRAW_DISCARD');
      const drawDeck = validActions.find((a) => a.type === 'DRAW_DECK');

      if (drawDiscard && view.topDiscard) {
        const currentScore = scoreSevenCardHand(view.hand, deckSize);
        const withDiscard = [...view.hand, view.topDiscard];

        let bestAfterDiscard = Infinity;
        let canCloseAfterDiscard = false;

        for (let i = 0; i < withDiscard.length; i += 1) {
          if (withDiscard[i]!.id === view.topDiscard.id) continue;
          const seven = withDiscard.filter((_, idx) => idx !== i);
          const evalResult = evaluateChinchonHand(seven, deckSize);
          if (evalResult.isChinchon || evalResult.deadwoodPoints <= view.config.maxClosePoints) {
            canCloseAfterDiscard = true;
          }
          const score = scoreSevenCardHand(seven, deckSize);
          if (score < bestAfterDiscard) {
            bestAfterDiscard = score;
          }
        }

        if (canCloseAfterDiscard || bestAfterDiscard <= currentScore - 3.5) {
          return drawDiscard;
        }
      }

      return drawDeck ?? validActions[0]!;
    }

    // DISCARD phase: check if we can close the round
    const closeActions = validActions.filter(
      (a): a is { type: 'CLOSE_ROUND'; cardId: string } => a.type === 'CLOSE_ROUND',
    );
    if (closeActions.length > 0) {
      let bestClose = closeActions[0]!;
      let bestScore = Infinity;

      for (const action of closeActions) {
        const remaining = view.hand.filter((c) => c.id !== action.cardId);
        const evalResult = evaluateChinchonHand(remaining, deckSize);
        const score = evalResult.isChinchon ? -100 : evalResult.deadwoodPoints;
        if (score < bestScore) {
          bestScore = score;
          bestClose = action;
        }
      }

      return bestClose;
    }

    // Otherwise pick the legal discard that leaves minimum heuristic score
    const discardActions = validActions.filter(
      (a): a is { type: 'DISCARD'; cardId: string } => a.type === 'DISCARD',
    );

    let bestDiscard = discardActions[0] ?? validActions[0]!;
    let bestScore = Infinity;
    let bestDroppedPoints = -1;

    for (const action of discardActions) {
      const dropped = view.hand.find((c) => c.id === action.cardId);
      const remaining = view.hand.filter((c) => c.id !== action.cardId);
      const score = scoreSevenCardHand(remaining, deckSize);
      const droppedPoints = dropped ? getChinchonCardPoints(dropped) : 0;

      if (score < bestScore || (score === bestScore && droppedPoints > bestDroppedPoints)) {
        bestScore = score;
        bestDroppedPoints = droppedPoints;
        bestDiscard = action;
      }
    }

    return bestDiscard;
  }
}

export const chinchonBot = new ChinchonBot();
