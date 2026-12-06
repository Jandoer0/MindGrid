import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer as createNetServer, connect } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const serverDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = dirname(serverDir);

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createNetServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

function rawRequest(port, request) {
  return new Promise((resolve, reject) => {
    const socket = connect(port, '127.0.0.1', () => socket.write(request));
    let data = '';
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => {
      data += chunk;
      if (data.includes('\r\n\r\n') && /\{[\s\S]*\}/.test(data)) {
        socket.end();
      }
    });
    socket.on('end', () => resolve(data));
    socket.on('error', reject);
    socket.setTimeout(3000, () => {
      socket.destroy();
      resolve(data);
    });
  });
}

async function waitForHealth(port, attempts = 60) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await rawRequest(
        port,
        'GET /healthz HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n',
      );
      if (response.includes('200')) return;
    } catch {
      // Сервер ещё поднимается.
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error('сервер не поднялся');
}

test('невалидный Host не роняет сервер', async (t) => {
  const port = await freePort();
  const dataDir = mkdtempSync(join(tmpdir(), 'mindgrid-server-'));
  const child = spawn(process.execPath, [join(serverDir, 'index.mjs')], {
    cwd: projectRoot,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      DATA_DIR: dataDir,
      STATIC_DIR: join(projectRoot, 'dist'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });
  t.after(() => {
    child.kill('SIGTERM');
    rmSync(dataDir, { recursive: true, force: true });
  });

  await waitForHealth(port);

  const bad = await rawRequest(
    port,
    'GET /healthz HTTP/1.1\r\nHost: bad host\r\nConnection: close\r\n\r\n',
  );
  assert.match(bad, /400/);

  const alive = await rawRequest(
    port,
    'GET /healthz HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n',
  );
  assert.match(alive, /200/);
  assert.match(alive, /ok/);
  assert.equal(stderr, '');
});
