import { PuzzleDataError } from '../../../core/types';
import {
  area,
  containsCell,
  isShikakuRect,
  rectsOverlap,
  sameRect,
  type ShikakuClue,
  type ShikakuDefinition,
  type ShikakuMove,
  type ShikakuMoveReason,
  type ShikakuRect,
  type ShikakuState,
} from './types';

const MIN_SIZE = 2;
const MAX_SIZE = 12;

export function parseDefinition(value: unknown): ShikakuDefinition {
  if (typeof value !== 'object' || value === null) {
    throw new PuzzleDataError('Определение Shikaku должно быть объектом');
  }
  const data = value as Record<string, unknown>;
  const width = data['width'];
  const height = data['height'];
  if (!isSize(width) || !isSize(height)) {
    throw new PuzzleDataError('Размер поля должен быть целым от 2 до 12');
  }
  const rawClues = data['clues'];
  if (!Array.isArray(rawClues) || rawClues.length === 0) {
    throw new PuzzleDataError('В головоломке нет чисел');
  }

  const seen = new Set<string>();
  const clues: ShikakuClue[] = [];
  for (const raw of rawClues) {
    if (typeof raw !== 'object' || raw === null) {
      throw new PuzzleDataError('Число должно быть объектом');
    }
    const clue = raw as Record<string, unknown>;
    const x = clue['x'];
    const y = clue['y'];
    const clueValue = clue['value'];
    if (!Number.isInteger(x) || !Number.isInteger(y)) {
      throw new PuzzleDataError('Координаты числа должны быть целыми');
    }
    if (!Number.isInteger(clueValue) || (clueValue as number) < 1) {
      throw new PuzzleDataError('Значение числа должно быть положительным целым');
    }
    const cx = x as number;
    const cy = y as number;
    const cv = clueValue as number;
    if (cx < 0 || cx >= width || cy < 0 || cy >= height) {
      throw new PuzzleDataError('Число выходит за границы поля');
    }
    if (cv > width * height) {
      throw new PuzzleDataError('Площадь числа больше поля');
    }
    const key = `${cx}:${cy}`;
    if (seen.has(key)) {
      throw new PuzzleDataError('Два числа в одной клетке');
    }
    seen.add(key);
    clues.push({ x: cx, y: cy, value: cv });
  }

  return { width, height, clues };
}

export function parseState(definition: ShikakuDefinition, value: unknown): ShikakuState {
  if (typeof value !== 'object' || value === null) {
    throw new PuzzleDataError('Состояние Shikaku должно быть объектом');
  }
  const data = value as Record<string, unknown>;
  const rawRects = data['rects'];
  if (!Array.isArray(rawRects)) {
    throw new PuzzleDataError('Состояние Shikaku не содержит прямоугольников');
  }
  const seen = new Set<string>();
  const rects: ShikakuRect[] = [];
  for (const raw of rawRects) {
    if (!isShikakuRect(raw)) {
      throw new PuzzleDataError('Некорректный прямоугольник в сохранении');
    }
    if (
      raw.x < 0 ||
      raw.y < 0 ||
      raw.x + raw.width > definition.width ||
      raw.y + raw.height > definition.height
    ) {
      throw new PuzzleDataError('Прямоугольник в сохранении выходит за границы');
    }
    const key = `${raw.x}:${raw.y}:${raw.width}:${raw.height}`;
    if (seen.has(key)) throw new PuzzleDataError('Повторяющийся прямоугольник');
    seen.add(key);
    if (rects.some((other) => rectsOverlap(other, raw))) {
      throw new PuzzleDataError('Прямоугольники в сохранении пересекаются');
    }
    const inside = definition.clues.filter((clue) => containsCell(raw, clue.x, clue.y));
    if (inside.length !== 1 || area(raw) !== inside[0]?.value) {
      throw new PuzzleDataError('Прямоугольник в сохранении не соответствует числу');
    }
    rects.push({ x: raw.x, y: raw.y, width: raw.width, height: raw.height });
  }
  return {
    width: definition.width,
    height: definition.height,
    clues: definition.clues,
    rects,
  };
}

function isSize(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_SIZE &&
    value <= MAX_SIZE
  );
}

/**
 * Состояние Shikaku самодостаточно: размеры и числа хранятся внутри.
 * Функция нужна на границе реестра, где определение отдельно не передаётся.
 */
