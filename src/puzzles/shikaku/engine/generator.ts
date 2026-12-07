import { PuzzleHintTimeoutError, type Difficulty } from '../../../core/types';
import { toBasicDifficulty, type BasicDifficulty } from '../../../core/difficulty';
import { classifyDifficulty } from './difficulty';
import { countSolutions, solve } from './solver';
import {
  area,
  containsCell,
  sameRect,
  type ShikakuClue,
  type ShikakuDefinition,
  type ShikakuHint,
  type ShikakuRect,
  type ShikakuState,
} from './types';

const MAX_ATTEMPTS: Record<BasicDifficulty, number> = {
  easy: 120,
  medium: 220,
  hard: 320,
};
const SIZES: Record<BasicDifficulty, readonly (readonly [number, number])[]> = {
  easy: [
    [4, 4],
    [5, 4],
    [5, 5],
    [6, 5],
  ],
  medium: [
    [5, 5],
    [6, 5],
    [6, 6],
    [7, 6],
  ],
  hard: [
    [7, 7],
    [8, 7],
    [8, 8],
    [9, 8],
  ],
};
const MAX_AREA: Record<BasicDifficulty, number> = { easy: 14, medium: 18, hard: 22 };
// Проверка уникальности ограничена числом узлов, а не временем: одинаковый
// seed должен давать одинаковое поле на любой машине.
const UNIQUENESS_NODES: Record<BasicDifficulty, number> = {
  easy: 40_000,
  medium: 80_000,
  hard: 150_000,
};

export interface GenerateOptions {
  readonly difficulty: Difficulty;
  readonly seed?: number;
  readonly timeoutMs?: number;
  /** Верхний предел попыток; по умолчанию — бюджет сложности. */
  readonly maxAttempts?: number;
}

export interface GeneratedPuzzle {
  readonly definition: ShikakuDefinition;
  readonly seed: number;
  readonly difficulty: Difficulty;
  readonly attempts: number;
}

export class GenerationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GenerationError';
  }
}

export function generateShikaku(options: GenerateOptions): GeneratedPuzzle {
  const seed = normalizeSeed(options.seed ?? Math.floor(Math.random() * 0xffffffff));
  const difficulty = options.difficulty;
  const basic = toBasicDifficulty(difficulty);
  // Время — только внешняя страховка (по умолчанию её нет): основной бюджет
  // задан числом попыток и узлов, иначе seed перестаёт быть воспроизводимым.
  const deadline = options.timeoutMs
    ? Date.now() + options.timeoutMs
    : Number.POSITIVE_INFINITY;
  const rng = mulberry32(seed);
  let attempts = 0;
  let fallback: GeneratedPuzzle | null = null;
  const attemptLimit = options.maxAttempts ?? MAX_ATTEMPTS[basic];

  while (attempts < attemptLimit && Date.now() < deadline) {
    attempts += 1;
    const sizes = SIZES[basic];
    const [width, height] = sizes[Math.floor(rng() * sizes.length)] ?? [6, 6];
    const rects = partition(width, height, MAX_AREA[basic], rng);
    if (!rects) continue;
    const definition = placeClues(width, height, rects, rng);
    const uniqueness = countSolutions(
      definition,
      2,
      Number.POSITIVE_INFINITY,
      UNIQUENESS_NODES[basic],
    );
    if (uniqueness.timedOut || uniqueness.count !== 1) continue;
    const actual = classifyDifficulty(definition);
    if (actual === difficulty) {
      return { definition, seed, difficulty, attempts };
    }
    // Запомним валидную уникальную головоломку другой сложности: лучше
    // отдать её, чем сообщить об ошибке после исчерпания попыток.
    fallback ??= { definition, seed, difficulty: actual, attempts };
  }

  if (fallback) return fallback;
  throw new GenerationError('Не удалось сгенерировать головоломку за отведённое время');
}

function normalizeSeed(seed: number): number {
  if (!Number.isFinite(seed)) return 1;
  return Math.abs(Math.floor(seed)) >>> 0;
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function partition(
  width: number,
  height: number,
  maxArea: number,
  rng: () => number,
): ShikakuRect[] | null {
  const free = new Uint8Array(width * height).fill(1);
  const rects: ShikakuRect[] = [];

  const firstFree = (): number => free.indexOf(1);
  const canPlace = (x: number, y: number, w: number, h: number): boolean => {
    if (x + w > width || y + h > height) return false;
    for (let yy = y; yy < y + h; yy += 1) {
      for (let xx = x; xx < x + w; xx += 1) {
        if (free[yy * width + xx] === 0) return false;
      }
    }
    return true;
  };
  const mark = (rect: ShikakuRect, value: number) => {
    for (let y = rect.y; y < rect.y + rect.height; y += 1) {
      for (let x = rect.x; x < rect.x + rect.width; x += 1) {
        free[y * width + x] = value;
      }
    }
  };

  const step = (): boolean => {
    const cell = firstFree();
    if (cell < 0) return true;
    const x = cell % width;
    const y = Math.floor(cell / width);

    const options: ShikakuRect[] = [];
    for (let w = 1; w <= width - x; w += 1) {
      if (!canPlace(x, y, w, 1)) break;
      for (let h = 1; h <= height - y; h += 1) {
        if (w * h > maxArea) break;
        if (!canPlace(x, y, w, h)) break;
        options.push({ x, y, width: w, height: h });
      }
    }
    if (options.length === 0) return false;

    const weighted = options.map((rect) => ({
      rect,
      weight: Math.min(area(rect), 12),
    }));
    const total = weighted.reduce((sum, item) => sum + item.weight, 0);
    let roll = rng() * total;
    let picked = weighted[weighted.length - 1]!.rect;
    for (const item of weighted) {
      roll -= item.weight;
      if (roll <= 0) {
        picked = item.rect;
        break;
      }
    }

    mark(picked, 0);
    rects.push(picked);
    if (step()) return true;
    rects.pop();
    mark(picked, 1);
    return false;
  };

  return step() ? rects : null;
}

function placeClues(
  width: number,
  height: number,
  rects: readonly ShikakuRect[],
  rng: () => number,
): ShikakuDefinition {
  const clues: ShikakuClue[] = rects.map((rect) => {
    const x = rect.x + Math.floor(rng() * rect.width);
    const y = rect.y + Math.floor(rng() * rect.height);
    return { x, y, value: area(rect) };
  });
  return { width, height, clues };
}

/**
 * Подсказка — следующий корректный ход из решения, совместимого с текущими
 * прямоугольниками. Если игрок зашёл в тупик, решения нет и подсказки тоже.
 */
export function getHint(state: ShikakuState): ShikakuHint | null {
  if (state.rects.length > 0) {
    const complete = state.rects.every((rect) => {
      const inside = state.clues.filter((clue) => containsCell(rect, clue.x, clue.y));
      return inside.length === 1 && area(rect) === inside[0]?.value;
    });
    if (!complete) return null;
  }
  const definition: ShikakuDefinition = {
    width: state.width,
    height: state.height,
    clues: state.clues,
  };
  const result = solve(definition, { limit: 1, timeoutMs: 700, placed: state.rects });
  if (result.timedOut) throw new PuzzleHintTimeoutError();
  const solution = result.solutions[0];
  if (!solution) return null;
  const missing = solution.find(
    (rect) => !state.rects.some((existing) => sameRect(existing, rect)),
  );
  if (!missing) return null;
  const clue = state.clues.find((c) => containsCell(missing, c.x, c.y));
  if (!clue) return null;
  return { rect: missing, clue };
}
