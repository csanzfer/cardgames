import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { IonContent, ToastController } from '@ionic/angular/standalone';
import { GameSessionService } from '../../core/services/game-session.service';
import { GuestProfileService } from '../../core/services/guest-profile.service';
import { NativeBridgeService } from '../../core/services/native-bridge.service';
import { ThemeService } from '../../core/services/theme.service';
import { RulesModalComponent } from '../../shared/components/rules-modal/rules-modal.component';

@Component({
  selector: 'app-lobby-page',
  standalone: true,
  imports: [FormsModule, IonContent, RulesModalComponent],
  template: `
    <ion-content [fullscreen]="true">
      <div
        class="min-h-full text-white px-4 py-6 safe-bottom transition-colors duration-300"
        [class]="themeService.isPirate() ? 'pirate-surface' : 'felt-surface'"
      >
        <div class="max-w-xl mx-auto space-y-5">
          <!-- Top Navigation -->
          <div class="flex items-center justify-between gap-2">
            <button
              type="button"
              (click)="leave()"
              class="px-3 py-1.5 rounded-xl bg-black/30 border border-white/15 text-xs font-semibold hover:bg-black/45 transition"
            >
              ← Salir
            </button>
            <div class="flex items-center gap-2">
              @if (session.roomState()) {
                <button
                  type="button"
                  (click)="showRules.set(true)"
                  class="px-3 py-1.5 rounded-xl bg-black/30 border border-white/15 text-xs font-semibold hover:bg-black/45 transition"
                >
                  📖 Reglas
                </button>
              }
              <button
                type="button"
                (click)="themeService.toggleTheme()"
                class="px-3 py-1.5 rounded-xl bg-black/30 border border-white/15 text-xs font-semibold hover:bg-black/45 transition"
              >
                {{ themeService.isPirate() ? '🏴‍☠️ Pirata' : '🃏 Clásica' }}
              </button>
            </div>
          </div>

          <!-- Needs join (arrived directly via shared link) -->
          @if (!session.roomState()) {
            <section class="rounded-2xl bg-black/35 border border-white/15 p-6 space-y-4">
              <div class="text-center space-y-1">
                <p class="text-xs uppercase tracking-widest text-emerald-200/80">
                  Invitación a sala
                </p>
                <h1 class="text-3xl font-mono font-extrabold tracking-widest text-gold-400">
                  {{ roomCode() }}
                </h1>
              </div>

              <div>
                <label
                  for="join-nick"
                  class="block text-xs font-semibold uppercase text-emerald-200 mb-1.5"
                >
                  Elige tu apodo para entrar
                </label>
                <input
                  id="join-nick"
                  type="text"
                  maxlength="20"
                  [ngModel]="joinNickname()"
                  (ngModelChange)="joinNickname.set($event)"
                  placeholder="Tu nombre..."
                  class="w-full rounded-xl bg-felt-950/80 border border-white/20 px-4 py-3 text-white placeholder-emerald-200/40 focus:outline-none focus:border-gold-400"
                />
              </div>

              <button
                type="button"
                [disabled]="joining()"
                (click)="submitJoin()"
                class="w-full py-3.5 rounded-xl bg-gold-400 hover:bg-gold-500 text-felt-950 font-bold text-sm transition disabled:opacity-60"
              >
                {{ joining() ? 'Entrando...' : 'Unirse a la sala' }}
              </button>
            </section>
          } @else {
            @let room = session.roomState()!;

            <!-- Room Code + Share Card -->
            <section
              class="rounded-2xl bg-black/35 border border-gold-400/40 p-5 text-center space-y-3"
            >
              <p class="text-xs uppercase tracking-widest text-emerald-200/80">Código de sala</p>
              <div class="text-4xl font-mono font-extrabold tracking-[0.25em] text-gold-400">
                {{ room.roomCode }}
              </div>
              <div class="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  (click)="shareLink()"
                  class="px-4 py-2.5 rounded-xl bg-gold-400 hover:bg-gold-500 text-felt-950 font-bold text-xs shadow transition"
                >
                  Compartir enlace
                </button>
                <button
                  type="button"
                  (click)="copyCode()"
                  class="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-semibold text-xs transition"
                >
                  Copiar código
                </button>
              </div>
            </section>

            <!-- Seats -->
            <section class="rounded-2xl bg-black/30 border border-white/15 p-4 space-y-3">
              <div class="flex items-center justify-between">
                <h2 class="text-sm font-bold uppercase tracking-wider text-emerald-200">
                  Jugadores ({{ room.seats.length }}/4)
                </h2>
                @if (session.isHost() && room.seats.length < 4) {
                  <button
                    type="button"
                    (click)="session.manageBots('add')"
                    class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold transition"
                  >
                    + Añadir bot
                  </button>
                }
              </div>

              <div class="space-y-2">
                @for (seat of room.seats; track seat.id) {
                  <div
                    class="flex items-center justify-between rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5"
                  >
                    <div class="flex items-center gap-2.5">
                      <div
                        class="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold"
                        [class]="
                          seat.isBot ? 'bg-sky-500/30 text-sky-200' : 'bg-gold-400/25 text-gold-400'
                        "
                      >
                        {{ seat.isBot ? '🤖' : seat.name.slice(0, 2).toUpperCase() }}
                      </div>
                      <div>
                        <div class="text-sm font-semibold flex items-center gap-1.5">
                          <span>{{ seat.name }}</span>
                          @if (seat.id === room.hostId) {
                            <span
                              class="text-[10px] px-1.5 py-0.5 rounded bg-gold-400/20 text-gold-400 font-bold"
                            >
                              Anfitrión
                            </span>
                          }
                          @if (seat.id === session.playerId()) {
                            <span
                              class="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-emerald-200"
                            >
                              Tú
                            </span>
                          }
                        </div>
                        <span class="text-[11px] text-emerald-200/70">
                          {{ seat.isBot ? 'Bot heurístico' : 'Conectado' }}
                        </span>
                      </div>
                    </div>

                    @if (session.isHost() && seat.isBot) {
                      <button
                        type="button"
                        (click)="session.manageBots('remove', seat.seatIndex)"
                        class="text-xs px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-200 font-semibold transition"
                      >
                        Quitar
                      </button>
                    }
                  </div>
                }
              </div>
            </section>

            <!-- Game Rules Configuration -->
            <section class="rounded-2xl bg-black/30 border border-white/15 p-4 space-y-3">
              <div class="flex items-center justify-between">
                <h2 class="text-sm font-bold uppercase tracking-wider text-emerald-200">
                  Reglas de la mesa
                </h2>
                <span
                  class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-gold-400/20 text-gold-400"
                >
                  {{
                    room.gameId === 'mentiroso'
                      ? 'Mentiroso'
                      : room.gameId === 'chinchon'
                        ? 'Chinchón'
                        : room.gameId === 'pocha'
                          ? 'La Pocha'
                          : 'Cinquillo'
                  }}
                </span>
              </div>

              @if (room.gameId === 'cinquillo') {
                <label class="flex items-center justify-between gap-3">
                  <div>
                    <span class="text-sm font-semibold block">Cinquillo cabrón</span>
                    <span class="text-xs text-emerald-100/70">
                      Cualquier carta de un palo abierto (con huecos) y pasar voluntariamente
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    [disabled]="!session.isHost()"
                    [ngModel]="room.config.allowVoluntaryPass"
                    (ngModelChange)="toggleCabron($event)"
                    class="w-5 h-5 accent-amber-400 rounded disabled:opacity-50"
                  />
                </label>
              }

              <label
                class="flex items-center justify-between gap-3"
                [class]="room.gameId === 'cinquillo' ? 'pt-2 border-t border-white/10' : ''"
              >
                <div>
                  <span class="text-sm font-semibold block">Temporizador de turno (30s)</span>
                  <span class="text-xs text-emerald-100/70">
                    Si el tiempo se agota, se juega automáticamente
                  </span>
                </div>
                <input
                  type="checkbox"
                  [disabled]="!session.isHost()"
                  [ngModel]="room.config.turnTimerSeconds === 30"
                  (ngModelChange)="toggleTimer($event)"
                  class="w-5 h-5 accent-amber-400 rounded disabled:opacity-50"
                />
              </label>
            </section>

            <!-- Start Button -->
            @if (session.isHost()) {
              <button
                type="button"
                [disabled]="room.seats.length < 2"
                (click)="startGame()"
                class="w-full py-4 rounded-2xl bg-gold-400 hover:bg-gold-500 disabled:opacity-45 text-felt-950 font-extrabold text-base shadow-xl transition"
              >
                {{
                  room.seats.length < 2
                    ? 'Añade un bot o espera a un amigo (mín. 2)'
                    : 'Empezar partida'
                }}
              </button>
            } @else {
              <div
                class="text-center py-3 rounded-xl bg-black/25 border border-white/10 text-sm text-emerald-100/85"
              >
                Esperando a que el anfitrión inicie la partida...
              </div>
            }
          }
        </div>
      </div>

      @if (session.roomState(); as activeRoom) {
        <app-rules-modal
          [open]="showRules()"
          [gameId]="activeRoom.gameId"
          (closed)="showRules.set(false)"
        />
      }
    </ion-content>
  `,
})
export class LobbyPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly profile = inject(GuestProfileService);
  private readonly toastCtrl = inject(ToastController);
  private readonly nativeBridge = inject(NativeBridgeService);
  readonly session = inject(GameSessionService);
  readonly themeService = inject(ThemeService);

  readonly roomCode = signal('');
  readonly joinNickname = signal(this.profile.nickname() || '');
  readonly joining = signal(false);
  readonly showRules = signal(false);

  constructor() {
    effect(() => {
      const room = this.session.roomState();
      if (room && (room.status === 'PLAYING' || room.status === 'FINISHED')) {
        void this.router.navigate(['/sala', room.roomCode, 'jugar']);
      }
    });
  }

  async ngOnInit(): Promise<void> {
    const code = (this.route.snapshot.paramMap.get('code') ?? '').toUpperCase();
    this.roomCode.set(code);

    const existingRoom = this.session.roomState();
    if (existingRoom && existingRoom.roomCode === code) {
      return;
    }

    // Attempt automatic reconnect if we have a saved token for this room
    const savedToken = this.profile.getRoomToken(code);
    if (savedToken) {
      this.joining.set(true);
      const res = await this.session.joinOnlineRoom(code, this.joinNickname() || 'Jugador');
      this.joining.set(false);
      if (!res.ok) {
        this.profile.clearRoomToken(code);
        await this.showToast(res.message);
      }
    }
  }

  async submitJoin(): Promise<void> {
    const nick = this.joinNickname().trim();
    if (nick.length < 2) {
      await this.showToast('Introduce un apodo de al menos 2 caracteres.');
      return;
    }

    this.joining.set(true);
    const res = await this.session.joinOnlineRoom(this.roomCode(), nick);
    this.joining.set(false);

    if (!res.ok) {
      await this.showToast(res.message);
    }
  }

  async toggleCabron(enabled: boolean): Promise<void> {
    await this.session.updateOnlineConfig({ allowVoluntaryPass: enabled });
  }

  async toggleTimer(enabled: boolean): Promise<void> {
    await this.session.updateOnlineConfig({ turnTimerSeconds: enabled ? 30 : 0 });
  }

  async startGame(): Promise<void> {
    const ok = await this.session.startOnlineGame();
    if (!ok && this.session.lastError()) {
      await this.showToast(this.session.lastError()!);
    }
  }

  async shareLink(): Promise<void> {
    const gameId = this.session.roomState()?.gameId;
    const gameLabel =
      gameId === 'mentiroso'
        ? 'El Mentiroso'
        : gameId === 'chinchon'
          ? 'Chinchón'
          : gameId === 'pocha'
            ? 'La Pocha'
            : 'Cinquillo';
    const url = `${window.location.origin}/sala/${this.roomCode()}`;
    const shared = await this.nativeBridge.shareRoom({
      title: `Partida de ${gameLabel} — Baraja Clásica`,
      text: `¡Únete a mi mesa de ${gameLabel}! Código: ${this.roomCode()}`,
      url,
    });

    if (!shared) {
      await this.copyToClipboard(url, 'Enlace de la sala copiado al portapapeles.');
    }
  }

  async copyCode(): Promise<void> {
    await this.copyToClipboard(this.roomCode(), `Código ${this.roomCode()} copiado.`);
  }

  leave(): void {
    this.session.leaveSession();
    void this.router.navigate(['/']);
  }

  private async copyToClipboard(text: string, message: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      await this.showToast(message);
    } catch {
      await this.showToast(text);
    }
  }

  private async showToast(message: string): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2400,
      position: 'top',
      color: 'dark',
    });
    await toast.present();
  }
}
