import { expect, test } from '@playwright/test';

test('сетевые шахматы: два игрока, ход, ничья и сдача', async ({ browser }) => {
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const first = await contextA.newPage();
  const second = await contextB.newPage();

  for (const page of [first, second]) {
    await page.goto('/');
    await page.locator('.game-tile').filter({ hasText: 'Шахматы' }).click();
  }

  // Оба игрока встают в очередь шахмат.
  await first.getByRole('button', { name: 'Против игрока' }).click();
  await first.getByRole('button', { name: 'Найти соперника' }).click();
  await second.getByRole('button', { name: 'Против игрока' }).click();
  await second.getByRole('button', { name: 'Найти соперника' }).click();

  await expect(first.locator('.chess-board')).toBeVisible({ timeout: 20_000 });
  await expect(second.locator('.chess-board')).toBeVisible({ timeout: 20_000 });

  // Цвета случайные: ищем того, кто ходит первым.
  const firstIsWhite = (await first.locator('.online-opponent').innerText()).includes('белыми');
  const white = firstIsWhite ? first : second;
  const black = firstIsWhite ? second : first;

  await white.getByRole('gridcell', { name: /^e2/u }).click();
  await white.getByRole('gridcell', { name: /^e4$/u }).click();
  await expect(black.locator('.chess-moves li').first()).toContainText('e2e4', {
    timeout: 15_000,
  });
  await expect(black.locator('.bs-status')).toContainText('Ваш ход');

  // Чёрные предлагают ничью, белые принимают.
  await black.getByRole('button', { name: 'Предложить ничью' }).click();
  await expect(white.getByText('Соперник предлагает ничью')).toBeVisible({ timeout: 15_000 });
  await white.getByRole('button', { name: 'Принять' }).click();
  await expect(white.locator('.bs-status')).toContainText('Ничья', { timeout: 15_000 });
  await expect(black.locator('.bs-status')).toContainText('Ничья', { timeout: 15_000 });

  // Новая партия: сдача завершает матч поражением сдавшегося.
  await first.locator('.game-header .icon-button').click();
  await second.locator('.game-header .icon-button').click();
  for (const page of [first, second]) {
    await page.locator('.game-tile').filter({ hasText: 'Шахматы' }).click();
    await page.getByRole('button', { name: 'Против игрока' }).click();
  }
  await first.getByRole('button', { name: 'Найти соперника' }).click();
  await second.getByRole('button', { name: 'Найти соперника' }).click();
  await expect(first.locator('.chess-board')).toBeVisible({ timeout: 20_000 });
  await expect(second.locator('.chess-board')).toBeVisible({ timeout: 20_000 });

  await first.getByRole('button', { name: 'Сдаться' }).click();
  await expect(first.locator('.bs-status')).toContainText('Поражение', { timeout: 15_000 });
  await expect(second.locator('.bs-status')).toContainText('Победа', { timeout: 15_000 });

  await contextA.close();
  await contextB.close();
});
