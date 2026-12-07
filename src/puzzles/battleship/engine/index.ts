import {
  PuzzleDataError,
  type Difficulty,
  type MoveOutcome,
  type PuzzleEngine,
} from '../../../core/types';
import {
  BASIC_DIFFICULTIES,
  toBasicDifficulty,
  type BasicDifficulty,
} from '../../../core/difficulty';
import { chooseAiShot } from './ai';
import {
  BOARD_SIZE,
  createRng,
  inBoard,
  isFleetDestroyed,
  key,
  randomFleet,
  resolveShot,
  validateFleet,
  type Rng,
} from './rules';
import type {
  BattleshipDefinition,
  BattleshipHint,
  BattleshipMove,
  BattleshipState,
  Ship,
  Shot,
  Side,
} from './types';

const DIFFICULTIES: readonly BasicDifficulty[] = BASIC_DIFFICULTIES;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDifficulty(value: unknown): value is BasicDifficulty {
  return typeof value === 'string' && DIFFICULTIES.includes(value as BasicDifficulty);
}

function isSide(value: unknown): value is Side {
  return value === 'player' || value === 'enemy';
}

function parseShip(value: unknown): Ship {
  if (!isRecord(value)) throw new PuzzleDataError('Корабль должен быть объектом');
  const { id, x, y, size, horizontal } = value;
  if (
    typeof id !== 'string' ||
    typeof horizontal !== 'boolean' ||
    typeof size !== 'number' ||
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    !Number.isInteger(size) ||
    !Number.isInteger(x) ||
    !Number.isInteger(y)
  ) {
    throw new PuzzleDataError('Неверное описание корабля');
  }
  return { id, x, y, size, horizontal };
}

function parseFleet(value: unknown): readonly Ship[] {
  if (!Array.isArray(value)) throw new PuzzleDataError('Флот должен быть массивом');
  const ships = value.map(parseShip);
  const problem = validateFleet(ships);
  if (problem) throw new PuzzleDataError(problem);
  return ships;
}

function parseShots(value: unknown): readonly Shot[] {
  if (!Array.isArray(value)) throw new PuzzleDataError('Выстрелы должны быть массивом');
  const taken = new Set<string>();
  return value.map((raw) => {
    if (!isRecord(raw)) throw new PuzzleDataError('Неверный выстрел');
    const { x, y, outcome } = raw;
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isInteger(x) || !Number.isInteger(y)) {
      throw new PuzzleDataError('Координаты выстрела должны быть целыми');
    }
    if (x < 0 || y < 0 || x >= BOARD_SIZE || y >= BOARD_SIZE) {
      throw new PuzzleDataError('Выстрел вне поля');
    }
    if (outcome !== 'miss' && outcome !== 'hit' && outcome !== 'sunk') {
      throw new PuzzleDataError('Неизвестный результат выстрела');
    }
    const cellKey = key(x, y);
    if (taken.has(cellKey)) throw new PuzzleDataError('Повторный выстрел');
    taken.add(cellKey);
    const rawCells = raw['cells'];
    let cells: readonly (readonly [number, number])[] | undefined;
    if (Array.isArray(rawCells)) {
      if (rawCells.length === 0 || rawCells.length > 4) {
        throw new PuzzleDataError('Неверный размер потопленного корабля');
      }
      cells = rawCells.map((cell) => {
        if (!Array.isArray(cell) || cell.length !== 2) {
          throw new PuzzleDataError('Неверные клетки корабля');
        }
        const [cx, cy] = [Number(cell[0]), Number(cell[1])];
        if (
          !Number.isInteger(cx) ||
          !Number.isInteger(cy) ||
          cx < 0 ||
          cy < 0 ||
          cx >= BOARD_SIZE ||
          cy >= BOARD_SIZE
        ) {
          throw new PuzzleDataError('Клетка корабля вне поля');
        }
        return [cx, cy] as const;
      });
      const xs = new Set(cells.map(([cx]) => cx));
      const ys = new Set(cells.map(([, cy]) => cy));
      if (xs.size > 1 && ys.size > 1) {
        throw new PuzzleDataError('Клетки корабля не образуют линию');
      }
    }
    return { x, y, outcome, ...(cells ? { cells } : {}) };
  });
}

