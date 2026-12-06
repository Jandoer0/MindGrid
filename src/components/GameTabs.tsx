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

/** Переключатель игр: один и тот же вид в «Статистике» и «Профиле». */
export function GameTabs({ games, active, onChange, label }: GameTabsProps) {
  return (
    <div className="game-tabs" role="tablist" aria-label={label}>
      {games.map((game) => (
        <button
          key={game.type}
          type="button"
          role="tab"
          className={`game-tab${game.type === active ? ' is-active' : ''}`}
          aria-selected={game.type === active}
          onClick={() => onChange(game.type)}
        >
          {game.title}
        </button>
      ))}
    </div>
  );
}
