# Baraja Clásica (`cardgames`)

Aplicación web híbrida (**PWA** instalable en móvil y escritorio, preparada para empaquetado futuro con **Capacitor**) para jugar a juegos clásicos de la **baraja española** con amigos mediante enlace o en solitario contra bots sin conexión.

---

## Juegos incluidos y hoja de ruta

| Juego         | Estado     | Modos y variantes                                                                                                           |
| :------------ | :--------- | :-------------------------------------------------------------------------------------------------------------------------- |
| **Cinquillo** | Disponible | Clásico y variante **Cinquillo cabrón** (pasar voluntariamente con prevención de bloqueo), de 2 a 4 jugadores.              |
| **Mentiroso** | Disponible | Cartas boca abajo, declaración de número, faroles, descarte automático de cuartetos y desafío _¡Mentiroso!_, 2–4 jugadores. |
| **Chinchón**  | Disponible | Escaleras y tríos, cierre con ≤ 3 pts (o `-10` sin sueltas), baraja de 48 con 4 jugadores y rondas hasta 100 pts.           |
| **La Pocha**  | Disponible | 9 rondas (subida y bajada 1–5–1), subasta con regla del postre, palo de triunfo, obligación de asistir/montar/fallar.       |

---

## Características principales

- **Online por enlace sin registro:** crea una sala con un código corto de 4 caracteres (`/sala/K7P2`), comparte el enlace y empieza a jugar solo con un apodo.
- **Modo offline contra bots:** el motor `@cardgames/game-engine` corre directamente en el navegador; funciona sin servidor y sin conexión a internet como PWA.
- **Bots heurísticos integrados:** rellena asientos vacíos en salas online o juega en solitario contra 1–3 bots.
- **Reconexión automática (60 s):** si un jugador pierde cobertura, conserva su asiento durante 60 segundos gracias a su `sessionToken` local. Si no vuelve a tiempo, un bot toma el relevo para no bloquear la partida (y el jugador puede recuperar el asiento al regresar).
- **Temporizador de turno opcional:** configurable entre _sin límite_ o _30 segundos_ por turno.
- **Reacciones rápidas:** emojis y expresiones rápidas (`👏`, `🔥`, `😅`, `😈`, `😤`, `¡Buena!`) visibles en la mesa.
- **Baraja española SVG propia:** cartas nítidas en cualquier resolución (Oros, Copas, Espadas y Bastos).

---

## Requisitos previos

- **Node.js** 20+ (recomendado LTS) y **npm** 10+.

---

## Arranque rápido en local

### 1. Instalar dependencias

```bash
npm install
```

### 2. Compilar el motor de juego (primera vez o tras modificar `packages/game-engine`)

```bash
npm run build -w @cardgames/game-engine
```

### 3. Arrancar servidor y aplicación web

Abre dos terminales desde la raíz del repositorio:

```bash
# Terminal 1: servidor autoritativo NestJS + Socket.io (http://localhost:3001)
npm run dev -w @cardgames/server

# Terminal 2: aplicación Angular + Ionic + Tailwind (http://localhost:4200)
npm run dev -w @cardgames/web
```

Abre [http://localhost:4200](http://localhost:4200) en tu navegador.

> **Solo modo offline:** si únicamente quieres probar partidas contra bots en local, basta con arrancar `npm run dev -w @cardgames/web`.

---

## Cómo jugar

1. **Partida rápida offline:** introduce tu apodo en la pantalla de inicio, elige número de bots y variante (_Clásico_ o _Cinquillo cabrón_) y pulsa **Jugar solo (offline)**.
2. **Partida online con amigos:**
   - Pulsa **Crear sala online** para obtener un código de 4 caracteres.
   - En el **Lobby**, ajusta la variante, activa/desactiva el temporizador de 30 s y añade bots si falta gente.
   - Usa **Compartir enlace** para enviar la URL `/sala/<CODIGO>` a tus amigos.
   - Cuando haya al menos 2 participantes, el anfitrión pulsa **Empezar partida**.

### Reglas rápidas del Cinquillo

- Se reparten las **40 cartas** de la baraja española (1–7, Sota 10, Caballo 11 y Rey 12).
- Empieza obligatoriamente quien tenga el **5 de Oros**.
- En cada turno se puede colocar cualquier **5** para abrir un palo nuevo, o la carta inmediatamente inferior o superior a las ya colocadas en un palo abierto (`1-2-3-4-[5]-6-7-10-11-12`).
- En **modo clásico** solo puedes pasar si no tienes ninguna carta jugable. En **Cinquillo cabrón** puedes pasar voluntariamente para bloquear a los rivales (excepto en el turno 1 o si todos los demás ya pasaron consecutivamente).
- Gana el primer jugador que se queda sin cartas.

---

## Configuración útil

| Parámetro              | Dónde se configura                   | Valor por defecto                                                              | Uso                                                                                       |
| :--------------------- | :----------------------------------- | :----------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------- |
| `PORT`                 | Variable de entorno en `apps/server` | `3001`                                                                         | Puerto HTTP/WebSocket del servidor.                                                       |
| `cardgames_server_url` | `localStorage` del navegador         | `http://localhost:3001` en `localhost`, `window.location.origin` en producción | Apuntar la app web a otro servidor (útil al probar desde un móvil en la misma red Wi-Fi). |

Ejemplo desde la consola del navegador para probar en red local:

```js
localStorage.setItem('cardgames_server_url', 'http://192.168.1.50:3001');
location.reload();
```

---

## Estructura del monorepo

```text
cardgames/
├── packages/game-engine/   # @cardgames/game-engine: baraja española, contratos, reglas y bots (TS puro)
├── apps/server/            # @cardgames/server: NestJS 11 + Socket.io 4 (salas en memoria, timers, reconexión)
├── apps/web/               # @cardgames/web: Angular 19 + Ionic 8 + Tailwind CSS (PWA)
└── docs/                   # Guías técnicas adicionales
```

---

## Comandos disponibles

| Comando                                   | Descripción                                                                         |
| :---------------------------------------- | :---------------------------------------------------------------------------------- |
| `npm run dev -w @cardgames/server`        | Arranca el servidor en modo watch (`http://localhost:3001`).                        |
| `npm run dev -w @cardgames/web`           | Arranca el frontend Angular en modo desarrollo (`http://localhost:4200`).           |
| `npm run build`                           | Compila todos los workspaces (`game-engine`, `server`, `web`).                      |
| `npm run build -w @cardgames/game-engine` | Compila únicamente el motor compartido.                                             |
| `npm test`                                | Ejecuta todos los tests (unitarios del motor + integración WebSocket del servidor). |
| `npm run test:watch`                      | Ejecuta Vitest en modo observación.                                                 |
| `npm run typecheck`                       | Comprueba tipos TypeScript en todos los workspaces.                                 |
| `npm run lint`                            | Ejecuta ESLint sobre `packages/` y `apps/`.                                         |
| `npm run format` / `npm run format:check` | Formatea o valida el formato con Prettier.                                          |

---

## Documentación del proyecto

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Arquitectura detallada, diagramas de flujo y especificación del protocolo WebSocket.
- [AGENTS.md](./AGENTS.md) — Guía operativa, convenciones e invariantes para agentes de IA y colaboradores.
- [docs/ADDING_A_GAME.md](./docs/ADDING_A_GAME.md) — Guía paso a paso para implementar un nuevo juego (Mentiroso, Chinchón, La Pocha).
- [PROJECT_PLAN.md](./PROJECT_PLAN.md) — Decisiones técnicas y seguimiento por fases del proyecto.
