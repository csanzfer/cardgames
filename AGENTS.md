# AGENTS.md

Guía operativa para agentes de IA (y desarrolladores) que trabajen en el repositorio **Baraja Clásica (`cardgames`)**.

---

## 1. Resumen del proyecto

Monorepo TypeScript (`npm workspaces`) para juegos clásicos de la baraja española (**Web-first PWA** + futura compilación móvil con Capacitor).

- **Estado actual:** **Cinquillo** (clásico y _Cinquillo cabrón_), **El Mentiroso**, **Chinchón** y **La Pocha** completos, jugables **offline contra bots** y **online multijugador en tiempo real** mediante código/enlace de sala.
- **Juegos previstos en hoja de ruta:** Expansión futura del catálogo y soporte multi-baraja.

Documentación relacionada:

- [README.md](./README.md) — Introducción, guía rápida de uso y comandos.
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Arquitectura técnica, flujos de datos y protocolo WebSocket.
- [docs/ADDING_A_GAME.md](./docs/ADDING_A_GAME.md) — Guía paso a paso para añadir un nuevo juego.
- [PROJECT_PLAN.md](./PROJECT_PLAN.md) — Decisiones de diseño y seguimiento de fases.

---

## 2. Mapa del repositorio

```text
cardgames/
├── .agents/skills/review-and-pr/SKILL.md         # Skill de revisión de rama y creación de PR
├── .github/
│   ├── PULL_REQUEST_TEMPLATE.md                  # Plantilla de PR con checklist de AGENTS.md
│   ├── workflows/pr-review.yml                   # CI + revisión automática de PR con Gemini
│   └── scripts/                                  # gemini-client.mjs y gemini-pr-review.mjs
├── package.json                                  # Workspaces y scripts globales
├── tsconfig.base.json                            # TS estricto compartido (ES2022, NodeNext)
├── eslint.config.mjs                             # ESLint 9 flat config
├── .prettierrc                                   # Prettier (singleQuote, semi, printWidth 100)
├── packages/
│   └── game-engine/                              # @cardgames/game-engine (TS puro, sin frameworks)
│       ├── src/
│       │   ├── index.ts                          # Barrel export público
│       │   ├── core/
│       │   │   ├── deck.ts                       # Baraja española (40/48), PRNG Mulberry32, ordenación
│       │   │   └── engine.ts                     # Contratos GameEngine y BotStrategy
│       │   └── games/
│       │       ├── cinquillo/
│       │       │   ├── types.ts                  # Estado, vista filtrada, acciones, config
│       │       │   ├── engine.ts                 # Reglas puras e inmutables del Cinquillo
│       │       │   └── bot.ts                    # Bot heurístico (clásico y cabrón)
│       │       ├── mentiroso/
│       │       │   ├── types.ts                  # Estado, vista filtrada, acciones, config
│       │       │   ├── engine.ts                 # Reglas puras de El Mentiroso (cuartetos ×4, desafío)
│       │       │   └── bot.ts                    # Bot heurístico de farol y detección
│       │       ├── chinchon/
│       │       │   ├── types.ts                  # Estado, vista filtrada, rondas y puntuaciones
│       │       │   ├── evaluator.ts              # Evaluador óptimo de tríos, escaleras y Chinchón
│       │       │   ├── engine.ts                 # Reglas puras de Chinchón (robar/descartar/cerrar)
│       │       │   └── bot.ts                    # Bot heurístico de Chinchón
│       │       └── pocha/
│       │           ├── types.ts                  # Estado, vista filtrada, subasta, bazas y rondas
│       │           ├── engine.ts                 # Reglas puras de La Pocha (postre, triunfo, montar/fallar)
│       │           └── bot.ts                    # Bot heurístico de apuestas y bazas
│       └── test/                                 # Tests unitarios Vitest (deck, cinquillo, mentiroso, chinchon, pocha)
└── apps/
    ├── server/                                   # @cardgames/server (NestJS 11 + Socket.io 4)
    │   ├── src/
    │   │   ├── main.ts                           # Arranque HTTP/WS (puerto PORT ?? 3001, CORS *)
    │   │   ├── app.module.ts                     # Módulo raíz NestJS
    │   │   ├── gateway/game.gateway.ts           # Eventos Socket.io y manejo de errores/acks
    │   │   └── rooms/
    │   │       ├── room.types.ts                 # Tipos de sala, payloads WS, timing y errores
    │   │       └── rooms.service.ts              # Salas en memoria, bots, timers, reconexión 60s
    │   └── test/rooms.integration.test.ts        # Tests de integración E2E con socket.io-client
    └── web/                                      # @cardgames/web (Angular 19 + Ionic 8 + Tailwind 3 PWA + Capacitor 7)
        ├── capacitor.config.ts                   # Configuración nativa Capacitor (iOS / Android)
        ├── public/manifest.webmanifest           # Manifiesto PWA
        ├── ngsw-config.json                      # Configuración Angular Service Worker
        └── src/app/
            ├── app.routes.ts                     # Rutas: /, /local/cinquillo, /local/mentiroso, /local/chinchon, /local/pocha, /sala/:code, /sala/:code/jugar
            ├── core/
            │   ├── models/session.models.ts      # Tipos de sesión/protocolo (espejo de room.types.ts)
            │   └── services/
            │       ├── game-session.service.ts   # Estado unificado con Signals (modo local y online)
            │       ├── guest-profile.service.ts  # Persistencia localStorage de apodo y sessionToken
            │       ├── native-bridge.service.ts  # Plugins nativos Capacitor (Share, Haptics, Deep Links, StatusBar)
            │       └── theme.service.ts          # Temas visuales (Clásica / Pirata) y palos/reacciones
            ├── shared/components/
            │   ├── seat-panel/                   # Asiento de rival en mesa (4 lados + reversos de cartas)
            │   ├── spanish-card/                 # Carta española SVG interactiva
            │   └── suit-icon/                    # Iconos SVG de Oros, Copas, Espadas y Bastos
            └── features/
                ├── home/home.page.ts             # Pantalla de inicio (selector de juego y modo)
                ├── lobby/lobby.page.ts           # Sala de espera, config, bots y compartir enlace
                └── table/table.page.ts           # Tapete de juego, mano, temporizador y reacciones
```

