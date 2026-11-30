# Guía para añadir un nuevo juego

Esta guía describe el flujo recomendado (tanto para desarrolladores como para agentes de IA) para incorporar un nuevo juego de la baraja española (por ejemplo **Mentiroso**, **Chinchón** o **La Pocha**) respetando la arquitectura del monorepo.

---

## Paso 1: Implementar el motor en `packages/game-engine`

Todo el núcleo de reglas debe vivir en `packages/game-engine/src/games/<gameId>/` en TypeScript puro (sin dependencias externas).

1. **Verifica el `GameId`** en [engine.ts](../packages/game-engine/src/core/engine.ts):
   - Ya existen `'cinquillo' | 'mentiroso' | 'chinchon' | 'pocha'`. Si añades otro juego, amplía el tipo `GameId`.
2. **Crea la carpeta del juego:**
   ```text
   packages/game-engine/src/games/<gameId>/
   ├── types.ts    # Config, State (autoritativo), PlayerView (filtrado), Action
   ├── engine.ts   # Implementación de GameEngine<TState, TView, TAction, TConfig>
   └── bot.ts      # Implementación de BotStrategy<TView, TAction>
   ```
3. **Requisitos del motor (`engine.ts`):**
   - Reutiliza las utilidades de [deck.ts](../packages/game-engine/src/core/deck.ts) (`createSpanishDeck`, `shuffleCards`, `sortCards`, etc.).
   - `init(players, config, seed?)` debe ser determinista cuando recibe `seed`.
   - `applyAction(state, playerId, action)` debe validar la jugada y devolver un nuevo objeto de estado **sin mutar** `state`.
   - `getPlayerView(state, playerId)` debe ocultar cualquier información privada (manos rivales, cartas boca abajo, mazo oculto).
   - Recuerda usar extensión `.js` en los imports relativos (`NodeNext`).
4. **Exporta los nuevos módulos** en [packages/game-engine/src/index.ts](../packages/game-engine/src/index.ts).
5. **Añade tests unitarios** en `packages/game-engine/test/<gameId>.test.ts` cubriendo:
   - Reparto inicial y número mínimo/máximo de jugadores.
   - Acciones válidas e inválidas (y rechazo fuera de turno, o acciones fuera de turno si el juego las admite como _¡Mentiroso!_).
   - Casos límite (bloqueos, puntuación por rondas, empates).
   - Simulación completa **bot vs bot** con varias semillas para garantizar que las partidas siempre terminan sin bucles infinitos.
6. **Compila y prueba el motor:**
   ```bash
   npm run build -w @cardgames/game-engine
   npx vitest run packages/game-engine/test
   ```

---

## Paso 2: Integrar el juego en `apps/server`

Actualmente [rooms.service.ts](../apps/server/src/rooms/rooms.service.ts) está especializado en Cinquillo. Al añadir el segundo juego conviene introducir un registro/despachador por `GameId`:

1. **Registro de motores y bots:** crea un mapa por `GameId` (ej. `GAME_REGISTRY[gameId] = { engine, bot, minPlayers, maxPlayers }`) para no duplicar la lógica de salas, reconexión y temporizadores.
2. **Tipos de sala y payloads (`apps/server/src/rooms/room.types.ts`):**
   - Generaliza `RoomConfig`, `RoomRecord.gameState`, `GameActionPayload` y `GameStatePayload` usando uniones discriminadas por `gameId`.
3. **Habilita el `gameId` en `RoomsService.createRoom()`:**
   - Elimina el guard `if (gameId !== 'cinquillo')` y valida contra el registro de juegos soportados.
4. **Tests de integración (`apps/server/test/`):**
   - Añade al menos un test E2E de flujo completo (crear sala, unir jugadores, jugar turnos y terminar/revancha) usando `ROOMS_TIMING_OPTIONS` con tiempos cortos.

---

## Paso 3: Integrar el juego en `apps/web`

1. **Sincroniza los tipos de protocolo:**
   - Actualiza [session.models.ts](../apps/web/src/app/core/models/session.models.ts) para reflejar exactamente los cambios en `apps/server/src/rooms/room.types.ts`.
2. **Amplía `GameSessionService`:**
   - Añade soporte en [game-session.service.ts](../apps/web/src/app/core/services/game-session.service.ts) para iniciar el juego en modo **local offline** (`startLocal<Game>()`) y recibir sus vistas en modo **online**.
3. **Crea o adapta la interfaz de mesa:**
   - Reutiliza `SpanishCardComponent` y `SuitIconComponent` de `apps/web/src/app/shared/components/`.
   - Si el tapete del nuevo juego difiere mucho del Cinquillo (por ejemplo, mazo de robo y descartes en Chinchón, o bazas en La Pocha), crea un componente de tablero específico y conéctalo desde `TablePage` o desde una ruta dedicada en [app.routes.ts](../apps/web/src/app/app.routes.ts).
4. **Activa el juego en `HomePage` y `LobbyPage`:**
   - Quita la etiqueta _Próximamente_ en [home.page.ts](../apps/web/src/app/features/home/home.page.ts) y añade las opciones de configuración propias del juego en [lobby.page.ts](../apps/web/src/app/features/lobby/lobby.page.ts).

---

## Paso 4: Verificación y documentación

```bash
npm run build
npm run typecheck
npm run lint
npm test
```

Por último, actualiza el estado del juego en [README.md](../README.md), [PROJECT_PLAN.md](../PROJECT_PLAN.md) y [ARCHITECTURE.md](../ARCHITECTURE.md).
