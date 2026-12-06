import { useEffect, useState } from 'react';
import { registry } from '../puzzles/registry';
import { DIFFICULTY_LABELS } from '../core/difficulty';
import { listStats, type StoredStat } from '../storage/sessions';
import { formatDate, formatDuration } from '../app/format';
import { pluralRu } from '../app/plural';
import { Leaderboard } from '../components/Leaderboard';

export function StatsScreen() {
  const [stats, setStats] = useState<StoredStat[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listStats()
      .then((rows) => {
        if (!cancelled) setStats(rows);
      })
      .catch(() => {
        if (!cancelled) setError('Не удалось прочитать статистику');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const totalCompleted = stats?.reduce((sum, row) => sum + row.completed, 0) ?? 0;
  const totalTime = stats?.reduce((sum, row) => sum + row.totalTimeMs, 0) ?? 0;

  return (
    <div className="screen stats">
      <header className="screen-header">
        <h1>Статистика</h1>
        <p>Партии на этом устройстве и общий зачёт</p>
      </header>

      {registry.list().map((runtime) => (
        <Leaderboard
          key={runtime.meta.puzzleType}
          game={runtime.meta.puzzleType}
          title={runtime.meta.title}
        />
      ))}

      {error ? (
        <p className="notice notice--error" role="alert">
          {error}
        </p>
      ) : null}

      {stats === null ? (
        <div className="catalog-loading" aria-live="polite">
          Считаем партии…
        </div>
      ) : totalCompleted === 0 ? (
        <div className="empty-state">
          <p>Пока ни одна головоломка не собрана.</p>
          <p className="muted">Начните с лёгкой партии — результат появится здесь.</p>
        </div>
      ) : (
        <>
          <section className="stats-summary" aria-label="Итого">
            <div>
              <span>{totalCompleted}</span>
              <p>собрано</p>
            </div>
            <div>
              <span>{formatDuration(totalTime)}</span>
              <p>общее время</p>
            </div>
          </section>

          {registry.list().map((runtime) => {
            const rows = stats.filter((row) => row.puzzleType === runtime.meta.puzzleType);
            const sum = rows.reduce((acc, row) => acc + row.completed, 0);
            if (sum === 0) return null;
            return (
              <section key={runtime.meta.puzzleType} className="stats-group">
                <div className="stats-group-head">
                  <h2>{runtime.meta.title}</h2>
                  <span>
                    {sum} {pluralRu(sum, ['партия', 'партии', 'партий'])}
                  </span>
                </div>
                <div className="stats-rows">
                  {runtime.meta.difficulties.map((difficulty) => {
                    const row = rows.find((item) => item.difficulty === difficulty);
                    return (
                      <div className="stats-row" key={difficulty}>
                        <div className="stats-row-title">
                          <strong>{DIFFICULTY_LABELS[difficulty]}</strong>
                          <span>
                            {row
                              ? `${row.completed} ${pluralRu(row.completed, ['партия', 'партии', 'партий'])}`
                              : '—'}
                          </span>
                        </div>
                        <div className="stats-row-values">
                          <span>
                            лучшее{' '}
                            <strong>
                              {row && row.completed > 0 ? formatDuration(row.bestTimeMs) : '—'}
                            </strong>
                          </span>
                          <span>
                            среднее{' '}
                            <strong>
                              {row && row.completed > 0
                                ? formatDuration(row.totalTimeMs / row.completed)
                                : '—'}
                            </strong>
                          </span>
                        </div>
                        {row ? (
                          <p className="stats-row-date">
                            Последняя: {formatDate(row.lastCompletedAt)}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
