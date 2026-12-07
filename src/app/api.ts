/**
 * Клиент API. Сеть не обязательна: все вызовы бросают ошибку при недоступности
 * сервера, а вызывающий код решает, что показать. Приложение остаётся офлайн.
 */
const BASE = '/api';
const TIMEOUT_MS = 8000;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    });
    if (!response.ok) {
      let code = 'http-error';
      let message = `Ошибка ${response.status}`;
      try {
        const data = (await response.json()) as { error?: string; message?: string };
        code = data.error ?? code;
        message = data.message ?? message;
      } catch {
        // Тело ответа не JSON — оставляем статус.
      }
      throw new ApiError(response.status, code, message);
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

export interface RemoteProfile {
  readonly token: string;
  readonly nick: string;
  readonly createdAt: number;
  readonly lastSeenAt: number;
  readonly expiresAt: number;
}

export interface RemoteGameStats {
  readonly game: string;
  readonly games: number;
  readonly score: number;
  readonly best: number;
  readonly last: number;
  readonly rank: number;
}

export interface LeaderboardRow {
  readonly rank: number;
  readonly nick: string;
  readonly score: number;
  readonly games: number;
  readonly best: number;
}

export function fetchProfile(token: string): Promise<{ profile: RemoteProfile }> {
  return request(`/profile/${token}`);
}

export function updateRemoteNick(
  token: string,
  nick: string,
): Promise<{ profile: RemoteProfile }> {
  return request(`/profile/${token}`, {
    method: 'PATCH',
    body: JSON.stringify({ nick }),
  });
}

export function fetchProfileStats(token: string): Promise<{
  profile: RemoteProfile;
  games: RemoteGameStats[];
}> {
  return request(`/profile/${token}/stats`);
}

export function submitResult(
  token: string,
  result: {
    id: string;
    game: string;
    difficulty: string;
    score: number;
    durationMs: number;
    finishedAt: number;
  },
): Promise<{ ok: true; rank: number }> {
  return request(`/profile/${token}/results`, {
    method: 'POST',
    body: JSON.stringify(result),
  });
}

export function fetchLeaderboard(
  game: string,
  limit = 20,
): Promise<{ game: string; rows: LeaderboardRow[] }> {
  return request(`/leaderboard?game=${encodeURIComponent(game)}&limit=${limit}`);
}

export interface Shot {
  readonly x: number;
  readonly y: number;
  readonly outcome: 'miss' | 'hit' | 'sunk';
  readonly cells?: readonly (readonly [number, number])[];
}

export interface ShipSpec {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly horizontal: boolean;
}

export interface MatchView {
  readonly id: string;
  readonly game: string;
  readonly status: 'placing' | 'playing' | 'finished';
  readonly version: number;
  readonly you: 'a' | 'b';
  readonly youNick: string;
  readonly opponentNick: string;
  readonly yourTurn: boolean;
  readonly yourFleet: readonly ShipSpec[] | null;
  readonly yourShots: readonly Shot[];
  readonly incomingShots: readonly Shot[];
  readonly sunkYourShips: readonly (ShipSpec & { cells: readonly (readonly [number, number])[] })[];
  readonly winner: 'a' | 'b' | null;
  readonly youWon: boolean;
  /** Матч отменён: соперник не завершил расстановку вовремя. */
  readonly cancelled?: boolean;
}

export function enqueueMatch(token: string): Promise<{
  status: 'waiting' | 'matched';
  matchId?: string;
}> {
  return request('/match/queue', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

export function leaveQueue(token: string): Promise<void> {
  return request(`/match/queue?token=${encodeURIComponent(token)}`, { method: 'DELETE' });
}

export function fetchActiveMatch(
  token: string,
): Promise<{ match: MatchView | null }> {
  return request(`/match/active?token=${encodeURIComponent(token)}`);
}

export function fetchMatch(matchId: string, token: string): Promise<MatchView> {
  return request(`/match/${matchId}?token=${encodeURIComponent(token)}`);
}

export function submitFleet(
  matchId: string,
  token: string,
  fleet: readonly ShipSpec[],
): Promise<MatchView> {
  return request(`/match/${matchId}/fleet`, {
    method: 'POST',
    body: JSON.stringify({ token, fleet }),
  });
}

export function leaveMatch(matchId: string, token: string): Promise<{ ok: boolean }> {
  return request(`/match/${matchId}/leave`, {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

export function fireShot(
  matchId: string,
  token: string,
  x: number,
  y: number,
): Promise<MatchView> {
  return request(`/match/${matchId}/shot`, {
    method: 'POST',
    body: JSON.stringify({ token, x, y }),
  });
}

/** Поток состояния матча. Возвращает функцию отписки. */
export function subscribeMatch(
  matchId: string,
  token: string,
  onView: (view: MatchView) => void,
): () => void {
  const source = new EventSource(
    `${BASE}/match/${matchId}/events?token=${encodeURIComponent(token)}`,
  );
  // EventSource сам переподключается, но при постоянной ошибке (403/404/429)
  // это превращается в бесконечный поток запросов — закрываем после серии.
  let failures = 0;
  source.addEventListener('open', () => {
    failures = 0;
  });
  source.addEventListener('state', (event) => {
    try {
      onView(JSON.parse((event as MessageEvent<string>).data) as MatchView);
    } catch {
      // Повреждённое событие игнорируем: придёт следующее.
    }
  });
  source.addEventListener('error', () => {
    failures += 1;
    if (failures >= 5) source.close();
  });
  return () => source.close();
}

export interface EngineMoveReply {
  readonly uci: string;
  readonly from: string;
  readonly to: string;
  readonly promotion: string | null;
  readonly engine: string;
  readonly elapsedMs: number;
}

/** Ход компьютера в шахматах: позиция проверяется на сервере. */
export function requestEngineMove(input: {
  readonly token: string;
  readonly moves: readonly string[];
  readonly color: 'w' | 'b';
  readonly difficulty: string;
}): Promise<EngineMoveReply> {
  return request('/chess/move', {
    method: 'POST',
    body: JSON.stringify({
      token: input.token,
      moves: input.moves,
      color: input.color,
      difficulty: input.difficulty,
    }),
  });
}

export interface EngineStatus {
  readonly engine: string;
  readonly ready: boolean;
  readonly pending?: number;
  readonly busy?: number;
}

export function fetchEngineStatus(): Promise<EngineStatus> {
  return request('/engine/status');
}

export interface ChessMatchView {
  readonly id: string;
  readonly game: 'chess';
  readonly status: 'playing' | 'finished';
  readonly version: number;
  readonly you: 'a' | 'b';
  readonly youNick: string;
  readonly opponentNick: string;
  readonly yourColor: 'w' | 'b';
  readonly yourTurn: boolean;
  readonly moves: readonly string[];
  readonly yourDrawOffer: boolean;
  readonly incomingDrawOffer: boolean;
  readonly result: string | null;
  readonly endedBy: string | null;
  readonly youWon: boolean;
  readonly drew: boolean;
  readonly cancelled: boolean;
}

/** Очередь шахмат отдельная: сервер хранит её по типу игры. */
export function enqueueChessMatch(token: string): Promise<{
  status: 'waiting' | 'matched';
  matchId?: string;
}> {
  return request('/match/queue', {
    method: 'POST',
    body: JSON.stringify({ token, game: 'chess' }),
  });
}

export function leaveChessQueue(token: string): Promise<void> {
  return request(`/match/queue?token=${encodeURIComponent(token)}&game=chess`, {
    method: 'DELETE',
  });
}

export function fetchActiveChessMatch(
  token: string,
): Promise<{ match: ChessMatchView | null }> {
  return request(
    `/match/active?token=${encodeURIComponent(token)}&game=chess`,
  );
}

export function fetchChessMatch(matchId: string, token: string): Promise<ChessMatchView> {
  return request(`/match/${matchId}?token=${encodeURIComponent(token)}`);
}

export function chessAction(
  matchId: string,
  token: string,
  type: 'move' | 'draw',
  payload: { uci?: string; action?: 'offer' | 'accept' | 'decline' },
): Promise<ChessMatchView> {
  return request(`/match/${matchId}/action`, {
    method: 'POST',
    body: JSON.stringify({ token, type, ...payload }),
  });
}

export function subscribeChessMatch(
  matchId: string,
  token: string,
  onView: (view: ChessMatchView) => void,
): () => void {
  const source = new EventSource(
    `${BASE}/match/${matchId}/events?token=${encodeURIComponent(token)}`,
  );
  let failures = 0;
  source.addEventListener('open', () => {
    failures = 0;
  });
  source.addEventListener('state', (event) => {
    try {
      onView(JSON.parse((event as MessageEvent<string>).data) as ChessMatchView);
    } catch {
      // Повреждённое событие игнорируем: придёт следующее.
    }
  });
  source.addEventListener('error', () => {
    failures += 1;
    if (failures >= 5) source.close();
  });
  return () => source.close();
}
