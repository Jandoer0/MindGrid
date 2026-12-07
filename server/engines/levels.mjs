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
  // Maia-1: уровни заданы весами сети, поиск не нужен — сеть предсказывает
  // ход человека напрямую (одна позиция = один узел).
  maia: {
    easy: { elo: 1100, nodes: 1 },
    medium: { elo: 1300, nodes: 1 },
    hard: { elo: 1500, nodes: 1 },
    advanced: { elo: 1700, nodes: 1 },
    expert: { elo: 1900, nodes: 1 },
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
