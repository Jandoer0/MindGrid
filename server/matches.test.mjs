import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createStore, openDatabase } from './db.mjs';
import { createMatchService, matchView } from './matches.mjs';
import { parseFleet, shipCells } from './battleship.mjs';

const FLEET_A = [
  { x: 0, y: 0, size: 4, horizontal: true },
  { x: 0, y: 2, size: 3, horizontal: true },
  { x: 0, y: 4, size: 3, horizontal: true },
  { x: 0, y: 6, size: 2, horizontal: true },
  { x: 3, y: 6, size: 2, horizontal: true },
  { x: 6, y: 6, size: 2, horizontal: true },
  { x: 0, y: 8, size: 1, horizontal: true },
  { x: 2, y: 8, size: 1, horizontal: true },
  { x: 4, y: 8, size: 1, horizontal: true },
  { x: 6, y: 8, size: 1, horizontal: true },
];

const FLEET_B = [
  { x: 5, y: 0, size: 4, horizontal: false },
  { x: 7, y: 0, size: 3, horizontal: false },
  { x: 9, y: 0, size: 3, horizontal: false },
  { x: 0, y: 0, size: 2, horizontal: false },
  { x: 2, y: 0, size: 2, horizontal: false },
  { x: 5, y: 5, size: 2, horizontal: false },
  { x: 0, y: 3, size: 1, horizontal: true },
  { x: 2, y: 3, size: 1, horizontal: true },
  { x: 9, y: 5, size: 1, horizontal: true },
  { x: 9, y: 7, size: 1, horizontal: true },
];

const A = 'aaaaaaaaaaaa';
const B = 'bbbbbbbbbbbb';

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'mindgrid-test-'));
  const store = createStore(openDatabase(dir));
  const matches = createMatchService(store);
  store.createProfile(A, 'Первый', Date.now());
  store.createProfile(B, 'Второй', Date.now());
  return { dir, store, matches };
}

test('матчмейкинг сводит двух игроков и проверяет ходы', (t) => {
  const { dir, store, matches } = setup();
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  assert.deepEqual(matches.enqueue(A), { status: 'waiting' });
  const queued = matches.enqueue(B);
  assert.equal(queued.status, 'matched');
  const matchId = queued.matchId;

  const beforeStart = matchView(store.getMatch(matchId), A);
  assert.equal(beforeStart.status, 'placing');
  assert.equal(beforeStart.opponentNick, 'Второй');
  assert.equal(beforeStart.yourFleet, null);

  matches.submitFleet(matchId, A, FLEET_A);
  const started = matches.submitFleet(matchId, B, FLEET_B);
  assert.equal(started.status, 'playing');
  assert.equal(started.yourFleet.length, 10);
  assert.equal('opponentFleet' in started, false);

  // Ходит только тот, чей сейчас ход.
  const match = store.getMatch(matchId);
  const turnSeat = match.state.turn;
  const turnToken = turnSeat === 'a' ? A : B;
  const waitingToken = turnSeat === 'a' ? B : A;
  assert.throws(() => matches.fire(matchId, waitingToken, 0, 0), /ход соперника/u);

  const miss = matches.fire(matchId, turnToken, 9, 9);
  assert.equal(miss.yourShots.at(-1).outcome, 'miss');
  assert.equal(miss.yourTurn, false);

  // Попадание оставляет ход, но ту же клетку обстрелять дважды нельзя.
  // Второй игрок стреляет по флоту первого, поэтому цель — противоположная.
  const waitingTarget = parseFleet(turnSeat === 'a' ? FLEET_A : FLEET_B);
  const [hitX, hitY] = shipCells(waitingTarget[0])[0];
  const hit = matches.fire(matchId, waitingToken, hitX, hitY);
  assert.equal(hit.yourShots.at(-1).outcome, 'hit');
  assert.equal(hit.yourTurn, true);
  expectRejects(
    () => matches.fire(matchId, waitingToken, hitX, hitY),
    /уже стреляли/u,
  );
});

