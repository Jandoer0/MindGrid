import type { ChessColor } from '../engine/types';

interface ChessPieceProps {
  /** Тип фигуры в нотации chess.js: p, n, b, r, q, k. */
  readonly type: string;
  readonly color: ChessColor;
  readonly className?: string;
}

/**
 * Векторные фигуры в духе Staunton: сплошные силуэты с общим контуром.
 * Белые заливаются светлым, чёрные — тёмным; контур задаётся токенами темы.
 */
export function ChessPiece({ type, color, className }: ChessPieceProps) {
  return (
    <svg
      className={`chess-piece chess-piece--${color}${className ? ` ${className}` : ''}`}
      viewBox="0 0 45 45"
      role="img"
      aria-hidden="true"
      focusable="false"
    >
      <g
        fill="currentColor"
        stroke="currentColor"
        strokeWidth={0.9}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {shapesFor(type)}
      </g>
    </svg>
  );
}

const base = (
  <>
    <path d="M14.4 34.6h16.2v3.6a3 3 0 0 1-3 3H17.4a3 3 0 0 1-3-3z" />
    <path d="M13.2 34.6h18.6a1.6 1.6 0 0 1 0 2H13.2a1.6 1.6 0 0 1 0-2z" />
  </>
);

function shapesFor(type: string) {
  switch (type) {
    case 'p':
      return (
        <>
          <circle cx="22.5" cy="13.4" r="5.3" />
          <path d="M18.4 19.4h8.2c0 3.9-2.7 5-2.7 8.3h-2.8c0-3.3-2.7-4.4-2.7-8.3z" />
          <path d="M17.2 27.4h10.6a2.6 2.6 0 0 1 0 4.2H17.2a2.6 2.6 0 0 1 0-4.2z" />
          {base}
        </>
      );
    case 'r':
      return (
        <>
          <path d="M13.6 8h4.2v3.4h3.4V8h3.6v3.4h3.4V8h4.2v9.4H13.6z" />
          <path d="M17.2 17.4h10.6l1.3 12.4H15.9z" />
          <path d="M15.4 29.4h14.2a2.4 2.4 0 0 1 0 4.4H15.4a2.4 2.4 0 0 1 0-4.4z" />
          {base}
        </>
      );
    case 'n':
      return (
        <>
          <path d="M18 31.6c0-3.6.9-6.4 2.6-8.6-1.7.5-3.3.1-4.2-1-1-1.2-1-2.9-.1-4.1.8-1.1 2.2-1.6 3.6-1.2.7-2.6 2-5 3.7-6.9 1.1-1.3 2.4-2.4 3.9-3.1l-.2-2 3.1-.5 1.1 3.1c1 2.3 1.8 4.9 2.2 7.6.4 2.6.6 5.4.6 8.2v8.5z" />
          <path d="M16.6 31.6h16.8a2.4 2.4 0 0 1 0 4.4H16.6a2.4 2.4 0 0 1 0-4.4z" />
        </>
      );
    case 'b':
      return (
        <>
          <circle cx="22.5" cy="8" r="1.8" />
          <path d="M22.5 10.2c4 3.3 6.4 7.6 6.4 11.5 0 2.2-.8 3.9-2.2 4.9H18.3c-1.4-1-2.2-2.7-2.2-4.9 0-3.9 2.4-8.2 6.4-11.5z" />
          <path d="M17.2 26.4h10.6a2.6 2.6 0 0 1 0 4.4H17.2a2.6 2.6 0 0 1 0-4.4z" />
          {base}
        </>
      );
    case 'q':
      return (
        <>
          <circle cx="12.6" cy="12.4" r="2.2" />
          <circle cx="22.5" cy="8.6" r="2.4" />
          <circle cx="32.4" cy="12.4" r="2.2" />
          <path d="M12.6 14.4l4 5.6 5.9-8.8 5.9 8.8 4-5.6 1.9 9.4H10.7z" />
          <path d="M14.4 23.8h16.2a2.6 2.6 0 0 1 0 4.4H14.4a2.6 2.6 0 0 1 0-4.4z" />
          {base}
        </>
      );
    case 'k':
    default:
      return (
        <>
          <path d="M21.4 4.6h2.2v2.6h2.6v2.2h-2.6v2.6h-2.2V9.4h-2.6V7.2h2.6z" />
          <path d="M14.6 14.2h15.8l1.6 8.4H13z" />
          <path d="M16.6 22.6h11.8l1.2 8.2H15.4z" />
          <path d="M14.4 30.8h16.2a2.4 2.4 0 0 1 0 3.8H14.4a2.4 2.4 0 0 1 0-3.8z" />
          {base}
        </>
      );
  }
}
