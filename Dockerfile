# syntax=docker/dockerfile:1

FROM docker.io/node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

# Зависимости времени выполнения: серверные правила шахмат живут в chess.js.
FROM docker.io/node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# lc0 для Maia-1. Собирается из исходников: готовых Linux-сборок проект не
# публикует, а Debian-пакета нет. GPL-3.0, исходники — в образе (COPYING).
FROM docker.io/debian:bookworm-slim AS lc0
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
      build-essential meson ninja-build libopenblas-dev zlib1g-dev git ca-certificates \
    && rm -rf /var/lib/apt/lists/*
RUN git clone --depth 1 --branch v0.32.1 --recurse-submodules --shallow-submodules \
      https://github.com/LeelaChessZero/lc0.git /lc0
# native_arch=false обязательно: иначе -march=native делает бинарник CI-сборки
# несовместимым с CPU сервера (Illegal instruction на Sandy Bridge).
RUN cd /lc0 \
    && meson setup build --buildtype=release \
      -Dblas=true -Dopencl=false -Dcudnn=false -Dplain_cuda=false \
      -Dnative_arch=false -Df16c=false -Dpopcnt=false \
      -Donnx=false -Dispc=false -Dgtest=false \
    && ninja -C build

# Веса Maia-1 (GPL-3.0): пять уровней, ~1,3 МБ каждый.
FROM docker.io/debian:trixie-slim AS maia-weights
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
RUN mkdir -p /weights \
    && for elo in 1100 1300 1500 1700 1900; do \
      curl -fsSL -o "/weights/maia-${elo}.pb.gz" \
        "https://raw.githubusercontent.com/CSSLab/maia-chess/master/maia_weights/maia-${elo}.pb.gz"; \
    done

# Общая часть образа: один процесс, статика, API, матчи, SQLite в томе /data.
FROM docker.io/node:24-bookworm-slim AS runtime-base

ARG APP_VERSION=dev
ARG GIT_SHA=dev

LABEL org.opencontainers.image.title="MindGrid" \
      org.opencontainers.image.description="MindGrid — головоломки, морской бой и шахматы с профилем по ссылке" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${GIT_SHA}"

ENV NODE_ENV=production \
    PORT=8080 \
    STATIC_DIR=/app/dist \
    DATA_DIR=/data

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

# Профиль 1 (по умолчанию): Stockfish, без GPU.
# Stockfish — GPL-3.0: https://github.com/official-stockfish/Stockfish,
# текст лицензии в /usr/share/doc/stockfish/copyright.
FROM runtime-base AS stockfish
USER root
RUN apt-get update \
    && apt-get install -y --no-install-recommends stockfish ca-certificates \
    && rm -rf /var/lib/apt/lists/*
USER node
ENV CHESS_ENGINE=stockfish \
    STOCKFISH_BIN=/usr/games/stockfish

# Профиль 2: Maia-1 через lc0 (GPL-3.0), без GPU — сеть Maia считает один проход.
FROM runtime-base AS maia
USER root
RUN apt-get update \
    && apt-get install -y --no-install-recommends libopenblas0 ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY --from=lc0 /lc0/build/lc0 /opt/maia/lc0
COPY --from=lc0 /lc0/COPYING /opt/maia/COPYING.lc0
COPY deploy/licenses/ENGINES-NOTICE.md /opt/maia/NOTICE.md
COPY --from=maia-weights /weights /opt/maia/weights
USER node
ENV CHESS_ENGINE=maia \
    MAIA_BIN=/opt/maia/lc0 \
    MAIA_WEIGHTS_DIR=/opt/maia/weights
