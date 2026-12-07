import { join } from 'node:path';
import { createEnginePool } from './pool.mjs';
import { UciEngine } from './uci.mjs';
import { levelFor } from './levels.mjs';

/**
 * Maia-1 через lc0: каждый уровень — отдельные веса сети, поэтому уровни живут
 * отдельными процессами (загрузка модели один раз на уровень, не на каждый ход).
 * Сеть Maia предсказывает ход человека напрямую, поиск не нужен: `go nodes 1`.
 */
export function createMaiaEngine(config) {
  const pools = new Map();

  function weightsFor(elo) {
    return join(config.weightsDir, `maia-${elo}.pb.gz`);
  }

  function poolFor(difficulty) {
    let pool = pools.get(difficulty);
    if (pool) return pool;
    const level = levelFor('maia', difficulty);
    pool = createEnginePool({
      createEngine: () => {
        const uci = new UciEngine({
          command: config.bin,
          args: [
            `--backend=${config.backend}`,
            `--weights=${weightsFor(level.elo)}`,
            `--threads=${config.threads}`,
            '--nncache=20000',
            '--minibatch-size=1',
            '--verbose-move-stats=false',
          ],
        });
        return {
          name: 'maia',
          get alive() {
            return uci.alive;
          },
          start: (options) => uci.start(options),
          bestMove: ({ moves, timeoutMs }) =>
            uci.bestMove({ moves, nodes: level.nodes, timeoutMs }),
          stop: () => uci.stop(),
        };
      },
      size: config.poolSize,
      queueLimit: config.queueLimit,
      timeoutMs: config.timeoutMs,
    });
    pools.set(difficulty, pool);
    return pool;
  }

  return {
    name: 'maia',
    request: ({ moves, difficulty, timeoutMs }) =>
      poolFor(difficulty).request({ moves, nodes: 1, movetimeMs: 0, timeoutMs }),
    status: () => {
      const parts = [...pools.entries()].map(([difficulty, pool]) => ({
        difficulty,
        ...pool.status(),
      }));
      return {
        engine: 'maia',
        ready: true,
        levels: parts,
        pending: parts.reduce((sum, part) => sum + part.pending, 0),
      };
    },
    async close() {
      await Promise.all([...pools.values()].map((pool) => pool.close()));
      pools.clear();
    },
  };
}
