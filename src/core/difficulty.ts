import type { Difficulty, PuzzleMeta } from './types';

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Лёгкая',
  medium: 'Средняя',
  hard: 'Сложная',
  advanced: 'Продвинутая',
  expert: 'Экспертная',
};

/** Шкала игр с тремя уровнями: расширение списка сложностей их не касается. */
export const BASIC_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

export type BasicDifficulty = (typeof BASIC_DIFFICULTIES)[number];

/** Пятиуровневая игра, попавшая в трёхуровневую, получает ближайший уровень. */
export function toBasicDifficulty(difficulty: Difficulty): BasicDifficulty {
  if (difficulty === 'advanced' || difficulty === 'expert') return 'hard';
  return difficulty;
}

/**
 * Подпись сложности глазами конкретной игры: у шахмат свои названия уровней,
 * у головоломок — общие. Источник истины — метаданные модуля.
 */
export function difficultyLabel(
  meta: Pick<PuzzleMeta, 'difficultyLabels'>,
  difficulty: Difficulty,
): string {
  return meta.difficultyLabels?.[difficulty] ?? DIFFICULTY_LABELS[difficulty];
}
