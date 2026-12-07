import { useEffect, useRef, useState } from 'react';
import type { Chess, Square } from 'chess.js';
import type { ChessColor } from '../engine/types';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

/**
 * Фигуры как на референсе: одинаковые залитые силуэты, белые получают светлую
 * заливку с тёмным контуром, чёрные — тёмную заливку.
 */
const GLYPHS: Record<string, string> = {
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
};

export function pieceGlyph(type: string): string {
  return GLYPHS[type] ?? GLYPHS['p'] ?? '';
}

const PIECE_TITLES: Record<string, string> = {
  k: 'король',
  q: 'ферзь',
  r: 'ладья',
  b: 'слон',
  n: 'конь',
  p: 'пешка',
};

/** Сколько миллисекунд длится перелёт фигуры между клетками. */
const MOVE_ANIMATION_MS = 320;

interface ChessBoardProps {
  readonly position: Chess;
  readonly orientation: ChessColor;
  readonly selected: string | null;
  readonly targets: readonly string[];
  readonly lastMove: { readonly from: string; readonly to: string } | null;
  readonly checkSquare: string | null;
  readonly disabled: boolean;
  readonly onSquare: (square: string) => void;
}

/** Доска 8×8: фигуры текстовые, цвета и линии — из токенов дизайн-системы. */
export function ChessBoard({
  position,
  orientation,
  selected,
  targets,
  lastMove,
  checkSquare,
  disabled,
  onSquare,
}: ChessBoardProps) {
  const board = position.board();
  const ranks = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const files = orientation === 'w' ? FILES : [...FILES].reverse();
  const targetsSet = new Set(targets);

  // Перелёт фигуры: показываем её поверх доски и ведём от исходной клетки к целевой.
  const [flight, setFlight] = useState<{
    readonly from: string;
    readonly to: string;
    readonly glyph: string;
    readonly color: ChessColor;
  } | null>(null);
  const flyingRef = useRef<HTMLSpanElement | null>(null);
  const previousMove = useRef<string | null>(null);

  useEffect(() => {
    const key = lastMove ? `${lastMove.from}-${lastMove.to}` : null;
    if (!key || key === previousMove.current) {
      previousMove.current = key;
      return undefined;
    }
    previousMove.current = key;
    if (!lastMove) return undefined;
    const piece = position.get(lastMove.to as Square);
    if (!piece) return undefined;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    if (reduced) return undefined;
    setFlight({
      from: lastMove.from,
      to: lastMove.to,
      glyph: pieceGlyph(piece.type),
      color: piece.color,
    });
    return undefined;
  }, [lastMove, position]);

  // Явный анимационный переход: старт всегда на исходной клетке, финиш — на целевой.
  useEffect(() => {
    if (!flight) return undefined;
    const element = flyingRef.current;
    const from = squarePercent(flight.from, orientation);
    const to = squarePercent(flight.to, orientation);
    if (element) {
      const dx = ((from.left - to.left) / 12.5) * 100;
      const dy = ((from.top - to.top) / 12.5) * 100;
      element.animate(
        [
          { transform: `translate(${dx}%, ${dy}%)` },
          { transform: 'translate(0%, 0%)' },
        ],
        {
          duration: MOVE_ANIMATION_MS,
          easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)',
          fill: 'forwards',
        },
      );
    }
    const timer = window.setTimeout(() => setFlight(null), MOVE_ANIMATION_MS + 30);
    return () => window.clearTimeout(timer);
  }, [flight, orientation]);

  const flightTo = flight ? squarePercent(flight.to, orientation) : null;

  return (
    <div className={`chess-board${flight ? ' is-animating' : ''}`} role="grid" aria-label="Шахматная доска">
      {ranks.map((rank, rowIndex) => (
        <div className="chess-row" role="row" key={rank}>
          {files.map((file, columnIndex) => {
            const square = `${file}${rank}`;
            const piece = board[8 - Number(rank)]?.[fileIndex(file)];
            const dark = (rowIndex + columnIndex) % 2 === 1;
            const classes = [
              'chess-square',
              dark ? 'chess-square--dark' : 'chess-square--light',
            ];
            if (selected === square) classes.push('is-selected');
            if (targetsSet.has(square)) classes.push('is-target');
            if (lastMove && (lastMove.from === square || lastMove.to === square)) {
              classes.push('is-last');
            }
            if (checkSquare === square) classes.push('is-check');
            const hidden = flight !== null && flight.to === square;
            return (
              <button
                key={square}
                type="button"
                role="gridcell"
                className={classes.join(' ')}
                disabled={disabled}
                aria-label={piece ? `${square}, ${PIECE_TITLES[piece.type]} ${piece.color === 'w' ? 'белых' : 'чёрных'}` : square}
                onClick={() => onSquare(square)}
              >
                {piece && !hidden ? (
                  <span className={`chess-piece chess-piece--${piece.color}`} aria-hidden="true">
                    {pieceGlyph(piece.type)}
                  </span>
                ) : null}
                {targetsSet.has(square) ? (
                  <span className="chess-target" aria-hidden="true" />
                ) : null}
                {rowIndex === 7 ? (
                  <span className="chess-coord chess-coord--file" aria-hidden="true">
                    {file}
                  </span>
                ) : null}
                {columnIndex === 0 ? (
                  <span className="chess-coord chess-coord--rank" aria-hidden="true">
                    {rank}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ))}

      {flight && flightTo ? (
        <span
          ref={flyingRef}
          className={`chess-flying chess-piece chess-piece--${flight.color}`}
          style={{ left: `${flightTo.left}%`, top: `${flightTo.top}%` }}
          aria-hidden="true"
        >
          {flight.glyph}
        </span>
      ) : null}
    </div>
  );
}

function fileIndex(file: string): number {
  return FILES.indexOf(file as (typeof FILES)[number]);
}

/** Координаты клетки в процентах от размера доски с учётом ориентации. */
function squarePercent(square: string, orientation: ChessColor): { left: number; top: number } {
  const file = square[0] ?? 'a';
  const rank = Number(square[1] ?? '1');
  const column = fileIndex(file);
  const row = 8 - rank;
  const shownColumn = orientation === 'w' ? column : 7 - column;
  const shownRow = orientation === 'w' ? row : 7 - row;
  return { left: shownColumn * 12.5, top: shownRow * 12.5 };
}
