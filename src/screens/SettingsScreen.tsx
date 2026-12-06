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
          Партии, история и статистика устройства хранятся в IndexedDB этого браузера.
          Ник, очки и ходы сетевых матчей — на сервере MindGrid. Очистка данных сайта
          удалит локальные сохранения, но не профиль по ссылке.
        </p>
      </section>

      <section className="settings-group">
        <h2>О приложении</h2>
        <p className="settings-text">
          MindGrid — коллекция логических головоломок: Shikaku и морской бой. Приложение
          устанавливается на главный экран и работает без сети; для рейтинга и матчей
          с другими игроками нужна связь.
        </p>
      </section>
    </div>
  );
}
