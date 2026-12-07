import { useEffect, useRef, useState } from 'react';

import type { Difficulty, PuzzleRuntime } from '../core/types';
import type { History } from '../core/history';
import { registry } from '../puzzles/registry';
import { difficultyLabel } from '../core/difficulty';
import {
  SESSION_STORAGE_VERSION,
  getSession,
  recordCompletion,
  type StoredSession,
} from '../storage/sessions';
import { formatDuration } from '../app/format';
import { useDialogFocus } from '../app/useDialogFocus';
import { useGameSession, type LoadedSession } from '../app/useGameSession';
import { useProfile } from '../app/profile';
import { reportCompletion } from '../app/sync';
import { solveScore } from '../core/scoring';
import { Icon } from '../components/Icons';
import {
  playDraw,
  playError,
  playHint,
  playLose,
  playPlace,
  playRemove,
  playWin,
} from '../app/sound';

/** Пауза перед итоговым окном: собранное поле остаётся видимым после последнего хода. */
const FINISH_OVERLAY_DELAY_MS = 1000;

interface GameScreenProps {
  readonly sessionId: string;
  readonly onExit: () => void;
  readonly onCreate: (puzzleType: string, difficulty: Difficulty) => Promise<void>;
}

interface LoadedData {
  readonly runtime: PuzzleRuntime;
  readonly session: LoadedSession;
}

