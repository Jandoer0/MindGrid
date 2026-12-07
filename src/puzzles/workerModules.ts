import type { GenerateParams, PuzzleMeta } from '../core/types';
import { generateShikaku, shikakuEngine } from './shikaku/engine';
import { shikakuMeta } from './shikaku/meta';
import { generateBattleship } from './battleship/engine';
import { battleshipMeta } from './battleship/meta';
import { battleshipEngine, parseBattleshipState } from './battleship/engine';
import { generateChess } from './chess/engine';
import { chessMeta } from './chess/meta';

/**
 * Модули, доступные фоновому воркеру. Здесь нет UI и React:
 * воркер не должен тянуть компоненты в свой бандл.
 */
export interface WorkerPuzzleModule {
  readonly meta: PuzzleMeta;
  generate(params: GenerateParams): unknown;
  /** Поиск подсказки может быть долгим, поэтому тоже живёт в воркере. */
  hint(definition: unknown, state: unknown): unknown;
}

export const workerModules: readonly WorkerPuzzleModule[] = [
  {
    meta: shikakuMeta,
    generate: (params) => generateShikaku(params),
    hint: (definition, state) => {
      const parsed = shikakuEngine.parseDefinition(definition);
      return shikakuEngine.getHint(shikakuEngine.parseState(parsed, state));
    },
  },
  {
    meta: battleshipMeta,
    generate: (params) => generateBattleship(params),
    hint: (_definition, state) => battleshipEngine.getHint(parseBattleshipState(state)),
  },
  {
    meta: chessMeta,
    generate: (params) => generateChess(params),
    hint: () => null,
  },
];

export function findWorkerModule(puzzleType: string): WorkerPuzzleModule | undefined {
  return workerModules.find((module) => module.meta.puzzleType === puzzleType);
}
