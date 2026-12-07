import { PuzzleDataError, type Difficulty, type MoveOutcome, type PuzzleEngine } from '../../../core/types';
import { evaluateStatus, parseUci, positionAfter, sideToMove, toUci } from './position';
import type {
  ChessDefinition,
  ChessEndReason,
  ChessMove,
  ChessState,
  ChessStatus,
} from './types';

const DIFFICULTIES: readonly Difficulty[] = [
  'easy',
  'medium',
  'hard',
  'advanced',
  'expert',
];

const STATUSES: readonly ChessStatus[] = ['playing', 'won', 'lost', 'draw'];

const END_REASONS: readonly ChessEndReason[] = [
  'mate',
  'stalemate',
  'repetition',
  'fifty-move',
  'insufficient',
  'resign',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseColor(value: unknown): 'w' | 'b' {
  if (value === 'w' || value === 'b') return value;
  throw new PuzzleDataError('Неизвестный цвет фигур');
}

function parseDifficulty(value: unknown): Difficulty {
  if (typeof value === 'string' && DIFFICULTIES.includes(value as Difficulty)) {
    return value as Difficulty;
  }
  throw new PuzzleDataError('Неизвестная сложность');
}

function parseMoves(value: unknown): readonly string[] {
  if (!Array.isArray(value)) throw new PuzzleDataError('Ходы партии должны быть списком');
  return value.map((move) => {
    parseUci(move);
    return move as string;
  });
}

function parseStatus(value: unknown): ChessStatus {
  if (typeof value === 'string' && STATUSES.includes(value as ChessStatus)) {
    return value as ChessStatus;
  }
  throw new PuzzleDataError('Неизвестный статус партии');
}

function parseEndReason(value: unknown): ChessEndReason | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && END_REASONS.includes(value as ChessEndReason)) {
    return value as ChessEndReason;
  }
  throw new PuzzleDataError('Неизвестная причина завершения');
}

/** Пересчитывает статус по позиции, сохраняя сдачу (её в позиции не видно). */
function withStatus(state: ChessState): ChessState {
  if (state.endedBy === 'resign') return state;
  const evaluated = evaluateStatus(positionAfter(state.moves), state.playerColor);
  if (evaluated.status === state.status && evaluated.endedBy === state.endedBy) return state;
  return {
    ...state,
    status: evaluated.status,
    endedBy: evaluated.endedBy,
    engineThinking: evaluated.status === 'playing' ? state.engineThinking : false,
  };
}

function applyUci(state: ChessState, uci: string): MoveOutcome<ChessState> {
  const game = positionAfter(state.moves);
  let applied;
  try {
    applied = game.move(parseUci(uci));
  } catch {
    return { ok: false, reason: 'Такой ход невозможен' };
  }
  return {
    ok: true,
    state: withStatus({
      ...state,
      moves: [...state.moves, toUci(applied)],
      engineThinking: false,
    }),
  };
}

export const chessEngine: PuzzleEngine<
  ChessDefinition,
  ChessState,
  ChessMove,
  never
> = {
  parseDefinition(value) {
    if (!isRecord(value)) throw new PuzzleDataError('Определение должно быть объектом');
    return {
      difficulty: parseDifficulty(value['difficulty']),
      playerColor: parseColor(value['playerColor']),
    };
  },

  createInitialState(definition) {
    return {
      moves: [],
      playerColor: definition.playerColor,
      difficulty: definition.difficulty,
      status: 'playing',
      endedBy: null,
      engineThinking: false,
    };
  },

  parseState(definition, value) {
    if (!isRecord(value)) throw new PuzzleDataError('Состояние должно быть объектом');
    const moves = parseMoves(value['moves']);
    // Цвет и сложность — из определения: состояние не переписывает условия партии.
    const base: ChessState = {
      moves,
      playerColor: definition.playerColor,
      difficulty: definition.difficulty,
      status: parseStatus(value['status']),
      endedBy: parseEndReason(value['endedBy']),
      engineThinking: value['engineThinking'] === true,
    };
    return withStatus(base);
  },

  applyMove(state, move): MoveOutcome<ChessState> {
    if (state.status !== 'playing') return { ok: false, reason: 'Партия уже закончена' };

    if (move.type === 'resign') {
      return {
        ok: true,
        state: { ...state, status: 'lost', endedBy: 'resign', engineThinking: false },
      };
    }

    if (move.type === 'engine-move') {
      if (state.playerColor === sideToMove(state.moves)) {
        return { ok: false, reason: 'Сейчас ход игрока' };
      }
      return applyUci(state, move.uci);
    }

    if (state.engineThinking) return { ok: false, reason: 'Движок ещё думает' };
    if (state.playerColor !== sideToMove(state.moves)) {
      return { ok: false, reason: 'Сейчас ход соперника' };
    }
    const uci = `${move.from}${move.to}${move.promotion ?? ''}`;
    return applyUci(state, uci);
  },

  isSolved(state) {
    return state.status === 'won';
  },

  outcome(state) {
    if (state.status === 'playing') return 'playing';
    return state.status;
  },

  serializeState(state) {
    return state;
  },

  getHint() {
    return null;
  },

  matchesDefinition(state, definition) {
    return (
      state.playerColor === definition.playerColor &&
      state.difficulty === definition.difficulty
    );
  },
};

/** Партия с компьютером: сложность и цвет приходят из лобби. */
export function generateChess(params: {
  readonly difficulty: Difficulty;
  readonly seed?: number;
  readonly options?: Readonly<Record<string, string>>;
}): { definition: ChessDefinition; seed: number } {
  return {
    definition: {
      difficulty: params.difficulty,
      playerColor: params.options?.['color'] === 'b' ? 'b' : 'w',
    },
    seed: params.seed ?? 0,
  };
}
