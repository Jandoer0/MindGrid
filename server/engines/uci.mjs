import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

/**
 * Минимальный UCI-клиент: один процесс движка, один запрос за раз.
 * Ошибка, тайм-аут или падение процесса переводят движок в состояние `dead`,
 * чтобы пул поднял новый экземпляр, а не ждал зависший процесс.
 */
export class UciEngine {
  #command;
  #args;
  #options;
  #process = null;
  #ready = false;
  #dead = false;
  #pendingStart = null;
  #pendingMove = null;
  #lines = null;

  constructor({ command, args = [], options = {} }) {
    this.#command = command;
    this.#args = args;
    this.#options = options;
  }

  get alive() {
    return this.#ready && !this.#dead && this.#process !== null;
  }

  async start({ timeoutMs = 10_000 } = {}) {
    if (this.alive) return this;
    this.#spawn();
    await this.#send('uci', 'uciok', timeoutMs);
    for (const [name, value] of Object.entries(this.#options)) {
      this.#write(`setoption name ${name} value ${value}`);
    }
    await this.#send('isready', 'readyok', timeoutMs);
    this.#ready = true;
    return this;
  }

  #spawn() {
    this.#ready = false;
    this.#dead = false;
    const child = spawn(this.#command, this.#args, {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.#process = child;
    this.#lines = createInterface({ input: child.stdout });
    this.#lines.on('line', (line) => this.#handleLine(line));
    // stderr движка не нужен в логах запросов, но падение должно быть видно.
    child.stderr.on('data', (chunk) => {
      const text = String(chunk).trim();
      if (text) console.error(`[engine] ${text.slice(0, 300)}`);
    });
    child.on('exit', () => {
      this.#fail(new Error('Движок завершил работу'));
    });
    child.on('error', (error) => {
      this.#fail(error);
    });
  }

  #handleLine(line) {
    if (line === 'uciok') {
      this.#pendingStart?.resolve();
      this.#pendingStart = null;
      return;
    }
    if (line === 'readyok') {
      this.#pendingStart?.resolve();
      this.#pendingStart = null;
      return;
    }
    if (line.startsWith('bestmove')) {
      const move = line.split(/\s+/)[1];
      const pending = this.#pendingMove;
      this.#pendingMove = null;
      if (!pending) return;
      if (!move || move === '(none)') {
        pending.reject(new Error('Движок не нашёл хода'));
        return;
      }
      pending.resolve(move);
    }
  }

  #fail(error) {
    if (this.#dead) return;
    this.#dead = true;
    this.#ready = false;
    const start = this.#pendingStart;
    const move = this.#pendingMove;
    this.#pendingStart = null;
    this.#pendingMove = null;
    start?.reject(error);
    move?.reject(error);
    this.#kill();
  }

  #write(command) {
    const child = this.#process;
    if (!child || child.exitCode !== null) throw new Error('Движок не запущен');
    child.stdin.write(`${command}\n`);
  }

  #send(command, expected, timeoutMs) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#fail(new Error(`Движок не ответил «${expected}» за ${timeoutMs} мс`));
        reject(new Error(`Движок не ответил «${expected}»`));
      }, timeoutMs);
      timer.unref?.();
      const waiter = {
        resolve: () => {
          clearTimeout(timer);
          resolve();
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      };
      this.#pendingStart = waiter;
      try {
        this.#write(command);
      } catch (error) {
        clearTimeout(timer);
        this.#pendingStart = null;
        reject(error);
      }
    });
  }

  /** Ход в позиции; ходы — в UCI, начиная со стартовой позиции. */
  async bestMove({ moves, movetimeMs = 400, timeoutMs = 4000, skill = null, nodes = null }) {
    if (!this.alive) throw new Error('Движок не готов');
    if (this.#pendingMove) throw new Error('Движок уже считает ход');
    if (skill !== null) this.#write(`setoption name Skill Level value ${skill}`);
    this.#write(`position startpos${moves.length > 0 ? ` moves ${moves.join(' ')}` : ''}`);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#fail(new Error(`Движок не ответил за ${timeoutMs} мс`));
        reject(new Error('Движок не ответил вовремя'));
      }, timeoutMs);
      timer.unref?.();
      this.#pendingMove = {
        resolve: (move) => {
          clearTimeout(timer);
          resolve(move);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      };
      try {
        // lc0 (Maia) играет без поиска: один проход сети, поэтому считаем узлы.
        this.#write(nodes ? `go nodes ${nodes}` : `go movetime ${movetimeMs}`);
      } catch (error) {
        clearTimeout(timer);
        this.#pendingMove = null;
        reject(error);
      }
    });
  }

  #kill() {
    const child = this.#process;
    this.#process = null;
    this.#lines?.close();
    this.#lines = null;
    if (!child) return;
    try {
      child.stdin.end();
      child.kill('SIGKILL');
    } catch {
      // Процесс уже завершился.
    }
  }

  async stop() {
    this.#ready = false;
    this.#dead = true;
    const child = this.#process;
    if (child) {
      try {
        child.stdin.write('quit\n');
      } catch {
        // stdin мог уже закрыться.
      }
    }
    this.#kill();
  }
}
