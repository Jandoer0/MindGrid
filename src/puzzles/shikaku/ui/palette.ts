import type { ShikakuRect } from '../engine';

/** Число цветов фигур; должно совпадать с `--rect-0 … --rect-11` в theme.css. */
export const RECT_PALETTE_SIZE = 12;

export function rectColorKey(rect: ShikakuRect): string {
  return `${rect.x}:${rect.y}:${rect.width}:${rect.height}`;
}

/** Прямоугольники касаются, если делят границу или угол клетки сетки. */
function touches(a: ShikakuRect, b: ShikakuRect): boolean {
  return (
    a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height
  );
}

/** Детерминированное смещение точки отсчёта, чтобы цвета не шли по кругу. */
function startColor(rect: ShikakuRect): number {
  const value =
    Math.imul(rect.x + 1, 73856093) ^
    Math.imul(rect.y + 1, 19349663) ^
    Math.imul(rect.width + 1, 83492791) ^
    Math.imul(rect.height + 1, 2654435761);
  return Math.abs(value) % RECT_PALETTE_SIZE;
}

/**
 * Цвет новой площади: сначала не совпадает с касающимися прямоугольниками,
 * затем выбирается наименее занятый в партии — повторы распределяются равномерно.
 */
export function pickRectColor(
  rect: ShikakuRect,
  rects: readonly ShikakuRect[],
  assigned: ReadonlyMap<string, number>,
): number {
  const usage = new Array<number>(RECT_PALETTE_SIZE).fill(0);
  const neighbourColors = new Set<number>();
  for (const other of rects) {
    const color = assigned.get(rectColorKey(other));
    if (color === undefined) continue;
    usage[color] = (usage[color] ?? 0) + 1;
    if (touches(rect, other)) neighbourColors.add(color);
  }

  const start = startColor(rect);
  let best = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let offset = 0; offset < RECT_PALETTE_SIZE; offset += 1) {
    const color = (start + offset) % RECT_PALETTE_SIZE;
    const score = (usage[color] ?? 0) + (neighbourColors.has(color) ? RECT_PALETTE_SIZE : 0);
    if (score < bestScore) {
      best = color;
      bestScore = score;
    }
  }
  return best;
}
