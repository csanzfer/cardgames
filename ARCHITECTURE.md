# Arquitectura Técnica — Baraja Clásica (`cardgames`)

Este documento describe la arquitectura real implementada en el monorepo, los límites entre capas, el protocolo WebSocket y los flujos principales de ejecución.

---

## 1. Visión general del sistema

El proyecto sigue una arquitectura de **motor compartido con servidor autoritativo**:

- **`packages/game-engine` (`@cardgames/game-engine`)** encapsula las reglas de juego, la baraja española y las heurísticas de bots en TypeScript puro, sin dependencias de framework.
- **`apps/server` (`@cardgames/server`)** ejecuta el motor de forma autoritativa para partidas multijugador en tiempo real (NestJS + Socket.io) y gestiona salas, reconexiones, temporizadores y bots.
- **`apps/web` (`@cardgames/web`)** es una PWA (Angular 19 + Ionic 8 + Tailwind CSS) que puede operar en dos modos transparentes para la UI:
  - **Online:** conectado al servidor vía Socket.io.
  - **Offline (local):** ejecutando `@cardgames/game-engine` directamente en el navegador.

```mermaid
flowchart LR
  subgraph Web["apps/web (Angular 19 + Ionic 8 + PWA)"]
    UI["Pages: Home / Lobby / Table"]
    Session["GameSessionService (Signals)"]
    Profile["GuestProfileService (localStorage)"]
    UI --> Session
    Session --> Profile
  end

  subgraph Engine["packages/game-engine (TS puro)"]
    Deck["core/deck.ts (Baraja 40/48 + PRNG)"]
    Contracts["core/engine.ts (GameEngine, BotStrategy)"]
    Cinquillo["games/cinquillo (engine + bot)"]
  end

  subgraph Server["apps/server (NestJS 11 + Socket.io 4)"]
    Gateway["GameGateway (WebSocket)"]
    Rooms["RoomsService (Salas, Timers, Bots)"]
    Gateway <--> Rooms
  end

  Session -- "Modo offline (local)" --> Engine
  Session <-- "Modo online (Socket.io)" --> Gateway
  Rooms --> Engine
```

---

## 2. Capas y módulos

### 2.1 Motor de juegos (`packages/game-engine`)

Paquete ESM (`"type": "module"`) compilado a `dist/` con `tsc`.