---

## 3. Comandos esenciales

Ejecutar siempre desde la raíz del repositorio:

```bash
# Instalar dependencias de todos los workspaces
npm install

# Compilar todo (orden seguro: compila game-engine antes de consumirlo)
npm run build

# Compilar solo el motor de juego (OBLIGATORIO tras editar packages/game-engine)
npm run build -w @cardgames/game-engine

# Comprobación de tipos en todos los workspaces
npm run typecheck

# Linter y formato
npm run lint
npm run format:check
npm run format

# Tests (Vitest: unitarios de game-engine + integración de server)
npm test
npx vitest run packages/game-engine/test   # Solo unitarios (no abre puertos)
npx vitest run apps/server/test            # Integración WebSocket (abre puerto local efímero)

# Desarrollo local (dos terminales)
npm run dev -w @cardgames/server           # http://localhost:3001 (tsx watch)
npm run dev -w @cardgames/web              # http://localhost:4200 (ng serve)
```

---

## 4. Invariantes de arquitectura (NO romper)

1. **`packages/game-engine` debe mantenerse 100 % puro y sin dependencias externas.**
   - No importar Angular, NestJS, Socket.io, `node:*` ni APIs del DOM.
   - Todas las funciones de transición (`init`, `applyAction`) deben ser **inmutables** y **deterministas** cuando reciben `seed`.
   - El estado completo (`TState`) **nunca** se envía al cliente: siempre proyectar mediante `getPlayerView(state, playerId)` para ocultar las cartas de los rivales.
2. **Servidor autoritativo (`apps/server`).**
   - El cliente solo envía intenciones (`game:action`). El servidor valida turno, pertenencia a la sala y legalidad de la jugada a través de `@cardgames/game-engine`.
   - Todos los eventos cliente → servidor responden con un `RoomAck<T>` (`{ ok: true, data }` o `{ ok: false, error }`) y además emiten `room:error` si fallan.
