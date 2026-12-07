import { expect, test, type Page } from '@playwright/test';

async function startComputerGame(page: Page, level = 'Новичок') {
  await page.goto('/');
  await page.locator('.game-tile').filter({ hasText: 'Шахматы' }).click();
  await page.getByRole('button', { name: level }).click();
  await page.locator('.chess-board').waitFor();
}

test('партия с компьютером: ход, ответ движка и продолжение после перезагрузки', async ({
  page,
}) => {
  await startComputerGame(page);

  await page.getByRole('gridcell', { name: /^e2/u }).click();
  await page.getByRole('gridcell', { name: /^e4$/u }).click();

  const moves = page.locator('.chess-moves li');
  await expect(moves).toHaveCount(1);
  await expect(moves.first()).toContainText('e4');
  // Фейковый движок отвечает первым легальным ходом — конкретный ход не важен.
  const engineReply = moves.first().locator('span').nth(2);
  await expect(engineReply).not.toHaveText('', { timeout: 15_000 });
  await expect(page.locator('.bs-status')).toContainText('Ваш ход');
  await expect(page.locator('.chess-advantage')).toBeVisible();
  await expect(page.locator('.chess-trophies--mine')).toHaveCount(1);
  await expect(page.locator('.chess-trophies--theirs')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Перевернуть' })).toBeVisible();

  await page.reload();
  await expect(page.locator('.chess-board')).toBeVisible();
  await expect(page.locator('.chess-moves li')).toHaveCount(1);
  await expect(page.locator('.chess-moves li').first().locator('span').nth(2)).not.toHaveText('');
});

test('игра чёрными: первый ход делает компьютер', async ({ page }) => {
  await page.goto('/');
  await page.locator('.game-tile').filter({ hasText: 'Шахматы' }).click();
  await page.getByRole('button', { name: 'Чёрные' }).click();
  await page.getByRole('button', { name: 'Новичок' }).click();
  await page.locator('.chess-board').waitFor();

  const moves = page.locator('.chess-moves li');
  await expect(moves).toHaveCount(1, { timeout: 15_000 });
  await expect(moves.first().locator('span').nth(1)).not.toHaveText('');
  await expect(page.locator('.bs-status')).toContainText('Ваш ход');
});

test('сдача завершает партию поражением', async ({ page }) => {
  await startComputerGame(page);
  await page.getByRole('button', { name: 'Сдаться' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Партия проиграна');
  await expect(dialog.getByRole('button', { name: 'Ещё партия' })).toBeVisible();
});
