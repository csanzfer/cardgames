import { Injectable, computed, inject, signal } from '@angular/core';
import {
  chinchonBot,
  chinchonEngine,
  cinquilloBot,
  cinquilloEngine,
  mentirosoBot,
  mentirosoEngine,
  pochaBot,
  pochaEngine,
  type ChinchonAction,
  type ChinchonState,
  type CinquilloAction,
  type CinquilloState,
  type EnginePlayer,
  type GameResult,
  type MentirosoAction,
  type MentirosoState,
  type PochaAction,
  type PochaState,
} from '@cardgames/game-engine';
import { io, type Socket } from 'socket.io-client';
import type {
  ActiveReaction,
  AnyGameAction,
  AnyPlayerView,
  GameMode,
  GameStatePayload,
  RoomAck,
  RoomConfig,
  RoomErrorPayload,
  RoomPublicState,
  RoomReactionPayload,
  SupportedGameId,
} from '../models/session.models';
import { GuestProfileService } from './guest-profile.service';

const LOCAL_BOT_NAMES = ['Bot Paco', 'Bot Carmen', 'Bot Manolo'];

type LocalGameConfig =
  | { gameId: 'cinquillo'; nickname: string; botCount: number; allowVoluntaryPass: boolean }
  | { gameId: 'mentiroso'; nickname: string; botCount: number }
  | { gameId: 'chinchon'; nickname: string; botCount: number }
  | { gameId: 'pocha'; nickname: string; botCount: number };

@Injectable({ providedIn: 'root' })
export class GameSessionService {
  private readonly profile = inject(GuestProfileService);

  readonly mode = signal<GameMode>('idle');
  readonly playerId = signal<string | null>(null);
  readonly roomState = signal<RoomPublicState | null>(null);
  readonly gameView = signal<AnyPlayerView | null>(null);
  readonly validActions = signal<AnyGameAction[]>([]);
  readonly result = signal<GameResult | null>(null);
  readonly turnDeadlineMs = signal<number | null>(null);
  readonly lastError = signal<string | null>(null);
  readonly activeReactions = signal<Record<string, ActiveReaction>>({});
  readonly connected = signal<boolean>(false);

  readonly cinquilloView = computed(() => {
    const view = this.gameView();
    return view?.gameId === 'cinquillo' ? view : null;
  });

  readonly mentirosoView = computed(() => {
    const view = this.gameView();
    return view?.gameId === 'mentiroso' ? view : null;
  });

  readonly chinchonView = computed(() => {
    const view = this.gameView();
    return view?.gameId === 'chinchon' ? view : null;
  });

  readonly pochaView = computed(() => {
    const view = this.gameView();
    return view?.gameId === 'pocha' ? view : null;
  });

  readonly isHost = computed(() => {
    const room = this.roomState();
    const id = this.playerId();
    return Boolean(room && id && room.hostId === id);
  });

  readonly isMyTurn = computed(() => {
    const view = this.gameView();
    const id = this.playerId();
    return Boolean(view && id && !view.isGameOver && view.currentPlayerId === id);
  });

  readonly canPass = computed(() => this.validActions().some((a) => a.type === 'PASS'));

  readonly playableCardIds = computed(() => {
    const set = new Set<string>();
    for (const action of this.validActions()) {
      if (action.type === 'PLAY_CARD') {
        set.add(action.cardId);
      }
    }
    return set;
  });

  // Internal online/local state
  private socket: Socket | null = null;
  private activeOnlineRoomCode: string | null = null;
  private localCinquilloState: CinquilloState | null = null;
  private localMentirosoState: MentirosoState | null = null;
  private localChinchonState: ChinchonState | null = null;
  private localPochaState: PochaState | null = null;
  private localConfig: LocalGameConfig | null = null;
  private localBotTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly reactionTimers = new Map<string, ReturnType<typeof setTimeout>>();

  // ---------------------------------------------------------------------------
  // LOCAL OFFLINE MODE
  // ---------------------------------------------------------------------------

  startLocalCinquillo(nickname: string, botCount: number, allowVoluntaryPass: boolean): void {
    this.leaveSession();

    const cleanName = nickname.trim() || 'Tú';
    const clampedBots = Math.min(3, Math.max(1, botCount));
    this.localConfig = {
      gameId: 'cinquillo',
      nickname: cleanName,
      botCount: clampedBots,
      allowVoluntaryPass,
    };

    const players = this.createLocalPlayers(cleanName, clampedBots);
    this.localCinquilloState = cinquilloEngine.init(players, {
      allowVoluntaryPass,
      deckSize: 40,
    });

    this.initLocalRoomState('cinquillo', players, { allowVoluntaryPass, turnTimerSeconds: 0 });
    this.syncLocalView();
    this.scheduleLocalBotIfNeeded();
  }

