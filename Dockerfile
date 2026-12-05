# syntax=docker/dockerfile:1

FROM docker.io/node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

FROM docker.io/nginxinc/nginx-unprivileged:alpine AS runtime

ARG APP_VERSION=dev
ARG GIT_SHA=dev

LABEL org.opencontainers.image.title="MindGrid" \
      org.opencontainers.image.description="MindGrid — офлайн-коллекция логических головоломок (Shikaku)" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${GIT_SHA}"

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
