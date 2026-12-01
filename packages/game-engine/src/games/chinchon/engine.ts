import { createSpanishDeck, shuffleCards, sortCards, type Card } from '../../core/deck.js';
import type { EnginePlayer, GameEngine, GameResult, PlayerStanding } from '../../core/engine.js';
import { evaluateChinchonHand, getClosableDiscardIds } from './evaluator.js';
import {
  DEFAULT_CHINCHON_CONFIG,
  type ChinchonAction,
  type ChinchonConfig,
  type ChinchonPlayerSummary,
  type ChinchonPlayerView,
  type ChinchonRoundPlayerScore,
  type ChinchonState,
} from './types.js';

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;
const HAND_SIZE = 7;
const MAX_RESHUFFLES_PER_ROUND = 3;

export class ChinchonEngine implements GameEngine<
  ChinchonState,
  ChinchonPlayerView,
  ChinchonAction,
  ChinchonConfig
> {
  readonly gameId = 'chinchon' as const;

  init(
    players: readonly EnginePlayer[],
    config: ChinchonConfig = DEFAULT_CHINCHON_CONFIG,
    seed?: number,
  ): ChinchonState {
    if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
      throw new Error(
        `Chinchón requires between ${MIN_PLAYERS} and ${MAX_PLAYERS} players (got ${players.length}).`,
      );
    }

    const uniqueIds = new Set(players.map((p) => p.id));
    if (uniqueIds.size !== players.length) {
      throw new Error('All players must have unique ids.');
    }

    const normalizedConfig: Required<ChinchonConfig> = {
      deckSize: config.deckSize ?? (players.length >= 4 ? 48 : DEFAULT_CHINCHON_CONFIG.deckSize),
      targetScore: config.targetScore ?? DEFAULT_CHINCHON_CONFIG.targetScore,
      maxClosePoints: config.maxClosePoints ?? DEFAULT_CHINCHON_CONFIG.maxClosePoints,
    };

    const orderedPlayers = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
    const scores: Record<string, number> = {};
    for (const player of orderedPlayers) {
      scores[player.id] = 0;
    }

    const initialSeed = seed ?? Math.floor(Math.random() * 1_000_000_000);
    return this.dealRound({
      config: normalizedConfig,
      players: orderedPlayers,
      scores,
      eliminatedIds: [],
      roundNumber: 1,
      roundStarterIndex: 0,
      turnNumber: 1,
      seedCounter: initialSeed,
    });
  }

  getValidActions(state: ChinchonState, playerId: string): ChinchonAction[] {
    if (this.isGameOver(state)) {
      return [];
    }

    if (state.phase === 'ROUND_END') {
      const isActivePlayer =
        state.players.some((p) => p.id === playerId) && !state.eliminatedIds.includes(playerId);
      return isActivePlayer ? [{ type: 'NEXT_ROUND' }] : [];
    }

    const currentPlayer = state.players[state.currentTurnIndex];
    if (!currentPlayer || currentPlayer.id !== playerId) {
      return [];
    }

    if (state.phase === 'DRAW') {
      const actions: ChinchonAction[] = [];
      if (state.drawPile.length > 0 || state.discardPile.length > 1) {
        actions.push({ type: 'DRAW_DECK' });
      }
      if (state.discardPile.length > 0) {
        actions.push({ type: 'DRAW_DISCARD' });
      }
      return actions;
    }

    // DISCARD phase (player holds 8 cards)
    const hand = state.hands[playerId] ?? [];
    const actions: ChinchonAction[] = hand
      .filter((card) => card.id !== state.drawnFromDiscardId)
      .map((card) => ({
        type: 'DISCARD',
        cardId: card.id,
      }));

    const closable = getClosableDiscardIds(
      hand,
      state.config.maxClosePoints,
      state.config.deckSize,
    );
    for (const cardId of closable) {
      if (cardId !== state.drawnFromDiscardId) {
        actions.push({ type: 'CLOSE_ROUND', cardId });
      }
    }

    return actions;
  }

  applyAction(state: ChinchonState, playerId: string, action: ChinchonAction): ChinchonState {
    if (this.isGameOver(state)) {
      throw new Error('Cannot apply action: the game is already over.');
    }

    if (action.type === 'NEXT_ROUND') {
      if (state.phase !== 'ROUND_END') {
        throw new Error('Cannot start next round right now.');
      }
      const isKnownPlayer = state.players.some((p) => p.id === playerId);
      if (!isKnownPlayer) {
        throw new Error(`Player "${playerId}" is not part of this game.`);
      }
      if (state.eliminatedIds.includes(playerId)) {
        throw new Error(`Player "${playerId}" is eliminated and cannot start the next round.`);
      }
      const nextStarter = this.findNextActiveIndex(state, state.roundStarterIndex);
      return this.dealRound({
        config: state.config,
        players: state.players,
        scores: state.scores,
        eliminatedIds: state.eliminatedIds,
        roundNumber: state.roundNumber + 1,
        roundStarterIndex: nextStarter,
        turnNumber: state.turnNumber + 1,
        seedCounter: state.seedCounter + 1,
      });
    }

    const currentPlayer = state.players[state.currentTurnIndex];
    if (!currentPlayer || currentPlayer.id !== playerId) {
      throw new Error(`It is not player "${playerId}"'s turn.`);
    }

    if (action.type === 'DRAW_DECK' || action.type === 'DRAW_DISCARD') {
      if (state.phase !== 'DRAW') {
        throw new Error('You can only draw a card during the DRAW phase.');
      }
      return this.applyDraw(state, playerId, action.type);
    }

    if (action.type === 'DISCARD' || action.type === 'CLOSE_ROUND') {
      if (state.phase !== 'DISCARD') {
        throw new Error('You must draw a card before discarding.');
      }
      return this.applyDiscardOrClose(
        state,
        playerId,
        action.cardId,
        action.type === 'CLOSE_ROUND',
      );
    }

    throw new Error('Unsupported Chinchón action.');
  }

  getPlayerView(state: ChinchonState, playerId: string): ChinchonPlayerView {
    const currentPlayer = state.players[state.currentTurnIndex]!;
    const hand = [...(state.hands[playerId] ?? [])];
    const eliminatedSet = new Set(state.eliminatedIds);

    const players: ChinchonPlayerSummary[] = state.players.map((player, index) => ({
      id: player.id,
      name: player.name,
      isBot: player.isBot,
      seatIndex: player.seatIndex,
      cardCount: state.hands[player.id]?.length ?? 0,
      score: state.scores[player.id] ?? 0,
      eliminated: eliminatedSet.has(player.id),
      isCurrentTurn: !this.isGameOver(state) && index === state.currentTurnIndex,
    }));

    const isMyDiscardPhase =
      !this.isGameOver(state) && state.phase === 'DISCARD' && currentPlayer.id === playerId;

    return {
      gameId: 'chinchon',
      config: { ...state.config },
      selfId: playerId,
      hand,
      handEvaluation: evaluateChinchonHand(hand, state.config.deckSize),
      closableDiscardIds: isMyDiscardPhase
        ? getClosableDiscardIds(hand, state.config.maxClosePoints, state.config.deckSize).filter(
            (id) => id !== state.drawnFromDiscardId,
          )
        : [],
      players,
      drawPileCount: state.drawPile.length,
      topDiscard: state.discardPile[state.discardPile.length - 1] ?? null,
      drawnFromDiscardId: isMyDiscardPhase ? state.drawnFromDiscardId : null,
      phase: state.phase,
      roundNumber: state.roundNumber,
      currentPlayerId: currentPlayer.id,
      turnNumber: state.turnNumber,
      lastRoundSummary: state.lastRoundSummary,
      winnerId: state.winnerId,
      isGameOver: this.isGameOver(state),
    };
  }

  isGameOver(state: ChinchonState): boolean {
    return state.winnerId !== null;
  }

  getResult(state: ChinchonState): GameResult | null {
    if (!state.winnerId) {
      return null;
    }

    const sorted = [...state.players].sort((a, b) => {
      if (a.id === state.winnerId) return -1;
      if (b.id === state.winnerId) return 1;
      const aScore = state.scores[a.id] ?? 0;
      const bScore = state.scores[b.id] ?? 0;
      return aScore - bScore;
    });

    const standings: PlayerStanding[] = sorted.map((player, index) => ({
      playerId: player.id,
      position: index + 1,
      cardsRemaining: state.hands[player.id]?.length ?? 0,
      score: state.scores[player.id] ?? 0,
    }));

    return {
      winnerId: state.winnerId,
      standings,
      finishedAtTurn: state.turnNumber - 1,
    };
  }

  private dealRound(params: {
    config: Required<ChinchonConfig>;
    players: readonly EnginePlayer[];
    scores: Readonly<Record<string, number>>;
    eliminatedIds: readonly string[];
    roundNumber: number;
    roundStarterIndex: number;
    turnNumber: number;
    seedCounter: number;
  }): ChinchonState {
    const eliminatedSet = new Set(params.eliminatedIds);
    const activePlayers = params.players.filter((p) => !eliminatedSet.has(p.id));
    const deck = shuffleCards(createSpanishDeck(params.config.deckSize), params.seedCounter);

    const hands: Record<string, readonly Card[]> = {};
    let cursor = 0;

    for (const player of params.players) {
      if (eliminatedSet.has(player.id)) {
        hands[player.id] = [];
      } else {
        hands[player.id] = sortCards(deck.slice(cursor, cursor + HAND_SIZE));
        cursor += HAND_SIZE;
      }
    }

    const firstDiscard = deck[cursor]!;
    cursor += 1;
    const drawPile = deck.slice(cursor);

    const starter = !eliminatedSet.has(params.players[params.roundStarterIndex]!.id)
      ? params.roundStarterIndex
      : params.players.findIndex((p) => p.id === activePlayers[0]!.id);

    return {
      config: params.config,
      players: params.players,
      hands,
      scores: { ...params.scores },
      eliminatedIds: [...params.eliminatedIds],
      drawPile,
      discardPile: [firstDiscard],
      drawnFromDiscardId: null,
      reshuffleCount: 0,
      phase: 'DRAW',
      roundNumber: params.roundNumber,
      roundStarterIndex: starter,
      currentTurnIndex: starter,
      turnNumber: params.turnNumber,
      seedCounter: params.seedCounter,
      lastRoundSummary: null,
      winnerId: null,
    };
  }

  private applyDraw(
    state: ChinchonState,
    playerId: string,
    drawType: 'DRAW_DECK' | 'DRAW_DISCARD',
  ): ChinchonState {
    let drawPile = [...state.drawPile];
    let discardPile = [...state.discardPile];
    let seedCounter = state.seedCounter;
    let reshuffleCount = state.reshuffleCount;
    let drawnCard: Card | undefined;

    if (drawType === 'DRAW_DISCARD') {
      drawnCard = discardPile.pop();
      if (!drawnCard) {
        throw new Error('Discard pile is empty.');
      }
    } else {
      if (drawPile.length === 0) {
        if (discardPile.length <= 1) {
          throw new Error('No cards left to draw.');
        }
        const top = discardPile.pop()!;
        seedCounter += 1;
        reshuffleCount += 1;
        drawPile = shuffleCards(discardPile, seedCounter);
        discardPile = [top];
      }
      drawnCard = drawPile.shift();
      if (!drawnCard) {
        throw new Error('Draw pile is empty.');
      }
    }

    const hand = sortCards([...(state.hands[playerId] ?? []), drawnCard]);

    return {
      ...state,
      hands: {
        ...state.hands,
        [playerId]: hand,
      },
      drawPile,
      discardPile,
      drawnFromDiscardId: drawType === 'DRAW_DISCARD' ? drawnCard.id : null,
      reshuffleCount,
      phase: 'DISCARD',
      turnNumber: state.turnNumber + 1,
      seedCounter,
    };
  }

  private applyDiscardOrClose(
    state: ChinchonState,
    playerId: string,
    cardId: string,
    closing: boolean,
  ): ChinchonState {
    if (state.drawnFromDiscardId && cardId === state.drawnFromDiscardId) {
      throw new Error('Cannot discard the exact same card just drawn from the discard pile.');
    }

    const hand = state.hands[playerId] ?? [];
    const discarded = hand.find((c) => c.id === cardId);
    if (!discarded) {
      throw new Error(`Card "${cardId}" is not in player "${playerId}"'s hand.`);
    }

    const remainingHand = hand.filter((c) => c.id !== cardId);
    const updatedHands: Record<string, readonly Card[]> = {
      ...state.hands,
      [playerId]: remainingHand,
    };
    let drawPile = [...state.drawPile];
    let updatedDiscardPile = [...state.discardPile, discarded];
    let seedCounter = state.seedCounter;
    let reshuffleCount = state.reshuffleCount;

    if (!closing) {
      // Auto-reshuffle immediately when drawPile reaches 0 so the deck never sits empty
      if (drawPile.length === 0 && updatedDiscardPile.length > 1) {
        const top = updatedDiscardPile.pop()!;
        seedCounter += 1;
        reshuffleCount += 1;
        drawPile = shuffleCards(updatedDiscardPile, seedCounter);
        updatedDiscardPile = [top];

        // Dead-round safety: after MAX_RESHUFFLES_PER_ROUND full deck cycles without a close,
        // automatically score the round so a stalled round can never loop indefinitely.
        if (reshuffleCount >= MAX_RESHUFFLES_PER_ROUND) {
          return this.scoreAndFinishRound(
            {
              ...state,
              hands: updatedHands,
              drawPile,
              discardPile: updatedDiscardPile,
              drawnFromDiscardId: null,
              reshuffleCount,
              seedCounter,
            },
            playerId,
            false,
          );
        }
      }

      const nextTurnIndex = this.findNextActiveIndex(state, state.currentTurnIndex);
      return {
        ...state,
        hands: updatedHands,
        drawPile,
        discardPile: updatedDiscardPile,
        drawnFromDiscardId: null,
        reshuffleCount,
        seedCounter,
        phase: 'DRAW',
        currentTurnIndex: nextTurnIndex,
        turnNumber: state.turnNumber + 1,
      };
    }

    // Validate closing eligibility
    const closerEval = evaluateChinchonHand(remainingHand, state.config.deckSize);
    if (!closerEval.isChinchon && closerEval.deadwoodPoints > state.config.maxClosePoints) {
      throw new Error(
        `Cannot close round: remaining deadwood is ${closerEval.deadwoodPoints} (max ${state.config.maxClosePoints}).`,
      );
    }

    return this.scoreAndFinishRound(
      {
        ...state,
        hands: updatedHands,
        drawPile,
        discardPile: updatedDiscardPile,
        drawnFromDiscardId: null,
        reshuffleCount,
        seedCounter,
      },
      playerId,
      true,
    );
  }

  private scoreAndFinishRound(
    state: ChinchonState,
    closerId: string,
    wasVoluntaryClose: boolean,
  ): ChinchonState {
    const eliminatedSet = new Set(state.eliminatedIds);
    const updatedScores: Record<string, number> = { ...state.scores };
    const nextEliminated = new Set(state.eliminatedIds);
    const roundScores: ChinchonRoundPlayerScore[] = [];
    const closerEval = evaluateChinchonHand(state.hands[closerId] ?? [], state.config.deckSize);
    const isChinchonWin = wasVoluntaryClose && closerEval.isChinchon;

    for (const player of state.players) {
      if (eliminatedSet.has(player.id)) {
        continue;
      }

      const pHand = state.hands[player.id] ?? [];
      const evalResult =
        player.id === closerId ? closerEval : evaluateChinchonHand(pHand, state.config.deckSize);

      let delta = evalResult.deadwoodPoints;
      if (wasVoluntaryClose && player.id === closerId) {
        if (closerEval.isChinchon) {
          delta = 0;
        } else if (closerEval.deadwoodPoints === 0) {
          delta = -10;
        }
      }

      const total = (updatedScores[player.id] ?? 0) + delta;
      updatedScores[player.id] = total;

      const isNowEliminated = !isChinchonWin && total > state.config.targetScore;
      if (isNowEliminated) {
        nextEliminated.add(player.id);
      }

      roundScores.push({
        playerId: player.id,
        hand: [...pHand],
        evaluation: evalResult,
        roundDelta: delta,
        totalScore: total,
        eliminated: isNowEliminated,
      });
    }

    const remainingActive = state.players.filter((p) => !nextEliminated.has(p.id));
    const hasHumanPlayer = state.players.some((p) => !p.isBot);
    const hasActiveHuman = remainingActive.some((p) => !p.isBot);
    let winnerId: string | null = null;

    if (isChinchonWin) {
      winnerId = closerId;
    } else if (remainingActive.length === 1) {
      winnerId = remainingActive[0]!.id;
    } else if (remainingActive.length === 0) {
      const byLowest = [...roundScores].sort((a, b) => a.totalScore - b.totalScore);
      winnerId = byLowest[0]!.playerId;
    } else if (hasHumanPlayer && !hasActiveHuman) {
      // All human players were eliminated while only bots remain -> finish match immediately
      const activeByLowest = [...remainingActive].sort(
        (a, b) => (updatedScores[a.id] ?? 0) - (updatedScores[b.id] ?? 0),
      );
      winnerId = activeByLowest[0]!.id;
    }

    const updatedEliminatedIds = [...nextEliminated];
    const currentAtEnd = state.players[state.currentTurnIndex];
    const nextTurnIndex =
      winnerId === null && currentAtEnd && nextEliminated.has(currentAtEnd.id)
        ? this.findNextActiveIndex(
            { ...state, eliminatedIds: updatedEliminatedIds },
            state.currentTurnIndex,
          )
        : state.currentTurnIndex;

    return {
      ...state,
      scores: updatedScores,
      eliminatedIds: updatedEliminatedIds,
      phase: 'ROUND_END',
      currentTurnIndex: nextTurnIndex,
      turnNumber: state.turnNumber + 1,
      lastRoundSummary: {
        roundNumber: state.roundNumber,
        closerId,
        wasChinchon: isChinchonWin,
        closedByDeckLimit: !wasVoluntaryClose,
        scores: roundScores,
      },
      winnerId,
    };
  }

  private findNextActiveIndex(state: ChinchonState, fromIndex: number): number {
    const eliminatedSet = new Set(state.eliminatedIds);
    const count = state.players.length;
    for (let offset = 1; offset <= count; offset += 1) {
      const idx = (fromIndex + offset) % count;
      if (!eliminatedSet.has(state.players[idx]!.id)) {
        return idx;
      }
    }
    return fromIndex;
  }
}

export const chinchonEngine = new ChinchonEngine();
