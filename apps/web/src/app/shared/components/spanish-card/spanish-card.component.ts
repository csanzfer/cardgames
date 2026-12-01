import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import type { Card, Suit } from '@cardgames/game-engine';
import { NativeBridgeService } from '../../../core/services/native-bridge.service';
import { ThemeService } from '../../../core/services/theme.service';
import { SuitIconComponent } from '../suit-icon/suit-icon.component';

const CLASSIC_SUIT_ACCENT: Record<Suit, string> = {
  oros: 'text-amber-700 border-amber-400/70',
  copas: 'text-red-700 border-red-400/70',
  espadas: 'text-sky-800 border-sky-400/70',
  bastos: 'text-emerald-800 border-emerald-400/70',
};

const PIRATE_SUIT_ACCENT: Record<Suit, string> = {
  oros: 'text-amber-800 border-amber-500/80',
  copas: 'text-orange-900 border-amber-700/75',
  espadas: 'text-slate-800 border-slate-500/80',
  bastos: 'text-stone-800 border-stone-600/80',
};

@Component({
  selector: 'app-spanish-card',
  standalone: true,
  imports: [SuitIconComponent],
  template: `
    @if (faceDown) {
      <div
        class="relative select-none rounded-xl border-2 shadow-card flex items-center justify-center overflow-hidden"
        [class]="
          dimensionsClass +
          ' ' +
          (themeService.isPirate()
            ? 'border-amber-500/85 bg-gradient-to-br from-amber-950 via-stone-900 to-slate-950'
            : 'border-gold-400/80 bg-gradient-to-br from-sky-900 via-indigo-950 to-slate-900')
        "
      >
        <div
          class="absolute inset-1.5 rounded-lg border border-gold-400/40 bg-[radial-gradient(circle_at_center,_rgba(244,197,66,0.25)_1px,_transparent_1px)] [background-size:8px_8px]"
        ></div>
        @if (themeService.isPirate()) {
          <span
            class="relative text-gold-400 font-serif font-bold leading-none select-none"
            [class]="pirateBackIconClass"
          >
            {{ themeService.theme().cardBackMonogram }}
          </span>
        } @else {
          <!-- Classic ornamental diamond filigree motif -->
          <svg
            viewBox="0 0 40 56"
            class="relative text-gold-400/80 pointer-events-none select-none"
            [class]="classicBackMotifClass"
            fill="none"
            aria-hidden="true"
          >
            <polygon
              points="20,4 35,28 20,52 5,28"
              stroke="currentColor"
              stroke-width="1.5"
              fill="currentColor"
              fill-opacity="0.12"
            />
            <polygon
              points="20,12 29,28 20,44 11,28"
              stroke="currentColor"
              stroke-width="1.2"
              fill="none"
            />
            <circle cx="20" cy="28" r="3" fill="currentColor" />
            <circle cx="20" cy="9" r="1.2" fill="currentColor" />
            <circle cx="20" cy="47" r="1.2" fill="currentColor" />
            <circle cx="9" cy="28" r="1.2" fill="currentColor" />
            <circle cx="31" cy="28" r="1.2" fill="currentColor" />
          </svg>
        }
      </div>
    } @else if (card) {
      <button
        type="button"
        [disabled]="!interactive"
        (click)="onCardClick()"
        class="group relative select-none rounded-xl border-2 transition-all duration-150 flex flex-col justify-between p-1 sm:p-1.5 text-left touch-manipulation"
        [class]="
          dimensionsClass +
          ' ' +
          cardSurfaceClass +
          ' ' +
          suitAccent +
          ' ' +
          (playable
            ? 'shadow-card-playable -translate-y-1.5 cursor-pointer hover:-translate-y-2.5 active:scale-95 ring-2 ring-gold-400'
            : dimmed
              ? 'opacity-55 shadow-card cursor-default'
              : 'shadow-card cursor-default')
        "
        [attr.aria-label]="ariaLabel"
      >
        <!-- Top-left corner index -->
        <div class="flex items-center justify-between leading-none z-10">
          <span class="font-serif font-extrabold" [class]="rankFontClass">{{ card.rank }}</span>
          <app-suit-icon [suit]="card.suit" [sizeClass]="cornerIconClass" />
        </div>

        <!-- Center emblem or detailed pirate figure artwork -->
        <div class="flex flex-col items-center justify-center my-auto overflow-hidden">
          @if (figureImage) {
            <img
              [src]="figureImage"
              [alt]="ariaLabel"
              class="object-contain rounded-md pointer-events-none select-none"
              [class]="figureImgClass"
            />
          } @else {
            <app-suit-icon [suit]="card.suit" [sizeClass]="centerIconClass" />
            @if (figureLabel && size !== 'xs') {
              <span
                class="mt-0.5 text-[9px] font-bold tracking-wider uppercase px-1 py-0.5 rounded bg-black/5"
              >
                {{ figureLabel }}
              </span>
            }
          }
        </div>

        <!-- Bottom-right inverted corner index -->
        <div class="flex items-center justify-between leading-none rotate-180 z-10">
          <span class="font-serif font-extrabold" [class]="rankFontClass">{{ card.rank }}</span>
          <app-suit-icon [suit]="card.suit" [sizeClass]="cornerIconClass" />
        </div>
      </button>
    }
  `,
})
export class SpanishCardComponent {
  readonly themeService = inject(ThemeService);
  private readonly nativeBridge = inject(NativeBridgeService);

