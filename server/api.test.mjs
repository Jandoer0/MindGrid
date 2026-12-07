import assert from 'node:assert/strict';
import test from 'node:test';
import { createApiHandler } from './api.mjs';
import { HttpError } from './http.mjs';

const TOKEN = 'abcdefghjklm';

function fakeStore() {
  const calls = { leaderboard: [] };
  return {
    calls,
    getProfile: () => ({ token: TOKEN, nick: 'Игрок', created_at: 1, last_seen_at: 2 }),
    touchProfile() {},
    createProfile: () => ({ token: TOKEN, nick: 'Игрок', created_at: 1, last_seen_at: 2 }),
    leaderboard(game, limit) {
      calls.leaderboard.push({ game, limit });
      return [];
    },
    statsFor: () => [],
    rankOf: () => 1,
    addResult() {},
    renameProfile() {},
  };
}

function fakeMatches() {
  return {
    get: () => ({ id: 'm1' }),
    submitFleet() {
      throw new HttpError(400, 'Флот должен состоять из 10 кораблей', 'bad-fleet');
    },
  };
}

function request(pathname, { method = 'GET', body = null } = {}) {
  const payload = body === null ? [] : [Buffer.from(JSON.stringify(body))];
  return {
    method,
    headers: {},
    async *[Symbol.asyncIterator]() {
      yield* payload;
    },
    url: pathname,
  };
}

function response() {
  return {
    status: 0,
    payload: null,
    headers: {},
    writeHead(status, headers = {}) {
      this.status = status;
      Object.assign(this.headers, headers);
    },
    end(chunk) {
      if (chunk) this.payload = JSON.parse(chunk.toString());
    },
  };
}

async function call(store, pathname, options) {
  const handler = createApiHandler({
    store,
    matches: fakeMatches(),
    chess: {
      status: () => ({ engine: 'fake', ready: true }),
      move: () => ({ uci: 'e7e5', engine: 'fake', elapsedMs: 1 }),
    },
  });
  const res = response();
  const url = new URL(pathname, 'http://localhost');
  try {
    await handler(request(pathname, options), res, url);
  } catch (error) {
    return { error };
  }
  return { status: res.status, payload: res.payload };
}

test('некорректный limit не превращается в пустой рейтинг', async () => {
  const store = fakeStore();
  const result = await call(store, '/api/leaderboard?game=shikaku&limit=abc');
  assert.equal(result.status, 200);
  assert.deepEqual(store.calls.leaderboard.at(-1), { game: 'shikaku', limit: 20 });
});

test('limit ограничивается сверху', async () => {
  const store = fakeStore();
  await call(store, '/api/leaderboard?game=shikaku&limit=999');
  assert.deepEqual(store.calls.leaderboard.at(-1), { game: 'shikaku', limit: 100 });
});

test('limit по умолчанию и корректное значение', async () => {
  const store = fakeStore();
  await call(store, '/api/leaderboard?game=battleship');
  await call(store, '/api/leaderboard?game=battleship&limit=5');
  assert.deepEqual(store.calls.leaderboard, [
    { game: 'battleship', limit: 20 },
    { game: 'battleship', limit: 5 },
  ]);
});

test('неизвестная игра отклоняется, шахматы — нет', async () => {
  const store = fakeStore();
  const unknown = await call(store, '/api/leaderboard?game=go');
  assert.ok(unknown.error instanceof HttpError);
  assert.equal(unknown.error.status, 400);

  const chess = await call(store, '/api/leaderboard?game=chess');
  assert.equal(chess.error, undefined);
  assert.equal(chess.status, 200);
});

test('неверный токен отклоняется с 400', async () => {
  const store = fakeStore();
  const result = await call(store, '/api/profile/short');
  assert.ok(result.error instanceof HttpError);
  assert.equal(result.error.status, 400);
});

test('невалидный флот приходит как 400, а не 500', async () => {
  const store = fakeStore();
  const result = await call(store, `/api/match/m1/fleet`, {
    method: 'POST',
    body: { token: TOKEN, fleet: [] },
  });
  assert.ok(result.error instanceof HttpError);
  assert.equal(result.error.status, 400);
  assert.equal(result.error.code, 'bad-fleet');
});
