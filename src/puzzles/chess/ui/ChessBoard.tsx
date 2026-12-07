import type { Chess } from 'chess.js';
import type { ChessColor } from '../engine/types';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

const GLYPHS: Record<string, string> = {
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
};

export function squareName(fileIndex: number, rankIndex: number): string {
  const rank = RANKS[rankIndex];
  const file = FILES[fileIndex];
  return `${file ?? 'a'}${rank ?? '1'}`;
}

const PIECE_TITLES: Record<string, string> = {
  k: 'король',
  q: 'ферзь',
  r: 'ладья',
  b: 'слон',
  n: 'конь',
  p: 'пешка',
};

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

  return (
    <div className="chess-board" role="grid" aria-label="Шахматная доска">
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
                {piece ? (
                  <span className={`chess-piece chess-piece--${piece.color}`} aria-hidden="true">
                    {GLYPHS[piece.type]}
                  </span>
                ) : null}
                {targetsSet.has(square) ? (
                  <span className="chess-target" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function fileIndex(file: string): number {
  return FILES.indexOf(file as (typeof FILES)[number]);
}
