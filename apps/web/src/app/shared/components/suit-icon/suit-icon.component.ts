import { Component, Input, inject } from '@angular/core';
import type { Suit } from '@cardgames/game-engine';
import { ThemeService } from '../../../core/services/theme.service';

@Component({
  selector: 'app-suit-icon',
  standalone: true,
  template: `
    @if (themeService.isPirate()) {
      @switch (suit) {
        <!-- DOBLONES (Oros pirata) -->
        @case ('oros') {
          <svg [attr.class]="sizeClass" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <circle cx="32" cy="32" r="24" fill="#eab308" stroke="#713f12" stroke-width="3.5" />
            <circle
              cx="32"
              cy="32"
              r="18"
              fill="#fde047"
              stroke="#a16207"
              stroke-width="2"
              stroke-dasharray="5 3"
            />
            <!-- Mini calavera en el doblón -->
            <circle cx="32" cy="29" r="8.5" fill="#92400e" />
            <rect x="27.5" y="35" width="9" height="5" rx="2" fill="#92400e" />
            <circle cx="29" cy="28.5" r="2" fill="#fde047" />
            <circle cx="35" cy="28.5" r="2" fill="#fde047" />
            <path d="M30 37.5h4" stroke="#fde047" stroke-width="1.5" stroke-linecap="round" />
          </svg>
        }
        <!-- JARRA DE GROG (Copas pirata) -->
        @case ('copas') {
          <svg [attr.class]="sizeClass" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <!-- Asa -->
            <path
              d="M44 26h6c3.5 0 6 2.8 6 6.5S53.5 39 50 39h-6"
              stroke="#78350f"
              stroke-width="4"
              stroke-linecap="round"
            />
            <!-- Espuma -->
            <path
              d="M15 21c0-4 3.5-7 7.5-7 1.8 0 3.4.6 4.7 1.7C28.8 13.5 31.3 12 34 12c4.5 0 8 3.2 8.5 7.4C45 20 46.5 22 46.5 24.5H15V21z"
              fill="#fef3c7"
              stroke="#92400e"
              stroke-width="2.5"
              stroke-linejoin="round"
            />
            <!-- Cuerpo de madera -->
            <path
              d="M16 24h29l-2 29c-.2 2.5-2.2 4-4.7 4H22.7c-2.5 0-4.5-1.5-4.7-4L16 24z"
              fill="#b45309"
              stroke="#451a03"
              stroke-width="3"
              stroke-linejoin="round"
            />
            <!-- Aros metálicos -->
            <path d="M16.8 33h27.4M17.6 46h25.8" stroke="#fbbf24" stroke-width="3" />
          </svg>
        }
        <!-- SABLE CURVO (Espadas pirata) -->
        @case ('espadas') {
          <svg [attr.class]="sizeClass" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <!-- Hoja curva de abordaje -->
            <path
              d="M48 8C34 14 23 26 20 42l8 3c3-12 11-22 23-29L48 8z"
              fill="#94a3b8"
              stroke="#0f172a"
              stroke-width="3"
              stroke-linejoin="round"
            />
            <path
              d="M46 12C35 18 27 28 24 41"
              stroke="#f1f5f9"
              stroke-width="2"
              stroke-linecap="round"
            />
            <!-- Guardamano dorado -->
            <path
              d="M14 40l19 7c-2 5-8 7-13 5s-8-7-6-12z"
              fill="#eab308"
              stroke="#713f12"
              stroke-width="2.5"
              stroke-linejoin="round"
            />
            <!-- Empuñadura -->
            <path d="M22 45l-5 10" stroke="#78350f" stroke-width="5" stroke-linecap="round" />
            <circle cx="16" cy="56" r="3" fill="#eab308" stroke="#713f12" stroke-width="1.8" />
          </svg>
        }
        <!-- CAÑÓN PIRATA (Bastos pirata) -->
        @case ('bastos') {
          <svg [attr.class]="sizeClass" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <!-- Mecha / chispa -->
            <path
              d="M16 20c-3-3-3-7 0-9"
              stroke="#f59e0b"
              stroke-width="2.5"
              stroke-linecap="round"
            />
            <circle cx="17" cy="10" r="3" fill="#ef4444" />
            <!-- Tubo del cañón -->
            <path
              d="M15 24l36-9c3-.8 6 1.5 6.5 4.8l1 5.2c.5 3.3-1.8 6.2-5 6.4L17 34c-3.2.2-6-2.3-6-5.5S12 24.7 15 24z"
              fill="#334155"
              stroke="#0f172a"
              stroke-width="3"
              stroke-linejoin="round"
            />
            <path d="M49 16l2.5 14.5" stroke="#94a3b8" stroke-width="2.5" stroke-linecap="round" />
            <!-- Cureña de madera -->
            <path
              d="M18 35h24l5 12H15l3-12z"
              fill="#92400e"
              stroke="#451a03"
              stroke-width="2.5"
              stroke-linejoin="round"
            />
            <!-- Rueda -->
            <circle cx="26" cy="48" r="8" fill="#b45309" stroke="#451a03" stroke-width="3" />
            <circle cx="26" cy="48" r="2.5" fill="#fbbf24" />
            <!-- Bala de cañón -->
            <circle cx="48" cy="50" r="6" fill="#1e293b" stroke="#0f172a" stroke-width="2.5" />
          </svg>
        }
      }
    } @else {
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
    }
  `,
})
export class SuitIconComponent {
  readonly themeService = inject(ThemeService);
  @Input({ required: true }) suit!: Suit;
  @Input() sizeClass = 'w-6 h-6';
}
