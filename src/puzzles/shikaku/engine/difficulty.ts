import {
  containsCell,
  rectsOverlap,
  type ShikakuDefinition,
  type ShikakuRect,
} from './types';
import { candidateRects } from './solver';

export type ShikakuDifficulty = 'easy' | 'medium' | 'hard';

export interface LogicAnalysis {
  readonly solved: boolean;
  readonly deadEnd: boolean;
  /** Сколько размещений удалось вывести логикой без перебора. */
  readonly steps: number;
  readonly forcedByClue: number;
  readonly forcedByCell: number;
}

/**
 * Логический проход: размещает прямоугольники, у которых остался единственный
 * кандидат, и прямоугольники, покрывающие клетку, доступную только одному
 * кандидату. Это консервативная оценка «решается без перебора».
 */
export function analyzeLogic(definition: ShikakuDefinition): LogicAnalysis {
  const width = definition.width;
  const height = definition.height;
  const clues = definition.clues;
  const clueCandidates = clues.map((clue) =>
    candidateRects(width, height, clue, clues),
  );
  const placed: ShikakuRect[] = [];
  const usedClues = new Set<number>();
  const covered = new Uint8Array(width * height);
  let steps = 0;
  let forcedByClue = 0;
  let forcedByCell = 0;

  const overlaps = (rect: ShikakuRect) => placed.some((other) => rectsOverlap(other, rect));
  const covers = (rect: ShikakuRect, cell: number) =>
    containsCell(rect, cell % width, Math.floor(cell / width));

  for (;;) {
    const available: { clueIndex: number; rect: ShikakuRect }[] = [];
    clueCandidates.forEach((candidates, clueIndex) => {
      if (usedClues.has(clueIndex)) return;
      for (const rect of candidates) {
        if (!overlaps(rect)) available.push({ clueIndex, rect });
      }
    });
    if (available.length === 0) break;

    const optionsByCell: { clueIndex: number; rect: ShikakuRect }[][] = Array.from(
      { length: width * height },
      () => [],
    );
    for (const option of available) {
      for (let cell = 0; cell < width * height; cell += 1) {
        if (covers(option.rect, cell) && covered[cell] === 0) {
          optionsByCell[cell]!.push(option);
        }
      }
    }

    let chosen: { clueIndex: number; rect: ShikakuRect } | null = null;
    let chosenByCell = false;
    for (let cell = 0; cell < optionsByCell.length && !chosen; cell += 1) {
      if (covered[cell] === 1) continue;
      const options = optionsByCell[cell]!;
      if (options.length === 0) {
        return {
          solved: false,
          deadEnd: true,
          steps,
          forcedByClue,
          forcedByCell,
        };
      }
      if (options.length === 1) {
        chosen = options[0]!;
        chosenByCell = true;
      }
    }
    if (!chosen) {
      for (const option of available) {
        const sameClue = available.filter((other) => other.clueIndex === option.clueIndex);
        if (sameClue.length === 1) {
          chosen = option;
          break;
        }
      }
    }
    if (!chosen) break;

    placed.push(chosen.rect);
    usedClues.add(chosen.clueIndex);
    steps += 1;
    if (chosenByCell) forcedByCell += 1;
    else forcedByClue += 1;
    for (let cell = 0; cell < width * height; cell += 1) {
      if (covers(chosen.rect, cell)) covered[cell] = 1;
    }
    if (usedClues.size === clues.length) {
      const complete = covered.every((cell) => cell === 1);
      return {
        solved: complete,
        deadEnd: !complete,
        steps,
        forcedByClue,
        forcedByCell,
      };
    }
  }

  const complete = usedClues.size === clues.length && covered.every((cell) => cell === 1);
  return {
    solved: complete,
    deadEnd: false,
    steps,
    forcedByClue,
    forcedByCell,
  };
}

export function classifyDifficulty(definition: ShikakuDefinition): ShikakuDifficulty {
  const analysis = analyzeLogic(definition);
  if (analysis.solved) return 'easy';
  const largest = Math.max(definition.width, definition.height);
  const density = definition.clues.length / (definition.width * definition.height);
  if (largest >= 8 || definition.clues.length >= 11 || density < 0.11) return 'hard';
  return 'medium';
}
