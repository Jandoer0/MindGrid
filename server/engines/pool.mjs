/**
 * Пул движков: N процессов, FIFO-очередь, лимит ожидания и единый тайм-аут.
 * Упавший процесс заменяется новым при следующей задаче — загрузка модели
 * происходит один раз на процесс, а не на каждый ход.
 */
export function createEnginePool({
  createEngine,
  size = 1,
  queueLimit = 32,
  timeoutMs = 4000,
  startTimeoutMs = 10_000,
  now = Date.now,
}) {
  const slots = Array.from({ length: Math.max(1, size) }, () => ({
    engine: null,
    starting: null,
    busy: false,
  }));
  const queue = [];

  function idleSlot() {
    return slots.find((slot) => !slot.busy);
  }

  async function ensureEngine(slot) {
    if (slot.engine && slot.engine.alive) return slot.engine;
    if (!slot.starting) {
      const engine = createEngine();
      slot.engine = engine;
      slot.starting = engine
        .start({ timeoutMs: startTimeoutMs })
        .then(() => {
          slot.starting = null;
          return engine;
        })
        .catch((error) => {
          slot.starting = null;
          slot.engine = null;
          throw error;
        });
    }
    return slot.starting;
  }

  function pump() {
    while (queue.length > 0) {
      const slot = idleSlot();
      if (!slot) return;
      const task = queue.shift();
      slot.busy = true;
      runTask(slot, task).finally(() => {
        slot.busy = false;
        pump();
      });
    }
  }

  async function runTask(slot, task) {
    const started = now();
    try {
      const engine = await ensureEngine(slot);
      const move = await engine.bestMove({
        moves: task.moves,
        skill: task.skill,
        movetimeMs: task.movetimeMs,
        timeoutMs: task.timeoutMs ?? timeoutMs,
      });
      task.resolve({ move, elapsedMs: now() - started });
    } catch (error) {
      if (slot.engine && !slot.engine.alive) slot.engine = null;
      task.reject(error);
    }
  }

  return {
    get size() {
      return slots.length;
    },
    get pending() {
      return queue.length;
    },
    get busy() {
      return slots.filter((slot) => slot.busy).length;
    },

    /** Ставит задачу в очередь; отказ, если очередь переполнена. */
    request(task) {
      if (queue.length >= queueLimit) {
        return Promise.reject(Object.assign(new Error('Очередь движка переполнена'), { code: 'engine-busy' }));
      }
      return new Promise((resolve, reject) => {
        queue.push({
          moves: task.moves,
          skill: task.skill ?? null,
          movetimeMs: task.movetimeMs,
          timeoutMs: task.timeoutMs,
          resolve,
          reject,
        });
        pump();
      });
    },

    status() {
      const engine = slots.find((slot) => slot.engine)?.engine;
      return {
        size: slots.length,
        busy: slots.filter((slot) => slot.busy).length,
        pending: queue.length,
        started: slots.filter((slot) => slot.engine?.alive).length,
        engineAlive: Boolean(engine?.alive),
      };
    },

    async close() {
      for (const task of queue.splice(0)) task.reject(new Error('Сервер останавливается'));
      await Promise.all(
        slots.map(async (slot) => {
          await slot.engine?.stop();
          slot.engine = null;
        }),
      );
    },
  };
}
