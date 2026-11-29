import {
  createCardId,
  createSpanishDeck,
  getNextRank,
  getPrevRank,
  shuffleCards,
  sortCards,
  type Card,
  type DeckSize,
  type Suit,
} from '../../core/deck.js';
import type { EnginePlayer, GameEngine, GameResult, PlayerStanding } from '../../core/engine.js';
import {
  DEFAULT_CINQUILLO_CONFIG,
  type CinquilloAction,
  type CinquilloBoard,
  type CinquilloConfig,
  type CinquilloPlayerSummary,
  type CinquilloPlayerView,
  type CinquilloState,
  type SuitLane,
} from './types.js';

const STARTING_CARD_ID = createCardId('oros', 5);
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;

function createEmptyBoard(): CinquilloBoard {
  return {
    oros: { suit: 'oros', low: null, high: null, cards: [] },
    copas: { suit: 'copas', low: null, high: null, cards: [] },
    espadas: { suit: 'espadas', low: null, high: null, cards: [] },
    bastos: { suit: 'bastos', low: null, high: null, cards: [] },
  };
}

export function isCardPlayableOnBoard(
  card: Card,
  board: CinquilloBoard,
  deckSize: DeckSize = 40,
  allowGaps = false,
): boolean {
  const lane = board[card.suit];

  if (lane.low === null || lane.high === null) {
    return card.rank === 5;
  }

  // In "Cinquillo cabrón", once a suit is opened (its 5 is on the board),
  // you may jump outward (< low or > high), permanently locking any skipped intermediate cards.
  if (allowGaps) {
    return card.rank < lane.low || card.rank > lane.high;
  }

  const prevNeeded = getPrevRank(lane.low, deckSize);
  const nextNeeded = getNextRank(lane.high, deckSize);

  return card.rank === prevNeeded || card.rank === nextNeeded;
}

function anyPlayerHasPlayableCard(
  players: readonly EnginePlayer[],
  hands: Readonly<Record<string, readonly Card[]>>,
  board: CinquilloBoard,
  deckSize: DeckSize,
  allowGaps: boolean,
): boolean {
  for (const player of players) {
    const hand = hands[player.id] ?? [];
    if (hand.some((card) => isCardPlayableOnBoard(card, board, deckSize, allowGaps))) {
      return true;
    }
  }
  return false;
}

function getHandRankSum(hand: readonly Card[]): number {
  return hand.reduce((sum, card) => sum + card.rank, 0);
}

function resolveWinnerByFewestCards(
  players: readonly EnginePlayer[],
  hands: Readonly<Record<string, readonly Card[]>>,
): string {
  const sorted = [...players].sort((a, b) => {
    const aHand = hands[a.id] ?? [];
    const bHand = hands[b.id] ?? [];
    if (aHand.length !== bHand.length) {
      return aHand.length - bHand.length;
    }
    const aSum = getHandRankSum(aHand);
    const bSum = getHandRankSum(bHand);
    if (aSum !== bSum) {
      return aSum - bSum;
    }
    return a.seatIndex - b.seatIndex;
  });

  return sorted[0]!.id;
}

function addCardToLane(lane: SuitLane, card: Card): SuitLane {
  const updatedCards = sortCards([...lane.cards, card]);
  const low = lane.low === null ? card.rank : Math.min(lane.low, card.rank);
  const high = lane.high === null ? card.rank : Math.max(lane.high, card.rank);

  return {
    suit: lane.suit,
    low: low as SuitLane['low'],
    high: high as SuitLane['high'],
    cards: updatedCards,
  };
}

function actionsEqual(a: CinquilloAction, b: CinquilloAction): boolean {
  if (a.type !== b.type) {
    return false;
  }
  if (a.type === 'PLAY_CARD' && b.type === 'PLAY_CARD') {
    return a.cardId === b.cardId;
  }
  return true;
}

