import type { Suit } from '@cardgames/game-engine';
import type { SupportedGameId } from '../../../core/models/session.models';

export interface GameRuleSection {
  readonly title: string;
  readonly items: readonly string[];
}

export interface GameRulesEntry {
  readonly id: SupportedGameId;
  readonly title: string;
  readonly subtitle: string;
  readonly suit: Suit;
  readonly meta: string;
  readonly objective: string;
  readonly sections: readonly GameRuleSection[];
  readonly tip: string;
}

export const GAME_RULES_LIST: readonly GameRulesEntry[] = [
  {
    id: 'cinquillo',
    title: 'Cinquillo',
    subtitle: 'Clásico y Cinquillo cabrón',
    suit: 'oros',
    meta: '2–4 jugadores · Baraja de 40 cartas',
    objective: 'Ser el primer jugador en colocar todas sus cartas sobre el tapete.',
    sections: [
      {
        title: 'Cómo se juega',
        items: [
          'Se reparten las 40 cartas entre todos los jugadores. Empieza quien tenga el 5 de Oros (5 de Doblones en tema Pirata).',
          'En tu turno debes colocar una carta en su palo correspondiente: cualquier 5 abre un palo nuevo.',
          'Una vez abierto un palo, en modo Clásico solo puedes colocar la carta inmediatamente superior o inferior a las ya puestas (tras el 7 sigue la Sota/10).',
          'Si no tienes ninguna carta válida para colocar, pasas turno.',
        ],
      },
      {
        title: 'Variante Cinquillo cabrón',
        items: [
          'Puedes jugar cualquier carta de un palo ya abierto aunque queden huecos: las cartas intermedias entre el extremo y la carta jugada quedan bloqueadas.',
          'También puedes pasar voluntariamente aunque tengas jugadas posibles para retener cartas clave.',
          'Si todos los jugadores pasan una ronda completa (bloqueo), el siguiente jugador con carta válida está obligado a jugar. Si nadie puede jugar, gana quien conserve menos cartas.',
        ],
      },
    ],
    tip: 'En modo Clásico conviene abrir los palos donde tienes extremos (Ases y Reyes) para no quedarte atascado al final.',
  },
  {
    id: 'mentiroso',
    title: 'El Mentiroso',
    subtitle: 'Faroles, memoria y nervios',
    suit: 'copas',
    meta: '2–4 jugadores · Baraja de 40 cartas',
    objective:
      'Quedarte sin cartas antes que los demás sin que te cacen mintiendo en tu última jugada.',
    sections: [
      {
        title: 'Desarrollo de la ronda',
        items: [
          'Si en algún momento reúnes las 4 cartas del mismo número (cuarteto), se descartan automáticamente fuera de la partida.',
          'Con la mesa limpia, el jugador en turno echa de 1 a 4 cartas boca abajo y declara qué número son (puede decir la verdad o mentir).',
          'Los siguientes jugadores deben echar de 1 a 4 cartas boca abajo declarando ese mismo número, o acusar al jugador anterior.',
        ],
      },
      {
        title: '¡Mentiroso! (Desafío)',
        items: [
          'Cualquier rival puede pulsar «¡Mentiroso!» sobre la última jugada. Las cartas echadas se destapan para todos.',
          'Si había alguna carta distinta al número declarado (era mentira), el acusado se lleva todo el montón y abre nueva ronda el acusador.',
          'Si todas las cartas coincidían (era verdad), el acusador se lleva todo el montón y abre nueva ronda el acusado.',
        ],
      },
      {
        title: 'Última jugada',
        items: [
          'Cuando un jugador se queda con 0 cartas, la partida se detiene para que el siguiente rival decida entre «Creerle» (gana la partida) o gritar «¡Mentiroso!» (si mentía, recoge el montón y sigue el juego).',
        ],
      },
    ],
    tip: 'Fíjate en cuántas cartas del mismo número ya tienes en tu mano o en los cuartetos descartados para detectar faroles imposibles.',
  },
  {
    id: 'chinchon',
    title: 'Chinchón',
    subtitle: 'Escaleras, tríos y puntuación',
    suit: 'espadas',
    meta: '2–4 jugadores · 7 cartas · Límite 100 pts',
    objective:
      'Formar ligas para cerrar rondas con los menos puntos posibles y ser el último jugador sin superar los 100 puntos.',
    sections: [
      {
        title: 'Tu turno',
        items: [
          'Al inicio de cada ronda cada jugador recibe 7 cartas (baraja de 40 cartas para 2–3 jugadores, 48 para 4) y se destapa una carta en Descartes.',
          'Primero roba 1 carta del Mazo o de Descartes (pasarás a tener 8 cartas).',
          'Después descarta 1 carta (no puedes descartar en el mismo turno la misma carta recién robada de Descartes). Puedes reordenar tu mano con las flechas o arrastrando.',
        ],
      },
      {
        title: 'Ligas válidas',
        items: [
          'Trío o cuarteto: 3 o 4 cartas del mismo número y distinto palo.',
          'Escalera: 3 o más cartas consecutivas del mismo palo (en baraja de 40 cartas, el 7 enlaza con la Sota/10).',
          '¡Chinchón!: Escalera completa de las 7 cartas del mismo palo — gana la partida al instante.',
        ],
      },
      {
        title: 'Cerrar ronda y puntos',
        items: [
          'Las cartas sin ligar suman su valor numérico (As = 1 … 9 = 9) y las figuras (Sota, Caballo y Rey) valen 10 puntos cada una.',
          'Puedes cerrar la ronda si tras tu descarte tus cartas sueltas suman 3 puntos o menos.',
          'Si cierras con 0 puntos (todas ligadas), restas -10 puntos. El resto de jugadores suma el valor de sus cartas sueltas; quien supere los 100 puntos queda eliminado.',
        ],
      },
    ],
    tip: 'Las cartas ligadas se resaltan con borde verde en tu mano para que veas al instante cuántos puntos sueltos te quedan.',
  },
  {
    id: 'pocha',
    title: 'La Pocha',
    subtitle: 'Subasta de bazas y triunfo',
    suit: 'bastos',
    meta: '2–4 jugadores · 9 rondas · Baraja de 40 cartas',
    objective:
      'Conseguir la mayor puntuación al final de las 9 rondas acertando exactamente cuántas bazas ganarás en cada una.',
    sections: [
      {
        title: 'Rondas y subasta',
        items: [
          'Se juegan 9 rondas con reparto de subida y bajada: 1, 2, 3, 4, 5, 4, 3, 2 y 1 cartas por jugador.',
          'La carta destapada del mazo (la pinta) determina el palo de triunfo de toda la ronda.',
          'Antes de jugar, cada jugador apuesta cuántas bazas hará. El repartidor (postre) habla último y tiene prohibido pedir el número que igualaría el total de apuestas con las bazas de la ronda.',
        ],
      },
      {
        title: 'Orden de cartas y reglas de baza',
        items: [
          'Fuerza de mayor a menor: As (1) > 3 > Rey (12) > Caballo (11) > Sota (10) > 7 > 6 > 5 > 4 > 2.',
          'Asistir y montar: debes jugar del palo de salida si tienes; si puedes superar la carta ganadora actual (y nadie ha fallado con triunfo), estás obligado a subir.',
          'Fallar: si no tienes del palo de salida, debes jugar triunfo (o pisar un triunfo anterior con uno mayor si puedes). Si tampoco puedes, juega cualquier carta.',
        ],
      },
      {
        title: 'Puntuación',
        items: [
          'Si aciertas tu apuesta exacta: +10 puntos + 5 puntos por cada baza ganada.',
          'Si fallas (por exceso o por defecto): -5 puntos por cada baza de diferencia.',
        ],
      },
    ],
    tip: 'Las cartas legales se iluminan automáticamente en tu turno para respetar siempre las reglas de asistir, montar y fallar.',
  },
];

export const GAME_RULES_BY_ID: Readonly<Record<SupportedGameId, GameRulesEntry>> = {
  cinquillo: GAME_RULES_LIST[0]!,
  mentiroso: GAME_RULES_LIST[1]!,
  chinchon: GAME_RULES_LIST[2]!,
  pocha: GAME_RULES_LIST[3]!,
};
