import type { Shot } from './types';
import type { Difficulty } from '../../../core/types';
import {
  BOARD_SIZE,
  freeCells,
  hitsWithoutSunk,
  inBoard,
  key,
  remainingSizes,
  sunkShipCells,
  type Cell,
  type Rng,
} from './rules';

function pick<T>(items: readonly T[], random: Rng): T | undefined {
  if (items.length === 0) return undefined;
  const index = Math.min(items.length - 1, Math.floor(random() * items.length));
  return items[index];
}

/**
 * Ореол потопленного корабля: корабли не касаются даже углами,
 * поэтому эти клетки заведомо пустые.
 */
function haloCells(shots: readonly Shot[]): Set<string> {
  const halo = new Set<string>();
  for (const [x, y] of sunkShipCells(shots)) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const cx = x + dx;
        const cy = y + dy;
        if (inBoard(cx, cy)) halo.add(key(cx, cy));
      }
    }
  }
  return halo;
}

/** Клетки-соседи непотопленного попадания: добиваем корабль. */
function targetCells(shots: readonly Shot[]): Cell[] {
  const taken = new Set(shots.map((shot) => key(shot.x, shot.y)));
  for (const cellKey of haloCells(shots)) taken.add(cellKey);
  const result: Cell[] = [];
  for (const [hx, hy] of hitsWithoutSunk(shots)) {
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const x = hx + dx;
      const y = hy + dy;
      if (inBoard(x, y) && !taken.has(key(x, y))) result.push([x, y]);
    }
  }
  return result;
}

const SHIP_ORIENTATIONS = [true, false] as const;

function probabilityCells(shots: readonly Shot[]): Cell[] {
  const blocked = new Set(
    shots.filter((shot) => shot.outcome === 'miss').map((shot) => key(shot.x, shot.y)),
  );
  for (const [x, y] of sunkShipCells(shots)) blocked.add(key(x, y));
  for (const cellKey of haloCells(shots)) blocked.add(cellKey);
  const openHits = new Set(hitsWithoutSunk(shots).map(([x, y]) => key(x, y)));
  const sizes = remainingSizes(shots);
  const weights = new Map<string, number>();

  for (const size of sizes) {
    for (const horizontal of SHIP_ORIENTATIONS) {
      const maxX = horizontal ? BOARD_SIZE - size + 1 : BOARD_SIZE;
      const maxY = horizontal ? BOARD_SIZE : BOARD_SIZE - size + 1;
      for (let y = 0; y < maxY; y += 1) {
        for (let x = 0; x < maxX; x += 1) {
          const cells: Cell[] = [];
          let valid = true;
          for (let index = 0; index < size; index += 1) {
            const cx = horizontal ? x + index : x;
            const cy = horizontal ? y : y + index;
            if (blocked.has(key(cx, cy))) {
              valid = false;
              break;
            }
            cells.push([cx, cy]);
          }
          if (!valid) continue;
          if (openHits.size > 0 && !cells.some(([cx, cy]) => openHits.has(key(cx, cy)))) {
            continue;
          }
          const weight = 1 + size / 4;
          for (const [cx, cy] of cells) {
            const cellKey = key(cx, cy);
            weights.set(cellKey, (weights.get(cellKey) ?? 0) + weight);
          }
        }
      }
    }
  }

  const taken = new Set(shots.map((shot) => key(shot.x, shot.y)));
  const best: Cell[] = [];
  let bestWeight = -1;
  for (const [cellKey, weight] of weights) {
    if (taken.has(cellKey)) continue;
    const [x, y] = cellKey.split(':').map(Number) as [number, number];
    if (weight > bestWeight) {
      bestWeight = weight;
      best.length = 0;
      best.push([x, y]);
    } else if (weight === bestWeight) {
      best.push([x, y]);
    }
  }
  return best;
}

/**
 * Выбор выстрела компьютера. ИИ честный: он не знает флот игрока,
 * только результаты собственных выстрелов.
 */
export function chooseAiShot(
  shots: readonly Shot[],
  difficulty: Difficulty,
  random: Rng,
): Cell | null {
  const free = freeCells(shots);
  if (free.length === 0) return null;

  if (difficulty === 'easy') return pick(free, random) ?? null;

  // На среднем и сложном уровне ИИ не тратит выстрелы на ореол
  // потопленных кораблей, пока есть свободные клетки.
  const halo = haloCells(shots);
  const open = free.filter(([x, y]) => !halo.has(key(x, y)));
  const candidates = open.length > 0 ? open : free;

  if (difficulty === 'medium') {
    const targets = targetCells(shots);
    if (targets.length > 0) return pick(targets, random) ?? null;
    const parity = candidates.filter(([x, y]) => (x + y) % 2 === 0);
    return pick(parity, random) ?? pick(candidates, random) ?? null;
  }

  const targets = targetCells(shots);
  if (targets.length > 0 && random() < 0.35) return pick(targets, random) ?? null;
  const best = probabilityCells(shots);
  return pick(best, random) ?? pick(candidates, random) ?? null;
}
