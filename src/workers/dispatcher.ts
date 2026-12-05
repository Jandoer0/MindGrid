import type { GenerateParams } from '../core/types';
import type { WorkerResponse } from './protocol';

const WORKER_TIMEOUT_MS = 30_000;

interface Pending {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

let worker: Worker | null = null;
let sequence = 0;
const pending = new Map<number, Pending>();

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./puzzle.worker.ts', import.meta.url), {
      type: 'module',
      name: 'mindgrid-puzzle',
    });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const response = event.data;
      const entry = pending.get(response.id);
      if (!entry) return;
      pending.delete(response.id);
      clearTimeout(entry.timer);
      if (response.ok) entry.resolve(response.result);
      else entry.reject(new Error(response.error));
    };
    worker.onerror = () => {
      failAll(new Error('Фоновый воркер остановился'));
      worker?.terminate();
      worker = null;
    };
    return worker;
  } catch {
    return null;
  }
}

function failAll(error: Error): void {
  for (const entry of pending.values()) {
    clearTimeout(entry.timer);
    entry.reject(error);
  }
  pending.clear();
}

/**
 * Генерация в Web Worker. Если Worker недоступен, вызывается тот же модуль
 * в основном потоке — поведение приложения не зависит от окружения.
 */
export async function generatePuzzle(
  puzzleType: string,
  params: GenerateParams,
  fallback: () => unknown,
): Promise<unknown> {
  const instance = getWorker();
  if (!instance) return Promise.resolve().then(fallback);

  const id = ++sequence;
  return new Promise<unknown>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Генерация заняла слишком много времени'));
    }, WORKER_TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    instance.postMessage({
      id,
      kind: 'generate',
      puzzleType,
      params,
    });
  });
}
