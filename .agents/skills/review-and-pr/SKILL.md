---
name: review-and-pr
description: >-
  Revisa de forma exhaustiva el código de la rama actual de Baraja Clásica
  (cardgames): compilación de game-engine, typecheck, lint, formato, tests,
  invariantes de AGENTS.md, bugs y mejoras. Si hay errores o mejoras, los
  presenta al usuario y comprueba si quiere aplicarlos antes de continuar; si
  todo es correcto (o tras aplicar y validar las correcciones acordadas), crea
  la Pull Request contra main. Úsalo cuando el usuario pida revisar una rama/PR,
  comprobar que todo está correcto o preparar/abrir una PR.
---

# Revisión de Rama y Creación de PR (`review-and-pr`)

Este procedimiento guía al agente para auditar la rama de trabajo actual de **Baraja Clásica (`cardgames`)**, detectar errores o mejoras, validar con el usuario qué cambios aplicar y abrir la Pull Request hacia `main`.

## Regla de Oro

- **Si existen errores, riesgos o mejoras recomendadas:** NO hagas `git push` ni ejecutes `gh pr create`. Presenta el informe detallado y **comprueba con el usuario** si desea aplicar los cambios antes de abrir la PR.
- **Si todo pasa correctamente y no hay hallazgos pendientes** (o tras aplicar las correcciones acordadas y volver a pasar todas las verificaciones): procede a crear la PR hacia `main` (asegurándote primero de no perder cambios sin commitear y pidiendo confirmación si el usuario solo pidió revisar sin pedir explícitamente abrir la PR).

---

## Paso 1: Contexto Git y Verificación Automática

1. Comprueba el estado de la rama y el alcance de los cambios frente a `main`:
   ```bash
   git status
   git log --oneline -n 10
   git diff --stat main...HEAD
   ```
2. Ejecuta los checks obligatorios de `AGENTS.md` (en este orden):
   ```bash
   npm run build -w @cardgames/game-engine
   npm run typecheck
   npm run lint
   npm run format:check
   npm test
   CI=true NG_CLI_ANALYTICS=false HOME=/tmp npm run build
   ```
   > **Nota:** Si el entorno no permite abrir puertos locales para `apps/server/test`, ejecuta al menos `npx vitest run packages/game-engine/test` e indícalo claramente en el informe.
3. Verifica automáticamente los invariantes arquitectónicos de `AGENTS.md`:
   - Pureza de `packages/game-engine/src` (sin dependencias de frameworks, Node ni DOM):
     ```bash
     grep -rnE "from ['\"](@angular|@nestjs|socket\.io|node:)" packages/game-engine/src/
     ```
   - Aislamiento de `socket.io-client` en `apps/web` (solo permitido en `game-session.service.ts`):
     ```bash
     grep -rn "socket.io-client" apps/web/src/app/ | grep -v "core/services/game-session.service.ts"
     ```

---

## Paso 2: Revisión Técnica del Código

Inspecciona el diff completo (`git diff main...HEAD`) y los archivos nuevos o modificados poniendo foco en:

1. **Motor de juego (`packages/game-engine`):**
   - 100 % puro, sin dependencias externas ni APIs de Node/DOM.
   - Transiciones (`init`, `applyAction`) inmutables y deterministas cuando reciben `seed`.
   - `getPlayerView(state, playerId)` oculta siempre la información privada de los rivales (cartas en mano, etc.).
   - Imports relativos ESM con extensión `.js`.
2. **Servidor autoritativo (`apps/server`):**
   - El servidor valida turno, pertenencia a la sala y legalidad de cada jugada vía `@cardgames/game-engine`.
   - Todos los eventos cliente → servidor devuelven `RoomAck<T>` y emiten `room:error` ante fallos.
   - Temporizadores (`setTimeout`/`setInterval`) registrados y limpiados en `onModuleDestroy()` y al cerrar/limpiar salas, respetando `this.timing` (`ROOMS_TIMING_OPTIONS`).
   - Imports relativos ESM con extensión `.js`.
3. **Paridad de contratos servidor ↔ frontend:**
   - Cualquier cambio en eventos o payloads de `apps/server/src/rooms/room.types.ts` está reflejado en `apps/web/src/app/core/models/session.models.ts` y `apps/web/src/app/core/services/game-session.service.ts`.
4. **Frontend PWA (`apps/web`):**
   - Componentes `standalone`, lazy-loaded, estado reactivo con Signals (`signal`, `computed`) e inyección con `inject()`.
   - Las vistas (`features/**`) consumen `GameSessionService` sin acoplarse a `socket.io-client` ni duplicar reglas del motor.
   - Textos visibles al usuario y mensajes de error en español; código e identificadores en inglés.
5. **Bugs, edge cases, tests y documentación:**
   - Condiciones de carrera en eventos WebSocket, reconexión, desconexión de host/jugadores o turnos de bots.
   - Tests unitarios (`packages/game-engine/test`) y de integración (`apps/server/test`) cubriendo la nueva lógica o bug corregido.
   - Actualización de `AGENTS.md`, `ARCHITECTURE.md` o `README.md` si cambió la arquitectura, eventos o estructura.

---

## Paso 3: Informe y Decisión con el Usuario

Presenta un informe conciso en español estructurado así:

1. **Estado general:** resultado de `game-engine` build, `typecheck`, `lint`, `format:check`, `test`, `build` global y checks de `AGENTS.md`.
2. **Errores y riesgos encontrados** (si los hay): bugs, fallos de arquitectura, fugas de estado/timers o checks rotos, citando archivo y líneas.
3. **Mejoras sugeridas** (si las hay): refactorizaciones, cobertura de tests, edge cases o mejoras de claridad priorizadas.
4. **Decisión:**
   - **Si hay errores o mejoras:** detente aquí y pregunta al usuario cuáles quiere que apliques (o si prefiere abrir la PR tal cual). Tras aplicar los cambios acordados, vuelve a ejecutar todas las verificaciones del Paso 1 e informa del resultado antes de pasar al Paso 4.
   - **Si todo está correcto y sin errores ni mejoras pendientes:** si el usuario pidió revisar y crear la PR, pasa directamente al Paso 4; si solo pidió una revisión, pregunta si desea que abras la PR ahora.

---

## Paso 4: Creación de la Pull Request

Ejecuta este paso solo cuando todo esté validado (sin hallazgos pendientes o con aprobación explícita del usuario):

1. Comprueba `git status` y `git log`:
   - Si hay cambios locales sin commitear, crea un commit claro (Conventional Commits) y haz push:
     ```bash
     git push -u origin <rama-actual>
     ```
   - Si la rama no está publicada o tiene commits locales pendientes, ejecuta `git push -u origin <rama-actual>`.
2. Redacta el cuerpo de la PR en un archivo temporal (por ejemplo en el directorio scratch) siguiendo `.github/PULL_REQUEST_TEMPLATE.md` con:
   - **Descripción** y resumen de cambios por workspace (`game-engine`, `server`, `web`, CI/docs).
   - **Tipo de cambio** marcado.
   - **Verificación** con el resultado exacto de los checks y tests ejecutados.
3. Crea la PR usando `--body-file` (evita problemas de escapado en shell):
   ```bash
   gh pr create --base main --head <rama-actual> --title "<título>" --body-file <ruta-body.md>
   ```
4. Devuelve al usuario el enlace de la PR creada confirmando el título y las ramas origen → destino.
