# Baraja Clásica (`cardgames`)

[![CI](https://github.com/csanzfer/cardgames/actions/workflows/pr-review.yml/badge.svg)](https://github.com/csanzfer/cardgames/actions/workflows/pr-review.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Angular](https://img.shields.io/badge/Angular-19-DD0031?logo=angular&logoColor=white)](https://angular.dev/)
[![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socketdotio&logoColor=white)](https://socket.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

Aplicación web progresiva (**PWA** instalable en móvil y escritorio, preparada para empaquetado nativo con **Capacitor**) para jugar a clásicos de la **baraja española** online en tiempo real mediante enlace de sala o sin conexión contra bots heurísticos.

### [Jugar ahora — Demo en vivo (cardgames-beta.vercel.app)](https://cardgames-beta.vercel.app/)

> **Nota sobre la demo:** el modo **offline contra bots** funciona al instante en el navegador (incluso sin conexión). En el modo **online**, si nadie ha jugado recientemente, la primera conexión puede tardar ~30–50 s mientras despierta el servidor gratuito en Render; una vez activo, las partidas son instantáneas.

---

## Juegos incluidos

| Juego            | Jugadores | Reglas y variantes destacadas                                                                                              |
| :--------------- | :-------: | :------------------------------------------------------------------------------------------------------------------------- |
| **Cinquillo**    |    2–4    | Modo clásico y **Cinquillo cabrón** (pasar voluntariamente y saltos con prevención de bloqueo).                            |
| **El Mentiroso** |    2–4    | Cartas boca abajo, declaración de valor, faroles, descarte automático de cuartetos y desafío _¡Mentiroso!_ fuera de turno. |
| **Chinchón**     |    2–4    | Evaluador óptimo de tríos y escaleras, cierre con ≤ 3 pts (`-10` sin sueltas o victoria directa por Chinchón) y rondas.    |
| **La Pocha**     |    2–4    | 9 rondas (subida y bajada 1–5–1), subasta con regla del postre, palo de triunfo y obligación de asistir, montar y fallar.  |

---

## Características principales

- **Online por enlace sin registro:** crea una sala con un código corto de 4 caracteres (`/sala/K7P2`), comparte el enlace y empieza a jugar solo con un apodo.
- **Modo offline contra bots:** `@cardgames/game-engine` corre directamente en el navegador; jugable sin servidor y sin conexión como PWA.
- **Bots heurísticos integrados:** rellena huecos en salas online o juega en solitario contra 1–3 bots.
- **Reconexión automática (60 s):** si un jugador pierde cobertura, conserva su asiento durante 60 s mediante `sessionToken`. Pasado ese plazo un bot toma el relevo para no bloquear la partida y el jugador recupera el control al regresar.
- **Dos temas visuales:** baraja **Clásica** (Oros, Copas, Espadas y Bastos en SVG propio) y edición **Pirata**, con reacciones rápidas temáticas y modal de reglas integrado para cada juego.
- **Temporizador de turno opcional:** configurable en el lobby entre _sin límite_ o _30 segundos_.

---

## Decisiones de arquitectura e ingeniería

- **Motor compartido 100 % puro (`@cardgames/game-engine`):** sin dependencias de Angular, NestJS, Socket.IO ni Node; transiciones inmutables y PRNG determinista (Mulberry32) para reproducibilidad en tests.
- **Servidor autoritativo anti-trampas (`@cardgames/server`):** el cliente solo envía intenciones (`game:action`) y recibe siempre una vista proyectada (`getPlayerView`) que oculta las manos rivales, el mazo y las cartas tapadas.
- **Seguridad en producción:** CORS restringido por `CORS_ORIGIN`, rate limiting por socket en ventana deslizante, tope de salas activas en memoria (`MAX_ROOMS`), validación estricta de payloads, allowlist de reacciones, tokens de sesión de 192 bits y cabeceras HTTP de seguridad.
- **Frontend reactivo con Signals (`@cardgames/web`):** Angular 19 standalone + Ionic 8 + Tailwind CSS, con toda la lógica local/online encapsulada tras un único `GameSessionService`.
- **CI con invariantes de arquitectura:** GitHub Actions verifica automáticamente en cada push/PR que el motor siga siendo puro, que solo `GameSessionService` importe `socket.io-client`, además de `typecheck`, `lint`, tests unitarios + integración WebSocket E2E y build completo.

---

## Estructura del monorepo

```text
cardgames/
├── packages/game-engine/   # @cardgames/game-engine: baraja española, contratos, reglas y bots (TS puro)
├── apps/server/            # @cardgames/server: NestJS 11 + Socket.IO 4 (salas en memoria, timers, reconexión)
├── apps/web/               # @cardgames/web: Angular 19 + Ionic 8 + Tailwind CSS (PWA + Capacitor)
├── Dockerfile              # Imagen Docker multi-stage del backend para Render / Railway / Fly.io
├── render.yaml             # Blueprint de despliegue del backend en Render
├── vercel.json             # Configuración de despliegue SPA + cabeceras en Vercel
└── docs/                   # Guías técnicas (añadir juegos, despliegue, builds móviles)
```

---

## Arranque rápido en local

### Requisitos previos

- **Node.js** 20+ (recomendado 22 LTS) y **npm** 10+.

### Instalación y ejecución

```bash
# 1. Instalar dependencias de todos los workspaces
npm install

# 2. Compilar el motor compartido (obligatorio la primera vez o tras editar packages/game-engine)
npm run build -w @cardgames/game-engine

# 3. Arrancar backend y frontend en dos terminales
npm run dev -w @cardgames/server   # http://localhost:3001
npm run dev -w @cardgames/web      # http://localhost:4200
```

Abre [http://localhost:4200](http://localhost:4200) en tu navegador.

> **Solo modo offline:** si únicamente quieres probar partidas contra bots en local, basta con `npm run dev -w @cardgames/web`.

---

## Despliegue en producción

El repositorio está listo para desplegar el frontend estático en **Vercel** y el servidor WebSocket en **Render** (o cualquier plataforma Docker):

1. **Backend (`apps/server`) en Render:** importa el repo como **Blueprint** ([render.yaml](./render.yaml) + [Dockerfile](./Dockerfile)) y configura `CORS_ORIGIN` con la URL de tu frontend.
2. **Frontend (`apps/web`) en Vercel:** importa el repo ([vercel.json](./vercel.json)) y define `CARDGAMES_SERVER_URL` apuntando a la URL pública del backend.

Consulta [.env.example](./.env.example) y [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) para ver todas las variables disponibles.

---

## Comandos disponibles

| Comando                                   | Descripción                                                                        |
| :---------------------------------------- | :--------------------------------------------------------------------------------- |
| `npm run dev -w @cardgames/server`        | Arranca el servidor en modo watch (`http://localhost:3001`).                       |
| `npm run dev -w @cardgames/web`           | Arranca el frontend Angular en modo desarrollo (`http://localhost:4200`).          |
| `npm run build`                           | Compila todos los workspaces (`game-engine`, `server`, `web`).                     |
| `npm run build -w @cardgames/game-engine` | Compila únicamente el motor compartido.                                            |
| `npm test`                                | Ejecuta todos los tests (unitarios del motor + unitarios e integración de server). |
| `npm run test:watch`                      | Ejecuta Vitest en modo observación.                                                |
| `npm run typecheck`                       | Comprueba tipos TypeScript en todos los workspaces.                                |
| `npm run lint`                            | Ejecuta ESLint sobre `packages/` y `apps/`.                                        |
| `npm run format` / `npm run format:check` | Formatea o valida el formato con Prettier.                                         |

---

## Documentación adicional

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Arquitectura detallada, diagramas de flujo y protocolo WebSocket.
- [AGENTS.md](./AGENTS.md) — Guía operativa, convenciones e invariantes del repositorio.
- [docs/ADDING_A_GAME.md](./docs/ADDING_A_GAME.md) — Guía paso a paso para implementar un nuevo juego.
- [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) — Guía de despliegue en producción.
- [PROJECT_PLAN.md](./PROJECT_PLAN.md) — Decisiones técnicas y seguimiento por fases.

---

## Licencia

Distribuido bajo licencia [MIT](./LICENSE) © 2026 `csanzfer`.
