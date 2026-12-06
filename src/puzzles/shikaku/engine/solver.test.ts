import { describe, expect, it } from 'vitest';
import { countSolutions, solve } from './solver';
import { parseDefinition } from './rules';
import type { ShikakuDefinition } from './types';

const unique: ShikakuDefinition = parseDefinition({
  width: 2,
  height: 3,
  clues: [
    { x: 0, y: 0, value: 2 },
    { x: 1, y: 1, value: 3 },
    { x: 0, y: 2, value: 1 },
  ],
});

describe('решатель Shikaku', () => {
  it('находит единственное решение', () => {
    const result = solve(unique);
    expect(result.timedOut).toBe(false);
    expect(result.solutions).toHaveLength(1);
    expect(result.solutions[0]).toHaveLength(3);
  });

  it('видит два решения и останавливается на втором', () => {
    const twoSolutions = parseDefinition({
      width: 2,
      height: 2,
      clues: [
        { x: 0, y: 0, value: 2 },
        { x: 1, y: 1, value: 2 },
      ],
    });
    const result = solve(twoSolutions, { limit: 2 });
    expect(result.solutions).toHaveLength(2);
  });

  it('уважает детерминированный бюджет узлов', () => {
    const result = solve(unique, { maxNodes: 0 });
    expect(result.timedOut).toBe(true);
    expect(result.solutions).toHaveLength(0);
  });

  it('сообщает об отсутствии решения', () => {
    const noSolution = parseDefinition({
      width: 2,
      height: 2,
      clues: [{ x: 0, y: 0, value: 3 }],
    });
    expect(countSolutions(noSolution).count).toBe(0);
  });

  it('учитывает уже размещённые прямоугольники', () => {
    const result = solve(unique, {
      placed: [{ x: 0, y: 0, width: 1, height: 2 }],
    });
    expect(result.solutions).toHaveLength(1);
    expect(result.solutions[0]).toHaveLength(3);
  });

  it('не считает решением конфликтующее размещение', () => {
    const result = solve(unique, {
      placed: [{ x: 1, y: 0, width: 1, height: 2 }],
    });
    expect(result.solutions).toHaveLength(0);
  });
  it('ограничивает число решений параметром limit', () => {
    const twoSolutions = parseDefinition({
      width: 2,
      height: 2,
      clues: [
        { x: 0, y: 0, value: 2 },
        { x: 1, y: 1, value: 2 },
      ],
    });
    expect(solve(twoSolutions, { limit: 1 }).solutions).toHaveLength(1);
  });
});
