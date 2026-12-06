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

function cacheControl(pathname) {
  if (pathname.startsWith('/assets/')) return 'public, max-age=31536000, immutable';
  if (pathname.startsWith('/icons/')) return 'public, max-age=604800';
  return 'no-cache';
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
  return target;
}

function fileSize(path) {
  try {
    const stats = statSync(path);
    return stats.isFile() ? stats.size : null;
  } catch {
    return null;
  }
}

export function createStaticHandler(rootDir) {
  const root = resolve(rootDir);
  const indexFile = join(root, 'index.html');

  return function serveStatic(req, res, pathname) {
    const candidate = resolveFile(root, pathname === '/' ? '/index.html' : pathname);
    let file = candidate && fileSize(candidate) !== null ? candidate : null;

    // Адреса вида /<token>/stats — клиентские маршруты: отдаём index.html.
    if (!file) {
      const wantsHtml =
        (req.headers.accept ?? '').includes('text/html') || req.method === 'HEAD';
      if (extname(pathname) === '' && wantsHtml && fileSize(indexFile) !== null) {
        file = indexFile;
      }
    }

    if (!file) {
      res.writeHead(404, { ...BASE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found\n');
      return;
    }

    const extension = extname(file);
    const size = fileSize(file) ?? 0;
    const headers = {
      ...BASE_HEADERS,
      'Content-Type': TYPES[extension] ?? 'application/octet-stream',
      'Cache-Control': cacheControl(pathname),
    };

    const acceptsGzip = (req.headers['accept-encoding'] ?? '').includes('gzip');
    if (acceptsGzip && COMPRESSIBLE.has(extension) && size > 1024 && size < 2_000_000) {
      const compressed = gzipSync(readFileSync(file), { level: 6 });
      headers['Content-Encoding'] = 'gzip';
      headers['Content-Length'] = compressed.length;
      headers['Vary'] = 'Accept-Encoding';
      res.writeHead(200, headers);
      res.end(req.method === 'HEAD' ? undefined : compressed);
      return;
    }

    headers['Content-Length'] = size;
    res.writeHead(200, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    createReadStream(file).pipe(res);
  };
}
