import type { ReactNode } from 'react';
import { remainingSizes } from '../engine/rules';
import type { Shot } from '../engine/types';
import { BattleScore } from './BattleScore';
import { FleetRemainder } from './FleetRemainder';

interface BattleHeaderProps {
  readonly yourShots: readonly Shot[];
  readonly incomingShots: readonly Shot[];
  /** Статус хода (в сетевом матче — ещё и кнопка выхода). */
  readonly children: ReactNode;
}

/**
 * Шапка боя: остатки флотов и счёт — отдельной строкой над статусом, чтобы
 * смена текста статуса не перестраивала ряд и не двигала поле.
 */
export function BattleHeader({ yourShots, incomingShots, children }: BattleHeaderProps) {
  const enemyLeft = remainingSizes(yourShots);
  const ownLeft = remainingSizes(incomingShots);
  return (
    <div className="bs-top">
      <div className="bs-fleet-row">
        <FleetRemainder side="enemy" sizes={enemyLeft} />
        <BattleScore enemy={enemyLeft.length} own={ownLeft.length} />
        <FleetRemainder side="own" sizes={ownLeft} />
      </div>
      <div className="bs-status-row">
        <div className="bs-status-slot">{children}</div>
      </div>
    </div>
  );
}
