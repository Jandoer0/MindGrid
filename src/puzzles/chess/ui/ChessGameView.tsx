import { useEffect, useMemo, useRef, useState } from 'react';
import type { Chess, Square } from 'chess.js';
import type { GameViewProps } from '../../../core/types';
import { difficultyLabel } from '../../../core/difficulty';
import { useProfile } from '../../../app/profile';
import { ApiError, requestEngineMove } from '../../../app/api';
import { playHit, playPlace } from '../../../app/sound';
import { chessEngine } from '../engine';
import { positionAfter, sideToMove } from '../engine/position';
import type { ChessMove, ChessState, PromotionPiece } from '../engine/types';
import { chessMeta } from '../meta';
import { ChessBoard } from './ChessBoard';

const PROMOTIONS: { piece: PromotionPiece; title: string }[] = [
  { piece: 'q', title: 'Ферзь' },
  { piece: 'r', title: 'Ладья' },
  { piece: 'b', title: 'Слон' },
  { piece: 'n', title: 'Конь' },
];

const PIECE_GLYPHS: Record<string, string> = {
  p: '♟',
  r: '♜',
  n: '♞',
  b: '♝',
  q: '♛',
  k: '♚',
};

const INITIAL_COUNTS: Record<string, number> = {
  wp: 8, wr: 2, wn: 2, wb: 2, wq: 1, wk: 1,
  bp: 8, br: 2, bn: 2, bb: 2, bq: 1, bk: 1,
};

function readState(definition: unknown, state: unknown): ChessState | null {
  try {
    return chessEngine.parseState(chessEngine.parseDefinition(definition), state);
  } catch {
    return null;
  }
}

function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429) return 'Компьютер занят. Нажмите «Повторить».';
    if (error.status >= 500) return 'Движок недоступен. Нажмите «Повторить».';
    return error.message;
  }
  return 'Нет связи с сервером. Нажмите «Повторить».';
}

/** Взятые фигуры: разница между начальным составом и текущей позицией. */
function capturedPieces(position: Chess): string[] {
  const current: Record<string, number> = {};
  for (const row of position.board()) {
    for (const cell of row) {
      if (!cell) continue;
      const key = `${cell.color}${cell.type}`;
      current[key] = (current[key] ?? 0) + 1;
    }
  }
  const captured: string[] = [];
  for (const [key, initial] of Object.entries(INITIAL_COUNTS)) {
    const missing = initial - (current[key] ?? 0);
    const side = key[0] === 'w' ? 'b' : 'w';
    for (let index = 0; index < Math.max(0, missing); index += 1) {
      captured.push(`${side}${key[1]}`);
    }
  }
  return captured;
}

function findKing(position: Chess): string | null {
  for (const row of position.board()) {
    for (const cell of row) {
      if (cell && cell.type === 'k' && cell.color === position.turn()) {
        return cell.square;
      }
    }
  }
  return null;
}

export function ChessGameView(props: GameViewProps) {
  const parsed = useMemo(() => readState(props.definition, props.state), [props.definition, props.state]);
  if (!parsed) {
    return (
      <p className="notice notice--error" role="alert">
        Не удалось прочитать шахматную партию.
      </p>
    );
  }
  return <ChessBoardView {...props} state={parsed} />;
}

interface BoardViewProps extends GameViewProps {
  readonly state: ChessState;
}

