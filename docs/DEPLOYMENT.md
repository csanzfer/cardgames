# Guía de Despliegue en Producción (Fase 4)

La aplicación **Baraja Clásica** está diseñada para desplegarse con coste mínimo separando el frontend estático (PWA) del servidor WebSocket autoritativo.

---

## 1. Despliegue del Servidor (`@cardgames/server`)

El servidor NestJS + Socket.io requiere un proveedor que soporte conexiones WebSocket persistentes (**Render**, **Railway** o **Fly.io**).

### Comandos de build y arranque (desde la raíz del monorepo)

```bash
# Build (compila primero @cardgames/game-engine y luego @cardgames/server)
npm ci
npm run build -w @cardgames/game-engine
npm run build -w @cardgames/server

# Start
npm run start -w @cardgames/server
```

### Variables de entorno

| Variable | Valor por defecto | Descripción |
| :--- | :--- | :--- |
| `PORT` | `3001` | Puerto HTTP/WS (los proveedores PaaS suelen inyectarlo automáticamente). |

### Healthcheck

- `GET /health` → responde `200 OK` con `{ "status": "ok", "service": "@cardgames/server" }`.

---

## 2. Despliegue de la Web / PWA (`@cardgames/web`)

El frontend Angular + Ionic + Service Worker se compila a archivos estáticos y puede alojarse en **Vercel**, **Netlify** o **Cloudflare Pages**.

### Comandos de build (desde la raíz del monorepo)

```bash
npm ci
npm run build -w @cardgames/game-engine
npm run build -w @cardgames/web
```

- **Directorio de salida:** `apps/web/dist/web/browser`
- **SPA Fallback:** redirigir todas las rutas (`/*`) a `/index.html` con estado `200` para que los enlaces compartidos (`/sala/ABCD`) funcionen al abrirse directamente desde WhatsApp o Telegram.

### Conexión al servidor WebSocket en producción

- Si despliegas web y servidor en el mismo dominio (p. ej. con proxy inverso para `/socket.io`), `GameSessionService` se conecta automáticamente a `window.location.origin`.
- Si despliegas en dominios distintos (p. ej. `baraja.vercel.app` y `api-baraja.onrender.com`), puedes configurar la URL del servidor en `localStorage.setItem('cardgames_server_url', 'https://api-baraja.onrender.com')` o inyectarla mediante configuración de entorno.

---

## 3. Verificación previa al despliegue

```bash
npm run build
npm run typecheck
npm run lint
npm test
```
