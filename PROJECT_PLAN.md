# Baraja Clásica — Documento de Diseño Técnico y Hoja de Ruta

> **Objetivo:** Aplicación híbrida (Web-first PWA + futura compilación nativa con Capacitor) para jugar a juegos clásicos de la baraja española (**Cinquillo**, **Mentiroso**, **Chinchón**, **La Pocha**, etc.) contra amigos mediante enlace compartible o contra la máquina (bots).

---

## 1. Decisiones Técnicas Acordadas

| Área                    | Decisión                                                                                                                   | Motivo                                                                                                                                      |
| :---------------------- | :------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ |
| **MVP inicial**         | **Cinquillo** completo (clásico + variante _Cinquillo cabrón_)                                                             | Reglas deterministas ideales para validar salas, reconexión, bots y tapete antes de añadir faroles o bazas.                                 |
| **Plataforma**          | **Web-first (PWA)** responsive orientada a móvil → **Capacitor** (iOS/Android) tras el MVP                                 | Compartir un enlace por WhatsApp exige entrada inmediata sin descargas; Capacitor reutiliza el 100 % del código después.                    |
| **Lenguaje**            | **TypeScript** end-to-end en monorepo                                                                                      | Permite compartir tipos, baraja, motor de reglas y bots entre frontend (modo offline) y backend (modo online).                              |
| **Frontend**            | **Angular + Ionic + Tailwind CSS**                                                                                         | Ionic aporta navegación, modales y toasts listos para móvil; Tailwind permite diseñar el tapete y las cartas con estética de juego de mesa. |
| **Backend**             | **NestJS + Socket.io**                                                                                                     | Arquitectura muy familiar desde Angular, servidor autoritativo en tiempo real y fácil de escalar a API REST / cuentas.                      |
| **Usuarios y BD (MVP)** | Invitados con apodo + `sessionToken` en `localStorage`; salas en memoria (sin BD en el MVP)                                | Cero fricción para entrar por enlace y menor complejidad inicial.                                                                           |
| **Modos de juego**      | Online por enlace (con bots para rellenar huecos) + **Solo contra bots en local (offline)**                                | El mismo motor `game-engine` corre en servidor y en navegador.                                                                              |
| **Arte de cartas**      | **Baraja española en SVG propia y moderna** (Oros, Copas, Espadas, Bastos)                                                 | Ligera, nítida en cualquier resolución móvil y sin problemas de licencias.                                                                  |
| **Experiencia en sala** | Temporizador de turno opcional (30s / sin límite), ventana de reconexión de 60s (sustitución por bot) y reacciones rápidas | Evita bloqueos por desconexiones en móvil sin necesidad de moderar chat libre.                                                              |

---

## 2. Estructura del Monorepo

```text
cardgames/
├── package.json                 # npm workspaces + scripts globales
├── tsconfig.base.json           # Configuración TypeScript compartida
├── PROJECT_PLAN.md              # Este documento (diseño y progreso)
├── packages/
│   └── game-engine/             # Lógica pura en TypeScript (sin dependencias de framework)
│       ├── src/
│       │   ├── core/            # Baraja española, tipos comunes, interfaz GameEngine
│       │   ├── games/
│       │   │   └── cinquillo/   # Reglas, estado, validaciones, vistas y bots del Cinquillo
│       │   └── index.ts
│       └── test/                # Tests unitarios (Vitest)
├── apps/
│   ├── server/                  # NestJS + Socket.io
│   │   └── src/
│   │       ├── rooms/           # Gestión de salas en memoria, códigos cortos, ciclo de vida
│   │       ├── gateway/         # WebSocket Gateway (eventos, validación, broadcast)
│   │       ├── timers/          # Temporizadores de turno y ventana de reconexión (60s)
│   │       └── bots/            # Ejecución de bots en servidor (con retardo natural)
│   └── web/                     # Angular + Ionic + Tailwind CSS (PWA)
│       └── src/app/
│           ├── core/            # Adaptadores de sesión (OnlineSocket vs LocalOffline), auth invitado
│           ├── shared/          # Componentes reutilizables: baraja SVG, cartas, avatares, reacciones
│           └── features/
│               ├── home/        # Selección de juego y modo (Online / Solo contra bots)
│               ├── lobby/       # Sala de espera, enlace compartible, config de reglas y bots
│               └── table/       # Tapete de juego, mano del jugador, animaciones y marcador
└── docs/                        # Documentación adicional futura (reglas de nuevos juegos, despliegue)
```

