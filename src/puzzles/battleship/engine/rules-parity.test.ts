import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isFleetDestroyed, resolveShot, validateFleet } from './rules';
import type { Ship, Shot } from './types';

const fixtures = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fleet-fixtures.json'), 'utf8'),
) as {
  sizes: number[];
  fleet: Ship[];
  touching: Ship[];
  overlapping: Ship[];
  outOfBoard: Ship[];
  shots: { x: number; y: number; outcome: string; cells?: number }[];
};

describe('правила флота (общие фикстуры с сервером)', () => {
  it('размеры флота совпадают с серверными', () => {
    const sizes = fixtures.fleet.map((ship) => ship.size).sort((a, b) => b - a);
    expect(sizes).toEqual(fixtures.sizes);
  });

  it('валидный флот принимается', () => {
    expect(validateFleet(fixtures.fleet)).toBeNull();
  });

  it('касание, пересечение и выход за поле отклоняются', () => {
    for (const fleet of [fixtures.touching, fixtures.overlapping, fixtures.outOfBoard]) {
      expect(validateFleet(fleet)).not.toBeNull();
    }
  });

  it('выстрелы дают ожидаемые исходы', () => {
    const shots: Shot[] = [];
    for (const shot of fixtures.shots) {
      const result = resolveShot(fixtures.fleet, shots, shot.x, shot.y);
      expect(result.outcome).toBe(shot.outcome);
      if (shot.cells) expect(result.cells).toHaveLength(shot.cells);
      shots.push({ x: shot.x, y: shot.y, outcome: result.outcome, cells: result.cells });
    }
    expect(isFleetDestroyed(fixtures.fleet, shots)).toBe(false);
  });
});
