import type { AppSettings, ThemePreference } from '../storage/settings';

interface SettingsScreenProps {
  readonly settings: AppSettings;
  readonly onChange: (theme: ThemePreference) => void;
}

const THEMES: { value: ThemePreference; title: string; description: string }[] = [
  { value: 'system', title: 'Как в системе', description: 'Следовать настройке устройства' },
  { value: 'light', title: 'Светлая', description: 'Тёплое светлое поле' },
  { value: 'dark', title: 'Тёмная', description: 'Приглушённые пастельные тона' },
];

export function SettingsScreen({ settings, onChange }: SettingsScreenProps) {
  return (
    <div className="screen settings">
      <header className="screen-header">
        <h1>Настройки</h1>
        <p>Интерфейс и хранение данных</p>
      </header>

      <section className="settings-group">
        <h2>Тема</h2>
        <div className="theme-options" role="radiogroup" aria-label="Тема оформления">
          {THEMES.map((theme) => {
            const active = settings.theme === theme.value;
            return (
              <button
                key={theme.value}
                type="button"
                role="radio"
                aria-checked={active}
                className={`theme-option${active ? ' is-active' : ''}`}
                onClick={() => onChange(theme.value)}
              >
                <span className={`theme-swatch theme-swatch--${theme.value}`} aria-hidden="true" />
                <span className="theme-text">
                  <strong>{theme.title}</strong>
                  <small>{theme.description}</small>
                </span>
                <span className="theme-check" aria-hidden="true">
                  {active ? '✓' : ''}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="settings-group">
        <h2>Данные</h2>
        <p className="settings-text">
          Прогресс, история партий и статистика хранятся в IndexedDB этого браузера.
          Приложение не отправляет данные в сеть и работает офлайн. Очистка данных сайта
          удалит сохранения.
        </p>
      </section>

      <section className="settings-group">
        <h2>О приложении</h2>
        <p className="settings-text">
          MindGrid — автономная коллекция логических головоломок. Сейчас доступна Shikaku.
          Приложение можно установить на главный экран из меню браузера.
        </p>
      </section>
    </div>
  );
}
