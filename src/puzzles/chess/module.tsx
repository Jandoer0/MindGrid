import type { PuzzleRuntime } from '../../core/types';
import { chessEngine, generateChess } from './engine';
import type { ChessMove, ChessState } from './engine/types';
import { chessMeta } from './meta';
import { chessScore } from './scoring';
import { ChessGameView } from './ui/ChessGameView';
import { ChessPreview } from './ui/ChessPreview';

function parseMove(value: unknown): ChessMove | null {
  if (typeof value !== 'object' || value === null) return null;
  const move = value as Record<string, unknown>;
  if (move['type'] === 'resign') return { type: 'resign' };
  if (move['type'] === 'engine-move' && typeof move['uci'] === 'string') {
    return { type: 'engine-move', uci: move['uci'] };
  }
  if (move['type'] === 'move') {
    const { from, to, promotion } = move;
    if (typeof from !== 'string' || typeof to !== 'string') return null;
    if (promotion !== undefined && promotion !== null) {
      if (promotion !== 'q' && promotion !== 'r' && promotion !== 'b' && promotion !== 'n') {
        return null;
      }
      return { type: 'move', from, to, promotion };
    }
    return { type: 'move', from, to };
  }
  return null;
}

function parseChessState(value: unknown): ChessState {
  // Состояние проверяется движком через parseState с определением;
  // здесь нужен только безопасный проход для сериализованных данных.
  return value as ChessState;
}

export const chessRuntime: PuzzleRuntime = {
  meta: chessMeta,
  parseDefinition: (value) => chessEngine.parseDefinition(value),
  createInitialState: (definition) =>
    chessEngine.createInitialState(chessEngine.parseDefinition(definition)),
  parseState: (definition, value) =>
    chessEngine.parseState(chessEngine.parseDefinition(definition), value),
  applyMove: (state, move) => {
    const parsedMove = parseMove(move);
    if (!parsedMove) return { ok: false, reason: 'Некорректный ход' };
    try {
      return chessEngine.applyMove(parseChessState(state), parsedMove);
    } catch {
      return { ok: false, reason: 'Не удалось применить ход' };
    }
  },
  isSolved: (state) => chessEngine.isSolved(parseChessState(state)),
  outcome: (state) => chessEngine.outcome(parseChessState(state)),
  serializeState: (state) => state,
  getHint: () => null,
  matchesDefinition: (state, definition) =>
    chessEngine.matchesDefinition(
      parseChessState(state),
      chessEngine.parseDefinition(definition),
    ),
  generate: (params) => generateChess(params),
  score: (state) => chessScore(parseChessState(state)),
  GameView: ChessGameView,
  Preview: ChessPreview,
};
