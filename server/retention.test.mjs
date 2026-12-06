import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createStore, openDatabase } from './db.mjs';

const DAY = 24 * 60 * 60 * 1000;
const OLD = 'aaaaaaaaaaaa';
const ACTIVE = 'bbbbbbbbbbbb';

test('неактивный профиль удаляется вместе с результатами и матчами', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'mindgrid-retention-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = createStore(openDatabase(dir));
  const now = Date.now();

  store.createProfile(OLD, 'Старый', now - 100 * DAY);
  store.createProfile(ACTIVE, 'Активный', now);
  store.addResult({
    id: 'r-old',
    token: OLD,
    game: 'battleship',
    difficulty: 'medium',
    score: 500,
    durationMs: 1000,
    finishedAt: now - 100 * DAY,
  });
  store.addResult({
    id: 'r-active',
    token: ACTIVE,
    game: 'battleship',
    difficulty: 'medium',
    score: 300,
    durationMs: 1000,
    finishedAt: now,
  });

  const cutoff = now - 90 * DAY;
  const expired = store.expiredProfiles(cutoff);
  assert.deepEqual(expired, [OLD]);

  for (const token of expired) store.deleteProfile(token);
  assert.equal(store.getProfile(OLD), undefined);
  assert.equal(store.getProfile(ACTIVE)?.nick, 'Активный');
  assert.equal(store.statsFor(OLD).length, 0);
  assert.equal(store.statsFor(ACTIVE).length, 1);
  assert.equal(store.leaderboard('battleship', 10).length, 1);
});

test('повторная отправка результата не дублирует очки', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'mindgrid-idempotent-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = createStore(openDatabase(dir));
  store.createProfile(ACTIVE, 'Игрок', Date.now());
  const result = {
    id: 'same-result',
    token: ACTIVE,
    game: 'shikaku',
    difficulty: 'easy',
    score: 200,
    durationMs: 1000,
    finishedAt: Date.now(),
  };
  store.addResult(result);
  store.addResult(result);
  const rows = store.statsFor(ACTIVE);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].games, 1);
  assert.equal(rows[0].score, 200);
});
