import type { Ship, Shot } from '../engine/types';
import { Board } from './Board';

// Превью — своё поле с кораблями и следами боя: читается как морской бой,
// а не как набор квадратов.
const SHIPS: readonly Ship[] = [
  { id: 'p1', x: 0, y: 0, size: 4, horizontal: true },
  { id: 'p2', x: 6, y: 0, size: 3, horizontal: false },
  { id: 'p3', x: 1, y: 3, size: 3, horizontal: true },
  { id: 'p4', x: 6, y: 5, size: 2, horizontal: true },
  { id: 'p5', x: 0, y: 8, size: 1, horizontal: true },
  { id: 'p6', x: 3, y: 8, size: 1, horizontal: true },
  { id: 'p7', x: 8, y: 8, size: 1, horizontal: true },
];

const SHOTS: readonly Shot[] = [
  { x: 6, y: 1, outcome: 'hit' },
  { x: 7, y: 1, outcome: 'hit' },
  { x: 6, y: 2, outcome: 'sunk', cells: [[6, 1], [6, 2]] },
  { x: 0, y: 5, outcome: 'miss' },
  { x: 4, y: 5, outcome: 'miss' },
  { x: 8, y: 6, outcome: 'miss' },
];

export function BattleshipPreview() {
  return (
    <div className="game-preview bs-preview" aria-hidden="true">
      <Board label="Превью морского боя" ships={SHIPS} shots={SHOTS} showShips variant="own" />
    </div>
  );
}