  startLocalMentiroso(nickname: string, botCount: number): void {
    this.leaveSession();

    const cleanName = nickname.trim() || 'Tú';
    const clampedBots = Math.min(3, Math.max(1, botCount));
    this.localConfig = {
      gameId: 'mentiroso',
      nickname: cleanName,
      botCount: clampedBots,
    };

    const players = this.createLocalPlayers(cleanName, clampedBots);
    this.localMentirosoState = mentirosoEngine.init(players, {
      deckSize: 40,
      maxCardsPerPlay: 4,
    });

    this.initLocalRoomState('mentiroso', players, {
      allowVoluntaryPass: false,
      turnTimerSeconds: 0,
    });
    this.syncLocalView();
    this.scheduleLocalBotIfNeeded();
  }

  startLocalChinchon(nickname: string, botCount: number): void {
    this.leaveSession();

    const cleanName = nickname.trim() || 'Tú';
    const clampedBots = Math.min(3, Math.max(1, botCount));
    this.localConfig = {
      gameId: 'chinchon',
      nickname: cleanName,
      botCount: clampedBots,
    };

    const players = this.createLocalPlayers(cleanName, clampedBots);
    this.localChinchonState = chinchonEngine.init(players, {
      targetScore: 100,
      maxClosePoints: 3,
    });

    this.initLocalRoomState('chinchon', players, {
      allowVoluntaryPass: false,
      turnTimerSeconds: 0,
    });
    this.syncLocalView();
    this.scheduleLocalBotIfNeeded();
  }

  startLocalPocha(nickname: string, botCount: number): void {
    this.leaveSession();

    const cleanName = nickname.trim() || 'Tú';
    const clampedBots = Math.min(3, Math.max(1, botCount));
    this.localConfig = {
      gameId: 'pocha',
      nickname: cleanName,
      botCount: clampedBots,
    };

    const players = this.createLocalPlayers(cleanName, clampedBots);
    this.localPochaState = pochaEngine.init(players, {
      deckSize: 40,
      maxHandSize: 5,
    });

    this.initLocalRoomState('pocha', players, {
      allowVoluntaryPass: false,
      turnTimerSeconds: 0,
    });
    this.syncLocalView();
    this.scheduleLocalBotIfNeeded();
  }

  private createLocalPlayers(cleanName: string, botCount: number): EnginePlayer[] {
    return [
      { id: 'local-human', name: cleanName, isBot: false, seatIndex: 0 },
      ...Array.from({ length: botCount }, (_, idx) => ({
        id: `local-bot-${idx + 1}`,
        name: LOCAL_BOT_NAMES[idx] ?? `Bot ${idx + 1}`,
        isBot: true,
        seatIndex: idx + 1,
      })),
    ];
  }

  private initLocalRoomState(
    gameId: SupportedGameId,
    players: readonly EnginePlayer[],
    config: RoomConfig,
  ): void {
    this.mode.set('local');
    this.playerId.set('local-human');
    this.connected.set(true);
    this.lastError.set(null);
    this.roomState.set({
      roomCode: 'LOCAL',
      gameId,
      status: 'PLAYING',
      hostId: 'local-human',
      config,
      seats: players.map((p) => ({
        id: p.id,
        name: p.name,
        seatIndex: p.seatIndex,
        isBot: p.isBot,
        isBotControlled: p.isBot,
        connectionState: p.isBot ? 'BOT_CONTROLLED' : 'CONNECTED',
      })),
      turnDeadlineMs: null,
    });
  }

