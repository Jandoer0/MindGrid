import { useEffect, useState } from 'react';
import type { Difficulty } from '../core/types';
import { difficultyLabel } from '../core/difficulty';
import { listStats, type StoredStat } from '../storage/sessions';
import { formatDate, formatDuration } from '../app/format';
import { pluralRu } from '../app/plural';

interface PersonalStatsProps {
  readonly puzzleType: string;
  readonly title: string;
  readonly difficulties: readonly Difficulty[];
  /** Названия уровней конкретной игры. */
  readonly difficultyLabels?: Partial<Record<Difficulty, string>>;
}

/** Партии этого устройства по одной игре: итоги и разбивка по сложностям. */
export function PersonalStats({
  puzzleType,
  title,
  difficulties,
  difficultyLabels,
}: PersonalStatsProps) {
  const [stats, setStats] = useState<StoredStat[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStats(null);
    setError(null);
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

  const rows = (stats ?? []).filter((row) => row.puzzleType === puzzleType);
  const completed = rows.reduce((sum, row) => sum + row.completed, 0);
  const totalTime = rows.reduce((sum, row) => sum + row.totalTimeMs, 0);

  return (
    <section className="stats-group">
      <div className="stats-group-head">
        <h2>{title}</h2>
        <span>
          {stats === null
            ? 'считаем'
            : `${completed} ${pluralRu(completed, ['партия', 'партии', 'партий'])}`}
        </span>
      </div>

      {error ? (
        <p className="notice notice--error" role="alert">
          {error}
        </p>
      ) : stats === null ? (
        <p className="muted">Считаем партии…</p>
      ) : completed === 0 ? (
        <p className="muted">
          Пока ни одной партии. Начните с лёгкой — результат появится здесь.
        </p>
      ) : (
        <>
          <section className="stats-summary" aria-label="Итого по игре">
            <div>
              <span>{completed}</span>
              <p>партий</p>
            </div>
            <div>
              <span>{formatDuration(totalTime)}</span>
              <p>общее время</p>
            </div>
          </section>

          <div className="stats-rows">
            {difficulties.map((difficulty) => {
              const row = rows.find((item) => item.difficulty === difficulty);
              return (
                <div className="stats-row" key={difficulty}>
                  <div className="stats-row-title">
                    <strong>
                      {difficultyLabel({ difficultyLabels }, difficulty)}
                    </strong>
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
                    <p className="stats-row-date">Последняя: {formatDate(row.lastCompletedAt)}</p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
