import { expect, test, type Page } from '@playwright/test';

async function startComputerGame(page: Page) {
  await page.goto('/');
  await page.locator('.game-tile').filter({ hasText: 'Морской бой' }).click();
  await page.getByRole('button', { name: 'Лёгкая' }).click();
  await page.locator('.bs-placer').waitFor();
  await page.getByRole('button', { name: 'Расставить случайно' }).click();
  await page.getByRole('button', { name: 'В бой' }).click();
  await page.locator('.bs-battle').waitFor();
}

test('партия с компьютером: выстрелы и сохранение хода', async ({ page }) => {
  await startComputerGame(page);
  const cells = page.locator('.bs-board--enemy button');
  await expect(cells).toHaveCount(100);

  await cells.nth(3).click();
  await expect(page.locator('.bs-board--enemy .bs-mark')).toHaveCount(1);
  // Попадание оставляет ход компьютеру: дожидаемся, пока он промахнётся.
  await expect(page.locator('.bs-status')).toContainText('Ваш ход', { timeout: 20_000 });

  await page.reload();
  await expect(page.locator('.bs-battle')).toBeVisible();
  await expect(page.locator('.bs-board--enemy .bs-mark')).toHaveCount(1);
});

test('поражение завершает партию и попадает в статистику', async ({ page }) => {
  await startComputerGame(page);

  // Довести партию до поражения через UI долго и недетерминированно:
  // подставляем терминальное состояние в сохранение, как после реального боя.
  await page.evaluate(async () => {
    const open = indexedDB.open('mindgrid');
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const read = db.transaction('sessions', 'readonly');
    interface StoredSession {
      puzzleType: string;
      state: Record<string, unknown>;
      history: unknown[];
      historyIndex: number;
      [key: string]: unknown;
    }
    const rows = await new Promise<StoredSession[]>((resolve, reject) => {
      const request = read.objectStore('sessions').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const session = rows.find((row) => row.puzzleType === 'battleship');
    if (!session) throw new Error('сессия не найдена');

    const state = {
      ...session.state,
      phase: 'finished',
      turn: 'enemy',
      winner: 'enemy',
    };
    const history = [...session.history];
    history[session.historyIndex] = state;
    const write = db.transaction('sessions', 'readwrite');
    write.objectStore('sessions').put({
      ...session,
      state,
      history,
      status: 'playing',
    });
    await new Promise<void>((resolve, reject) => {
      write.oncomplete = () => resolve();
      write.onerror = () => reject(write.error);
    });
    db.close();
  });

  await page.reload();
  const overlay = page.getByRole('dialog');
  await expect(overlay).toContainText('Флот потоплен');
  await expect(overlay.getByRole('button', { name: 'В каталог' })).toBeVisible();
  await overlay.getByRole('button', { name: 'В каталог' }).click();

  await page.getByRole('button', { name: 'Статистика' }).click();
  await page.getByRole('button', { name: 'Профиль' }).click();
  await page.getByRole('button', { name: 'Моя статистика' }).click();
  await page.getByRole('button', { name: 'Морской бой', pressed: false }).click();
  await expect(page.getByText('1 партия').first()).toBeVisible();
});

test('окно победы стоит по центру поля противника', async ({ page }) => {
  await startComputerGame(page);

  // Победа подставляется в сохранение: разыграть полный бой через UI слишком долго.
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('mindgrid');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    interface StoredSession {
      puzzleType: string;
      state: Record<string, unknown>;
      history: unknown[];
      historyIndex: number;
      [key: string]: unknown;
    }
    const rows = await new Promise<StoredSession[]>((resolve, reject) => {
      const request = db.transaction('sessions', 'readonly').objectStore('sessions').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const session = rows.find((row) => row.puzzleType === 'battleship');
    if (!session) throw new Error('сессия не найдена');
    const state = { ...session.state, phase: 'finished', turn: 'enemy', winner: 'player' };
    const history = [...session.history];
    history[session.historyIndex] = state;
    const write = db.transaction('sessions', 'readwrite');
    write.objectStore('sessions').put({ ...session, state, history, status: 'playing' });
    await new Promise<void>((resolve, reject) => {
      write.oncomplete = () => resolve();
      write.onerror = () => reject(write.error);
    });
    db.close();
  });

  await page.reload();
  const overlay = page.getByRole('dialog');
  await expect(overlay).toContainText('Флот противника уничтожен');
  const board = await page.locator('.bs-board--enemy').boundingBox();
  const card = await overlay.boundingBox();
  if (!board || !card) throw new Error('Поле или окно итога не отрисованы');
  const boardCenterX = board.x + board.width / 2;
  const boardCenterY = board.y + board.height / 2;
  expect(Math.abs(card.x + card.width / 2 - boardCenterX)).toBeLessThanOrEqual(1);
  expect(Math.abs(card.y + card.height / 2 - boardCenterY)).toBeLessThanOrEqual(1);
});

test('онлайн-матч сводит двух игроков и передаёт ход', async ({ browser }) => {
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const a = await contextA.newPage();
  const b = await contextB.newPage();

  const join = async (page: Page) => {
    await page.goto('/');
    await page.locator('.game-tile').filter({ hasText: 'Морской бой' }).click();
    await page.getByRole('button', { name: 'Против игрока' }).click();
    await page.getByRole('button', { name: 'Найти соперника' }).click();
    await page.locator('.bs-placer').waitFor({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Расставить случайно' }).click();
    await page.getByRole('button', { name: 'В бой' }).click();
    await page.locator('.bs-board--enemy').waitFor({ timeout: 15_000 });
  };

  await Promise.all([join(a), join(b)]);

  const statusA = await a.locator('.bs-status').innerText();
  const statusB = await b.locator('.bs-status').innerText();
  const shooter = statusA.includes('Ваш ход') ? a : b;
  const waiter = shooter === a ? b : a;
  expect(statusA.includes('Ваш ход') || statusB.includes('Ваш ход')).toBe(true);

  const shotCell = shooter.locator('.bs-board--enemy button').first();
  await shotCell.click();
  await expect(shooter.locator('.bs-board--enemy .bs-mark')).toHaveCount(1);
  // Выстрел виден сопернику на его поле.
  await expect(waiter.locator('.bs-board--own .bs-mark')).toHaveCount(1, { timeout: 20_000 });

  // Попадание оставляет ход, промах передаёт его — по правилам игры.
  const wasHit = await shotCell.evaluate(
    (element) =>
      element.classList.contains('bs-cell--hit') ||
      element.classList.contains('bs-cell--sunk'),
  );
  if (wasHit) {
    await expect(shooter.locator('.bs-status')).toContainText('Ваш ход');
  } else {
    await expect(waiter.locator('.bs-status')).toContainText('Ваш ход', { timeout: 20_000 });
  }

  await contextA.close();
  await contextB.close();
});

test('шапка боя не двигает поле и держит размер плашек счёта', async ({ page }) => {
  await startComputerGame(page);
  const board = page.locator('.bs-board--enemy');
  const cells = board.locator('button');
  const status = page.locator('.bs-status');

  const tiles = page.locator('.bs-score-side');
  const enemyTile = await tiles.nth(0).boundingBox();
  const ownTile = await tiles.nth(1).boundingBox();
  if (!enemyTile || !ownTile) throw new Error('Плашки счёта не отрисованы');
  expect(enemyTile.width).toBe(ownTile.width);
  // Перекидная цифра: выше, чем шире, и размер не зависит от числа.
  expect(enemyTile.height).toBeGreaterThan(enemyTile.width);

  const boardBox = await board.boundingBox();
  if (!boardBox) throw new Error('Поле противника не отрисовано');

  // Ищем промах: он передаёт ход противнику и меняет текст статуса.
  let missed = false;
  for (let index = 0; index < 100 && !missed; index += 1) {
    await cells.nth(index).click();
    missed = await status.evaluate((node) => node.textContent === 'Ход противника');
  }
  expect(missed).toBe(true);

  const duringEnemyTurn = await board.boundingBox();
  expect(duringEnemyTurn?.y).toBe(boardBox.y);

  await expect(status).toContainText('Ваш ход', { timeout: 20_000 });
  const duringYourTurn = await board.boundingBox();
  expect(duringYourTurn?.y).toBe(boardBox.y);
  expect(duringYourTurn?.height).toBe(boardBox.height);

  const afterTiles = page.locator('.bs-score-side');
  const ownAfter = await afterTiles.nth(1).boundingBox();
  expect(ownAfter?.width).toBe(ownTile.width);
  expect(ownAfter?.height).toBe(ownTile.height);
});