test('партия завершается потоплением всего флота', (t) => {
  const { dir, store, matches } = setup();
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  matches.enqueue(A);
  const { matchId } = matches.enqueue(B);
  matches.submitFleet(matchId, A, FLEET_A);
  matches.submitFleet(matchId, B, FLEET_B);

  const fleetA = parseFleet(FLEET_A);
  const fleetB = parseFleet(FLEET_B);
  const allA = fleetA.flatMap(shipCells);
  const allB = fleetB.flatMap(shipCells);

  let guard = 0;
  while (store.getMatch(matchId).status === 'playing') {
    guard += 1;
    assert.ok(guard < 500, 'матч не завершился');
    const match = store.getMatch(matchId);
    const turn = match.state.turn;
    const token = turn === 'a' ? A : B;
    const target = turn === 'a' ? allB : allA;
    const shots = match.state.shots[turn];
    const cell = target.find(
      ([x, y]) => !shots.some((shot) => shot.x === x && shot.y === y),
    );
    assert.ok(cell, 'не осталось целей');
    matches.fire(matchId, token, cell[0], cell[1]);
  }

  const finished = store.getMatch(matchId);
  assert.equal(finished.status, 'finished');
  const winnerToken = finished.state.winner === 'a' ? A : B;
  const view = matchView(finished, winnerToken);
  assert.equal(view.youWon, true);
  assert.equal(view.sunkYourShips.length, 0);
  const loserView = matchView(finished, winnerToken === A ? B : A);
  assert.equal(loserView.youWon, false);
  assert.equal(loserView.sunkYourShips.length, 10);
});

test('невалидный флот отклоняется как HttpError 400', (t) => {
  const { dir, store, matches } = setup();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  matches.enqueue(A);
  const { matchId } = matches.enqueue(B);

  assert.throws(
    () => matches.submitFleet(matchId, A, []),
    (error) => error.status === 400 && error.code === 'bad-fleet',
  );
  // После отказа матч остаётся в расстановке и ждёт корректный флот.
  assert.equal(store.getMatch(matchId).status, 'placing');
  const view = matches.submitFleet(matchId, A, FLEET_A);
  assert.equal(view.yourFleet.length, 10);
});

test('выход из идущего матча завершает его поражением', (t) => {
  const { dir, store, matches } = setup();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  matches.enqueue(A);
  const { matchId } = matches.enqueue(B);
  matches.submitFleet(matchId, A, FLEET_A);
  matches.submitFleet(matchId, B, FLEET_B);

  matches.leave(matchId, B);
  const finished = store.getMatch(matchId);
  assert.equal(finished.status, 'finished');
  assert.equal(finished.state.winner, 'a');
  assert.equal(matchView(finished, A).youWon, true);
  assert.equal(matchView(finished, B).youWon, false);
  assert.deepEqual(matches.leave(matchId, B), { ok: true });
});

test('выход во время расстановки удаляет матч', (t) => {
  const { dir, store, matches } = setup();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  matches.enqueue(A);
  const { matchId } = matches.enqueue(B);

  matches.leave(matchId, A);
  assert.equal(store.getMatch(matchId), undefined);
  assert.equal(matches.active(A), null);
});

test('протухшая расстановка отменяется, а не висит вечно', (t) => {
  const { dir, store, matches } = setup();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  matches.enqueue(A);
  const { matchId } = matches.enqueue(B);

  store.db
    .prepare('UPDATE matches SET updated_at = ? WHERE id = ?')
    .run(Date.now() - 10 * 60_000, matchId);

  const view = matches.active(A);
  assert.equal(view?.status, 'finished');
  assert.equal(view?.cancelled, true);
  assert.equal(matches.active(A), null);
});

function expectRejects(fn, pattern) {
  let error;
  try {
    fn();
  } catch (caught) {
    error = caught;
  }
  assert.ok(error, 'ожидалась ошибка');
  assert.match(error.message, pattern);
}
