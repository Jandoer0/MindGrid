import { openDatabase, requestResult, transactionDone } from './db';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface AppSettings {
  readonly theme: ThemePreference;
}

const SETTINGS_KEY = 'app';

export const DEFAULT_SETTINGS: AppSettings = { theme: 'system' };

interface StoredSettings {
  readonly key: string;
  readonly value: unknown;
}

export function normalizeSettings(value: unknown): AppSettings {
  if (typeof value !== 'object' || value === null) return DEFAULT_SETTINGS;
  const data = value as Record<string, unknown>;
  const theme = data['theme'];
  if (theme === 'light' || theme === 'dark' || theme === 'system') {
    return { theme };
  }
  return DEFAULT_SETTINGS;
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
  const db = await openDatabase();
  const tx = db.transaction('settings', 'readwrite');
  tx.objectStore('settings').put({ key: SETTINGS_KEY, value: settings });
  await transactionDone(tx);
}
