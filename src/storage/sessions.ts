import type { Difficulty } from '../core/types';
import {
  openDatabase,
  requestResult,
  resetDatabaseConnection,
  transactionDone,
} from './db';

export const SESSION_STORAGE_VERSION = 1;

export interface StoredSession {
  readonly id: string;
  readonly puzzleType: string;
  readonly puzzleFormatVersion: number;
  readonly storageVersion: number;
  readonly difficulty: Difficulty;
  readonly definition: unknown;
  readonly seed: number | null;
  readonly state: unknown;
  readonly history: readonly unknown[];
  readonly historyIndex: number;
  readonly startedAt: number;
  readonly elapsedMs: number;
  readonly status: 'playing' | 'won' | 'lost' | 'draw';
  /** Результат завершённой партии уже записан в статистику. */
  readonly resultRecorded?: boolean;
  readonly updatedAt: number;
}

export async function getSession(id: string): Promise<StoredSession | undefined> {
  const db = await openDatabase();
  const tx = db.transaction('sessions', 'readonly');
  return requestResult(tx.objectStore('sessions').get(id) as IDBRequest<StoredSession | undefined>);
}

export async function listSessions(): Promise<StoredSession[]> {
  const db = await openDatabase();
  const tx = db.transaction('sessions', 'readonly');
  const all = await requestResult(
    tx.objectStore('sessions').getAll() as IDBRequest<StoredSession[]>,
  );
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function findUnfinishedSession(
  puzzleType: string,
): Promise<StoredSession | undefined> {
  const sessions = await listSessions();
  return sessions.find(
    (session) => session.puzzleType === puzzleType && session.status === 'playing',
  );
}

function isInvalidStateError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'InvalidStateError'
  );
}

async function putSession(session: StoredSession): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('sessions', 'readwrite');
  tx.objectStore('sessions').put(session);
  await transactionDone(tx);
}

export async function saveSession(session: StoredSession): Promise<void> {
  try {
    await putSession(session);
  } catch (error) {
    if (!isInvalidStateError(error)) throw error;
    // Соединение закрылось из-за обновления схемы в другой вкладке:
    // открываем заново и один раз повторяем запись.
    resetDatabaseConnection();
    await putSession(session);
  }
}

export async function deleteSession(id: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('sessions', 'readwrite');
  tx.objectStore('sessions').delete(id);
  await transactionDone(tx);
}

export async function deletePlayingSessions(puzzleType: string): Promise<void> {
  const sessions = await listSessions();
  const ids = sessions
    .filter((session) => session.puzzleType === puzzleType && session.status === 'playing')
    .map((session) => session.id);
  if (ids.length === 0) return;
  const db = await openDatabase();
  const tx = db.transaction('sessions', 'readwrite');
  const store = tx.objectStore('sessions');
  for (const id of ids) store.delete(id);
  await transactionDone(tx);
}

export interface StoredStat {
  readonly id: string;
  readonly puzzleType: string;
  readonly difficulty: Difficulty;
  readonly completed: number;
  readonly totalTimeMs: number;
  readonly bestTimeMs: number;
  readonly lastCompletedAt: number;
}

export function statId(puzzleType: string, difficulty: Difficulty): string {
  return `${puzzleType}:${difficulty}`;
}

export async function recordCompletion(
  puzzleType: string,
  difficulty: Difficulty,
  elapsedMs: number,
): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('stats', 'readwrite');
  const stats = tx.objectStore('stats');
  const id = statId(puzzleType, difficulty);
  const existing = await requestResult(
    stats.get(id) as IDBRequest<StoredStat | undefined>,
  );
  const next: StoredStat = existing
    ? {
        ...existing,
        completed: existing.completed + 1,
        totalTimeMs: existing.totalTimeMs + elapsedMs,
        bestTimeMs:
          existing.bestTimeMs > 0 ? Math.min(existing.bestTimeMs, elapsedMs) : elapsedMs,
        lastCompletedAt: Date.now(),
      }
    : {
        id,
        puzzleType,
        difficulty,
        completed: 1,
        totalTimeMs: elapsedMs,
        bestTimeMs: elapsedMs,
        lastCompletedAt: Date.now(),
      };
  stats.put(next);
  await transactionDone(tx);
}

export async function listStats(): Promise<StoredStat[]> {
  const db = await openDatabase();
  const tx = db.transaction('stats', 'readonly');
  return requestResult(tx.objectStore('stats').getAll() as IDBRequest<StoredStat[]>);
}
