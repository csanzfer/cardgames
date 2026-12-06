import {
  createSpanishDeck,
  shuffleCards,
  sortCards,
  type Card,
  type CardRank,
  type DeckSize,
  type Suit,
} from '../../core/deck.js';
import type { EnginePlayer, GameEngine, GameResult, PlayerStanding } from '../../core/engine.js';
import {
  DEFAULT_POCHA_CONFIG,
  type PochaAction,
  type PochaCompletedTrick,
  type PochaConfig,
  type PochaPlayerSummary,
  type PochaPlayerView,
  type PochaRoundPlayerScore,
  type PochaRoundSummary,
  type PochaState,
  type PochaTrickCard,
} from './types.js';

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;

/**
 * Traditional Spanish trick-taking card hierarchy for La Pocha:
 * As (1) > 3 > Rey (12) > Caballo (11) > Sota (10) > 9 > 8 > 7 > 6 > 5 > 4 > 2.
 */
export const POCHA_RANK_STRENGTH: Readonly<Record<CardRank, number>> = {
  1: 12,
  3: 11,
  12: 10,
  11: 9,
  10: 8,
  9: 7,
  8: 6,
  7: 5,
  6: 4,
  5: 3,
  4: 2,
  2: 1,
};

export function getPochaCardStrength(card: Card): number {
  return POCHA_RANK_STRENGTH[card.rank];
}

export function comparePochaTrickCards(a: Card, b: Card, leadSuit: Suit, trumpSuit: Suit): number {
  const aIsTrump = a.suit === trumpSuit;
  const bIsTrump = b.suit === trumpSuit;
  if (aIsTrump && !bIsTrump) return 1;
  if (!aIsTrump && bIsTrump) return -1;
  if (aIsTrump && bIsTrump) {
    return getPochaCardStrength(a) - getPochaCardStrength(b);
  }

  const aIsLead = a.suit === leadSuit;
  const bIsLead = b.suit === leadSuit;
  if (aIsLead && !bIsLead) return 1;
  if (!aIsLead && bIsLead) return -1;
  if (aIsLead && bIsLead) {
    return getPochaCardStrength(a) - getPochaCardStrength(b);
  }

  return 0;
}

export function getPochaTrickWinner(
  trick: readonly PochaTrickCard[],
  trumpSuit: Suit,
): PochaTrickCard {
  if (trick.length === 0) {
    throw new Error('Cannot determine winner of an empty trick.');
  }
  const leadSuit = trick[0]!.card.suit;
  let winner = trick[0]!;
  for (let i = 1; i < trick.length; i += 1) {
    const candidate = trick[i]!;
    if (comparePochaTrickCards(candidate.card, winner.card, leadSuit, trumpSuit) > 0) {
      winner = candidate;
    }
  }
  return winner;
}

/**
 * Computes legal cards to play in La Pocha:
 * - Leading: any card in hand.
 * - Following lead suit: must follow suit; must beat current winning card if possible
 *   (unless the trick was already trumped when lead suit is not trump).
 * - Void in lead suit: must trump if holding trump and trick is not trumped yet;
 *   if already trumped, must over-trump if possible, otherwise any card is allowed.
 */
export function getPochaPlayableCards(
  hand: readonly Card[],
  currentTrick: readonly PochaTrickCard[],
  trumpSuit: Suit,
): Card[] {
  if (currentTrick.length === 0) {
    return [...hand];
  }

  const leadSuit = currentTrick[0]!.card.suit;
  const winningCard = getPochaTrickWinner(currentTrick, trumpSuit).card;
  const trickIsTrumped = winningCard.suit === trumpSuit;

  const sameSuit = hand.filter((card) => card.suit === leadSuit);
  if (sameSuit.length > 0) {
    if (leadSuit === trumpSuit || !trickIsTrumped) {
      const higher = sameSuit.filter(
        (card) => getPochaCardStrength(card) > getPochaCardStrength(winningCard),
      );
      if (higher.length > 0) {
        return higher;
      }
    }
    return sameSuit;
  }

  const trumps = hand.filter((card) => card.suit === trumpSuit);
  if (trumps.length === 0) {
    return [...hand];
  }

  if (!trickIsTrumped) {
    return trumps;
  }

  const higherTrumps = trumps.filter(
    (card) => getPochaCardStrength(card) > getPochaCardStrength(winningCard),
  );
  if (higherTrumps.length > 0) {
    return higherTrumps;
  }

  return [...hand];
}

