import { Component, Input, inject } from '@angular/core';
import { ThemeService } from '../../../core/services/theme.service';

@Component({
  selector: 'app-seat-panel',
  standalone: true,
  template: `
    <div
      class="relative flex items-center justify-center"
      [class]="
        compact
          ? 'w-full'
          : 'gap-2 ' +
            (orientation === 'top'
              ? 'flex-col'
              : orientation === 'left'
                ? 'flex-row'
                : 'flex-row-reverse')
      "
    >
      <!-- Player Nameplate -->
      <div
        class="relative rounded-xl border transition-all flex items-center"
        [class]="
          (isCurrentTurn
            ? 'bg-gold-400/20 border-gold-400 shadow-lg ' + (compact ? '' : 'scale-[1.03]')
            : 'bg-black/35 border-white/15') +
          ' ' +
          (eliminated ? 'opacity-50' : '') +
          ' ' +
          (compact
            ? 'w-full min-w-0 px-2 py-1 gap-1.5'
            : 'px-2.5 py-1.5 gap-2 ' +
              (orientation === 'top' ? 'min-w-[120px]' : 'flex-col text-center min-w-[76px]'))
        "
      >
        @if (reaction) {
          <div
            class="absolute -bottom-5 left-1/2 -translate-x-1/2 z-30 px-2 py-0.5 rounded-full bg-white text-felt-950 font-bold text-[11px] sm:text-xs shadow-lg whitespace-nowrap animate-card-pop"
          >
            {{ reaction }}
          </div>
        }

        <div
          class="rounded-full bg-white/10 flex items-center justify-center font-bold shrink-0"
          [class]="compact ? 'w-6 h-6 text-[10px]' : 'w-7 h-7 text-xs'"
        >
          {{ isBot ? '🤖' : name.slice(0, 2).toUpperCase() }}
        </div>

        <div class="leading-tight min-w-0 flex-1">
          <div
            class="font-bold truncate"
            [class]="compact ? 'text-[11px]' : 'text-xs max-w-[84px]'"
          >
            {{ name }}
          </div>
          <div
            class="text-emerald-200/85 flex items-center gap-1"
            [class]="
              (compact ? 'text-[10px]' : 'text-[11px]') +
              (orientation !== 'top' && !compact ? ' justify-center' : '')
            "
          >
            @if (score !== null) {
              <span class="font-semibold">{{ score }} pts</span>
              @if (eliminated) {
                <span class="text-red-300 font-bold">· Fuera</span>
              }
            } @else {
              <span>
                {{
                  compact
                    ? '🃏 ' + cardCount
                    : cardCount + ' ' + (cardCount === 1 ? 'carta' : 'cartas')
                }}
              </span>
            }
            @if (disconnected) {
              <span class="text-amber-300" title="Desconectado">⚠</span>
            }
          </div>
          @if (badge) {
            <div
              class="text-[10px] font-bold text-amber-200/90 mt-0.5 truncate"
              [class]="compact ? '' : 'max-w-[110px]'"
            >
              {{ badge }}
            </div>
          }
        </div>
      </div>

      <!-- Rival Card Backs Fan / Stack (hidden in compact mobile strip to save vertical space) -->
      @if (!compact && cardCount > 0 && !eliminated) {
        @if (orientation === 'top' || compact) {
          <!-- Horizontal overlapping card backs -->
          <div class="flex items-center -space-x-4 sm:-space-x-3.5">
            @for (idx of visibleCardSlots; track idx) {
              <div
                class="w-7 h-10 sm:w-8 sm:h-11 rounded-md border shadow-sm flex items-center justify-center overflow-hidden shrink-0"
                [class]="cardBackClasses"
              >
                <div
                  class="w-full h-full m-0.5 rounded-sm border border-gold-400/35 bg-[radial-gradient(circle_at_center,_rgba(244,197,66,0.28)_1px,_transparent_1px)] [background-size:5px_5px] flex items-center justify-center"
                >
                  @if (themeService.isPirate()) {
                    <span class="text-lg sm:text-xl leading-none text-gold-400/90 select-none">
                      {{ themeService.theme().cardBackMonogram }}
                    </span>
                  } @else {
                    <svg
                      viewBox="0 0 24 32"
                      class="w-3.5 h-5 text-gold-400/75"
                      fill="none"
                      aria-hidden="true"
                    >
                      <polygon
                        points="12,3 20,16 12,29 4,16"
                        stroke="currentColor"
                        stroke-width="1.5"
                        fill="currentColor"
                        fill-opacity="0.15"
                      />
                      <circle cx="12" cy="16" r="2" fill="currentColor" />
                    </svg>
                  }
                </div>
              </div>
            }
            @if (overflowCount > 0) {
              <span
                class="ml-1.5 pl-1.5 text-[10px] font-extrabold text-gold-400 bg-black/50 px-1.5 py-0.5 rounded-full border border-gold-400/30"
              >
                +{{ overflowCount }}
              </span>
            }
          </div>
        } @else {
          <!-- Vertical rotated card backs for left/right table seats -->
          <div class="flex flex-col items-center -space-y-4">
            @for (idx of visibleCardSlots; track idx) {
              <div
                class="w-11 h-7 rounded-md border shadow-sm flex items-center justify-center overflow-hidden shrink-0"
                [class]="cardBackClasses"
              >
                <div
                  class="w-full h-full m-0.5 rounded-sm border border-gold-400/35 bg-[radial-gradient(circle_at_center,_rgba(244,197,66,0.28)_1px,_transparent_1px)] [background-size:5px_5px] flex items-center justify-center"
                >
                  @if (themeService.isPirate()) {
                    <span class="text-lg leading-none text-gold-400/90 select-none">
                      {{ themeService.theme().cardBackMonogram }}
                    </span>
                  } @else {
                    <svg
                      viewBox="0 0 32 24"
                      class="w-5 h-3.5 text-gold-400/75"
                      fill="none"
                      aria-hidden="true"
                    >
                      <polygon
                        points="16,4 29,12 16,20 3,12"
                        stroke="currentColor"
                        stroke-width="1.5"
                        fill="currentColor"
                        fill-opacity="0.15"
                      />
                      <circle cx="16" cy="12" r="2" fill="currentColor" />
                    </svg>
                  }
                </div>
              </div>
            }
            @if (overflowCount > 0) {
              <span
                class="mt-2 text-[10px] font-extrabold text-gold-400 bg-black/50 px-1.5 py-0.5 rounded-full border border-gold-400/30"
              >
                +{{ overflowCount }}
              </span>
            }
          </div>
        }
      }
    </div>
  `,
})
export class SeatPanelComponent {
  readonly themeService = inject(ThemeService);

  @Input({ required: true }) name!: string;
  @Input() isBot = false;
  @Input() cardCount = 0;
  @Input() score: number | null = null;
  @Input() badge: string | null = null;
  @Input() eliminated = false;
  @Input() isCurrentTurn = false;
  @Input() disconnected = false;
  @Input() reaction: string | null = null;
  @Input() orientation: 'top' | 'left' | 'right' = 'top';
  @Input() compact = false;

  private get maxVisible(): number {
    return this.compact ? 5 : 7;
  }

  get visibleCardSlots(): number[] {
    const count = Math.min(this.cardCount, this.maxVisible);
    return Array.from({ length: count }, (_, i) => i);
  }

  get overflowCount(): number {
    return Math.max(0, this.cardCount - this.maxVisible);
  }

  get cardBackClasses(): string {
    return this.themeService.isPirate()
      ? 'border-amber-500/80 bg-gradient-to-br from-amber-950 via-stone-900 to-slate-950'
      : 'border-gold-400/75 bg-gradient-to-br from-sky-900 via-indigo-950 to-slate-900';
  }
}
