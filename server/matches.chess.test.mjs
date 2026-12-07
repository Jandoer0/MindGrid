import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createStore, openDatabase } from './db.mjs';
import { createMatchService, matchView } from './matches.mjs';

function withStore(run) {
  const dir = mkdtempSync(join(tmpdir(), 'mindgrid-chess-'));
  const store = createStore(openDatabase(dir));
  try {
    return run(store);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function seatTokens(match) {
  return { a: match.aToken, b: match.bToken };
}

test('сетевая шахматная партия: цвета, ходы и мат', () => {
  withStore((store) => {
    const first = store.createProfile('aaaaaaaaaaaa', 'Первый', 1);
    const second = store.createProfile('bbbbbbbbbbbb', 'Второй', 1);
    const service = createMatchService(store);

    assert.deepEqual(service.enqueue(first.token, 'chess'), { status: 'waiting' });
    const queued = service.enqueue(second.token, 'chess');
    assert.equal(queued.status, 'matched');

    const match = service.get(queued.matchId);
    assert.equal(match.game, 'chess');
    assert.equal(match.status, 'playing');
    const seats = seatTokens(match);
    const viewA = matchView(match, seats.a);
    assert.equal(viewA.moves.length, 0);
    assert.ok(['w', 'b'].includes(viewA.yourColor));

    // Ход делает тот, чей цвет совпал с очередью; второй игрок — соперник.
    const whiteToken = viewA.yourColor === 'w' ? seats.a : seats.b;
    const blackToken = whiteToken === seats.a ? seats.b : seats.a;

    service.action(queued.matchId, whiteToken, 'move', { uci: 'e2e4' });
    let view = matchView(service.get(queued.matchId), blackToken);
    assert.deepEqual(view.moves, ['e2e4']);
    assert.equal(view.yourTurn, true);

    assert.throws(
      () => service.action(queued.matchId, blackToken, 'move', { uci: 'e2e5' }),
      (error) => error.code === 'illegal-move',
    );
    assert.throws(
      () => service.action(queued.matchId, whiteToken, 'move', { uci: 'd2d4' }),
      (error) => error.code === 'not-your-turn',
    );

    // Второй матч — проверка мата с начальной позиции.
    service.enqueue(first.token, 'chess');
    const mateMatch = service.get(service.enqueue(second.token, 'chess').matchId);
    const mateSeats = seatTokens(mateMatch);
    const mateViewA = matchView(mateMatch, mateSeats.a);
    const mateWhite = mateViewA.yourColor === 'w' ? mateSeats.a : mateSeats.b;
    const mateBlack = mateWhite === mateSeats.a ? mateSeats.b : mateSeats.a;

    // Мат в четыре хода: белые получают мат, чёрные побеждают.
    for (const [token, uci] of [
      [mateWhite, 'f2f3'],
      [mateBlack, 'e7e5'],
      [mateWhite, 'g2g4'],
      [mateBlack, 'd8h4'],
    ]) {
      service.action(mateMatch.id, token, 'move', { uci });
    }
    const finished = service.get(mateMatch.id);
    assert.equal(finished.status, 'finished');
    assert.equal(finished.state.result, '0-1');
    assert.equal(matchView(finished, mateBlack).youWon, true);
    assert.equal(matchView(finished, mateWhite).youWon, false);
    assert.equal(matchView(finished, mateBlack).yourTurn, false);
  });
});

test('предложение ничьей: принять, отклонить, отказ от своего предложения', () => {
  withStore((store) => {
    store.createProfile('aaaaaaaaaaaa', 'Первый', 1);
    store.createProfile('bbbbbbbbbbbb', 'Второй', 1);
    const service = createMatchService(store);
    service.enqueue('aaaaaaaaaaaa', 'chess');
    const { matchId } = service.enqueue('bbbbbbbbbbbb', 'chess');
    const match = service.get(matchId);
    const seats = { a: match.aToken, b: match.bToken };

    service.action(matchId, seats.a, 'draw', { action: 'offer' });
    assert.equal(matchView(service.get(matchId), seats.b).incomingDrawOffer, true);
    service.action(matchId, seats.b, 'draw', { action: 'decline' });
    assert.equal(matchView(service.get(matchId), seats.b).incomingDrawOffer, false);

    service.action(matchId, seats.a, 'draw', { action: 'offer' });
    assert.throws(
      () => service.action(matchId, seats.a, 'draw', { action: 'accept' }),
      (error) => error.code === 'no-draw-offer',
    );
    service.action(matchId, seats.b, 'draw', { action: 'accept' });
    const finished = service.get(matchId);
    assert.equal(finished.status, 'finished');
    assert.equal(finished.state.result, '1/2-1/2');
    assert.equal(matchView(finished, seats.a).drew, true);
  });
});

test('выход из шахматного матча — поражение', () => {
  withStore((store) => {
    store.createProfile('aaaaaaaaaaaa', 'Первый', 1);
    store.createProfile('bbbbbbbbbbbb', 'Второй', 1);
    const service = createMatchService(store);
    service.enqueue('aaaaaaaaaaaa', 'chess');
    const { matchId } = service.enqueue('bbbbbbbbbbbb', 'chess');
    const match = service.get(matchId);
    const seats = { a: match.aToken, b: match.bToken };
    service.leave(matchId, seats.a);
    const finished = service.get(matchId);
    assert.equal(finished.status, 'finished');
    assert.equal(finished.state.endedBy, 'resign');
    assert.equal(matchView(finished, seats.b).youWon, true);
  });
});

test('очереди игр независимы: шахматы не сводятся с морским боем', () => {
  withStore((store) => {
    store.createProfile('aaaaaaaaaaaa', 'Первый', 1);
    store.createProfile('bbbbbbbbbbbb', 'Второй', 1);
    const service = createMatchService(store);
    assert.deepEqual(service.enqueue('aaaaaaaaaaaa', 'battleship'), { status: 'waiting' });
    assert.deepEqual(service.enqueue('bbbbbbbbbbbb', 'chess'), { status: 'waiting' });
    const matched = service.enqueue('aaaaaaaaaaaa', 'chess');
    assert.equal(matched.status, 'matched');
    const match = service.get(matched.matchId);
    assert.equal(match.game, 'chess');
    assert.equal(service.active('bbbbbbbbbbbb', 'battleship'), null);
  });
});
