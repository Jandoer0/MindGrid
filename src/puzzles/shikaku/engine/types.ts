export interface ShikakuClue {
  readonly x: number;
  readonly y: number;
  readonly value: number;
}

export interface ShikakuRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ShikakuDefinition {
  readonly width: number;
  readonly height: number;
  readonly clues: readonly ShikakuClue[];
}

export interface ShikakuState {
  readonly width: number;
  readonly height: number;
  readonly clues: readonly ShikakuClue[];
  readonly rects: readonly ShikakuRect[];
}

export type ShikakuMove =
  | { readonly type: 'add'; readonly rect: ShikakuRect }
  | { readonly type: 'remove'; readonly rect: ShikakuRect }
  | { readonly type: 'clear' };

export interface ShikakuHint {
  readonly rect: ShikakuRect;
  readonly clue: ShikakuClue;
}

export type ShikakuMoveReason =
  | 'invalid-rect'
  | 'out-of-bounds'
  | 'overlap'
  | 'no-clue'
  | 'multiple-clues'
  | 'wrong-area'
  | 'not-found'
  | 'invalid-move';

export function area(rect: ShikakuRect): number {
  return rect.width * rect.height;
}

export function containsCell(rect: ShikakuRect, x: number, y: number): boolean {
  return (
    x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height
  );
}

export function rectsOverlap(a: ShikakuRect, b: ShikakuRect): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

export function sameRect(a: ShikakuRect, b: ShikakuRect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

export function isShikakuRect(value: unknown): value is ShikakuRect {
  if (typeof value !== 'object' || value === null) return false;
  const rect = value as Record<string, unknown>;
  return (
    Number.isInteger(rect['x']) &&
    Number.isInteger(rect['y']) &&
    Number.isInteger(rect['width']) &&
    Number.isInteger(rect['height']) &&
    (rect['width'] as number) >= 1 &&
    (rect['height'] as number) >= 1
  );
}

export function normalizeRect(a: ShikakuRect, b: ShikakuRect): ShikakuRect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const right = Math.max(a.x + a.width, b.x + b.width);
  const bottom = Math.max(a.y + a.height, b.y + b.height);
  return { x, y, width: right - x, height: bottom - y };
}
