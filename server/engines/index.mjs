import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEnginePool } from './pool.mjs';
import { levelFor } from './levels.mjs';
import { createStockfishEngine } from './stockfish.mjs';
import { createMaiaEngine } from './maia.mjs';

const here = dirname(fileURLToPath(import.meta.url));

export const ENGINE_NAMES = ['stockfish', 'maia', 'fake', 'off'];

function numberFromEnv(env, name, fallback) {
  const raw = Number.parseInt(env[name] ?? '', 10);
  return Number.isInteger(raw) && raw > 0 ? raw : fallback;
}

/** Конфигурация движка — только переменные окружения, код игры не меняется. */
export function readEngineConfig(env = process.env) {
  return {
    name: env['CHESS_ENGINE'] ?? 'stockfish',
    stockfish: {
      bin: env['STOCKFISH_BIN'] ?? '/usr/games/stockfish',
      // Один поток на процесс: несколько процессов на 8 vCPU дают меньшую задержку,
      // чем один процесс с несколькими потоками (замеры в docs/chess-load.md).
      threads: numberFromEnv(env, 'STOCKFISH_THREADS', 1),
      hashMb: numberFromEnv(env, 'STOCKFISH_HASH_MB', 64),
    },
    maia: {
      bin: env['MAIA_BIN'] ?? '/opt/maia/lc0',
      weightsDir: env['MAIA_WEIGHTS_DIR'] ?? '/opt/maia/weights',
      backend: env['MAIA_BACKEND'] ?? 'blas',
      threads: numberFromEnv(env, 'MAIA_THREADS', 1),
    },
    pool: {
      size: numberFromEnv(env, 'CHESS_POOL_SIZE', 4),
      queueLimit: numberFromEnv(env, 'CHESS_QUEUE_LIMIT', 32),
      timeoutMs: numberFromEnv(env, 'CHESS_MOVE_TIMEOUT_MS', 4000),
    },
  };
}

export function createChessEngine(config = readEngineConfig()) {
  if (config.name === 'off') {
    return {
      name: 'off',
      request: () =>
        Promise.reject(Object.assign(new Error('Движок отключён'), { code: 'engine-off' })),
      status: () => ({ engine: 'off', ready: false }),
      close: async () => undefined,
    };
  }

  if (config.name === 'maia') {
    return createMaiaEngine({
      ...config.maia,
      // Уровень = отдельные веса = отдельный процесс; ход занимает ~60 мс,
      // поэтому одного процесса на уровень достаточно даже под нагрузкой.
      poolSize: 1,
      queueLimit: config.pool.queueLimit,
      timeoutMs: config.pool.timeoutMs,
    });
  }

  // Фейковый движок — тот же UCI-клиент, но вместо Stockfish детерминированный
  // скрипт: так тесты и e2e не зависят от установленного Stockfish.
  const fake = config.name === 'fake';
  const createEngine = () =>
    createStockfishEngine({
      bin: fake ? process.execPath : config.stockfish.bin,
      args: fake ? [join(here, 'fake-uci.mjs')] : [],
      threads: fake ? 1 : config.stockfish.threads,
      hashMb: fake ? 16 : config.stockfish.hashMb,
    });

  const pool = createEnginePool({ createEngine, ...config.pool });

  return {
    name: fake ? 'fake' : 'stockfish',
    request: async ({ moves, difficulty, timeoutMs }) => {
      const level = levelFor(fake ? 'fake' : 'stockfish', difficulty);
      return pool.request({
        moves,
        skill: level.skill,
        movetimeMs: level.movetimeMs,
        timeoutMs: timeoutMs ?? config.pool.timeoutMs,
      });
    },
    status: () => ({ engine: fake ? 'fake' : 'stockfish', ready: true, ...pool.status() }),
    close: () => pool.close(),
  };
}