export function GameScreen({ sessionId, onExit, onCreate }: GameScreenProps) {
  const [data, setData] = useState<LoadedData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    getSession(sessionId)
      .then((stored) => {
        if (cancelled) return;
        if (!stored) {
          setError('Сохранённая игра не найдена в этом браузере.');
          return;
        }
        const loaded = loadStoredSession(stored);
        if (!loaded) {
          setError('Это сохранение создано другой версией приложения.');
          return;
        }
        setData(loaded);
      })
      .catch(() => {
        if (!cancelled) setError('Не удалось открыть сохранение.');
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (error) {
    return (
      <div className="screen screen--center">
        <p className="notice notice--error" role="alert">
          {error}
        </p>
        <button type="button" className="button button--primary" onClick={onExit}>
          В каталог
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="screen screen--center" aria-live="polite">
        <span className="spinner spinner--large" />
        <p className="muted">Открываем партию…</p>
      </div>
    );
  }

  return (
    <GameSessionView
      key={data.session.id}
      runtime={data.runtime}
      session={data.session}
      onExit={onExit}
      onCreate={onCreate}
    />
  );
}

function loadStoredSession(stored: StoredSession): LoadedData | null {
  const runtime = registry.get(stored.puzzleType);
  if (!runtime) return null;
  if (stored.puzzleFormatVersion !== runtime.meta.formatVersion) return null;
  if (stored.storageVersion > SESSION_STORAGE_VERSION) return null;
  try {
    const definition = runtime.parseDefinition(stored.definition);
    if (stored.history.length === 0) return null;
    if (stored.historyIndex < 0 || stored.historyIndex >= stored.history.length) return null;
    const entries = stored.history.map((entry) => runtime.parseState(definition, entry));
    const current = entries[stored.historyIndex];
    if (current === undefined) return null;
    if (!runtime.matchesDefinition(current, definition)) return null;
    const history: History<unknown> = { entries, index: stored.historyIndex };
    return {
      runtime,
      session: {
        id: stored.id,
        puzzleType: stored.puzzleType,
        difficulty: stored.difficulty,
        seed: stored.seed,
        startedAt: stored.startedAt,
        elapsedMs: stored.elapsedMs,
        status: stored.status,
        resultRecorded: stored.resultRecorded === true,
        definition,
        history,
      },
    };
  } catch {
    return null;
  }
}

interface SessionViewProps {
  readonly runtime: PuzzleRuntime;
  readonly session: LoadedSession;
  readonly onExit: () => void;
  readonly onCreate: (puzzleType: string, difficulty: Difficulty) => Promise<void>;
}

function GameSessionView({ runtime, session, onExit, onCreate }: SessionViewProps) {
  const game = useGameSession(session, runtime);
  const { profile } = useProfile();
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const recorded = useRef(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const GameView = runtime.GameView;
  const finished = game.status !== 'playing';
  const won = game.status === 'won';
  const drawn = game.status === 'draw';
  const [overlayVisible, setOverlayVisible] = useState(finished);
  // Партия, открытая уже завершённой, показывает итог сразу; только что собранное
  // поле остаётся без окна секунду, чтобы игрок увидел результат своих ходов.
  const wasPlaying = useRef(!finished);

  useEffect(() => {
    if (!finished) {
      wasPlaying.current = true;
      setOverlayVisible(false);
      return undefined;
    }
    if (!wasPlaying.current) {
      setOverlayVisible(true);
      return undefined;
    }
    wasPlaying.current = false;
    const timeout = window.setTimeout(() => setOverlayVisible(true), FINISH_OVERLAY_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [finished]);

  // Результат пишется один раз; если вкладку закрыли между завершением партии
  // и записью, при следующей загрузке попытка повторяется.
  const needsResult = finished && !game.resultRecorded;

  useEffect(() => {
    if (!(game.justFinished || needsResult) || recorded.current) return;
    recorded.current = true;
    const elapsed = Math.max(1, game.getElapsedMs());
    recordCompletion(session.puzzleType, session.difficulty, elapsed)
      .then(() => {
        reportCompletion({
          token: profile.token,
          game: session.puzzleType,
          difficulty: session.difficulty,
          score:
            runtime.score?.(game.current, elapsed) ??
            solveScore(session.difficulty, elapsed),
          durationMs: elapsed,
        });
        game.markResultRecorded();
      })
      .catch(() => undefined)
      .finally(() => game.acknowledgeFinish());
  }, [
    game.justFinished,
    needsResult,
    game.getElapsedMs,
    game.acknowledgeFinish,
    game.markResultRecorded,
    game.current,
    runtime,
    session,
    profile.token,
  ]);

  useEffect(() => {
    if (!game.message) return;
    const timeout = window.setTimeout(game.dismissMessage, 3600);
    return () => window.clearTimeout(timeout);
  }, [game.message, game.dismissMessage]);

  // Звук события идёт один раз: одинаковые ходы и повторные рендеры не дублируют его.
  const lastMessage = useRef<string | null>(null);
  useEffect(() => {
    if (!game.message) {
      lastMessage.current = null;
      return;
    }
    if (lastMessage.current === game.message) return;
    lastMessage.current = game.message;
    playError();
  }, [game.message]);

  const hasHint = game.hint !== null;
  useEffect(() => {
    if (hasHint) playHint();
  }, [hasHint]);

  const announcedResult = useRef(false);
  useEffect(() => {
    if (!game.justFinished || announcedResult.current) return;
    announcedResult.current = true;
    if (won) playWin();
    else if (drawn) playDraw();
    else playLose();
  }, [game.justFinished, won, drawn]);

  const startNew = async () => {
    if (creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      await onCreate(session.puzzleType, session.difficulty);
    } catch {
      setCreateError('Не удалось подготовить новую головоломку.');
      setCreating(false);
    }
  };

  useDialogFocus(overlayRef, onExit);
  const tools = runtime.meta.tools ?? {};
  const hasTools =
    tools.hint !== false || tools.undo !== false || tools.redo !== false || tools.reset !== false;

  return (
    <div className="screen game-screen">
      <header className="game-header">
        <button type="button" className="icon-button" onClick={onExit} aria-label="В каталог">
          <Icon name="back" />
        </button>
        <div className="game-title">
          <h1>{runtime.meta.title}</h1>
          <p>{difficultyLabel(runtime.meta, session.difficulty)}</p>
        </div>
        <span className={`timer${finished ? ' is-stopped' : ''}`} aria-label="Время игры">
          {formatDuration(game.elapsedMs)}
        </span>
      </header>

      <div className={`board-wrap${runtime.meta.fillHeight ? ' board-wrap--fill' : ''}`}>
        <GameView
          definition={session.definition}
          state={game.current}
          hint={game.hint}
          disabled={finished}
          onMove={game.applyMove}
          onInvalidMove={game.invalidMove}
          onNewGame={() => void startNew()}
          onHint={game.requestHint}
        />
        {finished && overlayVisible ? (
          <div
            ref={overlayRef}
            className="win-overlay"
            role="dialog"
            aria-modal="true"
            aria-labelledby="win-title"
          >
            <div className="win-card">
              <span
                className={`win-badge${won ? '' : ' win-badge--loss'}`}
                aria-hidden="true"
              >
                <Icon name={won ? 'check' : 'close'} size={26} />
              </span>
              <h2 id="win-title">
                {won
                  ? (runtime.meta.winTitle ?? 'Поле собрано')
                  : drawn
                    ? (runtime.meta.drawTitle ?? 'Ничья')
                    : (runtime.meta.lossTitle ?? 'Партия проиграна')}
              </h2>
              <p className="win-subtitle">
                {won
                  ? (runtime.meta.winSubtitle ?? 'Все прямоугольники на своих местах.')
                  : drawn
                    ? (runtime.meta.drawSubtitle ?? 'Ни одна сторона не победила.')
                    : (runtime.meta.lossSubtitle ?? 'Попробуйте ещё раз.')}
              </p>
              <dl className="win-stats">
                <div>
                  <dt>Время</dt>
                  <dd>{formatDuration(game.elapsedMs)}</dd>
                </div>
                <div>
                  <dt>Сложность</dt>
                  <dd>{difficultyLabel(runtime.meta, session.difficulty)}</dd>
                </div>
              </dl>
              <div className="win-actions">
                <button
                  type="button"
                  className="button button--primary"
                  onClick={() => void startNew()}
                  disabled={creating}
                >
                  {creating ? <span className="spinner" /> : <Icon name="play" size={18} />}
                  Ещё партия
                </button>
                <button type="button" className="button button--ghost" onClick={onExit}>
                  В каталог
                </button>
              </div>
              {createError ? (
                <p className="notice notice--error" role="alert">
                  {createError}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <p className="game-message" aria-live="polite">
        {game.message ?? ''}
      </p>

      {hasTools ? (
      <div className="game-toolbar" role="toolbar" aria-label="Действия в игре">
        {tools.hint !== false ? (
          <button
            type="button"
            className="tool-button"
            onClick={game.requestHint}
            disabled={finished || game.hintPending}
          >
            <Icon name="hint" />
            <span>Подсказка</span>
          </button>
        ) : null}
        {tools.undo !== false ? (
          <button
            type="button"
            className="tool-button"
            onClick={() => {
              playRemove();
              game.undo();
            }}
            disabled={!game.canUndo}
          >
            <Icon name="undo" />
            <span>Отменить</span>
          </button>
        ) : null}
        {tools.redo !== false ? (
          <button
            type="button"
            className="tool-button"
            onClick={() => {
              playPlace();
              game.redo();
            }}
            disabled={!game.canRedo}
          >
            <Icon name="redo" />
            <span>Повторить</span>
          </button>
        ) : null}
        {tools.reset !== false ? (
          <button
            type="button"
            className="tool-button"
            onClick={() => {
              playRemove();
              game.reset();
            }}
            disabled={finished}
          >
            <Icon name="clear" />
            <span>Очистить</span>
          </button>
        ) : null}
      </div>
      ) : null}

      {runtime.meta.hintLine !== null ? (
        <p className="game-hintline">
          {runtime.meta.hintLine ??
            'Ведите по клеткам, чтобы выделить прямоугольник. Касание готового прямоугольника удаляет его.'}
        </p>
      ) : null}
    </div>
  );
}
