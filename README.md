# MindGrid

Автономная PWA с логическими головоломками. Первый модуль — **Shikaku**: разделите поле на прямоугольники так, чтобы в каждом было ровно одно число, а площадь совпадала с ним.

Приложение работает без бэкенда, регистрации и внешних API. Прогресс, история и статистика хранятся в IndexedDB браузера; после первой загрузки всё доступно офлайн.

## Возможности

- каталог головоломок и выбор сложности (лёгкая, средняя, сложная);
- генерация уникальных полей с проверкой единственности решения независимым решателем;
- выделение прямоугольников пальцем или мышью, предпросмотр и удаление касанием;
- отмена, повтор, очистка и подсказка, ведущая к корректному следующему ходу;
- таймер активного игрового времени с паузой в скрытой вкладке;
- автоматическое сохранение после каждого хода и продолжение партии;
- новая партия заменяет незавершённую только после подтверждения;
- статистика по типам и сложностям: количество, лучшее и среднее время;
- светлая и тёмная темы, русский интерфейс;
- установка как PWA и работа без сети; обновление применяется по действию игрока.

## Стек

React 19, TypeScript (strict), Vite, CSS Grid и CSS Variables, IndexedDB, `vite-plugin-pwa`, Vitest, Playwright. npm.

## Быстрый старт

```bash
npm ci
npm run dev          # http://localhost:5173
```

Сборка и локальный предпросмотр production-версии:

```bash
npm run build
npm run preview      # http://localhost:4173
```

Production-сборка — статические файлы в `dist/`; её можно раздавать любым статическим HTTP-сервером. Для установки PWA нужен HTTPS или `localhost`.

## Проверки

```bash
npm run lint
npm run typecheck
npm run test         # модульные тесты
npm run test:e2e     # Playwright: сценарии, сенсор, офлайн, статистика
```

E2E поднимает production-сборку через `vite preview` на `127.0.0.1:4173`. Перед первым запуском:

```bash
npx playwright install chromium
```

## Архитектура

```text
src/
  app/                 # навигация, композиция, таймер, состояние партии
  core/                # контракты модулей, реестр, общая история
  puzzles/
    shikaku/
      engine/          # правила, решатель, генератор, сложность, подсказки
      ui/              # поле Shikaku и Pointer Events
      meta.ts          # метаданные без React
      module.tsx       # runtime-адаптер и UI-модуль
    registry.ts        # явная регистрация головоломок
    workerModules.ts   # модули для фонового воркера (без UI)
  screens/             # каталог, игра, статистика, настройки
  storage/             # IndexedDB, сессии, статистика, настройки
  workers/             # протокол и диспетчер Web Worker
  styles/              # темы и стили
  components/          # общие элементы интерфейса
```

Движки — чистый TypeScript без React, DOM и хранилища. Контракт `PuzzleEngine<Definition, State, Move, Hint>` описывает начальное состояние, проверку и применение хода, победу, сериализацию, восстановление и подсказку. Реестр работает с разнородными модулями через `unknown`-границу, а внутри модуля типы строгие.

История — последовательность снимков состояния (`src/core/history.ts`), поэтому модулю не нужно реализовывать обратимые ходы. Общая оболочка отвечает за таймер, сохранение, навигацию и доступные действия; UI-модуль предоставляет поле и управление.

Генерация идёт в Web Worker (`src/workers`). Если Worker недоступен, тот же модуль вызывается в основном потоке — приложение остаётся работоспособным. Воркер не импортирует React и UI.

### Добавление новой головоломки

1. Создать `src/puzzles/<type>/engine` с типами и `PuzzleEngine`.
2. Реализовать UI-компонент с `GameViewProps`.
3. Собрать `PuzzleRuntime` в `module.tsx` и добавить его в `src/puzzles/registry.ts`.
4. Добавить модуль в `src/puzzles/workerModules.ts`, если нужна фоновая генерация.

Существующие движки и общая оболочка при этом не меняются. Расширяемость проверяется тестовым модулем `src/core/contracts.test.ts` с другим состоянием и ходом.

Оформление, палитра, типографика и состояния компонентов описаны в [`docs/design-system.md`](docs/design-system.md).

## Правила Shikaku

- поле делится на прямоугольники, включая квадраты;
- каждый прямоугольник содержит ровно одно число;
- площадь прямоугольника равна этому числу;
- прямоугольники не пересекаются и не выходят за границы;
- победа — корректное покрытие всего поля.

Генератор строит случайное полное разбиение (seed задаёт воспроизводимость), размещает числа и проверяет единственность решения решателем точного покрытия. Сложность оценивается по логическим шагам: поле, решаемое без перебора, считается лёгким; остальные различаются размером и плотностью чисел. Подсказка возвращает следующий прямоугольник из решения, совместимого с текущими ходами; в тупике подсказка сообщает об этом.

