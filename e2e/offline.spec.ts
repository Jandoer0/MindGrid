import { expect, test } from '@playwright/test';
import { startEasyGame } from './helpers';

test('приложение работает без сети после первой загрузки', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'MindGrid' })).toBeVisible();

  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'MindGrid' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Shikaku' })).toBeVisible();

  await context.setOffline(false);
});

test('сохранённая партия открывается офлайн', async ({ page, context }) => {
  await startEasyGame(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await expect(page.locator('.shikaku-board')).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.shikaku-board')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Shikaku' })).toBeVisible();

  await context.setOffline(false);
});
