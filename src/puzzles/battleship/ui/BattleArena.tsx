import type { Shot } from '../engine/types';
import { Board } from './Board';

interface BattleArenaProps {
  readonly label: string;
  readonly yourShots: readonly Shot[];
  readonly hint?: { readonly x: number; readonly y: number } | null;
  readonly onCell?: (x: number, y: number) => void;
  readonly disabled?: boolean;
}

/**
 * Поле соперника. Один и тот же вид в одиночной партии и в сетевом матче.
 * Остаток флотов показывает шапка боя, чтобы не сужать поле.
 */
export function BattleArena({
  label,
  yourShots,
  hint = null,
  onCell,
  disabled = false,
}: BattleArenaProps) {
  return (
    <Board
      label={label}
      shots={yourShots}
      hint={hint}
      onCell={onCell}
      disabled={disabled}
    />
  );
}
