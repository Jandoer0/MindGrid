import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { isFleetDestroyed, parseFleet, resolveShot } from './battleship.mjs';

const fixtures = JSON.parse(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '..',
      'src',
      'puzzles',
      'battleship',
      'engine',
      'fleet-fixtures.json',
    ),
    'utf8',
  ),
);

test('размеры флота совпадают с клиентскими', () => {
  const sizes = fixtures.fleet.map((ship) => ship.size).sort((a, b) => b - a);
  assert.deepEqual(sizes, fixtures.sizes);
});

test('валидный флот принимается', () => {
  assert.doesNotThrow(() => parseFleet(fixtures.fleet));
});

test('касание, пересечение и выход за поле отклоняются', () => {
  for (const fleet of [fixtures.touching, fixtures.overlapping, fixtures.outOfBoard]) {
    assert.throws(() => parseFleet(fleet));
  }
});

test('выстрелы дают ожидаемые исходы, последний топит корабль', () => {
  const fleet = parseFleet(fixtures.fleet);
  const shots = [];
  for (const shot of fixtures.shots) {
    const result = resolveShot(fleet, shots, shot.x, shot.y);
    assert.equal(result.outcome, shot.outcome);
    if (shot.cells) assert.equal(result.cells.length, shot.cells);
    shots.push({ x: shot.x, y: shot.y, outcome: result.outcome, cells: result.cells });
  }
  const last = fixtures.shots.at(-1);
  assert.ok(last);
  // Четырёхпалубник потоплен, но флот целиком ещё нет.
  assert.equal(isFleetDestroyed(fleet, shots), false);
});
