import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isFleetDestroyed,
  isShotValid,
  parseFleet,
  resolveShot,
  shipCells,
  sunkShips,
} from './battleship.mjs';

const FLEET = [
  { x: 0, y: 0, size: 4, horizontal: true },
  { x: 0, y: 2, size: 3, horizontal: true },
  { x: 0, y: 4, size: 3, horizontal: true },
  { x: 0, y: 6, size: 2, horizontal: true },
  { x: 3, y: 6, size: 2, horizontal: true },
  { x: 6, y: 6, size: 2, horizontal: true },
  { x: 0, y: 8, size: 1, horizontal: true },
  { x: 2, y: 8, size: 1, horizontal: true },
  { x: 4, y: 8, size: 1, horizontal: true },
  { x: 6, y: 8, size: 1, horizontal: true },
];

test('корабль занимает последовательность клеток', () => {
  assert.deepEqual(shipCells({ x: 1, y: 1, size: 3, horizontal: true }), [
    [1, 1],
    [2, 1],
    [3, 1],
  ]);
  assert.deepEqual(shipCells({ x: 1, y: 1, size: 2, horizontal: false }), [
    [1, 1],
    [1, 2],
  ]);
});

test('корректная расстановка проходит проверку', () => {
  const fleet = parseFleet(FLEET);
  assert.equal(fleet.length, 10);
});

test('неверные расстановки отклоняются', () => {
  assert.throws(() => parseFleet([]), /10 кораблей/u);
  assert.throws(
    () => parseFleet(FLEET.map((ship, index) => (index === 0 ? { ...ship, size: 3 } : ship))),
    /набор/u,
  );
  assert.throws(
    () => parseFleet(FLEET.map((ship, index) => (index === 1 ? { ...ship, y: 0 } : ship))),
    /пересекаются/u,
  );
  assert.throws(
    () => parseFleet(FLEET.map((ship, index) => (index === 6 ? { ...ship, x: 3, y: 3 } : ship))),
    /касаются/u,
  );
  assert.throws(
    () => parseFleet(FLEET.map((ship, index) => (index === 0 ? { ...ship, x: 8 } : ship))),
    /границы/u,
  );
});

test('выстрел различает промах, попадание и убийство', () => {
  const fleet = parseFleet(FLEET);
  assert.equal(resolveShot(fleet, [], 9, 9).outcome, 'miss');

  const hit = resolveShot(fleet, [], 0, 0);
  assert.equal(hit.outcome, 'hit');

  const sunk = resolveShot([{ x: 0, y: 0, size: 1, horizontal: true }], [], 0, 0);
  assert.equal(sunk.outcome, 'sunk');
  assert.deepEqual(sunk.cells, [[0, 0]]);

  // Корабль из двух клеток: после первого попадания ещё не убит.
  const two = [{ x: 0, y: 0, size: 2, horizontal: true }];
  const partial = resolveShot(two, [], 0, 0);
  assert.equal(partial.outcome, 'hit');
});

test('флот уничтожается только полностью', () => {
  const fleet = parseFleet(FLEET);
  const allButLast = [];
  for (const ship of fleet) {
    for (const [x, y] of shipCells(ship)) allButLast.push({ x, y, outcome: 'hit' });
  }
  assert.equal(isFleetDestroyed(fleet, allButLast), true);
  assert.equal(isFleetDestroyed(fleet, allButLast.slice(0, -1)), false);
  assert.equal(sunkShips(fleet, allButLast).length, 10);

  const partial = allButLast.slice(0, 4);
  assert.equal(sunkShips(fleet, partial).length, 1);
  assert.equal(isShotValid(allButLast, 0, 0), false);
  assert.equal(isShotValid(allButLast, 9, 0), true);
  assert.equal(isShotValid([], 10, 0), false);
});
