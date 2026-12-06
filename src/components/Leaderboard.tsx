import { useEffect, useState } from 'react';
import { useProfile } from '../app/profile';
import { loadRemoteStats } from '../app/sync';
import { fetchLeaderboard, type LeaderboardRow } from '../app/api';

interface LeaderboardProps {
  readonly game: string;
  readonly title: string;
}

interface Loaded {
  readonly rows: readonly LeaderboardRow[];
  readonly mine: { readonly score: number; readonly rank: number; readonly games: number } | null;
}

export function Leaderboard({ game, title }: LeaderboardProps) {
  const { profile } = useProfile();
  const [data, setData] = useState<Loaded | null>(null);
  const [offline, setOffline] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setOffline(false);
    Promise.all([fetchLeaderboard(game, 5), loadRemoteStats(profile.token)])
      .then(([board, stats]) => {
        if (cancelled) return;
        const own = stats.find((row) => row.game === game);
        setData({
          rows: board.rows,
          mine: own ? { score: own.score, rank: own.rank, games: own.games } : null,
        });
      })
      .catch(() => {
        if (!cancelled) setOffline(true);
      });
    return () => {
      cancelled = true;
    };
  }, [game, profile.token, attempt]);

  // Сеть могла вернуться: предлагаем повторить запрос, не перезагружая экран.
  useEffect(() => {
    const retry = () => setAttempt((value) => value + 1);
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, []);

  return (
    <section className="stats-group">
      <div className="stats-group-head">
        <h2>Общий зачёт · {title}</h2>
        <span>{data?.mine ? `${data.mine.score} очков · ${data.mine.rank} место` : 'рейтинг'}</span>
      </div>

      {offline ? (
        <div className="leader-offline">
          <p className="muted">Рейтинг недоступен: нет связи с сервером.</p>
          <button
            type="button"
            className="button button--small button--ghost"
            onClick={() => setAttempt((value) => value + 1)}
          >
            Повторить
          </button>
        </div>
      ) : data === null ? (
        <p className="muted">Считаем место в рейтинге…</p>
      ) : data.rows.length === 0 ? (
        <p className="muted">Пока никто не набрал очки. Сыграйте — и окажетесь первым.</p>
      ) : (
        <ol className="leader-rows">
          {data.rows.map((row) => (
            <li
              key={row.rank}
              className={`leader-row${data.mine && row.rank === data.mine.rank ? ' is-me' : ''}`}
            >
              <span className="leader-rank">{row.rank}</span>
              <span className="leader-nick">{row.nick}</span>
              <span className="leader-score">{row.score}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
