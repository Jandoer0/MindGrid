import { randomUUID } from 'node:crypto';
import { HttpError } from './http.mjs';
import { battleshipGame } from './games/battleship.mjs';
import { isOnlineGame, requireGame } from './games/index.mjs';

export const NETWORK_GAME = 'battleship';
export const PLACING_TTL_MS = 5 * 60_000;

// Ожидание в очереди и расстановка не должны длиться вечно: иначе
// «призрак» из закрытой вкладки навсегда забирает соперника в мёртвый матч.
const QUEUE_TTL_MS = 60_000;

const SEATS = ['a', 'b'];

export function seatOf(match, token) {
  if (match.aToken === token) return 'a';
  if (match.bToken === token) return 'b';
  return null;
}

function requireSeat(match, token) {
  const seat = seatOf(match, token);
  if (!seat) throw new HttpError(403, 'Вы не участник этого матча', 'not-a-player');
  return seat;
}

/** Представление матча глазами игрока: формат зависит от игры. */
export function matchView(match, token) {
  const seat = requireSeat(match, token);
  return requireGame(match.game).view(match, seat);
}

/** Совместимость с прежним API морского боя. */
export const battleshipView = battleshipGame.view;

export function createMatchService(store) {
  const listeners = new Map();

  function notify(matchId) {
    const set = listeners.get(matchId);
    if (set) for (const listener of set) listener();
  }

  function rulesFor(match) {
    return requireGame(match.game);
  }

  function expire(match) {
    const rules = rulesFor(match);
    if (rules.expire(match, Date.now())) {
      store.updateMatch(match);
      return true;
    }
    return false;
  }

  const service = {
    subscribe(matchId, listener) {
      let set = listeners.get(matchId);
      if (!set) {
        set = new Set();
        listeners.set(matchId, set);
      }
      set.add(listener);
      return () => {
        set.delete(listener);
        if (set.size === 0) listeners.delete(matchId);
      };
    },

    get(matchId) {
      const match = store.getMatch(matchId);
      if (!match) throw new HttpError(404, 'Матч не найден', 'no-match');
      expire(match);
      return match;
    },

    enqueue(token, game = NETWORK_GAME) {
      if (!isOnlineGame(game)) throw new HttpError(400, 'Неизвестная игра', 'bad-game');
      const rules = requireGame(game);
      const profile = store.getProfile(token);
      if (!profile) throw new HttpError(404, 'Профиль не найден', 'no-profile');
      const now = Date.now();
      // Соперник и матч создаются в одной транзакции: иначе можно остаться
      // в очереди без матча или наоборот снять соперника в никуда.
      const match = store.transaction(() => {
        const opponentToken = store.enqueue(token, game, now, QUEUE_TTL_MS);
        if (!opponentToken) return null;
        const opponent = store.getProfile(opponentToken);
        if (!opponent) {
          throw new HttpError(409, 'Соперник вышел из очереди', 'queue-stale');
        }
        return store.createMatch({
          id: randomUUID(),
          game,
          status: rules.startStatus,
          aToken: opponentToken,
          bToken: token,
          state: rules.createState(opponent, profile),
          now,
        });
      });
      if (!match) return { status: 'waiting' };
      notify(match.id);
      return { status: 'matched', matchId: match.id };
    },

    dequeue(token, game = NETWORK_GAME) {
      store.dequeue(token, game);
      return { status: 'idle' };
    },

    active(token, game = NETWORK_GAME) {
      const match = store.activeMatch(game, token);
      if (!match) return null;
      expire(match);
      return matchView(store.getMatch(match.id) ?? match, token);
    },

    /** Выход из матча: правила игры решают, отмена это или поражение. */
    leave(matchId, token) {
      const match = service.get(matchId);
      const seat = requireSeat(match, token);
      if (match.status === 'finished') return { ok: true };
      const { deleteMatch } = rulesFor(match).leave(match, seat);
      if (deleteMatch) {
        store.deleteMatch(matchId);
        notify(matchId);
        return { ok: true };
      }
      store.updateMatch(match);
      notify(matchId);
      return { ok: true };
    },

    /** Действие игры в матче: fleet/shot у морского боя, move/draw у шахмат. */
    action(matchId, token, type, payload) {
      const match = service.get(matchId);
      const seat = requireSeat(match, token);
      const rules = rulesFor(match);
      const handler = rules.actions[type];
      if (!handler) {
        throw new HttpError(400, `Игра ${match.game} не поддерживает действие ${type}`, 'bad-action');
      }
      handler(match, seat, payload);
      store.updateMatch(match);
      const updated = service.get(matchId);
      notify(matchId);
      return matchView(updated, token);
    },

    submitFleet(matchId, token, fleet) {
      return service.action(matchId, token, 'fleet', { fleet });
    },

    fire(matchId, token, x, y) {
      return service.action(matchId, token, 'shot', { x, y });
    },
  };

  return service;
}

export { SEATS };
