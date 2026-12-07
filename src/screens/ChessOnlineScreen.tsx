import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useProfile } from '../app/profile';
import {
  ApiError,
  chessAction,
  enqueueChessMatch,
  fetchActiveChessMatch,
  fetchChessMatch,
  leaveChessQueue,
  leaveMatch,
  subscribeChessMatch,
  type ChessMatchView,
} from '../app/api';
import {
  playCheck,
  playDraw,
  playLose,
  playPieceCapture,
  playPieceMove,
  playWin,
} from '../app/sound';
import type { Square } from 'chess.js';
import { positionAfter } from '../puzzles/chess/engine/position';
import { AdvantageBar } from '../puzzles/chess/ui/AdvantageBar';
import { ChessBoard } from '../puzzles/chess/ui/ChessBoard';
import { ChessPiece } from '../puzzles/chess/ui/pieces';
import { capturedOf, materialBalance } from '../puzzles/chess/ui/material';
import { Icon } from '../components/Icons';

interface ChessOnlineScreenProps {
  readonly onExit: () => void;
}

type Stage =
  | { readonly kind: 'loading' }
  | { readonly kind: 'idle' }
  | { readonly kind: 'searching' }
  | { readonly kind: 'match'; readonly view: ChessMatchView }
  | { readonly kind: 'error'; readonly message: string };

const SEARCH_POLL_MS = 2500;
const SEARCH_TIMEOUT_MS = 120_000;
/** Ход соперника приходит мгновенно; пауза даёт заметить смену позиции. */
const OPPONENT_MOVE_DELAY_MS = 350;

function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) return error.message;
    if (error.status === 403) return 'Вы не участник этого матча.';
    return 'Не удалось обновить матч. Проверьте связь.';
  }
  return 'Нет связи с сервером.';
}

