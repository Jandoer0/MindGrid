import { Chess } from 'chess.js';

/**
 * Детерминированный UCI-движок для тестов и e2e: отвечает первым легальным
 * ходом, чтобы проверки не зависели от реального Stockfish и не тормозили CI.
 */
let position = new Chess();

function readline() {
  let buffer = '';
  process.stdin.setEncoding('utf8');
  return {
    async next() {
      for (;;) {
        const index = buffer.indexOf('\n');
        if (index >= 0) {
          const line = buffer.slice(0, index).trim();
          buffer = buffer.slice(index + 1);
          return line;
        }
        const chunk = await new Promise((resolve) => {
          const onData = (data) => {
            process.stdin.off('end', onEnd);
            resolve(data);
          };
          const onEnd = () => resolve(null);
          process.stdin.once('data', onData);
          process.stdin.once('end', onEnd);
        });
        if (chunk === null) return null;
        buffer += chunk;
      }
    },
  };
}

const input = readline();

for (;;) {
  const line = await input.next();
  if (line === null) break;
  if (line === 'uci') {
    process.stdout.write('id name Fake Stockfish\n');
    process.stdout.write('option name Skill Level type spin default 20 min 0 max 20\n');
    process.stdout.write('option name Threads type spin default 1 min 1 max 8\n');
    process.stdout.write('option name Hash type spin default 16 min 1 max 512\n');
    process.stdout.write('uciok\n');
    continue;
  }
  if (line === 'isready') {
    process.stdout.write('readyok\n');
    continue;
  }
  if (line === 'ucinewgame') {
    position = new Chess();
    continue;
  }
  if (line.startsWith('position')) {
    const [, rest] = line.split('position startpos');
    position = new Chess();
    const moves = rest.replace(/^\s*moves\s*/, '').trim();
    if (moves) {
      for (const uci of moves.split(/\s+/)) {
        try {
          position.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci.length > 4 ? uci.slice(4, 5) : undefined,
          });
        } catch {
          // Некорректный ход в тестовой партии не должен ломать движок.
        }
      }
    }
    continue;
  }
  if (line.startsWith('go')) {
    const legal = position.moves({ verbose: true });
    const move = legal[0];
    process.stdout.write(`info depth 1 nodes 1\n`);
    process.stdout.write(`bestmove ${move ? `${move.from}${move.to}${move.promotion ?? ''}` : '(none)'}\n`);
    continue;
  }
  if (line === 'quit') break;
}
