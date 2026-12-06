import {
  Component,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  Output,
  inject,
  signal,
} from '@angular/core';
import type { SupportedGameId } from '../../../core/models/session.models';
import { ThemeService } from '../../../core/services/theme.service';
import { SuitIconComponent } from '../suit-icon/suit-icon.component';
import { GAME_RULES_BY_ID, GAME_RULES_LIST, type GameRulesEntry } from './game-rules.data';

@Component({
  selector: 'app-rules-modal',
  standalone: true,
  imports: [SuitIconComponent],
  template: `
    @if (open) {
      <div
        class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="'Reglas de ' + currentRules.title"
        (click)="onBackdropClick($event)"
      >
        <div
          class="w-full max-w-xl max-h-[88vh] rounded-3xl border-2 border-gold-400/80 text-white shadow-2xl flex flex-col overflow-hidden animate-card-pop"
          [class]="themeService.isPirate() ? 'bg-[#10233b]' : 'bg-felt-900'"
        >
          <!-- Modal Header -->
          <div
            class="px-5 py-4 bg-black/30 border-b border-white/10 flex items-start justify-between gap-3 shrink-0"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div
                class="w-11 h-11 rounded-2xl bg-black/35 border border-white/15 flex items-center justify-center shrink-0"
              >
                <app-suit-icon [suit]="currentRules.suit" sizeClass="w-6 h-6" />
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <h2 class="text-lg sm:text-xl font-extrabold text-gold-400 leading-tight">
                    Reglas · {{ currentRules.title }}
                  </h2>
                </div>
                <p class="text-xs text-emerald-100/75 mt-0.5">{{ currentRules.meta }}</p>
              </div>
            </div>

            <button
              type="button"
              (click)="close()"
              aria-label="Cerrar reglas"
              class="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white/85 hover:text-white font-bold text-sm flex items-center justify-center shrink-0 transition"
            >
              ✕
            </button>
          </div>

          <!-- Optional Game Switcher Tabs (Home) -->
          @if (allowGameSwitch) {
            <div
              class="px-4 py-2.5 bg-black/20 border-b border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0"
            >
              @for (entry of allGames; track entry.id) {
                <button
                  type="button"
                  (click)="activeGameId.set(entry.id)"
                  class="px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-1.5 shrink-0"
                  [class]="
                    activeGameId() === entry.id
                      ? 'bg-gold-400 text-felt-950 shadow'
                      : 'bg-white/10 text-emerald-100/85 hover:bg-white/20'
                  "
                >
                  <app-suit-icon [suit]="entry.suit" sizeClass="w-3.5 h-3.5" />
                  <span>{{ entry.title }}</span>
                </button>
              }
            </div>
          }

          <!-- Scrollable Rules Body -->
          <div class="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            <!-- Objective Banner -->
            <div class="rounded-2xl bg-gold-400/15 border border-gold-400/35 px-4 py-3 space-y-1">
              <div class="text-[11px] font-extrabold uppercase tracking-wider text-gold-300">
                Objetivo
              </div>
              <p class="text-sm text-white/95 leading-relaxed">
                {{ currentRules.objective }}
              </p>
            </div>

            <!-- Rule Sections -->
            @for (section of currentRules.sections; track section.title) {
              <section class="rounded-2xl bg-black/25 border border-white/10 px-4 py-3.5 space-y-2">
                <h3 class="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
                  {{ section.title }}
                </h3>
                <ul class="space-y-1.5 text-xs sm:text-sm text-emerald-50/90 leading-relaxed">
                  @for (item of section.items; track $index) {
                    <li class="flex items-start gap-2">
                      <span class="text-gold-400 font-bold leading-relaxed shrink-0">•</span>
                      <span>{{ item }}</span>
                    </li>
                  }
                </ul>
              </section>
            }

            <!-- Tip -->
            <div
              class="rounded-2xl bg-emerald-500/10 border border-emerald-400/25 px-4 py-3 text-xs sm:text-sm text-emerald-100/90 leading-relaxed"
            >
              <strong class="text-emerald-300">💡 Consejo:</strong> {{ currentRules.tip }}
            </div>
          </div>

          <!-- Modal Footer -->
          <div class="px-5 py-3.5 bg-black/30 border-t border-white/10 flex justify-end shrink-0">
            <button
              type="button"
              (click)="close()"
              class="px-5 py-2.5 rounded-xl bg-gold-400 hover:bg-gold-500 text-felt-950 font-extrabold text-sm shadow transition"
            >
              Entendido
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class RulesModalComponent implements OnChanges {
  readonly themeService = inject(ThemeService);
  readonly allGames = GAME_RULES_LIST;

  @Input() open = false;
  @Input() gameId: SupportedGameId = 'cinquillo';
  @Input() allowGameSwitch = false;

  @Output() closed = new EventEmitter<void>();

  readonly activeGameId = signal<SupportedGameId>('cinquillo');

  ngOnChanges(): void {
    this.activeGameId.set(this.gameId);
  }

  get currentRules(): GameRulesEntry {
    return GAME_RULES_BY_ID[this.activeGameId()];
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.open) {
      this.close();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }

  close(): void {
    this.closed.emit();
  }
}
