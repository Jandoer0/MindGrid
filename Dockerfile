# syntax=docker/dockerfile:1

FROM docker.io/node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

# Зависимости времени выполнения: серверные правила шахмат живут в chess.js,
# поэтому серверу нужен node_modules (React в него не нужен, но приходит тем же слоем).
FROM docker.io/node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# Один процесс: статика, API, матчи, SQLite в томе /data и шахматный движок.
# База Debian: бинарник Stockfish ставится пакетом, а не собирается в образе.
FROM docker.io/node:24-bookworm-slim AS runtime

ARG APP_VERSION=dev
ARG GIT_SHA=dev

LABEL org.opencontainers.image.title="MindGrid" \
      org.opencontainers.image.description="MindGrid — головоломки и морской бой с профилем по ссылке" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${GIT_SHA}"

ENV NODE_ENV=production \
    PORT=8080 \
    STATIC_DIR=/app/dist \
    DATA_DIR=/data \
    CHESS_ENGINE=stockfish \
    STOCKFISH_BIN=/usr/games/stockfish

# Stockfish — GPL-3.0: исходники https://github.com/official-stockfish/Stockfish,
# текст лицензии в /usr/share/doc/stockfish/copyright внутри образа.
RUN apt-get update \
    && apt-get install -y --no-install-recommends stockfish ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY server ./server
COPY package.json ./

RUN mkdir -p /data && chown node:node /data

USER node
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8080/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/index.mjs"]
