import type { PuzzleRuntime } from '../../core/types';
import { generateShikaku } from './engine/generator';
import { parseMove, parseStateWithDefinition } from './engine/rules';
import { shikakuEngine } from './engine';
import { shikakuMeta } from './meta';
import { ShikakuGameView } from './ui/ShikakuGameView';
import { ShikakuPreview } from './ui/ShikakuPreview';

export const shikakuRuntime: PuzzleRuntime = {
  meta: shikakuMeta,
  parseDefinition: (value) => shikakuEngine.parseDefinition(value),
  createInitialState: (definition) =>
    shikakuEngine.createInitialState(shikakuEngine.parseDefinition(definition)),
  parseState: (definition, value) =>
    shikakuEngine.parseState(shikakuEngine.parseDefinition(definition), value),
  applyMove: (state, move) => {
    const parsedMove = parseMove(move);
    if (!parsedMove) return { ok: false, reason: 'invalid-move' };
    try {
      return shikakuEngine.applyMove(parseStateWithDefinition(state), parsedMove);
    } catch {
      return { ok: false, reason: 'invalid-state' };
    }
  },
  isSolved: (state) => shikakuEngine.isSolved(parseStateWithDefinition(state)),
  outcome: (state) => shikakuEngine.outcome(parseStateWithDefinition(state)),
  serializeState: (state) =>
    shikakuEngine.serializeState(parseStateWithDefinition(state)),
  getHint: (state) => shikakuEngine.getHint(parseStateWithDefinition(state)),
  matchesDefinition: (state, definition) =>
    shikakuEngine.matchesDefinition(
      parseStateWithDefinition(state),
      shikakuEngine.parseDefinition(definition),
    ),
  generate: (params) => generateShikaku(params),
  GameView: ShikakuGameView,
  Preview: ShikakuPreview,
};
