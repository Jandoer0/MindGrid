import { useCallback, useEffect, useRef, useState } from 'react';
import { useProfile } from '../app/profile';
import { reportCompletion } from '../app/sync';
import {
  ApiError,
  enqueueMatch,
  fetchActiveMatch,
  fetchMatch,
  fireShot,
  leaveMatch,
  leaveQueue,
  submitFleet,
  subscribeMatch,
  type MatchView,
} from '../app/api';
import { Board } from '../puzzles/battleship/ui/Board';
import { BattleHeader } from '../puzzles/battleship/ui/BattleHeader';
import type { Ship } from '../puzzles/battleship/engine/types';
import { FleetPlacer } from '../puzzles/battleship/ui/FleetPlacer';
import { BattleArena } from '../puzzles/battleship/ui/BattleArena';
import { useBattleSounds } from '../puzzles/battleship/ui/useBattleSounds';
import { playError, playLose, playWin } from '../app/sound';
import { battleshipScore } from '../puzzles/battleship/scoring';
import { Icon } from '../components/Icons';

interface MultiplayerScreenProps {
  readonly onExit: () => void;
}

type Stage =
  | { readonly kind: 'loading' }
  | { readonly kind: 'idle' }
  | { readonly kind: 'searching' }
  | { readonly kind: 'match'; readonly view: MatchView }
  | { readonly kind: 'error'; readonly message: string };

const SEARCH_POLL_MS = 2500;
// Повторная постановка в очередь, если первый запрос не дошёл.
const QUEUE_RETRY_TICKS = 4;
const SEARCH_TIMEOUT_MS = 120_000;