export function buildPochaRoundSchedule(maxHandSize: number): number[] {
  const clamped = Math.max(1, Math.floor(maxHandSize));
  const schedule: number[] = [];
  for (let n = 1; n <= clamped; n += 1) {
    schedule.push(n);
  }
  for (let n = clamped - 1; n >= 1; n -= 1) {
    schedule.push(n);
  }
  return schedule;
}

export function calculatePochaRoundDelta(bid: number, tricksWon: number): number {
  if (bid === tricksWon) {
    return 10 + 5 * tricksWon;
  }
  return -5 * Math.abs(tricksWon - bid);
}

function getForbiddenBidForCurrentDealer(state: PochaState, playerId: string): number | null {
  if (state.phase !== 'BIDDING') {
    return null;
  }
  const dealer = state.players[state.dealerIndex];
  if (!dealer || dealer.id !== playerId) {
    return null;
  }

  let sum = 0;
  for (const player of state.players) {
    if (player.id === dealer.id) continue;
    const bid = state.bids[player.id];
    if (bid === null || bid === undefined) {
      return null;
    }
    sum += bid;
  }

  const forbidden = state.handSize - sum;
  if (forbidden >= 0 && forbidden <= state.handSize) {
    return forbidden;
  }
  return null;
}

function dealPochaRound(
  players: readonly EnginePlayer[],
  deckSize: DeckSize,
  handSize: number,
  dealerIndex: number,
  seed: number,
): {
  hands: Record<string, Card[]>;
  trumpCard: Card;
} {
  const deck = shuffleCards(createSpanishDeck(deckSize), seed);
  const hands: Record<string, Card[]> = {};
  for (const player of players) {
    hands[player.id] = [];
  }

  let cursor = 0;
  let lastDealtCard: Card | null = null;
  const startIndex = (dealerIndex + 1) % players.length;

  for (let roundCard = 0; roundCard < handSize; roundCard += 1) {
    for (let offset = 0; offset < players.length; offset += 1) {
      const player = players[(startIndex + offset) % players.length]!;
      const card = deck[cursor]!;
      cursor += 1;
      hands[player.id]!.push(card);
      lastDealtCard = card;
    }
  }

  for (const player of players) {
    hands[player.id] = sortCards(hands[player.id]!);
  }

  const trumpCard = deck[cursor] ?? lastDealtCard!;
  return { hands, trumpCard };
}

function rankPlayersForResult(state: PochaState): PlayerStanding[] {
  const ordered = [...state.players].sort((a, b) => {
    const scoreDiff = (state.scores[b.id] ?? 0) - (state.scores[a.id] ?? 0);
    if (scoreDiff !== 0) return scoreDiff;
    const hitsDiff = (state.hitsCount[b.id] ?? 0) - (state.hitsCount[a.id] ?? 0);
    if (hitsDiff !== 0) return hitsDiff;
    return a.seatIndex - b.seatIndex;
  });

  return ordered.map((player, index) => ({
    playerId: player.id,
    position: index + 1,
    cardsRemaining: state.hands[player.id]?.length ?? 0,
    score: state.scores[player.id] ?? 0,
  }));
}

export class PochaEngine implements GameEngine<
  PochaState,
  PochaPlayerView,
  PochaAction,
  PochaConfig
