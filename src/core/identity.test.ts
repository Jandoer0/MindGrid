import { describe, expect, it } from 'vitest';
import {
  PROFILE_TTL_MS,
  defaultNick,
  daysUntilExpiry,
  generateProfileToken,
  isProfileExpired,
  isProfileToken,
  normalizeNick,
} from './identity';

const DAY = 24 * 60 * 60 * 1000;

describe('токен профиля', () => {
  it('генерирует токен из безопасного алфавита нужной длины', () => {
    const token = generateProfileToken();
    expect(token).toHaveLength(12);
    expect(isProfileToken(token)).toBe(true);
  });

  it('различает пользователей и отвергает мусор', () => {
    expect(generateProfileToken()).not.toBe(generateProfileToken());
    for (const value of ['', 'ABC', '0123456789ab', 'abcdefghijko', null, 42]) {
      expect(isProfileToken(value)).toBe(false);
    }
  });

  it('детерминирован при переданных байтах', () => {
    const bytes = new Uint8Array(12).fill(255);
    expect(generateProfileToken(bytes)).toBe('zzzzzzzzzzzz');
  });
});

describe('ник', () => {
  it('нормализует пробелы и допускает кириллицу', () => {
    expect(normalizeNick('  Иван   Петров ')).toBe('Иван Петров');
    expect(normalizeNick('player_01')).toBe('player_01');
  });

  it('отклоняет слишком короткие, длинные и недопустимые ники', () => {
    expect(normalizeNick('a')).toBeNull();
    expect(normalizeNick('x'.repeat(21))).toBeNull();
    expect(normalizeNick('<script>')).toBeNull();
  });

  it('подписывает профиль по умолчанию', () => {
    expect(defaultNick('abcd23456789')).toBe('Игрок ABCD');
  });
});

describe('ротация профиля', () => {
  const now = 1_700_000_000_000;

  it('профиль жив 90 дней и истекает на следующий', () => {
    expect(isProfileExpired(now, now + PROFILE_TTL_MS - 1)).toBe(false);
    expect(isProfileExpired(now, now + PROFILE_TTL_MS)).toBe(true);
  });

  it('считает оставшиеся дни', () => {
    expect(daysUntilExpiry(now, now)).toBe(90);
    expect(daysUntilExpiry(now, now + 89 * DAY)).toBe(1);
    expect(daysUntilExpiry(now, now + 365 * DAY)).toBe(0);
  });
});