---

## 3. Arquitectura del Motor de Juegos (`packages/game-engine`)

### 3.1 Modelo de Baraja Española

```ts
export type Suit = 'oros' | 'copas' | 'espadas' | 'bastos';

// Baraja de 40 cartas: 1..7, 10 (Sota), 11 (Caballo), 12 (Rey)
// Baraja de 48 cartas: añade 8 y 9
export type CardRank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export interface Card {
  id: string; // ej. "oros-5"
  suit: Suit;
  rank: CardRank;
}
```

### 3.2 Contrato Genérico `GameEngine`

Todos los juegos (Cinquillo hoy; Mentiroso, Chinchón y La Pocha después) implementan la misma interfaz pura e inmutable. Esto garantiza que el servidor sea **autoritativo** y que cada jugador solo reciba la información que le corresponde ver.

```ts
export interface GameEngine<TState, TView, TAction, TConfig> {
  readonly gameId: 'cinquillo' | 'mentiroso' | 'chinchon' | 'pocha';

  init(players: EnginePlayer[], config: TConfig, seed?: number): TState;
  getValidActions(state: TState, playerId: string): TAction[];
  applyAction(state: TState, playerId: string, action: TAction): TState;
  getPlayerView(state: TState, playerId: string): TView;
  isGameOver(state: TState): boolean;
  getResult(state: TState): GameResult | null;
}

export interface BotStrategy<TView, TAction> {
  chooseAction(view: TView, validActions: TAction[]): TAction;
}
```

### 3.3 Reglas del Cinquillo (MVP)

- **Baraja:** 40 cartas (1–7, 10, 11, 12 en los 4 palos).
- **Jugadores:** 2 a 4 (humanos y/o bots). Todas las cartas se reparten equitativamente (en 3 jugadores se reparten 13, 13 y 14, o se descarta una carta; criterio estándar: repartir las 40 cartas completas y quien tenga el 5 de Oros empieza).
- **Inicio:** El jugador con el **5 de Oros** está obligado a jugarlo en el primer turno.
- **Colocación válida:**
  - Cualquier **5** de un palo aún no abierto.
  - La carta inmediatamente inferior o superior a los extremos ya colocados de un palo abierto (secuencia: `1 - 2 - 3 - 4 - [5] - 6 - 7 - 10 - 11 - 12`, donde el 10 sigue directamente al 7 en baraja de 40).
- **Regla de pasar:**
  - **Modo Clásico (`allowVoluntaryPass: false`):** obligatorio jugar si existe al menos una carta válida; solo se permite `PASS` cuando no hay jugadas posibles.
  - **Variante «Cinquillo cabrón» (`allowVoluntaryPass: true`):** el jugador puede elegir `PASS` voluntariamente aunque tenga cartas jugables (salvo en el turno 1 con el 5 de Oros, o si todos los jugadores pasan consecutivamente — en cuyo caso se fuerza jugar para evitar bloqueo infinito).
- **Victoria:** Gana el primer jugador que se queda sin cartas en la mano.

### 3.4 Heurística de Bots del Cinquillo

