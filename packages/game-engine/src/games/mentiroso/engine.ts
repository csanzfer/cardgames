import {
  createSpanishDeck,
  getRanksForDeck,
  shuffleCards,
  sortCards,
  type Card,
  type CardRank,
} from '../../core/deck.js';
import type { EnginePlayer, GameEngine, GameResult, PlayerStanding } from '../../core/engine.js';
import {
  DEFAULT_MENTIROSO_CONFIG,
  type MentirosoAction,
  type MentirosoChallengeResolution,
  type MentirosoConfig,
  type MentirosoPlayerSummary,
  type MentirosoPlayerView,
  type MentirosoState,
} from './types.js';

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;

function removeQuartets(hand: readonly Card[]): {
  hand: Card[];
  removedRanks: CardRank[];
} {
  const counts = new Map<CardRank, number>();
  for (const card of hand) {
    counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
  }

  const removedRanks: CardRank[] = [];
  for (const [rank, count] of counts.entries()) {
    if (count >= 4) {
      removedRanks.push(rank);
    }
  }

  if (removedRanks.length === 0) {
    return { hand: sortCards(hand), removedRanks: [] };
  }

  const removedSet = new Set(removedRanks);
  const filtered = hand.filter((card) => !removedSet.has(card.rank));
  removedRanks.sort((a, b) => a - b);

  return {
    hand: sortCards(filtered),
    removedRanks,
  };
}

function mergeDiscardedRanks(
  existing: readonly CardRank[],
  added: readonly CardRank[],
): CardRank[] {
  if (added.length === 0) {
    return [...existing];
  }
  return [...new Set([...existing, ...added])].sort((a, b) => a - b);
}

export class MentirosoEngine implements GameEngine<
  MentirosoState,
  MentirosoPlayerView,
  MentirosoAction,
  MentirosoConfig
