# Baraja Clásica (`cardgames`)

Aplicación híbrida (**Web-first PWA** + futura compilación móvil con **Capacitor**) para jugar a juegos clásicos de la baraja española (**Cinquillo**, **Mentiroso**, **Chinchón**, **La Pocha**) con amigos mediante enlace o contra la máquina.

Consulta la arquitectura completa y el seguimiento por fases en [PROJECT_PLAN.md](./PROJECT_PLAN.md).

## Estructura del Monorepo

- `packages/game-engine`: Baraja española, contratos genéricos de motor de juego, reglas del Cinquillo (+ variante *Cinquillo cabrón*) y bots heurísticos en TypeScript puro.
- `apps/server`: Servidor autoritativo en tiempo real con NestJS + Socket.io (salas en memoria, reconexión 60s, bots, temporizador de turno y reacciones rápidas).
- `apps/web`: Aplicación **Angular 19 + Ionic 8 + Tailwind CSS (PWA)** con baraja española SVG, modo **offline contra bots** y multijugador **online por enlace**.

## Comandos principales

```bash
# Instalar dependencias de todos los workspaces
npm install

# Arrancar el servidor en modo desarrollo (http://localhost:3001)
npm run dev -w @cardgames/server

# Arrancar la aplicación web en modo desarrollo (http://localhost:4200)
npm run dev -w @cardgames/web

# Ejecutar tests unitarios y de integración
npm test

# Compilar todos los paquetes
npm run build

# Comprobación de tipos y linter
npm run typecheck
npm run lint
```
