import type { ComponentType, ReactNode } from 'react';

export type Difficulty = 'easy' | 'medium' | 'hard' | 'advanced' | 'expert';

export interface PuzzleTools {
  readonly hint?: boolean;
  readonly undo?: boolean;
  readonly redo?: boolean;
  readonly reset?: boolean;
}

export interface PuzzleMeta {
  readonly puzzleType: string;
  readonly formatVersion: number;
  readonly title: string;
  readonly description: string;
  readonly difficulties: readonly Difficulty[];
  /** Названия уровней конкретной игры; без них используются общие подписи. */
  readonly difficultyLabels?: Partial<Record<Difficulty, string>>;
  readonly rules?: readonly string[];
  /** Какие кнопки общей панели нужны игре. По умолчанию — все. */
  readonly tools?: PuzzleTools;
  /** Подсказка под полем; null убирает строку. */
  readonly hintLine?: string | null;
  readonly winTitle?: string;
  readonly winSubtitle?: string;
  /** Тексты карточки проигранной партии (если игра может проиграть). */
  readonly lossTitle?: string;
  readonly lossSubtitle?: string;
  /** Тексты карточки ничьей (если игра может сыграть вничью). */
  readonly drawTitle?: string;
  readonly drawSubtitle?: string;
  /** Короткая подпись под названием в каталоге. */
  readonly tagline?: string;
  /** Есть сетевая игра с другими пользователями. */
  readonly online?: boolean;
  /** Перед стартом игрок выбирает цвет фигур (`options.color`). */
  readonly colorChoice?: boolean;
  /** Игра занимает всю высоту экрана (поле + своя панель). */
  readonly fillHeight?: boolean;
  /** Окно итога рисует сама игра, по центру своего поля (см. `GameViewProps.overlay`). */
  readonly overlayInBoard?: boolean;
}

/**
 * Исход партии. `lost` — терминальное состояние: партия завершена поражением,
 * `draw` — завершена вничью.
 */
export type PuzzleOutcome = 'playing' | 'won' | 'lost' | 'draw';

/**
 * Результат хода. Отказ — штатная ситуация (некорректное выделение),
 * поэтому причина возвращается данными, а не исключением.
 */
export type MoveOutcome<State> =
  | { readonly ok: true; readonly state: State }
  | { readonly ok: false; readonly reason: string };

/**
 * Контракт движка головоломки. Движок не знает о React, DOM и хранилище.
 * Данные на границе (definition, сериализованное состояние) приходят как
 * unknown и проверяются самим движком.
 */
export interface PuzzleEngine<Definition, State, Move, Hint> {
  /** Проверяет и нормализует определение; бросает ошибку при неверных данных. */
  parseDefinition(value: unknown): Definition;

  createInitialState(definition: Definition): State;

  /** Проверяет и нормализует сериализованное состояние. */
  parseState(definition: Definition, value: unknown): State;

  applyMove(state: State, move: Move): MoveOutcome<State>;

  isSolved(state: State): boolean;

  /** Исход партии; `lost` нужен играм с поражением, например морскому бою. */
  outcome(state: State): PuzzleOutcome;

  serializeState(state: State): unknown;

  /** Следующий корректный ход или null, если подсказывать нечего. */
  getHint(state: State): Hint | null;

  /** Проверяет, что сериализованное состояние относится к определению. */
  matchesDefinition(state: State, definition: Definition): boolean;
}

export interface GameViewProps {
  readonly definition: unknown;
  readonly state: unknown;
  readonly hint: unknown | null;
  readonly disabled: boolean;
  readonly onMove: (move: unknown) => void;
  readonly onInvalidMove?: (message: string) => void;
  /** Новая партия того же типа и сложности; нужна играм с собственным финалом. */
  readonly onNewGame?: () => void;
  /** Запрос подсказки, если игра рисует кнопку сама. */
  readonly onHint?: () => void;
  /**
   * Окно итога партии. Передаётся играм с `meta.overlayInBoard`: модуль сам ставит его
   * по центру своего поля. Остальные игры получают `undefined`, и окно рисует оболочка.
   */
  readonly overlay?: ReactNode;
}

/**
 * Реестр работает с разнородными движками через unknown-границу,
 * сохраняя строгую типизацию внутри модулей.
 */
export interface PuzzleRuntime {
  readonly meta: PuzzleMeta;
  parseDefinition(value: unknown): unknown;
  createInitialState(definition: unknown): unknown;
  parseState(definition: unknown, value: unknown): unknown;
  applyMove(state: unknown, move: unknown): MoveOutcome<unknown>;
  isSolved(state: unknown): boolean;
  outcome(state: unknown): PuzzleOutcome;
  serializeState(state: unknown): unknown;
  getHint(state: unknown): unknown | null;
  matchesDefinition(state: unknown, definition: unknown): boolean;
  generate(params: GenerateParams): unknown;
  /** Очки за партию; без переопределения используется общее правило. */
  score?(state: unknown, elapsedMs: number): number;
  readonly GameView: ComponentType<GameViewProps>;
  readonly Preview?: ComponentType;
}

export interface GenerateParams {
  readonly difficulty: Difficulty;
  readonly seed?: number;
  /** Настройки модуля перед партией (например, цвет фигур в шахматах). */
  readonly options?: Readonly<Record<string, string>>;
}

export class PuzzleDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PuzzleDataError';
  }
}

/** Поиск подсказки не уложился в лимит времени. Это не тупик. */
export class PuzzleHintTimeoutError extends Error {
  constructor(message = 'Поиск подсказки занял слишком много времени') {
    super(message);
    this.name = 'PuzzleHintTimeoutError';
  }
}
