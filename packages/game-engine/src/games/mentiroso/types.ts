import type { Card, CardRank, DeckSize } from '../../core/deck.js';
import type { EnginePlayer } from '../../core/engine.js';

export interface MentirosoConfig {
  readonly deckSize?: DeckSize;
  /** Maximum cards a player may play face-down in a single turn (default 4). */
  readonly maxCardsPerPlay?: number;
}

export const DEFAULT_MENTIROSO_CONFIG: Required<MentirosoConfig> = {
  deckSize: 40,
  maxCardsPerPlay: 4,
};

export interface MentirosoPlayRecord {
  readonly playerId: string;
  readonly cards: readonly Card[];
  readonly declaredRank: CardRank;
  readonly turn: number;
}

export interface MentirosoPublicPlay {
  readonly playerId: string;
  readonly count: number;
  readonly declaredRank: CardRank;
  readonly turn: number;
}

export interface MentirosoChallengeResolution {
  readonly accuserId: string;
  readonly accusedId: string;
  readonly declaredRank: CardRank;
  readonly revealedCards: readonly Card[];
  readonly wasLie: boolean;
  readonly loserId: string;
  readonly pileCount: number;
  readonly turn: number;
}

export type MentirosoAction =
  | {
      readonly type: 'PLAY_CARDS';
      readonly cardIds: readonly string[];
      readonly declaredRank: CardRank;
    }
  | { readonly type: 'CALL_LIAR' }
  | { readonly type: 'ACCEPT_WIN' };

export interface MentirosoState {
  readonly config: Required<MentirosoConfig>;
  readonly players: readonly EnginePlayer[];
  readonly hands: Readonly<Record<string, readonly Card[]>>;
  /** Ranks whose 4 cards were already discarded from the game. */
  readonly discardedRanks: readonly CardRank[];
  /** Face-down central pile (hidden from clients). */
  readonly pile: readonly Card[];
  /** Current declared rank for the active round, or null if the table is clean. */
  readonly currentClaimRank: CardRank | null;
  /** Last face-down play (hidden cards kept server-side until challenged). */
  readonly lastPlay: MentirosoPlayRecord | null;
  /** Last challenge resolution, shown publicly so everyone sees the revealed cards. */
  readonly lastResolution: MentirosoChallengeResolution | null;
  /** Player who just emptied their hand and awaits a challenge or acceptance. */
  readonly pendingWinnerId: string | null;
  readonly currentTurnIndex: number;
  readonly turnNumber: number;
  readonly winnerId: string | null;
}

export interface MentirosoPlayerSummary {
  readonly id: string;
  readonly name: string;
  readonly isBot: boolean;
  readonly seatIndex: number;
  readonly cardCount: number;
  readonly isCurrentTurn: boolean;
}

export interface MentirosoPlayerView {
  readonly gameId: 'mentiroso';
  readonly config: Required<MentirosoConfig>;
  readonly selfId: string;
  readonly hand: readonly Card[];
  readonly players: readonly MentirosoPlayerSummary[];
  readonly discardedRanks: readonly CardRank[];
  readonly pileCount: number;
  readonly currentClaimRank: CardRank | null;
  readonly lastPlay: MentirosoPublicPlay | null;
  readonly lastResolution: MentirosoChallengeResolution | null;
  readonly pendingWinnerId: string | null;
  readonly currentPlayerId: string;
  readonly turnNumber: number;
  readonly winnerId: string | null;
  readonly isGameOver: boolean;
  /** True if selfId is currently allowed to call "¡Mentiroso!" (even out of turn). */
  readonly canCallLiar: boolean;
  /** True if selfId must decide between CALL_LIAR or ACCEPT_WIN for pendingWinnerId. */
  readonly canAcceptWin: boolean;
}
