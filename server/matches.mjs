import { randomUUID } from 'node:crypto';
import {
  BOARD_SIZE,
  isFleetDestroyed,
  isShotValid,
  parseFleet,
  resolveShot,
  sunkShips,
} from './battleship.mjs';
import { HttpError } from './http.mjs';

export const NETWORK_GAME = 'battleship';

// Ожидание в очереди и расстановка не должны длиться вечно: иначе
// «призрак» из закрытой вкладки навсегда забирает соперника в мёртвый матч.
const QUEUE_TTL_MS = 60_000;
export const PLACING_TTL_MS = 5 * 60_000;

const SEATS = ['a', 'b'];

function otherSeat(seat) {
  return seat === 'a' ? 'b' : 'a';
}

export function seatOf(match, token) {
  if (match.aToken === token) return 'a';
  if (match.bToken === token) return 'b';
  return null;
}

function emptyState(a, b) {
  return {
    players: {
      a: { token: a.token, nick: a.nick },
      b: { token: b.token, nick: b.nick },
    },
    fleets: { a: null, b: null },
    shots: { a: [], b: [] },
    turn: null,
    winner: null,
    startedAt: null,
  };
}

function requireSeat(match, token) {
  const seat = seatOf(match, token);
  if (!seat) throw new HttpError(403, 'Вы не участник этого матча', 'not-a-player');
  return seat;
}

/** Состояние матча глазами одного игрока: чужой флот не раскрывается. */
export function matchView(match, token) {
  const seat = requireSeat(match, token);
  const opponent = otherSeat(seat);
  const state = match.state;
  const fleet = state.fleets[seat];
  const incoming = state.shots[opponent] ?? [];
  return {
    id: match.id,
    game: match.game,
    status: match.status,
    version: match.version,
    you: seat,
    youNick: state.players[seat].nick,
    opponentNick: state.players[opponent].nick,
    yourTurn: match.status === 'playing' && state.turn === seat,
    yourFleet: fleet,
    yourShots: state.shots[seat] ?? [],
    incomingShots: incoming,
    sunkYourShips: fleet ? sunkShips(fleet, incoming) : [],
    winner: state.winner,
    youWon: state.winner === seat,
    cancelled: state.cancelled === true,
  };
}

function expirePlacing(match) {
  if (match.status !== 'placing') return false;
  if (Date.now() - Number(match.updatedAt) < PLACING_TTL_MS) return false;
  match.status = 'finished';
  match.state.cancelled = true;
  match.state.turn = null;
  return true;
}

export function createMatchService(store) {
  const listeners = new Map();

  function notify(matchId) {
    const set = listeners.get(matchId);
    if (set) for (const listener of set) listener();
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
      if (expirePlacing(match)) store.updateMatch(match);
      return match;
    },

    enqueue(token, game = NETWORK_GAME) {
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
          status: 'placing',
          aToken: opponentToken,
          bToken: token,
          state: emptyState(opponent, profile),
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
      if (expirePlacing(match)) {
        store.updateMatch(match);
        return matchView(match, token);
      }
      return matchView(match, token);
    },

    /** Выход из матча: расстановка — отмена, идущая партия — поражение. */
    leave(matchId, token) {
      const match = service.get(matchId);
      const seat = requireSeat(match, token);
      if (match.status === 'finished') return { ok: true };
      if (match.status === 'placing') {
        store.deleteMatch(matchId);
        notify(matchId);
        return { ok: true };
      }
      match.status = 'finished';
      match.state.winner = otherSeat(seat);
      match.state.turn = null;
      store.updateMatch(match);
      notify(matchId);
      return { ok: true };
    },

    submitFleet(matchId, token, rawFleet) {
      const match = service.get(matchId);
      const seat = requireSeat(match, token);
      if (match.status !== 'placing') {
        throw new HttpError(409, 'Расстановка уже завершена', 'not-placing');
      }
      let fleet;
      try {
        fleet = parseFleet(rawFleet);
      } catch (error) {
        throw new HttpError(
          400,
          error instanceof Error ? error.message : 'Неверный флот',
          'bad-fleet',
        );
      }
      match.state.fleets[seat] = fleet;
      const bothReady = SEATS.every((side) => match.state.fleets[side]);
      if (bothReady) {
        match.status = 'playing';
        match.state.turn = Math.random() < 0.5 ? 'a' : 'b';
        match.state.startedAt = Date.now();
      }
      store.updateMatch(match);
      const updated = service.get(matchId);
      notify(matchId);
      return matchView(updated, token);
    },

    fire(matchId, token, x, y) {
      const match = service.get(matchId);
      const seat = requireSeat(match, token);
      if (match.status !== 'playing') {
        throw new HttpError(409, 'Матч ещё не идёт', 'not-playing');
      }
      if (match.state.turn !== seat) {
        throw new HttpError(409, 'Сейчас ход соперника', 'not-your-turn');
      }
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= BOARD_SIZE || y >= BOARD_SIZE) {
        throw new HttpError(400, 'Неверные координаты', 'bad-coordinates');
      }
      const opponent = otherSeat(seat);
      const shots = match.state.shots[seat];
      if (!isShotValid(shots, x, y)) {
        throw new HttpError(409, 'В эту клетку уже стреляли', 'already-shot');
      }
      const fleet = match.state.fleets[opponent];
      if (!fleet) throw new HttpError(409, 'Соперник не расставил флот', 'no-fleet');

      const result = resolveShot(fleet, shots, x, y);
      shots.push({ x, y, outcome: result.outcome, cells: result.cells });

      if (isFleetDestroyed(fleet, shots)) {
        match.status = 'finished';
        match.state.winner = seat;
        match.state.turn = null;
      } else if (result.outcome === 'miss') {
        match.state.turn = opponent;
      }

      store.updateMatch(match);
      const updated = service.get(matchId);
      notify(matchId);
      return matchView(updated, token);
    },
  };

  return service;
}
