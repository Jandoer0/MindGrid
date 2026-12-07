import { describe, expect, it } from 'vitest';
import { pickRectColor, RECT_PALETTE_SIZE, rectColorKey } from './palette';
import type { ShikakuRect } from '../engine';

function assign(rects: ShikakuRect[]): Map<string, number> {
  const assigned = new Map<string, number>();
  for (const rect of rects) {
    assigned.set(rectColorKey(rect), pickRectColor(rect, rects, assigned));
  }
  return assigned;
}

function colorOf(assigned: Map<string, number>, rect: ShikakuRect): number {
  const color = assigned.get(rectColorKey(rect));
  if (color === undefined) throw new Error('Цвет не назначен');
  return color;
}

describe('палитра площадей Shikaku', () => {
  it('назначает цвета из диапазона палитры', () => {
    const rects: ShikakuRect[] = [
      { x: 0, y: 0, width: 2, height: 2 },
      { x: 2, y: 0, width: 3, height: 1 },
      { x: 0, y: 2, width: 5, height: 1 },
    ];
    for (const color of assign(rects).values()) {
      expect(color).toBeGreaterThanOrEqual(0);
      expect(color).toBeLessThan(RECT_PALETTE_SIZE);
    }
  });

  it('не повторяет цвет у касающихся площадей', () => {
    const rects: ShikakuRect[] = [];
    for (let x = 0; x < 5; x += 1) rects.push({ x, y: 0, width: 1, height: 2 });
    const assigned = assign(rects);
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        expect(colorOf(assigned, rects[i]!)).not.toBe(colorOf(assigned, rects[j]!));
      }
    }
  });

  it('разносит цвета далёких площадей, пока хватает палитры', () => {
    const rects: ShikakuRect[] = [];
    for (let x = 0; x < RECT_PALETTE_SIZE; x += 1) {
      rects.push({ x: x * 3, y: 0, width: 1, height: 1 });
    }
    const colors = new Set(assign(rects).values());
    expect(colors.size).toBe(RECT_PALETTE_SIZE);
  });

  it('распределяет повторы равномерно, когда палитра исчерпана', () => {
    const rects: ShikakuRect[] = [];
    for (let x = 0; x < RECT_PALETTE_SIZE * 2; x += 1) {
      rects.push({ x: x * 3, y: 0, width: 1, height: 1 });
    }
    const counts = new Map<number, number>();
    for (const color of assign(rects).values()) {
      counts.set(color, (counts.get(color) ?? 0) + 1);
    }
    expect([...counts.values()].every((count) => count === 2)).toBe(true);
  });

  it('даёт одинаковый результат при повторном назначении', () => {
    const rects: ShikakuRect[] = [
      { x: 0, y: 0, width: 2, height: 3 },
      { x: 2, y: 0, width: 1, height: 2 },
      { x: 3, y: 0, width: 2, height: 3 },
      { x: 2, y: 2, width: 1, height: 1 },
    ];
    expect([...assign(rects)]).toEqual([...assign(rects)]);
  });
});
