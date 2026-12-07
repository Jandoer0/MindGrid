import assert from 'node:assert/strict';
import test from 'node:test';
import { createChessService } from './chess.mjs';
import { HttpError } from './http.mjs';

function engineStub(overrides = {}) {
  return {
    name: 'fake',
    calls: [],
    status: () => ({ engine: 'fake', ready: true }),
    async request(task) {
      this.calls.push(task);
      if (overrides.error) throw overrides.error;
      return { move: overrides.move ?? 'e7e5', elapsedMs: 5 };
    },
  };
}

const base = { playerColor: 'w', difficulty: 'hard' };

test('возвращает ход движка в позиции после хода игрока', async () => {
  const engine = engineStub({ move: 'e7e5' });
  const service = createChessService({ engine });
  const result = await service.move({ ...base, moves: ['e2e4'] });
  assert.equal(result.uci, 'e7e5');
  assert.equal(result.from, 'e7');
  assert.equal(result.to, 'e5');
  assert.equal(result.engine, 'fake');
  assert.deepEqual(engine.calls[0].moves, ['e2e4']);
});

test('проверяет очередь хода на сервере', async () => {
  const service = createChessService({ engine: engineStub() });
  await assert.rejects(
    () => service.move({ ...base, moves: [] }),
    (error) => error instanceof HttpError && error.code === 'not-engine-turn',
  );
});

test('отклоняет нелегальную партию и неизвестную сложность', async () => {
  const service = createChessService({ engine: engineStub() });
  await assert.rejects(
    () => service.move({ ...base, moves: ['e2e5'] }),
    (error) => error.code === 'bad-moves',
  );
  await assert.rejects(
    () => service.move({ ...base, moves: ['e2e4'], difficulty: 'insane' }),
    (error) => error.code === 'bad-difficulty',
  );
  await assert.rejects(
    () => service.move({ ...base, moves: ['e2e4'], playerColor: 'x' }),
    (error) => error.code === 'bad-color',
  );
});

test('не ищет ход в законченной партии', async () => {
  const engine = engineStub();
  const service = createChessService({ engine });
  await assert.rejects(
    () => service.move({ ...base, moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'] }),
    (error) => error.code === 'game-over',
  );
  assert.equal(engine.calls.length, 0);
});

test('переводит перегрузку пула в 429, а отказ движка — в 503', async () => {
  const busy = engineStub({ error: Object.assign(new Error('нет мест'), { code: 'engine-busy' }) });
  await assert.rejects(
    () => createChessService({ engine: busy }).move({ ...base, moves: ['e2e4'] }),
    (error) => error.status === 429 && error.code === 'engine-busy',
  );
  const broken = engineStub({ error: new Error('процесс упал') });
  await assert.rejects(
    () => createChessService({ engine: broken }).move({ ...base, moves: ['e2e4'] }),
    (error) => error.status === 503 && error.code === 'engine-unavailable',
  );
});

test('нелегальный ход движка не попадает в партию', async () => {
  const service = createChessService({ engine: engineStub({ move: 'e2e5' }) });
  await assert.rejects(
    () => service.move({ ...base, moves: ['e2e4'] }),
    (error) => error.status === 502 && error.code === 'engine-bad-move',
  );
});

test('движок играет за чёрных, когда игрок выбрал белых', async () => {
  const service = createChessService({ engine: engineStub({ move: 'e2e4' }) });
  const result = await service.move({
    moves: [],
    playerColor: 'b',
    difficulty: 'easy',
  });
  assert.equal(result.uci, 'e2e4');
});
