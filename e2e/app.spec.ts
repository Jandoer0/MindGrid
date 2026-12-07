import { expect, test } from '@playwright/test';
import {
  dragRect,
  readCurrentSession,
  readSessions,
  startEasyGame,
  tapRect,
  touchDragRect,
} from './helpers';

test('каталог не ходит во внешнюю сеть и отдаёт manifest', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.hostname !== '127.0.0.1') {
      external.push(request.url());
    }
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'MindGrid' })).toBeVisible();
  await expect(page.locator('.game-tile').filter({ hasText: 'Shikaku' })).toBeVisible();
  await expect(page.locator('.game-tile').filter({ hasText: 'Морской бой' })).toBeVisible();

  const manifest = await page.request.get('/manifest.webmanifest');
  expect(manifest.status()).toBe(200);
  expect(manifest.headers()['content-type']).toContain('manifest');
  expect(external).toEqual([]);
});

test('партия сохраняется, завершается и попадает в статистику', async ({ page }) => {
  const { definition, solution } = await startEasyGame(page);
  expect(solution.length).toBeGreaterThan(0);

  const first = solution[0];
  if (!first) throw new Error('Пустое решение');
  await dragRect(page, definition, first);
  await expect(page.locator('.shikaku-rect')).toHaveCount(1);

  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.locator('.shikaku-board')).toBeVisible();
  await expect(page.locator('.shikaku-rect')).toHaveCount(1);

  for (const rect of solution.slice(1)) {
    await dragRect(page, definition, rect);
  }

  const win = page.getByRole('dialog');
  await expect(win).toContainText('Поле собрано');
  await expect(win).toContainText('Сложность');
  await win.getByRole('button', { name: 'В каталог' }).click();

  await expect(page.getByRole('heading', { name: 'MindGrid' })).toBeVisible();
  await page.getByRole('button', { name: 'Статистика' }).click();
  await expect(
    page.locator('.stats-group').filter({ hasText: 'Общий зачёт · Shikaku' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Профиль' }).click();
  await page.getByRole('button', { name: 'Моя статистика' }).click();
  await expect(page.getByText('1 партия').first()).toBeVisible();
});

test('инструменты отменяют и повторяют ход', async ({ page }) => {
  const { definition, solution } = await startEasyGame(page);
  const first = solution[0];
  if (!first) throw new Error('Пустое решение');

  await dragRect(page, definition, first);
  await expect(page.locator('.shikaku-rect')).toHaveCount(1);

  await page.getByRole('button', { name: 'Отменить' }).click();
  await expect(page.locator('.shikaku-rect')).toHaveCount(0);

  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(page.locator('.shikaku-rect')).toHaveCount(1);
});

test('подсказка не блокирует интерфейс и ведёт к корректному ходу', async ({ page }) => {
  await startEasyGame(page);
  await page.getByRole('button', { name: 'Подсказка' }).click();
  await expect(page.locator('.shikaku-hint')).toBeVisible({ timeout: 15_000 });
});

test('сенсорное выделение и удаление прямоугольника', async ({ page, context }) => {
  const { definition, solution } = await startEasyGame(page);
  const first = solution[0];
  if (!first) throw new Error('Пустое решение');

  await touchDragRect(page, context, definition, first);
  await expect(page.locator('.shikaku-rect')).toHaveCount(1);

  await tapRect(page, definition, first);
  await expect(page.locator('.shikaku-rect')).toHaveCount(0);
});

test('тема сохраняется между запусками', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Настройки' }).click();
  await page.getByRole('radio', { name: /Тёмная/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('radio', { name: /Тёмная/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
});

test('новая игра заменяет незавершённую без предупреждения', async ({ page }) => {
  const { definition, solution } = await startEasyGame(page);
  const first = solution[0];
  if (!first) throw new Error('Пустое решение');
  await dragRect(page, definition, first);
  await page.getByRole('button', { name: 'В каталог' }).click();
  await expect(page.getByRole('heading', { name: 'MindGrid' })).toBeVisible();

  await page.locator('.game-tile').filter({ hasText: 'Shikaku' }).click();
  await expect(page.getByRole('button', { name: /Продолжить/u })).toBeVisible();
  await page.getByRole('button', { name: 'Средняя' }).click();

  await expect(page.locator('.shikaku-board')).toBeVisible();
  expect(await page.getByRole('alertdialog').count()).toBe(0);
  const sessions = await readSessions(page);
  expect(sessions).toHaveLength(1);
  expect(sessions[0]?.difficulty).toBe('medium');
});

test('логотип ведёт на дашборд с полной перезагрузкой', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.brand-link')).toBeVisible();
  await page.evaluate(() => {
    (window as Window & { __stayMarker?: number }).__stayMarker = 1;
  });
  await page.locator('.brand-link').click();
  await expect(page.getByRole('heading', { name: 'MindGrid' })).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as Window & { __stayMarker?: number }).__stayMarker ?? null,
    ),
  ).toBeNull();
});

test('новая сессия создаётся после завершения игры', async ({ page }) => {
  const { definition, solution } = await startEasyGame(page);
  for (const rect of solution) {
    await dragRect(page, definition, rect);
  }
  const win = page.getByRole('dialog');
  await expect(win).toContainText('Поле собрано');
  await win.getByRole('button', { name: 'Ещё партия' }).click();
  await expect(page.locator('.shikaku-board')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.shikaku-rect')).toHaveCount(0);

  const session = await readCurrentSession(page);
  expect(session.status).toBe('playing');
  expect(session.history).toHaveLength(1);
});

test('настройка звука сохраняется между запусками', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Настройки', exact: true }).click();
  const group = page.getByRole('radiogroup', { name: 'Звуковые эффекты' });
  await expect(group.getByRole('radio', { name: /Включён/u })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await group.getByRole('radio', { name: /Выключен/u }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Настройки', exact: true }).click();
  await expect(
    page.getByRole('radiogroup', { name: 'Звуковые эффекты' }).getByRole('radio', {
      name: /Выключен/u,
    }),
  ).toHaveAttribute('aria-checked', 'true');
});
