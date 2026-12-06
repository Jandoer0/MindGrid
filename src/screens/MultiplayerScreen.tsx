import { useCallback, useEffect, useRef, useState } from 'react';
import { useProfile } from '../app/profile';
import { reportCompletion } from '../app/sync';
import {
  ApiError,
  enqueueMatch,
  fetchActiveMatch,
  fetchMatch,
  fireShot,
  leaveQueue,
  submitFleet,
  subscribeMatch,
  type MatchView,
} from '../app/api';
import { Board } from '../puzzles/battleship/ui/Board';
import { BattleScore } from '../puzzles/battleship/ui/BattleScore';
import type { Ship } from '../puzzles/battleship/engine/types';
import { FleetPlacer } from '../puzzles/battleship/ui/FleetPlacer';
import { FleetRemainder } from '../puzzles/battleship/ui/FleetRemainder';
import { remainingSizes } from '../puzzles/battleship/engine/rules';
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

export function MultiplayerScreen({ onExit }: MultiplayerScreenProps) {
  const { profile } = useProfile();
  const [stage, setStage] = useState<Stage>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [waited, setWaited] = useState(0);
  const reported = useRef<string | null>(null);

  const applyView = useCallback((view: MatchView) => {
    setStage({ kind: 'match', view });
  }, []);

  const refresh = useCallback(
    async (matchId: string) => {
      try {
        applyView(await fetchMatch(matchId, profile.token));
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
        .catch(() => undefined);
    };
    queue();
    const poller = window.setInterval(() => void poll(), SEARCH_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.clearInterval(poller);
    };
  }, [stage.kind, profile.token, refresh]);

  const match = stage.kind === 'match' ? stage.view : null;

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
  useEffect(() => {
    if (!match || match.status !== 'finished' || reported.current === match.id) return;
    reported.current = match.id;
    const sunk = match.yourShots.filter((shot) => shot.outcome === 'sunk').length;
    reportCompletion({
      token: profile.token,
      game: 'battleship',
      difficulty: 'medium',
      score: battleshipScore({
        won: match.youWon,
        sunkShips: sunk,
        shots: match.yourShots.length,
      }),
      durationMs: 0,
    });
  }, [match, profile.token]);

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
    setNotice(null);
    try {
      applyView(await fireShot(match.id, profile.token, x, y));
    } catch (error) {
      setNotice(errorMessage(error));
      void refresh(match.id);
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
        </>
      ) : null}

      {match && match.status !== 'placing' ? (
        <div className="bs-battle">
          <div className="bs-top">
            <BattleScore
              enemy={10 - match.yourShots.filter((shot) => shot.outcome === 'sunk').length}
              own={10 - match.sunkYourShips.length}
            />
            <p
              className="bs-status"
              aria-live="polite"
              data-turn={match.yourTurn ? 'you' : 'enemy'}
            >
              {match.status === 'finished'
                ? match.youWon
                  ? 'Победа'
                  : 'Поражение'
                : match.yourTurn
                  ? 'Ваш ход'
                  : 'Ход противника'}
            </p>
          </div>

          <div className="bs-arena">
            <FleetRemainder side="enemy" sizes={remainingSizes(match.yourShots)} />
            <Board
              label={`Поле соперника ${match.opponentNick}`}
              shots={match.yourShots}
              onCell={(x, y) => void shoot(x, y)}
              disabled={!match.yourTurn || match.status === 'finished'}
            />
            <FleetRemainder side="own" sizes={remainingSizes(match.incomingShots)} />
          </div>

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
              <h2>{match.youWon ? 'Победа' : 'Поражение'}</h2>
              <p className="muted">
                Потоплено кораблей: {match.yourShots.filter((shot) => shot.outcome === 'sunk').length}
                {' · '}
                выстрелов: {match.yourShots.length}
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