  private syncLocalView(): void {
    let view: AnyPlayerView | null = null;
    let valid: AnyGameAction[] = [];
    let result: GameResult | null = null;

    if (this.localCinquilloState) {
      view = cinquilloEngine.getPlayerView(this.localCinquilloState, 'local-human');
      valid = cinquilloEngine.getValidActions(this.localCinquilloState, 'local-human');
      result = cinquilloEngine.getResult(this.localCinquilloState);
    } else if (this.localMentirosoState) {
      view = mentirosoEngine.getPlayerView(this.localMentirosoState, 'local-human');
      valid = mentirosoEngine.getValidActions(this.localMentirosoState, 'local-human');
      result = mentirosoEngine.getResult(this.localMentirosoState);
    } else if (this.localChinchonState) {
      view = chinchonEngine.getPlayerView(this.localChinchonState, 'local-human');
      valid = chinchonEngine.getValidActions(this.localChinchonState, 'local-human');
      result = chinchonEngine.getResult(this.localChinchonState);
    } else if (this.localPochaState) {
      view = pochaEngine.getPlayerView(this.localPochaState, 'local-human');
      valid = pochaEngine.getValidActions(this.localPochaState, 'local-human');
      result = pochaEngine.getResult(this.localPochaState);
    } else {
      return;
    }

    this.gameView.set(view);
    this.validActions.set(valid);
    this.result.set(result);
    this.turnDeadlineMs.set(null);

    const room = this.roomState();
    if (room && view.isGameOver && room.status !== 'FINISHED') {
      this.roomState.set({ ...room, status: 'FINISHED' });
    }
  }

  private scheduleLocalBotIfNeeded(): void {
    if (this.localBotTimer) {
      clearTimeout(this.localBotTimer);
      this.localBotTimer = null;
    }

    if (this.localCinquilloState && !cinquilloEngine.isGameOver(this.localCinquilloState)) {
      const current = this.localCinquilloState.players[this.localCinquilloState.currentTurnIndex];
      if (!current || !current.isBot) return;

      const delay = 650 + Math.floor(Math.random() * 550);
      this.localBotTimer = setTimeout(() => {
        this.localBotTimer = null;
        if (!this.localCinquilloState || cinquilloEngine.isGameOver(this.localCinquilloState)) {
          return;
        }
        const active = this.localCinquilloState.players[this.localCinquilloState.currentTurnIndex];
        if (!active || !active.isBot) return;

        const botView = cinquilloEngine.getPlayerView(this.localCinquilloState, active.id);
        const botValid = cinquilloEngine.getValidActions(this.localCinquilloState, active.id);
        const chosen = cinquilloBot.chooseAction(botView, botValid);
        this.localCinquilloState = cinquilloEngine.applyAction(
          this.localCinquilloState,
          active.id,
          chosen,
        );
        this.syncLocalView();
        this.scheduleLocalBotIfNeeded();
      }, delay);
      return;
    }

    if (this.localMentirosoState && !mentirosoEngine.isGameOver(this.localMentirosoState)) {
      const current = this.localMentirosoState.players[this.localMentirosoState.currentTurnIndex];
      if (!current || !current.isBot) return;

      const delay = 800 + Math.floor(Math.random() * 650);
      this.localBotTimer = setTimeout(() => {
        this.localBotTimer = null;
        if (!this.localMentirosoState || mentirosoEngine.isGameOver(this.localMentirosoState)) {
          return;
        }
        const active = this.localMentirosoState.players[this.localMentirosoState.currentTurnIndex];
        if (!active || !active.isBot) return;

        const botView = mentirosoEngine.getPlayerView(this.localMentirosoState, active.id);
        const botValid = mentirosoEngine.getValidActions(this.localMentirosoState, active.id);
        const chosen = mentirosoBot.chooseAction(botView, botValid);
        this.localMentirosoState = mentirosoEngine.applyAction(
          this.localMentirosoState,
          active.id,
          chosen,
        );
        this.syncLocalView();
        this.scheduleLocalBotIfNeeded();
      }, delay);
      return;
    }

    if (this.localChinchonState && !chinchonEngine.isGameOver(this.localChinchonState)) {
      // In ROUND_END, wait for human to click "Siguiente ronda" unless human is eliminated
      if (
        this.localChinchonState.phase === 'ROUND_END' &&
        !this.localChinchonState.eliminatedIds.includes('local-human')
      ) {
        return;
      }

      const current = this.localChinchonState.players[this.localChinchonState.currentTurnIndex];
      if (!current || !current.isBot) return;

      const delay = 650 + Math.floor(Math.random() * 500);
      this.localBotTimer = setTimeout(() => {
        this.localBotTimer = null;
        if (!this.localChinchonState || chinchonEngine.isGameOver(this.localChinchonState)) {
          return;
        }
        const active = this.localChinchonState.players[this.localChinchonState.currentTurnIndex];
        if (!active || !active.isBot) return;

        const botView = chinchonEngine.getPlayerView(this.localChinchonState, active.id);
        const botValid = chinchonEngine.getValidActions(this.localChinchonState, active.id);
        const chosen = chinchonBot.chooseAction(botView, botValid);
        this.localChinchonState = chinchonEngine.applyAction(
          this.localChinchonState,
          active.id,
          chosen,
        );
        this.syncLocalView();
        this.scheduleLocalBotIfNeeded();
      }, delay);
      return;
    }

    if (this.localPochaState && !pochaEngine.isGameOver(this.localPochaState)) {
      // In ROUND_END, wait for human to click "Siguiente ronda"
      if (this.localPochaState.phase === 'ROUND_END') {
        return;
      }

      const current = this.localPochaState.players[this.localPochaState.currentTurnIndex];
      if (!current || !current.isBot) return;

      const delay = 650 + Math.floor(Math.random() * 500);
      this.localBotTimer = setTimeout(() => {
        this.localBotTimer = null;
        if (!this.localPochaState || pochaEngine.isGameOver(this.localPochaState)) {
          return;
        }
        const active = this.localPochaState.players[this.localPochaState.currentTurnIndex];
        if (!active || !active.isBot) return;

        const botView = pochaEngine.getPlayerView(this.localPochaState, active.id);
        const botValid = pochaEngine.getValidActions(this.localPochaState, active.id);
        const chosen = pochaBot.chooseAction(botView, botValid);
        this.localPochaState = pochaEngine.applyAction(this.localPochaState, active.id, chosen);
        this.syncLocalView();
        this.scheduleLocalBotIfNeeded();
      }, delay);
    }
  }

