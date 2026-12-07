import type { ChessColor } from '../engine/types';
import wK from './pieces/wK.svg';
import wQ from './pieces/wQ.svg';
import wR from './pieces/wR.svg';
import wB from './pieces/wB.svg';
import wN from './pieces/wN.svg';
import wP from './pieces/wP.svg';
import bK from './pieces/bK.svg';
import bQ from './pieces/bQ.svg';
import bR from './pieces/bR.svg';
import bB from './pieces/bB.svg';
import bN from './pieces/bN.svg';
import bP from './pieces/bP.svg';

const SOURCES: Record<string, string> = {
  'w-k': wK,
  'w-q': wQ,
  'w-r': wR,
  'w-b': wB,
  'w-n': wN,
  'w-p': wP,
  'b-k': bK,
  'b-q': bQ,
  'b-r': bR,
  'b-b': bB,
  'b-n': bN,
  'b-p': bP,
};

interface ChessPieceProps {
  /** Тип фигуры в нотации chess.js: p, n, b, r, q, k. */
  readonly type: string;
  readonly color: ChessColor;
  readonly className?: string;
}

/**
 * Фигуры набора cburnett — тот же рисунок, что в референсе (Lichess).
 * Автор Colin M.L. Burnett, лицензии CC BY-SA 3.0 / GPLv2+ / BSD —
 * см. deploy/licenses/PIECES-NOTICE.md.
 */
export function ChessPiece({ type, color, className }: ChessPieceProps) {
  const source = SOURCES[`${color}-${type}`] ?? SOURCES[`${color}-p`];
  return (
    <img
      className={`chess-piece${className ? ` ${className}` : ''}`}
      src={source}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}