> {
  readonly gameId = 'mentiroso' as const;

  init(
    players: readonly EnginePlayer[],
    config: MentirosoConfig = DEFAULT_MENTIROSO_CONFIG,
    seed?: number,
  ): MentirosoState {
    if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
      throw new Error(
        `Mentiroso requires between ${MIN_PLAYERS} and ${MAX_PLAYERS} players (got ${players.length}).`,
      );
    }

    const uniqueIds = new Set(players.map((p) => p.id));
    if (uniqueIds.size !== players.length) {
      throw new Error('All players must have unique ids.');
    }

    const normalizedConfig: Required<MentirosoConfig> = {
      deckSize: config.deckSize ?? DEFAULT_MENTIROSO_CONFIG.deckSize,
      maxCardsPerPlay: Math.max(
        1,
        Math.min(4, config.maxCardsPerPlay ?? DEFAULT_MENTIROSO_CONFIG.maxCardsPerPlay),
      ),
    };

    const orderedPlayers = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
    const deck = shuffleCards(createSpanishDeck(normalizedConfig.deckSize), seed);

    const dealtHands: Record<string, Card[]> = {};
    for (const player of orderedPlayers) {
      dealtHands[player.id] = [];
    }

    deck.forEach((card, index) => {
      const recipient = orderedPlayers[index % orderedPlayers.length]!;
      dealtHands[recipient.id]!.push(card);
    });

    const hands: Record<string, readonly Card[]> = {};
    let discardedRanks: CardRank[] = [];
    let winnerId: string | null = null;

    for (const player of orderedPlayers) {
      const cleaned = removeQuartets(dealtHands[player.id]!);
      hands[player.id] = cleaned.hand;
      discardedRanks = mergeDiscardedRanks(discardedRanks, cleaned.removedRanks);
      if (!winnerId && cleaned.hand.length === 0) {
        winnerId = player.id;
      }
    }

    return {
      config: normalizedConfig,
      players: orderedPlayers,
      hands,
      discardedRanks,
      pile: [],
      currentClaimRank: null,
      lastPlay: null,
      lastResolution: null,
      pendingWinnerId: null,
      currentTurnIndex: 0,
      turnNumber: 1,
      winnerId,
    };
  }

  canPlayerCallLiar(state: MentirosoState, playerId: string): boolean {
    if (this.isGameOver(state) || !state.lastPlay) {
      return false;
    }
    const isParticipant = state.players.some((p) => p.id === playerId);
    if (!isParticipant) {
      return false;
    }
    // Any player other than the author of lastPlay may call "¡Mentiroso!" (even out of turn).
    return state.lastPlay.playerId !== playerId;
  }

  getValidActions(state: MentirosoState, playerId: string): MentirosoAction[] {
    if (this.isGameOver(state)) {
      return [];
    }

    const actions: MentirosoAction[] = [];
    const currentPlayer = state.players[state.currentTurnIndex];
    const isCurrentTurn = currentPlayer?.id === playerId;

    if (this.canPlayerCallLiar(state, playerId)) {
      actions.push({ type: 'CALL_LIAR' });
    }

    if (!isCurrentTurn) {
      return actions;
    }

    // If previous player reached 0 cards, current player must either CALL_LIAR or ACCEPT_WIN.
    if (state.pendingWinnerId) {
      actions.push({ type: 'ACCEPT_WIN' });
      return actions;
    }

    const hand = state.hands[playerId] ?? [];
    if (hand.length === 0) {
      return actions;
    }

    // Provide representative valid PLAY_CARDS options (truthful sets + single-card bluffs)
    // while applyAction accepts any valid 1..maxCardsPerPlay subset from the player's hand.
    if (state.currentClaimRank !== null) {
      const rank = state.currentClaimRank;
      const matching = hand.filter((c) => c.rank === rank).slice(0, state.config.maxCardsPerPlay);
      if (matching.length > 0) {
        actions.push({
          type: 'PLAY_CARDS',
          cardIds: matching.map((c) => c.id),
          declaredRank: rank,
        });
      }
      // Single-card bluff candidate
      const firstNonMatching = hand.find((c) => c.rank !== rank);
      if (firstNonMatching) {
        actions.push({
          type: 'PLAY_CARDS',
          cardIds: [firstNonMatching.id],
          declaredRank: rank,
        });
      }
    } else {
      // Fresh round: group by rank for clean plays
      const byRank = new Map<CardRank, Card[]>();
      for (const card of hand) {
        const list = byRank.get(card.rank) ?? [];
        list.push(card);
        byRank.set(card.rank, list);
      }

      for (const [rank, cards] of byRank.entries()) {
        actions.push({
          type: 'PLAY_CARDS',
          cardIds: cards.slice(0, state.config.maxCardsPerPlay).map((c) => c.id),
          declaredRank: rank,
        });
      }
    }

    return actions;
  }

  applyAction(state: MentirosoState, playerId: string, action: MentirosoAction): MentirosoState {
    if (this.isGameOver(state)) {
      throw new Error('Cannot apply action: the game is already over.');
    }

    const currentPlayer = state.players[state.currentTurnIndex];

    if (action.type === 'CALL_LIAR') {
      if (!this.canPlayerCallLiar(state, playerId) || !state.lastPlay) {
        throw new Error(`Player "${playerId}" cannot call liar right now.`);
      }
      return this.resolveLiarChallenge(state, playerId);
    }

    if (!currentPlayer || currentPlayer.id !== playerId) {
      throw new Error(`It is not player "${playerId}"'s turn.`);
    }

    if (action.type === 'ACCEPT_WIN') {
      if (!state.pendingWinnerId) {
        throw new Error('There is no pending winner to accept.');
      }
      return {
        ...state,
        winnerId: state.pendingWinnerId,
        pendingWinnerId: null,
        turnNumber: state.turnNumber + 1,
      };
    }

    // PLAY_CARDS
    if (state.pendingWinnerId) {
      throw new Error('You must either call liar or accept the win before playing cards.');
    }

    const hand = state.hands[playerId] ?? [];
    const uniqueCardIds = [...new Set(action.cardIds)];

    if (uniqueCardIds.length !== action.cardIds.length) {
      throw new Error('Duplicate card ids are not allowed.');
    }

    if (uniqueCardIds.length < 1 || uniqueCardIds.length > state.config.maxCardsPerPlay) {
      throw new Error(
        `You must play between 1 and ${state.config.maxCardsPerPlay} cards (got ${uniqueCardIds.length}).`,
      );
    }

    const validRanks = getRanksForDeck(state.config.deckSize);
    if (!validRanks.includes(action.declaredRank)) {
      throw new Error(`Rank ${action.declaredRank} is not valid for this deck.`);
    }

    if (state.discardedRanks.includes(action.declaredRank)) {
      throw new Error(
        `Rank ${action.declaredRank} has already been discarded (all 4 cards removed).`,
      );
    }

    if (state.currentClaimRank !== null && action.declaredRank !== state.currentClaimRank) {
      throw new Error(
        `You must declare rank ${state.currentClaimRank} for the current round (got ${action.declaredRank}).`,
      );
    }

    const handById = new Map(hand.map((c) => [c.id, c]));
    const playedCards: Card[] = [];
    for (const cardId of uniqueCardIds) {
      const card = handById.get(cardId);
      if (!card) {
        throw new Error(`Card "${cardId}" is not in player "${playerId}"'s hand.`);
      }
      playedCards.push(card);
    }

    const playedIdSet = new Set(uniqueCardIds);
    const remainingHand = hand.filter((c) => !playedIdSet.has(c.id));
    const updatedHands: Record<string, readonly Card[]> = {
      ...state.hands,
      [playerId]: remainingHand,
    };

    const nextTurnIndex = (state.currentTurnIndex + 1) % state.players.length;

    return {
      ...state,
      hands: updatedHands,
      pile: [...state.pile, ...playedCards],
      currentClaimRank: action.declaredRank,
      lastPlay: {
        playerId,
        cards: playedCards,
        declaredRank: action.declaredRank,
        turn: state.turnNumber,
      },
      lastResolution: null,
      pendingWinnerId: remainingHand.length === 0 ? playerId : null,
      currentTurnIndex: nextTurnIndex,
      turnNumber: state.turnNumber + 1,
    };
  }

  getPlayerView(state: MentirosoState, playerId: string): MentirosoPlayerView {
    const currentPlayer = state.players[state.currentTurnIndex]!;
    const players: MentirosoPlayerSummary[] = state.players.map((player, index) => ({
      id: player.id,
      name: player.name,
      isBot: player.isBot,
      seatIndex: player.seatIndex,
      cardCount: state.hands[player.id]?.length ?? 0,
      isCurrentTurn: !this.isGameOver(state) && index === state.currentTurnIndex,
    }));

    return {
      gameId: 'mentiroso',
      config: { ...state.config },
      selfId: playerId,
      hand: [...(state.hands[playerId] ?? [])],
      players,
      discardedRanks: [...state.discardedRanks],
      pileCount: state.pile.length,
      currentClaimRank: state.currentClaimRank,
      lastPlay: state.lastPlay
        ? {
            playerId: state.lastPlay.playerId,
            count: state.lastPlay.cards.length,
            declaredRank: state.lastPlay.declaredRank,
            turn: state.lastPlay.turn,
          }
        : null,
      lastResolution: state.lastResolution
        ? {
            ...state.lastResolution,
            revealedCards: [...state.lastResolution.revealedCards],
          }
        : null,
      pendingWinnerId: state.pendingWinnerId,
      currentPlayerId: currentPlayer.id,
      turnNumber: state.turnNumber,
      winnerId: state.winnerId,
      isGameOver: this.isGameOver(state),
      canCallLiar: this.canPlayerCallLiar(state, playerId),
      canAcceptWin:
        !this.isGameOver(state) && state.pendingWinnerId !== null && currentPlayer.id === playerId,
    };
  }

  isGameOver(state: MentirosoState): boolean {
    return state.winnerId !== null;
  }

  getResult(state: MentirosoState): GameResult | null {
    if (!state.winnerId) {
      return null;
    }

    const sorted = [...state.players].sort((a, b) => {
      if (a.id === state.winnerId) return -1;
      if (b.id === state.winnerId) return 1;
      const aCards = state.hands[a.id]?.length ?? 0;
      const bCards = state.hands[b.id]?.length ?? 0;
      return aCards - bCards;
    });

    const standings: PlayerStanding[] = sorted.map((player, index) => ({
      playerId: player.id,
      position: index + 1,
      cardsRemaining: state.hands[player.id]?.length ?? 0,
    }));

    return {
      winnerId: state.winnerId,
      standings,
      finishedAtTurn: state.turnNumber - 1,
    };
  }

  private resolveLiarChallenge(state: MentirosoState, accuserId: string): MentirosoState {
    const lastPlay = state.lastPlay!;
    const accusedId = lastPlay.playerId;
    const wasLie = lastPlay.cards.some((c) => c.rank !== lastPlay.declaredRank);
    const loserId = wasLie ? accusedId : accuserId;
    const roundStarterId = wasLie ? accuserId : accusedId;

    const loserHand = state.hands[loserId] ?? [];
    const cleanedLoser = removeQuartets([...loserHand, ...state.pile]);
    const updatedDiscardedRanks = mergeDiscardedRanks(
      state.discardedRanks,
      cleanedLoser.removedRanks,
    );
    const updatedHands: Record<string, readonly Card[]> = {
      ...state.hands,
      [loserId]: cleanedLoser.hand,
    };

    const resolution: MentirosoChallengeResolution = {
      accuserId,
      accusedId,
      declaredRank: lastPlay.declaredRank,
      revealedCards: [...lastPlay.cards],
      wasLie,
      loserId,
      pileCount: state.pile.length,
      turn: state.turnNumber,
    };

    // If the accused was telling the truth AND already had 0 cards, they win immediately!
    // Also if the loser's entire hand formed quartets and became empty, they win!
    let winnerId: string | null = null;
    if (!wasLie && (updatedHands[accusedId]?.length ?? 0) === 0) {
      winnerId = accusedId;
    } else if (cleanedLoser.hand.length === 0) {
      winnerId = loserId;
    }
    const nextStarterIndex = Math.max(
      0,
      state.players.findIndex((p) => p.id === roundStarterId),
    );

    return {
      ...state,
      hands: updatedHands,
      discardedRanks: updatedDiscardedRanks,
      pile: [],
      currentClaimRank: null,
      lastPlay: null,
      lastResolution: resolution,
      pendingWinnerId: null,
      currentTurnIndex: winnerId ? state.currentTurnIndex : nextStarterIndex,
      turnNumber: state.turnNumber + 1,
      winnerId,
    };
  }
}

export const mentirosoEngine = new MentirosoEngine();
