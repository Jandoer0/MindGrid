import { Chess } from 'chess.js';
import { HttpError } from './http.mjs';
import { DIFFICULTIES } from './engines/levels.mjs';

export const CHESS_DIFFICULTIES = DIFFICULTIES;

function replay(moves) {
  const game = new Chess();
  for (const uci of moves) {
    try {
      game.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci.slice(4, 5) : undefined,
      });
    } catch {
      throw new HttpError(400, `Нелегальный ход в партии: ${uci}`, 'bad-moves');
    }
  }
  return game;
}

function parseMoves(value) {
  if (!Array.isArray(value) || value.length > 600) {
    throw new HttpError(400, 'Ходы партии должны быть списком', 'bad-moves');
  }
  for (const uci of value) {
    if (typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
      throw new HttpError(400, 'Неверная запись хода', 'bad-moves');
    }
  }
  return value;
}

/**
 * Ход компьютера: сервер сам проверяет позицию и очередь хода,
 * поэтому клиент не может подсунуть выгодную ему расстановку.
 */
export function createChessService({ engine }) {
  return {
    async move({ moves: rawMoves, playerColor, difficulty }) {
      if (playerColor !== 'w' && playerColor !== 'b') {
        throw new HttpError(400, 'Неизвестный цвет игрока', 'bad-color');
      }
      if (!CHESS_DIFFICULTIES.includes(difficulty)) {
        throw new HttpError(400, 'Неизвестная сложность', 'bad-difficulty');
      }
      const moves = parseMoves(rawMoves);
      const game = replay(moves);
      if (game.isGameOver()) {
        throw new HttpError(409, 'Партия уже закончена', 'game-over');
      }
      const engineColor = playerColor === 'w' ? 'b' : 'w';
      if (game.turn() !== engineColor) {
        throw new HttpError(409, 'Сейчас не ход компьютера', 'not-engine-turn');
      }

      let result;
      try {
        result = await engine.request({ moves, difficulty });
      } catch (error) {
        if (error?.code === 'engine-busy') {
          throw new HttpError(429, 'Компьютер занят, попробуйте ещё раз', 'engine-busy');
        }
        throw new HttpError(503, 'Шахматный движок недоступен', 'engine-unavailable');
      }

      const uci = result.move;
      const candidate = new Chess(game.fen());
      let applied;
      try {
        applied = candidate.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length > 4 ? uci.slice(4, 5) : undefined,
        });
      } catch {
        throw new HttpError(502, 'Движок вернул нелегальный ход', 'engine-bad-move');
      }
      return {
        uci: `${applied.from}${applied.to}${applied.promotion ?? ''}`,
        from: applied.from,
        to: applied.to,
        promotion: applied.promotion ?? null,
        engine: engine.name,
        elapsedMs: result.elapsedMs,
      };
    },

    status() {
      return engine.status();
    },
  };
}
