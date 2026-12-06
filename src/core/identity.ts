/**
 * Идентификатор пользователя — часть адреса: /<token>. Токен не является
 * секретом (чувствительных данных нет), поэтому защита от подбора не нужна.
 */
export const PROFILE_TOKEN_LENGTH = 12;
export const PROFILE_TOKEN_ALPHABET = '23456789abcdefghjklmnpqrstuvwxyz';
export const PROFILE_TOKEN_PATTERN = `[${PROFILE_TOKEN_ALPHABET}]{${PROFILE_TOKEN_LENGTH}}`;

/** Неактивный профиль удаляется целиком через 90 дней. */
export const PROFILE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export const NICK_MAX_LENGTH = 20;

export function isProfileToken(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== PROFILE_TOKEN_LENGTH) return false;
  for (const char of value) {
    if (!PROFILE_TOKEN_ALPHABET.includes(char)) return false;
  }
  return true;
}

export function generateProfileToken(bytes?: Uint8Array): string {
  const source =
    bytes ??
    (() => {
      const buffer = new Uint8Array(PROFILE_TOKEN_LENGTH);
      crypto.getRandomValues(buffer);
      return buffer;
    })();
  let token = '';
  // Алфавит — 32 символа, поэтому 5 младших бит дают равномерное распределение.
  for (let index = 0; index < PROFILE_TOKEN_LENGTH; index += 1) {
    token += PROFILE_TOKEN_ALPHABET[(source[index] ?? 0) & 0b11111];
  }
  return token;
}

/** Возвращает нормализованный ник или null, если значение недопустимо. */
export function normalizeNick(value: string): string | null {
  const nick = value.replace(/\s+/g, ' ').trim();
  if (nick.length < 2 || nick.length > NICK_MAX_LENGTH) return null;
  if (!/^[\p{L}\p{N} _.-]+$/u.test(nick)) return null;
  return nick;
}

/** Ник по умолчанию, чтобы профиль был подписан до того, как его задали. */
export function defaultNick(token: string): string {
  return `Игрок ${token.slice(0, 4).toUpperCase()}`;
}

export function profileExpiresAt(lastSeenAt: number): number {
  return lastSeenAt + PROFILE_TTL_MS;
}

export function isProfileExpired(lastSeenAt: number, now: number = Date.now()): boolean {
  return profileExpiresAt(lastSeenAt) <= now;
}

export function daysUntilExpiry(lastSeenAt: number, now: number = Date.now()): number {
  return Math.max(0, Math.ceil((profileExpiresAt(lastSeenAt) - now) / (24 * 60 * 60 * 1000)));
}
