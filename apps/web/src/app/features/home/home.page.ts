import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonContent, ToastController } from '@ionic/angular/standalone';
import type { SupportedGameId } from '../../core/models/session.models';
import { GameSessionService } from '../../core/services/game-session.service';
import { GuestProfileService } from '../../core/services/guest-profile.service';
import { ThemeService } from '../../core/services/theme.service';
import { RulesModalComponent } from '../../shared/components/rules-modal/rules-modal.component';
import { SuitIconComponent } from '../../shared/components/suit-icon/suit-icon.component';

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [FormsModule, IonContent, RulesModalComponent, SuitIconComponent],
  template: `
    <ion-content [fullscreen]="true">
      <div
        class="min-h-full text-white px-4 py-6 sm:py-10 safe-bottom transition-colors duration-300"
        [class]="themeService.isPirate() ? 'pirate-surface' : 'felt-surface'"
      >
        <div class="max-w-3xl mx-auto space-y-6">
          <!-- Hero Header + Theme Switcher -->
          <header class="text-center space-y-3">
            <div class="flex items-center justify-center">
              <div class="inline-flex rounded-full bg-black/35 border border-white/15 p-1 gap-1">
                <button
                  type="button"
                  (click)="themeService.setTheme('classic')"
                  class="px-3.5 py-1 rounded-full text-xs font-bold transition"
                  [class]="
                    !themeService.isPirate()
                      ? 'bg-gold-400 text-felt-950 shadow'
                      : 'text-white/75 hover:text-white'
                  "
                >
                  🃏 Clásica
                </button>
                <button
                  type="button"
                  (click)="themeService.setTheme('pirate')"
                  class="px-3.5 py-1 rounded-full text-xs font-bold transition"
                  [class]="
                    themeService.isPirate()
                      ? 'bg-gold-400 text-felt-950 shadow'
                      : 'text-white/75 hover:text-white'
                  "
                >
                  🏴‍☠️ Pirata
                </button>
              </div>
            </div>

            <h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
              {{ themeService.isPirate() ? 'Baraja Pirata' : 'Baraja Clásica' }}
            </h1>
            <p class="text-emerald-100/80 text-sm sm:text-base max-w-lg mx-auto">
              {{
                themeService.isPirate()
                  ? 'Doblones, Grog, Sables y Cañones: juega con amigos por enlace o contra la tripulación offline.'
                  : 'Juega a los juegos de cartas de toda la vida con amigos compartiendo un enlace o contra la máquina sin conexión.'
              }}
            </p>
          </header>

          <!-- Game Catalog -->
          <section class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              type="button"
              (click)="selectedGame.set('cinquillo')"
              class="rounded-2xl p-3.5 text-left shadow-lg flex flex-col justify-between transition"
              [class]="
                selectedGame() === 'cinquillo'
                  ? 'bg-felt-900/90 border-2 border-gold-400 scale-[1.01]'
                  : 'bg-black/30 border border-white/15 hover:bg-black/40'
              "
            >
              <div class="flex items-center justify-between w-full">
                <app-suit-icon suit="oros" sizeClass="w-7 h-7" />
                <span
                  class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
                  [class]="
                    selectedGame() === 'cinquillo'
                      ? 'bg-gold-400 text-felt-950'
                      : 'bg-emerald-500/20 text-emerald-200'
                  "
                >
                  {{ selectedGame() === 'cinquillo' ? 'Elegido' : 'Activo' }}
                </span>
              </div>
              <div class="mt-3">
                <h2 class="font-bold text-base">Cinquillo</h2>
                <p class="text-xs text-emerald-100/75">Clásico y Cabrón</p>
              </div>
            </button>

            <button
              type="button"
              (click)="selectedGame.set('mentiroso')"
              class="rounded-2xl p-3.5 text-left shadow-lg flex flex-col justify-between transition"
              [class]="
                selectedGame() === 'mentiroso'
                  ? 'bg-felt-900/90 border-2 border-gold-400 scale-[1.01]'
                  : 'bg-black/30 border border-white/15 hover:bg-black/40'
              "
            >
              <div class="flex items-center justify-between w-full">
                <app-suit-icon suit="copas" sizeClass="w-7 h-7" />
                <span
                  class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
                  [class]="
                    selectedGame() === 'mentiroso'
                      ? 'bg-gold-400 text-felt-950'
                      : 'bg-emerald-500/20 text-emerald-200'
                  "
                >
                  {{ selectedGame() === 'mentiroso' ? 'Elegido' : 'Nuevo' }}
                </span>
              </div>
              <div class="mt-3">
                <h2 class="font-bold text-base">Mentiroso</h2>
                <p class="text-xs text-emerald-100/75">Faroles y nervios</p>
              </div>
            </button>

            <button
              type="button"
              (click)="selectedGame.set('chinchon')"
              class="rounded-2xl p-3.5 text-left shadow-lg flex flex-col justify-between transition"
              [class]="
                selectedGame() === 'chinchon'
                  ? 'bg-felt-900/90 border-2 border-gold-400 scale-[1.01]'
                  : 'bg-black/30 border border-white/15 hover:bg-black/40'
              "
            >
              <div class="flex items-center justify-between w-full">
                <app-suit-icon suit="espadas" sizeClass="w-7 h-7" />
                <span
                  class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
                  [class]="
                    selectedGame() === 'chinchon'
                      ? 'bg-gold-400 text-felt-950'
                      : 'bg-emerald-500/20 text-emerald-200'
                  "
                >
                  {{ selectedGame() === 'chinchon' ? 'Elegido' : 'Nuevo' }}
                </span>
              </div>
              <div class="mt-3">
                <h2 class="font-bold text-base">Chinchón</h2>
                <p class="text-xs text-emerald-100/75">Escaleras y tríos</p>
              </div>
            </button>

            <button
              type="button"
              (click)="selectedGame.set('pocha')"
              class="rounded-2xl p-3.5 text-left shadow-lg flex flex-col justify-between transition"
              [class]="
                selectedGame() === 'pocha'
                  ? 'bg-felt-900/90 border-2 border-gold-400 scale-[1.01]'
                  : 'bg-black/30 border border-white/15 hover:bg-black/40'
              "
            >
              <div class="flex items-center justify-between w-full">
                <app-suit-icon suit="bastos" sizeClass="w-7 h-7" />
                <span
                  class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
                  [class]="
                    selectedGame() === 'pocha'
                      ? 'bg-gold-400 text-felt-950'
                      : 'bg-emerald-500/20 text-emerald-200'
                  "
                >
                  {{ selectedGame() === 'pocha' ? 'Elegido' : 'Nuevo' }}
                </span>
              </div>
              <div class="mt-3">
                <h2 class="font-bold text-base">La Pocha</h2>
                <p class="text-xs text-emerald-100/75">Bazas y apuestas</p>
              </div>
            </button>
          </section>

          <!-- Rules Trigger -->
          <div class="flex justify-center">
            <button
              type="button"
              (click)="showRules.set(true)"
              class="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-black/30 hover:bg-black/45 border border-gold-400/40 text-xs sm:text-sm font-semibold text-gold-300 shadow transition"
            >
              <span>📖</span>
              <span>Cómo se juega · {{ selectedGameLabel() }}</span>
            </button>
          </div>

          <!-- Guest Nickname -->
          <section class="rounded-2xl bg-black/25 border border-white/15 p-4 backdrop-blur-sm">
            <label
              for="nickname"
              class="block text-xs font-semibold uppercase tracking-wider text-emerald-200 mb-2"
            >
              Tu apodo en la mesa
            </label>
            <input
              id="nickname"
              type="text"
              maxlength="20"
              [ngModel]="nickname()"
              (ngModelChange)="onNicknameChange($event)"
              placeholder="Ej. Carlos, Lucía..."
              class="w-full rounded-xl bg-felt-950/80 border border-white/20 px-4 py-3 text-white placeholder-emerald-200/40 focus:outline-none focus:border-gold-400"
            />
          </section>

          <!-- Two Play Modes -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <!-- Mode 1: Solo Offline -->
            <section
              class="rounded-2xl bg-black/30 border border-white/15 p-5 flex flex-col justify-between space-y-4"
            >
              <div class="space-y-3">
                <div class="flex items-center justify-between">
                  <h3 class="text-lg font-bold text-white">Solo contra la máquina</h3>
                  <span
                    class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/30"
                  >
                    Funciona Offline
                  </span>
                </div>
                <p class="text-xs text-emerald-100/75">
                  Partida inmediata en tu dispositivo sin necesidad de conexión.
                </p>

                <!-- Bot count -->
                <div class="space-y-1.5 pt-1">
                  <span class="text-xs font-medium text-emerald-200">Número de rivales (bots)</span>
                  <div class="grid grid-cols-3 gap-2">
                    @for (count of [1, 2, 3]; track count) {
                      <button
                        type="button"
                        (click)="localBotCount.set(count)"
                        class="py-2 rounded-xl text-sm font-semibold border transition"
                        [class]="
                          localBotCount() === count
                            ? 'bg-gold-400 text-felt-950 border-gold-400'
                            : 'bg-white/5 text-white border-white/15 hover:bg-white/10'
                        "
                      >
                        {{ count }} {{ count === 1 ? 'bot' : 'bots' }}
                      </button>
                    }
                  </div>
                </div>

                <!-- Game-specific option -->
                @if (selectedGame() === 'cinquillo') {
                  <label class="flex items-center justify-between gap-3 pt-2 cursor-pointer">
                    <div>
                      <span class="text-sm font-semibold block">Cinquillo cabrón</span>
                      <span class="text-xs text-emerald-100/70"
                        >Cualquier carta de un palo abierto (con huecos) y pasar
                        voluntariamente</span
                      >
                    </div>
                    <input
                      type="checkbox"
                      [ngModel]="localCabron()"
                      (ngModelChange)="localCabron.set($event)"
                      class="w-5 h-5 accent-amber-400 rounded cursor-pointer"
                    />
                  </label>
                } @else if (selectedGame() === 'mentiroso') {
                  <p class="text-xs text-amber-200/85 pt-2">
                    Echa de 1 a 4 cartas boca abajo declarando su número, farolea y pulsa
                    <strong>¡Mentiroso!</strong> cuando sospeches de un rival.
                  </p>
                } @else if (selectedGame() === 'chinchon') {
                  <p class="text-xs text-amber-200/85 pt-2">
                    Liga escaleras y tríos robando del mazo o descartes, cierra con ≤ 3 puntos (o
                    <strong>-10</strong> sin sueltas) y evita superar los 100 puntos.
                  </p>
                } @else {
                  <p class="text-xs text-amber-200/85 pt-2">
                    Adivina cuántas bazas ganarás en 9 rondas (subida y bajada) respetando el
                    triunfo, la regla del postre y la obligación de montar y fallar.
                  </p>
                }
              </div>

              <button
                type="button"
                (click)="playOffline()"
                class="w-full py-3.5 rounded-xl bg-gold-400 hover:bg-gold-500 active:scale-[0.99] text-felt-950 font-bold text-sm shadow-lg transition"
              >
                {{
                  selectedGame() === 'mentiroso'
                    ? 'Jugar Mentiroso Offline'
                    : selectedGame() === 'chinchon'
                      ? 'Jugar Chinchón Offline'
                      : selectedGame() === 'pocha'
                        ? 'Jugar La Pocha Offline'
                        : 'Jugar Cinquillo Offline'
                }}
              </button>
            </section>

            <!-- Mode 2: Online Multiplayer -->
            <section
              class="rounded-2xl bg-black/30 border border-white/15 p-5 flex flex-col justify-between space-y-4"
            >
              <div class="space-y-3">
                <div class="flex items-center justify-between">
                  <h3 class="text-lg font-bold text-white">Jugar con amigos</h3>
                  <span
                    class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-200 border border-sky-400/30"
                  >
                    Online · Enlace
                  </span>
                </div>
                <p class="text-xs text-emerald-100/75">
                  Crea una sala privada, comparte el enlace por WhatsApp y rellena los huecos con
                  bots si hace falta.
                </p>

                <button
                  type="button"
                  [disabled]="busy()"
                  (click)="createOnlineRoom()"
                  class="w-full py-3.5 rounded-xl bg-white text-felt-950 hover:bg-emerald-50 font-bold text-sm shadow-lg transition disabled:opacity-60"
                >
                  {{ busy() ? 'Conectando...' : 'Crear sala privada' }}
                </button>

                <div class="relative flex items-center py-1">
                  <div class="flex-grow border-t border-white/15"></div>
                  <span class="mx-3 text-[11px] uppercase tracking-wider text-emerald-200/60"
                    >o únete con código</span
                  >
                  <div class="flex-grow border-t border-white/15"></div>
                </div>

                <div class="flex gap-2">
                  <input
                    type="text"
                    maxlength="6"
                    [ngModel]="joinCode()"
                    (ngModelChange)="joinCode.set($event.toUpperCase())"
                    placeholder="CÓDIGO (ej. K7P2)"
                    class="flex-1 rounded-xl bg-felt-950/80 border border-white/20 px-3.5 py-2.5 text-sm font-mono uppercase tracking-widest text-white placeholder-emerald-200/40 focus:outline-none focus:border-gold-400"
                  />
                  <button
                    type="button"
                    [disabled]="busy() || joinCode().trim().length < 4"
                    (click)="joinOnlineRoom()"
                    class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-bold text-sm transition"
                  >
                    Entrar
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>

      <app-rules-modal
        [open]="showRules()"
        [gameId]="selectedGame()"
        [allowGameSwitch]="true"
        (closed)="showRules.set(false)"
      />
    </ion-content>
  `,
})
export class HomePage {
  private readonly router = inject(Router);
  private readonly session = inject(GameSessionService);
  private readonly profile = inject(GuestProfileService);
  private readonly toastCtrl = inject(ToastController);
  readonly themeService = inject(ThemeService);

