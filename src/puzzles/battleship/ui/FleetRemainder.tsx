interface FleetRemainderProps {
  readonly side: 'own' | 'enemy';
  /** Размеры ещё не потопленных кораблей, по убыванию. */
  readonly sizes: readonly number[];
}

/** Горизонтальная полоса остатка флота рядом со счётом: значки как в окне расстановки, но без выбора. */
export function FleetRemainder({ side, sizes }: FleetRemainderProps) {
  const title = side === 'own' ? 'Ваш флот' : 'Флот противника';
  return (
    <div
      className={`bs-remainder bs-remainder--${side}`}
      role="img"
      aria-label={`${title}: осталось кораблей ${sizes.length}`}
    >
      {sizes.map((size, index) => (
        <span key={`${size}-${index}`} className="bs-remainder-ship" aria-hidden="true">
          {Array.from({ length: size }, (_, cellIndex) => (
            <span key={cellIndex} className="bs-remainder-cell" />
          ))}
        </span>
      ))}
    </div>
  );
}
