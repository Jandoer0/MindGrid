interface GameTab {
  readonly type: string;
  readonly title: string;
}

interface GameTabsProps {
  readonly games: readonly GameTab[];
  readonly active: string;
  readonly onChange: (type: string) => void;
  readonly label: string;
}

/**
 * Переключатель игр: один и тот же вид в «Статистике» и «Профиле».
 * Это группа кнопок с `aria-pressed`, а не tablist: панель вкладок
 * переключает содержимое ниже, отдельных tabpanel нет.
 */
export function GameTabs({ games, active, onChange, label }: GameTabsProps) {
  return (
    <div className="game-tabs" role="group" aria-label={label}>
      {games.map((game) => (
        <button
          key={game.type}
          type="button"
          className={`game-tab${game.type === active ? ' is-active' : ''}`}
          aria-pressed={game.type === active}
          onClick={() => onChange(game.type)}
        >
          {game.title}
        </button>
      ))}
    </div>
  );
}
