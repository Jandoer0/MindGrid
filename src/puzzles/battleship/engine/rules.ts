import type { Ship, Shot } from './types';

export const BOARD_SIZE = 10;
export const SHIP_SIZES: readonly number[] = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];

export type Cell = readonly [number, number];

export interface Rng {
  (): number;
}

/** Детерминированный генератор: одинаковый seed даёт одинаковый флот. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ShipShape {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly horizontal: boolean;
}

export function shipCells(ship: ShipShape): Cell[] {
  const cells: Cell[] = [];
  for (let index = 0; index < ship.size; index += 1) {
    cells.push([ship.horizontal ? ship.x + index : ship.x, ship.horizontal ? ship.y : ship.y + index]);
  }
  return cells;
}

export function key(x: number, y: number): string {
  return `${x}:${y}`;
}

export function inBoard(x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < BOARD_SIZE && y < BOARD_SIZE;
}

export function fleetConflict(ships: readonly Ship[]): string | null {
  const used = new Map<string, number>();
  for (let index = 0; index < ships.length; index += 1) {
    const ship = ships[index];
    if (!ship) return 'Корабль не найден';
    if (!inBoard(ship.x, ship.y)) return 'Корабль вне поля';
    if (ship.size < 1 || ship.size > 4) return 'Неверный размер корабля';
    const cells = shipCells(ship);
    if (cells.some(([x, y]) => !inBoard(x, y))) return 'Корабль выходит за границы';
    for (const [x, y] of cells) {
      if (used.has(key(x, y))) return 'Корабли пересекаются';
      used.set(key(x, y), index);
    }
  }
  for (let index = 0; index < ships.length; index += 1) {
    const ship = ships[index];
    if (!ship) continue;
    for (const [x, y] of shipCells(ship)) {
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          const owner = used.get(key(x + dx, y + dy));
          if (owner !== undefined && owner !== index) return 'Корабли касаются друг друга';
        }
      }
    }
  }
  return null;
}

/** Возвращает причину недопустимой расстановки или null. */
export function validateFleet(ships: readonly Ship[]): string | null {
  if (ships.length !== SHIP_SIZES.length) return 'Нужно расставить 10 кораблей';
  const sizes = [...SHIP_SIZES].sort((a, b) => a - b).join(',');
  const given = ships.map((ship) => ship.size).sort((a, b) => a - b).join(',');
  if (sizes !== given) return 'Неверный набор кораблей';
  return fleetConflict(ships);
}

export function randomFleet(random: Rng): Ship[] {
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const ships: Ship[] = [];
    let failed = false;
    for (let index = 0; index < SHIP_SIZES.length; index += 1) {
      const size = SHIP_SIZES[index] ?? 1;
      let placed = false;
      for (let tries = 0; tries < 200 && !placed; tries += 1) {
        const horizontal = random() < 0.5;
        const x = Math.floor(random() * (horizontal ? BOARD_SIZE - size + 1 : BOARD_SIZE));
        const y = Math.floor(random() * (horizontal ? BOARD_SIZE : BOARD_SIZE - size + 1));
        const candidate: Ship = { id: `ship-${index}`, x, y, size, horizontal };
        if (fleetConflict([...ships, candidate]) === null) {
          ships.push(candidate);
          placed = true;
        }
      }
      if (!placed) {
        failed = true;
        break;
      }
    }
    if (!failed) return ships;
  }
  throw new Error('Не удалось расставить флот');
}

export function cellsSet(shots: readonly Shot[]): Set<string> {
  return new Set(shots.map((shot) => key(shot.x, shot.y)));
}

export function hitCells(shots: readonly Shot[]): Set<string> {
  return new Set(
    shots.filter((shot) => shot.outcome !== 'miss').map((shot) => key(shot.x, shot.y)),
  );
}

export interface ShotResult {
  readonly outcome: Shot['outcome'];
  readonly cells: readonly Cell[];
}

export function resolveShot(fleet: readonly Ship[], shots: readonly Shot[], x: number, y: number): ShotResult {
  const hits = hitCells(shots);
  const ship = fleet.find((item) => shipCells(item).some(([cx, cy]) => cx === x && cy === y));
  if (!ship) return { outcome: 'miss', cells: [] };
  const cells = shipCells(ship);
  const destroyed = cells.every(([cx, cy]) => (cx === x && cy === y) || hits.has(key(cx, cy)));
  return destroyed ? { outcome: 'sunk', cells } : { outcome: 'hit', cells: [] };
}

export function isShipSunk(ship: Ship, shots: readonly Shot[]): boolean {
  const hits = hitCells(shots);
  return shipCells(ship).every(([x, y]) => hits.has(key(x, y)));
}

export function isFleetDestroyed(fleet: readonly Ship[], shots: readonly Shot[]): boolean {
  return fleet.every((ship) => isShipSunk(ship, shots));
}

export function sunkShipCells(shots: readonly Shot[]): Cell[] {
  const cells: Cell[] = [];
  for (const shot of shots) {
    if (shot.cells) cells.push(...shot.cells);
  }
  return cells;
}

/**
 * Клетки вокруг потопленных кораблей: там кораблей быть не может.
 * Это подсказка игроку; правило не запрещает выстрел в такую клетку.
 */
export function excludedCells(shots: readonly Shot[]): Cell[] {
  const taken = cellsSet(shots);
  const result = new Map<string, Cell>();
  for (const shot of shots) {
    if (shot.outcome !== 'sunk' || !shot.cells) continue;
    for (const [x, y] of shot.cells) {
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (!inBoard(nx, ny)) continue;
          const cellKey = key(nx, ny);
          if (taken.has(cellKey) || result.has(cellKey)) continue;
          result.set(cellKey, [nx, ny]);
        }
      }
    }
  }
  return [...result.values()];
}

/** Какие размеры кораблей ещё не потоплены по данным выстрелов. */
export function remainingSizes(shots: readonly Shot[]): number[] {
  const sizes = [...SHIP_SIZES];
  for (const shot of shots) {
    if (shot.outcome !== 'sunk' || !shot.cells) continue;
    const size = shot.cells.length;
    const index = sizes.indexOf(size);
    if (index >= 0) sizes.splice(index, 1);
  }
  return sizes;
}

/** Свободные клетки, в которые ещё не стреляли. */
export function freeCells(shots: readonly Shot[]): Cell[] {
  const taken = cellsSet(shots);
  const cells: Cell[] = [];
  for (let y = 0; y < BOARD_SIZE; y += 1) {
    for (let x = 0; x < BOARD_SIZE; x += 1) {
      if (!taken.has(key(x, y))) cells.push([x, y]);
    }
  }
  return cells;
}

export function hitsWithoutSunk(shots: readonly Shot[]): Cell[] {
  const sunk = new Set<string>();
  for (const shot of shots) {
    if (shot.cells) for (const [x, y] of shot.cells) sunk.add(key(x, y));
  }
  return shots
    .filter((shot) => shot.outcome !== 'miss' && !sunk.has(key(shot.x, shot.y)))
    .map((shot) => [shot.x, shot.y] as Cell);
}