| Archivo                         | Responsabilidad                                                                                                                                                                                                                                                                              |
| :------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/core/deck.ts`              | Definición de `Suit` (`oros`, `copas`, `espadas`, `bastos`), `CardRank` (baraja de 40 o 48 cartas), `createSpanishDeck`, `shuffleCards` con PRNG determinista **Mulberry32** (`createSeededRng`), `sortCards` y navegación de rangos (`getPrevRank`, `getNextRank`, `getRankIndex`).         |
| `src/core/engine.ts`            | Contratos genéricos `GameEngine<TState, TView, TAction, TConfig>`, `BotStrategy<TView, TAction>`, `EnginePlayer`, `GameResult` y `PlayerStanding`.                                                                                                                                           |
| `src/games/cinquillo/types.ts`  | Tipos inmutables del Cinquillo: `CinquilloConfig`, `CinquilloBoard`, `SuitLane`, `CinquilloAction`, `CinquilloState` (estado autoritativo completo) y `CinquilloPlayerView` (vista filtrada por jugador).                                                                                    |
| `src/games/cinquillo/engine.ts` | Implementación `cinquilloEngine`: reparto equitativo (2–4 jugadores), inicio obligatorio con `oros-5`, validación de escaleras `1..4-[5]-6-7-10-11-12`, variante _Cinquillo cabrón_ (`allowVoluntaryPass`), detección de bloqueo (`mustPlayDueToDeadlock`) y cálculo de clasificación final. |
| `src/games/cinquillo/bot.ts`    | Implementación `cinquilloBot`: evalúa desbloqueo de extremos propios, continuidad de palos, penalización por abrir palos ajenos y pase táctico en _Cinquillo cabrón_.                                                                                                                        |
| `src/games/mentiroso/*`         | Motor y bot de **El Mentiroso** (`mentirosoEngine`, `mentirosoBot`): cartas boca abajo, descarte de cuartetos, desafío _¡Mentiroso!_ y resolución de última carta.                                                                                                                           |
| `src/games/chinchon/*`          | Motor, evaluador óptimo y bot de **Chinchón** (`chinchonEngine`, `chinchonBot`): robo/descarte, combinaciones óptimas de tríos/escaleras, Chinchón y eliminación > 100 pts.                                                                                                                  |
| `src/games/pocha/*`             | Motor y bot de **La Pocha** (`pochaEngine`, `pochaBot`): rondas de subida y bajada (`1..5..1`), subasta con regla del postre, triunfo, reglas de asistir/montar/fallar y puntuación por ronda.                                                                                               |

**Principios clave del motor:**

- **Inmutabilidad:** `applyAction()` devuelve un nuevo `TState` sin mutar el estado anterior.
- **Determinismo:** `init(players, config, seed)` reproduce exactamente el mismo reparto si se pasa `seed`, facilitando tests y depuración.
- **Información oculta:** `getPlayerView(state, playerId)` expone únicamente la mano de `playerId` y el conteo (`cardCount`) de los rivales.

---

### 2.2 Servidor autoritativo (`apps/server`)

Aplicación NestJS 11 con `@nestjs/platform-socket.io` que escucha en `process.env.PORT ?? 3001` con CORS abierto (`origin: '*'`).

| Archivo                       | Responsabilidad                                                                                                                                                                                                           |
| :---------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/main.ts`                 | Bootstrap de NestJS, CORS y puerto HTTP/WS.                                                                                                                                                                               |
| `src/app.module.ts`           | Registro de `GameGateway` y `RoomsService`.                                                                                                                                                                               |
| `src/gateway/game.gateway.ts` | Suscripción a eventos Socket.io, binding de `RoomsBroadcaster`, manejo de desconexiones y empaquetado de respuestas `RoomAck<T>` / errores `room:error`.                                                                  |
| `src/rooms/room.types.ts`     | Tipos de sala (`RoomRecord`, `RoomSeat`, `RoomPublicState`), payloads de entrada/salida, `RoomsTimingOptions` (inyectable mediante `ROOMS_TIMING_OPTIONS`) y `RoomDomainError`.                                           |
| `src/rooms/rooms.service.ts`  | Almacén en memoria (`Map<string, RoomRecord>`), generación de códigos cortos de 4 caracteres sin ambigüedad (`ABCDEFGHJKMNPQRSTUVWXYZ23456789`), gestión de asientos/bots, ejecución del motor y ciclo de temporizadores. |

#### Ciclo de vida de una sala

```mermaid
stateDiagram-v2
  [*] --> WAITING: room:create
  WAITING --> WAITING: room:join / room:update_config / room:manage_bots
  WAITING --> PLAYING: room:start (>= 2 participantes)
  PLAYING --> PLAYING: game:action / bot turn / turn timeout
  PLAYING --> FINISHED: isGameOver() === true
  FINISHED --> PLAYING: room:rematch
  WAITING --> [*]: limpieza tras 30 min inactiva
  FINISHED --> [*]: limpieza tras 30 min inactiva
```

#### Temporizadores y reconexión

Todos los intervalos son configurables mediante el token `ROOMS_TIMING_OPTIONS` (usado en los tests de integración para acortar esperas):

| Temporizador                | Valor por defecto           | Comportamiento                                                                                                                                                                                                                                |
| :-------------------------- | :-------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Retardo de bot              | `700–1300 ms`               | Simula ritmo humano antes de ejecutar `cinquilloBot.chooseAction()`.                                                                                                                                                                          |
| Ventana de reconexión       | `60 000 ms` (60 s)          | Si un jugador se desconecta en `PLAYING`, su asiento pasa a `DISCONNECTED`. Si no reconecta con su `sessionToken` antes de 60 s, pasa a `BOT_CONTROLLED` y un bot juega por él. Si regresa más tarde con el mismo token, recupera el control. |
| Temporizador de turno       | `0` (sin límite) o `30 s`   | Si expira el turno de un humano, el servidor ejecuta una jugada automática usando la heurística del bot (o `PASS`).                                                                                                                           |
| Limpieza de salas inactivas | Cada `5 min` (TTL `30 min`) | Elimina salas sin actividad y cancela sus temporizadores asociados.                                                                                                                                                                           |

---

### 2.3 Protocolo WebSocket (Socket.io)

Todos los eventos **Cliente → Servidor** devuelven un acknowledgement tipado `RoomAck<T>`:

- Éxito: `{ ok: true, data: T }`
- Error: `{ ok: false, error: { code: string, message: string } }` (además el servidor emite `room:error` al socket emisor).

#### Eventos Cliente → Servidor

| Evento               | Payload                                     | Respuesta `data`                                    | Notas                                                                                   |
| :------------------- | :------------------------------------------ | :-------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| `room:create`        | `{ nickname, gameId?, config? }`            | `{ roomCode, playerId, sessionToken }`              | Crea la sala (por defecto `cinquillo`) y une al host.                                   |
| `room:join`          | `{ roomCode, nickname, sessionToken? }`     | `{ roomCode, playerId, sessionToken, reconnected }` | Entra a una sala en `WAITING` o reconecta a un asiento existente usando `sessionToken`. |
| `room:update_config` | `{ config: Partial<RoomConfig> }`           | `{ updated: true }`                                 | Solo anfitrión en estado `WAITING`.                                                     |
| `room:manage_bots`   | `{ action: 'add' \| 'remove', seatIndex? }` | `{ updated: true }`                                 | Solo anfitrión en estado `WAITING` (máx. 4 asientos).                                   |
| `room:start`         | `{}`                                        | `{ started: true }`                                 | Solo anfitrión; requiere 2–4 asientos.                                                  |
| `game:action`        | `{ action: CinquilloAction }`               | `{ applied: true }`                                 | Valida turno y jugada contra `cinquilloEngine`.                                         |
| `room:reaction`      | `{ reactionId: string }`                    | `{ sent: true }`                                    | Difunde reacción rápida a toda la sala.                                                 |
| `room:rematch`       | `{}`                                        | `{ started: true }`                                 | Solo en `FINISHED`; inicia nueva partida con los mismos asientos.                       |

#### Eventos Servidor → Cliente

| Evento          | Destinatario                   | Payload               | Descripción                                                                        |
| :-------------- | :----------------------------- | :-------------------- | :--------------------------------------------------------------------------------- |
| `room:state`    | Toda la sala (`roomCode`)      | `RoomPublicState`     | Estado público del lobby/asientos, estado de conexión, config y `turnDeadlineMs`.  |
| `game:state`    | Socket individual (`socketId`) | `GameStatePayload`    | Vista filtrada `CinquilloPlayerView`, `validActions`, `result` y `turnDeadlineMs`. |
| `room:reaction` | Toda la sala (`roomCode`)      | `RoomReactionPayload` | `{ roomCode, playerId, reactionId, timestamp }`.                                   |
| `room:error`    | Socket emisor                  | `RoomErrorPayload`    | `{ code, message }` legible para mostrar en UI.                                    |

---

### 2.4 Aplicación Web / PWA (`apps/web`)

Frontend construido con **Angular 19** (componentes `standalone`, lazy loading, Signals), **Ionic 8** y **Tailwind CSS 3**.

#### Rutas (`src/app/app.routes.ts`)

| Ruta                | Componente  | Uso                                                                            |
| :------------------ | :---------- | :----------------------------------------------------------------------------- |
| `/`                 | `HomePage`  | Selección de juego, apodo, acceso a modo offline o crear/unirse a sala online. |
| `/local/cinquillo`  | `TablePage` | Mesa de juego en modo offline contra bots.                                     |
| `/sala/:code`       | `LobbyPage` | Sala de espera online (enlace compartible, reglas, bots, inicio).              |
| `/sala/:code/jugar` | `TablePage` | Mesa de juego online conectada a la sala `:code`.                              |

#### Servicio unificado de sesión (`GameSessionService`)

En lugar de acoplar la mesa a Socket.io o al motor local, `apps/web/src/app/core/services/game-session.service.ts` expone un único conjunto de **Signals** reactivos:

- **Signals de estado:** `mode` (`'idle' | 'local' | 'online'`), `playerId`, `roomState`, `gameView`, `validActions`, `result`, `turnDeadlineMs`, `activeReactions`, `connected`, `lastError`.
- **Signals derivados (`computed`):** `isHost`, `isMyTurn`, `canPass`, `playableCardIds`.
- **Resolución de URL del servidor:**
  1. `localStorage.getItem('cardgames_server_url')` (override manual para desarrollo/red local).
  2. `http://localhost:3001` si `window.location.hostname === 'localhost'`.
  3. `window.location.origin` en producción.

#### Persistencia de invitado (`GuestProfileService`)

Guarda en `localStorage` (con manejo seguro de errores en navegación privada):

- `cardgames_nickname`: último apodo usado (máx. 20 caracteres).
- `cardgames_room_token_<ROOM_CODE>`: `sessionToken` por sala para reconexión transparente.

#### PWA y soporte offline

- `public/manifest.webmanifest`: instalación en pantalla de inicio (`display: "standalone"`, `orientation: "portrait"`, icono SVG `public/icons/icon.svg`).
- `ngsw-config.json`: precachea el bundle y los assets estáticos para permitir jugar en modo offline contra bots sin conexión a internet.

---

## 3. Flujos de datos clave

### 3.1 Jugada online autoritativa

```mermaid
sequenceDiagram
  participant C1 as Cliente 1 (Turno actual)
  participant GW as GameGateway / RoomsService
  participant ENG as cinquilloEngine
  participant C2 as Cliente 2 (Rival)

  C1->>GW: game:action { type: 'PLAY_CARD', cardId: 'oros-5' }
  GW->>ENG: applyAction(state, player1Id, action)
  ENG-->>GW: newState (inmutable)
  GW-->>C1: Ack { ok: true, data: { applied: true } }
  GW->>ENG: getPlayerView(newState, player1Id) + getValidActions(...)
  GW->>C1: game:state (vista filtrada de C1)
  GW->>ENG: getPlayerView(newState, player2Id) + getValidActions(...)
  GW->>C2: game:state (vista filtrada de C2)
  GW->>C1: room:state (turnDeadlineMs actualizado)
  GW->>C2: room:state (turnDeadlineMs actualizado)
```

### 3.2 Desconexión y reconexión en partida

```mermaid
sequenceDiagram
  participant C1 as Cliente 1
  participant SRV as RoomsService
  participant C2 as Otros clientes

  C1--xSRV: Desconexión de socket
  SRV->>C2: room:state (C1 = DISCONNECTED)
  Note over SRV: Arranca temporizador de gracia (60 s)

  alt Reconecta antes de 60 s
    C1->>SRV: room:join { roomCode, nickname, sessionToken }
    SRV->>SRV: Cancela timer de gracia y reasocia socketId
    SRV-->>C1: Ack { reconnected: true } + game:state actual
    SRV->>C2: room:state (C1 = CONNECTED)
  else Expiran los 60 s
    SRV->>SRV: Asiento de C1 pasa a BOT_CONTROLLED
    SRV->>C2: room:state (C1 = BOT_CONTROLLED)
    Note over SRV: El bot juega los turnos de C1 hasta que vuelva o acabe la partida
  end
```

---

## 4. Seguridad, autoridad y consideraciones de producción

- **Sin confianza en el cliente:** el servidor nunca acepta estados ni manos enviadas por el cliente; solo acciones validadas por `@cardgames/game-engine`.
- **Aislamiento de información privada:** `game:state` se emite **individualmente a cada `socketId`**, nunca por broadcast a la sala.
- **Estado en memoria (MVP):** reiniciar `apps/server` limpia las salas activas. La persistencia en base de datos está planificada para la Fase 7.
- **CORS en producción:** actualmente `apps/server/src/main.ts` y `GameGateway` usan `origin: '*'`. Antes de desplegar en producción conviene restringir `origin` mediante variable de entorno (por ejemplo `CORS_ORIGIN`).