  // ---------------------------------------------------------------------------
  // ONLINE SOCKET.IO MODE
  // ---------------------------------------------------------------------------

  async createOnlineRoom(
    nickname: string,
    gameId: SupportedGameId = 'cinquillo',
    config?: Partial<RoomConfig>,
  ): Promise<{ ok: true; roomCode: string } | { ok: false; message: string }> {
    this.leaveSession();
    try {
      const socket = await this.ensureSocket();
      this.mode.set('online');

      const ack = await this.emitWithAck<{
        roomCode: string;
        playerId: string;
        sessionToken: string;
      }>(socket, 'room:create', {
        nickname,
        gameId,
        config,
      });

      if (!ack.ok) {
        this.lastError.set(ack.error.message);
        return { ok: false, message: ack.error.message };
      }

      this.activeOnlineRoomCode = ack.data.roomCode;
      this.playerId.set(ack.data.playerId);
      this.profile.setNickname(nickname);
      this.profile.setRoomToken(ack.data.roomCode, ack.data.sessionToken);
      return { ok: true, roomCode: ack.data.roomCode };
    } catch {
      const message = 'No se pudo conectar con el servidor de juego.';
      this.lastError.set(message);
      return { ok: false, message };
    }
  }

  async joinOnlineRoom(
    roomCode: string,
    nickname: string,
  ): Promise<
    { ok: true; roomCode: string; reconnected: boolean } | { ok: false; message: string }
  > {
    const normalizedCode = roomCode.trim().toUpperCase();
    const existingToken = this.profile.getRoomToken(normalizedCode);

    if (this.mode() === 'local') {
      this.leaveSession();
    }

    try {
      const socket = await this.ensureSocket();
      this.mode.set('online');

      const ack = await this.emitWithAck<{
        roomCode: string;
        playerId: string;
        sessionToken: string;
        reconnected: boolean;
      }>(socket, 'room:join', {
        roomCode: normalizedCode,
        nickname,
        sessionToken: existingToken ?? undefined,
      });

      if (!ack.ok) {
        this.lastError.set(ack.error.message);
        return { ok: false, message: ack.error.message };
      }

      this.activeOnlineRoomCode = ack.data.roomCode;
      this.playerId.set(ack.data.playerId);
      if (nickname.trim()) {
        this.profile.setNickname(nickname);
      }
      this.profile.setRoomToken(ack.data.roomCode, ack.data.sessionToken);
      return {
        ok: true,
        roomCode: ack.data.roomCode,
        reconnected: ack.data.reconnected,
      };
    } catch {
      const message = 'No se pudo conectar con el servidor de juego.';
      this.lastError.set(message);
      return { ok: false, message };
    }
  }

