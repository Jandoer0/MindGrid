interface BattleScoreProps {
  readonly enemy: number;
  readonly own: number;
}

/** Счёт остатка флотов: красное число — корабли противника, зелёное — свои. */
export function BattleScore({ enemy, own }: BattleScoreProps) {
  return (
    <p
      className="bs-score"
      aria-label={`Осталось кораблей: у противника ${enemy}, у вас ${own}`}
    >
      <span className="bs-score-side bs-score-side--enemy" aria-hidden="true">
        {enemy}
      </span>
      <span className="bs-score-sep" aria-hidden="true">
        :
      </span>
      <span className="bs-score-side bs-score-side--own" aria-hidden="true">
        {own}
      </span>
    </p>
  );
}
