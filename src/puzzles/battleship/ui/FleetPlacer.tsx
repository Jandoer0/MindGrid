import { useState } from 'react';
import { SHIP_SIZES, fleetConflict, randomFleet, shipCells } from '../engine/rules';
import { createRng } from '../engine/rules';
import type { Ship } from '../engine/types';
import { Board, cellLabel } from './Board';
import { playError, playPlace, playRemove } from '../../../app/sound';

interface FleetPlacerProps {
  readonly label: string;
  readonly busy?: boolean;
  readonly onReady: (ships: readonly Ship[]) => void;
}

function makeShip(index: number, x: number, y: number, horizontal: boolean): Ship {
  return {
    id: `ship-${index}`,
    x,
    y,
    size: SHIP_SIZES[index] ?? 1,
    horizontal,
  };
}

export function FleetPlacer({ label, busy = false, onReady }: FleetPlacerProps) {
  const [ships, setShips] = useState<readonly Ship[]>([]);
  const [selected, setSelected] = useState(0);
  const [horizontal, setHorizontal] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const placedIds = new Set(ships.map((ship) => ship.id));
  const place = (x: number, y: number) => {
    setError(null);
    const hit = ships.find((ship) => shipCells(ship).some(([cx, cy]) => cx === x && cy === y));
    if (hit) {
      playRemove();
      setShips(ships.filter((ship) => ship.id !== hit.id));
      const index = Number(hit.id.replace('ship-', ''));
      if (Number.isInteger(index)) setSelected(index);
      return;
    }
    const index = placedIds.has(`ship-${selected}`)
      ? SHIP_SIZES.findIndex((_, candidate) => !placedIds.has(`ship-${candidate}`))
      : selected;
    if (index < 0) {
      playError();
      setError('Все корабли уже расставлены');
      return;
    }
    const candidate = makeShip(index, x, y, horizontal);
    const conflict = fleetConflict([...ships, candidate]);
    if (conflict) {
      playError();
      setError(conflict);
      return;
    }
    const next = [...ships, candidate];
    playPlace();
    setShips(next);
    const nextIndex = SHIP_SIZES.findIndex((_, candidateIndex) => !next.some((ship) => ship.id === `ship-${candidateIndex}`));
    if (nextIndex >= 0) setSelected(nextIndex);
  };

  const randomize = () => {
    setError(null);
    setShips(randomFleet(createRng((Math.random() * 0xffffffff) >>> 0)));
    playPlace();
  };

  return (
    <div className="bs-placer">
      <p className="bs-placer-hint">
        Выберите корабль и клетку. Повторное касание корабля убирает его с поля.
        {label ? ` ${label}` : ''}
      </p>

      <div className="bs-fleet" role="group" aria-label="Корабли для расстановки">
        {SHIP_SIZES.map((size, index) => {
          const id = `ship-${index}`;
          const isPlaced = placedIds.has(id);
          return (
            <button
              key={id}
              type="button"
              className={`bs-fleet-ship${selected === index ? ' is-selected' : ''}${isPlaced ? ' is-placed' : ''}`}
              aria-pressed={selected === index}
              aria-label={`Корабль на ${size} ${size === 1 ? 'клетку' : 'клетки'}${isPlaced ? ', поставлен' : ''}`}
              onClick={() => {
                if (isPlaced) {
                  const ship = ships.find((item) => item.id === id);
                  if (ship) {
                    setShips(ships.filter((item) => item.id !== id));
                    setHorizontal(ship.horizontal);
                  }
                }
                setSelected(index);
                setError(null);
              }}
            >
              {Array.from({ length: size }, (_, cellIndex) => (
                <span key={cellIndex} className="bs-fleet-cell" />
              ))}
            </button>
          );
        })}
      </div>

      <div className="bs-placer-actions">
        <button
          type="button"
          className="button button--small button--ghost"
          onClick={() => setHorizontal((value) => !value)}
        >
          {horizontal ? 'Повернуть вертикально' : 'Повернуть горизонтально'}
        </button>
        <button type="button" className="button button--small button--ghost" onClick={randomize}>
          Расставить случайно
        </button>
        <button
          type="button"
          className="button button--small button--ghost"
          onClick={() => {
            setShips([]);
            setSelected(0);
            setError(null);
          }}
        >
          Очистить
        </button>
      </div>

      <Board
        label="Ваше поле: расстановка"
        ships={ships}
        shots={[]}
        showShips
        variant="own"
        onCell={place}
        disabled={busy}
      />

      <p className="bs-placer-status" role="status">
        {error ?? `Расставлено ${ships.length} из ${SHIP_SIZES.length}`}
      </p>

      <button
        type="button"
        className="button button--primary bs-placer-ready"
        disabled={ships.length !== SHIP_SIZES.length || busy}
        onClick={() => onReady(ships)}
      >
        {busy ? 'Ждём соперника…' : 'В бой'}
      </button>
      <p className="field-hint">
        Поле {cellLabel(0, 0)}–{cellLabel(9, 9)}. Корабли не должны касаться друг друга.
      </p>
    </div>
  );
}
