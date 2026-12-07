import {
  BOARD_SIZE,
  isFleetDestroyed,
  isShotValid,
  parseFleet,
  resolveShot,
  sunkShips,
} from '../battleship.mjs';
import { HttpError } from '../http.mjs';

/** Расстановка не должна длиться вечно: «призрак» из закрытой вкладки не держит матч. */
export const PLACING_TTL_MS = 5 * 60_000;

export function otherSeat(seat) {
  return seat === 'a' ? 'b' : 'a';
}

export function createState(a, b) {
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

/** Состояние матча глазами одного игрока: чужой флот не раскрывается. */
export function view(match, seat) {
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

/** Просроченная расстановка отменяет матч, чтобы не блокировать поиск. */
export function expire(match, now) {
  if (match.status !== 'placing') return false;
  if (now - Number(match.updatedAt) < PLACING_TTL_MS) return false;
  match.status = 'finished';
  match.state.cancelled = true;
  match.state.turn = null;
  return true;
}

function submitFleet(match, seat, payload) {
  if (match.status !== 'placing') {
    throw new HttpError(409, 'Расстановка уже завершена', 'not-placing');
  }
  let fleet;
  try {
    fleet = parseFleet(payload?.fleet);
  } catch (error) {
    throw new HttpError(400, error instanceof Error ? error.message : 'Неверный флот', 'bad-fleet');
  }
  match.state.fleets[seat] = fleet;
  const bothReady = ['a', 'b'].every((side) => match.state.fleets[side]);
  if (bothReady) {
    match.status = 'playing';
    match.state.turn = Math.random() < 0.5 ? 'a' : 'b';
    match.state.startedAt = Date.now();
  }
}

function fire(match, seat, payload) {
  if (match.status !== 'playing') throw new HttpError(409, 'Матч ещё не идёт', 'not-playing');
  if (match.state.turn !== seat) {
    throw new HttpError(409, 'Сейчас ход соперника', 'not-your-turn');
  }
  const x = payload?.x;
  const y = payload?.y;
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= BOARD_SIZE ||
    y >= BOARD_SIZE
  ) {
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
}

export const battleshipGame = {
  game: 'battleship',
  createState,
  view,
  expire,
  startStatus: 'placing',
  actions: {
    fleet: submitFleet,
    shot: fire,
  },
  /** Выход из идущей партии — поражение; из расстановки — удаление матча. */
  leave(match, seat) {
    if (match.status === 'placing') return { deleteMatch: true };
    match.status = 'finished';
    match.state.winner = otherSeat(seat);
    match.state.turn = null;
    return { deleteMatch: false };
  },
};
