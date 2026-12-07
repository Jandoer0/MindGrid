# Уведомление о лицензиях движков

В образе `mindgrid:maia` работают компоненты под GPL-3.0. Полный текст лицензии —
`/opt/maia/COPYING.lc0` внутри образа.

## lc0 v0.32.1

- Назначение: движок, исполняющий веса Maia.
- Лицензия: GNU GPL v3.0 (`COPYING.lc0`).
- Исходники: https://github.com/LeelaChessZero/lc0 (тег `v0.32.1`).
- Сборка: `meson setup build --buildtype=release -Dblas=true` с OpenBLAS.

## Веса Maia-1 (maia-1100 … maia-1900)

- Назначение: уровни сложности шахматного соперника.
- Лицензия: GNU GPL v3.0 (репозиторий `CSSLab/maia-chess`).
- Исходники и веса: https://github.com/CSSLab/maia-chess (`maia_weights/`).
- В образе лежат как есть, без модификаций.

## Распространение

Образ с этими компонентами распространяется вместе с указанием источников выше.
Проект MindGrid (BSD/MIT-подобные компоненты) использует движок как отдельный процесс
и не включает его код в свой исходный код.

## Остальные компоненты

| Компонент | Лицензия |
| --- | --- |
| chess.js | BSD-2-Clause |
| Stockfish (образ `latest`) | GPL-3.0, `/usr/share/doc/stockfish/copyright` |
| React, React DOM, Vite, Vitest, ESLint | MIT |
| Playwright, TypeScript, fake-indexeddb | Apache-2.0 |
| Node.js | MIT |
