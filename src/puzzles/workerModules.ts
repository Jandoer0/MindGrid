import type { GenerateParams, PuzzleMeta } from '../core/types';
import { generateShikaku } from './shikaku/engine';
import { shikakuMeta } from './shikaku/meta';
import { generateBattleship } from './battleship/engine';
import { battleshipMeta } from './battleship/meta';

/**
 * Модули, доступные фоновому воркеру. Здесь нет UI и React:
 * воркер не должен тянуть компоненты в свой бандл.
 */
export interface WorkerPuzzleModule {
  readonly meta: PuzzleMeta;
  generate(params: GenerateParams): unknown;
}

export const workerModules: readonly WorkerPuzzleModule[] = [
  {
    meta: shikakuMeta,
    generate: (params) => generateShikaku(params),
  },
  {
    meta: battleshipMeta,
    generate: (params) => generateBattleship(params),
  },
];

export function findWorkerModule(puzzleType: string): WorkerPuzzleModule | undefined {
  return workerModules.find((module) => module.meta.puzzleType === puzzleType);
}
