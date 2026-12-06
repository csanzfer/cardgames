import type { Card } from '../../core/deck.js';
import type { BotStrategy } from '../../core/engine.js';
import { comparePochaTrickCards, getPochaCardStrength, getPochaTrickWinner } from './engine.js';
import type { PochaAction, PochaPlayerView } from './types.js';

function estimateExpectedTricks(view: PochaPlayerView): number {
  const playerCount = Math.max(2, view.players.length);
  const playerFactor = playerCount === 2 ? 1.15 : playerCount === 3 ? 1.0 : 0.88;
  let expected = 0;

  for (const card of view.hand) {
    const isTrump = card.suit === view.trumpSuit;
    const strength = getPochaCardStrength(card);

    if (isTrump) {
      if (strength >= 12)
        expected += 0.95; // As de triunfo
      else if (strength >= 11)
        expected += 0.82; // 3 de triunfo
      else if (strength >= 10)
        expected += 0.68; // Rey de triunfo
      else if (strength >= 9)
        expected += 0.5; // Caballo de triunfo
      else if (strength >= 8)
        expected += 0.35; // Sota de triunfo
      else expected += 0.2;
    } else {
      if (strength >= 12)
        expected += 0.72 * playerFactor; // As
      else if (strength >= 11)
        expected += 0.48 * playerFactor; // 3
      else if (strength >= 10) expected += 0.24 * playerFactor; // Rey
    }
  }

  return Math.min(view.handSize, Math.max(0, expected));
}

function cardPowerForDiscard(card: Card, trumpSuit: string): number {
  const base = getPochaCardStrength(card);
  return card.suit === trumpSuit ? base + 20 : base;
}

export class PochaBot implements BotStrategy<PochaPlayerView, PochaAction> {
  chooseAction(view: PochaPlayerView, validActions: readonly PochaAction[]): PochaAction {
    if (validActions.length === 0) {
      throw new Error('No hay acciones válidas para el bot de La Pocha.');
    }

    if (validActions.length === 1) {
      return validActions[0]!;
    }

    if (view.phase === 'ROUND_END') {
      return validActions[0]!;
    }

    if (view.phase === 'BIDDING') {
      const target = estimateExpectedTricks(view);
      const bidActions = validActions.filter(
        (action): action is { readonly type: 'PLACE_BID'; readonly bid: number } =>
          action.type === 'PLACE_BID',
      );
      let best = bidActions[0]!;
      let bestDist = Math.abs(best.bid - target);
      for (const action of bidActions.slice(1)) {
        const dist = Math.abs(action.bid - target);
        if (dist < bestDist) {
          best = action;
          bestDist = dist;
        }
      }
      return best;
    }

    // PLAYING phase
    const selfSummary = view.players.find((p) => p.id === view.selfId);
    const needTricks = (selfSummary?.bid ?? 0) - (selfSummary?.tricksWon ?? 0);
    const wantToWin = needTricks > 0;

    const handById = new Map(view.hand.map((c) => [c.id, c]));
    const playActions = validActions.filter(
      (action): action is { readonly type: 'PLAY_CARD'; readonly cardId: string } =>
        action.type === 'PLAY_CARD',
    );
    const candidates = playActions
      .map((action) => ({ action, card: handById.get(action.cardId) }))
      .filter(
        (
          entry,
        ): entry is {
          action: { readonly type: 'PLAY_CARD'; readonly cardId: string };
          card: Card;
        } => Boolean(entry.card),
      );

    if (candidates.length === 0) {
      return validActions[0]!;
    }

    // Leading a trick
    if (view.currentTrick.length === 0) {
      const sorted = [...candidates].sort(
        (a, b) =>
          cardPowerForDiscard(a.card, view.trumpSuit) - cardPowerForDiscard(b.card, view.trumpSuit),
      );
      return wantToWin ? sorted[sorted.length - 1]!.action : sorted[0]!.action;
    }

    // Following a trick
    const leadSuit = view.currentTrick[0]!.card.suit;
    const currentWinner = getPochaTrickWinner(view.currentTrick, view.trumpSuit).card;

    const winningCandidates = candidates.filter(
      ({ card }) => comparePochaTrickCards(card, currentWinner, leadSuit, view.trumpSuit) > 0,
    );
    const losingCandidates = candidates.filter(
      ({ card }) => comparePochaTrickCards(card, currentWinner, leadSuit, view.trumpSuit) <= 0,
    );

    if (wantToWin) {
      if (winningCandidates.length > 0) {
        // Win with the cheapest winning card
        winningCandidates.sort(
          (a, b) =>
            cardPowerForDiscard(a.card, view.trumpSuit) -
            cardPowerForDiscard(b.card, view.trumpSuit),
        );
        return winningCandidates[0]!.action;
      }
      // Cannot win: dump weakest card
      losingCandidates.sort(
        (a, b) =>
          cardPowerForDiscard(a.card, view.trumpSuit) - cardPowerForDiscard(b.card, view.trumpSuit),
      );
      return losingCandidates[0]!.action;
    }

    // Wants to avoid winning
    if (losingCandidates.length > 0) {
      // Dump highest dangerous card that still loses this trick
      losingCandidates.sort(
        (a, b) =>
          cardPowerForDiscard(b.card, view.trumpSuit) - cardPowerForDiscard(a.card, view.trumpSuit),
      );
      return losingCandidates[0]!.action;
    }

    // Forced to win: play cheapest winning card
    winningCandidates.sort(
      (a, b) =>
        cardPowerForDiscard(a.card, view.trumpSuit) - cardPowerForDiscard(b.card, view.trumpSuit),
    );
    return winningCandidates[0]!.action;
  }
}

export const pochaBot = new PochaBot();
