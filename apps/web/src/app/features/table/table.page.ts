import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { RANKS_40, SUITS, type Card, type CardRank, type Suit } from '@cardgames/game-engine';
import { IonContent } from '@ionic/angular/standalone';
import { GameSessionService } from '../../core/services/game-session.service';
import { NativeBridgeService } from '../../core/services/native-bridge.service';
import { ThemeService } from '../../core/services/theme.service';
import { SpanishCardComponent } from '../../shared/components/spanish-card/spanish-card.component';
import { SuitIconComponent } from '../../shared/components/suit-icon/suit-icon.component';

@Component({
  selector: 'app-table-page',
  standalone: true,
  imports: [IonContent, SpanishCardComponent, SuitIconComponent],
  template: `
    <ion-content [fullscreen]="true">
      <div
        class="min-h-full text-white flex flex-col justify-between transition-colors duration-300"
        [class]="themeService.isPirate() ? 'pirate-surface' : 'felt-surface'"
      >
        @if (!session.gameView()) {
          <div class="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
            <p class="text-emerald-100/80 text-sm">Cargando mesa de juego...</p>
            <button
              type="button"
              (click)="exitTable()"
              class="px-4 py-2 rounded-xl bg-white/10 border border-white/15 text-xs font-semibold"
            >
              Volver al inicio
            </button>
          </div>
        } @else {
          @let view = session.gameView()!;
          @let cView = session.cinquilloView();
          @let mView = session.mentirosoView();
          @let room = session.roomState();

          <!-- TOP BAR -->
          <header
            class="sticky top-0 z-30 px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 bg-black/45 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-2"
          >
            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="exitTable()"
                class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold transition"
              >
                Salir
              </button>
              <span
                class="text-xs font-mono font-bold px-2 py-0.5 rounded bg-black/40 border border-white/10 text-gold-400"
              >
                {{ session.mode() === 'local' ? 'OFFLINE' : room?.roomCode }}
              </span>
              @if (cView) {
                <span
                  class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/25"
                >
                  {{ cView.config.allowVoluntaryPass ? 'Cabrón' : 'Clásico' }}
                </span>
              } @else if (mView) {
                <span
                  class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/30"
                >
                  Mentiroso
                </span>
              }
            </div>

            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="themeService.toggleTheme()"
                class="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-semibold transition flex items-center gap-1"
                [title]="
                  themeService.isPirate() ? 'Cambiar a baraja Clásica' : 'Cambiar a baraja Pirata'
                "
              >
                <span>{{ themeService.isPirate() ? '🏴‍☠️' : '🃏' }}</span>
                <span class="hidden sm:inline">{{
                  themeService.isPirate() ? 'Pirata' : 'Clásica'
                }}</span>
              </button>
              @if (secondsLeft() !== null && !view.isGameOver) {
                <span
                  class="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border"
                  [class]="
                    secondsLeft()! <= 7
                      ? 'bg-red-500/30 border-red-400 text-red-100 animate-pulse'
                      : 'bg-black/40 border-white/20 text-white'
                  "
                >
                  ⏱ {{ secondsLeft() }}s
                </span>
              }
              <span class="text-xs text-emerald-200/75">Turno {{ view.turnNumber }}</span>
            </div>
          </header>

          <!-- RIVALS STRIP -->
          <section class="px-3 pt-2.5 flex items-center justify-center gap-2 sm:gap-4 flex-wrap">
            @for (rival of rivals(); track rival.id) {
              @let seat = getSeat(rival.id);
              @let reaction = session.activeReactions()[rival.id];
              <div
                class="relative rounded-xl px-3 py-1.5 border transition-all flex items-center gap-2 min-w-[115px]"
                [class]="
                  rival.isCurrentTurn
                    ? 'bg-gold-400/20 border-gold-400 shadow-lg scale-[1.03]'
                    : 'bg-black/30 border-white/10'
                "
              >
                @if (reaction) {
                  <div
                    class="absolute -bottom-7 left-1/2 -translate-x-1/2 z-20 px-2.5 py-0.5 rounded-full bg-white text-felt-950 font-bold text-xs shadow-lg whitespace-nowrap"
                  >
                    {{ reaction.reactionId }}
                  </div>
                }

                <div
                  class="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-xs font-bold"
                >
                  {{
                    seat?.isBotControlled || rival.isBot
                      ? '🤖'
                      : rival.name.slice(0, 2).toUpperCase()
                  }}
                </div>
                <div class="leading-tight">
                  <div class="text-xs font-bold truncate max-w-[80px]">{{ rival.name }}</div>
                  <div class="text-[11px] text-emerald-200/80 flex items-center gap-1">
                    <span>{{ rival.cardCount }} cartas</span>
                    @if (seat?.connectionState === 'DISCONNECTED') {
                      <span class="text-amber-300" title="Desconectado">⚠</span>
                    }
                  </div>
                </div>
              </div>
            }
          </section>

          <!-- CENTER BOARD -->
          <main class="flex-1 px-3 py-3 flex flex-col justify-center max-w-4xl w-full mx-auto">
            @if (cView) {
              <!-- CINQUILLO BOARD: 4 SUIT LANES -->
              <div
                class="rounded-3xl bg-black/20 border border-white/10 p-3 sm:p-4 space-y-2.5 shadow-inner"
              >
                @for (suit of suits; track suit) {
                  <div class="flex items-center gap-2.5 min-h-[72px] sm:min-h-[84px]">
                    <!-- Suit Label -->
                    <div
                      class="w-12 sm:w-16 shrink-0 flex flex-col items-center justify-center text-center"
                    >
                      <app-suit-icon [suit]="suit" sizeClass="w-6 h-6 sm:w-7 sm:h-7" />
                      <span
                        class="text-[10px] font-semibold uppercase tracking-wider text-emerald-200/80 mt-0.5"
                      >
                        {{ suitLabel(suit) }}
                      </span>
                    </div>

                    <!-- Cards in lane (10 fixed rank slots so 5 stays centered and gaps are visible) -->
                    <div class="flex-1 flex items-center overflow-x-auto no-scrollbar py-1">
                      <div class="flex items-center gap-1 sm:gap-1.5">
                        @for (rank of ranks; track rank) {
                          @let placedCard = getCardInLane(suit, rank);
                          @let blocked = isSlotBlocked(suit, rank);
                          @if (placedCard) {
                            <div class="animate-card-pop">
                              <app-spanish-card [card]="placedCard" size="xs" />
                            </div>
                          } @else {
                            <div
                              class="w-11 h-16 rounded-xl border border-dashed flex flex-col items-center justify-center text-[11px] font-bold shrink-0"
                              [class]="
                                blocked
                                  ? 'border-red-400/25 bg-red-950/25 text-red-300/40'
                                  : rank === 5
                                    ? 'border-gold-400/45 text-gold-400/60 bg-gold-400/5'
                                    : 'border-white/10 text-white/15'
                              "
                              [title]="blocked ? 'Bloqueada (intermedia)' : ''"
                            >
                              <span>{{ rank }}</span>
                              @if (blocked) {
                                <span class="text-[9px] leading-none mt-0.5">✕</span>
                              }
                            </div>
                          }
                        }
                      </div>
                    </div>
                  </div>
                }
              </div>
            } @else if (mView) {
              <!-- MENTIROSO BOARD: FACE-DOWN PILE + CLAIMS + CHALLENGE REVEAL -->
              <div
                class="rounded-3xl bg-black/25 border border-white/15 p-4 sm:p-6 flex flex-col items-center justify-center text-center space-y-4 shadow-inner min-h-[260px]"
              >
                <!-- Round Claim Pill -->
                <div class="flex flex-wrap items-center justify-center gap-2">
                  @if (mView.currentClaimRank !== null) {
                    <span
                      class="px-3.5 py-1 rounded-full bg-gold-400 text-felt-950 font-extrabold text-xs sm:text-sm shadow"
                    >
                      Ronda de: {{ rankLabel(mView.currentClaimRank) }}
                    </span>
                  } @else {
                    <span
                      class="px-3.5 py-1 rounded-full bg-white/10 border border-white/15 text-emerald-100 font-semibold text-xs sm:text-sm"
                    >
                      Mesa limpia — el jugador en turno elige número
                    </span>
                  }
                  @if (mView.discardedRanks.length > 0) {
                    <span
                      class="px-2.5 py-1 rounded-full bg-black/40 border border-white/15 text-[11px] font-semibold text-emerald-200/90"
                    >
                      Fuera (×4): {{ mView.discardedRanks.join(', ') }}
                    </span>
                  }
                </div>

                <!-- Face-down central pile -->
                <div class="flex items-center justify-center gap-4 py-1">
                  @if (mView.pileCount > 0) {
                    <div class="relative flex items-center justify-center">
                      @if (mView.pileCount > 2) {
                        <div class="absolute -rotate-6 -translate-x-2 opacity-80">
                          <app-spanish-card [faceDown]="true" size="sm" />
                        </div>
                      }
                      @if (mView.pileCount > 1) {
                        <div class="absolute rotate-6 translate-x-2 opacity-90">
                          <app-spanish-card [faceDown]="true" size="sm" />
                        </div>
                      }
                      <div class="relative animate-card-pop">
                        <app-spanish-card [faceDown]="true" size="sm" />
                      </div>
                    </div>
                    <div class="text-left space-y-1">
                      <div class="text-2xl font-extrabold text-gold-400">
                        {{ mView.pileCount }}
                        <span class="text-sm font-semibold text-white/80">
                          {{ mView.pileCount === 1 ? 'carta' : 'cartas' }}
                        </span>
                      </div>
                      @if (mView.lastPlay) {
                        <p class="text-xs sm:text-sm text-emerald-100/90 max-w-[240px]">
                          <strong>{{ playerName(mView.lastPlay.playerId) }}</strong> echó
                          <strong>{{ mView.lastPlay.count }}</strong>
                          {{ mView.lastPlay.count === 1 ? 'carta' : 'cartas' }} diciendo
                          <strong>{{ rankLabel(mView.lastPlay.declaredRank) }}</strong>.
                        </p>
                      }
                    </div>
                  } @else {
                    <div
                      class="w-16 h-24 rounded-2xl border-2 border-dashed border-white/20 flex items-center justify-center text-xs text-white/35 font-semibold"
                    >
                      Montón
                    </div>
                  }
                </div>

                <!-- Pending Winner Challenge Alert -->
                @if (mView.pendingWinnerId) {
                  <div
                    class="w-full max-w-md rounded-2xl bg-amber-500/20 border border-amber-400/60 px-4 py-2.5 text-xs sm:text-sm text-amber-100 font-semibold"
                  >
                    ⚡ ¡<strong>{{ playerName(mView.pendingWinnerId) }}</strong> se ha quedado sin
                    cartas! ¿Dice la verdad o es mentiroso?
                  </div>
                }

                <!-- Last Challenge Reveal -->
                @if (mView.lastResolution) {
                  @let res = mView.lastResolution;
                  <div
                    class="w-full max-w-lg rounded-2xl border p-3.5 space-y-2.5 animate-card-pop"
                    [class]="
                      res.wasLie
                        ? 'bg-red-950/50 border-red-400/50'
                        : 'bg-emerald-950/60 border-emerald-400/50'
                    "
                  >
                    <div class="text-xs sm:text-sm font-bold">
                      @if (res.wasLie) {
                        🔥 ¡MENTIRA! <strong>{{ playerName(res.accuserId) }}</strong> cazó a
                        <strong>{{ playerName(res.accusedId) }}</strong> (declaró
                        {{ rankLabel(res.declaredRank) }}).
                        <span class="text-amber-300"
                          >{{ playerName(res.loserId) }} se lleva {{ res.pileCount }}
                          {{ res.pileCount === 1 ? 'carta' : 'cartas' }}.</span
                        >
                      } @else {
                        ✅ ¡ERA VERDAD! <strong>{{ playerName(res.accusedId) }}</strong> dijo la
                        verdad ({{ rankLabel(res.declaredRank) }}).
                        <span class="text-amber-300"
                          >{{ playerName(res.loserId) }} se lleva {{ res.pileCount }}
                          {{ res.pileCount === 1 ? 'carta' : 'cartas' }}.</span
                        >
                      }
                    </div>
                    <div class="flex items-center justify-center gap-1.5 flex-wrap">
                      @for (card of res.revealedCards; track card.id) {
                        <app-spanish-card [card]="card" size="xs" />
                      }
                    </div>
                  </div>
                }
              </div>
            }
          </main>

          <!-- BOTTOM PLAYER DOCK -->
          <footer
            class="bg-black/40 border-t border-white/10 px-3 pt-2.5 pb-4 safe-bottom space-y-2.5"
          >
            <!-- Turn Banner & Controls -->
            <div class="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span
                  class="text-xs sm:text-sm font-bold px-3 py-1 rounded-full"
                  [class]="
                    session.isMyTurn()
                      ? 'bg-gold-400 text-felt-950'
                      : 'bg-white/10 text-emerald-100'
                  "
                >
                  {{ turnBannerText() }}
                </span>

                @if (myReaction()) {
                  <span class="px-2 py-0.5 rounded-full bg-white text-felt-950 text-xs font-bold">
                    {{ myReaction()!.reactionId }}
                  </span>
                }
              </div>

              <div class="flex items-center gap-2 flex-wrap">
                <!-- Quick Reactions Toggle -->
                <button
                  type="button"
                  (click)="showReactions.set(!showReactions())"
                  class="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition"
                >
                  😊 Reacción
                </button>

                @if (cView) {
                  <!-- Cinquillo Pass Button -->
                  <button
                    type="button"
                    [disabled]="!session.isMyTurn() || !session.canPass()"
                    (click)="passTurn()"
                    class="px-4 py-1.5 rounded-xl font-bold text-xs transition"
                    [class]="
                      session.isMyTurn() && session.canPass()
                        ? 'bg-amber-500 hover:bg-amber-400 text-felt-950 shadow'
                        : 'bg-white/10 text-white/40 cursor-not-allowed'
                    "
                  >
                    {{
                      session.isMyTurn() && session.canPass() && session.playableCardIds().size > 0
                        ? 'Pasar (Cabrón)'
                        : 'Pasar'
                    }}
                  </button>
                } @else if (mView) {
                  <!-- Mentiroso Actions -->
                  @if (mView.canCallLiar) {
                    <button
                      type="button"
                      (click)="callLiar()"
                      class="px-4 py-1.5 rounded-xl bg-red-500 hover:bg-red-400 active:scale-95 text-white font-extrabold text-xs shadow-lg transition"
                    >
                      🚨 ¡Mentiroso!
                    </button>
                  }

                  @if (mView.canAcceptWin) {
                    <button
                      type="button"
                      (click)="acceptWin()"
                      class="px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-felt-950 font-extrabold text-xs shadow transition"
                    >
                      Creerle
                    </button>
                  } @else if (session.isMyTurn()) {
                    <button
                      type="button"
                      [disabled]="!canSubmitMentirosoPlay()"
                      (click)="submitMentirosoPlay()"
                      class="px-4 py-1.5 rounded-xl font-extrabold text-xs transition"
                      [class]="
                        canSubmitMentirosoPlay()
                          ? 'bg-gold-400 hover:bg-gold-500 text-felt-950 shadow'
                          : 'bg-white/10 text-white/40 cursor-not-allowed'
                      "
                    >
                      Echar {{ selectedCardIds().length || '' }}
                      {{ selectedCardIds().length === 1 ? 'carta' : 'cartas' }}
                      @if (effectiveDeclaredRank()) {
                        ({{ rankLabel(effectiveDeclaredRank()!) }})
                      }
                    </button>
                  }
                }
              </div>
            </div>

            <!-- Mentiroso Rank Declaration Picker (when table is clean & it's my turn) -->
            @if (
              mView &&
              session.isMyTurn() &&
              !mView.pendingWinnerId &&
              mView.currentClaimRank === null
            ) {
              <div
                class="max-w-4xl mx-auto flex items-center justify-center gap-1.5 flex-wrap pt-0.5"
              >
                <span class="text-[11px] font-semibold text-emerald-200/80 mr-1">
                  Declarar como:
                </span>
                @for (rank of ranks; track rank) {
                  @if (!mView.discardedRanks.includes(rank)) {
                    <button
                      type="button"
                      (click)="chosenRank.set(rank)"
                      class="min-w-[30px] px-2 py-1 rounded-lg text-xs font-bold border transition"
                      [class]="
                        effectiveDeclaredRank() === rank
                          ? 'bg-gold-400 text-felt-950 border-gold-400 shadow'
                          : 'bg-white/10 text-white border-white/15 hover:bg-white/20'
                      "
                    >
                      {{ rank }}
                    </button>
                  }
                }
              </div>
            }

            <!-- Reactions Bar -->
            @if (showReactions()) {
              <div class="max-w-4xl mx-auto flex items-center justify-end gap-1.5 flex-wrap">
                @for (r of themeService.theme().reactions; track r.id) {
                  <button
                    type="button"
                    (click)="sendReaction(r.id)"
                    class="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold transition"
                  >
                    {{ r.id }}
                  </button>
                }
              </div>
            }

            <!-- Player Hand -->
            <div
              class="max-w-4xl mx-auto flex items-end justify-start sm:justify-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pt-3 pb-1 px-1"
            >
              @if (cView) {
                @for (card of cView.hand; track card.id) {
                  @let isPlayable = session.isMyTurn() && session.playableCardIds().has(card.id);
                  <app-spanish-card
                    [card]="card"
                    [playable]="isPlayable"
                    [interactive]="isPlayable"
                    [dimmed]="session.isMyTurn() && !isPlayable"
                    size="md"
                    (cardSelected)="playCinquilloCard($event)"
                  />
                }
              } @else if (mView) {
                @for (card of mView.hand; track card.id) {
                  @let isSelected = selectedCardIds().includes(card.id);
                  @let canSelect = session.isMyTurn() && !mView.pendingWinnerId;
                  <app-spanish-card
                    [card]="card"
                    [playable]="isSelected"
                    [interactive]="canSelect"
                    [dimmed]="!canSelect"
                    size="md"
                    (cardSelected)="toggleMentirosoCard($event)"
                  />
                }
              }
            </div>
          </footer>

          <!-- GAME OVER OVERLAY -->
          @if (view.isGameOver && session.result()) {
            @let res = session.result()!;
            <div
              class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <div
                class="w-full max-w-md rounded-3xl bg-felt-900 border-2 border-gold-400 p-6 text-center space-y-5 shadow-2xl"
              >
                <div class="space-y-1">
                  <div class="text-4xl">
                    {{ res.winnerId === session.playerId() ? '🏆' : '🃏' }}
                  </div>
                  <h2 class="text-2xl font-extrabold text-gold-400">
                    {{ res.winnerId === session.playerId() ? '¡Has ganado!' : 'Partida terminada' }}
                  </h2>
                  <p class="text-sm text-emerald-100/80">
                    Ganador: <strong class="text-white">{{ playerName(res.winnerId) }}</strong>
                  </p>
                  @if (res.standings[0] && res.standings[0].cardsRemaining > 0) {
                    <p class="text-xs text-amber-200/85">
                      Mesa cerrada — gana quien menos cartas conserva
                    </p>
                  }
                </div>

                <div class="space-y-2 text-left">
                  @for (row of res.standings; track row.playerId) {
                    <div
                      class="flex items-center justify-between rounded-xl bg-black/30 border border-white/10 px-3.5 py-2"
                    >
                      <div class="flex items-center gap-2.5">
                        <span class="w-6 text-center font-bold text-gold-400"
                          >#{{ row.position }}</span
                        >
                        <span class="text-sm font-semibold">{{ playerName(row.playerId) }}</span>
                      </div>
                      <span class="text-xs text-emerald-200/80">
                        {{
                          row.cardsRemaining === 0 ? 'Sin cartas' : row.cardsRemaining + ' cartas'
                        }}
                      </span>
                    </div>
                  }
                </div>

                <div class="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    (click)="exitTable()"
                    class="py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm transition"
                  >
                    Salir
                  </button>
                  <button
                    type="button"
                    (click)="rematch()"
                    class="py-3 rounded-xl bg-gold-400 hover:bg-gold-500 text-felt-950 font-extrabold text-sm transition"
                  >
                    Revancha
                  </button>
                </div>
              </div>
            </div>
          }
        }
      </div>
    </ion-content>
  `,
})
export class TablePage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly nativeBridge = inject(NativeBridgeService);
  readonly session = inject(GameSessionService);
  readonly themeService = inject(ThemeService);

  private celebratedTurn: number | null = null;

  readonly suits = SUITS;
  readonly ranks = RANKS_40;
  readonly showReactions = signal(false);
  readonly nowMs = signal(Date.now());

  // Mentiroso selection state
  readonly selectedCardIds = signal<string[]>([]);
  readonly chosenRank = signal<CardRank | null>(null);
  private prevClaimRank: CardRank | null = null;

  private tickInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    effect(() => {
      const res = this.session.result();
      if (!res) {
        this.celebratedTurn = null;
        return;
      }
      const myId = this.session.playerId();
      if (myId && res.winnerId === myId && this.celebratedTurn !== res.finishedAtTurn) {
        this.celebratedTurn = res.finishedAtTurn;
        void this.nativeBridge.hapticVictory();
      }
    });

    // Clear Mentiroso card selection whenever turn or hand changes
    effect(() => {
      const mView = this.session.mentirosoView();
      if (!mView) {
        this.selectedCardIds.set([]);
        this.chosenRank.set(null);
        this.prevClaimRank = null;
        return;
      }
      const handIds = new Set(mView.hand.map((c) => c.id));
      const filtered = this.selectedCardIds().filter((id) => handIds.has(id));
      if (filtered.length !== this.selectedCardIds().length) {
        this.selectedCardIds.set(filtered);
      }
      if (mView.currentClaimRank !== null) {
        this.chosenRank.set(mView.currentClaimRank);
      } else if (this.prevClaimRank !== null) {
        // Table was just cleared after a challenge -> reset stale rank from previous round
        this.chosenRank.set(null);
      } else {
        const currentChosen = this.chosenRank();
        if (currentChosen !== null && mView.discardedRanks.includes(currentChosen)) {
          this.chosenRank.set(null);
        }
      }
      this.prevClaimRank = mView.currentClaimRank;
    });
  }

  readonly rivals = computed(() => {
    const view = this.session.gameView();
    if (!view) return [];
    return view.players.filter((p) => p.id !== view.selfId);
  });

  readonly myReaction = computed(() => {
    const id = this.session.playerId();
    if (!id) return null;
    return this.session.activeReactions()[id] ?? null;
  });

  readonly secondsLeft = computed(() => {
    const deadline = this.session.turnDeadlineMs();
    if (!deadline) return null;
    return Math.max(0, Math.ceil((deadline - this.nowMs()) / 1000));
  });

  readonly effectiveDeclaredRank = computed<CardRank | null>(() => {
    const mView = this.session.mentirosoView();
    if (!mView) return null;
    if (mView.currentClaimRank !== null) {
      return mView.currentClaimRank;
    }
    const explicit = this.chosenRank();
    if (explicit !== null && !mView.discardedRanks.includes(explicit)) {
      return explicit;
    }
    const firstSelectedId = this.selectedCardIds()[0];
    if (!firstSelectedId) return null;
    return mView.hand.find((c) => c.id === firstSelectedId)?.rank ?? null;
  });

  readonly canSubmitMentirosoPlay = computed(() => {
    const mView = this.session.mentirosoView();
    if (!mView || !this.session.isMyTurn() || mView.pendingWinnerId) return false;
    return this.selectedCardIds().length >= 1 && this.effectiveDeclaredRank() !== null;
  });

  readonly turnBannerText = computed(() => {
    const view = this.session.gameView();
    if (!view) return '';
    if (view.isGameOver) return 'Partida terminada';

    const cView = this.session.cinquilloView();
    if (cView) {
      if (this.session.isMyTurn()) {
        if (cView.turnNumber === 1) {
          return `¡Tu turno! Saca el 5 de ${this.themeService.suitLabel('oros')}`;
        }
        if (cView.mustPlayDueToDeadlock && this.session.playableCardIds().size > 0) {
          return '¡Tu turno! Bloqueo: debes jugar carta';
        }
        if (!this.session.playableCardIds().size) {
          return 'No tienes carta válida — pasa turno';
        }
        return '¡Tu turno! Elige una carta';
      }
      const active = cView.players.find((p) => p.id === cView.currentPlayerId);
      return `Turno de ${active?.name ?? '...'}`;
    }

    const mView = this.session.mentirosoView();
    if (mView) {
      if (this.session.isMyTurn()) {
        if (mView.pendingWinnerId) {
          return '¿Le crees o gritas ¡Mentiroso!?';
        }
        if (mView.currentClaimRank !== null) {
          return `¡Tu turno! Echa ${this.rankLabel(mView.currentClaimRank)} o acusa`;
        }
        return '¡Tu turno! Selecciona 1–4 cartas y declara valor';
      }
      const active = mView.players.find((p) => p.id === mView.currentPlayerId);
      return `Turno de ${active?.name ?? '...'}`;
    }

    return '';
  });

  ngOnInit(): void {
    this.tickInterval = setInterval(() => this.nowMs.set(Date.now()), 500);

    // If navigated directly to /sala/:code/jugar without an active session, bounce to lobby to reconnect
    const code = this.route.snapshot.paramMap.get('code');
    if (code && this.session.mode() === 'idle') {
      void this.router.navigate(['/sala', code.toUpperCase()]);
    } else if (!code && this.session.mode() === 'idle') {
      void this.router.navigate(['/']);
    }
  }

  ngOnDestroy(): void {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  suitLabel(suit: Suit): string {
    return this.themeService.suitLabel(suit);
  }

  rankLabel(rank: CardRank): string {
    if (rank === 1) return 'As (1)';
    if (this.themeService.isPirate()) {
      if (rank === 10) return 'Cocinero (10)';
      if (rank === 11) return 'Timonel (11)';
      if (rank === 12) return 'Capitán (12)';
    } else {
      if (rank === 10) return 'Sota (10)';
      if (rank === 11) return 'Caballo (11)';
      if (rank === 12) return 'Rey (12)';
    }
    return `${rank}`;
  }

  getCardInLane(suit: Suit, rank: CardRank): Card | null {
    const lane = this.session.cinquilloView()?.board[suit];
    if (!lane) return null;
    return lane.cards.find((c) => c.rank === rank) ?? null;
  }

  isSlotBlocked(suit: Suit, rank: CardRank): boolean {
    const view = this.session.cinquilloView();
    if (!view || !view.config.allowVoluntaryPass) return false;
    const lane = view.board[suit];
    if (lane.low === null || lane.high === null) return false;
    return rank > lane.low && rank < lane.high;
  }

  getSeat(playerId: string) {
    return this.session.roomState()?.seats.find((s) => s.id === playerId) ?? null;
  }

  playerName(playerId: string): string {
    return this.session.gameView()?.players.find((p) => p.id === playerId)?.name ?? playerId;
  }

  playCinquilloCard(card: Card): void {
    void this.session.sendAction({ type: 'PLAY_CARD', cardId: card.id });
  }

  passTurn(): void {
    void this.session.sendAction({ type: 'PASS' });
  }

  toggleMentirosoCard(card: Card): void {
    const mView = this.session.mentirosoView();
    if (!mView || !this.session.isMyTurn() || mView.pendingWinnerId) return;

    const current = this.selectedCardIds();
    if (current.includes(card.id)) {
      this.selectedCardIds.set(current.filter((id) => id !== card.id));
      return;
    }

    if (current.length >= mView.config.maxCardsPerPlay) {
      return;
    }

    this.selectedCardIds.set([...current, card.id]);
    if (mView.currentClaimRank === null && this.chosenRank() === null) {
      this.chosenRank.set(card.rank);
    }
  }

  submitMentirosoPlay(): void {
    const cardIds = this.selectedCardIds();
    const declaredRank = this.effectiveDeclaredRank();
    if (cardIds.length === 0 || declaredRank === null) return;

    this.selectedCardIds.set([]);
    this.chosenRank.set(null);
    void this.session.sendAction({
      type: 'PLAY_CARDS',
      cardIds,
      declaredRank,
    });
  }

  callLiar(): void {
    this.selectedCardIds.set([]);
    void this.session.sendAction({ type: 'CALL_LIAR' });
  }

  acceptWin(): void {
    this.selectedCardIds.set([]);
    void this.session.sendAction({ type: 'ACCEPT_WIN' });
  }

  sendReaction(reactionId: string): void {
    this.showReactions.set(false);
    void this.session.sendReaction(reactionId);
  }

  rematch(): void {
    this.selectedCardIds.set([]);
    this.chosenRank.set(null);
    void this.session.requestRematch();
  }

  exitTable(): void {
    this.session.leaveSession();
    void this.router.navigate(['/']);
  }
}
