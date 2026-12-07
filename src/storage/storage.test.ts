import { describe, expect, it } from 'vitest';
import {
  SESSION_STORAGE_VERSION,
  deletePlayingSessions,
  findUnfinishedSession,
  getSession,
  listSessions,
  listStats,
  recordCompletion,
  saveSession,
  statId,
  type StoredSession,
} from './sessions';
import { openDatabase } from './db';
import { DEFAULT_SETTINGS, loadSettings, normalizeSettings, saveSettings } from './settings';

function makeSession(overrides: Partial<StoredSession> = {}): StoredSession {
  return {
    id: `test-${Math.random().toString(36).slice(2)}`,
    puzzleType: 'storage-test',
    puzzleFormatVersion: 1,
    storageVersion: SESSION_STORAGE_VERSION,
    difficulty: 'easy',
    definition: { width: 3, height: 3, clues: [] },
    seed: 42,
    state: { rects: [] },
    history: [{ rects: [] }],
    historyIndex: 0,
    startedAt: 1000,
    elapsedMs: 0,
    status: 'playing',
    updatedAt: Date.now(),
    ...overrides,
  };
}

describe('хранение сессий', () => {
  it('сохраняет, читает и находит незавершённую игру', async () => {
    const session = makeSession();
    await saveSession(session);
    expect(await getSession(session.id)).toEqual(session);
    const unfinished = await findUnfinishedSession('storage-test');
    expect(unfinished?.id).toBe(session.id);
    expect((await listSessions()).some((item) => item.id === session.id)).toBe(true);
  });

  it('не теряет сохранения неизвестных типов', async () => {
    const unknown = makeSession({ puzzleType: 'future-puzzle' });
    await saveSession(unknown);
    expect((await listSessions()).some((item) => item.id === unknown.id)).toBe(true);
    expect(await findUnfinishedSession('future-puzzle')).toMatchObject({ id: unknown.id });
  });

  it('восстанавливает запись после закрытия соединения', async () => {
    const db = await openDatabase();
    db.close();
    const session = makeSession({ puzzleType: 'storage-reopen' });
    await saveSession(session);
    expect(await getSession(session.id)).toEqual(session);
  });

  it('удаляет все незавершённые партии выбранного типа', async () => {
    const first = makeSession({ puzzleType: 'storage-replace' });
    const second = makeSession({ puzzleType: 'storage-replace' });
    const other = makeSession({ puzzleType: 'storage-keep' });
    await saveSession(first);
    await saveSession(second);
    await saveSession(other);
    await deletePlayingSessions('storage-replace');
    expect(await findUnfinishedSession('storage-replace')).toBeUndefined();
    expect((await findUnfinishedSession('storage-keep'))?.id).toBe(other.id);
  });

  it('не считает завершённую игру незавершённой', async () => {
    const session = makeSession({ status: 'won', puzzleType: 'storage-won' });
    await saveSession(session);
    expect(await findUnfinishedSession('storage-won')).toBeUndefined();
  });
});

describe('статистика', () => {
  it('накапливает партии и хранит лучшее время', async () => {
    await recordCompletion('storage-stats', 'easy', 9000);
    await recordCompletion('storage-stats', 'easy', 5000);
    const row = (await listStats()).find((item) => item.id === statId('storage-stats', 'easy'));
    expect(row).toMatchObject({
      completed: 2,
      totalTimeMs: 14000,
      bestTimeMs: 5000,
    });
  });
});

describe('настройки', () => {
  it('возвращает значения по умолчанию для неизвестных данных', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ theme: 'neon' })).toEqual(DEFAULT_SETTINGS);
  });

  it('включает звук для старых записей без этого поля', () => {
    expect(normalizeSettings({ theme: 'dark' })).toEqual({ theme: 'dark', sound: true });
    expect(normalizeSettings({ theme: 'dark', sound: false })).toEqual({
      theme: 'dark',
      sound: false,
    });
    expect(normalizeSettings({ theme: 'dark', sound: 'no' })).toEqual({
      theme: 'dark',
      sound: true,
    });
  });

  it('сохраняет и читает тему и звук', async () => {
    await saveSettings({ theme: 'dark', sound: true });
    expect(await loadSettings()).toEqual({ theme: 'dark', sound: true });
    await saveSettings({ theme: 'system', sound: false });
    expect(await loadSettings()).toEqual({ theme: 'system', sound: false });
  });
});
