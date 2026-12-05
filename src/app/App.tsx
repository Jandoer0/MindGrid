import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import type { Difficulty } from '../core/types';
import { createSession } from './createSession';
import { readRoute, routeHash, type Route } from './routing';
import { BottomNav } from '../components/BottomNav';
import { CatalogScreen } from '../screens/CatalogScreen';
import { GameScreen } from '../screens/GameScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { StatsScreen } from '../screens/StatsScreen';
import { registry } from '../puzzles/registry';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  type AppSettings,
  type ThemePreference,
} from '../storage/settings';

export function App() {
  const [route, setRoute] = useState<Route>(() => readRoute(window.location.hash));
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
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

  useEffect(() => {
    const onHashChange = () => setRoute(readRoute(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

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
  }, [settings.theme]);

  const effectiveDark =
    settings.theme === 'dark' || (settings.theme === 'system' && systemDark);

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', effectiveDark ? '#171614' : '#f7f4ef');
  }, [effectiveDark]);

  const go = useCallback((next: Route) => {
    const hash = routeHash(next);
    if (window.location.hash === hash) setRoute(next);
    else window.location.hash = hash;
  }, []);

  const handleCreate = useCallback(
    async (puzzleType: string, difficulty: Difficulty) => {
      const id = await createSession(puzzleType, difficulty);
      go({ name: 'play', sessionId: id });
    },
    [go],
  );

  const changeTheme = useCallback((theme: ThemePreference) => {
    setSettings({ theme });
    saveSettings({ theme }).catch(() => undefined);
  }, []);

  let content: ReactNode;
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
        <SettingsScreen settings={settings} onChange={changeTheme} />
      );
      break;
    default:
      content = (
        <CatalogScreen
          registry={registry}
          onCreate={handleCreate}
          onContinue={(sessionId) => go({ name: 'play', sessionId })}
        />
      );
  }

  return (
    <div className="app-shell">
      <main className={`app-main${route.name === 'play' ? ' app-main--game' : ''}`}>{content}</main>
      {route.name !== 'play' ? (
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
  );
}
