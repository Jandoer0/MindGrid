#!/usr/bin/env node
/**
 * Нагрузочный прогон шахматного движка MindGrid.
 *
 * Каждая «сессия» — это игрок, который последовательно просит ход компьютера
 * в разных дебютных позициях. Скрипт считает задержки, распределение кодов
 * ответа и (по желанию) снимает ресурсы контейнера.
 *
 *   node scripts/chess-load.mjs --base http://127.0.0.1:18080 --sessions 25 --difficulty hard
 *   node scripts/chess-load.mjs --sessions 100 --stats-container mindgrid-chess-test
 */
import { Chess } from 'chess.js';

function parseArgs(argv) {
  const args = {
    base: 'http://127.0.0.1:18080',
    sessions: 1,
    rounds: 1,
    difficulty: 'hard',
    timeoutMs: 15000,
    statsContainer: null,
    label: '',
  };
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    const value = argv[index + 1];
    if (key === '--base') args.base = value;
    else if (key === '--sessions') args.sessions = Number(value);
    else if (key === '--rounds') args.rounds = Number(value);
    else if (key === '--difficulty') args.difficulty = value;
    else if (key === '--timeout') args.timeoutMs = Number(value);
    else if (key === '--stats-container') args.statsContainer = value;
    else if (key === '--label') args.label = value;
  }
  return args;
}

const ALPHABET = '23456789abcdefghjklmnpqrstuvwxyz';

function tokenFor(index) {
  let value = index + 1;
  let token = '';
  for (let position = 0; position < 12; position += 1) {
    token += ALPHABET[value % ALPHABET.length];
    value = Math.floor(value / ALPHABET.length) + 7;
  }
  return token;
}

/** Дебютные позиции, где ход за чёрными: движок отвечает на первый же запрос. */
const OPENINGS = [
  ['e2e4'],
  ['d2d4'],
  ['c2c4'],
  ['g1f3'],
  ['e2e4', 'e7e5', 'g1f3'],
  ['d2d4', 'd7d5', 'c2c4'],
  ['e2e4', 'c7c5', 'g1f3'],
  ['g1f3', 'g8f6', 'c2c4'],
];

function lineFor(index) {
  const line = OPENINGS[index % OPENINGS.length];
  // Проверяем линию chess.js: тест не должен падать из-за опечатки в позиции.
  const game = new Chess();
  for (const uci of line) {
    game.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci.slice(4, 5) : undefined,
    });
  }
  if (game.turn() !== 'b') throw new Error(`Линия не заканчивается ходом чёрных: ${line}`);
  return line;
}

function percentile(sorted, value) {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((value / 100) * sorted.length) - 1));
  return sorted[index];
}

async function sampleStats(container) {
  const { execFile } = await import('node:child_process');
  return new Promise((resolve) => {
    execFile(
      'podman',
      ['stats', '--no-stream', '--format', '{{.CPUPerc}} {{.MemUsage}}', container],
      { timeout: 5000 },
      (error, stdout) => resolve(error ? null : stdout.trim()),
    );
  });
}

async function runSession(sessionIndex, args) {
  const token = tokenFor(sessionIndex);
  const results = [];
  for (let round = 0; round < args.rounds; round += 1) {
    const moves = lineFor(sessionIndex * 3 + round);
    const started = performance.now();
    let status = 0;
    let error = null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), args.timeoutMs);
    try {
      const response = await fetch(`${args.base}/api/chess/move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, moves, color: 'w', difficulty: args.difficulty }),
        signal: controller.signal,
      });
      status = response.status;
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        error = body.error ?? `http-${status}`;
      }
    } catch (failure) {
      status = 0;
      error = failure.name === 'AbortError' ? 'client-timeout' : 'network';
    } finally {
      clearTimeout(timer);
    }
    results.push({ ms: performance.now() - started, status, error });
  }
  return results;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const results = [];
  const startedAt = performance.now();
  let stats = null;
  let sampling = true;

  if (args.statsContainer) {
    const collect = async () => {
      while (sampling) {
        const line = await sampleStats(args.statsContainer);
        if (line) stats = line;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    };
    void collect();
  }

  const sessions = Array.from({ length: args.sessions }, (_, index) =>
    runSession(index, args).then((rows) => results.push(...rows)),
  );
  await Promise.all(sessions);
  sampling = false;
  const totalMs = performance.now() - startedAt;

  const latencies = results.map((row) => row.ms).sort((a, b) => a - b);
  const byStatus = new Map();
  for (const row of results) {
    const key = row.status === 200 ? '200' : `${row.status}:${row.error ?? 'error'}`;
    byStatus.set(key, (byStatus.get(key) ?? 0) + 1);
  }
  const ok = results.filter((row) => row.status === 200).length;

  const summary = {
    label: args.label || `${args.sessions} сессий × ${args.rounds} ход(ов), ${args.difficulty}`,
    base: args.base,
    sessions: args.sessions,
    rounds: args.rounds,
    difficulty: args.difficulty,
    requests: results.length,
    ok,
    failed: results.length - ok,
    wallMs: Math.round(totalMs),
    rps: Number((results.length / (totalMs / 1000)).toFixed(2)),
    latencyMs: {
      p50: Math.round(percentile(latencies, 50)),
      p90: Math.round(percentile(latencies, 90)),
      p95: Math.round(percentile(latencies, 95)),
      p99: Math.round(percentile(latencies, 99)),
      max: Math.round(latencies.at(-1) ?? 0),
    },
    statuses: Object.fromEntries(byStatus),
    resources: stats,
  };
  console.log(JSON.stringify(summary));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
