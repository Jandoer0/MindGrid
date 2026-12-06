import { createContext, useContext } from 'react';
import type { StoredProfile } from '../storage/profiles';

export interface ProfileContextValue {
  readonly profile: StoredProfile;
  /** Абсолютная ссылка вида https://host/<token>. */
  readonly link: string;
  /** Возвращает текст ошибки или null при успехе. */
  updateNick(nick: string): Promise<string | null>;
  startFresh(): Promise<void>;
}

export const ProfileContext = createContext<ProfileContextValue | null>(null);

export function useProfile(): ProfileContextValue {
  const value = useContext(ProfileContext);
  if (!value) throw new Error('useProfile вызван вне ProfileContext');
  return value;
}
