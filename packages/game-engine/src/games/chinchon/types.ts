import type { Card, DeckSize } from '../../core/deck.js';
import type { EnginePlayer } from '../../core/engine.js';

export interface ChinchonConfig {
  readonly deckSize?: DeckSize;
  /** Score threshold above which a player is eliminated (default 100). */
  readonly targetScore?: number;
  /** Maximum deadwood points allowed to close a round (default 3). */
  readonly maxClosePoints?: number;
}

export const DEFAULT_CHINCHON_CONFIG: Required<ChinchonConfig> = {
  deckSize: 40,
  targetScore: 100,
  maxClosePoints: 3,
};

export type ChinchonPhase = 'DRAW' | 'DISCARD' | 'ROUND_END';

export type ChinchonMeldType = 'SET' | 'RUN';

export interface ChinchonMeld {
  readonly type: ChinchonMeldType;
  readonly cards: readonly Card[];
}

export interface ChinchonHandEvaluation {
  readonly melds: readonly ChinchonMeld[];
  readonly unmatched: readonly Card[];
  readonly deadwoodPoints: number;
  /** True if all 7 cards form a single 7-card same-suit run. */
  readonly isChinchon: boolean;
}

export interface ChinchonRoundPlayerScore {
  readonly playerId: string;
  readonly hand: readonly Card[];
  readonly evaluation: ChinchonHandEvaluation;
  readonly roundDelta: number;
  readonly totalScore: number;
  readonly eliminated: boolean;
}

export interface ChinchonRoundSummary {
  readonly roundNumber: number;
  readonly closerId: string;
  readonly wasChinchon: boolean;
  readonly closedByDeckLimit: boolean;
  readonly scores: readonly ChinchonRoundPlayerScore[];
}

export type ChinchonAction =
  | { readonly type: 'DRAW_DECK' }
  | { readonly type: 'DRAW_DISCARD' }
  | { readonly type: 'DISCARD'; readonly cardId: string }
  | { readonly type: 'CLOSE_ROUND'; readonly cardId: string }
  | { readonly type: 'NEXT_ROUND' };

export interface ChinchonState {
  readonly config: Required<ChinchonConfig>;
  readonly players: readonly EnginePlayer[];
  readonly hands: Readonly<Record<string, readonly Card[]>>;
  readonly scores: Readonly<Record<string, number>>;
  readonly eliminatedIds: readonly string[];
  readonly drawPile: readonly Card[];
  readonly discardPile: readonly Card[];
  /** Card ID just drawn from discard pile (cannot be discarded back on the same turn). */
  readonly drawnFromDiscardId: string | null;
  /** Number of times the discard pile was reshuffled into the draw pile this round. */
  readonly reshuffleCount: number;
  readonly phase: ChinchonPhase;
  readonly roundNumber: number;
  readonly roundStarterIndex: number;
  readonly currentTurnIndex: number;
  readonly turnNumber: number;
  readonly seedCounter: number;
  readonly lastRoundSummary: ChinchonRoundSummary | null;
  readonly winnerId: string | null;
}

export interface ChinchonPlayerSummary {
  readonly id: string;
  readonly name: string;
  readonly isBot: boolean;
  readonly seatIndex: number;
  readonly cardCount: number;
  readonly score: number;
  readonly eliminated: boolean;
  readonly isCurrentTurn: boolean;
}

export interface ChinchonPlayerView {
  readonly gameId: 'chinchon';
  readonly config: Required<ChinchonConfig>;
  readonly selfId: string;
  readonly hand: readonly Card[];
  readonly handEvaluation: ChinchonHandEvaluation;
  /** Card IDs that, if discarded, allow closing the round right now (in DISCARD phase). */
  readonly closableDiscardIds: readonly string[];
  readonly players: readonly ChinchonPlayerSummary[];
  readonly drawPileCount: number;
  readonly topDiscard: Card | null;
  readonly drawnFromDiscardId: string | null;
  readonly phase: ChinchonPhase;
  readonly roundNumber: number;
  readonly currentPlayerId: string;
  readonly turnNumber: number;
  readonly lastRoundSummary: ChinchonRoundSummary | null;
  readonly winnerId: string | null;
  readonly isGameOver: boolean;
}
