import type { Chess } from 'chess.js';
import type { ChessColor } from '../engine/types';

const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const INITIAL_COUNTS: Record<string, number> = {
  wp: 8, wr: 2, wn: 2, wb: 2, wq: 1, wk: 1,
  bp: 8, br: 2, bn: 2, bb: 2, bq: 1, bk: 1,
};

/** Материальный перевес: положительный — у белых, отрицательный — у чёрных. */
export function materialBalance(position: Chess): number {
  let balance = 0;
  for (const row of position.board()) {
    for (const cell of row) {
      if (!cell) continue;
      const value = VALUES[cell.type] ?? 0;
      balance += cell.color === 'w' ? value : -value;
    }
  }
  return balance;
}

/** Доля белых на шкале преимущества: 0 — полный перевес чёрных, 1 — белых. */
export function whiteShare(balance: number, limit = 10): number {
  const clamped = Math.max(-limit, Math.min(limit, balance));
  return 0.5 + clamped / (2 * limit);
}

/** Доля игрока на шкале: 0 — всё у соперника, 1 — всё у игрока. */
export function playerShare(balance: number, color: ChessColor, limit = 10): number {
  const own = color === 'w' ? balance : -balance;
  return whiteShare(own, limit);
}

/** Фигуры указанного цвета, которых уже нет на доске (их срубили). */
export function capturedOf(position: Chess, color: ChessColor): string[] {
  const current: Record<string, number> = {};
  for (const row of position.board()) {
    for (const cell of row) {
      if (!cell) continue;
      const key = `${cell.color}${cell.type}`;
      current[key] = (current[key] ?? 0) + 1;
    }
  }
  const captured: string[] = [];
  for (const [key, initial] of Object.entries(INITIAL_COUNTS)) {
    if (key[0] !== color) continue;
    const missing = initial - (current[key] ?? 0);
    for (let index = 0; index < Math.max(0, missing); index += 1) {
      captured.push(`${color}${key[1]}`);
    }
  }
  return captured;
}
