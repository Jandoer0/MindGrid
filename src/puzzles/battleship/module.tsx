import type { PuzzleRuntime } from '../../core/types';
import { battleshipEngine, generateBattleship, parseBattleshipState } from './engine';
import type { BattleshipMove, Ship } from './engine/types';
import { battleshipMeta } from './meta';
import { battleshipScore } from './scoring';
import { BattleshipGameView } from './ui/BattleshipGameView';
import { BattleshipPreview } from './ui/BattleshipPreview';

function parseMove(value: unknown): BattleshipMove | null {
  if (typeof value !== 'object' || value === null) return null;
  const move = value as Record<string, unknown>;
  if (move['type'] === 'enemy-shot') return { type: 'enemy-shot' };
  if (move['type'] === 'shot') {
    const { x, y } = move;
    if (typeof x !== 'number' || typeof y !== 'number') return null;
    return { type: 'shot', x, y };
  }
  if (move['type'] === 'place' && Array.isArray(move['ships'])) {
    return { type: 'place', ships: move['ships'] as readonly Ship[] };
  }
  return null;
}

export const battleshipRuntime: PuzzleRuntime = {
  meta: battleshipMeta,
  parseDefinition: (value) => battleshipEngine.parseDefinition(value),
  createInitialState: (definition) =>
    battleshipEngine.createInitialState(battleshipEngine.parseDefinition(definition)),
  parseState: (_definition, value) => parseBattleshipState(value),
  applyMove: (state, move) => {
    const parsed = parseMove(move);
    if (!parsed) return { ok: false, reason: 'invalid-move' };
    try {
      return battleshipEngine.applyMove(parseBattleshipState(state), parsed);
    } catch {
      return { ok: false, reason: 'invalid-state' };
    }
  },
  isSolved: (state) => battleshipEngine.isSolved(parseBattleshipState(state)),
  outcome: (state) => battleshipEngine.outcome(parseBattleshipState(state)),
  serializeState: (state) => state,
  getHint: (state) => battleshipEngine.getHint(parseBattleshipState(state)),
  matchesDefinition: (state, definition) =>
    battleshipEngine.matchesDefinition(
      parseBattleshipState(state),
      battleshipEngine.parseDefinition(definition),
    ),
  generate: (params) => generateBattleship(params),
  score: (state) => {
    const parsed = parseBattleshipState(state);
    const sunk = parsed.playerShots.filter((shot) => shot.outcome === 'sunk').length;
    return battleshipScore({
      won: parsed.winner === 'player',
      sunkShips: sunk,
      shots: parsed.playerShots.length,
    });
  },
  GameView: BattleshipGameView,
  Preview: BattleshipPreview,
};
