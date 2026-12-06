import type { PuzzleEngine } from '../../../core/types';
import { getHint } from './generator';
import {
  applyMove,
  checkPlacement,
  createInitialState,
  isSolved,
  matchesDefinition,
  parseDefinition,
  parseState,
  parseStateWithDefinition,
  serializeState,
} from './rules';
import {
  normalizeRect,
  type ShikakuDefinition,
  type ShikakuHint,
  type ShikakuMove,
  type ShikakuState,
} from './types';

export type {
  ShikakuClue,
  ShikakuDefinition,
  ShikakuHint,
  ShikakuMove,
  ShikakuMoveReason,
  ShikakuRect,
  ShikakuState,
} from './types';
export { checkPlacement, normalizeRect, parseStateWithDefinition };
export { generateShikaku, getHint } from './generator';
export { classifyDifficulty, analyzeLogic } from './difficulty';
export { solve, countSolutions } from './solver';

export const shikakuEngine: PuzzleEngine<
  ShikakuDefinition,
  ShikakuState,
  ShikakuMove,
  ShikakuHint
> = {
  parseDefinition,
  createInitialState,
  parseState,
  applyMove,
  isSolved,
  outcome: (state) => (isSolved(state) ? 'won' : 'playing'),
  serializeState,
  getHint,
  matchesDefinition,
};
