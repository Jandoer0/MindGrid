# syntax=docker/dockerfile:1

FROM docker.io/node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

# Один процесс: статика, API и матчи морского боя, SQLite в томе /data.
FROM docker.io/node:24-alpine AS runtime

ARG APP_VERSION=dev
ARG GIT_SHA=dev

LABEL org.opencontainers.image.title="MindGrid" \
      org.opencontainers.image.description="MindGrid — головоломки и морской бой с профилем по ссылке" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${GIT_SHA}"

ENV NODE_ENV=production \
    PORT=8080 \
    STATIC_DIR=/app/dist \
    DATA_DIR=/data

WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY server ./server

RUN mkdir -p /data && chown node:node /data

USER node
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1

CMD ["node", "server/index.mjs"]
