import { createReadStream, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const COMPRESSIBLE = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.webmanifest',
  '.svg',
  '.txt',
]);

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
};

// Ограниченный кеш сжатых файлов: сборка меняет mtime, поэтому ключ включает его.
const GZIP_CACHE_LIMIT = 32;
const gzipCache = new Map();

function cacheControl(relative, isIndex) {
  if (isIndex) return 'no-cache';
  if (relative.startsWith('assets/')) return 'public, max-age=31536000, immutable';
  if (relative.startsWith('icons/')) return 'public, max-age=604800';
  return 'no-cache';
}

function fileInfo(path) {
  try {
    const stats = statSync(path);
    return stats.isFile() ? { size: stats.size, mtimeMs: stats.mtimeMs } : null;
  } catch {
    return null;
  }
}

function resolveFile(root, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const relative = normalize(decoded).replace(/^[/\\]+/, '');
  const target = resolve(join(root, relative));
  if (target !== root && !target.startsWith(root + sep)) return null;
  return { target, relative: relative.split(sep).join('/') };
}

function compress(file, info) {
  const cached = gzipCache.get(file);
  if (cached && cached.mtimeMs === info.mtimeMs && cached.size === info.size) {
    return cached.body;
  }
  const body = gzipSync(readFileSync(file), { level: 6 });
  if (gzipCache.size >= GZIP_CACHE_LIMIT) {
    const oldest = gzipCache.keys().next().value;
    if (oldest !== undefined) gzipCache.delete(oldest);
  }
  gzipCache.set(file, { mtimeMs: info.mtimeMs, size: info.size, body });
  return body;
}

export function createStaticHandler(rootDir) {
  const root = resolve(rootDir);
  const indexFile = join(root, 'index.html');

  return function serveStatic(req, res, pathname) {
    const resolved = resolveFile(root, pathname === '/' ? '/index.html' : pathname);
    const resolvedInfo = resolved ? fileInfo(resolved.target) : null;
    let file = resolved && resolvedInfo ? resolved : null;
    let info = resolvedInfo;
    let isIndex = pathname === '/' || pathname === '/index.html';

    // Адреса вида /<token>/stats — клиентские маршруты: отдаём index.html.
    if (!file) {
      const wantsHtml =
        req.method === 'GET' && (req.headers.accept ?? '').includes('text/html');
      const indexInfo = fileInfo(indexFile);
      if (extname(pathname) === '' && wantsHtml && indexInfo) {
        file = { target: indexFile, relative: 'index.html' };
        info = indexInfo;
        isIndex = true;
      }
    }

    if (!file || !info) {
      res.writeHead(404, {
        ...BASE_HEADERS,
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end('Not found\n');
      return;
    }

    const extension = extname(file.target);
    const headers = {
      ...BASE_HEADERS,
      'Content-Type': TYPES[extension] ?? 'application/octet-stream',
      'Cache-Control': cacheControl(file.relative, isIndex),
    };

    const acceptsGzip = (req.headers['accept-encoding'] ?? '').includes('gzip');
    if (acceptsGzip && COMPRESSIBLE.has(extension) && info.size > 1024 && info.size < 2_000_000) {
      let compressed;
      try {
        compressed = compress(file.target, info);
      } catch {
        res.writeHead(500, { ...BASE_HEADERS, 'Cache-Control': 'no-store' });
        res.end('Internal error\n');
        return;
      }
      headers['Content-Encoding'] = 'gzip';
      headers['Content-Length'] = compressed.length;
      headers['Vary'] = 'Accept-Encoding';
      res.writeHead(200, headers);
      res.end(req.method === 'HEAD' ? undefined : compressed);
      return;
    }

    headers['Content-Length'] = info.size;
    res.writeHead(200, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = createReadStream(file.target);
    // Файл мог исчезнуть между stat и чтением: без обработчика ошибка
    // потока роняла бы весь процесс.
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500, { ...BASE_HEADERS, 'Cache-Control': 'no-store' });
        res.end('Internal error\n');
        return;
      }
      res.destroy();
    });
    stream.pipe(res);
  };
}
