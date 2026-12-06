import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { createStaticHandler } from './static.mjs';

function makeSite(t) {
  const root = mkdtempSync(join(tmpdir(), 'mindgrid-static-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'assets'));
  writeFileSync(join(root, 'index.html'), '<!doctype html><title>app</title>');
  writeFileSync(join(root, 'assets', 'app.js'), 'console.log("app");');
  writeFileSync(join(root, 'manifest.webmanifest'), '{"name":"MindGrid"}');
  return root;
}

function call(handler, pathname, { method = 'GET', accept = '', encoding = '' } = {}) {
  const headers = {};
  const chunks = [];
  const req = {
    method,
    headers: { ...(accept ? { accept } : {}), ...(encoding ? { 'accept-encoding': encoding } : {}) },
    url: pathname,
  };
  const res = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(Buffer.from(chunk));
      callback();
    },
  });
  res.writeHead = (status, extra = {}) => {
    res.status = status;
    Object.assign(headers, extra);
  };
  res.status = 0;

  const done = new Promise((resolve) => {
    res.on('finish', () =>
      resolve({ status: res.status, headers, body: Buffer.concat(chunks).toString('latin1') }),
    );
  });
  handler(req, res, pathname);
  return done;
}

test('отдаёт index.html для клиентских маршрутов без годового кеша', async (t) => {
  const root = makeSite(t);
  const handler = createStaticHandler(root);
  const res = await call(handler, '/abcdefghjklm/stats', { accept: 'text/html' });
  assert.equal(res.status, 200);
  assert.equal(res.headers['Cache-Control'], 'no-cache');
  assert.match(res.body, /<title>app<\/title>/);
});

test('не кеширует index.html как ассет при SPA-fallback', async (t) => {
  const root = makeSite(t);
  const handler = createStaticHandler(root);
  const res = await call(handler, '/assets/missing', { accept: 'text/html' });
  assert.equal(res.status, 200);
  assert.equal(res.headers['Cache-Control'], 'no-cache');
});

test('хешированные ассеты кешируются надолго', async (t) => {
  const root = makeSite(t);
  const handler = createStaticHandler(root);
  const res = await call(handler, '/assets/app.js');
  assert.equal(res.status, 200);
  assert.equal(res.headers['Cache-Control'], 'public, max-age=31536000, immutable');
});

test('404 не кешируется и не отдаёт index.html для файла', async (t) => {
  const root = makeSite(t);
  const handler = createStaticHandler(root);
  const res = await call(handler, '/missing.txt', { accept: 'text/html' });
  assert.equal(res.status, 404);
  assert.equal(res.headers['Cache-Control'], 'no-store');
});

test('HEAD на несуществующий маршрут не подменяется index.html', async (t) => {
  const root = makeSite(t);
  const handler = createStaticHandler(root);
  const res = await call(handler, '/assets/missing', { method: 'HEAD', accept: 'text/html' });
  assert.equal(res.status, 404);
});

test('не выходит за пределы каталога статики', async (t) => {
  const root = makeSite(t);
  const handler = createStaticHandler(root);
  const res = await call(handler, '/../package.json');
  assert.equal(res.status, 404);
});

test('отдаёт manifest с типом application/manifest+json', async (t) => {
  const root = makeSite(t);
  const handler = createStaticHandler(root);
  const res = await call(handler, '/manifest.webmanifest');
  assert.equal(res.headers['Content-Type'], 'application/manifest+json');
});

test('сжимает крупные текстовые файлы и не отдаёт устаревший кеш', async (t) => {
  const root = makeSite(t);
  writeFileSync(join(root, 'assets', 'big.js'), 'x'.repeat(4000));
  const handler = createStaticHandler(root);
  const first = await call(handler, '/assets/big.js', { encoding: 'gzip' });
  assert.equal(first.headers['Content-Encoding'], 'gzip');
  assert.equal(gunzipSync(Buffer.from(first.body, 'latin1')).toString(), 'x'.repeat(4000));

  await new Promise((done) => setTimeout(done, 10));
  writeFileSync(join(root, 'assets', 'big.js'), 'y'.repeat(4000));
  const second = await call(handler, '/assets/big.js', { encoding: 'gzip' });
  assert.equal(gunzipSync(Buffer.from(second.body, 'latin1')).toString(), 'y'.repeat(4000));
});

test('исчезнувший файл отдаётся как 404, а не ошибка', async (t) => {
  const root = makeSite(t);
  const handler = createStaticHandler(root);
  const file = join(root, 'assets', 'gone.js');
  writeFileSync(file, 'x');
  rmSync(file);
  const res = await call(handler, '/assets/gone.js');
  assert.equal(res.status, 404);
});
