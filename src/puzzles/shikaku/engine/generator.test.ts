import { describe, expect, it } from 'vitest';
import { analyzeLogic, classifyDifficulty } from './difficulty';
import { generateShikaku, getHint, mulberry32 } from './generator';
import { addRect, createInitialState, isSolved, parseDefinition } from './rules';
import { countSolutions, solve } from './solver';

describe('seed', () => {
  it('детерминирован', () => {
    const first = mulberry32(42);
    const second = mulberry32(42);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });
});

describe('генератор Shikaku', () => {
  it.each(['easy', 'medium', 'hard'] as const)(
    'создаёт уникальную головоломку сложности %s',
    (difficulty) => {
      const generated = generateShikaku({ difficulty, seed: 20240917, timeoutMs: 12000 });
      expect(generated.definition.clues.length).toBeGreaterThan(1);
      expect(countSolutions(generated.definition).count).toBe(1);
      expect(classifyDifficulty(generated.definition)).toBe(difficulty);
    },
    20000,
  );

  it('отдаёт валидную головоломку, когда бюджет сложности исчерпан', () => {
    const generated = generateShikaku({ difficulty: 'easy', seed: 20240917, maxAttempts: 40 });
    expect(countSolutions(generated.definition).count).toBe(1);
  });

  it('не зависит от внешнего срока при одинаковом seed', () => {
    const fast = generateShikaku({ difficulty: 'medium', seed: 424242, timeoutMs: 12000 });
    const slow = generateShikaku({ difficulty: 'medium', seed: 424242 });
    expect(slow.definition).toEqual(fast.definition);
    expect(slow.attempts).toBe(fast.attempts);
  });

  it('воспроизводит поле по seed', () => {
    const first = generateShikaku({ difficulty: 'easy', seed: 7 });
    const second = generateShikaku({ difficulty: 'easy', seed: 7 });
    expect(second.definition).toEqual(first.definition);
  });

  it('ставит числа по площади прямоугольников', () => {
    const generated = generateShikaku({ difficulty: 'medium', seed: 99 });
    const { width, height, clues } = generated.definition;
    for (const clue of clues) {
      expect(clue.x).toBeGreaterThanOrEqual(0);
      expect(clue.x).toBeLessThan(width);
      expect(clue.y).toBeGreaterThanOrEqual(0);
      expect(clue.y).toBeLessThan(height);
      expect(clue.value).toBeGreaterThanOrEqual(1);
      expect(clue.value).toBeLessThanOrEqual(width * height);
    }

    // Каждое число равно площади прямоугольника, который его накрывает.
    const solution = solve(generated.definition).solutions[0];
    expect(solution).toBeDefined();
    for (const rect of solution ?? []) {
      const inside = clues.filter(
        (clue) =>
          clue.x >= rect.x &&
          clue.x < rect.x + rect.width &&
          clue.y >= rect.y &&
          clue.y < rect.y + rect.height,
      );
      expect(inside).toHaveLength(1);
      expect(inside[0]?.value).toBe(rect.width * rect.height);
    }
  });

  it('не принимает поле без чисел', () => {
    expect(() => parseDefinition({ width: 5, height: 5, clues: [] })).toThrow();
  });
});

describe('логическая сложность', () => {
  it('лёгкое поле решается логикой', () => {
    const generated = generateShikaku({ difficulty: 'easy', seed: 3 });
    const analysis = analyzeLogic(generated.definition);
    expect(analysis.solved).toBe(true);
    expect(analysis.steps).toBe(generated.definition.clues.length);
  });

  it('среднее и сложное поле требуют перебора', () => {
    for (const difficulty of ['medium', 'hard'] as const) {
      const generated = generateShikaku({ difficulty, seed: 11 });
      expect(analyzeLogic(generated.definition).solved).toBe(false);
    }
  });
});

describe('подсказки', () => {
  it('ведут к решению по одной корректной области', () => {
    const generated = generateShikaku({ difficulty: 'easy', seed: 5 });
    let state = createInitialState(generated.definition);
    for (let step = 0; step < 40 && !isSolved(state); step += 1) {
      const hint = getHint(state);
      expect(hint).not.toBeNull();
      if (!hint) break;
      const result = addRect(state, hint.rect);
      expect(result.ok).toBe(true);
      if (!result.ok) break;
      state = result.state;
    }
    expect(isSolved(state)).toBe(true);
  });

  it('не подсказывает ход в уже решённом поле', () => {
    const generated = generateShikaku({ difficulty: 'easy', seed: 5 });
    let state = createInitialState(generated.definition);
    for (let step = 0; step < 40 && !isSolved(state); step += 1) {
      const hint = getHint(state);
      if (!hint) break;
      const result = addRect(state, hint.rect);
      if (!result.ok) break;
      state = result.state;
    }
    expect(getHint(state)).toBeNull();
  });
});