  readonly selectedGame = signal<SupportedGameId>('cinquillo');
  readonly nickname = signal(this.profile.nickname() || '');
  readonly localBotCount = signal(3);
  readonly localCabron = signal(false);
  readonly joinCode = signal('');
  readonly busy = signal(false);
  readonly showRules = signal(false);

  selectedGameLabel(): string {
    switch (this.selectedGame()) {
      case 'mentiroso':
        return 'El Mentiroso';
      case 'chinchon':
        return 'Chinchón';
      case 'pocha':
        return 'La Pocha';
      case 'cinquillo':
      default:
        return 'Cinquillo';
    }
  }

  onNicknameChange(value: string): void {
    this.nickname.set(value);
    this.profile.setNickname(value);
  }

  playOffline(): void {
    const name = this.nickname().trim() || 'Jugador';
    this.profile.setNickname(name);
    if (this.selectedGame() === 'mentiroso') {
      this.session.startLocalMentiroso(name, this.localBotCount());
      void this.router.navigate(['/local/mentiroso']);
      return;
    }

    if (this.selectedGame() === 'chinchon') {
      this.session.startLocalChinchon(name, this.localBotCount());
      void this.router.navigate(['/local/chinchon']);
      return;
    }

    if (this.selectedGame() === 'pocha') {
      this.session.startLocalPocha(name, this.localBotCount());
      void this.router.navigate(['/local/pocha']);
      return;
    }

    this.session.startLocalCinquillo(name, this.localBotCount(), this.localCabron());
    void this.router.navigate(['/local/cinquillo']);
  }

