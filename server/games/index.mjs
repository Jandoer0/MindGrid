import { battleshipGame } from './battleship.mjs';
import { chessGame } from './chess.mjs';

/** Игры, доступные в сетевых матчах. Добавление игры — своя запись в этом реестре. */
export const onlineGames = new Map([
  [battleshipGame.game, battleshipGame],
  [chessGame.game, chessGame],
]);

export function requireGame(game) {
  const rules = onlineGames.get(game);
  if (!rules) throw new Error(`Неизвестная сетевая игра: ${game}`);
  return rules;
}

export function isOnlineGame(game) {
  return onlineGames.has(game);
}