- En **modo clásico:** priorizar cartas de palos donde el bot tiene extremos alejados del 5 (para desbloquear sus propias cartas), evitar abrir palos donde solo tiene el 5 si tiene otras jugadas, y preferir continuar escaleras donde posee cartas consecutivas.
- En **modo cabrón:** evaluar si pasar bloquea a los rivales cuando el bot retiene un 5 o un extremo clave sin perjudicar demasiado su propia mano.
- **Naturalidad:** en partidas online y offline, cada jugada de bot se ejecuta tras un retardo artificial aleatorio de `700–1300 ms`.

---

## 4. Protocolo en Tiempo Real (`apps/server`)

### 4.1 Ciclo de Vida de una Sala

1. **`WAITING` (Lobby):** el anfitrión crea la sala, recibe un código corto de 4–6 caracteres (`/sala/K7P2`), configura variante (`clásico` / `cabrón`), temporizador (`30s` / `sin límite`) y añade o quita bots.
2. **`PLAYING` (En partida):** el motor genera `ServerGameState` y el servidor emite a cada socket su `PlayerView` filtrada.
3. **`FINISHED` (Terminada):** muestra clasificación final y permite iniciar revancha rápida con los mismos jugadores.

### 4.2 Reconexión y Temporizadores

- Cada jugador recibe al entrar un `sessionToken` guardado en `localStorage`.
- Si pierde la conexión en plena partida:
  - Su estado pasa a `DISCONNECTED` y arranca una **ventana de reconexión de 60 segundos**.
  - Si vuelve dentro de los 60s con su `sessionToken`, recupera su asiento y recibe el estado actual al instante.
  - Si pasan los 60s, un **bot toma su asiento** automáticamente para que la partida continúe sin bloquear al resto (si el jugador regresa más tarde, puede recuperar el control de su asiento).
- Si el **temporizador de turno (30s)** está activado y expira, el servidor ejecuta una jugada automática (usando la heurística del bot o `PASS`).

### 4.3 Eventos WebSocket (Socket.io)

| Dirección          | Evento               | Payload principal                           | Descripción                                                  |
| :----------------- | :------------------- | :------------------------------------------ | :----------------------------------------------------------- |
| Cliente → Servidor | `room:create`        | `{ nickname, gameId, config }`              | Crea sala y devuelve `roomCode` y `sessionToken`.            |
| Cliente → Servidor | `room:join`          | `{ roomCode, nickname, sessionToken? }`     | Une al jugador o reconecta sesión existente.                 |
| Cliente → Servidor | `room:update_config` | `{ config }`                                | Solo anfitrión en `WAITING`: cambia variante o temporizador. |
| Cliente → Servidor | `room:manage_bots`   | `{ action: 'add' \| 'remove', seatIndex? }` | Añade o quita bots en el lobby.                              |
| Cliente → Servidor | `room:start`         | `{}`                                        | Inicia la partida (mínimo 2 participantes).                  |
| Cliente → Servidor | `game:action`        | `{ action }`                                | Envía jugada (`PLAY_CARD` o `PASS`).                         |
| Cliente → Servidor | `room:reaction`      | `{ reactionId }`                            | Envía emoji o frase rápida predefinida.                      |
| Cliente → Servidor | `room:rematch`       | `{}`                                        | Solicita nueva partida en la misma sala.                     |
| Servidor → Cliente | `room:state`         | `RoomPublicState`                           | Estado del lobby, jugadores, conexión y configuración.       |
| Servidor → Cliente | `game:state`         | `CinquilloPlayerView`                       | Vista filtrada de la partida + `validActions` del jugador.   |
| Servidor → Cliente | `room:reaction`      | `{ playerId, reactionId, timestamp }`       | Difunde reacción rápida a toda la mesa.                      |
| Servidor → Cliente | `room:error`         | `{ code, message }`                         | Error legible (sala llena, jugada inválida, etc.).           |

---

## 5. Diseño del Frontend (`apps/web`)

### 5.1 Adaptador Unificado de Sesión (Online / Offline)

