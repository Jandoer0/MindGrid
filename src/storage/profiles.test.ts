import { describe, expect, it } from 'vitest';
import {
  purgeLocalData,
  renameProfile,
  resolveProfile,
  saveProfile,
  startFreshProfile,
} from './profiles';
import { listSessions, listStats, recordCompletion, saveSession, SESSION_STORAGE_VERSION, type StoredSession } from './sessions';
import { PROFILE_TTL_MS, generateProfileToken } from '../core/identity';

function makeSession(id: string): StoredSession {
  const now = Date.now();
  return {
    id,
    puzzleType: 'profile-test',
    puzzleFormatVersion: 1,
    storageVersion: SESSION_STORAGE_VERSION,
    difficulty: 'easy',
    definition: { width: 2, height: 2, clues: [] },
    seed: 1,
    state: {},
    history: [{}],
    historyIndex: 0,
    startedAt: now,
    elapsedMs: 0,
    status: 'playing',
    updatedAt: now,
  };
}

describe('профиль пользователя', () => {
  it('создаёт профиль при первом заходе и переиспользует его', async () => {
    const first = await resolveProfile(null);
    expect(first.profile.token).toHaveLength(12);
    const second = await resolveProfile(null);
    expect(second.profile.token).toBe(first.profile.token);
    expect(second.profile.nick).toBe(first.profile.nick);
  });

  it('входит по токену из ссылки и сохраняет ник', async () => {
    const token = generateProfileToken();
    const resolved = await resolveProfile(token);
    expect(resolved.profile.token).toBe(token);
    const renamed = await renameProfile(resolved.profile, '  Морской   волк ');
    expect(renamed.nick).toBe('Морской волк');
    await expect(renameProfile(resolved.profile, '!')).rejects.toThrow();
  });

  it('удаляет профиль и данные после 90 дней неактивности', async () => {
    const token = generateProfileToken();
    const now = Date.now();
    await saveProfile({ token, nick: 'Старый', createdAt: now - PROFILE_TTL_MS, lastSeenAt: now - PROFILE_TTL_MS });

    const sessionId = `profile-expired-${token}`;
    await saveSession(makeSession(sessionId));
    await recordCompletion('profile-test', 'easy', 1000);
    expect((await listStats()).length).toBeGreaterThan(0);

    const resolved = await resolveProfile(token, now);
    expect(resolved.tokenChanged).toBe(true);
    expect(resolved.profile.token).not.toBe(token);
    expect(await listSessions()).toHaveLength(0);
    expect(await listStats()).toHaveLength(0);
  });

  it('не удаляет активный профиль и обновляет отметку визита', async () => {
    const token = generateProfileToken();
    const now = Date.now();
    await saveProfile({ token, nick: 'Живой', createdAt: now, lastSeenAt: now });
    const resolved = await resolveProfile(token, now + 1000);
    expect(resolved.tokenChanged).toBe(false);
    expect(resolved.profile.lastSeenAt).toBe(now + 1000);
  });

  it('новый профиль стирает локальные данные', async () => {
    const resolved = await resolveProfile(null);
    await saveSession(makeSession(`profile-fresh-${resolved.profile.token}`));
    const fresh = await startFreshProfile();
    expect(fresh.token).not.toBe(resolved.profile.token);
    expect(await listSessions()).toHaveLength(0);
  });

  it('полностью очищает хранилище', async () => {
    await saveSession(makeSession('profile-purge'));
    await purgeLocalData();
    expect(await listSessions()).toHaveLength(0);
    expect(await listStats()).toHaveLength(0);
  });
});
