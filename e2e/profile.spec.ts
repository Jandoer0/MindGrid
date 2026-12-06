import { expect, test } from '@playwright/test';

test('пользователь получает ссылку и профиль переживает перезагрузку', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/[a-z0-9]{12}$/u);
  const firstUrl = page.url();

  await page.getByRole('button', { name: 'Профиль', exact: true }).click();
  const link = await page.locator('.link-value').innerText();
  expect(link).toBe(firstUrl);

  await page.getByLabel('Как вас показывать в рейтинге').fill('Адмирал');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText('Ник сохранён')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: 'Профиль', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Профиль', exact: true }).click();
  await expect(page.getByLabel('Как вас показывать в рейтинге')).toHaveValue('Адмирал');
  expect(page.url()).toBe(`${firstUrl}/profile`);
});

test('ссылка открывает того же пользователя на другом устройстве', async ({ page, browser }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Профиль', exact: true }).click();
  await page.getByLabel('Как вас показывать в рейтинге').fill('Штурман');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText('Ник сохранён')).toBeVisible();
  const link = await page.locator('.link-value').innerText();
  const token = link.split('/').pop() ?? '';
  // Ник уходит на сервер в фоне: дожидаемся, чтобы проверка второго устройства была честной.
  await expect
    .poll(async () => {
      const response = await page.request.get(`/api/profile/${token}`);
      const body = (await response.json()) as { profile?: { nick?: string } };
      return body.profile?.nick;
    })
    .toBe('Штурман');

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await otherPage.goto(link);
  await expect(otherPage.locator('.brand h1')).toBeVisible();
  await otherPage.getByRole('button', { name: 'Профиль', exact: true }).click();
  await expect(otherPage.getByLabel('Как вас показывать в рейтинге')).toHaveValue('Штурман');
  await other.close();
});
