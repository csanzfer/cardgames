import { Component, Input } from '@angular/core';
import type { Suit } from '@cardgames/game-engine';

@Component({
  selector: 'app-suit-icon',
  standalone: true,
  template: `
    @switch (suit) {
      @case ('oros') {
        <svg [attr.class]="sizeClass" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <circle cx="32" cy="32" r="24" fill="#f4c542" stroke="#9a6b06" stroke-width="3.5" />
          <circle cx="32" cy="32" r="16" fill="#fde083" stroke="#b8830d" stroke-width="2" />
          <path
            d="M32 19l3.2 8.8L44 31l-8.8 3.2L32 43l-3.2-8.8L20 31l8.8-3.2L32 19z"
            fill="#b8830d"
          />
        </svg>
      }
      @case ('copas') {
        <svg [attr.class]="sizeClass" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <path
            d="M17 12h30l-3 17c-1 7-6 12-12 12s-11-5-12-12l-3-17z"
            fill="#dc2626"
            stroke="#7f1d1d"
            stroke-width="3"
            stroke-linejoin="round"
          />
          <rect
            x="28.5"
            y="40"
            width="7"
            height="12"
            rx="2"
            fill="#e0a91f"
            stroke="#7f1d1d"
            stroke-width="2.5"
          />
          <path
            d="M19 54c0-3 5.5-5 13-5s13 2 13 5v2H19v-2z"
            fill="#dc2626"
            stroke="#7f1d1d"
            stroke-width="2.5"
          />
          <path d="M22 18h20" stroke="#fde083" stroke-width="2.5" stroke-linecap="round" />
        </svg>
      }
      @case ('espadas') {
        <svg [attr.class]="sizeClass" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <path
            d="M32 7l7 11-3.5 27h-7L25 18 32 7z"
            fill="#38bdf8"
            stroke="#0c4a6e"
            stroke-width="3"
            stroke-linejoin="round"
          />
          <path d="M32 11v33" stroke="#e0f2fe" stroke-width="2" stroke-linecap="round" />
          <rect
            x="17"
            y="42"
            width="30"
            height="5.5"
            rx="2.75"
            fill="#e0a91f"
            stroke="#78350f"
            stroke-width="2.5"
          />
          <rect
            x="29"
            y="47.5"
            width="6"
            height="9"
            rx="2"
            fill="#0369a1"
            stroke="#0c4a6e"
            stroke-width="2"
          />
          <circle cx="32" cy="57.5" r="3" fill="#e0a91f" stroke="#78350f" stroke-width="1.8" />
        </svg>
      }
      @case ('bastos') {
        <svg [attr.class]="sizeClass" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <path
            d="M27 11c0-3 2.5-5 5-5s5 2 5 5l3 39c0 4-3.5 7-8 7s-8-3-8-7l3-39z"
            fill="#16a34a"
            stroke="#14532d"
            stroke-width="3"
            stroke-linejoin="round"
          />
          <path
            d="M26 23l12-3M25 36l14-3M25 48l14-3"
            stroke="#bbf7d0"
            stroke-width="2.2"
            stroke-linecap="round"
          />
          <circle cx="39" cy="18" r="3" fill="#22c55e" stroke="#14532d" stroke-width="1.8" />
          <circle cx="24" cy="30" r="3" fill="#22c55e" stroke="#14532d" stroke-width="1.8" />
        </svg>
      }
    }
  `,
})
export class SuitIconComponent {
  @Input({ required: true }) suit!: Suit;
  @Input() sizeClass = 'w-6 h-6';
}