  async updateOnlineConfig(config: Partial<RoomConfig>): Promise<void> {
    if (this.mode() !== 'online' || !this.socket) return;
    await this.emitWithAck(this.socket, 'room:update_config', { config });
  }

  async manageBots(action: 'add' | 'remove', seatIndex?: number): Promise<void> {
    if (this.mode() !== 'online' || !this.socket) return;
    await this.emitWithAck(this.socket, 'room:manage_bots', { action, seatIndex });
  }

  async startOnlineGame(): Promise<boolean> {
    if (this.mode() !== 'online' || !this.socket) return false;
    const ack = await this.emitWithAck(this.socket, 'room:start', {});
    return ack.ok;
  }

  // ---------------------------------------------------------------------------
  // SHARED ACTIONS (ONLINE & OFFLINE)
  // ---------------------------------------------------------------------------

  async sendAction(action: AnyGameAction): Promise<void> {
    this.lastError.set(null);

    if (this.mode() === 'local') {
      try {
        if (this.localCinquilloState) {
          this.localCinquilloState = cinquilloEngine.applyAction(
            this.localCinquilloState,
            'local-human',
            action as CinquilloAction,
          );
        } else if (this.localMentirosoState) {
          this.localMentirosoState = mentirosoEngine.applyAction(
            this.localMentirosoState,
            'local-human',
            action as MentirosoAction,
          );
        } else if (this.localChinchonState) {
          this.localChinchonState = chinchonEngine.applyAction(
            this.localChinchonState,
            'local-human',
            action as ChinchonAction,
          );
        } else if (this.localPochaState) {
          this.localPochaState = pochaEngine.applyAction(
            this.localPochaState,
            'local-human',
            action as PochaAction,
          );
        } else {
          return;
        }
        this.syncLocalView();
        this.scheduleLocalBotIfNeeded();
      } catch (err) {
        this.lastError.set(err instanceof Error ? err.message : 'Jugada no válida.');
      }
      return;
    }

    if (this.mode() === 'online' && this.socket) {
      await this.emitWithAck(this.socket, 'game:action', { action });
    }
  }

  async sendReaction(reactionId: string): Promise<void> {
    const id = this.playerId();
    if (!id) return;

    if (this.mode() === 'local') {
      this.pushReaction({
        roomCode: 'LOCAL',
        playerId: id,
        reactionId,
        timestamp: Date.now(),
      });
      return;
    }

    if (this.mode() === 'online' && this.socket) {
      await this.emitWithAck(this.socket, 'room:reaction', { reactionId });
    }
  }

  async requestRematch(): Promise<void> {
    if (this.mode() === 'local' && this.localConfig) {
      if (this.localConfig.gameId === 'mentiroso') {
        this.startLocalMentiroso(this.localConfig.nickname, this.localConfig.botCount);
      } else if (this.localConfig.gameId === 'chinchon') {
        this.startLocalChinchon(this.localConfig.nickname, this.localConfig.botCount);
      } else if (this.localConfig.gameId === 'pocha') {
        this.startLocalPocha(this.localConfig.nickname, this.localConfig.botCount);
      } else {
        this.startLocalCinquillo(
          this.localConfig.nickname,
          this.localConfig.botCount,
          this.localConfig.allowVoluntaryPass,
        );
      }
      return;
    }

    if (this.mode() === 'online' && this.socket) {
      await this.emitWithAck(this.socket, 'room:rematch', {});
    }
  }

  leaveSession(): void {
    if (this.localBotTimer) {
      clearTimeout(this.localBotTimer);
      this.localBotTimer = null;
    }

    for (const timer of this.reactionTimers.values()) {
      clearTimeout(timer);
    }
    this.reactionTimers.clear();

    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }

