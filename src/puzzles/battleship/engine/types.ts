import type { BasicDifficulty } from '../../../core/difficulty';

export type ShotOutcome = 'miss' | 'hit' | 'sunk';

export interface Ship {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly horizontal: boolean;
}

export interface Shot {
  readonly x: number;
  readonly y: number;
  readonly outcome: ShotOutcome;
  /** Клетки потопленного корабля, чтобы нарисовать контур. */
  readonly cells?: readonly (readonly [number, number])[];
}

export type Side = 'player' | 'enemy';

export interface BattleshipState {
  readonly phase: 'placing' | 'battle' | 'finished';
  readonly difficulty: BasicDifficulty;
  readonly playerFleet: readonly Ship[];
  readonly enemyFleet: readonly Ship[];
  /** Выстрелы игрока по полю соперника. */
  readonly playerShots: readonly Shot[];
  /** Выстрелы соперника по полю игрока. */
  readonly enemyShots: readonly Shot[];
  readonly turn: Side;
  readonly winner: Side | null;
}

export interface BattleshipDefinition {
  readonly size: number;
  readonly enemyFleet: readonly Ship[];
  readonly difficulty: BasicDifficulty;
}

export type BattleshipMove =
  | { readonly type: 'place'; readonly ships: readonly Ship[] }
  | { readonly type: 'shot'; readonly x: number; readonly y: number }
  | { readonly type: 'enemy-shot' };

export interface BattleshipHint {
  readonly x: number;
  readonly y: number;
}
