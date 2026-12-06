import { describe, expect, it } from 'vitest';
import { MIN_SCORE, solveScore } from './scoring';

describe('очки за головоломку', () => {
  it('уменьшаются со временем, но не ниже минимума', () => {
    const fast = solveScore('easy', 30_000);
    const slow = solveScore('easy', 600_000);
    expect(fast).toBeGreaterThan(slow);
    expect(slow).toBeGreaterThanOrEqual(MIN_SCORE);
  });

  it('сложная головоломка даёт больше очков', () => {
    expect(solveScore('hard', 60_000)).toBeGreaterThan(solveScore('easy', 60_000));
  });

  it('не возвращает NaN на повреждённом времени', () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1000]) {
      const score = solveScore('medium', value);
      expect(Number.isFinite(score)).toBe(true);
      expect(score).toBeGreaterThanOrEqual(MIN_SCORE);
      expect(Number.isInteger(score)).toBe(true);
    }
  });
});
