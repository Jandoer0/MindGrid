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
  const [confirming, setConfirming] = useState<Generating | null>(null);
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
    try {
      await onCreate(puzzleType, difficulty);
    } catch {
      if (mounted.current) {
        setStartError('Не удалось создать головоломку. Попробуйте ещё раз.');
      }
    } finally {
      if (mounted.current) setGenerating(null);
    }
  };

  const confirmStart = async () => {
    const target = confirming;
    if (!target || generating) return;
    setConfirming(null);
    setStartError(null);
    try {
      await deletePlayingSessions(target.puzzleType);
    } catch {
      if (mounted.current) setStartError('Не удалось заменить прежнюю партию.');
      return;
    }
    await start(target.puzzleType, target.difficulty);
  };

  return (
    <div className="screen catalog">
      <header className="brand">
        <div className="brand-mark" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>
        <div>
          <h1>MindGrid</h1>
          <p>Тихие головоломки для внимательного ума</p>
        </div>
      </header>

      <section className="catalog-intro">
        <p>
          Короткие логические задачи без спешки и подсказок на виду. Выберите игру и
          сложность — прогресс сохранится сам.
        </p>
      </section>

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
              <button
                type="button"
                className="button button--primary button--wide"
                onClick={() => onContinue(unfinished.id)}
              >
                <Icon name="play" size={18} />
                Продолжить
                <span className="button-meta">
                  {DIFFICULTY_LABELS[unfinished.difficulty]} ·{' '}
                  {formatDuration(unfinished.elapsedMs)}
                </span>
              </button>
            ) : null}

            <div className="difficulty-block">
              <p className="difficulty-label">
                {unfinished ? 'Новая игра' : 'Выберите сложность'}
              </p>
              <div className="difficulty-row">
                {runtime.meta.difficulties.map((difficulty) => (
                  <button
                    key={difficulty}
                    type="button"
                    className="button button--difficulty"
                    disabled={sessions === null || generating !== null || confirming !== null}
                    onClick={() => {
                      const target = {
                        puzzleType: runtime.meta.puzzleType,
                        difficulty,
                      };
                      if (unfinished) setConfirming(target);
                      else void start(target.puzzleType, difficulty);
                    }}
                  >
                    <span>{DIFFICULTY_LABELS[difficulty]}</span>
                    {activeHere === difficulty ? (
                      <span className="spinner" aria-label="Генерация" />
                    ) : null}
                  </button>
                ))}
              </div>
            </div>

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

            {confirming?.puzzleType === runtime.meta.puzzleType ? (
              <div
                className="replace-confirm"
                role="alertdialog"
                aria-label="Начать новую партию"
              >
                <p>Незавершённая партия будет удалена. Продолжить?</p>
                <div className="replace-actions">
                  <button
                    type="button"
                    className="button button--small button--primary"
                    onClick={() => void confirmStart()}
                  >
                    Начать заново
                  </button>
                  <button
                    type="button"
                    className="button button--small button--ghost"
                    onClick={() => setConfirming(null)}
                  >
                    Отмена
                  </button>
                </div>
              </div>
            ) : null}
          </article>
        );
      })}

      {startError ? (
        <p className="notice notice--error" role="alert">
          {startError}
        </p>
      ) : null}

      {modules.some((runtime) => runtime.meta.rules?.length) ? (
        <section className="catalog-note">
          <h3>Как играть</h3>
          {modules.map((runtime) =>
            runtime.meta.rules?.length ? (
              <div key={runtime.meta.puzzleType} className="catalog-rules">
                {modules.length > 1 ? <h4>{runtime.meta.title}</h4> : null}
                <ul>
                  {runtime.meta.rules.map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
        </section>
      ) : null}

      <p className="catalog-footnote">
        Партии хранятся в этом браузере и играются без сети. Ник, рейтинг и матчи
        с другими игроками — по вашей ссылке из профиля.
      </p>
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