export function ChessOnlineScreen({ onExit }: ChessOnlineScreenProps) {
  const { profile } = useProfile();
  const [stage, setStage] = useState<Stage>({ kind: 'loading' });
  const [notice, setNotice] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const applied = useRef<{ id: string; version: number } | null>(null);
  const stageViewRef = useRef<ChessMatchView | null>(null);
  const latestView = useRef<ChessMatchView | null>(null);
  const pendingView = useRef<number | null>(null);
  const announced = useRef<{ id: string; moves: number }>({ id: '', moves: 0 });

  const applyView = useCallback((view: ChessMatchView) => {
    const previous = applied.current;
    if (previous && previous.id === view.id && view.version < previous.version) return;
    const shown = stageViewRef.current;
    const grew = shown?.id === view.id && view.moves.length > shown.moves.length;
    applied.current = { id: view.id, version: view.version };
    latestView.current = view;
    if (pendingView.current !== null) {
      window.clearTimeout(pendingView.current);
      pendingView.current = null;
    }
    // Ход соперника показываем с паузой, чтобы его не проглатывал взгляд.
    // Таймер перезапускается на каждое новое состояние: применяется всегда
    // самое свежее, иначе запоздавший таймер откатил бы позицию назад.
    if (grew) {
      pendingView.current = window.setTimeout(() => {
        pendingView.current = null;
        const current = latestView.current;
        if (current) setStage({ kind: 'match', view: current });
      }, OPPONENT_MOVE_DELAY_MS);
      return;
    }
    setStage({ kind: 'match', view });
  }, []);

  useEffect(
    () => () => {
      if (pendingView.current !== null) window.clearTimeout(pendingView.current);
    },
    [],
  );

  const refresh = useCallback(
    async (matchId: string) => {
      try {
        applyView(await fetchChessMatch(matchId, profile.token));
        setNotice(null);
      } catch (error) {
        setNotice(errorText(error));
      }
    },
    [applyView, profile.token],
  );

  // Возврат в незавершённый матч.
  useEffect(() => {
    let cancelled = false;
    fetchActiveChessMatch(profile.token)
      .then(({ match }) => {
        if (cancelled) return;
        setStage(match ? { kind: 'match', view: match } : { kind: 'idle' });
      })
      .catch((error: unknown) => {
        if (!cancelled) setStage({ kind: 'error', message: errorText(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [profile.token]);

  // Поиск соперника: опрос активного матча и повторная постановка в очередь.
  useEffect(() => {
    if (stage.kind !== 'searching') return undefined;
    let cancelled = false;
    const started = Date.now();
    const queue = () => {
      enqueueChessMatch(profile.token)
        .then((result) => {
          if (cancelled) return;
          if (result.status === 'matched' && result.matchId) {
            void refresh(result.matchId);
          }
        })
        .catch(() => {
          if (!cancelled) setNotice('Не удалось встать в очередь. Проверьте связь.');
        });
    };
    const poll = () => {
      fetchActiveChessMatch(profile.token)
        .then(({ match }) => {
          if (!cancelled && match) setStage({ kind: 'match', view: match });
        })
        .catch(() => undefined);
    };
    queue();
    const poller = window.setInterval(() => {
      poll();
      if (Date.now() - started > 10_000) queue();
    }, SEARCH_POLL_MS);
    const timeout = window.setTimeout(() => {
      if (cancelled) return;
      setStage({ kind: 'idle' });
      setNotice('Соперник не нашёлся. Попробуйте ещё раз.');
      void leaveChessQueue(profile.token).catch(() => undefined);
    }, SEARCH_TIMEOUT_MS);
    return () => {
      cancelled = true;
      window.clearInterval(poller);
      window.clearTimeout(timeout);
    };
  }, [stage.kind, profile.token, refresh]);

  const match = stage.kind === 'match' ? stage.view : null;
  stageViewRef.current = match;
  const matchId = match?.id ?? null;
  const finished = match?.status === 'finished';

  // Живые обновления и подстраховка запросом.
  useEffect(() => {
    if (!matchId || finished) return undefined;
    const unsubscribe = subscribeChessMatch(matchId, profile.token, applyView);
    const timer = window.setInterval(() => void refresh(matchId), 5000);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, [matchId, finished, profile.token, applyView, refresh]);

  // Звуки и объявление результата — один раз на матч.
  useEffect(() => {
    if (!match) return;
    if (announced.current.id !== match.id) {
      announced.current = { id: match.id, moves: match.moves.length };
      return;
    }
    if (match.moves.length > announced.current.moves) {
      announced.current = { id: match.id, moves: match.moves.length };
      try {
        const board = positionAfter(match.moves);
        const played = board.history({ verbose: true }).at(-1);
        if (played?.captured) playPieceCapture();
        else playPieceMove();
        if (board.inCheck()) playCheck();
      } catch {
        // Повреждённая партия не должна ломать звук.
      }
    }
    if (match.status === 'finished') {
      if (match.drew) playDraw();
      else if (match.youWon) playWin();
      else playLose();
    }
  }, [match]);

  const board = useMemo(() => {
    if (!match) return null;
    try {
      return positionAfter(match.moves);
    } catch {
      return null;
    }
  }, [match]);

  const targets = useMemo(() => {
    if (!board || !selected || !match || !match.yourTurn) return [];
    return board.moves({ square: selected as Square, verbose: true }).map((move) => move.to);
  }, [board, selected, match]);

  const lastMove = board?.history({ verbose: true }).at(-1) ?? null;
  const checkSquare =
    board && board.inCheck()
      ? (board
          .board()
          .flat()
          .find((cell) => cell && cell.type === 'k' && cell.color === board.turn())?.square ?? null)
      : null;

  const send = async (run: () => Promise<ChessMatchView>) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      applyView(await run());
    } catch (error) {
      setNotice(errorText(error));
      if (matchId) void refresh(matchId);
    } finally {
      setBusy(false);
    }
  };

  const onSquare = (square: string) => {
    if (!match || !board || !match.yourTurn || finished || busy) return;
    const piece = board.get(square as Square);
    if (!selected) {
      if (piece && piece.color === match.yourColor) setSelected(square);
      return;
    }
    if (targets.includes(square as Square)) {
      const uci = `${selected}${square}`;
      const selectedPiece = board.get(selected as Square);
      setSelected(null);
      const promotion =
        selectedPiece?.type === 'p' && (square[1] === '8' || square[1] === '1') ? 'q' : '';
      void send(() =>
        chessAction(match.id, profile.token, 'move', { uci: `${uci}${promotion}` }),
      );
      return;
    }
    setSelected(piece && piece.color === match.yourColor ? square : null);
  };

  const startSearch = () => {
    setNotice(null);
    setStage({ kind: 'searching' });
  };

  const cancelSearch = async () => {
    await leaveChessQueue(profile.token).catch(() => undefined);
    setStage({ kind: 'idle' });
  };

  const surrender = async () => {
    if (!match) return;
    await leaveMatch(match.id, profile.token).catch(() => undefined);
    void refresh(match.id);
  };

  const orientation = match
    ? flipped
      ? match.yourColor === 'w'
        ? 'b'
        : 'w'
      : match.yourColor
    : 'w';

  return (
    <div className="screen online">
      <header className="game-header">
        <button type="button" className="icon-button" onClick={onExit} aria-label="В каталог">
          <Icon name="back" />
        </button>
        <div className="game-title">
          <h1>Шахматы</h1>
          <p>Игра с другим игроком</p>
        </div>
      </header>

      {notice ? (
        <p className="notice notice--error" role="alert">
          {notice}
        </p>
      ) : null}

      {stage.kind === 'loading' ? <p className="muted">Проверяем матчи…</p> : null}
      {stage.kind === 'error' ? <p className="notice notice--error">{stage.message}</p> : null}

      {stage.kind === 'idle' ? (
        <section className="online-card">
          <h2>Партия по ссылке</h2>
          <p>
            Соперник найдётся автоматически. Цвета фигур распределяются случайно,
            ходы проверяет сервер.
          </p>
          <button type="button" className="button button--primary" onClick={startSearch}>
            Найти соперника
          </button>
        </section>
      ) : null}

      {stage.kind === 'searching' ? (
        <section className="online-card">
          <span className="spinner spinner--large" />
          <p>Ищем соперника…</p>
          <button type="button" className="button button--ghost" onClick={() => void cancelSearch()}>
            Отменить поиск
          </button>
        </section>
      ) : null}

      {match && board ? (
        <div className="chess">
          <div className="chess-top">
            <p
              className="bs-status"
              aria-live="polite"
              data-turn={match.yourTurn ? 'you' : 'enemy'}
            >
              {finished
                ? match.drew
                  ? 'Ничья'
                  : match.youWon
                    ? 'Победа'
                    : 'Поражение'
                : match.yourTurn
                  ? 'Ваш ход'
                  : 'Ход соперника'}
            </p>
            <div className="chess-trophies chess-trophies--mine" aria-label="Мои трофеи">
              {capturedOf(board, match.yourColor === 'w' ? 'b' : 'w').map((piece, index) => (
                <ChessPiece
                key={`mine-${piece}-${index}`}
                type={piece[1] ?? 'p'}
                color={piece[0] === 'w' ? 'w' : 'b'}
              />
              ))}
            </div>
          </div>

          <p className="online-opponent">
            Соперник: <strong>{match.opponentNick}</strong> · вы играете{' '}
            {match.yourColor === 'w' ? 'белыми' : 'чёрными'}
            {match.result ? ` · счёт ${match.result}` : ''}
          </p>

          <ChessBoard
            position={board}
            orientation={orientation}
            selected={selected}
            targets={targets}
            lastMove={lastMove ? { from: lastMove.from, to: lastMove.to } : null}
            checkSquare={checkSquare}
            disabled={!match.yourTurn || finished || busy}
            onSquare={onSquare}
          />

          <AdvantageBar
            balance={materialBalance(board)}
            yourColor={match.yourColor}
            orientation={orientation}
          />

          <div className="chess-actions">
            {!finished ? (
              <>
                <button
                  type="button"
                  className="button button--small button--ghost"
                  onClick={() => void surrender()}
                  disabled={busy}
                >
                  Сдаться
                </button>
                <button
                  type="button"
                  className="button button--small button--ghost"
                  disabled={busy || match.yourDrawOffer}
                  onClick={() =>
                    void send(() =>
                      chessAction(match.id, profile.token, 'draw', { action: 'offer' }),
                    )
                  }
                >
                  {match.yourDrawOffer ? 'Ничья предложена' : 'Предложить ничью'}
                </button>
              </>
            ) : (
              <button type="button" className="button button--small button--primary" onClick={onExit}>
                В каталог
              </button>
            )}
            <button
              type="button"
              className="button button--small button--ghost"
              onClick={() => setFlipped((value) => !value)}
            >
              Перевернуть
            </button>
          </div>

          <div className="chess-trophies chess-trophies--theirs" aria-label="Трофеи противника">
            {capturedOf(board, match.yourColor).map((piece, index) => (
              <ChessPiece
                key={`theirs-${piece}-${index}`}
                type={piece[1] ?? 'p'}
                color={piece[0] === 'w' ? 'w' : 'b'}
              />
            ))}
          </div>

          {match.incomingDrawOffer && !finished ? (
            <div className="chess-promotion" role="group" aria-label="Предложение ничьей">
              <span className="chess-hintline">Соперник предлагает ничью</span>
              <button
                type="button"
                className="button button--small button--primary"
                onClick={() =>
                  void send(() =>
                    chessAction(match.id, profile.token, 'draw', { action: 'accept' }),
                  )
                }
              >
                Принять
              </button>
              <button
                type="button"
                className="button button--small button--ghost"
                onClick={() =>
                  void send(() =>
                    chessAction(match.id, profile.token, 'draw', { action: 'decline' }),
                  )
                }
              >
                Отклонить
              </button>
            </div>
          ) : null}

          {match.moves.length > 0 ? (
            <ol className="chess-moves" aria-label="История ходов">
              {match.moves.map((uci, index) => (
                <li key={`${uci}-${index}`}>
                  <span className="chess-move-number">{Math.floor(index / 2) + 1}.</span>
                  <span>{index % 2 === 0 ? uci : ''}</span>
                  <span>{index % 2 === 1 ? uci : ''}</span>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
