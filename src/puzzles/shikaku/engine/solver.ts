import {
  area,
  containsCell,
  isShikakuRect,
  rectsOverlap,
  type ShikakuClue,
  type ShikakuDefinition,
  type ShikakuRect,
} from './types';

export interface SolveOptions {
  /** Максимум найденных решений; для проверки уникальности достаточно 2. */
  readonly limit?: number;
  readonly timeoutMs?: number;
  /**
   * Детерминированный предел перебора: не зависит от скорости машины.
   * Нужен генератору, где seed должен давать одинаковую головоломку.
   */
  readonly maxNodes?: number;
  /** Уже размещённые игроком прямоугольники, которые считаются верными. */
  readonly placed?: readonly ShikakuRect[];
}

export interface SolveResult {
  readonly solutions: readonly (readonly ShikakuRect[])[];
  readonly timedOut: boolean;
  readonly nodes: number;
}

interface Candidate {
  readonly rect: ShikakuRect;
  readonly mask: bigint;
}

interface SearchContext {
  readonly candidates: readonly Candidate[];
  readonly cellCandidates: readonly (readonly number[])[];
  readonly fullMask: bigint;
  readonly limit: number;
  readonly deadline: number;
  readonly maxNodes: number;
  solutions: ShikakuRect[][];
  nodes: number;
  timedOut: boolean;
}

export function candidateRects(
  width: number,
  height: number,
  clue: ShikakuClue,
  allClues: readonly ShikakuClue[],
): ShikakuRect[] {
  const result: ShikakuRect[] = [];
  const value = clue.value;
  for (let rectWidth = 1; rectWidth <= value; rectWidth += 1) {
    if (value % rectWidth !== 0) continue;
    const rectHeight = value / rectWidth;
    for (let x = clue.x - rectWidth + 1; x <= clue.x; x += 1) {
      for (let y = clue.y - rectHeight + 1; y <= clue.y; y += 1) {
        const rect = { x, y, width: rectWidth, height: rectHeight };
        if (x < 0 || y < 0 || x + rectWidth > width || y + rectHeight > height) continue;
        const otherClue = allClues.some(
          (other) =>
            other !== clue && containsCell(rect, other.x, other.y),
        );
        if (otherClue) continue;
        result.push(rect);
      }
    }
  }
  return result;
}

export function solve(
  definition: ShikakuDefinition,
  options: SolveOptions = {},
): SolveResult {
  const limit = options.limit ?? 2;
  const timeoutMs = options.timeoutMs ?? 1500;
  const maxNodes = options.maxNodes ?? Number.POSITIVE_INFINITY;
  const placed = options.placed ?? [];
  const width = definition.width;
  const height = definition.height;

  for (const rect of placed) {
    if (
      !isShikakuRect(rect) ||
      rect.x < 0 ||
      rect.y < 0 ||
      rect.x + rect.width > width ||
      rect.y + rect.height > height
    ) {
      return { solutions: [], timedOut: false, nodes: 0 };
    }
    const inside = definition.clues.filter((clue) => containsCell(rect, clue.x, clue.y));
    if (inside.length !== 1 || area(rect) !== inside[0]?.value) {
      return { solutions: [], timedOut: false, nodes: 0 };
    }
  }
  for (let i = 0; i < placed.length; i += 1) {
    for (let j = i + 1; j < placed.length; j += 1) {
      if (rectsOverlap(placed[i]!, placed[j]!)) {
        return { solutions: [], timedOut: false, nodes: 0 };
      }
    }
  }

  const candidates: Candidate[] = [];
  for (const clue of definition.clues) {
    for (const rect of candidateRects(width, height, clue, definition.clues)) {
      let mask = 0n;
      for (let y = rect.y; y < rect.y + rect.height; y += 1) {
        for (let x = rect.x; x < rect.x + rect.width; x += 1) {
          mask |= 1n << BigInt(y * width + x);
        }
      }
      candidates.push({ rect, mask });
    }
  }

  const cellCandidates: number[][] = Array.from({ length: width * height }, () => []);
  candidates.forEach((candidate, index) => {
    for (let cell = 0; cell < width * height; cell += 1) {
      if ((candidate.mask & (1n << BigInt(cell))) !== 0n) {
        cellCandidates[cell]!.push(index);
      }
    }
  });

  let placedMask = 0n;
  for (const rect of placed) {
    for (let y = rect.y; y < rect.y + rect.height; y += 1) {
      for (let x = rect.x; x < rect.x + rect.width; x += 1) {
        placedMask |= 1n << BigInt(y * width + x);
      }
    }
  }

  const context: SearchContext = {
    candidates,
    cellCandidates,
    fullMask: (1n << BigInt(width * height)) - 1n,
    limit,
    deadline: Number.isFinite(timeoutMs) ? Date.now() + timeoutMs : Number.POSITIVE_INFINITY,
    maxNodes,
    solutions: [],
    nodes: 0,
    timedOut: false,
  };

  const chosen: Candidate[] = [];
  search(context, placedMask, chosen);
  return {
    solutions: context.solutions.map((solution) => [
      ...placed.map((rect) => ({ ...rect })),
      ...solution,
    ]),
    timedOut: context.timedOut,
    nodes: context.nodes,
  };
}

function search(context: SearchContext, mask: bigint, chosen: Candidate[]): void {
  if (context.solutions.length >= context.limit || context.timedOut) return;
  context.nodes += 1;
  if (context.nodes > context.maxNodes) {
    context.timedOut = true;
    return;
  }
  if ((context.nodes & 0xff) === 0 && Date.now() > context.deadline) {
    context.timedOut = true;
    return;
  }
  if (mask === context.fullMask) {
    context.solutions.push(chosen.map((candidate) => ({ ...candidate.rect })));
    return;
  }

  let bestCell = -1;
  let bestOptions: number[] | null = null;
  for (let cell = 0; cell < context.cellCandidates.length; cell += 1) {
    if ((mask & (1n << BigInt(cell))) !== 0n) continue;
    const options = context.cellCandidates[cell]!.filter(
      (index) => (context.candidates[index]!.mask & mask) === 0n,
    );
    if (options.length === 0) return;
    if (bestOptions === null || options.length < bestOptions.length) {
      bestCell = cell;
      bestOptions = options;
      if (options.length === 1) break;
    }
  }
  if (bestOptions === null || bestCell < 0) return;

  for (const index of bestOptions) {
    const candidate = context.candidates[index]!;
    chosen.push(candidate);
    search(context, mask | candidate.mask, chosen);
    chosen.pop();
    if (context.solutions.length >= context.limit || context.timedOut) return;
  }
}

export function countSolutions(
  definition: ShikakuDefinition,
  limit = 2,
  timeoutMs = 1500,
  maxNodes = Number.POSITIVE_INFINITY,
): { count: number; timedOut: boolean } {
  const result = solve(definition, { limit, timeoutMs, maxNodes });
  return { count: result.solutions.length, timedOut: result.timedOut };
}
