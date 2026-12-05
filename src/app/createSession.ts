import type { Difficulty } from '../core/types';
import { registry } from '../puzzles/registry';
import {
  SESSION_STORAGE_VERSION,
  saveSession,
  type StoredSession,
} from '../storage/sessions';
import { generatePuzzle } from '../workers/dispatcher';

interface GeneratedPayload {
  readonly definition: unknown;
  readonly seed?: unknown;
  readonly difficulty?: unknown;
}

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

function isGeneratedPayload(value: unknown): value is GeneratedPayload {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Record<string, unknown>;
  return typeof data['definition'] === 'object' && data['definition'] !== null;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `session-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function makeSeed(): number {
  const random = Math.floor(Math.random() * 0xffffffff);
  return (Date.now() ^ random) >>> 0;
}

export async function createSession(
  puzzleType: string,
  difficulty: Difficulty,
): Promise<string> {
  const runtime = registry.require(puzzleType);
  const seed = makeSeed();
  const raw = await generatePuzzle(
    puzzleType,
    { difficulty, seed },
    () => runtime.generate({ difficulty, seed }),
  );
  if (!isGeneratedPayload(raw)) {
    throw new Error('Генератор вернул некорректные данные');
  }
  const definition = runtime.parseDefinition(raw.definition);
  const state = runtime.createInitialState(definition);
  const serializedState = runtime.serializeState(state);
  const actualDifficulty =
    typeof raw.difficulty === 'string' && DIFFICULTIES.includes(raw.difficulty as Difficulty)
      ? (raw.difficulty as Difficulty)
      : difficulty;
  const now = Date.now();
  const session: StoredSession = {
    id: createId(),
    puzzleType,
    puzzleFormatVersion: runtime.meta.formatVersion,
    storageVersion: SESSION_STORAGE_VERSION,
    difficulty: actualDifficulty,
    definition,
    seed: typeof raw.seed === 'number' ? raw.seed : seed,
    state: serializedState,
    history: [serializedState],
    historyIndex: 0,
    startedAt: now,
    elapsedMs: 0,
    status: 'playing',
    updatedAt: now,
  };
  await saveSession(session);
  return session.id;
}
