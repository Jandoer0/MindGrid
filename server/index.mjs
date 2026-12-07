import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiHandler, PROFILE_TTL_MS } from './api.mjs';
import { createStore, openDatabase } from './db.mjs';
import { HttpError, sendJson } from './http.mjs';
import { createMatchService } from './matches.mjs';
import { createChessService } from './chess.mjs';
import { createChessEngine } from './engines/index.mjs';
import { createStaticHandler } from './static.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const port = Number(process.env['PORT'] ?? 8080);
const host = process.env['HOST'] ?? '0.0.0.0';
const staticDir = process.env['STATIC_DIR'] ?? join(root, 'dist');
const dataDir = process.env['DATA_DIR'] ?? join(root, 'data');

const store = createStore(openDatabase(dataDir));
const matches = createMatchService(store);
const engine = createChessEngine();
const chess = createChessService({ engine });
const handleApi = createApiHandler({ store, matches, chess });
const serveStatic = createStaticHandler(staticDir);

function purgeInactiveProfiles() {
  const cutoff = Date.now() - PROFILE_TTL_MS;
  const tokens = store.expiredProfiles(cutoff);
  for (const token of tokens) store.deleteProfile(token);
  if (tokens.length > 0) {
    console.log(`[retention] удалено профилей: ${tokens.length}`);
  }
}

purgeInactiveProfiles();
setInterval(purgeInactiveProfiles, 6 * 60 * 60 * 1000).unref();

// Заголовок Host приходит от клиента и может быть любым: невалидный Host
// не должен бросать исключение из обработчика запроса.
function parseRequestUrl(req) {
  const host = req.headers.host ?? 'localhost';
  try {
    return new URL(req.url ?? '/', `http://${host}`);
  } catch {
    return null;
  }
}

async function handleRequest(req, res) {
  const url = parseRequestUrl(req);
  if (!url) {
    sendJson(res, 400, { error: 'bad-host', message: 'Некорректный адрес запроса' });
    return;
  }

  if (url.pathname === '/healthz') {
    res.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end('ok\n');
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    try {
      const handled = await handleApi(req, res, url);
      if (!handled) throw new HttpError(404, 'Не найдено', 'not-found');
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500;
      const code = error instanceof HttpError ? error.code : 'internal';
      if (status >= 500) console.error('[api]', error);
      if (!res.headersSent) {
        sendJson(res, status, { error: code, message: error instanceof Error ? error.message : 'Ошибка' });
      } else {
        res.end();
      }
    }
    return;
  }

  serveStatic(req, res, url.pathname);
}

const server = createServer(async (req, res) => {
  try {
    await handleRequest(req, res);
  } catch (error) {
    console.error('[request]', error);
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'internal', message: 'Внутренняя ошибка' });
    } else {
      res.destroy();
    }
  }
});

// Ошибка одного запроса не должна останавливать сервер: матчи и SSE живут
// в этом же процессе.
process.on('unhandledRejection', (reason) => console.error('[unhandledRejection]', reason));
process.on('uncaughtException', (error) => console.error('[uncaughtException]', error));

server.listen(port, host, () => {
  console.log(`MindGrid server: http://${host}:${port}, static: ${staticDir}`);
});

function shutdown() {
  engine.close().catch(() => undefined);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
