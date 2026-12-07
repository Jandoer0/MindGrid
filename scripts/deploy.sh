#!/usr/bin/env bash
set -euo pipefail

# Полный цикл выката MindGrid: проверки → push → образ в GHCR → рестарт → health-check.
# Профиль образа: ENGINE_PROFILE=stockfish (по умолчанию) или maia.
# Точечные пропуски: SKIP_CHECKS=1, SKIP_PUSH=1, SKIP_REMOTE=1, --dry-run.
# Проверки живут здесь: отдельно перед `npm run deploy` их не запускают.

cd "$(dirname "${BASH_SOURCE[0]}")/.."

IMAGE="${IMAGE:-ghcr.io/jandoer0/mindgrid}"
REMOTE="${REMOTE:-podman-svc}"
BRANCH="${BRANCH:-main}"
DOMAIN="${DOMAIN:-mindgrid.local}"
CONTAINER="${CONTAINER:-mindgrid}"
ENGINE_PROFILE="${ENGINE_PROFILE:-stockfish}"
DRY_RUN=0

case "$ENGINE_PROFILE" in
  stockfish | maia) ;;
  *)
    echo "Неизвестный профиль образа: $ENGINE_PROFILE (ожидается stockfish или maia)" >&2
    exit 2
    ;;
esac

for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --help | -h)
      sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Неизвестный аргумент: $arg" >&2
      exit 2
      ;;
  esac
done

run() {
  if [ "$DRY_RUN" = "1" ]; then
    printf '+ %s\n' "$*"
  else
    "$@"
  fi
}

remote() {
  if [ "$DRY_RUN" = "1" ]; then
    printf '+ ssh %s %q\n' "$REMOTE" "$*"
  else
    ssh "$REMOTE" "$*"
  fi
}

if [ "$(git rev-parse --abbrev-ref HEAD)" != "$BRANCH" ]; then
  echo "Деплой разрешён только из ветки $BRANCH" >&2
  exit 1
fi
if [ "${SKIP_PUSH:-0}" != "1" ] && [ -n "$(git status --porcelain)" ]; then
  echo 'Рабочее дерево содержит незакоммиченные изменения. Закоммитьте их перед выкатом.' >&2
  exit 1
fi

if [ "${SKIP_CHECKS:-0}" != "1" ]; then
  echo '== Проверки =='
  run npm run lint
  run npm run typecheck
  run npm run test
  run npm run test:server
  run npm run build
fi

SHA="$(git rev-parse --short=7 HEAD)"
# Теги совпадают с CI: latest/<sha> для Stockfish, maia/maia-<sha> для Maia.
if [ "$ENGINE_PROFILE" = "maia" ]; then
  TAG_SHA="maia-$SHA"
  TAG_MAIN="maia"
else
  TAG_SHA="$SHA"
  TAG_MAIN="latest"
fi
echo "== Коммит $SHA, профиль $ENGINE_PROFILE, тег $TAG_SHA =="

if [ "${SKIP_PUSH:-0}" != "1" ]; then
  echo '== Push =='
  run git push origin "$BRANCH"
fi

if [ "${SKIP_REMOTE:-0}" = "1" ]; then
  echo '== Удалённая часть пропущена (SKIP_REMOTE=1) =='
  exit 0
fi

if [ "$DRY_RUN" = "1" ]; then
  echo '== Удалённая часть (dry-run) =='
  remote podman pull "$IMAGE:$TAG_SHA"
  remote podman pull "$IMAGE:$TAG_MAIN"
  remote systemctl --user restart "$CONTAINER"
  remote "systemctl --user is-active $CONTAINER"
  remote "podman exec $CONTAINER node -e \"fetch('http://127.0.0.1:8080/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))\""
  remote "podman exec $CONTAINER node -e \"fetch('http://127.0.0.1:8080/api/leaderboard?game=battleship').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))\""
  remote "podman exec $CONTAINER node -e \"fetch('http://127.0.0.1:8080/api/engine/status').then((r) => r.text()).then((t) => console.log(t))\""
  remote "curl -sk -o /dev/null -w '%{http_code}' --resolve $DOMAIN:443:127.0.0.1 https://$DOMAIN/healthz"
  remote "podman inspect $CONTAINER --format '{{.ImageName}} {{index .Config.Labels \"org.opencontainers.image.version\"}}'"
  remote "podman image inspect $IMAGE:$TAG_SHA --format '{{.Id}}'"
  remote "podman inspect $CONTAINER --format '{{.Image}}'"
  exit 0
fi

echo "== Ожидание образа $SHA в GHCR =="
ready=0
for _ in $(seq 1 40); do
  if ssh "$REMOTE" "podman pull -q '$IMAGE:$TAG_SHA'" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 15
done
if [ "$ready" != "1" ]; then
  echo "Образ $IMAGE:$TAG_SHA не появился в GHCR за отведённое время" >&2
  exit 1
fi

echo '== Выкат =='
remote "podman pull -q '$IMAGE:$TAG_MAIN'"
remote "systemctl --user restart '$CONTAINER'"
remote "systemctl --user is-active '$CONTAINER'"

echo '== Health-check =='
health=0
for _ in $(seq 1 15); do
  if ssh "$REMOTE" "podman exec '$CONTAINER' node -e \"fetch('http://127.0.0.1:8080/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))\"" >/dev/null 2>&1; then
    health=1
    break
  fi
  sleep 2
done
if [ "$health" != "1" ]; then
  echo 'Контейнер не ответил на /healthz' >&2
  exit 1
fi
echo 'healthz: ok'

api_ready=0
for _ in $(seq 1 15); do
  if ssh "$REMOTE" "podman exec '$CONTAINER' node -e \"fetch('http://127.0.0.1:8080/api/leaderboard?game=battleship').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))\"" >/dev/null 2>&1; then
    api_ready=1
    break
  fi
  sleep 2
done
if [ "$api_ready" != "1" ]; then
  echo 'API не ответил на /api/leaderboard' >&2
  exit 1
fi
echo 'api: ok'

engine="$(ssh "$REMOTE" "podman exec '$CONTAINER' node -e \"fetch('http://127.0.0.1:8080/api/engine/status').then((r) => r.text()).then((t) => process.stdout.write(t))\"" 2>/dev/null || true)"
echo "engine: ${engine:-нет ответа}"

status="000"
for _ in $(seq 1 5); do
  status="$(ssh "$REMOTE" "curl -sk -o /dev/null -w '%{http_code}' --resolve '$DOMAIN:443:127.0.0.1' 'https://$DOMAIN/healthz'")"
  [ "$status" = "200" ] && break
  sleep 2
done
if [ "$status" != "200" ]; then
  echo "Caddy вернул $status вместо 200" >&2
  exit 1
fi
echo "Caddy: $status"

expected_id="$(ssh "$REMOTE" "podman image inspect '$IMAGE:$TAG_SHA' --format '{{.Id}}'")"
running_id="$(ssh "$REMOTE" "podman inspect '$CONTAINER' --format '{{.Image}}'")"
if [ -z "$expected_id" ] || [ "$expected_id" != "$running_id" ]; then
  echo "Запущен не тот образ: ожидался $expected_id, работает $running_id" >&2
  exit 1
fi
echo "Образ: $expected_id"

remote "podman inspect '$CONTAINER' --format '{{.ImageName}} {{index .Config.Labels \"org.opencontainers.image.version\"}}'"
echo '== Готово =='