export function MultiplayerScreen({ onExit }: MultiplayerScreenProps) {
  const { profile } = useProfile();
  const [stage, setStage] = useState<Stage>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [waited, setWaited] = useState(0);
  const reported = useRef<string | null>(null);
  // Ответы сети могут прийти не по порядку: старую версию матча не применяем.
  const applied = useRef<{ id: string; version: number } | null>(null);
  const shooting = useRef(false);

  const applyView = useCallback((view: MatchView) => {
    const previous = applied.current;
    if (previous && previous.id === view.id && view.version < previous.version) return;
    applied.current = { id: view.id, version: view.version };
    setStage({ kind: 'match', view });
  }, []);

  const refresh = useCallback(
    async (matchId: string) => {
      try {
        applyView(await fetchMatch(matchId, profile.token));
        setNotice(null);
      } catch {
        setNotice('Не удалось обновить матч. Проверьте связь.');
      }
    },
    [applyView, profile.token],
  );

  // Возврат в незавершённый матч.
  useEffect(() => {
    let cancelled = false;
    fetchActiveMatch(profile.token)
      .then(({ match }) => {
        if (cancelled) return;
        setStage(match ? { kind: 'match', view: match } : { kind: 'idle' });
      })
      .catch(() => {
        if (!cancelled) setStage({ kind: 'idle' });
      });
    return () => {
      cancelled = true;
    };
  }, [profile.token]);

  // Ожидание соперника.
  useEffect(() => {
    if (stage.kind !== 'searching') return undefined;
    const started = Date.now();
    const timer = window.setInterval(() => setWaited(Math.floor((Date.now() - started) / 1000)), 1000);
    let cancelled = false;
    const poll = async () => {
      try {
        const { match } = await fetchActiveMatch(profile.token);
        if (!cancelled && match) {
          setStage({ kind: 'match', view: match });
        }
      } catch {
        // Продолжаем опрос: сеть могла моргнуть.
      }
    };
    const queue = () => {
      enqueueMatch(profile.token)
        .then((result) => {
          if (!cancelled && result.status === 'matched' && result.matchId) {
            void refresh(result.matchId);
          }
        })
        .catch(() => {
          if (!cancelled) setNotice('Не удалось встать в очередь. Проверьте связь.');
        });
    };
    queue();
    let ticks = 0;
    const poller = window.setInterval(() => {
      ticks += 1;
      void poll();
      // Сервер мог потерять очередь (рестарт, ротация профиля) — повторяем
      // постановку, пока соперник не найден.
      if (ticks % QUEUE_RETRY_TICKS === 0) queue();
    }, SEARCH_POLL_MS);
    const timeout = window.setTimeout(() => {
      if (cancelled) return;
      cancelled = true;
      setStage({ kind: 'idle' });
      setNotice('Соперник не нашёлся. Попробуйте поиск ещё раз.');
      void leaveQueue(profile.token).catch(() => undefined);
    }, SEARCH_TIMEOUT_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.clearInterval(poller);
      window.clearTimeout(timeout);
    };
  }, [stage.kind, profile.token, refresh]);

  const match = stage.kind === 'match' ? stage.view : null;
  useBattleSounds(match?.yourShots ?? [], match?.incomingShots ?? []);

  // Финал матча озвучивается один раз: перерисовки и SSE-события повторяют состояние.
  const announcedMatch = useRef<string | null>(null);
  useEffect(() => {
    if (!match || match.status !== 'finished' || match.cancelled) return;
    if (announcedMatch.current === match.id) return;
    announcedMatch.current = match.id;
    if (match.youWon) playWin();
    else playLose();
  }, [match]);

  useEffect(() => {
    if (notice) playError();
  }, [notice]);
  const sunkByYou = match
    ? match.yourShots.filter((shot) => shot.outcome === 'sunk').length
    : 0;

  // Живые обновления и подстраховка запросом.
  const matchId = match?.id ?? null;
  const matchStatus = match?.status ?? null;
  useEffect(() => {
    if (!matchId || matchStatus === 'finished') return undefined;
    const unsubscribe = subscribeMatch(matchId, profile.token, applyView);
    const timer = window.setInterval(() => void refresh(matchId), 5000);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, [matchId, matchStatus, profile.token, applyView, refresh]);

  // Очки за завершённый сетевой матч начисляются один раз.
  // Отменённый матч (соперник не расставился) результатом не считается.
  useEffect(() => {
    if (!match || match.status !== 'finished' || match.cancelled) return;
    if (reported.current === match.id) return;
    reported.current = match.id;
    reportCompletion({
      token: profile.token,
      game: 'battleship',
      difficulty: 'medium',
      score: battleshipScore({
        won: match.youWon,
        sunkShips: sunkByYou,
        shots: match.yourShots.length,
      }),
      durationMs: 0,
    });
  }, [match, profile.token, sunkByYou]);

  const startSearch = async () => {
    setNotice(null);
    setWaited(0);
    setStage({ kind: 'searching' });
  };

  const cancelSearch = async () => {
    setStage({ kind: 'idle' });
    await leaveQueue(profile.token).catch(() => undefined);
  };

  const placeFleet = async (ships: readonly Ship[]) => {
    if (!match) return;
    setBusy(true);
    setNotice(null);
    try {
      applyView(await submitFleet(match.id, profile.token, ships));
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const shoot = async (x: number, y: number) => {
    if (!match || !match.yourTurn || match.status !== 'playing') return;
    if (shooting.current) return;
    shooting.current = true;
    setNotice(null);
    try {
      applyView(await fireShot(match.id, profile.token, x, y));
    } catch (error) {
      setNotice(errorMessage(error));
      void refresh(match.id);
    } finally {
      shooting.current = false;
    }
  };

  const surrender = async () => {
    if (!match || match.status === 'finished') return;
    setBusy(true);
    setNotice(null);
    try {
      await leaveMatch(match.id, profile.token);
      applyView(await fetchMatch(match.id, profile.token));
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="screen online">
      <header className="game-header">
        <button type="button" className="icon-button" onClick={onExit} aria-label="В каталог">
          <Icon name="back" />
        </button>
        <div className="game-title">
          <h1>Морской бой онлайн</h1>
          <p>{profile.nick}</p>
        </div>
      </header>

      {notice ? (
        <p className="notice notice--error" role="alert">
          {notice}
        </p>
      ) : null}

      {stage.kind === 'loading' ? (
        <p className="muted" aria-live="polite">
          Проверяем незавершённые матчи…
        </p>
      ) : null}

      {stage.kind === 'idle' ? (
        <section className="online-card">
          <h2>Дуэль с другим игроком</h2>
          <p>
            Соперник подбирается автоматически из тех, кто тоже ищет игру. Расстановка
            скрыта от него, выстрелы проверяет сервер.
          </p>
          <button
            type="button"
            className="button button--primary button--wide"
            onClick={() => void startSearch()}
          >
            <Icon name="play" size={18} />
            Найти соперника
          </button>
          <p className="field-hint">
            Нужна связь с сервером. Одиночная игра с компьютером работает и офлайн.
          </p>
        </section>
      ) : null}

      {stage.kind === 'searching' ? (
        <section className="online-card" aria-live="polite">
          <span className="spinner spinner--large" />
          <h2>Ищем соперника…</h2>
          <p className="muted">{waited} с в очереди</p>
          <button type="button" className="button button--ghost" onClick={() => void cancelSearch()}>
            Отменить поиск
          </button>
        </section>
      ) : null}

      {match && match.status === 'placing' ? (
        <>
          <p className="online-opponent">
            Соперник: <strong>{match.opponentNick}</strong>. Расставьте флот — он не увидит
            ваши корабли.
          </p>
          <FleetPlacer
            label=""
            busy={busy}
            onReady={(ships) => void placeFleet(ships)}
          />
          <button
            type="button"
            className="button button--small button--ghost button--wide"
            onClick={() => void surrender()}
            disabled={busy}
          >
            Отменить матч
          </button>
        </>
      ) : null}

      {match && match.status !== 'placing' ? (
        <div className="bs-battle">
          <BattleHeader
            yourShots={match.yourShots}
            incomingShots={match.incomingShots}
          >
            <p
              className="bs-status"
              aria-live="polite"
              data-turn={match.yourTurn ? 'you' : 'enemy'}
            >
              {match.status === 'finished'
                ? match.cancelled
                  ? 'Матч отменён'
                  : match.youWon
                    ? 'Победа'
                    : 'Поражение'
                : match.yourTurn
                  ? 'Ваш ход'
                  : 'Ход противника'}
            </p>
            {match.status !== 'finished' ? (
              <button
                type="button"
                className="button button--small button--ghost"
                onClick={() => void surrender()}
                disabled={busy}
              >
                Сдаться
              </button>
            ) : null}
          </BattleHeader>

          <BattleArena
            label={`Поле соперника ${match.opponentNick}`}
            yourShots={match.yourShots}
            onCell={(x, y) => void shoot(x, y)}
            disabled={!match.yourTurn || match.status === 'finished'}
          />

          <div className="bs-bottom">
            <div className="bs-own">
              <p className="bs-label">Ваш флот</p>
              <Board
                label="Ваше поле"
                ships={match.yourFleet ?? []}
                shots={match.incomingShots}
                showShips
                variant="own"
              />
            </div>
          </div>

          {match.status === 'finished' ? (
            <div className="online-card">
              <h2>{match.cancelled ? 'Матч отменён' : match.youWon ? 'Победа' : 'Поражение'}</h2>
              <p className="muted">
                {match.cancelled
                  ? 'Соперник не завершил расстановку. Результат не записан.'
                  : `Потоплено кораблей: ${sunkByYou} · выстрелов: ${match.yourShots.length}`}
              </p>
              <div className="win-actions">
                <button
                  type="button"
                  className="button button--primary"
                  onClick={() => {
                    reported.current = null;
                    setStage({ kind: 'idle' });
                  }}
                >
                  Ещё матч
                </button>
                <button type="button" className="button button--ghost" onClick={onExit}>
                  В каталог
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return 'Сервер недоступен. Попробуйте ещё раз.';
}
