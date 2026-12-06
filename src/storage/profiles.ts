import {
  defaultNick,
  generateProfileToken,
  isProfileExpired,
  isProfileToken,
  normalizeNick,
} from '../core/identity';
import { openDatabase, requestResult, transactionDone } from './db';

export interface StoredProfile {
  readonly token: string;
  readonly nick: string;
  readonly createdAt: number;
  readonly lastSeenAt: number;
}

/**
 * Токен дублируется в localStorage: он нужен до открытия IndexedDB,
 * чтобы сразу восстановить адрес вида /<token> после запуска PWA.
 */
const TOKEN_KEY = 'mindgrid.profileToken';

export function readSavedToken(): string | null {
  try {
    const value = localStorage.getItem(TOKEN_KEY);
    return isProfileToken(value) ? value : null;
  } catch {
    return null;
  }
}

function writeSavedToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Приватный режим может запрещать localStorage: токен останется в адресе.
  }
}

export async function loadProfile(token: string): Promise<StoredProfile | undefined> {
  const db = await openDatabase();
  const tx = db.transaction('profiles', 'readonly');
  return requestResult(
    tx.objectStore('profiles').get(token) as IDBRequest<StoredProfile | undefined>,
  );
}

/** Последний известный профиль: запасной путь, если localStorage недоступен. */
export async function latestProfile(): Promise<StoredProfile | undefined> {
  const db = await openDatabase();
  const tx = db.transaction('profiles', 'readonly');
  const rows = await requestResult(
    tx.objectStore('profiles').getAll() as IDBRequest<StoredProfile[]>,
  );
  return rows.sort((a, b) => b.lastSeenAt - a.lastSeenAt)[0];
}

export async function saveProfile(profile: StoredProfile): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('profiles', 'readwrite');
  tx.objectStore('profiles').put(profile);
  await transactionDone(tx);
}

/** Удаляет профиль и все локальные данные, будто пользователя не было. */
export async function purgeLocalData(): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(['profiles', 'sessions', 'stats'], 'readwrite');
  tx.objectStore('profiles').clear();
  tx.objectStore('sessions').clear();
  tx.objectStore('stats').clear();
  await transactionDone(tx);
  writeSavedToken(null);
}

export interface ResolvedProfile {
  readonly profile: StoredProfile;
  /** Токен сменился: профиль создан заново или старый истёк. */
  readonly tokenChanged: boolean;
}

function createProfile(token: string, now: number): StoredProfile {
  return {
    token,
    nick: defaultNick(token),
    createdAt: now,
    lastSeenAt: now,
  };
}

/**
 * Находит профиль по токену из адреса, сохранённому токену или создаёт новый.
 * Просроченный профиль (90 дней без визитов) удаляется вместе с данными.
 */
export async function resolveProfile(
  requestedToken: string | null,
  now: number = Date.now(),
): Promise<ResolvedProfile> {
  const saved = readSavedToken();
  const fallback = saved ? null : await latestProfile();
  const candidate = isProfileToken(requestedToken)
    ? requestedToken
    : (saved ?? fallback?.token ?? null);

  if (candidate) {
    const existing = await loadProfile(candidate);
    if (existing) {
      if (!isProfileExpired(existing.lastSeenAt, now)) {
        const touched = { ...existing, lastSeenAt: now };
        await saveProfile(touched);
        writeSavedToken(touched.token);
        return { profile: touched, tokenChanged: false };
      }
      await purgeLocalData();
      const fresh = createProfile(generateProfileToken(), now);
      await saveProfile(fresh);
      writeSavedToken(fresh.token);
      return { profile: fresh, tokenChanged: true };
    }
    // Профиль неизвестен этому устройству, но токен из адреса валиден:
    // это вход по чужой ссылке, личность сохраняется.
    const fresh = createProfile(candidate, now);
    await saveProfile(fresh);
    writeSavedToken(fresh.token);
    return { profile: fresh, tokenChanged: false };
  }

  const created = createProfile(generateProfileToken(), now);
  await saveProfile(created);
  writeSavedToken(created.token);
  return { profile: created, tokenChanged: true };
}

export async function touchProfile(
  profile: StoredProfile,
  now = Date.now(),
): Promise<StoredProfile> {
  const next = { ...profile, lastSeenAt: now };
  await saveProfile(next);
  return next;
}

export async function renameProfile(
  profile: StoredProfile,
  nick: string,
): Promise<StoredProfile> {
  const normalized = normalizeNick(nick);
  if (!normalized) throw new Error('Недопустимый ник');
  const next = { ...profile, nick: normalized };
  await saveProfile(next);
  return next;
}

/** Новый профиль на этом устройстве: прежние данные удаляются. */
export async function startFreshProfile(now = Date.now()): Promise<StoredProfile> {
  await purgeLocalData();
  const profile = createProfile(generateProfileToken(), now);
  await saveProfile(profile);
  writeSavedToken(profile.token);
  return profile;
}