Para que los componentes de la mesa no distingan si la partida es contra amigos en servidor o contra bots en local, el frontend usará una abstracción común:

- `GameSessionAdapter` (interfaz con Signals de Angular: `roomState`, `gameView`, `validActions`, `reactions`, `sendAction()`, `leave()`).
  - `SocketGameAdapter`: conectado a NestJS vía Socket.io.
  - `LocalBotGameAdapter`: ejecuta `packages/game-engine` directamente en el navegador (100 % funcional offline).

### 5.2 Pantallas del MVP

1. **Inicio (`/`)**: selector de juego (Cinquillo activo; Mentiroso, Chinchón y Pocha marcados como _Próximamente_), input de apodo y botones **Crear sala online**, **Unirse con código** y **Jugar solo (offline)**.
2. **Lobby (`/sala/:code`)**: lista de asientos (humanos/bots), selector de reglas (_Clásico_ vs _Cinquillo cabrón_, temporizador), botón **Compartir enlace** (Web Share API + copiar al portapapeles) y botón **Empezar partida**.
3. **Mesa de juego (`/sala/:code/jugar` y `/local/cinquillo`)**:
   - Zona superior: avatares de rivales, número de cartas restantes, indicador de turno y temporizador.
   - Zona central: tapete verde/fieltro con las 4 columnas/filas de palos (Oros, Copas, Espadas, Bastos) centradas en el 5.
   - Zona inferior: abanico/fila de cartas del jugador resaltando las jugables, botón **Pasar** (activo solo cuando es válido) y botón de **Reacciones rápidas**.
4. **Modal de fin de partida**: ganador, orden de cierre y botón de **Revancha**.

---

## 6. Hoja de Ruta y Seguimiento de Progreso

### Fase 0 — Inicialización del Monorepo

- [x] Configurar `package.json` raíz con `npm workspaces` y scripts unificados (`dev`, `build`, `test`, `lint`).
- [x] Configurar `tsconfig.base.json`, ESLint y Prettier compartidos.
- [x] Añadir `.gitignore` y `README.md` con instrucciones de arranque local.

### Fase 1 — Motor de Juegos (`packages/game-engine`)

- [x] Implementar modelo de baraja española (40 y 48 cartas) y utilidades de barajado determinista (con semilla opcional para tests).
- [x] Definir contratos genéricos `GameEngine` y `BotStrategy`.
- [x] Implementar motor completo del **Cinquillo** (reglas clásicas + variante **Cinquillo cabrón** + prevención de bloqueo infinito).
- [x] Implementar bot heurístico para Cinquillo (clásico y cabrón).
- [x] Escribir suite de tests unitarios (Vitest) cubriendo reparto, jugadas válidas, variante cabrón, condición de victoria y partidas simuladas bot vs bot.

### Fase 2 — Servidor Autoritativo (`apps/server`)

- [x] Inicializar proyecto **NestJS** con `@nestjs/websockets` y `socket.io`, importando `@cardgames/game-engine`.
- [x] Implementar `RoomsService` en memoria (creación de salas, códigos cortos únicos, gestión de asientos y bots, limpieza de salas inactivas).
- [x] Implementar `GameGateway` con todos los eventos definidos en la sección 4.3 y validación estricta en servidor.
- [x] Implementar sistema de reconexión (`sessionToken`, ventana de 60s y sustitución automática por bot).
- [x] Implementar temporizador de turno opcional (30s) y ejecución de bots con retardo natural.
- [x] Añadir tests de integración del flujo completo de sala (crear, unir, jugar, desconectar/reconectar, terminar).

### Fase 3 — Aplicación Web / PWA (`apps/web`)

