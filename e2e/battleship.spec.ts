import { expect, test, type Page } from '@playwright/test';

async function startComputerGame(page: Page) {
  await page.goto('/');
  const card = page.locator('.game-card').filter({ hasText: 'Морской бой' });
  await card.getByRole('button', { name: 'Лёгкая' }).click();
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

test('онлайн-матч сводит двух игроков и передаёт ход', async ({ browser }) => {
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const a = await contextA.newPage();
  const b = await contextB.newPage();

  const join = async (page: Page) => {
    await page.goto('/');
    await page
      .locator('.game-card')
      .filter({ hasText: 'Морской бой' })
      .getByRole('button', { name: 'Против игрока' })
      .click();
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