function ChessBoardView({
  state,
  disabled,
  onMove,
  onInvalidMove,
}: BoardViewProps) {
  const { profile } = useProfile();
  const [selected, setSelected] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null);
  const inFlight = useRef(false);

  const position = useMemo(() => positionAfter(state.moves), [state.moves]);
  const playerTurn = sideToMove(state.moves) === state.playerColor;
  const engineTurn = state.status === 'playing' && !playerTurn;
  const orientation = flipped ? (state.playerColor === 'w' ? 'b' : 'w') : state.playerColor;

  const targets = useMemo(() => {
    if (!selected) return [];
    return position.moves({ square: selected as Square, verbose: true }).map((move) => move.to);
  }, [position, selected]);

  const history = useMemo(() => position.history({ verbose: true }), [position]);
  const lastMove = history.at(-1) ?? null;
  const checkSquare = position.inCheck() ? findKing(position) : null;

  // Ход компьютера запрашивается один раз на позицию; повтор — по кнопке.
  useEffect(() => {
    if (!engineTurn || disabled || inFlight.current) return;
    inFlight.current = true;
    setThinking(true);
    setEngineError(null);
    requestEngineMove({
      token: profile.token,
      moves: state.moves,
      color: state.playerColor,
      difficulty: state.difficulty,
    })
      .then((reply) => onMove({ type: 'engine-move', uci: reply.uci }))
      .catch((error: unknown) => {
        setEngineError(errorText(error));
        onInvalidMove?.(errorText(error));
      })
      .finally(() => {
        inFlight.current = false;
        setThinking(false);
      });
  }, [
    engineTurn,
    disabled,
    state.moves,
    state.playerColor,
    state.difficulty,
    profile.token,
    onMove,
    onInvalidMove,
    retry,
  ]);

  const movable = (square: string): boolean => {
    const piece = position.get(square as Square);
    return Boolean(piece && piece.color === state.playerColor);
  };

  const applyMove = (move: Extract<ChessMove, { type: 'move' }>) => {
    setSelected(null);
    playPlace();
    try {
      const next = positionAfter([...state.moves, `${move.from}${move.to}${move.promotion ?? ''}`]);
      if (next.inCheck()) playHit();
    } catch {
      // Ход отклонит движок партии; звук не критичен.
    }
    onMove(move);
  };

  const onSquare = (square: string) => {
    if (disabled || !playerTurn) return;
    if (!selected) {
      if (movable(square)) setSelected(square);
      return;
    }
    if (targets.includes(square as Square)) {
      const piece = position.get(selected as Square);
      if (piece?.type === 'p' && (square[1] === '8' || square[1] === '1')) {
        setPromotion({ from: selected, to: square });
        return;
      }
      applyMove({ type: 'move', from: selected, to: square });
      return;
    }
    setSelected(movable(square) ? square : null);
  };

  const rows: { number: number; white: string; black: string }[] = [];
  for (const [index, entry] of position.history().entries()) {
    const rowIndex = Math.floor(index / 2);
    const row = rows[rowIndex] ?? { number: rowIndex + 1, white: '', black: '' };
    if (index % 2 === 0) row.white = entry;
    else row.black = entry;
    rows[rowIndex] = row;
  }

  const captured = capturedPieces(position);
  const statusText =
    state.status === 'lost'
      ? 'Мат. Партия проиграна'
      : state.status === 'won'
        ? 'Мат. Партия выиграна'
        : state.status === 'draw'
          ? 'Ничья'
          : playerTurn
            ? 'Ваш ход'
            : thinking
              ? 'Компьютер думает…'
              : 'Ход компьютера';

  return (
    <div className="chess">
      <div className="chess-top">
        <p className="bs-status" aria-live="polite" data-turn={playerTurn ? 'you' : 'enemy'}>
          {statusText}
        </p>
        <button
          type="button"
          className="button button--small button--ghost"
          onClick={() => setFlipped((value) => !value)}
        >
          Перевернуть
        </button>
      </div>

      <ChessBoard
        position={position}
        orientation={orientation}
        selected={selected}
        targets={targets}
        lastMove={lastMove ? { from: lastMove.from, to: lastMove.to } : null}
        checkSquare={checkSquare}
        disabled={disabled || !playerTurn}
        onSquare={onSquare}
      />

      <div className="chess-captured" aria-label="Взятые фигуры">
        {captured.length === 0 ? (
          <span className="chess-captured-empty">Взятых фигур нет</span>
        ) : (
          captured.map((piece, index) => (
            <span
              key={`${piece}-${index}`}
              className={`chess-piece chess-piece--${piece[0] === 'w' ? 'w' : 'b'}`}
              aria-hidden="true"
            >
              {PIECE_GLYPHS[piece[1] ?? 'p']}
            </span>
          ))
        )}
      </div>

      <div className="chess-actions">
        <button
          type="button"
          className="button button--small button--ghost"
          disabled={disabled || state.status !== 'playing'}
          onClick={() => onMove({ type: 'resign' })}
        >
          Сдаться
        </button>
        {engineError ? (
          <button
            type="button"
            className="button button--small button--primary"
            onClick={() => setRetry((value) => value + 1)}
          >
            Повторить ход компьютера
          </button>
        ) : null}
        <span className="chess-hintline">
          {state.playerColor === 'w' ? 'Белые' : 'Чёрные'} ·{' '}
          {difficultyLabel(chessMeta, state.difficulty)}
        </span>
      </div>

      {promotion ? (
        <div className="chess-promotion" role="group" aria-label="Превращение пешки">
          {PROMOTIONS.map((option) => (
            <button
              key={option.piece}
              type="button"
              className="button button--small button--ghost"
              onClick={() => {
                const pending = promotion;
                setPromotion(null);
                applyMove({
                  type: 'move',
                  from: pending.from,
                  to: pending.to,
                  promotion: option.piece,
                });
              }}
            >
              {option.title}
            </button>
          ))}
        </div>
      ) : null}

      {rows.length > 0 ? (
        <ol className="chess-moves" aria-label="История ходов">
          {rows.map((row) => (
            <li key={row.number}>
              <span className="chess-move-number">{row.number}.</span>
              <span>{row.white}</span>
              <span>{row.black}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
