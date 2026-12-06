import type { BrowserContext, Page } from '@playwright/test';
import { parseDefinition } from '../src/puzzles/shikaku/engine/rules';
import { solve } from '../src/puzzles/shikaku/engine/solver';
import type { ShikakuDefinition, ShikakuRect } from '../src/puzzles/shikaku/engine/types';

export interface StoredSessionPayload {
  readonly id: string;
  readonly difficulty: string;
  readonly definition: unknown;
  readonly status: string;
  readonly history: readonly unknown[];
  readonly historyIndex: number;
  readonly updatedAt: number;
}

export async function readSessions(page: Page): Promise<StoredSessionPayload[]> {
  const rows = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('mindgrid');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<{ updatedAt: number; status: string }[]>((resolve, reject) => {
      const transaction = db.transaction('sessions', 'readonly');
      const request = transaction.objectStore('sessions').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    rows.sort((a, b) => {
      const playing = Number(b.status === 'playing') - Number(a.status === 'playing');
      return playing !== 0 ? playing : b.updatedAt - a.updatedAt;
    });
    return rows;
  });
  return rows as StoredSessionPayload[];
}

export async function readCurrentSession(page: Page): Promise<StoredSessionPayload> {
  const rows = await readSessions(page);
  const row = rows[0];
  if (!row) throw new Error('В IndexedDB нет сохранённой сессии');
  return row;
}

export interface StartedGame {
  readonly definition: ShikakuDefinition;
  readonly solution: readonly ShikakuRect[];
  readonly session: StoredSessionPayload;
}

export async function startEasyGame(page: Page): Promise<StartedGame> {
  await page.goto('/');
  await page.locator('.game-tile').filter({ hasText: 'Shikaku' }).click();
  await page.getByRole('button', { name: 'Лёгкая' }).click();
  await page.locator('.shikaku-board').waitFor();
  const session = await readCurrentSession(page);
  const definition = parseDefinition(session.definition);
  const result = solve(definition, { limit: 1, timeoutMs: 5000 });
  const solution = result.solutions[0];
  if (!solution) throw new Error('Сгенерированная головоломка не имеет решения');
  return { definition, solution, session };
}

async function boardGeometry(page: Page, definition: ShikakuDefinition) {
  const box = await page.locator('.shikaku-board').boundingBox();
  if (!box) throw new Error('Поле не отображается');
  return {
    box,
    cellWidth: box.width / definition.width,
    cellHeight: box.height / definition.height,
  };
}

function rectPoints(
  page: Page,
  definition: ShikakuDefinition,
  rect: ShikakuRect,
): Promise<{ startX: number; startY: number; endX: number; endY: number }> {
  return boardGeometry(page, definition).then(({ box, cellWidth, cellHeight }) => ({
    startX: box.x + (rect.x + 0.5) * cellWidth,
    startY: box.y + (rect.y + 0.5) * cellHeight,
    endX: box.x + (rect.x + rect.width - 0.5) * cellWidth,
    endY: box.y + (rect.y + rect.height - 0.5) * cellHeight,
  }));
}

export async function dragRect(
  page: Page,
  definition: ShikakuDefinition,
  rect: ShikakuRect,
): Promise<void> {
  const points = await rectPoints(page, definition, rect);
  await page.mouse.move(points.startX, points.startY);
  await page.mouse.down();
  await page.mouse.move(points.endX, points.endY, { steps: 6 });
  await page.mouse.up();
}

export async function touchDragRect(
  page: Page,
  context: BrowserContext,
  definition: ShikakuDefinition,
  rect: ShikakuRect,
): Promise<void> {
  const points = await rectPoints(page, definition, rect);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: points.startX, y: points.startY }],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: points.endX, y: points.endY }],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await cdp.detach();
}

export async function tapRect(
  page: Page,
  definition: ShikakuDefinition,
  rect: ShikakuRect,
): Promise<void> {
  const points = await rectPoints(page, definition, rect);
  await page.touchscreen.tap(points.startX, points.startY);
}