3. **Paridad de tipos entre servidor y frontend.**
   - `apps/web/src/app/core/models/session.models.ts` replica los contratos de sala/WebSocket definidos en `apps/server/src/rooms/room.types.ts`.
   - **Regla:** Si modificas un evento o payload en `apps/server/src/rooms/room.types.ts`, actualiza **en el mismo cambio** `apps/web/src/app/core/models/session.models.ts` y `apps/web/src/app/core/services/game-session.service.ts`.
4. **Recompilar `@cardgames/game-engine` tras editarlo.**
   - `packages/game-engine/package.json` apunta `main` y `types` a `./dist/index.js` y `./dist/index.d.ts`. Si cambias el motor y no ejecutas `npm run build -w @cardgames/game-engine`, tanto `apps/server` como `apps/web` verán tipos/código antiguos.
5. **Un solo servicio de sesión en el frontend (`GameSessionService`).**
   - Las vistas (`lobby.page.ts`, `table.page.ts`) consumen Signals de `GameSessionService` sin acoplarse directamente a `socket.io-client` ni a las reglas locales. Mantén esa frontera.
6. **Gestión de temporizadores en servidor.**
   - Cualquier `setTimeout` / `setInterval` añadido en `RoomsService` debe registrarse y limpiarse en `onModuleDestroy()` y al terminar/limpiar una sala para evitar fugas de memoria y cuelgues en tests.

---

## 5. Convenciones de código

- **TypeScript estricto** (`tsconfig.base.json`): `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`.
- **Importaciones ESM con `NodeNext`:** En `packages/game-engine` y `apps/server`, los imports relativos **deben incluir la extensión `.js`** (por ejemplo `import { foo } from './bar.js';`). En `apps/web` (Angular bundler) no se usa `.js`.
- **Variables no usadas:** ESLint las marca como error salvo que empiecen por `_` (`_unused`).
- **Formato:** Prettier (`semi: true`, `singleQuote: true`, `trailingComma: "all"`, `printWidth: 100`, `tabWidth: 2`).
- **Angular (`apps/web`):** Componentes `standalone`, lazy-loaded en `app.routes.ts`, gestión de estado reactiva con **Signals** (`signal`, `computed`) e inyección con `inject()`.
- **Idioma:**
  - Código, tipos, identificadores y nombres de tests: **inglés**.
  - Textos de interfaz de usuario, mensajes de error visibles al jugador y documentación del proyecto: **español**.

---

## 6. Trampas frecuentes (Gotchas)

- **Tests de integración en entornos sin red/puertos:** `apps/server/test/rooms.integration.test.ts` levanta un servidor NestJS real en un puerto efímero y conecta clientes `socket.io-client`. Si corres tests en un entorno restringido sin bind de puertos, ejecuta al menos `npx vitest run packages/game-engine/test` y verifica el build/typecheck.
- **Overrides de timing en tests:** `RoomsService` acepta `ROOMS_TIMING_OPTIONS` vía DI para acortar `botDelayMinMs`, `botDelayMaxMs`, `reconnectGraceMs` y `turnTimerOverrideMs` en tests. No hardcodees `setTimeout` con constantes fijas ignorando `this.timing`.
- **URL del servidor en `apps/web`:** `GameSessionService.getServerUrl()` lee primero `localStorage.getItem('cardgames_server_url')`, luego usa `http://localhost:3001` en `localhost` y `window.location.origin` en producción.
- **Claves de `localStorage`:**
  - `cardgames_nickname` — apodo del invitado.
  - `cardgames_room_token_<ROOM_CODE>` — `sessionToken` para reconexión automática a una sala.
  - `cardgames_server_url` — override opcional de URL del servidor Socket.io.
  - `cardgames_deck_theme` — tema visual activo (`classic` o `pirate`).

---

## 7. Checklist de verificación antes de cerrar una tarea

1. Si se tocó `packages/game-engine`, ejecutar `npm run build -w @cardgames/game-engine`.
2. Ejecutar `npm run typecheck`.
3. Ejecutar `npm run lint`.
4. Ejecutar `npm test` (añadiendo tests para cualquier regla nueva o bug corregido).
5. Ejecutar `npm run build` para confirmar que los 3 paquetes compilan sin errores.
6. Si se cambió arquitectura, eventos WebSocket, scripts o estructura de archivos, actualizar `AGENTS.md`, `ARCHITECTURE.md` o `README.md`.
