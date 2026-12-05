import { findWorkerModule } from '../puzzles/workerModules';
import type { WorkerRequest, WorkerResponse } from './protocol';

const context = self as unknown as DedicatedWorkerGlobalScope;

context.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  if (!request || request.kind !== 'generate') return;
  try {
    const module = findWorkerModule(request.puzzleType);
    if (!module) throw new Error(`Неизвестный тип головоломки: ${request.puzzleType}`);
    const result = module.generate(request.params);
    const response: WorkerResponse = { id: request.id, ok: true, result };
    context.postMessage(response);
  } catch (error) {
    const response: WorkerResponse = {
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : 'Ошибка генерации',
    };
    context.postMessage(response);
  }
};
