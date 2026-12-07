import { useEffect, useRef, useState } from 'react';
import type { Difficulty } from '../core/types';
import { registry } from '../puzzles/registry';
import { difficultyLabel } from '../core/difficulty';
import {
  deletePlayingSessions,
  listSessions,
  type StoredSession,
} from '../storage/sessions';
import { formatDuration } from '../app/format';
import { Icon } from '../components/Icons';

interface GameLobbyScreenProps {
  readonly puzzleType: string;
  readonly onBack: () => void;
  readonly onStart: (puzzleType: string, difficulty: Difficulty) => Promise<void>;
  readonly onContinue: (sessionId: string) => void;
  readonly onPlayOnline: () => void;
}

export function GameLobbyScreen({
  puzzleType,
  onBack,
  onStart,
  onContinue,
  onPlayOnline,
}: GameLobbyScreenProps) {
  const runtime = registry.get(puzzleType);
  const [unfinished, setUnfinished] = useState<StoredSession | null | undefined>(undefined);
  const [starting, setStarting] = useState<Difficulty | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    setUnfinished(undefined);
    listSessions()
      .then((sessions) => {
        if (!mounted.current) return;
        setUnfinished(
          sessions.find(
            (session) => session.puzzleType === puzzleType && session.status === 'playing',
          ) ?? null,
        );
      })
      .catch(() => {
        if (mounted.current) setUnfinished(null);
      });
    return () => {
      mounted.current = false;
    };
  }, [puzzleType]);

  if (!runtime) {
    return (
      <div className="screen screen--center">
        <p className="notice notice--error" role="alert">
          Такой игры нет в этой версии приложения.
        </p>
        <button type="button" className="button button--primary" onClick={onBack}>
          В каталог
        </button>
      </div>
    );
  }

  const start = async (difficulty: Difficulty) => {
    if (starting) return;
    setStarting(difficulty);
    setError(null);
    try {
      // Незавершённая партия этого типа заменяется без вопросов.
      await deletePlayingSessions(puzzleType);
      await onStart(puzzleType, difficulty);
    } catch {
      if (mounted.current) setError('Не удалось начать партию. Попробуйте ещё раз.');
    } finally {
      if (mounted.current) setStarting(null);
    }
  };

  const Preview = runtime.Preview;

  return (
    <div className="screen lobby">
      <header className="game-header">
        <button type="button" className="icon-button" onClick={onBack} aria-label="В каталог">
          <Icon name="back" />
        </button>
        <div className="game-title">
          <h1>{runtime.meta.title}</h1>
          <p>{runtime.meta.tagline}</p>
        </div>
      </header>

      {Preview ? (
        <div className="lobby-art" aria-hidden="true">
          <Preview />
        </div>
      ) : null}

      {unfinished ? (
        <button
          type="button"
          className="button button--primary button--wide lobby-continue"
          onClick={() => onContinue(unfinished.id)}
        >
          <Icon name="play" size={18} />
          Продолжить
          <span className="button-meta">
            {difficultyLabel(runtime.meta, unfinished.difficulty)} · {formatDuration(unfinished.elapsedMs)}
          </span>
        </button>
      ) : null}

      <section className="lobby-levels">
        <p className="difficulty-label">Выберите сложность</p>
        <div className="difficulty-row">
          {runtime.meta.difficulties.map((difficulty) => (
            <button
              key={difficulty}
              type="button"
              className="button button--difficulty button--difficulty-lg"
              disabled={starting !== null}
              onClick={() => void start(difficulty)}
            >
              <span>{difficultyLabel(runtime.meta, difficulty)}</span>
              {starting === difficulty ? <span className="spinner" aria-label="Генерация" /> : null}
            </button>
          ))}
        </div>
      </section>

      {runtime.meta.online ? (
        <button
          type="button"
          className="button button--ghost button--wide"
          onClick={onPlayOnline}
        >
          <Icon name="user" size={18} />
          Против игрока
          <span className="button-meta">онлайн</span>
        </button>
      ) : null}

      {error ? (
        <p className="notice notice--error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
