import { useEffect, useRef, useState } from 'react';
import type { Difficulty } from '../core/types';
import type { PuzzleRegistry } from '../core/registry';
import { DIFFICULTY_LABELS } from '../core/difficulty';
import {
  deletePlayingSessions,
  listSessions,
  type StoredSession,
} from '../storage/sessions';
import { formatDuration } from '../app/format';
import { pluralRu } from '../app/plural';
import { Icon } from '../components/Icons';

interface CatalogScreenProps {
  readonly registry: PuzzleRegistry;
  readonly onCreate: (puzzleType: string, difficulty: Difficulty) => Promise<void>;
  readonly onContinue: (sessionId: string) => void;
  readonly onPlayOnline: () => void;
}

interface Generating {
  readonly puzzleType: string;
  readonly difficulty: Difficulty;
}

export function CatalogScreen({
  registry,
  onCreate,
  onContinue,
  onPlayOnline,
}: CatalogScreenProps) {
  const [sessions, setSessions] = useState<StoredSession[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [generating, setGenerating] = useState<Generating | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const mounted = useRef(true);
  const modules = registry.list();

  useEffect(() => {
    mounted.current = true;
    listSessions()
      .then((all) => {
        if (mounted.current) setSessions(all.filter((s) => s.status === 'playing'));
      })
      .catch(() => {
        if (mounted.current) setLoadError('Не удалось прочитать сохранения в этом браузере');
      });
    return () => {
      mounted.current = false;
    };
  }, []);

  const start = async (puzzleType: string, difficulty: Difficulty) => {
    if (generating) return;
    setGenerating({ puzzleType, difficulty });
    setStartError(null);
    setPicking(null);
    try {
      // Незавершённая партия этого типа заменяется без вопросов.
      await deletePlayingSessions(puzzleType);
      setSessions((current) =>
        current ? current.filter((session) => session.puzzleType !== puzzleType) : current,
      );
      await onCreate(puzzleType, difficulty);
    } catch {
      if (mounted.current) {
        setStartError('Не удалось создать головоломку. Попробуйте ещё раз.');
      }
    } finally {
      if (mounted.current) setGenerating(null);
    }
  };

  return (
    <div className="screen catalog">
      <header className="brand">
        <a className="brand-link" href="/">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span className="brand-text">
            <h1 className="brand-title">MindGrid</h1>
            <span className="brand-tagline">Тихие головоломки для внимательного ума</span>
          </span>
        </a>
      </header>

      {loadError ? (
        <p className="notice notice--error" role="alert">
          {loadError}
        </p>
      ) : null}

      {modules.map((runtime) => {
        const unfinished =
          sessions?.find((session) => session.puzzleType === runtime.meta.puzzleType) ??
          null;
        const Preview = runtime.Preview;
        const activeHere =
          generating?.puzzleType === runtime.meta.puzzleType ? generating.difficulty : null;
        const choosing = !unfinished || picking === runtime.meta.puzzleType;

        return (
          <article
            className="game-card"
            key={runtime.meta.puzzleType}
            aria-labelledby={`game-${runtime.meta.puzzleType}`}
          >
            <div className="game-card-head">
              <div>
                <h2 id={`game-${runtime.meta.puzzleType}`}>{runtime.meta.title}</h2>
                <p className="game-card-subtitle">
                  {runtime.meta.tagline ?? 'Логика · заполнение поля'}
                </p>
              </div>
              <span className="game-card-badge">
                {`${runtime.meta.difficulties.length} ${pluralRu(
                  runtime.meta.difficulties.length,
                  ['уровень', 'уровня', 'уровней'],
                )}`}
              </span>
            </div>

            {Preview ? <Preview /> : <GenericPreview />}

            <p className="game-card-text">{runtime.meta.description}</p>

            {sessions === null ? (
              <div className="catalog-loading" aria-live="polite">
                Загружаем сохранения…
              </div>
            ) : unfinished ? (
              <div className="card-actions">
                <button
                  type="button"
                  className="button button--primary"
                  onClick={() => onContinue(unfinished.id)}
                >
                  <Icon name="play" size={16} />
                  Продолжить
                  <span className="button-meta">
                    {DIFFICULTY_LABELS[unfinished.difficulty]} ·{' '}
                    {formatDuration(unfinished.elapsedMs)}
                  </span>
                </button>
                <button
                  type="button"
                  className="button button--ghost"
                  onClick={() =>
                    setPicking((current) =>
                      current === runtime.meta.puzzleType ? null : runtime.meta.puzzleType,
                    )
                  }
                  aria-expanded={choosing}
                >
                  Начать игру
                </button>
              </div>
            ) : null}

            {choosing ? (
              <div className="difficulty-block">
                <p className="difficulty-label">
                  {unfinished ? 'Сложность новой игры' : 'Выберите сложность'}
                </p>
                <div className="difficulty-row">
                  {runtime.meta.difficulties.map((difficulty) => (
                    <button
                      key={difficulty}
                      type="button"
                      className="button button--difficulty"
                      disabled={sessions === null || generating !== null}
                      onClick={() => void start(runtime.meta.puzzleType, difficulty)}
                    >
                      <span>{DIFFICULTY_LABELS[difficulty]}</span>
                      {activeHere === difficulty ? (
                        <span className="spinner" aria-label="Генерация" />
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {runtime.meta.online ? (
              <button
                type="button"
                className="button button--ghost button--wide"
                onClick={onPlayOnline}
              >
                Против игрока
                <span className="button-meta">онлайн</span>
              </button>
            ) : null}
          </article>
        );
      })}

      {startError ? (
        <p className="notice notice--error" role="alert">
          {startError}
        </p>
      ) : null}
    </div>
  );
}

function GenericPreview() {
  return (
    <div className="game-preview game-preview--generic" aria-hidden="true">
      <span className="generic-preview-tile generic-preview-tile--0" />
      <span className="generic-preview-tile generic-preview-tile--1" />
      <span className="generic-preview-tile generic-preview-tile--2" />
      <span className="generic-preview-tile generic-preview-tile--3" />
    </div>
  );
}
