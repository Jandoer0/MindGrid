/**
 * Правила морского боя для сетевых матчей. Сервер — источник истины:
 * флот соперника клиенту не отдаётся, результат выстрела считает он.
 * Клиентский движок одиночной игры реализует те же правила отдельно.
 */
export const BOARD_SIZE = 10;
export const SHIP_SIZES = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];

const inBoard = (value) => Number.isInteger(value) && value >= 0 && value < BOARD_SIZE;

export function shipCells(ship) {
  const cells = [];
  for (let index = 0; index < ship.size; index += 1) {
    cells.push([
      ship.horizontal ? ship.x + index : ship.x,
      ship.horizontal ? ship.y : ship.y + index,
    ]);
  }
  return cells;
}

function cellKey(x, y) {
  return `${x}:${y}`;
}

/** Проверяет расстановку и нормализует её. Бросает Error с понятной причиной. */
export function parseFleet(value) {
  if (!Array.isArray(value) || value.length !== SHIP_SIZES.length) {
    throw new Error('Флот должен состоять из 10 кораблей');
  }
  const sizes = [...SHIP_SIZES].sort((a, b) => a - b);
  const given = value
    .map((ship) => Number(ship?.size))
    .sort((a, b) => a - b);
  if (sizes.join(',') !== given.join(',')) {
    throw new Error('Неверный набор кораблей');
  }

  const fleet = [];
  const used = new Map();
  for (const raw of value) {
    const x = Number(raw?.x);
    const y = Number(raw?.y);
    const size = Number(raw?.size);
    if (!inBoard(x) || !inBoard(y) || !sizes.includes(size)) {
      throw new Error('Неверные координаты корабля');
    }
    const ship = { x, y, size, horizontal: Boolean(raw?.horizontal) };
    const cells = shipCells(ship);
    if (cells.some(([cx, cy]) => !inBoard(cx, cy))) {
      throw new Error('Корабль выходит за границы поля');
    }
    for (const [cx, cy] of cells) {
      const key = cellKey(cx, cy);
      if (used.has(key)) throw new Error('Корабли пересекаются');
      used.set(key, fleet.length);
    }
    fleet.push(ship);
  }

  // Касание углами тоже запрещено.
  for (let index = 0; index < fleet.length; index += 1) {
    for (const [cx, cy] of shipCells(fleet[index])) {
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          const owner = used.get(cellKey(cx + dx, cy + dy));
          if (owner !== undefined && owner !== index) {
            throw new Error('Корабли касаются друг друга');
          }
        }
      }
    }
  }

  return fleet;
}

export function isShotValid(shots, x, y) {
  if (!inBoard(x) || !inBoard(y)) return false;
  return !shots.some((shot) => shot.x === x && shot.y === y);
}

/**
 * Результат выстрела по флоту. Для убитого корабля возвращаются его клетки,
 * чтобы клиент мог нарисовать контур, не зная всей расстановки.
 */
export function resolveShot(fleet, shots, x, y) {
  const hitCells = new Set(
    shots.filter((shot) => shot.outcome !== 'miss').map((shot) => cellKey(shot.x, shot.y)),
  );
  const target = fleet.find((ship) =>
    shipCells(ship).some(([cx, cy]) => cx === x && cy === y),
  );
  if (!target) return { outcome: 'miss', cells: [] };

  const cells = shipCells(target);
  const destroyed = cells.every(
    ([cx, cy]) =>
      (cx === x && cy === y) || hitCells.has(cellKey(cx, cy)),
  );
  if (!destroyed) return { outcome: 'hit', cells: [] };
  return { outcome: 'sunk', cells, ship: target };
}

export function isFleetDestroyed(fleet, shots) {
  const hitCells = new Set(
    shots.filter((shot) => shot.outcome !== 'miss').map((shot) => cellKey(shot.x, shot.y)),
  );
  return fleet.every((ship) =>
    shipCells(ship).every(([cx, cy]) => hitCells.has(cellKey(cx, cy))),
  );
}

export function sunkShips(fleet, shots) {
  const hitCells = new Set(
    shots.filter((shot) => shot.outcome !== 'miss').map((shot) => cellKey(shot.x, shot.y)),
  );
  return fleet
    .filter((ship) => shipCells(ship).every(([cx, cy]) => hitCells.has(cellKey(cx, cy))))
    .map((ship) => ({ ...ship, cells: shipCells(ship) }));
}