/** Детерминированный ИИ: одинаковое состояние даёт одинаковый ответ. */
function stateRng(state: BattleshipState): Rng {
  const seed =
    (0x9e3779b9 ^
      Math.imul(state.enemyShots.length + 1, 2654435761) ^
      Math.imul(state.playerShots.length + 1, 40503)) >>>
    0;
  return createRng(seed);
}

function afterShot(
  state: BattleshipState,
  side: Side,
  shot: Shot,
  targetDestroyed: boolean,
): BattleshipState {
  const playerShots = side === 'player' ? [...state.playerShots, shot] : state.playerShots;
  const enemyShots = side === 'enemy' ? [...state.enemyShots, shot] : state.enemyShots;
  if (targetDestroyed) {
    return { ...state, playerShots, enemyShots, phase: 'finished', winner: side, turn: side };
  }
  const keepTurn = shot.outcome !== 'miss';
  return {
    ...state,
    playerShots,
    enemyShots,
    turn: keepTurn ? side : side === 'player' ? 'enemy' : 'player',
  };
}

export const battleshipEngine: PuzzleEngine<
  BattleshipDefinition,
  BattleshipState,
  BattleshipMove,
  BattleshipHint
> = {
  parseDefinition(value) {
    if (!isRecord(value)) throw new PuzzleDataError('Определение должно быть объектом');
    if (value['size'] !== BOARD_SIZE) throw new PuzzleDataError('Поддерживается поле 10×10');
    if (!isDifficulty(value['difficulty'])) throw new PuzzleDataError('Неизвестная сложность');
    return {
      size: BOARD_SIZE,
      enemyFleet: parseFleet(value['enemyFleet']),
      difficulty: value['difficulty'],
    };
  },

  createInitialState(definition) {
    return {
      phase: 'placing',
      difficulty: definition.difficulty,
      playerFleet: [],
      enemyFleet: definition.enemyFleet,
      playerShots: [],
      enemyShots: [],
      turn: 'player',
      winner: null,
    };
  },

  parseState(_definition, value) {
    if (!isRecord(value)) throw new PuzzleDataError('Состояние должно быть объектом');
    const phase = value['phase'];
    if (phase !== 'placing' && phase !== 'battle' && phase !== 'finished') {
      throw new PuzzleDataError('Неизвестная фаза партии');
    }
    const rawFleet = value['playerFleet'];
    const playerFleet =
      Array.isArray(rawFleet) && rawFleet.length > 0 ? parseFleet(rawFleet) : [];
    if (phase !== 'placing' && playerFleet.length === 0) {
      throw new PuzzleDataError('В партии нет расстановки игрока');
    }
    if (!isSide(value['turn'])) throw new PuzzleDataError('Неизвестная сторона хода');
    const winner = value['winner'];
    if (winner !== null && !isSide(winner)) throw new PuzzleDataError('Неизвестный победитель');
    if ((phase === 'finished') !== (winner !== null)) {
      throw new PuzzleDataError('Фаза партии не совпадает с победителем');
    }
    if (!isDifficulty(value['difficulty'])) throw new PuzzleDataError('Неизвестная сложность');
    return {
      phase,
      difficulty: value['difficulty'],
      playerFleet,
      enemyFleet: parseFleet(value['enemyFleet']),
      playerShots: parseShots(value['playerShots']),
      enemyShots: parseShots(value['enemyShots']),
      turn: value['turn'],
      winner,
    };
  },

  applyMove(state, move): MoveOutcome<BattleshipState> {
    if (move.type === 'place') {
      if (state.phase !== 'placing') return { ok: false, reason: 'Флот уже расставлен' };
      const problem = validateFleet(move.ships);
      if (problem) return { ok: false, reason: problem };
      return {
        ok: true,
        state: { ...state, playerFleet: move.ships, phase: 'battle', turn: 'player' },
      };
    }

    if (move.type === 'shot') {
      if (state.phase !== 'battle') return { ok: false, reason: 'Партия не идёт' };
      if (state.turn !== 'player') return { ok: false, reason: 'Сейчас ход соперника' };
      if (!inBoard(move.x, move.y)) return { ok: false, reason: 'Выстрел вне поля' };
      if (state.playerShots.some((shot) => shot.x === move.x && shot.y === move.y)) {
        return { ok: false, reason: 'В эту клетку уже стреляли' };
      }
      const result = resolveShot(state.enemyFleet, state.playerShots, move.x, move.y);
      const shot: Shot = {
        x: move.x,
        y: move.y,
        outcome: result.outcome,
        ...(result.cells.length > 0 ? { cells: result.cells } : {}),
      };
      const destroyed = isFleetDestroyed(state.enemyFleet, [...state.playerShots, shot]);
      return { ok: true, state: afterShot(state, 'player', shot, destroyed) };
    }

    if (move.type === 'enemy-shot') {
      if (state.phase !== 'battle') return { ok: false, reason: 'Партия не идёт' };
      if (state.turn !== 'enemy') return { ok: false, reason: 'Сейчас не ход соперника' };
      const cell = chooseAiShot(state.enemyShots, state.difficulty, stateRng(state));
      if (!cell) return { ok: false, reason: 'Не осталось клеток' };
      const [x, y] = cell;
      const result = resolveShot(state.playerFleet, state.enemyShots, x, y);
      const shot: Shot = {
        x,
        y,
        outcome: result.outcome,
        ...(result.cells.length > 0 ? { cells: result.cells } : {}),
      };
      const destroyed = isFleetDestroyed(state.playerFleet, [...state.enemyShots, shot]);
      return { ok: true, state: afterShot(state, 'enemy', shot, destroyed) };
    }

    return { ok: false, reason: 'Неизвестный ход' };
  },

  isSolved(state) {
    return state.winner === 'player';
  },

  outcome(state) {
    if (state.winner === 'player') return 'won';
    if (state.winner === 'enemy') return 'lost';
    return 'playing';
  },

  serializeState(state) {
    return state;
  },

  getHint(state) {
    if (state.phase !== 'battle' || state.turn !== 'player') return null;
    const cell = chooseAiShot(state.playerShots, 'hard', stateRng(state));
    return cell ? { x: cell[0], y: cell[1] } : null;
  },

  matchesDefinition(state, definition) {
    if (state.enemyFleet.length !== definition.enemyFleet.length) return false;
    return state.enemyFleet.every((ship, index) => {
      const other = definition.enemyFleet[index];
      return (
        other !== undefined &&
        ship.x === other.x &&
        ship.y === other.y &&
        ship.size === other.size &&
        ship.horizontal === other.horizontal
      );
    });
  },
};

/** Разбор состояния без определения: все нужные поля лежат в самом состоянии. */
export function parseBattleshipState(value: unknown): BattleshipState {
  return battleshipEngine.parseState(
    { size: BOARD_SIZE, difficulty: 'medium', enemyFleet: [] },
    value,
  );
}

export interface BattleshipGenerated {
  readonly definition: BattleshipDefinition;
  readonly seed: number;
}

export function generateBattleship(params: {
  readonly difficulty: Difficulty;
  readonly seed?: number;
}): BattleshipGenerated {
  const seed = params.seed ?? ((Math.random() * 0xffffffff) >>> 0);
  return {
    definition: {
      size: BOARD_SIZE,
      enemyFleet: randomFleet(createRng(seed)),
      difficulty: toBasicDifficulty(params.difficulty),
    },
    seed,
  };
}
