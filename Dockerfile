FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/game-engine/package.json packages/game-engine/package.json
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json

RUN npm ci --workspace=@cardgames/game-engine --workspace=@cardgames/server --include-workspace-root

COPY packages/game-engine packages/game-engine
COPY apps/server apps/server

RUN npm run build -w @cardgames/game-engine && npm run build -w @cardgames/server

FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3001

COPY package.json package-lock.json ./
COPY packages/game-engine/package.json packages/game-engine/package.json
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json

RUN npm ci --omit=dev --workspace=@cardgames/game-engine --workspace=@cardgames/server --include-workspace-root

COPY --from=builder /app/packages/game-engine/dist packages/game-engine/dist
COPY --from=builder /app/apps/server/dist apps/server/dist

USER node
EXPOSE 3001

CMD ["node", "apps/server/dist/main.js"]