  @Input() card: Card | null = null;
  @Input() faceDown = false;
  @Input() playable = false;
  @Input() dimmed = false;
  @Input() interactive = false;
  @Input() size: 'xs' | 'sm' | 'md' = 'md';

  @Output() cardSelected = new EventEmitter<Card>();

  get cardSurfaceClass(): string {
    return this.themeService.isPirate() ? 'bg-[#fbf3dc]' : 'bg-[#fffdf7]';
  }

  get suitAccent(): string {
    if (!this.card) return 'border-slate-300 text-slate-800';
    return this.themeService.isPirate()
      ? PIRATE_SUIT_ACCENT[this.card.suit]
      : CLASSIC_SUIT_ACCENT[this.card.suit];
  }

  get figureLabel(): string | null {
    if (!this.card) return null;
    return this.themeService.theme().figureLabels[this.card.rank] ?? null;
  }

  get figureImage(): string | null {
    if (!this.card) return null;
    return this.themeService.theme().figureImages[this.card.rank] ?? null;
  }

  get ariaLabel(): string {
    if (!this.card) return 'Carta';
    const suitName = this.themeService.suitLabel(this.card.suit);
    return `${this.card.rank} de ${suitName}`;
  }

  get dimensionsClass(): string {
    switch (this.size) {
      case 'xs':
        return 'w-11 h-16';
      case 'sm':
        return 'w-14 h-20';
      case 'md':
      default:
        return 'w-[68px] h-[102px] sm:w-[78px] sm:h-[116px]';
    }
  }

  get rankFontClass(): string {
    switch (this.size) {
      case 'xs':
        return 'text-[11px]';
      case 'sm':
        return 'text-xs';
      case 'md':
      default:
        return 'text-sm sm:text-base';
    }
  }

  get cornerIconClass(): string {
    switch (this.size) {
      case 'xs':
        return 'w-3 h-3';
      case 'sm':
        return 'w-3.5 h-3.5';
      case 'md':
      default:
        return 'w-4 h-4';
    }
  }

  get centerIconClass(): string {
    switch (this.size) {
      case 'xs':
        return 'w-5 h-5';
      case 'sm':
        return 'w-6 h-6';
      case 'md':
      default:
        return 'w-8 h-8 sm:w-9 sm:h-9';
    }
  }

  get figureImgClass(): string {
    switch (this.size) {
      case 'xs':
        return 'w-8 h-8';
      case 'sm':
        return 'w-10 h-10';
      case 'md':
      default:
        return 'w-12 h-12 sm:w-[60px] sm:h-[60px]';
    }
  }

  get pirateBackIconClass(): string {
    switch (this.size) {
      case 'xs':
        return 'text-[1.8em]';
      case 'sm':
        return 'text-[2.6em]';
      case 'md':
      default:
        return 'text-[4em]';
    }
  }

  get classicBackMotifClass(): string {
    switch (this.size) {
      case 'xs':
        return 'w-6 h-8';
      case 'sm':
        return 'w-8 h-11';
      case 'md':
      default:
        return 'w-10 h-14 sm:w-12 sm:h-16';
    }
  }

  onCardClick(): void {
    if (this.interactive && this.card) {
      void this.nativeBridge.hapticCardPlay();
      this.cardSelected.emit(this.card);
    }
  }
}
