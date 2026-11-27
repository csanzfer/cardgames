import type { Card, CardRank, DeckSize, Suit } from '../../core/deck.js';
import type { EnginePlayer } from '../../core/engine.js';

export interface CinquilloConfig {
  /**
   * When true, activates "Cinquillo cabrón": players may pass voluntarily even
   * when holding playable cards (except on turn 1 or when everyone else already passed).
   */
  readonly allowVoluntaryPass: boolean;
  readonly deckSize?: DeckSize;
}

export const DEFAULT_CINQUILLO_CONFIG: Required<CinquilloConfig> = {
  allowVoluntaryPass: false,
  deckSize: 40,
};

export interface SuitLane {
  readonly suit: Suit;
  readonly low: CardRank | null;
  readonly high: CardRank | null;
  readonly cards: readonly Card[];
}

export type CinquilloBoard = Readonly<Record<Suit, SuitLane>>;

export type CinquilloAction =
  | { readonly type: 'PLAY_CARD'; readonly cardId: string }
  | { readonly type: 'PASS' };

export interface CinquilloLastAction {
  readonly playerId: string;
  readonly action: CinquilloAction;
  readonly turn: number;
}

export interface CinquilloState {
  readonly config: Required<CinquilloConfig>;
  readonly players: readonly EnginePlayer[];
  readonly hands: Readonly<Record<string, readonly Card[]>>;
  readonly board: CinquilloBoard;
  readonly currentTurnIndex: number;
  readonly turnNumber: number;
  readonly consecutivePasses: number;
  readonly winnerId: string | null;
  readonly lastAction: CinquilloLastAction | null;
}

export interface CinquilloPlayerSummary {
  readonly id: string;
  readonly name: string;
  readonly isBot: boolean;
  readonly seatIndex: number;
  readonly cardCount: number;
  readonly isCurrentTurn: boolean;
}

export interface CinquilloPlayerView {
  readonly gameId: 'cinquillo';
  readonly config: Required<CinquilloConfig>;
  readonly selfId: string;
  readonly hand: readonly Card[];
  readonly players: readonly CinquilloPlayerSummary[];
  readonly board: CinquilloBoard;
  readonly currentPlayerId: string;
  readonly turnNumber: number;
  readonly consecutivePasses: number;
  readonly mustPlayDueToDeadlock: boolean;
  readonly winnerId: string | null;
  readonly lastAction: CinquilloLastAction | null;
  readonly isGameOver: boolean;
}