> {
  readonly gameId = 'pocha' as const;

  init(players: readonly EnginePlayer[], config: PochaConfig = {}, seed?: number): PochaState {
    if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
      throw new Error(`La Pocha requiere entre ${MIN_PLAYERS} y ${MAX_PLAYERS} jugadores.`);
    }

    const deckSize: DeckSize = config.deckSize ?? DEFAULT_POCHA_CONFIG.deckSize;
    const maxPossibleHand = Math.floor(deckSize / players.length);
    const requestedMaxHand = config.maxHandSize ?? DEFAULT_POCHA_CONFIG.maxHandSize;
    const effectiveMaxHand = Math.max(1, Math.min(requestedMaxHand, maxPossibleHand));

    const resolvedConfig: Required<PochaConfig> = {
      deckSize,
      maxHandSize: effectiveMaxHand,
    };

    const sortedPlayers = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
    const roundSchedule = buildPochaRoundSchedule(effectiveMaxHand);
    const handSize = roundSchedule[0]!;
    const dealerIndex = 0;
    const initialSeed = seed ?? Math.floor(Math.random() * 1_000_000);

    const { hands, trumpCard } = dealPochaRound(
      sortedPlayers,
      deckSize,
      handSize,
      dealerIndex,
      initialSeed,
    );

    const scores: Record<string, number> = {};
    const hitsCount: Record<string, number> = {};
    const bids: Record<string, number | null> = {};
    const tricksWon: Record<string, number> = {};

    for (const player of sortedPlayers) {
      scores[player.id] = 0;
      hitsCount[player.id] = 0;
      bids[player.id] = null;
      tricksWon[player.id] = 0;
    }

    return {
      config: resolvedConfig,
      players: sortedPlayers,
      hands,
      scores,
      hitsCount,
      roundSchedule,
      roundNumber: 1,
      handSize,
      dealerIndex,
      trumpCard,
      trumpSuit: trumpCard.suit,
      phase: 'BIDDING',
      bids,
      tricksWon,
      currentTrick: [],
      trickNumber: 1,
      lastCompletedTrick: null,
      currentTurnIndex: (dealerIndex + 1) % sortedPlayers.length,
      turnNumber: 1,
      seedCounter: initialSeed,
      lastRoundSummary: null,
      winnerId: null,
    };
  }

  getValidActions(state: PochaState, playerId: string): PochaAction[] {
    if (this.isGameOver(state)) {
      return [];
    }

    if (state.phase === 'ROUND_END') {
      const exists = state.players.some((p) => p.id === playerId);
      return exists ? [{ type: 'NEXT_ROUND' }] : [];
    }

    const currentPlayer = state.players[state.currentTurnIndex];
    if (!currentPlayer || currentPlayer.id !== playerId) {
      return [];
    }

    if (state.phase === 'BIDDING') {
      const forbidden = getForbiddenBidForCurrentDealer(state, playerId);
      const actions: PochaAction[] = [];
      for (let bid = 0; bid <= state.handSize; bid += 1) {
        if (bid !== forbidden) {
          actions.push({ type: 'PLACE_BID', bid });
        }
      }
      return actions;
    }

    const hand = state.hands[playerId] ?? [];
    const playable = getPochaPlayableCards(hand, state.currentTrick, state.trumpSuit);
    return playable.map((card) => ({ type: 'PLAY_CARD', cardId: card.id }));
  }

  applyAction(state: PochaState, playerId: string, action: PochaAction): PochaState {
    if (this.isGameOver(state)) {
      throw new Error('La partida ya ha terminado.');
    }

    if (action.type === 'NEXT_ROUND') {
      if (state.phase !== 'ROUND_END') {
        throw new Error('La ronda actual todavía no ha terminado.');
      }
      if (!state.players.some((p) => p.id === playerId)) {
        throw new Error('Jugador no pertenece a la partida.');
      }
      return this.startNextRound(state);
    }

    const currentPlayer = state.players[state.currentTurnIndex];
    if (!currentPlayer || currentPlayer.id !== playerId) {
      throw new Error('No es tu turno.');
    }

    if (action.type === 'PLACE_BID') {
      if (state.phase !== 'BIDDING') {
        throw new Error('No estamos en fase de apuestas.');
      }
      if (!Number.isInteger(action.bid) || action.bid < 0 || action.bid > state.handSize) {
        throw new Error('Apuesta fuera de rango.');
      }
      const forbidden = getForbiddenBidForCurrentDealer(state, playerId);
      if (forbidden !== null && action.bid === forbidden) {
        throw new Error(`Como postre, no puedes apostar ${forbidden} (cuadraría las bazas).`);
      }

      const nextBids: Record<string, number | null> = {
        ...state.bids,
        [playerId]: action.bid,
      };

      const allBid = state.players.every((p) => nextBids[p.id] !== null);
      const manoIndex = (state.dealerIndex + 1) % state.players.length;
      const nextTurnIndex = allBid
        ? manoIndex
        : (state.currentTurnIndex + 1) % state.players.length;

      return {
        ...state,
        bids: nextBids,
        phase: allBid ? 'PLAYING' : 'BIDDING',
        currentTurnIndex: nextTurnIndex,
        turnNumber: state.turnNumber + 1,
      };
    }

    if (action.type === 'PLAY_CARD') {
      if (state.phase !== 'PLAYING') {
        throw new Error('No estamos en fase de juego.');
      }

      const hand = state.hands[playerId] ?? [];
      const playable = getPochaPlayableCards(hand, state.currentTrick, state.trumpSuit);
      const chosenCard = playable.find((card) => card.id === action.cardId);
      if (!chosenCard) {
        throw new Error('No puedes jugar esa carta según las reglas de La Pocha.');
      }

      const nextHand = hand.filter((card) => card.id !== chosenCard.id);
      const nextHands: Record<string, readonly Card[]> = {
        ...state.hands,
        [playerId]: nextHand,
      };

      const nextTrick: PochaTrickCard[] = [...state.currentTrick, { playerId, card: chosenCard }];

      // Trick still in progress
      if (nextTrick.length < state.players.length) {
        return {
          ...state,
          hands: nextHands,
          currentTrick: nextTrick,
          currentTurnIndex: (state.currentTurnIndex + 1) % state.players.length,
          turnNumber: state.turnNumber + 1,
        };
      }

      // Trick completed
      const winningEntry = getPochaTrickWinner(nextTrick, state.trumpSuit);
      const winnerIndex = state.players.findIndex((p) => p.id === winningEntry.playerId);
      const nextTricksWon: Record<string, number> = {
        ...state.tricksWon,
        [winningEntry.playerId]: (state.tricksWon[winningEntry.playerId] ?? 0) + 1,
      };

      const completedTrick: PochaCompletedTrick = {
        trickNumber: state.trickNumber,
        leadSuit: nextTrick[0]!.card.suit,
        cards: nextTrick,
        winnerId: winningEntry.playerId,
      };

      const isRoundFinished = state.trickNumber >= state.handSize;

      if (!isRoundFinished) {
        return {
          ...state,
          hands: nextHands,
          tricksWon: nextTricksWon,
          currentTrick: [],
          trickNumber: state.trickNumber + 1,
          lastCompletedTrick: completedTrick,
          currentTurnIndex: winnerIndex,
          turnNumber: state.turnNumber + 1,
        };
      }

      // Round finished: compute scores
      const nextScores: Record<string, number> = { ...state.scores };
      const nextHitsCount: Record<string, number> = { ...state.hitsCount };
      const roundScores: PochaRoundPlayerScore[] = [];

      for (const player of state.players) {
        const bid = state.bids[player.id] ?? 0;
        const won = nextTricksWon[player.id] ?? 0;
        const hit = bid === won;
        const delta = calculatePochaRoundDelta(bid, won);
        const total = (nextScores[player.id] ?? 0) + delta;

        nextScores[player.id] = total;
        if (hit) {
          nextHitsCount[player.id] = (nextHitsCount[player.id] ?? 0) + 1;
        }

        roundScores.push({
          playerId: player.id,
          bid,
          tricksWon: won,
          hit,
          roundDelta: delta,
          totalScore: total,
        });
      }

      const summary: PochaRoundSummary = {
        roundNumber: state.roundNumber,
        handSize: state.handSize,
        trumpSuit: state.trumpSuit,
        scores: roundScores,
      };

      const isLastRound = state.roundNumber >= state.roundSchedule.length;

      const updatedState: PochaState = {
        ...state,
        hands: nextHands,
        scores: nextScores,
        hitsCount: nextHitsCount,
        tricksWon: nextTricksWon,
        currentTrick: [],
        lastCompletedTrick: completedTrick,
        phase: 'ROUND_END',
        currentTurnIndex: winnerIndex,
        turnNumber: state.turnNumber + 1,
        lastRoundSummary: summary,
        winnerId: null,
      };

      if (isLastRound) {
        const standings = rankPlayersForResult(updatedState);
        return {
          ...updatedState,
          winnerId: standings[0]?.playerId ?? state.players[0]!.id,
        };
      }

      return updatedState;
    }

    throw new Error('Acción no reconocida.');
  }

  getPlayerView(state: PochaState, playerId: string): PochaPlayerView {
    const dealerId = state.players[state.dealerIndex]?.id ?? state.players[0]!.id;
    const currentPlayerId = state.players[state.currentTurnIndex]?.id ?? state.players[0]!.id;

    let totalBidsPlaced = 0;
    const players: PochaPlayerSummary[] = state.players.map((player, index) => {
      const bid = state.bids[player.id] ?? null;
      if (bid !== null) {
        totalBidsPlaced += bid;
      }
      return {
        id: player.id,
        name: player.name,
        isBot: player.isBot,
        seatIndex: player.seatIndex,
        cardCount: state.hands[player.id]?.length ?? 0,
        score: state.scores[player.id] ?? 0,
        bid,
        tricksWon: state.tricksWon[player.id] ?? 0,
        isDealer: index === state.dealerIndex,
        isCurrentTurn:
          !this.isGameOver(state) &&
          state.phase !== 'ROUND_END' &&
          index === state.currentTurnIndex,
      };
    });

    const forbiddenBid =
      currentPlayerId === playerId ? getForbiddenBidForCurrentDealer(state, playerId) : null;

    return {
      gameId: 'pocha',
      config: state.config,
      selfId: playerId,
      hand: state.hands[playerId] ?? [],
      players,
      roundNumber: state.roundNumber,
      totalRounds: state.roundSchedule.length,
      handSize: state.handSize,
      dealerId,
      trumpCard: state.trumpCard,
      trumpSuit: state.trumpSuit,
      phase: state.phase,
      forbiddenBid,
      totalBidsPlaced,
      currentTrick: state.currentTrick,
      trickNumber: state.trickNumber,
      lastCompletedTrick: state.lastCompletedTrick,
      currentPlayerId,
      turnNumber: state.turnNumber,
      lastRoundSummary: state.lastRoundSummary,
      winnerId: state.winnerId,
      isGameOver: this.isGameOver(state),
    };
  }

  isGameOver(state: PochaState): boolean {
    return state.winnerId !== null;
  }

  getResult(state: PochaState): GameResult | null {
    if (!this.isGameOver(state) || !state.winnerId) {
      return null;
    }
    return {
      winnerId: state.winnerId,
      standings: rankPlayersForResult(state),
      finishedAtTurn: state.turnNumber,
    };
  }

  private startNextRound(state: PochaState): PochaState {
    const nextRoundNumber = state.roundNumber + 1;
    const nextHandSize = state.roundSchedule[nextRoundNumber - 1]!;
    const nextDealerIndex = (state.dealerIndex + 1) % state.players.length;
    const nextSeed = state.seedCounter + 1;

    const { hands, trumpCard } = dealPochaRound(
      state.players,
      state.config.deckSize,
      nextHandSize,
      nextDealerIndex,
      nextSeed,
    );

    const bids: Record<string, number | null> = {};
    const tricksWon: Record<string, number> = {};
    for (const player of state.players) {
      bids[player.id] = null;
      tricksWon[player.id] = 0;
    }

    return {
      ...state,
      hands,
      roundNumber: nextRoundNumber,
      handSize: nextHandSize,
      dealerIndex: nextDealerIndex,
      trumpCard,
      trumpSuit: trumpCard.suit,
      phase: 'BIDDING',
      bids,
      tricksWon,
      currentTrick: [],
      trickNumber: 1,
      lastCompletedTrick: null,
      currentTurnIndex: (nextDealerIndex + 1) % state.players.length,
      turnNumber: state.turnNumber + 1,
      seedCounter: nextSeed,
      lastRoundSummary: null,
    };
  }
}

export const pochaEngine = new PochaEngine();
