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
 * Шапка боя: узкое табло счёта отдельной строкой, остатки флотов — вровень
 * со статусом у самого поля, чтобы корабли не «висели» и не сужали доску.
 */
export function BattleHeader({ yourShots, incomingShots, children }: BattleHeaderProps) {
  const enemyLeft = remainingSizes(yourShots);
  const ownLeft = remainingSizes(incomingShots);
  return (
    <div className="bs-top">
      <div className="bs-score-row">
        <BattleScore enemy={enemyLeft.length} own={ownLeft.length} />
      </div>
      <div className="bs-status-row">
        <FleetRemainder side="enemy" sizes={enemyLeft} />
        <div className="bs-status-slot">{children}</div>
        <FleetRemainder side="own" sizes={ownLeft} />
      </div>
    </div>
  );
}
