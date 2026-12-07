import type { Difficulty } from './types';

/**
 * Очки за решённую головоломку. Единственное место, где считается рейтинг:
 * база зависит от сложности, время уменьшает результат, но не обнуляет его.
 */
const BASE_SCORE: Record<Difficulty, number> = {
  easy: 300,
  medium: 600,
  hard: 1000,
  advanced: 1400,
  expert: 2000,
};

export const MIN_SCORE = 50;

export function solveScore(difficulty: Difficulty, elapsedMs: number): number {
  // Повреждённый таймер не должен превращать очки в NaN: сервер отверг бы их.
  const safeMs = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const minutes = safeMs / 60_000;
  const score = BASE_SCORE[difficulty] / (1 + minutes / 5);
  return Math.max(MIN_SCORE, Math.round(score));
}
