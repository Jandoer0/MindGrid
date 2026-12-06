import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiHandler, PROFILE_TTL_MS } from './api.mjs';
import { createStore, openDatabase } from './db.mjs';
import { HttpError, sendJson } from './http.mjs';
import { createMatchService } from './matches.mjs';
import { createStaticHandler } from './static.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const port = Number(process.env['PORT'] ?? 8080);
const host = process.env['HOST'] ?? '0.0.0.0';
const staticDir = process.env['STATIC_DIR'] ?? join(root, 'dist');
const dataDir = process.env['DATA_DIR'] ?? join(root, 'data');

const store = createStore(openDatabase(dataDir));
const matches = createMatchService(store);
const handleApi = createApiHandler({ store, matches });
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

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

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
});

server.listen(port, host, () => {
  console.log(`MindGrid server: http://${host}:${port}, static: ${staticDir}`);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
