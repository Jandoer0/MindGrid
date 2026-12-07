import { UciEngine } from './uci.mjs';

/**
 * Stockfish: сила задаётся встроенным «Skill Level», а не случайными ошибками,
 * поэтому уровень выглядит как игра человека нужной квалификации.
 */
export function createStockfishEngine(config) {
  const uci = new UciEngine({
    command: config.bin,
    args: config.args ?? [],
    options: {
      Threads: config.threads,
      Hash: config.hashMb,
      'Move Overhead': 30,
    },
  });

  return {
    name: 'stockfish',
    get alive() {
      return uci.alive;
    },
    start: (options) => uci.start(options),
    bestMove: ({ moves, skill, movetimeMs, timeoutMs }) =>
      uci.bestMove({ moves, skill, movetimeMs, timeoutMs }),
    stop: () => uci.stop(),
  };
}
