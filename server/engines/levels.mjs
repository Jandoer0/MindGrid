/** Уровни сложности по движкам. Правка таблицы не требует изменения кода игры. */
export const DIFFICULTIES = ['easy', 'medium', 'hard', 'advanced', 'expert'];

export const LEVEL_TABLE = {
  stockfish: {
    easy: { skill: 0, movetimeMs: 100 },
    medium: { skill: 3, movetimeMs: 200 },
    hard: { skill: 8, movetimeMs: 400 },
    advanced: { skill: 13, movetimeMs: 800 },
    expert: { skill: 20, movetimeMs: 1500 },
  },
  fake: {
    easy: { skill: 0, movetimeMs: 20 },
    medium: { skill: 0, movetimeMs: 20 },
    hard: { skill: 0, movetimeMs: 20 },
    advanced: { skill: 0, movetimeMs: 20 },
    expert: { skill: 0, movetimeMs: 20 },
  },
};

export function levelFor(engineName, difficulty) {
  const table = LEVEL_TABLE[engineName];
  if (!table) throw new Error(`Неизвестный движок: ${engineName}`);
  const level = table[difficulty];
  if (!level) throw new Error(`Неизвестная сложность: ${difficulty}`);
  return level;
}