export function parseStateWithDefinition(value: unknown): ShikakuState {
  if (typeof value !== 'object' || value === null) {
    throw new PuzzleDataError('Состояние Shikaku должно быть объектом');
  }
  const data = value as Record<string, unknown>;
  const definition = parseDefinition({
    width: data['width'],
    height: data['height'],
    clues: data['clues'],
  });
  return parseState(definition, value);
}

export function createInitialState(definition: ShikakuDefinition): ShikakuState {
  return {
    width: definition.width,
    height: definition.height,
    clues: definition.clues,
    rects: [],
  };
}

/**
 * Проверяет прямоугольник для добавления и возвращает причину отказа
 * или null, если размещение допустимо.
 */
export function checkPlacement(
  state: ShikakuState,
  rect: ShikakuRect,
): ShikakuMoveReason | null {
  if (
    !isShikakuRect(rect) ||
    rect.x < 0 ||
    rect.y < 0 ||
    rect.x + rect.width > state.width ||
    rect.y + rect.height > state.height
  ) {
    return 'out-of-bounds';
  }
  if (state.rects.some((other) => rectsOverlap(other, rect))) {
    return 'overlap';
  }
  const inside = state.clues.filter((clue) => containsCell(rect, clue.x, clue.y));
  if (inside.length === 0) return 'no-clue';
  if (inside.length > 1) return 'multiple-clues';
  const clue = inside[0];
  if (!clue || area(rect) !== clue.value) return 'wrong-area';
  return null;
}

export function addRect(
  state: ShikakuState,
  rect: ShikakuRect,
): { ok: true; state: ShikakuState } | { ok: false; reason: ShikakuMoveReason } {
  const reason = checkPlacement(state, rect);
  if (reason) return { ok: false, reason };
  return { ok: true, state: { ...state, rects: [...state.rects, rect] } };
}

export function removeRect(state: ShikakuState, rect: ShikakuRect): ShikakuState {
  return { ...state, rects: state.rects.filter((other) => !sameRect(other, rect)) };
}

export function applyMove(
  state: ShikakuState,
  move: ShikakuMove,
): { ok: true; state: ShikakuState } | { ok: false; reason: ShikakuMoveReason } {
  if (typeof move !== 'object' || move === null) {
    return { ok: false, reason: 'invalid-move' };
  }
  switch (move.type) {
    case 'add':
      if (!isShikakuRect(move.rect)) return { ok: false, reason: 'invalid-rect' };
      return addRect(state, move.rect);
    case 'remove': {
      if (!isShikakuRect(move.rect)) return { ok: false, reason: 'invalid-rect' };
      const exists = state.rects.some((other) => sameRect(other, move.rect));
      if (!exists) return { ok: false, reason: 'not-found' };
      return { ok: true, state: removeRect(state, move.rect) };
    }
    case 'clear':
      return { ok: true, state: { ...state, rects: [] } };
    default:
      return { ok: false, reason: 'invalid-move' };
  }
}

export function isSolved(state: ShikakuState): boolean {
  const cells = state.width * state.height;
  const coverage = new Uint8Array(cells);
  for (const rect of state.rects) {
    if (checkPlacement({ ...state, rects: state.rects.filter((r) => r !== rect) }, rect)) {
      return false;
    }
    for (let y = rect.y; y < rect.y + rect.height; y += 1) {
      for (let x = rect.x; x < rect.x + rect.width; x += 1) {
        coverage[y * state.width + x] = 1;
      }
    }
  }
  return coverage.every((cell) => cell === 1);
}

export function matchesDefinition(
  state: ShikakuState,
  definition: ShikakuDefinition,
): boolean {
  return (
    state.width === definition.width &&
    state.height === definition.height &&
    state.clues.length === definition.clues.length &&
    state.clues.every((clue) =>
      definition.clues.some(
        (other) => other.x === clue.x && other.y === clue.y && other.value === clue.value,
      ),
    )
  );
}

export function serializeState(state: ShikakuState): unknown {
  return { rects: state.rects.map((rect) => ({ ...rect })) };
}

export function parseMove(value: unknown): ShikakuMove | null {
  if (typeof value !== 'object' || value === null) return null;
  const move = value as Record<string, unknown>;
  if (move['type'] === 'clear') return { type: 'clear' };
  if (move['type'] === 'add' || move['type'] === 'remove') {
    const rect = move['rect'];
    if (!isShikakuRect(rect)) return null;
    return { type: move['type'], rect };
  }
  return null;
}
