import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  RANKS_40,
  SUITS,
  getPochaTrickWinner,
  type Card,
  type CardRank,
  type ChinchonMeld,
  type Suit,
} from '@cardgames/game-engine';
import { IonContent } from '@ionic/angular/standalone';
import { GameSessionService } from '../../core/services/game-session.service';
import { NativeBridgeService } from '../../core/services/native-bridge.service';
import { ThemeService } from '../../core/services/theme.service';
import { RulesModalComponent } from '../../shared/components/rules-modal/rules-modal.component';
import { SeatPanelComponent } from '../../shared/components/seat-panel/seat-panel.component';
import { SpanishCardComponent } from '../../shared/components/spanish-card/spanish-card.component';
import { SuitIconComponent } from '../../shared/components/suit-icon/suit-icon.component';

@Component({
  selector: 'app-table-page',
  standalone: true,
  imports: [
    IonContent,
    RulesModalComponent,
    SeatPanelComponent,
    SpanishCardComponent,
    SuitIconComponent,
  ],
  template: `
    <ion-content [fullscreen]="true">
      <div
        class="h-[100dvh] md:h-auto md:min-h-full overflow-hidden md:overflow-visible text-white flex flex-col justify-between transition-colors duration-300"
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
          @let chView = session.chinchonView();
          @let pView = session.pochaView();
          @let room = session.roomState();

          <!-- TOP BAR -->
          <header
            class="shrink-0 sticky top-0 z-30 px-2.5 sm:px-3 pt-[max(0.5rem,env(safe-area-inset-top))] sm:pt-[max(0.625rem,env(safe-area-inset-top))] pb-2 sm:pb-2.5 bg-black/45 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-2"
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
              } @else if (chView) {
                <span
                  class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-200 border border-sky-400/30"
                >
                  Chinchón · R{{ chView.roundNumber }}
                </span>
              } @else if (pView) {
                <span
                  class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-200 border border-violet-400/30"
                >
                  La Pocha · R{{ pView.roundNumber }}/{{ pView.totalRounds }}
                </span>
              }
            </div>

            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="showRules.set(true)"
                class="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-semibold transition flex items-center gap-1"
                title="Ver reglas del juego"
              >
                <span>📖</span>
                <span class="hidden sm:inline">Reglas</span>
              </button>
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

          <!-- MOBILE COMPACT RIVALS STRIP (< md): single row so hand stays visible -->
          <section
            class="md:hidden shrink-0 px-2 pt-1.5 pb-1 grid gap-1.5"
            [style.grid-template-columns]="'repeat(' + (rivals().length || 1) + ', minmax(0, 1fr))'"
          >
            @for (rival of rivals(); track rival.id) {
              @let seat = getSeat(rival.id);
              @let rivalCh = chView ? getChinchonPlayer(rival.id) : null;
              @let rivalP = pView ? getPochaPlayer(rival.id) : null;
              <app-seat-panel
                class="min-w-0"
                [name]="rival.name"
                [isBot]="!!(seat?.isBotControlled || rival.isBot)"
                [cardCount]="rival.cardCount"
                [score]="rivalCh ? rivalCh.score : rivalP ? rivalP.score : null"
                [badge]="rivalP ? pochaPlayerBadge(rival.id) : null"
                [eliminated]="!!rivalCh?.eliminated"
                [isCurrentTurn]="rival.isCurrentTurn"
                [disconnected]="seat?.connectionState === 'DISCONNECTED'"
                [reaction]="getReaction(rival.id)"
                orientation="top"
                [compact]="true"
              />
            }
          </section>

          <!-- DESKTOP / TABLET TOP SEAT (md+) -->
          @if (tableSeats().top; as topRival) {
            @let topSeat = getSeat(topRival.id);
            @let topCh = chView ? getChinchonPlayer(topRival.id) : null;
            @let topP = pView ? getPochaPlayer(topRival.id) : null;
            <div class="hidden md:flex justify-center pt-2.5 px-4">
              <app-seat-panel
                [name]="topRival.name"
                [isBot]="!!(topSeat?.isBotControlled || topRival.isBot)"
                [cardCount]="topRival.cardCount"
                [score]="topCh ? topCh.score : topP ? topP.score : null"
                [badge]="topP ? pochaPlayerBadge(topRival.id) : null"
                [eliminated]="!!topCh?.eliminated"
                [isCurrentTurn]="topRival.isCurrentTurn"
                [disconnected]="topSeat?.connectionState === 'DISCONNECTED'"
                [reaction]="getReaction(topRival.id)"
                orientation="top"
              />
            </div>
          }

          <!-- MIDDLE TABLE ROW: LEFT SEAT + CENTER FELT BOARD + RIGHT SEAT -->
          <div
            class="flex-1 min-h-0 flex items-stretch md:items-center justify-center gap-3 lg:gap-5 px-2 sm:px-4 py-1.5 md:py-2 overflow-y-auto md:overflow-visible"
          >
            <!-- LEFT SEAT (md+) -->
            @if (tableSeats().left; as leftRival) {
              @let leftSeat = getSeat(leftRival.id);
              @let leftCh = chView ? getChinchonPlayer(leftRival.id) : null;
              @let leftP = pView ? getPochaPlayer(leftRival.id) : null;
              <aside class="hidden md:flex shrink-0 items-center justify-center">
                <app-seat-panel
                  [name]="leftRival.name"
                  [isBot]="!!(leftSeat?.isBotControlled || leftRival.isBot)"
                  [cardCount]="leftRival.cardCount"
                  [score]="leftCh ? leftCh.score : leftP ? leftP.score : null"
                  [badge]="leftP ? pochaPlayerBadge(leftRival.id) : null"
                  [eliminated]="!!leftCh?.eliminated"
                  [isCurrentTurn]="leftRival.isCurrentTurn"
                  [disconnected]="leftSeat?.connectionState === 'DISCONNECTED'"
                  [reaction]="getReaction(leftRival.id)"
                  orientation="left"
                />
              </aside>
            }

            <!-- CENTER BOARD -->
            <main class="flex-1 min-w-0 flex flex-col justify-center max-w-4xl w-full my-auto">
              @if (cView) {
                <!-- CINQUILLO BOARD: TURN BANNER + 4 SUIT LANES -->
                <div
                  class="rounded-2xl sm:rounded-3xl bg-black/20 border border-white/10 p-2 sm:p-4 space-y-1.5 sm:space-y-2.5 shadow-inner"
                >
                  <!-- Top row: Turn Banner (centered) -->
                  <div class="w-full flex items-center justify-center gap-2 pb-0.5 sm:pb-1">
                    <span
                      class="text-xs sm:text-sm font-bold px-3 py-1 rounded-full text-center"
                      [class]="turnBannerClass()"
                    >
                      {{ turnBannerText() }}
                    </span>
                  </div>

                  @for (suit of suits; track suit) {
                    <div class="flex items-center gap-2 sm:gap-2.5 min-h-[66px] sm:min-h-[84px]">
                      <!-- Suit Label -->
                      <div
                        class="w-11 sm:w-16 shrink-0 flex flex-col items-center justify-center text-center"
                      >
                        <app-suit-icon [suit]="suit" sizeClass="w-5 h-5 sm:w-7 sm:h-7" />
                        <span
                          class="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-emerald-200/80 mt-0.5"
                        >
                          {{ suitLabel(suit) }}
                        </span>
                      </div>

                      <!-- Cards in lane (10 fixed rank slots so 5 stays centered and gaps are visible) -->
                      <div
                        class="flex-1 flex items-center overflow-x-auto no-scrollbar py-0.5 sm:py-1"
                      >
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
                <!-- MENTIROSO BOARD: TURN BANNER + FACE-DOWN PILE + CLAIMS + CHALLENGE REVEAL -->
                <div
                  class="rounded-2xl sm:rounded-3xl bg-black/25 border border-white/15 p-3 sm:p-6 flex flex-col text-center space-y-2.5 sm:space-y-4 shadow-inner sm:min-h-[260px]"
                >
                  <!-- Top row: Turn Banner (centered) -->
                  <div class="w-full flex items-center justify-center gap-2">
                    <span
                      class="text-xs sm:text-sm font-bold px-3 py-1 rounded-full text-center"
                      [class]="turnBannerClass()"
                    >
                      {{ turnBannerText() }}
                    </span>
                  </div>

                  <div
                    class="flex-1 flex flex-col items-center justify-center space-y-2.5 sm:space-y-4 w-full"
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
                        ⚡ ¡<strong>{{ playerName(mView.pendingWinnerId) }}</strong> se ha quedado
                        sin cartas! ¿Dice la verdad o es mentiroso?
                      </div>
                    }

                    <!-- Last Challenge Reveal -->
                    @if (mView.lastResolution) {
                      @let res = mView.lastResolution;
                      <div
                        class="w-full max-w-lg rounded-2xl border p-2.5 sm:p-3.5 space-y-1.5 sm:space-y-2.5 animate-card-pop"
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
                </div>
              } @else if (chView) {
                <!-- CHINCHÓN BOARD: TURN BANNER + DRAW DECK + DISCARD PILE / ROUND SUMMARY -->
                <div
                  class="rounded-2xl sm:rounded-3xl bg-black/25 border border-white/15 p-3 sm:p-6 flex flex-col text-center space-y-2.5 sm:space-y-4 shadow-inner sm:min-h-[260px]"
                >
                  @if (chView.phase !== 'ROUND_END') {
                    <!-- Top row: Turn Banner (centered) -->
                    <div class="w-full flex items-center justify-center gap-2">
                      <span
                        class="text-xs sm:text-sm font-bold px-3 py-1 rounded-full text-center"
                        [class]="turnBannerClass()"
                      >
                        {{ turnBannerText() }}
                      </span>
                    </div>
                  }

                  <div class="flex-1 flex flex-col items-center justify-center w-full">
                    @if (chView.phase === 'ROUND_END' && chView.lastRoundSummary) {
                      @let summary = chView.lastRoundSummary;
                      <div class="w-full max-w-2xl space-y-3 animate-card-pop">
                        <div class="space-y-1">
                          <span
                            class="px-3 py-1 rounded-full bg-gold-400 text-felt-950 text-xs font-extrabold uppercase"
                          >
                            Fin de Ronda {{ summary.roundNumber }}
                          </span>
                          <p class="text-sm text-emerald-100/90">
                            @if (summary.closedByDeckLimit) {
                              Mazo agotado tras varios ciclos — puntuación automática de la ronda
                            } @else {
                              <strong>{{ playerName(summary.closerId) }}</strong> cerró la ronda
                              @if (summary.wasChinchon) {
                                <strong class="text-gold-400">¡con CHINCHÓN!</strong>
                              }
                            }
                          </p>
                        </div>

                        <div class="space-y-2 text-left">
                          @for (row of summary.scores; track row.playerId) {
                            <div
                              class="rounded-2xl bg-black/35 border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div class="space-y-1">
                                <div class="flex items-center gap-2">
                                  <span class="font-bold text-sm">{{
                                    playerName(row.playerId)
                                  }}</span>
                                  <span
                                    class="text-xs font-extrabold px-2 py-0.5 rounded-full"
                                    [class]="
                                      row.roundDelta < 0
                                        ? 'bg-emerald-500/25 text-emerald-200'
                                        : 'bg-amber-500/20 text-amber-200'
                                    "
                                  >
                                    {{ row.roundDelta > 0 ? '+' + row.roundDelta : row.roundDelta }}
                                    pts
                                  </span>
                                  <span class="text-xs text-white/75">
                                    Total: <strong>{{ row.totalScore }}</strong> /
                                    {{ chView.config.targetScore }}
                                  </span>
                                  @if (row.eliminated) {
                                    <span
                                      class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-red-500/30 text-red-200"
                                    >
                                      Eliminado
                                    </span>
                                  }
                                </div>
                                <!-- Grouped melds (ligas) + unmatched cards -->
                                <div class="flex flex-wrap items-center gap-2 pt-1">
                                  @for (meld of row.evaluation.melds; track $index) {
                                    <div
                                      class="rounded-xl bg-emerald-950/55 border border-emerald-400/50 px-2 py-1.5 space-y-1"
                                    >
                                      <div
                                        class="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300"
                                      >
                                        {{ meldLabel(meld, row.evaluation.isChinchon) }}
                                      </div>
                                      <div class="flex items-center gap-1">
                                        @for (c of meld.cards; track c.id) {
                                          <app-spanish-card [card]="c" size="xs" />
                                        }
                                      </div>
                                    </div>
                                  }

                                  @if (row.evaluation.unmatched.length > 0) {
                                    <div
                                      class="rounded-xl bg-black/35 border border-amber-400/30 px-2 py-1.5 space-y-1"
                                    >
                                      <div
                                        class="text-[10px] font-bold uppercase tracking-wider text-amber-200/85"
                                      >
                                        Sueltas · {{ row.evaluation.deadwoodPoints }} pts
                                      </div>
                                      <div class="flex items-center gap-1 flex-wrap">
                                        @for (c of row.evaluation.unmatched; track c.id) {
                                          <app-spanish-card [card]="c" size="xs" />
                                        }
                                      </div>
                                    </div>
                                  }
                                </div>
                              </div>
                            </div>
                          }
                        </div>

                        @if (!chView.isGameOver && !isMeEliminatedInChinchon()) {
                          <button
                            type="button"
                            (click)="nextChinchonRound()"
                            class="px-6 py-3 rounded-xl bg-gold-400 hover:bg-gold-500 text-felt-950 font-extrabold text-sm shadow-lg transition"
                          >
                            Siguiente ronda →
                          </button>
                        }
                      </div>
                    } @else {
                      <!-- Draw Pile & Discard Pile -->
                      @let canDrawNow = session.isMyTurn() && chView.phase === 'DRAW';
                      <div class="flex items-center justify-center gap-6 sm:gap-10 py-2">
                        <!-- Mazo de robo -->
                        <button
                          type="button"
                          [disabled]="!canDrawNow"
                          (click)="drawFromDeck()"
                          class="flex flex-col items-center gap-1.5 group transition"
                          [class]="
                            canDrawNow ? 'cursor-pointer hover:-translate-y-1' : 'cursor-default'
                          "
                        >
                          <div
                            class="rounded-xl transition"
                            [class]="canDrawNow ? 'ring-2 ring-gold-400 shadow-card-playable' : ''"
                          >
                            <app-spanish-card [faceDown]="true" size="md" />
                          </div>
                          <span class="text-xs font-bold text-emerald-100/90">
                            Mazo ({{ chView.drawPileCount }})
                          </span>
                        </button>

                        <!-- Montón de descartes -->
                        <div
                          class="flex flex-col items-center gap-1.5 group transition"
                          [class]="
                            canDrawNow && chView.topDiscard ? 'cursor-pointer' : 'cursor-default'
                          "
                        >
                          @if (chView.topDiscard) {
                            <div class="animate-card-pop">
                              <app-spanish-card
                                [card]="chView.topDiscard"
                                [playable]="canDrawNow"
                                [interactive]="canDrawNow"
                                size="md"
                                (cardSelected)="drawFromDiscard()"
                              />
                            </div>
                          } @else {
                            <div
                              class="w-[68px] h-[102px] sm:w-[78px] sm:h-[116px] rounded-xl border-2 border-dashed border-white/20 flex items-center justify-center text-xs text-white/35"
                            >
                              Vacío
                            </div>
                          }
                          <span class="text-xs font-bold text-emerald-100/90">Descartes</span>
                        </div>
                      </div>
                    }
                  </div>
                </div>
              } @else if (pView) {
                <!-- LA POCHA BOARD -->
                <div
                  class="rounded-2xl sm:rounded-3xl bg-black/25 border border-white/10 p-3 sm:p-5 shadow-inner flex flex-col items-center justify-between gap-2.5 sm:gap-4 sm:min-h-[300px]"
                >
                  <!-- Top row: Turn Banner + Trump / Round Meta -->
                  <div class="w-full flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2 text-xs text-emerald-100/90">
                      <span
                        class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 border border-gold-400/35 font-bold text-gold-300"
                      >
                        <app-suit-icon [suit]="pView.trumpSuit" sizeClass="w-4 h-4" />
                        <span>Triunfo: {{ suitLabel(pView.trumpSuit) }}</span>
                      </span>
                      <span
                        class="hidden sm:inline-block px-2.5 py-1 rounded-full bg-black/30 border border-white/10 font-semibold"
                      >
                        {{ pView.handSize }} {{ pView.handSize === 1 ? 'carta' : 'cartas' }} ·
                        Apuestas {{ pView.totalBidsPlaced }}/{{ pView.handSize }}
                      </span>
                    </div>

                    <span
                      class="text-xs sm:text-sm font-bold px-3 py-1 rounded-full text-center"
                      [class]="turnBannerClass()"
                    >
                      {{ turnBannerText() }}
                    </span>
                  </div>

                  <!-- Center Content by Phase -->
                  <div
                    class="w-full flex-1 flex flex-col items-center justify-center gap-2.5 sm:gap-4"
                  >
                    @if (pView.phase === 'ROUND_END' && pView.lastRoundSummary) {
                      @let summary = pView.lastRoundSummary;
                      <div class="w-full max-w-lg space-y-3 text-center">
                        <div class="space-y-0.5">
                          <h3 class="text-base sm:text-lg font-extrabold text-gold-400">
                            Resumen de Ronda {{ summary.roundNumber }} ({{ summary.handSize }}
                            {{ summary.handSize === 1 ? 'baza' : 'bazas' }})
                          </h3>
                          <p class="text-xs text-emerald-100/80">
                            Acertar: +10 + 5 por baza · Fallar: -5 por cada baza de diferencia
                          </p>
                        </div>

                        <div class="space-y-1.5 text-left">
                          @for (row of summary.scores; track row.playerId) {
                            <div
                              class="rounded-xl px-3 py-2 border flex items-center justify-between gap-2"
                              [class]="
                                row.hit
                                  ? 'bg-emerald-900/35 border-emerald-400/40'
                                  : 'bg-red-950/35 border-red-400/30'
                              "
                            >
                              <div class="min-w-0">
                                <div class="text-xs sm:text-sm font-bold truncate">
                                  {{ playerName(row.playerId) }}
                                </div>
                                <div class="text-[11px] text-emerald-100/75">
                                  Pidió <strong>{{ row.bid }}</strong> · Hizo
                                  <strong>{{ row.tricksWon }}</strong>
                                </div>
                              </div>
                              <div class="flex items-center gap-3 shrink-0">
                                <span
                                  class="text-xs font-extrabold px-2 py-0.5 rounded-full"
                                  [class]="
                                    row.hit
                                      ? 'bg-emerald-500/25 text-emerald-200'
                                      : 'bg-red-500/25 text-red-200'
                                  "
                                >
                                  {{ row.roundDelta >= 0 ? '+' + row.roundDelta : row.roundDelta }}
                                </span>
                                <span
                                  class="text-sm font-extrabold text-white min-w-[54px] text-right"
                                >
                                  {{ row.totalScore }} pts
                                </span>
                              </div>
                            </div>
                          }
                        </div>

                        @if (!pView.isGameOver) {
                          <button
                            type="button"
                            (click)="nextPochaRound()"
                            class="px-6 py-3 rounded-xl bg-gold-400 hover:bg-gold-500 text-felt-950 font-extrabold text-sm shadow-lg transition"
                          >
                            Siguiente ronda →
                          </button>
                        }
                      </div>
                    } @else if (pView.phase === 'BIDDING') {
                      <!-- BIDDING PHASE -->
                      <div class="w-full flex flex-col items-center gap-4">
                        <div class="flex items-center justify-center gap-5 flex-wrap">
                          <!-- Trump card (pinta) -->
                          <div class="flex flex-col items-center gap-1">
                            <span
                              class="text-[10px] font-bold uppercase tracking-wider text-gold-300"
                            >
                              Pinta (Triunfo)
                            </span>
                            <app-spanish-card [card]="pView.trumpCard" size="sm" />
                          </div>

                          <!-- Current bids list -->
                          <div class="grid grid-cols-2 gap-2 min-w-[210px]">
                            @for (p of pView.players; track p.id) {
                              <div
                                class="rounded-xl px-3 py-1.5 border text-xs flex items-center justify-between gap-2"
                                [class]="
                                  p.isCurrentTurn
                                    ? 'bg-gold-400/20 border-gold-400'
                                    : 'bg-black/30 border-white/10'
                                "
                              >
                                <span class="truncate font-semibold max-w-[90px]">
                                  {{ p.name }}
                                  @if (p.isDealer) {
                                    <span class="text-[10px] text-amber-300">(P)</span>
                                  }
                                </span>
                                <span class="font-extrabold text-gold-300">
                                  {{ p.bid !== null ? p.bid : '…' }}
                                </span>
                              </div>
                            }
                          </div>
                        </div>

                        @if (session.isMyTurn()) {
                          <div class="space-y-2 text-center">
                            <p class="text-xs font-semibold text-emerald-100/90">
                              Elige cuántas bazas vas a ganar esta ronda:
                              @if (pView.forbiddenBid !== null) {
                                <span class="text-amber-300 font-bold">
                                  (Eres postre: no puedes pedir {{ pView.forbiddenBid }})
                                </span>
                              }
                            </p>
                            <div class="flex items-center justify-center gap-2 flex-wrap">
                              @for (bid of pochaBidOptions(); track bid) {
                                @let isForbidden = pView.forbiddenBid === bid;
                                <button
                                  type="button"
                                  [disabled]="isForbidden"
                                  (click)="placePochaBid(bid)"
                                  class="min-w-[44px] h-11 px-3 rounded-xl font-extrabold text-sm border transition"
                                  [class]="
                                    isForbidden
                                      ? 'bg-red-950/40 border-red-400/35 text-red-300/60 line-through cursor-not-allowed'
                                      : 'bg-gold-400 hover:bg-gold-500 active:scale-95 text-felt-950 border-gold-300 shadow-lg'
                                  "
                                  [title]="
                                    isForbidden
                                      ? 'Prohibido por la regla del postre'
                                      : 'Pedir ' + bid + ' bazas'
                                  "
                                >
                                  {{ bid }}
                                </button>
                              }
                            </div>
                          </div>
                        }
                      </div>
                    } @else {
                      <!-- PLAYING PHASE: TRUMP + CURRENT TRICK (OR LAST COMPLETED TRICK) -->
                      <div
                        class="w-full flex flex-col sm:flex-row items-center justify-center gap-5"
                      >
                        <!-- Trump card on side -->
                        <div class="flex flex-col items-center gap-1 shrink-0">
                          <span
                            class="text-[10px] font-bold uppercase tracking-wider text-gold-300"
                          >
                            Triunfo
                          </span>
                          <app-spanish-card [card]="pView.trumpCard" size="sm" />
                          <span class="text-[10px] text-emerald-200/80">
                            Baza {{ pView.trickNumber }}/{{ pView.handSize }}
                          </span>
                        </div>

                        <!-- Trick Area -->
                        <div class="flex-1 flex flex-col items-center justify-center gap-2">
                          @if (pView.currentTrick.length > 0) {
                            <div class="flex items-center justify-center gap-3 flex-wrap">
                              @for (entry of pView.currentTrick; track entry.playerId) {
                                @let isWinning = pochaCurrentTrickWinnerId() === entry.playerId;
                                <div class="flex flex-col items-center gap-1 animate-card-pop">
                                  <div
                                    class="rounded-xl transition"
                                    [class]="
                                      isWinning ? 'ring-2 ring-gold-400 shadow-card-playable' : ''
                                    "
                                  >
                                    <app-spanish-card [card]="entry.card" size="md" />
                                  </div>
                                  <span
                                    class="text-[11px] font-bold px-2 py-0.5 rounded-full"
                                    [class]="
                                      isWinning
                                        ? 'bg-gold-400/25 text-gold-300'
                                        : 'bg-black/35 text-emerald-100/85'
                                    "
                                  >
                                    {{ playerName(entry.playerId) }}
                                  </span>
                                </div>
                              }
                            </div>
                          } @else if (pView.lastCompletedTrick) {
                            @let lastTrick = pView.lastCompletedTrick;
                            <div class="flex flex-col items-center gap-2 opacity-90">
                              <span
                                class="text-xs font-bold px-3 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/35"
                              >
                                Baza {{ lastTrick.trickNumber }} ganada por
                                {{ playerName(lastTrick.winnerId) }}
                              </span>
                              <div class="flex items-center justify-center gap-2.5 flex-wrap">
                                @for (entry of lastTrick.cards; track entry.playerId) {
                                  <div class="flex flex-col items-center gap-1">
                                    <div
                                      class="rounded-xl"
                                      [class]="
                                        entry.playerId === lastTrick.winnerId
                                          ? 'ring-2 ring-gold-400'
                                          : 'opacity-70'
                                      "
                                    >
                                      <app-spanish-card [card]="entry.card" size="sm" />
                                    </div>
                                    <span class="text-[10px] text-emerald-100/75">
                                      {{ playerName(entry.playerId) }}
                                    </span>
                                  </div>
                                }
                              </div>
                            </div>
                          } @else {
                            <div
                              class="px-5 py-6 rounded-2xl border-2 border-dashed border-white/15 text-xs text-emerald-100/75 text-center"
                            >
                              Baza {{ pView.trickNumber }}: sale
                              <strong class="text-white">{{
                                playerName(pView.currentPlayerId)
                              }}</strong>
                            </div>
                          }
                        </div>
                      </div>
                    }
                  </div>
                </div>
              }
            </main>

            <!-- RIGHT SEAT (md+) -->
            @if (tableSeats().right; as rightRival) {
              @let rightSeat = getSeat(rightRival.id);
              @let rightCh = chView ? getChinchonPlayer(rightRival.id) : null;
              @let rightP = pView ? getPochaPlayer(rightRival.id) : null;
              <aside class="hidden md:flex shrink-0 items-center justify-center">
                <app-seat-panel
                  [name]="rightRival.name"
                  [isBot]="!!(rightSeat?.isBotControlled || rightRival.isBot)"
                  [cardCount]="rightRival.cardCount"
                  [score]="rightCh ? rightCh.score : rightP ? rightP.score : null"
                  [badge]="rightP ? pochaPlayerBadge(rightRival.id) : null"
                  [eliminated]="!!rightCh?.eliminated"
                  [isCurrentTurn]="rightRival.isCurrentTurn"
                  [disconnected]="rightSeat?.connectionState === 'DISCONNECTED'"
                  [reaction]="getReaction(rightRival.id)"
                  orientation="right"
                />
              </aside>
            }
          </div>

          <!-- BOTTOM PLAYER DOCK -->
          <footer
            class="shrink-0 bg-black/45 border-t border-white/10 px-2.5 sm:px-3 pt-2 sm:pt-2.5 pb-2.5 sm:pb-4 safe-bottom space-y-1.5 sm:space-y-2.5"
          >
            <!-- Self Score Nameplate (Chinchón), Reaction & Controls -->
            <div class="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2 flex-wrap">
                @if (chView) {
                  @let selfName = playerName(chView.selfId);
                  <!-- Self Nameplate with Total Score (matching SeatPanel aesthetic) -->
                  <div
                    class="relative rounded-xl px-2.5 py-1.5 border transition-all flex items-center gap-2 min-w-[132px]"
                    [class]="
                      (session.isMyTurn() && chView.phase !== 'ROUND_END'
                        ? 'bg-gold-400/20 border-gold-400 shadow-lg'
                        : 'bg-black/35 border-white/15') +
                      (isMeEliminatedInChinchon() ? ' opacity-50' : '')
                    "
                  >
                    <div
                      class="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-xs font-bold shrink-0"
                    >
                      {{ selfName.slice(0, 2).toUpperCase() }}
                    </div>
                    <div class="leading-tight min-w-0">
                      <div class="text-xs font-bold truncate max-w-[110px]">
                        {{ selfName }}
                      </div>
                      <div class="text-[11px] text-emerald-200/85 flex items-center gap-1">
                        <span class="font-semibold">{{ myChinchonScore() }} pts</span>
                        <span class="text-white/50">/ {{ chView.config.targetScore }}</span>
                        @if (isMeEliminatedInChinchon()) {
                          <span class="text-red-300 font-bold">· Fuera</span>
                        }
                      </div>
                    </div>
                  </div>

                  @if (chView.phase !== 'ROUND_END') {
                    <span
                      class="px-3 py-1 rounded-full text-xs font-bold border"
                      [class]="
                        chView.handEvaluation.isChinchon
                          ? 'bg-gold-400 text-felt-950 border-gold-400'
                          : chView.handEvaluation.deadwoodPoints <= chView.config.maxClosePoints
                            ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50'
                            : 'bg-white/10 text-emerald-100 border-white/15'
                      "
                    >
                      @if (chView.handEvaluation.isChinchon) {
                        ¡CHINCHÓN! (0 pts)
                      } @else {
                        Sin ligar: {{ chView.handEvaluation.deadwoodPoints }} pts ({{
                          chView.handEvaluation.melds.length
                        }}
                        {{ chView.handEvaluation.melds.length === 1 ? 'liga' : 'ligas' }})
                      }
                    </span>
                  }
                } @else if (pView) {
                  @let selfPocha = getPochaPlayer(pView.selfId);
                  @let selfName = playerName(pView.selfId);
                  <div
                    class="relative rounded-xl px-2.5 py-1.5 border transition-all flex items-center gap-2 min-w-[140px]"
                    [class]="
                      session.isMyTurn() && pView.phase !== 'ROUND_END'
                        ? 'bg-gold-400/20 border-gold-400 shadow-lg'
                        : 'bg-black/35 border-white/15'
                    "
                  >
                    <div
                      class="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-xs font-bold shrink-0"
                    >
                      {{ selfName.slice(0, 2).toUpperCase() }}
                    </div>
                    <div class="leading-tight min-w-0">
                      <div class="text-xs font-bold truncate max-w-[110px]">
                        {{ selfName }}
                        @if (selfPocha?.isDealer) {
                          <span class="text-[10px] text-amber-300">(Postre)</span>
                        }
                      </div>
                      <div class="text-[11px] text-emerald-200/85 flex items-center gap-1.5">
                        <span class="font-semibold">{{ selfPocha?.score ?? 0 }} pts</span>
                      </div>
                    </div>
                  </div>

                  @if (selfPocha && selfPocha.bid !== null) {
                    <span
                      class="px-3 py-1 rounded-full text-xs font-bold border"
                      [class]="
                        selfPocha.tricksWon === selfPocha.bid
                          ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50'
                          : selfPocha.tricksWon > selfPocha.bid
                            ? 'bg-red-500/25 text-red-200 border-red-400/45'
                            : 'bg-white/10 text-amber-200 border-white/15'
                      "
                    >
                      Bazas: {{ selfPocha.tricksWon }} / {{ selfPocha.bid }}
                    </span>
                  }
                }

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
                } @else if (chView) {
                  <!-- Chinchón Controls: Reorder + Discard + Close Round -->
                  @if (selectedChinchonCardId()) {
                    <button
                      type="button"
                      (click)="moveSelectedChinchonCard(-1)"
                      class="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition"
                      title="Mover carta a la izquierda"
                    >
                      ◀
                    </button>
                    <button
                      type="button"
                      (click)="moveSelectedChinchonCard(1)"
                      class="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition"
                      title="Mover carta a la derecha"
                    >
                      ▶
                    </button>
                  }

                  @if (session.isMyTurn() && chView.phase === 'DISCARD') {
                    @let cannotDiscardSelected =
                      !selectedChinchonCardId() ||
                      selectedChinchonCardId() === chView.drawnFromDiscardId;
                    <button
                      type="button"
                      [disabled]="cannotDiscardSelected"
                      (click)="discardChinchonCard()"
                      class="px-3.5 py-1.5 rounded-xl font-bold text-xs transition"
                      [class]="
                        !cannotDiscardSelected
                          ? 'bg-white text-felt-950 hover:bg-emerald-50 shadow'
                          : 'bg-white/10 text-white/40 cursor-not-allowed'
                      "
                      [title]="
                        selectedChinchonCardId() === chView.drawnFromDiscardId
                          ? 'No puedes descartar la misma carta recién robada de Descartes'
                          : ''
                      "
                    >
                      Descartar
                    </button>

                    @if (canCloseWithSelectedChinchonCard()) {
                      <button
                        type="button"
                        (click)="closeChinchonRound()"
                        class="px-4 py-1.5 rounded-xl bg-gold-400 hover:bg-gold-500 text-felt-950 font-extrabold text-xs shadow-lg transition"
                      >
                        🏆 Cerrar ronda
                      </button>
                    }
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
              <div class="max-w-4xl w-full mx-auto overflow-x-auto no-scrollbar pt-0.5">
                <div class="flex items-center gap-1 sm:gap-1.5 w-max mx-auto">
                  <span class="text-[11px] font-semibold text-emerald-200/80 mr-1 shrink-0">
                    Declarar:
                  </span>
                  @for (rank of ranks; track rank) {
                    @if (!mView.discardedRanks.includes(rank)) {
                      <button
                        type="button"
                        (click)="chosenRank.set(rank)"
                        class="min-w-[28px] sm:min-w-[30px] px-2 py-1 rounded-lg text-xs font-bold border transition shrink-0"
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
              class="max-w-4xl w-full mx-auto overflow-x-auto hand-scrollbar pt-2 sm:pt-3 pb-1 sm:pb-2 px-1.5 sm:px-2"
              (wheel)="onHandWheel($event)"
            >
              <div class="flex items-end gap-1.5 sm:gap-2 w-max mx-auto">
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
                } @else if (chView) {
                  @for (card of orderedChinchonHand(); track card.id) {
                    @let isSelected = selectedChinchonCardId() === card.id;
                    @let inMeld = chinchonMeldCardIds().has(card.id);
                    <div
                      class="relative rounded-xl transition shrink-0"
                      [class]="inMeld && !isSelected ? 'ring-2 ring-emerald-400/75' : ''"
                      draggable="true"
                      (dragstart)="onChinchonDragStart(card.id)"
                      (dragover)="$event.preventDefault()"
                      (drop)="onChinchonDrop(card.id)"
                    >
                      <app-spanish-card
                        [card]="card"
                        [playable]="isSelected"
                        [interactive]="true"
                        size="md"
                        (cardSelected)="selectChinchonCard($event)"
                      />
                    </div>
                  }
                } @else if (pView) {
                  @for (card of pView.hand; track card.id) {
                    @let canPlayNow =
                      session.isMyTurn() &&
                      pView.phase === 'PLAYING' &&
                      session.playableCardIds().has(card.id);
                    <app-spanish-card
                      [card]="card"
                      [playable]="canPlayNow"
                      [interactive]="canPlayNow"
                      [dimmed]="session.isMyTurn() && pView.phase === 'PLAYING' && !canPlayNow"
                      size="md"
                      (cardSelected)="playPochaCard($event)"
                    />
                  }
                }
              </div>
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
                  @if (cView && res.standings[0] && res.standings[0].cardsRemaining > 0) {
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
                        @if (row.score !== undefined) {
                          {{ row.score }} pts
                        } @else {
                          {{
                            row.cardsRemaining === 0 ? 'Sin cartas' : row.cardsRemaining + ' cartas'
                          }}
                        }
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

          <app-rules-modal
            [open]="showRules()"
            [gameId]="view.gameId"
            (closed)="showRules.set(false)"
          />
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
  readonly showRules = signal(false);
  readonly nowMs = signal(Date.now());

  // Mentiroso selection state
  readonly selectedCardIds = signal<string[]>([]);
  readonly chosenRank = signal<CardRank | null>(null);
  private prevClaimRank: CardRank | null = null;

  // Chinchón selection & manual hand order state
  readonly selectedChinchonCardId = signal<string | null>(null);
  readonly chinchonHandOrder = signal<string[]>([]);
  private draggedChinchonCardId: string | null = null;
  private prevChinchonRound: number | null = null;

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

    // Keep custom Chinchón hand order synced with current hand cards
    effect(() => {
      const chView = this.session.chinchonView();
      if (!chView) {
        this.selectedChinchonCardId.set(null);
        this.chinchonHandOrder.set([]);
        this.prevChinchonRound = null;
        return;
      }

      const handIds = chView.hand.map((c) => c.id);
      if (this.prevChinchonRound !== null && chView.roundNumber !== this.prevChinchonRound) {
        this.selectedChinchonCardId.set(null);
        this.chinchonHandOrder.set(handIds);
        this.prevChinchonRound = chView.roundNumber;
        return;
      }
      this.prevChinchonRound = chView.roundNumber;

      const handSet = new Set(handIds);
      const existing = this.chinchonHandOrder().filter((id) => handSet.has(id));
      const existingSet = new Set(existing);
      const newlyAdded = handIds.filter((id) => !existingSet.has(id));
      const nextOrder = [...existing, ...newlyAdded];

      if (
        nextOrder.length !== this.chinchonHandOrder().length ||
        nextOrder.some((id, idx) => id !== this.chinchonHandOrder()[idx])
      ) {
        this.chinchonHandOrder.set(nextOrder);
      }

      const selected = this.selectedChinchonCardId();
      if (selected && !handSet.has(selected)) {
        this.selectedChinchonCardId.set(null);
      }
    });
  }

  readonly rivals = computed(() => {
    const view = this.session.gameView();
    if (!view) return [];
    const selfIdx = view.players.findIndex((p) => p.id === view.selfId);
    if (selfIdx === -1) {
      return view.players.filter((p) => p.id !== view.selfId);
    }
    // Clockwise order starting immediately after self
    const ordered = [];
    for (let offset = 1; offset < view.players.length; offset += 1) {
      ordered.push(view.players[(selfIdx + offset) % view.players.length]!);
    }
    return ordered;
  });

  readonly tableSeats = computed(() => {
    const list = this.rivals();
    if (list.length === 1) {
      return { left: null, top: list[0]!, right: null };
    }
    if (list.length === 2) {
      return { left: list[0]!, top: null, right: list[1]! };
    }
    if (list.length >= 3) {
      return { left: list[0]!, top: list[1]!, right: list[2]! };
    }
    return { left: null, top: null, right: null };
  });

  readonly myReaction = computed(() => {
    const id = this.session.playerId();
    if (!id) return null;
    return this.session.activeReactions()[id] ?? null;
  });

  getReaction(playerId: string): string | null {
    return this.session.activeReactions()[playerId]?.reactionId ?? null;
  }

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

  readonly orderedChinchonHand = computed<Card[]>(() => {
    const chView = this.session.chinchonView();
    if (!chView) return [];
    const byId = new Map(chView.hand.map((c) => [c.id, c]));
    const ordered: Card[] = [];
    for (const id of this.chinchonHandOrder()) {
      const c = byId.get(id);
      if (c) ordered.push(c);
    }
    return ordered.length === chView.hand.length ? ordered : [...chView.hand];
  });

  readonly chinchonMeldCardIds = computed(() => {
    const chView = this.session.chinchonView();
    const set = new Set<string>();
    if (!chView) return set;
    for (const meld of chView.handEvaluation.melds) {
      for (const c of meld.cards) {
        set.add(c.id);
      }
    }
    return set;
  });

  readonly myChinchonScore = computed(() => {
    const chView = this.session.chinchonView();
    if (!chView) return 0;
    return chView.players.find((p) => p.id === chView.selfId)?.score ?? 0;
  });

  readonly isMeEliminatedInChinchon = computed(() => {
    const chView = this.session.chinchonView();
    if (!chView) return false;
    return chView.players.find((p) => p.id === chView.selfId)?.eliminated ?? false;
  });

  readonly canCloseWithSelectedChinchonCard = computed(() => {
    const chView = this.session.chinchonView();
    const selected = this.selectedChinchonCardId();
    if (!chView || !selected) return false;
    return chView.closableDiscardIds.includes(selected);
  });

  readonly turnBannerClass = computed(() => {
    const chView = this.session.chinchonView();
    const pView = this.session.pochaView();
    const isActive =
      this.session.isMyTurn() && chView?.phase !== 'ROUND_END' && pView?.phase !== 'ROUND_END';
    return isActive
      ? 'bg-gold-400 text-felt-950 shadow'
      : 'bg-white/10 text-emerald-100 border border-white/10';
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

    const chView = this.session.chinchonView();
    if (chView) {
      if (chView.phase === 'ROUND_END') {
        return `Ronda ${chView.roundNumber} terminada`;
      }
      if (this.session.isMyTurn()) {
        if (chView.phase === 'DRAW') {
          return '¡Tu turno! Roba del Mazo o de Descartes';
        }
        if (chView.closableDiscardIds.length > 0) {
          return '¡Tu turno! Descarta una carta o cierra la ronda';
        }
        return '¡Tu turno! Elige una carta para descartar';
      }
      const active = chView.players.find((p) => p.id === chView.currentPlayerId);
      return `Turno de ${active?.name ?? '...'}`;
    }

    const pView = this.session.pochaView();
    if (pView) {
      if (pView.phase === 'ROUND_END') {
        return `Ronda ${pView.roundNumber} terminada`;
      }
      if (this.session.isMyTurn()) {
        if (pView.phase === 'BIDDING') {
          return '¡Tu turno! ¿Cuántas bazas pides?';
        }
        if (pView.currentTrick.length === 0) {
          return '¡Tu turno! Sales tú en esta baza';
        }
        return '¡Tu turno! Juega una carta';
      }
      const active = pView.players.find((p) => p.id === pView.currentPlayerId);
      return pView.phase === 'BIDDING'
        ? `${active?.name ?? '...'} está apostando`
        : `Turno de ${active?.name ?? '...'}`;
    }

    return '';
  });

  ngOnInit(): void {
    this.tickInterval = setInterval(() => {
      if (this.session.turnDeadlineMs() !== null) {
        this.nowMs.set(Date.now());
      }
    }, 500);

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

  // Chinchón actions & manual hand ordering
  meldLabel(meld: ChinchonMeld, isChinchon: boolean): string {
    if (isChinchon && meld.cards.length === 7) return '¡Chinchón!';
    if (meld.type === 'RUN') return `Escalera (${meld.cards.length})`;
    return meld.cards.length === 4 ? 'Cuarteto' : 'Trío';
  }

  getChinchonPlayer(playerId: string) {
    return this.session.chinchonView()?.players.find((p) => p.id === playerId) ?? null;
  }

  drawFromDeck(): void {
    void this.session.sendAction({ type: 'DRAW_DECK' });
  }

  drawFromDiscard(): void {
    void this.session.sendAction({ type: 'DRAW_DISCARD' });
  }

  selectChinchonCard(card: Card): void {
    this.selectedChinchonCardId.set(this.selectedChinchonCardId() === card.id ? null : card.id);
  }

  moveSelectedChinchonCard(delta: -1 | 1): void {
    const selected = this.selectedChinchonCardId();
    if (!selected) return;
    const order = [...this.chinchonHandOrder()];
    const idx = order.indexOf(selected);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= order.length) return;
    const [moved] = order.splice(idx, 1);
    order.splice(targetIdx, 0, moved!);
    this.chinchonHandOrder.set(order);
  }

  onChinchonDragStart(cardId: string): void {
    this.draggedChinchonCardId = cardId;
  }

  onChinchonDrop(targetCardId: string): void {
    const dragged = this.draggedChinchonCardId;
    this.draggedChinchonCardId = null;
    if (!dragged || dragged === targetCardId) return;
    const order = [...this.chinchonHandOrder()];
    const fromIdx = order.indexOf(dragged);
    const toIdx = order.indexOf(targetCardId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = order.splice(fromIdx, 1);
    order.splice(toIdx, 0, moved!);
    this.chinchonHandOrder.set(order);
  }

  discardChinchonCard(): void {
    const cardId = this.selectedChinchonCardId();
    if (!cardId) return;
    this.selectedChinchonCardId.set(null);
    void this.session.sendAction({ type: 'DISCARD', cardId });
  }

  closeChinchonRound(): void {
    const cardId = this.selectedChinchonCardId();
    if (!cardId) return;
    this.selectedChinchonCardId.set(null);
    void this.session.sendAction({ type: 'CLOSE_ROUND', cardId });
  }

  nextChinchonRound(): void {
    this.selectedChinchonCardId.set(null);
    void this.session.sendAction({ type: 'NEXT_ROUND' });
  }

  // La Pocha helpers & actions
  readonly pochaBidOptions = computed<number[]>(() => {
    const pView = this.session.pochaView();
    if (!pView) return [];
    return Array.from({ length: pView.handSize + 1 }, (_, i) => i);
  });

  readonly pochaCurrentTrickWinnerId = computed<string | null>(() => {
    const pView = this.session.pochaView();
    if (!pView || pView.currentTrick.length === 0) return null;
    return getPochaTrickWinner(pView.currentTrick, pView.trumpSuit).playerId;
  });

  getPochaPlayer(playerId: string) {
    return this.session.pochaView()?.players.find((p) => p.id === playerId) ?? null;
  }

  pochaPlayerBadge(playerId: string): string | null {
    const player = this.getPochaPlayer(playerId);
    if (!player) return null;
    const prefix = player.isDealer ? 'P · ' : '';
    if (player.bid === null) {
      return `${prefix}Sin apostar`;
    }
    return `${prefix}Bazas ${player.tricksWon}/${player.bid}`;
  }

  placePochaBid(bid: number): void {
    void this.session.sendAction({ type: 'PLACE_BID', bid });
  }

  playPochaCard(card: Card): void {
    void this.session.sendAction({ type: 'PLAY_CARD', cardId: card.id });
  }

  nextPochaRound(): void {
    void this.session.sendAction({ type: 'NEXT_ROUND' });
  }

  sendReaction(reactionId: string): void {
    this.showReactions.set(false);
    void this.session.sendReaction(reactionId);
  }

  onHandWheel(event: WheelEvent): void {
    const el = event.currentTarget as HTMLElement | null;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      el.scrollLeft += event.deltaY;
      event.preventDefault();
    }
  }

  rematch(): void {
    this.selectedCardIds.set([]);
    this.chosenRank.set(null);
    this.selectedChinchonCardId.set(null);
    this.chinchonHandOrder.set([]);
    this.prevChinchonRound = null;
    void this.session.requestRematch();
  }

  exitTable(): void {
    this.session.leaveSession();
    void this.router.navigate(['/']);
  }
}
