import { Component, EventEmitter, Input, Output } from '@angular/core';
import type { Card, Suit } from '@cardgames/game-engine';
import { SuitIconComponent } from '../suit-icon/suit-icon.component';

const SUIT_ACCENT: Record<Suit, string> = {
  oros: 'text-amber-700 border-amber-400/70',
  copas: 'text-red-700 border-red-400/70',
  espadas: 'text-sky-800 border-sky-400/70',
  bastos: 'text-emerald-800 border-emerald-400/70',
};

const FIGURE_LABEL: Partial<Record<number, string>> = {
  1: 'AS',
  10: 'SOTA',
  11: 'CAB.',
  12: 'REY',
};

@Component({
  selector: 'app-spanish-card',
  standalone: true,
  imports: [SuitIconComponent],
  template: `
    @if (faceDown) {
      <div
        class="relative select-none rounded-xl border-2 border-gold-400/80 bg-gradient-to-br from-sky-900 via-indigo-950 to-slate-900 shadow-card flex items-center justify-center overflow-hidden"
        [class]="dimensionsClass"
      >
        <div
          class="absolute inset-1.5 rounded-lg border border-gold-400/40 bg-[radial-gradient(circle_at_center,_rgba(244,197,66,0.25)_1px,_transparent_1px)] [background-size:8px_8px]"
        ></div>
        <span class="relative text-gold-400 font-serif font-bold text-sm">BC</span>
      </div>
    } @else if (card) {
      <button
        type="button"
        [disabled]="!interactive"
        (click)="onCardClick()"
        class="group relative select-none rounded-xl bg-[#fffdf7] border-2 transition-all duration-150 flex flex-col justify-between p-1.5 text-left"
        [class]="
          dimensionsClass +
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
        <div class="flex items-center justify-between leading-none">
          <span class="font-serif font-extrabold" [class]="rankFontClass">{{ card.rank }}</span>
          <app-suit-icon [suit]="card.suit" [sizeClass]="cornerIconClass" />
        </div>

        <!-- Center emblem -->
        <div class="flex flex-col items-center justify-center my-auto">
          <app-suit-icon [suit]="card.suit" [sizeClass]="centerIconClass" />
          @if (figureLabel && size !== 'xs') {
            <span
              class="mt-0.5 text-[9px] font-bold tracking-wider uppercase px-1 py-0.2 rounded bg-black/5"
            >
              {{ figureLabel }}
            </span>
          }
        </div>

        <!-- Bottom-right inverted corner index -->
        <div class="flex items-center justify-between leading-none rotate-180">
          <span class="font-serif font-extrabold" [class]="rankFontClass">{{ card.rank }}</span>
          <app-suit-icon [suit]="card.suit" [sizeClass]="cornerIconClass" />
        </div>
      </button>
    }
  `,
})
export class SpanishCardComponent {
  @Input() card: Card | null = null;
  @Input() faceDown = false;
  @Input() playable = false;
  @Input() dimmed = false;
  @Input() interactive = false;
  @Input() size: 'xs' | 'sm' | 'md' = 'md';

  @Output() cardSelected = new EventEmitter<Card>();

  get suitAccent(): string {
    return this.card ? SUIT_ACCENT[this.card.suit] : 'border-slate-300 text-slate-800';
  }

  get figureLabel(): string | null {
    return this.card ? (FIGURE_LABEL[this.card.rank] ?? null) : null;
  }

  get ariaLabel(): string {
    if (!this.card) return 'Carta';
    return `${this.card.rank} de ${this.card.suit}`;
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

  onCardClick(): void {
    if (this.interactive && this.card) {
      this.cardSelected.emit(this.card);
    }
  }
}
