import { useState } from 'react';
import { registry } from '../puzzles/registry';
import { SectionTabs } from '../components/SectionTabs';
import { Leaderboard } from '../components/Leaderboard';

export function StatsScreen() {
  const games = registry.list().map((runtime) => ({
    type: runtime.meta.puzzleType,
    title: runtime.meta.title,
  }));
  const [active, setActive] = useState(games[0]?.type ?? '');
  const current = games.find((game) => game.type === active) ?? games[0];

  return (
    <div className="screen stats">
      <header className="screen-header">
        <h1>Статистика</h1>
        <p>Общий зачёт по играм</p>
      </header>

      <SectionTabs
        tabs={games.map((game) => ({ id: game.type, title: game.title }))}
        active={current?.type ?? ''}
        onChange={setActive}
        label="Игра для общего зачёта"
      />

      {current ? (
        <Leaderboard game={current.type} title={current.title} />
      ) : (
        <p className="muted">Игры пока не подключены.</p>
      )}
    </div>
  );
}
