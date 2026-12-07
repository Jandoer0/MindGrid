import {
  HttpError,
  defaultNick,
  normalizeNick,
  readJsonBody,
  requireToken,
  sendJson,
  sendNoContent,
} from './http.mjs';
import { matchView } from './matches.mjs';
import { isOnlineGame } from './games/index.mjs';

export const PROFILE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

const GAMES = new Set(['shikaku', 'battleship', 'chess']);
const DIFFICULTIES = new Set(['easy', 'medium', 'hard']);
const MAX_SCORE = 1_000_000;

/** Игра из запроса: по умолчанию морской бой, как было до шахмат. */
function onlineGame(value) {
  const game = typeof value === 'string' && value ? value : 'battleship';
  if (!isOnlineGame(game)) throw new HttpError(400, 'Неизвестная сетевая игра', 'bad-game');
  return game;
}

function presentProfile(profile) {
  return {
    token: profile.token,
    nick: profile.nick,
    createdAt: Number(profile.created_at),
    lastSeenAt: Number(profile.last_seen_at),
    expiresAt: Number(profile.last_seen_at) + PROFILE_TTL_MS,
  };
}

function parseIntInRange(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

export function createApiHandler({ store, matches, chess }) {
  // Один матч — немного живых подписок: лишние соединения не должны
  // бесконечно занимать память и интервалы.
  const SSE_LIMIT = 4;
  const streams = new Map();

  function openStream(matchId) {
    const count = streams.get(matchId) ?? 0;
    if (count >= SSE_LIMIT) return null;
    streams.set(matchId, count + 1);
    return () => {
      const left = (streams.get(matchId) ?? 1) - 1;
      if (left <= 0) streams.delete(matchId);
      else streams.set(matchId, left);
    };
  }
  function ensureProfile(token) {
    const now = Date.now();
    const profile = store.getProfile(token);
    if (!profile) return store.createProfile(token, defaultNick(token), now);
    store.touchProfile(token, now);
    return store.getProfile(token);
  }

  function profileOf(token) {
    requireToken(token);
    return ensureProfile(token);
  }

  function leaderboard(url) {
    const game = url.searchParams.get('game') ?? 'battleship';
    if (!GAMES.has(game)) throw new HttpError(400, 'Неизвестная игра', 'bad-game');
    const rawLimit = Number.parseInt(String(url.searchParams.get('limit') ?? ''), 10);
    const limit = Number.isInteger(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 20;
    return { game, rows: store.leaderboard(game, limit) };
  }

  function addResult(token, body) {
    const profile = profileOf(token);
    const id = typeof body.id === 'string' ? body.id.slice(0, 64) : '';
    const game = String(body.game ?? '');
    const difficulty = String(body.difficulty ?? '');
    if (!id) throw new HttpError(400, 'Нет идентификатора результата', 'bad-id');
    if (!GAMES.has(game)) throw new HttpError(400, 'Неизвестная игра', 'bad-game');
    if (!DIFFICULTIES.has(difficulty)) {
      throw new HttpError(400, 'Неизвестная сложность', 'bad-difficulty');
    }
    if (!parseIntInRange(body.score, 0, MAX_SCORE)) {
      throw new HttpError(400, 'Неверные очки', 'bad-score');
    }
    if (!parseIntInRange(body.durationMs, 0, 24 * 60 * 60 * 1000)) {
      throw new HttpError(400, 'Неверное время', 'bad-duration');
    }
    store.addResult({
      id,
      token: profile.token,
      game,
      difficulty,
      score: body.score,
      durationMs: body.durationMs,
      finishedAt: Number.isFinite(body.finishedAt) ? Number(body.finishedAt) : Date.now(),
    });
    return { ok: true, rank: store.rankOf(game, profile.token) };
  }

  function profileStats(token) {
    const profile = profileOf(token);
    const games = store.statsFor(profile.token).map((row) => ({
      ...row,
      rank: store.rankOf(row.game, profile.token),
    }));
    return { profile: presentProfile(profile), games };
  }

  async function streamMatch(req, res, matchId, token) {
    const match = matches.get(matchId);
    matchView(match, token);
    const release = openStream(matchId);
    if (!release) {
      throw new HttpError(429, 'Слишком много подписок на матч', 'too-many-streams');
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    const push = () => {
      const current = store.getMatch(matchId);
      if (!current) return;
      try {
        res.write(
          `event: state\ndata: ${JSON.stringify(matchView(current, token))}\n\n`,
        );
      } catch {
        // Соединение уже закрыто, отписка произойдёт по close.
      }
    };
    push();
    const unsubscribe = matches.subscribe(matchId, push);
    const heartbeat = setInterval(() => {
      if (res.writableEnded) return;
      try {
        res.write(': keep-alive\n\n');
      } catch {
        // Соединение закрылось между тиками — отписка сработает по close.
      }
    }, 20_000);
    heartbeat.unref?.();
    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
      release();
    });
  }

  return async function handleApi(req, res, url) {
    const segments = url.pathname.split('/').filter(Boolean);
    const method = req.method ?? 'GET';

    if (segments[1] === 'engine' && segments[2] === 'status' && method === 'GET') {
      sendJson(res, 200, chess.status());
      return true;
    }

    if (segments[1] === 'chess' && segments[2] === 'move' && method === 'POST') {
      const body = await readJsonBody(req);
      const token = requireToken(body.token);
      ensureProfile(token);
      sendJson(
        res,
        200,
        await chess.move({
          moves: body.moves,
          playerColor: body.color,
          difficulty: body.difficulty,
        }),
      );
      return true;
    }

    if (segments[1] === 'leaderboard' && segments.length === 2 && method === 'GET') {
      sendJson(res, 200, leaderboard(url));
      return true;
    }

    if (segments[1] === 'match') {
      if (segments[2] === 'queue') {
        if (method === 'POST') {
          const body = await readJsonBody(req);
          const token = requireToken(body.token);
          ensureProfile(token);
          sendJson(res, 200, matches.enqueue(token, onlineGame(body.game)));
          return true;
        }
        if (method === 'DELETE') {
          const token = requireToken(url.searchParams.get('token'));
          matches.dequeue(token, onlineGame(url.searchParams.get('game')));
          sendNoContent(res);
          return true;
        }
        throw new HttpError(405, 'Метод не поддерживается', 'method-not-allowed');
      }

      if (segments[2] === 'active' && method === 'GET') {
        const token = requireToken(url.searchParams.get('token'));
        sendJson(res, 200, { match: matches.active(token, onlineGame(url.searchParams.get('game'))) });
        return true;
      }

      const matchId = segments[2];
      if (matchId && segments.length === 3 && method === 'GET') {
        const token = requireToken(url.searchParams.get('token'));
        sendJson(res, 200, matchView(matches.get(matchId), token));
        return true;
      }

      if (matchId && segments[3] === 'events' && method === 'GET') {
        const token = requireToken(url.searchParams.get('token'));
        await streamMatch(req, res, matchId, token);
        return true;
      }

      if (matchId && segments[3] === 'fleet' && method === 'POST') {
        const body = await readJsonBody(req);
        const token = requireToken(body.token);
        ensureProfile(token);
        sendJson(res, 200, matches.submitFleet(matchId, token, body.fleet));
        return true;
      }

      if (matchId && segments[3] === 'shot' && method === 'POST') {
        const body = await readJsonBody(req);
        const token = requireToken(body.token);
        ensureProfile(token);
        sendJson(res, 200, matches.fire(matchId, token, body.x, body.y));
        return true;
      }

      if (matchId && segments[3] === 'action' && method === 'POST') {
        const body = await readJsonBody(req);
        const token = requireToken(body.token);
        ensureProfile(token);
        if (typeof body.type !== 'string') {
          throw new HttpError(400, 'Нет типа действия', 'bad-action');
        }
        sendJson(res, 200, matches.action(matchId, token, body.type, body));
        return true;
      }

      if (matchId && segments[3] === 'leave' && method === 'POST') {
        const body = await readJsonBody(req);
        const token = requireToken(body.token);
        ensureProfile(token);
        sendJson(res, 200, matches.leave(matchId, token));
        return true;
      }

      if (segments[2] === 'active') {
        throw new HttpError(405, 'Метод не поддерживается', 'method-not-allowed');
      }
    }

    if (segments[1] === 'profile' && segments[2]) {
      const token = segments[2];
      if (segments.length === 3 && method === 'GET') {
        sendJson(res, 200, { profile: presentProfile(profileOf(token)) });
        return true;
      }
      if (segments.length === 3 && method === 'PATCH') {
        const body = await readJsonBody(req);
        const nick = normalizeNick(body.nick);
        if (!nick) throw new HttpError(400, 'Недопустимый ник', 'bad-nick');
        const profile = profileOf(token);
        store.renameProfile(profile.token, nick);
        sendJson(res, 200, { profile: presentProfile(store.getProfile(profile.token)) });
        return true;
      }
      if (segments[3] === 'results' && method === 'POST') {
        const body = await readJsonBody(req);
        sendJson(res, 200, addResult(token, body));
        return true;
      }
      if (segments[3] === 'stats' && method === 'GET') {
        sendJson(res, 200, profileStats(token));
        return true;
      }
    }

    throw new HttpError(404, 'Не найдено', 'not-found');
  };
}
