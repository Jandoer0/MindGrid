import type { PuzzleRuntime } from './types';

export interface PuzzleRegistry {
  list(): readonly PuzzleRuntime[];
  get(puzzleType: string): PuzzleRuntime | undefined;
  require(puzzleType: string): PuzzleRuntime;
}

export function createRegistry(modules: readonly PuzzleRuntime[]): PuzzleRegistry {
  const byType = new Map<string, PuzzleRuntime>();
  for (const runtime of modules) {
    const { puzzleType, formatVersion } = runtime.meta;
    if (!puzzleType) throw new Error('Модуль без puzzleType');
    if (!Number.isInteger(formatVersion) || formatVersion < 1) {
      throw new Error(`Неверная версия формата модуля ${puzzleType}`);
    }
    if (byType.has(puzzleType)) {
      throw new Error(`Головоломка ${puzzleType} зарегистрирована повторно`);
    }
    byType.set(puzzleType, runtime);
  }

  return {
    list: () => [...byType.values()],
    get: (puzzleType) => byType.get(puzzleType),
    require: (puzzleType) => {
      const runtime = byType.get(puzzleType);
      if (!runtime) throw new Error(`Неизвестный тип головоломки: ${puzzleType}`);
      return runtime;
    },
  };
}
