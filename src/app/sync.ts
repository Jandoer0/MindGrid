import { defaultNick } from '../core/identity';
import type { Difficulty } from '../core/types';
import { renameProfile, type StoredProfile } from '../storage/profiles';
import {
  fetchProfile,
  fetchProfileStats,
  submitResult,
  updateRemoteNick,
  type RemoteGameStats,
} from './api';

/**
 * Сверка профиля с сервером. Локальный ник считается намеренным, если он
 * отличается от сгенерированного: тогда он уходит на сервер, иначе берём серверный.
 */
export async function reconcileProfile(profile: StoredProfile): Promise<StoredProfile> {
  const remote = (await fetchProfile(profile.token)).profile;
  const localIsCustom = profile.nick !== defaultNick(profile.token);
  if (localIsCustom && remote.nick !== profile.nick) {
    await updateRemoteNick(profile.token, profile.nick);
    return profile;
  }
  if (!localIsCustom && remote.nick !== profile.nick) {
    return renameProfile(profile, remote.nick);
  }
  return profile;
}

export function syncNick(token: string, nick: string): void {
  updateRemoteNick(token, nick).catch(() => undefined);
}

function resultId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface CompletionReport {
  readonly token: string;
  readonly game: string;
  readonly difficulty: Difficulty;
  readonly score: number;
  readonly durationMs: number;
}

/** Отправка результата не должна влиять на игру: ошибки сети игнорируются. */
export function reportCompletion(report: CompletionReport): void {
  submitResult(report.token, {
    id: resultId(),
    game: report.game,
    difficulty: report.difficulty,
    score: report.score,
    durationMs: Math.max(0, Math.round(report.durationMs)),
    finishedAt: Date.now(),
  }).catch(() => undefined);
}

export async function loadRemoteStats(token: string): Promise<RemoteGameStats[]> {
  const data = await fetchProfileStats(token);
  return data.games;
}
