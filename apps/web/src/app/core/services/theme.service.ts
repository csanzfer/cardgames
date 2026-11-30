import { Injectable, computed, signal } from '@angular/core';
import type { Suit } from '@cardgames/game-engine';

export type DeckThemeId = 'classic' | 'pirate';

export interface ThemeReaction {
  readonly id: string;
  readonly label: string;
}

export interface DeckThemeDefinition {
  readonly id: DeckThemeId;
  readonly name: string;
  readonly badge: string;
  readonly suitLabels: Readonly<Record<Suit, string>>;
  readonly figureLabels: Readonly<Partial<Record<number, string>>>;
  readonly figureImages: Readonly<Partial<Record<number, string>>>;
  readonly reactions: readonly ThemeReaction[];
  readonly cardBackMonogram: string;
}

const THEME_STORAGE_KEY = 'cardgames_deck_theme';

export const DECK_THEMES: Record<DeckThemeId, DeckThemeDefinition> = {
  classic: {
    id: 'classic',
    name: 'Clásica',
    badge: 'Baraja Española',
    suitLabels: {
      oros: 'Oros',
      copas: 'Copas',
      espadas: 'Espadas',
      bastos: 'Bastos',
    },
    figureLabels: {
      1: 'AS',
      10: 'SOTA',
      11: 'CAB.',
      12: 'REY',
    },
    figureImages: {},
    reactions: [
      { id: '👏', label: 'Aplauso' },
      { id: '🔥', label: 'Fuego' },
      { id: '😅', label: 'Uf' },
      { id: '😈', label: 'Cabrón' },
      { id: '😤', label: 'Bloqueado' },
      { id: '¡Buena!', label: '¡Buena!' },
    ],
    cardBackMonogram: 'BC',
  },
  pirate: {
    id: 'pirate',
    name: 'Pirata',
    badge: 'Edición Pirata',
    suitLabels: {
      oros: 'Doblones',
      copas: 'Grog',
      espadas: 'Sables',
      bastos: 'Cañones',
    },
    figureLabels: {
      1: 'AS',
      10: 'COC.',
      11: 'TIM.',
      12: 'CAP.',
    },
    figureImages: {
      10: 'themes/pirate/pirate-cook.jpg',
      11: 'themes/pirate/pirate-helmsman.jpg',
      12: 'themes/pirate/pirate-captain.jpg',
    },
    reactions: [
      { id: '🏴‍☠️', label: 'Bandera' },
      { id: '🍺', label: 'Grog' },
      { id: '💰', label: 'Doblones' },
      { id: '🦜', label: 'Loro' },
      { id: '⚓', label: 'Ancla' },
      { id: '¡Al abordaje!', label: '¡Al abordaje!' },
    ],
    cardBackMonogram: '☠',
  },
};

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly themeId = signal<DeckThemeId>(this.readInitialTheme());
  readonly theme = computed(() => DECK_THEMES[this.themeId()]);
  readonly isPirate = computed(() => this.themeId() === 'pirate');

  setTheme(id: DeckThemeId): void {
    this.themeId.set(id);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, id);
    } catch {
      // Ignore storage restrictions
    }
  }

  toggleTheme(): void {
    this.setTheme(this.themeId() === 'classic' ? 'pirate' : 'classic');
  }

  suitLabel(suit: Suit): string {
    return this.theme().suitLabels[suit];
  }

  private readInitialTheme(): DeckThemeId {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'pirate' || saved === 'classic') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'classic';
  }
}