## Хранение

IndexedDB `mindgrid`, версия схемы 1:

- `sessions` — `id`, `puzzleType`, версии формата и хранилища, сложность, определение, seed, состояние, история, время, статус;
- `stats` — агрегаты по `puzzleType` и сложности;
- `settings` — тема оформления.

Неизвестные типы головоломок и более новые версии сохранений не удаляются. Настройки и прогресс не покидают браузер.

## PWA и обновления

`vite-plugin-pwa` собирает service worker и precache всех ассетов. `index.html`, `manifest.webmanifest` и `sw.js` отдаются с `no-cache`, файлы с хешем в имени — с длинным `immutable`-кешем. Автоматического `skipWaiting` нет: новая версия активируется по кнопке «Обновить», текущая партия к этому моменту уже сохранена в IndexedDB.

## Контейнер и GHCR

```bash
podman build -t mindgrid:local .
podman run --rm -p 8081:8080 mindgrid:local
# проверка
curl http://127.0.0.1:8081/healthz   # ok
```

Образ публикуется workflow `.github/workflows/build-image.yml` в `ghcr.io/jandoer0/mindgrid`:

- `latest` — только с `main`;
- короткий SHA коммита — для отката;
- правки только `.md` сборку не запускают.

Внутри — `nginx-unprivileged`, порт `8080`, непривилегированный пользователь, SPA-fallback и отдельный `/healthz`.

## Развёртывание (Podman Quadlet + Caddy)

Прод — rootless Podman пользователя `podman-svc`, сеть `services-net`, внешний вход через контейнер `caddy` с TLS internal. Порт на хост не публикуется.

### Первичная установка

```bash
# 1. Юнит Quadlet и запуск (файл deploy/quadlet/mindgrid.container)
scp deploy/quadlet/mindgrid.container podman-svc:~/.config/containers/systemd/
ssh podman-svc 'systemctl --user daemon-reload && systemctl --user start mindgrid'

# 2. Блок Caddy (файл deploy/Caddyfile.mindgrid)
#    добавить в /mnt/media/containers/caddy/config/Caddyfile:
#    mindgrid.local { reverse_proxy mindgrid:8080 }
ssh podman-svc 'podman exec caddy caddy validate --config /etc/caddy/Caddyfile'
ssh podman-svc 'podman exec caddy caddy reload --config /etc/caddy/Caddyfile'
```

Если пакет GHCR приватный, один раз войти под `podman-svc`: `podman login ghcr.io`. Токен остаётся в `~/.config/containers/auth.json` и в git не попадает.

### Обновление

```bash
npm run deploy
```

Скрипт `scripts/deploy.sh` выполняет lint, typecheck, тесты и сборку, проверяет ветку и чистоту дерева, делает push в `main`, ждёт образ с коротким SHA в GHCR, подтягивает `latest`, перезапускает Quadlet, проверяет `/healthz` внутри контейнера и через Caddy. Флаги: `--dry-run`, `SKIP_CHECKS=1`, `SKIP_PUSH=1`, `SKIP_REMOTE=1`. Проверки не нужно запускать отдельно перед `npm run deploy`.

На хосте работает `podman-auto-update.timer`: юнит с `AutoUpdate=registry` обновит контейнер и без ручного `podman pull`, но для немедленного выката скрипт делает это сам.

### Проверка

```bash
ssh podman-svc 'podman exec mindgrid wget -qO- http://127.0.0.1:8080/healthz'   # ok
ssh podman-svc 'curl -sk -o /dev/null -w "%{http_code}\n" \
  --resolve mindgrid.local:443:127.0.0.1 https://mindgrid.local/healthz'        # 200
ssh podman-svc 'systemctl --user is-active mindgrid && podman ps --filter name=mindgrid'
```

`podman port mindgrid` намеренно пуст: снаружи приложение доступно только по домену через Caddy.

### Откат

```bash
ssh podman-svc 'podman pull ghcr.io/jandoer0/mindgrid:<sha>'
# изменить Image= в юните на нужный тег, затем:
ssh podman-svc 'systemctl --user daemon-reload && systemctl --user restart mindgrid'
```

Скрипт деплоя ничего не откатывает: при ошибке он останавливается и печатает состояние.

## Ограничения

- нет бэкенда, базы данных и серверных API;
- нет внешних CDN, аналитики и обязательных сетевых запросов;
- PWA устанавливается только по HTTPS или с `localhost`;
- домен `mindgrid.local` — шаблон; перед боевым выкатом его нужно согласовать.