export class CinquilloEngine
  implements GameEngine<CinquilloState, CinquilloPlayerView, CinquilloAction, CinquilloConfig>
{
  readonly gameId = 'cinquillo' as const;

  init(
    players: readonly EnginePlayer[],
    config: CinquilloConfig = DEFAULT_CINQUILLO_CONFIG,
    seed?: number,
  ): CinquilloState {
    if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
      throw new Error(
        `Cinquillo requires between ${MIN_PLAYERS} and ${MAX_PLAYERS} players (got ${players.length}).`,
      );
    }

    const uniqueIds = new Set(players.map((p) => p.id));
    if (uniqueIds.size !== players.length) {
      throw new Error('All players must have unique ids.');
    }

    const normalizedConfig: Required<CinquilloConfig> = {
      allowVoluntaryPass: config.allowVoluntaryPass,
      deckSize: config.deckSize ?? DEFAULT_CINQUILLO_CONFIG.deckSize,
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
    let startingTurnIndex = 0;

    orderedPlayers.forEach((player, index) => {
      const sorted = sortCards(dealtHands[player.id]!);
      hands[player.id] = sorted;
      if (sorted.some((card) => card.id === STARTING_CARD_ID)) {
        startingTurnIndex = index;
      }
    });

    return {
      config: normalizedConfig,
      players: orderedPlayers,
      hands,
      board: createEmptyBoard(),
      currentTurnIndex: startingTurnIndex,
      turnNumber: 1,
      consecutivePasses: 0,
      winnerId: null,
      lastAction: null,
    };
  }

  getValidActions(state: CinquilloState, playerId: string): CinquilloAction[] {
    if (this.isGameOver(state)) {
      return [];
    }

    const currentPlayer = state.players[state.currentTurnIndex];
    if (!currentPlayer || currentPlayer.id !== playerId) {
      return [];
    }

    const hand = state.hands[playerId] ?? [];

    // Turn 1: the holder of 5 de Oros must open with it.
    if (state.turnNumber === 1) {
      const fiveOfOros = hand.find((card) => card.id === STARTING_CARD_ID);
      if (fiveOfOros) {
        return [{ type: 'PLAY_CARD', cardId: fiveOfOros.id }];
      }
    }

    const playableActions: CinquilloAction[] = hand
      .filter((card) =>
        isCardPlayableOnBoard(
          card,
          state.board,
          state.config.deckSize,
          state.config.allowVoluntaryPass,
        ),
      )
      .map((card) => ({ type: 'PLAY_CARD', cardId: card.id }));

    if (playableActions.length === 0) {
      return [{ type: 'PASS' }];
    }

    // In "Cinquillo cabrón", players may voluntarily pass unless everyone else already passed.
    const mustPlayDueToDeadlock = state.consecutivePasses >= state.players.length - 1;
    if (state.config.allowVoluntaryPass && !mustPlayDueToDeadlock) {
      return [...playableActions, { type: 'PASS' }];
    }

    return playableActions;
  }

  applyAction(state: CinquilloState, playerId: string, action: CinquilloAction): CinquilloState {
    if (this.isGameOver(state)) {
      throw new Error('Cannot apply action: the game is already over.');
    }

    const currentPlayer = state.players[state.currentTurnIndex];
    if (!currentPlayer || currentPlayer.id !== playerId) {
      throw new Error(`It is not player "${playerId}"'s turn.`);
    }

    const validActions = this.getValidActions(state, playerId);
    const isValid = validActions.some((candidate) => actionsEqual(candidate, action));
    if (!isValid) {
      throw new Error(
        `Invalid action ${JSON.stringify(action)} for player "${playerId}" on turn ${state.turnNumber}.`,
      );
    }

    const nextTurnIndex = (state.currentTurnIndex + 1) % state.players.length;
    const lastAction = {
      playerId,
      action,
      turn: state.turnNumber,
    };

    if (action.type === 'PASS') {
      return {
        ...state,
        currentTurnIndex: nextTurnIndex,
        turnNumber: state.turnNumber + 1,
        consecutivePasses: state.consecutivePasses + 1,
        lastAction,
      };
    }

    const hand = state.hands[playerId]!;
    const card = hand.find((c) => c.id === action.cardId);
    if (!card) {
      throw new Error(`Card "${action.cardId}" not found in player "${playerId}"'s hand.`);
    }

    const updatedHand = hand.filter((c) => c.id !== card.id);
    const updatedHands: Record<string, readonly Card[]> = {
      ...state.hands,
      [playerId]: updatedHand,
    };

    const updatedBoard: CinquilloBoard = {
      ...state.board,
      [card.suit]: addCardToLane(state.board[card.suit], card),
    };

    let winnerId: string | null = updatedHand.length === 0 ? playerId : null;

    // In "Cinquillo cabrón", skipped intermediate cards are permanently locked.
    // If no player has any playable card left, the game ends immediately and
    // the player with the fewest cards remaining wins.
    if (
      !winnerId &&
      state.config.allowVoluntaryPass &&
      !anyPlayerHasPlayableCard(
        state.players,
        updatedHands,
        updatedBoard,
        state.config.deckSize,
        true,
      )
    ) {
      winnerId = resolveWinnerByFewestCards(state.players, updatedHands);
    }

    return {
      ...state,
      hands: updatedHands,
      board: updatedBoard,
      currentTurnIndex: winnerId ? state.currentTurnIndex : nextTurnIndex,
      turnNumber: state.turnNumber + 1,
      consecutivePasses: 0,
      winnerId,
      lastAction,
    };
  }

  getPlayerView(state: CinquilloState, playerId: string): CinquilloPlayerView {
    const currentPlayer = state.players[state.currentTurnIndex]!;
    const players: CinquilloPlayerSummary[] = state.players.map((player, index) => ({
      id: player.id,
      name: player.name,
      isBot: player.isBot,
      seatIndex: player.seatIndex,
      cardCount: state.hands[player.id]?.length ?? 0,
      isCurrentTurn: !this.isGameOver(state) && index === state.currentTurnIndex,
    }));

    const boardCopy: Record<Suit, SuitLane> = {
      oros: { ...state.board.oros, cards: [...state.board.oros.cards] },
      copas: { ...state.board.copas, cards: [...state.board.copas.cards] },
      espadas: { ...state.board.espadas, cards: [...state.board.espadas.cards] },
      bastos: { ...state.board.bastos, cards: [...state.board.bastos.cards] },
    };

    return {
      gameId: 'cinquillo',
      config: { ...state.config },
      selfId: playerId,
      hand: [...(state.hands[playerId] ?? [])],
      players,
      board: boardCopy,
      currentPlayerId: currentPlayer.id,
      turnNumber: state.turnNumber,
      consecutivePasses: state.consecutivePasses,
      mustPlayDueToDeadlock:
        state.config.allowVoluntaryPass &&
        state.consecutivePasses >= state.players.length - 1,
      winnerId: state.winnerId,
      lastAction: state.lastAction,
      isGameOver: this.isGameOver(state),
    };
  }

  isGameOver(state: CinquilloState): boolean {
    return state.winnerId !== null;
  }

  getResult(state: CinquilloState): GameResult | null {
    if (!state.winnerId) {
      return null;
    }

    const sortedByCards = [...state.players].sort((a, b) => {
      if (a.id === state.winnerId) return -1;
      if (b.id === state.winnerId) return 1;
      const aHand = state.hands[a.id] ?? [];
      const bHand = state.hands[b.id] ?? [];
      if (aHand.length !== bHand.length) {
        return aHand.length - bHand.length;
      }
      return getHandRankSum(aHand) - getHandRankSum(bHand);
    });

    const standings: PlayerStanding[] = sortedByCards.map((player, index) => ({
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
}

export const cinquilloEngine = new CinquilloEngine();