  async createOnlineRoom(): Promise<void> {
    const name = this.nickname().trim();
    if (name.length < 2) {
      await this.showToast('Introduce un apodo de al menos 2 caracteres.');
      return;
    }

    this.busy.set(true);
    const res = await this.session.createOnlineRoom(name, this.selectedGame(), {
      allowVoluntaryPass: this.localCabron(),
      turnTimerSeconds: 0,
    });
    this.busy.set(false);

    if (!res.ok) {
      await this.showToast(res.message);
      return;
    }

    void this.router.navigate(['/sala', res.roomCode]);
  }

  async joinOnlineRoom(): Promise<void> {
    const name = this.nickname().trim();
    const code = this.joinCode().trim().toUpperCase();
    if (name.length < 2) {
      await this.showToast('Introduce un apodo de al menos 2 caracteres.');
      return;
    }
    if (code.length < 4) {
      await this.showToast('Introduce un código de sala válido.');
      return;
    }

    this.busy.set(true);
    const res = await this.session.joinOnlineRoom(code, name);
    this.busy.set(false);

    if (!res.ok) {
      await this.showToast(res.message);
      return;
    }

    const status = this.session.roomState()?.status;
    if (status === 'PLAYING' || status === 'FINISHED') {
      void this.router.navigate(['/sala', res.roomCode, 'jugar']);
    } else {
      void this.router.navigate(['/sala', res.roomCode]);
    }
  }

  private async showToast(message: string): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2800,
      position: 'top',
      color: 'dark',
    });
    await toast.present();
  }
}
