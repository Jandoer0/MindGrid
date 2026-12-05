import { describe, expect, it } from 'vitest';
import {
  applyMove,
  checkPlacement,
  createInitialState,
  isSolved,
  parseDefinition,
  parseState,
  parseStateWithDefinition,
} from './rules';
import type { ShikakuDefinition, ShikakuRect } from './types';

const definition: ShikakuDefinition = parseDefinition({
  width: 3,
  height: 3,
  clues: [
    { x: 0, y: 0, value: 2 },
    { x: 2, y: 2, value: 3 },
    { x: 1, y: 1, value: 4 },
  ],
});

const topLeft: ShikakuRect = { x: 0, y: 0, width: 2, height: 1 };
const rightColumn: ShikakuRect = { x: 2, y: 0, width: 1, height: 3 };
const bottomLeft: ShikakuRect = { x: 0, y: 1, width: 2, height: 2 };

function withRects(rects: ShikakuRect[]) {
  return { ...createInitialState(definition), rects };
}

describe('parseDefinition', () => {
  it('принимает корректное поле', () => {
    expect(definition.width).toBe(3);
    expect(definition.clues).toHaveLength(3);
  });

  it('отклоняет выход числа за границы', () => {
    expect(() =>
      parseDefinition({ width: 3, height: 3, clues: [{ x: 3, y: 0, value: 2 }] }),
    ).toThrow();
  });

  it('отклоняет два числа в одной клетке', () => {
    expect(() =>
      parseDefinition({
        width: 3,
        height: 3,
        clues: [
          { x: 0, y: 0, value: 2 },
          { x: 0, y: 0, value: 3 },
        ],
      }),
    ).toThrow();
  });

  it('отклоняет слишком маленькое поле', () => {
    expect(() => parseDefinition({ width: 1, height: 1, clues: [] })).toThrow();
  });
});

describe('ходы Shikaku', () => {
  it('добавляет корректные прямоугольники', () => {
    const first = applyMove(createInitialState(definition), { type: 'add', rect: topLeft });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = applyMove(first.state, { type: 'add', rect: rightColumn });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(checkPlacement(second.state, bottomLeft)).toBeNull();
  });

  it('отклоняет пересечение', () => {
    const state = withRects([topLeft]);
    expect(checkPlacement(state, { x: 1, y: 0, width: 2, height: 1 })).toBe('overlap');
  });

  it('отклоняет неверную площадь', () => {
    expect(checkPlacement(createInitialState(definition), { x: 0, y: 0, width: 1, height: 1 })).toBe(
      'wrong-area',
    );
  });

  it('отклоняет прямоугольник без числа', () => {
    expect(checkPlacement(createInitialState(definition), { x: 2, y: 0, width: 1, height: 1 })).toBe(
      'no-clue',
    );
  });

  it('отклоняет прямоугольник с двумя числами', () => {
    expect(
      checkPlacement(createInitialState(definition), { x: 0, y: 0, width: 3, height: 2 }),
    ).toBe('multiple-clues');
  });

  it('отклоняет выход за границы', () => {
    expect(
      checkPlacement(createInitialState(definition), { x: 2, y: 2, width: 2, height: 1 }),
    ).toBe('out-of-bounds');
  });

  it('удаляет прямоугольник и очищает поле', () => {
    const state = withRects([topLeft, rightColumn]);
    const removed = applyMove(state, { type: 'remove', rect: topLeft });
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(removed.state.rects).toHaveLength(1);
    const cleared = applyMove(removed.state, { type: 'clear' });
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) return;
    expect(cleared.state.rects).toHaveLength(0);
  });

  it('не удаляет отсутствующий прямоугольник', () => {
    const result = applyMove(createInitialState(definition), {
      type: 'remove',
      rect: topLeft,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('not-found');
  });
});

describe('победа', () => {
  it('не засчитывается на неполном поле', () => {
    expect(isSolved(withRects([topLeft, rightColumn]))).toBe(false);
  });

  it('засчитывается при полном корректном покрытии', () => {
    expect(isSolved(withRects([topLeft, rightColumn, bottomLeft]))).toBe(true);
  });

  it('не засчитывается при пересечении', () => {
    expect(
      isSolved(withRects([topLeft, rightColumn, bottomLeft, { x: 0, y: 0, width: 1, height: 1 }])),
    ).toBe(false);
  });
});

describe('сериализация', () => {
  it('восстанавливает состояние по определению', () => {
    const state = withRects([topLeft, rightColumn]);
    const restored = parseState(definition, { rects: state.rects });
    expect(restored).toEqual(state);
  });

  it('восстанавливает состояние без отдельного определения', () => {
    const state = withRects([topLeft, rightColumn]);
    const restored = parseStateWithDefinition({
      width: 3,
      height: 3,
      clues: definition.clues,
      rects: state.rects,
    });
    expect(restored).toEqual(state);
  });

  it('не принимает прямоугольник с неверной площадью из сохранения', () => {
    expect(() => parseState(definition, { rects: [{ x: 0, y: 0, width: 1, height: 1 }] })).toThrow();
  });

  it('не принимает пересекающиеся прямоугольники из сохранения', () => {
    expect(() =>
      parseState(definition, {
        rects: [topLeft, { x: 1, y: 0, width: 1, height: 1 }],
      }),
    ).toThrow();
  });
});
