import assert from 'node:assert/strict';
import test from 'node:test';
import { DIFFICULTIES, LEVEL_TABLE, levelFor } from './levels.mjs';

test('у каждого движка заданы все пять уровней', () => {
  for (const engine of ['stockfish', 'maia']) {
    for (const difficulty of DIFFICULTIES) {
      const level = levelFor(engine, difficulty);
      assert.ok(level, `${engine}/${difficulty} не задан`);
    }
  }
});

test('Stockfish играет через встроенную силу, а не случайные ошибки', () => {
  const skills = DIFFICULTIES.map((difficulty) => levelFor('stockfish', difficulty).skill);
  assert.deepEqual(skills, [...skills].sort((a, b) => a - b));
  assert.equal(skills[0], 0);
  assert.equal(skills.at(-1), 20);
  for (const difficulty of DIFFICULTIES) {
    assert.ok(levelFor('stockfish', difficulty).movetimeMs > 0);
  }
});

test('Maia играет весами по Эло, без поиска', () => {
  const elos = DIFFICULTIES.map((difficulty) => levelFor('maia', difficulty).elo);
  assert.deepEqual(elos, [1100, 1300, 1500, 1700, 1900]);
  assert.equal(new Set(elos).size, 5);
  for (const difficulty of DIFFICULTIES) {
    const level = levelFor('maia', difficulty);
    assert.equal(level.nodes, 1);
  }
});

test('неизвестный движок и уровень — ошибка конфигурации', () => {
  assert.throws(() => levelFor('leela', 'easy'), /Неизвестный движок/);
  assert.throws(() => levelFor('maia', 'insane'), /Неизвестная сложность/);
  assert.deepEqual(Object.keys(LEVEL_TABLE).sort(), ['fake', 'maia', 'stockfish']);
});
