import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import type { Difficulty } from '../core/types';
import { createSession } from './createSession';
import { pathFor, pushPath, readLocation, type ParsedLocation, type Route } from './routing';
import { ProfileContext, type ProfileContextValue } from './profile';
import { reconcileProfile, syncNick } from './sync';
import { BottomNav } from '../components/BottomNav';
import { CatalogScreen } from '../screens/CatalogScreen';
import { GameScreen } from '../screens/GameScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { MultiplayerScreen } from '../screens/MultiplayerScreen';
import { ChessOnlineScreen } from '../screens/ChessOnlineScreen';
import { GameLobbyScreen } from '../screens/GameLobbyScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { StatsScreen } from '../screens/StatsScreen';
import { registry } from '../puzzles/registry';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  readThemeHint,
  saveSettings,
  writeThemeHint,
  type AppSettings,
  type ThemePreference,
} from '../storage/settings';
import {
  renameProfile,
  resolveProfile,
  startFreshProfile,
  touchProfile,
  type StoredProfile,
} from '../storage/profiles';
import { playClick, setSoundEnabled } from './sound';

export function App() {
  const [entry, setEntry] = useState<ParsedLocation>(() =>
    readLocation(window.location.pathname),
  );
  const [profile, setProfile] = useState<StoredProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => ({
    theme: readThemeHint() ?? DEFAULT_SETTINGS.theme,
    sound: DEFAULT_SETTINGS.sound,
  }));
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false,
  );
  const [offlineReady, setOfflineReady] = useState(false);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [swOfflineReady, setSwOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onOfflineReady() {
      setOfflineReady(true);
    },
  });

  // Профиль из адреса, сохранённый ранее или новый.
  // undefined — профиль ещё не запрашивали; null — запрашивали адрес без токена.
  const loadedToken = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    // Отметка ставится только после успешной загрузки: StrictMode в разработке
    // монтирует эффект дважды, и преждевременная отметка оставила бы профиль пустым.
    if (loadedToken.current === entry.token) return undefined;
    const requested = entry.token;
    let alive = true;
    resolveProfile(entry.token)
      .then(async (resolved) => {
        if (!alive) return;
        setProfile(resolved.profile);
        // Сверка с сервером не должна отменяться из-за смены состояния профиля.
        const synced = await reconcileProfile(resolved.profile).catch(
          () => resolved.profile,
        );
        if (alive) {
          loadedToken.current = requested;
          setProfile(synced);
        }
      })
      .catch(() => {
        if (alive) setProfileError('Не удалось открыть профиль в этом браузере.');
      });
    return () => {
      alive = false;
    };
  }, [entry.token]);

  // Токен в адресе приводится к активному профилю (первый запуск, ротация).
  useEffect(() => {
    if (!profile || entry.token === profile.token) return;
    const next: ParsedLocation = { token: profile.token, route: entry.route };
    pushPath(pathFor(profile.token, entry.route), true);
    setEntry(next);
  }, [profile, entry]);

  useEffect(() => {
    const onPopState = () => setEntry(readLocation(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Сообщение о готовности к офлайну не должно висеть поверх интерфейса.
  useEffect(() => {
    if (!offlineReady && !swOfflineReady) return undefined;
    const timer = window.setTimeout(() => {
      setOfflineReady(false);
      setSwOfflineReady(false);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [offlineReady, swOfflineReady, setSwOfflineReady]);

  useEffect(() => {
    loadSettings()
      .then(setSettings)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSystemDark(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'system') root.removeAttribute('data-theme');
    else root.dataset['theme'] = settings.theme;
    // Загруженная из IndexedDB тема попадает в синхронный дубликат,
    // чтобы следующий запуск не мигал светлым фоном.
    writeThemeHint(settings.theme);
  }, [settings.theme]);

  const effectiveDark =
    settings.theme === 'dark' || (settings.theme === 'system' && systemDark);

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', effectiveDark ? '#171614' : '#f7f4ef');
  }, [effectiveDark]);

  // Отметка визита: по ней работает ротация неактивных профилей.
  useEffect(() => {
    if (!profile) return;
    const markSeen = () => {
      if (document.visibilityState !== 'visible') return;
      touchProfile(profile)
        .then(setProfile)
        .catch(() => undefined);
    };
    const timer = window.setInterval(markSeen, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', markSeen);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', markSeen);
    };
  }, [profile]);

  const route = entry.route;
  const go = useCallback(
    (next: Route) => {
      if (!profile) return;
      pushPath(pathFor(profile.token, next));
      setEntry({ token: profile.token, route: next });
    },
    [profile],
  );

  const handleCreate = useCallback(
    async (
      puzzleType: string,
      difficulty: Difficulty,
      options?: Readonly<Record<string, string>>,
    ) => {
      const id = await createSession(puzzleType, difficulty, options);
      go({ name: 'play', sessionId: id });
    },
    [go],
  );

  const changeTheme = useCallback(
    (theme: ThemePreference) => {
      setSettings((current) => {
        const next = { ...current, theme };
        saveSettings(next).catch(() => undefined);
        return next;
      });
    },
    [],
  );

  const changeSound = useCallback((sound: boolean) => {
    setSettings((current) => {
      const next = { ...current, sound };
      saveSettings(next).catch(() => undefined);
      return next;
    });
  }, []);

  // Звук включён/выключен глобально: обработчики событий читают этот флаг.
  useEffect(() => {
    setSoundEnabled(settings.sound);
  }, [settings.sound]);

  // Щелчок для любой кнопки интерфейса; поле боя озвучивает свои жесты само.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const control = target.closest('button, a[href], [role="button"]');
      if (!control) return;
      if (control.closest('.bs-board')) return;
      if (control instanceof HTMLButtonElement && control.disabled) return;
      if (control.getAttribute('aria-disabled') === 'true') return;
      playClick();
    };
    window.addEventListener('click', onClick);
    return () => window.removeEventListener('click', onClick);
  }, []);

  const startFresh = useCallback(async () => {
    const fresh = await startFreshProfile();
    setProfile(fresh);
    setEntry({ token: fresh.token, route: { name: 'profile' } });
    pushPath(pathFor(fresh.token, { name: 'profile' }), true);
  }, []);

  const profileValue = useMemo<ProfileContextValue | null>(() => {
    if (!profile) return null;
    return {
      profile,
      link: `${window.location.origin}/${profile.token}`,
      updateNick: async (nick: string) => {
        try {
          const renamed = await renameProfile(profile, nick);
          setProfile(renamed);
          syncNick(renamed.token, renamed.nick);
          return null;
        } catch {
          return 'Ник: 2–20 символов, буквы, цифры, пробел, точка, дефис, подчёркивание.';
        }
      },
      startFresh,
    };
  }, [profile, startFresh]);

  let content: ReactNode;
  if (!profile || !profileValue) {
    content = (
      <div className="screen screen--center" aria-live="polite">
        {profileError ? (
          <p className="notice notice--error" role="alert">
            {profileError}
          </p>
        ) : (
          <p className="muted">Открываем профиль…</p>
        )}
      </div>
    );
  } else {
    switch (route.name) {
      case 'play':
        content = (
          <GameScreen
            key={route.sessionId}
            sessionId={route.sessionId}
            onExit={() => go({ name: 'catalog' })}
            onCreate={handleCreate}
          />
        );
        break;
      case 'stats':
        content = <StatsScreen />;
        break;
      case 'settings':
        content = (
          <SettingsScreen
            settings={settings}
            onChange={changeTheme}
            onSoundChange={changeSound}
          />
        );
        break;
      case 'profile':
        content = <ProfileScreen />;
        break;
      case 'online':
        content =
          route.game === 'chess' ? (
            <ChessOnlineScreen onExit={() => go({ name: 'catalog' })} />
          ) : (
            <MultiplayerScreen onExit={() => go({ name: 'catalog' })} />
          );
        break;
      case 'game':
        content = (
          <GameLobbyScreen
            key={route.puzzleType}
            puzzleType={route.puzzleType}
            onBack={() => go({ name: 'catalog' })}
            onStart={handleCreate}
            onContinue={(sessionId) => go({ name: 'play', sessionId })}
            onPlayOnline={() => go({ name: 'online', game: route.puzzleType })}
          />
        );
        break;
      default:
        content = (
          <CatalogScreen
            registry={registry}
            onOpen={(puzzleType) => go({ name: 'game', puzzleType })}
          />
        );
    }
  }

  return (
    <ProfileContext.Provider value={profileValue}>
      <div className="app-shell">
        <main className={`app-main${route.name === 'play' ? ' app-main--game' : ''}`}>
          {content}
        </main>
        {profileValue && route.name !== 'play' && route.name !== 'online' ? (
          <BottomNav route={route} onNavigate={go} />
        ) : null}

        {needRefresh ? (
          <div className="toast toast--update" role="status">
            <span>Доступна новая версия. Текущая партия сохранена.</span>
            <div className="toast-actions">
              <button
                type="button"
                className="button button--small button--primary"
                onClick={() => void updateServiceWorker(true)}
              >
                Обновить
              </button>
              <button
                type="button"
                className="button button--small button--ghost"
                onClick={() => setNeedRefresh(false)}
              >
                Позже
              </button>
            </div>
          </div>
        ) : null}

        {offlineReady || swOfflineReady ? (
          <div className="toast" role="status">
            <span>Приложение готово работать без сети.</span>
            <button
              type="button"
              className="icon-button"
              aria-label="Закрыть уведомление"
              onClick={() => {
                setOfflineReady(false);
                setSwOfflineReady(false);
              }}
            >
              ✕
            </button>
          </div>
        ) : null}
      </div>
    </ProfileContext.Provider>
  );
}