    this.activeOnlineRoomCode = null;
    this.localCinquilloState = null;
    this.localMentirosoState = null;
    this.localChinchonState = null;
    this.localPochaState = null;
    this.localConfig = null;
    this.mode.set('idle');
    this.playerId.set(null);
    this.roomState.set(null);
    this.gameView.set(null);
    this.validActions.set([]);
    this.result.set(null);
    this.turnDeadlineMs.set(null);
    this.activeReactions.set({});
    this.connected.set(false);
    this.lastError.set(null);
  }

  // ---------------------------------------------------------------------------
  // SOCKET HELPERS
  // ---------------------------------------------------------------------------

  private getServerUrl(): string {
    try {
      const override = localStorage.getItem('cardgames_server_url');
      if (override && this.isValidHttpUrl(override)) return override;
    } catch {
      // ignore
    }

    if (typeof document !== 'undefined') {
      const metaUrl = document
        .querySelector('meta[name="cardgames-server-url"]')
        ?.getAttribute('content')
        ?.trim();
      if (metaUrl && this.isValidHttpUrl(metaUrl)) {
        return metaUrl;
      }
    }

    if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
      return 'http://localhost:3001';
    }
    return typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3001';
  }

  private isValidHttpUrl(raw: string): boolean {
    try {
      const parsed = new URL(raw);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  private async ensureSocket(): Promise<Socket> {
    if (this.socket?.connected) {
      return this.socket;
    }

    if (this.socket) {
      this.socket.disconnect();
    }

    const socket = io(this.getServerUrl(), {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
    });

    this.socket = socket;
    let hasConnectedOnce = false;

    socket.on('connect', () => {
      this.connected.set(true);
      this.lastError.set(null);

      // Re-attach to active online room automatically after a Socket.io reconnect
      if (hasConnectedOnce && this.mode() === 'online' && this.activeOnlineRoomCode) {
        const roomCode = this.activeOnlineRoomCode;
        const sessionToken = this.profile.getRoomToken(roomCode) ?? undefined;
        const nickname = this.profile.nickname() || 'Jugador';
        void this.emitWithAck<{
          roomCode: string;
          playerId: string;
          sessionToken: string;
          reconnected: boolean;
        }>(socket, 'room:join', { roomCode, nickname, sessionToken }).then((ack) => {
          if (ack.ok) {
            this.playerId.set(ack.data.playerId);
            this.profile.setRoomToken(ack.data.roomCode, ack.data.sessionToken);
          } else {
            this.lastError.set(ack.error.message);
          }
        });
      }

      hasConnectedOnce = true;
    });

    socket.on('disconnect', () => {
      this.connected.set(false);
    });

    socket.on('room:state', (state: RoomPublicState) => {
      this.roomState.set(state);
      this.turnDeadlineMs.set(state.turnDeadlineMs);
    });

    socket.on('game:state', (payload: GameStatePayload) => {
      this.gameView.set(payload.view);
      this.validActions.set(payload.validActions);
      this.result.set(payload.result);
      this.turnDeadlineMs.set(payload.turnDeadlineMs);
    });

    socket.on('room:reaction', (payload: RoomReactionPayload) => {
      this.pushReaction(payload);
    });

    socket.on('room:error', (payload: RoomErrorPayload) => {
      this.lastError.set(payload.message);
    });

    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timeout);
        socket.off('connect', onConnect);
        socket.off('connect_error', onConnectError);
      };

      const onConnect = () => {
        cleanup();
        resolve();
      };

      const onConnectError = (err: Error) => {
        cleanup();
        socket.disconnect();
        if (this.socket === socket) {
          this.socket = null;
        }
        reject(err);
      };

      const timeout = setTimeout(() => {
        cleanup();
        socket.disconnect();
        if (this.socket === socket) {
          this.socket = null;
        }
        reject(new Error('Connection timeout'));
      }, 30_000);

      socket.once('connect', onConnect);
      socket.once('connect_error', onConnectError);
    });

    return socket;
  }

  private emitWithAck<T = Record<string, unknown>>(
    socket: Socket,
    event: string,
    payload: unknown,
    timeoutMs = 8000,
  ): Promise<RoomAck<T>> {
    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve({
          ok: false,
          error: {
            code: 'TIMEOUT',
            message: 'El servidor tardó demasiado en responder. Comprueba tu conexión.',
          },
        });
      }, timeoutMs);

      socket.emit(event, payload, (response: RoomAck<T>) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(response);
      });
    });
  }

  private pushReaction(payload: RoomReactionPayload): void {
    const current = { ...this.activeReactions() };
    current[payload.playerId] = {
      playerId: payload.playerId,
      reactionId: payload.reactionId,
      timestamp: payload.timestamp,
    };
    this.activeReactions.set(current);

    const existingTimer = this.reactionTimers.get(payload.playerId);
    if (existingTimer) clearTimeout(existingTimer);

    const timer = setTimeout(() => {
      this.reactionTimers.delete(payload.playerId);
      const updated = { ...this.activeReactions() };
      delete updated[payload.playerId];
      this.activeReactions.set(updated);
    }, 2600);

    this.reactionTimers.set(payload.playerId, timer);
  }
}
