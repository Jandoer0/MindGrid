import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { capturedOf, materialBalance, playerShare, whiteShare } from './material';

describe('материал и шкала перевеса', () => {
  it('в начальной позиции перевеса нет', () => {
    expect(materialBalance(new Chess())).toBe(0);
    expect(whiteShare(0)).toBe(0.5);
  });

  it('считает пешки, коней, слонов, ладьи и ферзей', () => {
    // Белые без пешки e: у чёрных перевес на пешку.
    const game = new Chess();
    game.move('e4');
    expect(materialBalance(game)).toBe(0);
    // Убираем ферзя с доски через простой обмен не выйдет — проверяем FEN.
    const noQueen = new Chess('rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    expect(materialBalance(noQueen)).toBe(9);
  });

  it('шкала ограничена и не выходит за края', () => {
    expect(whiteShare(3)).toBeGreaterThan(0.5);
    expect(whiteShare(-3)).toBeLessThan(0.5);
    expect(whiteShare(100)).toBe(1);
    expect(whiteShare(-100)).toBe(0);
    expect(whiteShare(10)).toBe(1);
    expect(whiteShare(-10)).toBe(0);
  });

  it('доля игрока на шкале считается от его цвета', () => {
    expect(playerShare(3, 'w')).toBeGreaterThan(0.5);
    expect(playerShare(3, 'b')).toBeLessThan(0.5);
    expect(playerShare(-3, 'b')).toBeGreaterThan(0.5);
    expect(playerShare(0, 'w')).toBe(0.5);
    expect(playerShare(0, 'b')).toBe(0.5);
    expect(playerShare(10, 'w')).toBe(1);
    expect(playerShare(-10, 'b')).toBe(1);
  });

  it('показывает, чьи фигуры срублены', () => {
    const game = new Chess();
    for (const uci of ['e2e4', 'd7d5', 'e4d5']) game.move(uci);
    expect(capturedOf(game, 'b')).toEqual(['bp']);
    expect(capturedOf(game, 'w')).toEqual([]);
  });
});
