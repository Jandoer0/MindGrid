import { remainingSizes } from '../engine/rules';
import type { Shot } from '../engine/types';
import { Board } from './Board';
import { FleetRemainder } from './FleetRemainder';

interface BattleArenaProps {
  readonly label: string;
  readonly yourShots: readonly Shot[];
  readonly incomingShots: readonly Shot[];
  readonly hint?: { readonly x: number; readonly y: number } | null;
  readonly onCell?: (x: number, y: number) => void;
  readonly disabled?: boolean;
}

/**
 * Поле соперника в обрамлении остатков флотов. Один и тот же вид
 * в одиночной партии и в сетевом матче.
 */
export function BattleArena({
  label,
  yourShots,
  incomingShots,
  hint = null,
  onCell,
  disabled = false,
}: BattleArenaProps) {
  // Остаток флота — единственный источник чисел для колонок.
  const enemyLeft = remainingSizes(yourShots);
  const ownLeft = remainingSizes(incomingShots);
  return (
    <div className="bs-arena">
      <FleetRemainder side="enemy" sizes={enemyLeft} />
      <Board
        label={label}
        shots={yourShots}
        hint={hint}
        onCell={onCell}
        disabled={disabled}
      />
      <FleetRemainder side="own" sizes={ownLeft} />
    </div>
  );
}

export function remainingEnemyShips(yourShots: readonly Shot[]): number {
  return remainingSizes(yourShots).length;
}

export function remainingOwnShips(incomingShots: readonly Shot[]): number {
  return remainingSizes(incomingShots).length;
}
