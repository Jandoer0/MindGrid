import assert from 'node:assert/strict';
import test from 'node:test';
import { createEnginePool } from './pool.mjs';

function stubEngine({ delayMs = 0, fail = false } = {}) {
  const engine = {
    alive: false,
    started: 0,
    moves: [],
    async start() {
      engine.started += 1;
      engine.alive = true;
    },
    async bestMove({ moves, skill, movetimeMs }) {
      engine.moves.push({ moves, skill, movetimeMs });
      if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
      if (fail) {
        engine.alive = false;
        throw new Error('движок упал');
      }
      return 'e7e5';
    },
    async stop() {
      engine.alive = false;
    },
  };
  return engine;
}

test('пул запускает движок один раз и переиспользует процесс', async () => {
  const created = [];
  const pool = createEnginePool({
    createEngine: () => {
      const engine = stubEngine();
      created.push(engine);
      return engine;
    },
    size: 1,
  });

  const first = await pool.request({ moves: [], skill: 3, movetimeMs: 100 });
  const second = await pool.request({ moves: ['e2e4'], skill: 3, movetimeMs: 100 });

  assert.equal(first.move, 'e7e5');
  assert.equal(second.move, 'e7e5');
  assert.equal(created.length, 1, 'движок не перезапускается на каждый ход');
  assert.equal(created[0].started, 1);
  assert.deepEqual(created[0].moves[1].moves, ['e2e4']);
  await pool.close();
});

test('пул поднимает новый процесс после падения', async () => {
  const created = [];
  let shouldFail = true;
  const pool = createEnginePool({
    createEngine: () => {
      const engine = stubEngine({ fail: shouldFail });
      created.push(engine);
      return engine;
    },
    size: 1,
  });

  await assert.rejects(() => pool.request({ moves: [], movetimeMs: 10 }), /движок упал/);
  shouldFail = false;
  const result = await pool.request({ moves: [], movetimeMs: 10 });
  assert.equal(result.move, 'e7e5');
  assert.equal(created.length, 2);
  await pool.close();
});

test('пул отклоняет задачи при переполненной очереди', async () => {
  const engine = stubEngine({ delayMs: 30 });
  const pool = createEnginePool({ createEngine: () => engine, size: 1, queueLimit: 1 });

  const running = pool.request({ moves: [], movetimeMs: 10 });
  const queued = pool.request({ moves: [], movetimeMs: 10 });
  await assert.rejects(
    () => pool.request({ moves: [], movetimeMs: 10 }),
    (error) => error.code === 'engine-busy',
  );

  await Promise.all([running, queued]);
  await pool.close();
});

test('пул считает занятость и очередь в статусе', async () => {
  const engine = stubEngine({ delayMs: 20 });
  const pool = createEnginePool({ createEngine: () => engine, size: 1, queueLimit: 4 });

  const first = pool.request({ moves: [], movetimeMs: 10 });
  const second = pool.request({ moves: [], movetimeMs: 10 });
  await new Promise((resolve) => setTimeout(resolve, 5));
  const status = pool.status();
  assert.equal(status.size, 1);
  assert.equal(status.busy, 1);
  assert.equal(status.pending, 1);

  await Promise.all([first, second]);
  await pool.close();
});

test('закрытие пула снимает ожидающие задачи', async () => {
  const engine = stubEngine({ delayMs: 30 });
  const pool = createEnginePool({ createEngine: () => engine, size: 1, queueLimit: 4 });
  const running = pool.request({ moves: [], movetimeMs: 10 });
  const queued = pool.request({ moves: [], movetimeMs: 10 });
  await pool.close();
  await assert.rejects(() => queued, /останавливается/);
  await running.catch(() => undefined);
});
