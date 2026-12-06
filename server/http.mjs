export class HttpError extends Error {
  constructor(status, message, code = 'request-failed') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

export function sendNoContent(res) {
  res.writeHead(204, { 'Cache-Control': 'no-store' });
  res.end();
}

export async function readJsonBody(req, limit = 64 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, 'Слишком большой запрос', 'too-large');
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('not an object');
    }
    return parsed;
  } catch {
    throw new HttpError(400, 'Некорректный JSON', 'invalid-json');
  }
}

const TOKEN_PATTERN = /^[23456789abcdefghjklmnpqrstuvwxyz]{12}$/;

export function isToken(value) {
  return typeof value === 'string' && TOKEN_PATTERN.test(value);
}

export function requireToken(value) {
  if (!isToken(value)) throw new HttpError(400, 'Неверный идентификатор', 'bad-token');
  return value;
}

export function normalizeNick(value) {
  if (typeof value !== 'string') return null;
  const nick = value.replace(/\s+/g, ' ').trim();
  if (nick.length < 2 || nick.length > 20) return null;
  if (!/^[\p{L}\p{N} _.-]+$/u.test(nick)) return null;
  return nick;
}

export function defaultNick(token) {
  return `Игрок ${token.slice(0, 4).toUpperCase()}`;
}
