import type { Card, DeckSize, Suit } from '../../core/deck.js';
import type { EnginePlayer } from '../../core/engine.js';

export interface PochaConfig {
  readonly deckSize?: DeckSize;
  /** Maximum hand size at the peak of the up-and-down round schedule (default 5 → 9 rounds). */
  readonly maxHandSize?: number;
}

export const DEFAULT_POCHA_CONFIG: Required<PochaConfig> = {
  deckSize: 40,
  maxHandSize: 5,
};

export type PochaPhase = 'BIDDING' | 'PLAYING' | 'ROUND_END';

export interface PochaTrickCard {
  readonly playerId: string;
  readonly card: Card;
}

export interface PochaCompletedTrick {
  readonly trickNumber: number;
  readonly leadSuit: Suit;
  readonly cards: readonly PochaTrickCard[];
  readonly winnerId: string;
}

export interface PochaRoundPlayerScore {
  readonly playerId: string;
  readonly bid: number;
  readonly tricksWon: number;
  readonly hit: boolean;
  readonly roundDelta: number;
  readonly totalScore: number;
}

export interface PochaRoundSummary {
  readonly roundNumber: number;
  readonly handSize: number;
  readonly trumpSuit: Suit;
  readonly scores: readonly PochaRoundPlayerScore[];
}

export type PochaAction =
  | { readonly type: 'PLACE_BID'; readonly bid: number }
  | { readonly type: 'PLAY_CARD'; readonly cardId: string }
  | { readonly type: 'NEXT_ROUND' };

export interface PochaState {
  readonly config: Required<PochaConfig>;
  readonly players: readonly EnginePlayer[];
  readonly hands: Readonly<Record<string, readonly Card[]>>;
  readonly scores: Readonly<Record<string, number>>;
  readonly hitsCount: Readonly<Record<string, number>>;
  /** Round schedule of hand sizes, e.g. [1, 2, 3, 4, 5, 4, 3, 2, 1]. */
  readonly roundSchedule: readonly number[];
  /** 1-based current round number. */
  readonly roundNumber: number;
  readonly handSize: number;
  readonly dealerIndex: number;
  readonly trumpCard: Card;
  readonly trumpSuit: Suit;
  readonly phase: PochaPhase;
  /** Bids placed in the current round (null if not yet bid). */
  readonly bids: Readonly<Record<string, number | null>>;
  /** Tricks won by each player in the current round. */
  readonly tricksWon: Readonly<Record<string, number>>;
  readonly currentTrick: readonly PochaTrickCard[];
  readonly trickNumber: number;
  readonly lastCompletedTrick: PochaCompletedTrick | null;
  readonly currentTurnIndex: number;
  readonly turnNumber: number;
  readonly seedCounter: number;
  readonly lastRoundSummary: PochaRoundSummary | null;
  readonly winnerId: string | null;
}

export interface PochaPlayerSummary {
  readonly id: string;
  readonly name: string;
  readonly isBot: boolean;
  readonly seatIndex: number;
  readonly cardCount: number;
  readonly score: number;
  readonly bid: number | null;
  readonly tricksWon: number;
  readonly isDealer: boolean;
  readonly isCurrentTurn: boolean;
}

export interface PochaPlayerView {
  readonly gameId: 'pocha';
  readonly config: Required<PochaConfig>;
  readonly selfId: string;
  readonly hand: readonly Card[];
  readonly players: readonly PochaPlayerSummary[];
  readonly roundNumber: number;
  readonly totalRounds: number;
  readonly handSize: number;
  readonly dealerId: string;
  readonly trumpCard: Card;
  readonly trumpSuit: Suit;
  readonly phase: PochaPhase;
  /** Forbidden bid for the dealer (postre) during BIDDING, or null if not applicable. */
  readonly forbiddenBid: number | null;
  readonly totalBidsPlaced: number;
  readonly currentTrick: readonly PochaTrickCard[];
  readonly trickNumber: number;
  readonly lastCompletedTrick: PochaCompletedTrick | null;
  readonly currentPlayerId: string;
  readonly turnNumber: number;
  readonly lastRoundSummary: PochaRoundSummary | null;
  readonly winnerId: string | null;
  readonly isGameOver: boolean;
}
