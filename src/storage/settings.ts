import { openDatabase, requestResult, transactionDone } from './db';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface AppSettings {
  readonly theme: ThemePreference;
  /** Короткие звуковые сигналы интерфейса и морского боя. */
  readonly sound: boolean;
}

const SETTINGS_KEY = 'app';
// Дубликат темы в localStorage: его можно прочитать синхронно до первого
// рендера, иначе тёмная тема начинается со вспышки светлого фона.
const THEME_HINT_KEY = 'mindgrid.theme';

export const DEFAULT_SETTINGS: AppSettings = { theme: 'system', sound: true };

interface StoredSettings {
  readonly key: string;
  readonly value: unknown;
}

export function normalizeSettings(value: unknown): AppSettings {
  if (typeof value !== 'object' || value === null) return DEFAULT_SETTINGS;
  const data = value as Record<string, unknown>;
  const theme = data['theme'];
  // Отсутствие поля — старая запись настроек: звук по умолчанию включён.
  const sound = typeof data['sound'] === 'boolean' ? data['sound'] : DEFAULT_SETTINGS.sound;
  if (theme === 'light' || theme === 'dark' || theme === 'system') {
    return { theme, sound };
  }
  return { ...DEFAULT_SETTINGS, sound };
}

export function readThemeHint(): ThemePreference | null {
  try {
    const value = window.localStorage.getItem(THEME_HINT_KEY);
    return value === 'light' || value === 'dark' || value === 'system' ? value : null;
  } catch {
    return null;
  }
}

export function writeThemeHint(theme: ThemePreference): void {
  try {
    window.localStorage.setItem(THEME_HINT_KEY, theme);
  } catch {
    // Приватный режим может запрещать localStorage: тема всё равно живёт в IndexedDB.
  }
}

export async function loadSettings(): Promise<AppSettings> {
  const db = await openDatabase();
  const tx = db.transaction('settings', 'readonly');
  const row = await requestResult(
    tx.objectStore('settings').get(SETTINGS_KEY) as IDBRequest<StoredSettings | undefined>,
  );
  return normalizeSettings(row?.value);
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  writeThemeHint(settings.theme);
  const db = await openDatabase();
  const tx = db.transaction('settings', 'readwrite');
  tx.objectStore('settings').put({ key: SETTINGS_KEY, value: settings });
  await transactionDone(tx);
}
