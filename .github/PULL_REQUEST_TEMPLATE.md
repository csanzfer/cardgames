## Descripción

<!-- Resume qué resuelve o añade esta Pull Request y por qué es necesaria. -->

## Tipo de cambio

- [ ] Nueva funcionalidad (`feat`)
- [ ] Corrección de error (`fix`)
- [ ] Refactorización (`refactor`)
- [ ] Documentación (`docs`)
- [ ] Tests / CI / Mantenimiento (`test`, `chore`)

## Checklist

- [ ] Si se modificó `packages/game-engine`, se recompiló con `npm run build -w @cardgames/game-engine`.
- [ ] `npm run typecheck`, `npm run lint` y `npm run format:check` pasan sin errores.
- [ ] `npm test` y `npm run build` pasan sin errores.
- [ ] Se respetan los invariantes de `AGENTS.md` (`game-engine` puro/inmutable, servidor autoritativo, paridad entre `room.types.ts` y `session.models.ts`, Angular standalone/Signals/`inject()`).
- [ ] Si se añadieron temporizadores en `RoomsService`, se limpian en `onModuleDestroy()` y al cerrar la sala.