- [x] Inicializar proyecto **Angular + Ionic + Tailwind CSS** importando `@cardgames/game-engine`.
- [x] Diseñar y crear la **baraja española en SVG** (Oros, Copas, Espadas, Bastos + reverso de carta).
- [x] Implementar `GameSessionAdapter`, `LocalBotGameAdapter` (offline) y `SocketGameAdapter` (online).
- [x] Construir pantalla de **Inicio** y flujo de acceso como invitado (apodo + `sessionToken`).
- [x] Construir pantalla de **Lobby** con configuración de variante (_Cinquillo cabrón_), gestión de bots y botón **Compartir enlace** (Web Share API).
- [x] Construir **Mesa de Cinquillo** responsive (móvil vertical y escritorio) con resaltado de cartas jugables, animaciones fluidas, indicador de turno/temporizador y reacciones rápidas.
- [x] Configurar manifiesto y Service Worker (**PWA**) para instalación y soporte offline del modo contra bots.

### Fase 4 — Pulido MVP, Temáticas y Despliegue

- [x] Sistema de temas visuales (**Clásica / Pirata**): Doblones, Grog, Sables y Cañones + ilustraciones detalladas para figuras (`10` Cocinero, `11` Timonel, `12` Capitán) + tapete náutico y reacciones piratas.
- [x] Ajustes de accesibilidad, rendimiento de animaciones y UX táctil (animación de cartas, `safe-area` móvil y vibración háptica).
- [x] Configurar despliegue en producción (`docs/DEPLOYMENT.md` para frontend PWA + servidor WebSocket con HTTPS/WSS).
- [ ] Pruebas manuales en dispositivos móviles reales (iOS Safari y Android Chrome) y en red móvil con reconexiones.

### Fase 5 — Empaquetado Móvil Nativo (Post-MVP)

- [x] Añadir **Capacitor** a `apps/web` (`@capacitor/core`, `@capacitor/cli`, `@capacitor/ios`, `@capacitor/android`) y generar plataforma Android (`apps/web/android/`).
- [x] Integrar plugins nativos útiles (`@capacitor/share`, `@capacitor/haptics`, `@capacitor/app` para deep links `/sala/:code`, `@capacitor/status-bar`) vía `NativeBridgeService`.
- [x] Documentar guía de builds de prueba (`docs/MOBILE_BUILDS.md`: TestFlight / Google Play Internal Testing).
- [ ] Generar `apps/web/ios/` tras instalar CocoaPods (`brew install cocoapods && cd apps/web && npx cap add ios`) y subir builds a TestFlight / Play Internal Testing.

### Fase 6 — Expansión del Catálogo de Juegos

- [x] **Mentiroso:** motor en `game-engine` (cartas boca abajo, declaración, acción "¡Mentiroso!" fuera de turno y desafío de última carta) + bots + servidor multigame + vista de mesa offline y online.
- [x] **Chinchón:** motor (robar/descartar, detección automática de combinaciones óptimas, Chinchón, cierre con `-10` / ≤3 pts, baraja de 48 con 4 jugadores, puntuación acumulada por rondas y eliminación >100 pts) + bots + servidor multigame + mesa con reordenación manual, drag & drop y agrupación visual de ligas al cerrar ronda.
- [x] **La Pocha:** motor (subasta/apuestas por ronda con regla del postre, palo de triunfo/pinta, jerarquía tradicional As > 3 > Rey, reglas estrictas de asistir/montar/fallar/sobrefallar, puntuación `+10 + 5×bazas` / `-5×diff` en 9 rondas 1→5→1) + bots + servidor multigame + vista de mesa offline y online.
- [ ] **Soporte multi-baraja (mejora futura):** permitir configurar 2 o más barajas (`deckCount` en `createSpanishDeck` con prefijo `d1-`/`d2-` en `Card.id` y selector en lobby/inicio).

### Fase 7 — Social y Persistencia (Futuro)

- [ ] Cuentas de usuario opcionales (OAuth / email) manteniendo siempre el acceso como invitado.
- [ ] Base de datos PostgreSQL para historial de partidas, estadísticas personales y rankings entre amigos.
