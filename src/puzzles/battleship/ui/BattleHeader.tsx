import { remainingSizes } from '../engine/rules';
import type { Shot } from '../engine/types';
import { BattleScore } from './BattleScore';
import { FleetRemainder } from './FleetRemainder';

interface BattleHeaderProps {
  readonly yourShots: readonly Shot[];
  readonly incomingShots: readonly Shot[];
}

/**
 * Шапка боя: счёт в центре, остатки флотов по бокам. Строка живёт над полем,
 * поэтому поле пользуется всей шириной экрана телефона.
 */
export function BattleHeader({ yourShots, incomingShots }: BattleHeaderProps) {
  const enemyLeft = remainingSizes(yourShots);
  const ownLeft = remainingSizes(incomingShots);
  return (
    <div className="bs-score-row">
      <FleetRemainder side="enemy" sizes={enemyLeft} />
      <BattleScore enemy={enemyLeft.length} own={ownLeft.length} />
      <FleetRemainder side="own" sizes={ownLeft} />
    </div>
  );
}
