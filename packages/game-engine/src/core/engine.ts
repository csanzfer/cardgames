export type GameId = 'cinquillo' | 'mentiroso' | 'chinchon' | 'pocha';

export interface EnginePlayer {
  readonly id: string;
  readonly name: string;
  readonly isBot: boolean;
  readonly seatIndex: number;
}

export interface PlayerStanding {
  readonly playerId: string;
  readonly position: number;
  readonly cardsRemaining: number;
  readonly score?: number;
}

export interface GameResult {
  readonly winnerId: string;
  readonly standings: readonly PlayerStanding[];
  readonly finishedAtTurn: number;
}

export interface GameEngine<TState, TView, TAction, TConfig> {
  readonly gameId: GameId;

  init(players: readonly EnginePlayer[], config: TConfig, seed?: number): TState;
  getValidActions(state: TState, playerId: string): TAction[];
  applyAction(state: TState, playerId: string, action: TAction): TState;
  getPlayerView(state: TState, playerId: string): TView;
  isGameOver(state: TState): boolean;
  getResult(state: TState): GameResult | null;
}

export interface BotStrategy<TView, TAction> {
  chooseAction(view: TView, validActions: readonly TAction[]): TAction;
}
