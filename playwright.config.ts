import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    trace: 'retain-on-failure',
    ignoreHTTPSErrors: true,
  },
  webServer: {
    // Проверяем тот же сервер, что и в контейнере: статика + API + SQLite.
    command:
      'rm -rf .data-e2e && npm run build && PORT=4173 HOST=127.0.0.1 DATA_DIR=.data-e2e STATIC_DIR=dist CHESS_ENGINE=fake node server/index.mjs',
    url: 'http://127.0.0.1:4173/healthz',
    reuseExistingServer: !process.env['CI'],
    timeout: 240_000,
  },
});
