import { describe, expect, it } from 'vitest';
import { BASIC_DIFFICULTIES, difficultyLabel, toBasicDifficulty } from './difficulty';

describe('сложности', () => {
  it('трёхуровневые игры получают ближайший уровень', () => {
    expect(toBasicDifficulty('easy')).toBe('easy');
    expect(toBasicDifficulty('medium')).toBe('medium');
    expect(toBasicDifficulty('hard')).toBe('hard');
    expect(toBasicDifficulty('advanced')).toBe('hard');
    expect(toBasicDifficulty('expert')).toBe('hard');
    expect(BASIC_DIFFICULTIES).toHaveLength(3);
  });

  it('подписи берутся из метаданных модуля', () => {
    const chessMeta = {
      difficultyLabels: {
        easy: 'Новичок',
        medium: 'Любитель',
        hard: 'Средний',
        advanced: 'Продвинутый',
        expert: 'Эксперт',
      },
    };
    expect(difficultyLabel(chessMeta, 'expert')).toBe('Эксперт');
    expect(difficultyLabel({}, 'expert')).toBe('Экспертная');
    expect(difficultyLabel({ difficultyLabels: { easy: 'Новичок' } }, 'hard')).toBe('Сложная');
  });
});
