import { BOARD_SIZE, excludedCells, key, shipCells, type ShipShape } from '../engine/rules';
import type { Shot } from '../engine/types';

const COLUMNS = 'АБВГДЕЖЗИК';

interface BoardProps {
  readonly label: string;
  /** Корабли, которые нужно показать на этом поле. */
  readonly ships?: readonly ShipShape[];
  readonly shots: readonly Shot[];
  readonly showShips?: boolean;
  readonly hint?: { readonly x: number; readonly y: number } | null;
  readonly onCell?: (x: number, y: number) => void;
  readonly disabled?: boolean;
  readonly variant?: 'own' | 'enemy';
}

export function cellLabel(x: number, y: number): string {
  return `${COLUMNS[x] ?? '?'}${y + 1}`;
}

export function Board({
  label,
  ships = [],
  shots,
  showShips = false,
  hint = null,
  onCell,
  disabled = false,
  variant = 'enemy',
}: BoardProps) {
  const shipCellSet = new Set<string>();
  if (showShips) {
    for (const ship of ships) for (const [x, y] of shipCells(ship)) shipCellSet.add(key(x, y));
  }
  const shotMap = new Map(shots.map((shot) => [key(shot.x, shot.y), shot]));
  const sunkSet = new Set<string>();
  for (const shot of shots) {
    if (shot.cells) for (const [x, y] of shot.cells) sunkSet.add(key(x, y));
  }
  // Вокруг потопленных кораблей кораблей быть не может — показываем это визуально.
  // На своём поле корабли и так видны, кайма там только мешает.
  const excludedSet =
    variant === 'enemy'
      ? new Set(excludedCells(shots).map(([x, y]) => key(x, y)))
      : new Set<string>();

  const cells = [];
  for (let y = 0; y < BOARD_SIZE; y += 1) {
    for (let x = 0; x < BOARD_SIZE; x += 1) {
      const cellKey = key(x, y);
      const shot = shotMap.get(cellKey);
      const classes = ['bs-cell'];
      if (variant === 'own') classes.push('bs-cell--own');
      if (shipCellSet.has(cellKey)) classes.push('bs-cell--ship');
      if (shot) classes.push(`bs-cell--${shot.outcome}`);
      if (sunkSet.has(cellKey)) classes.push('bs-cell--sunk');
      if (excludedSet.has(cellKey) && !shot) classes.push('bs-cell--excluded');
      if (hint && hint.x === x && hint.y === y) classes.push('bs-cell--hint');

      const mark =
        shot?.outcome === 'miss' ? '·' : shot ? '×' : null;
      const stateLabel = shot
        ? shot.outcome === 'miss'
          ? 'мимо'
          : shot.outcome === 'hit'
            ? 'попадание'
            : 'корабль потоплен'
        : shipCellSet.has(cellKey)
          ? 'корабль'
          : 'пусто';
      const accessible = `${cellLabel(x, y)}, ${stateLabel}`;

      if (onCell) {
        cells.push(
          <button
            key={cellKey}
            type="button"
            className={classes.join(' ')}
            aria-label={accessible}
            disabled={disabled}
            onClick={() => onCell(x, y)}
          >
            {mark ? (
              <span className="bs-mark" aria-hidden="true">
                {mark}
              </span>
            ) : null}
          </button>,
        );
      } else {
        cells.push(
          <div key={cellKey} className={classes.join(' ')} aria-label={accessible} role="gridcell">
            {mark ? (
              <span className="bs-mark" aria-hidden="true">
                {mark}
              </span>
            ) : null}
          </div>,
        );
      }
    }
  }

  return (
    <div className={`bs-board bs-board--${variant}`} role="grid" aria-label={label}>
      {showShips && ships.length > 0 ? (
        <div className="bs-ships" aria-hidden="true">
          {ships.map((ship) => (
            <span
              key={'id' in ship && typeof ship.id === 'string' ? ship.id : `${ship.x}:${ship.y}`}
              className="bs-ship"
              style={{
                left: `${ship.x * 10}%`,
                top: `${ship.y * 10}%`,
                width: `${(ship.horizontal ? ship.size : 1) * 10}%`,
                height: `${(ship.horizontal ? 1 : ship.size) * 10}%`,
              }}
            />
          ))}
        </div>
      ) : null}
      {cells}
    </div>
  );
}
