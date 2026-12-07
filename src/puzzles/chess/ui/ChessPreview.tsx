import { ChessPiece } from './pieces';

/** Превью каталога: позиция из партии, нарисованная теми же токенами. */
export function ChessPreview() {
  const pieces: { square: string; type: string; color: 'w' | 'b' }[] = [
    { square: 'c7', type: 'p', color: 'b' },
    { square: 'e6', type: 'n', color: 'b' },
    { square: 'g7', type: 'r', color: 'b' },
    { square: 'd5', type: 'p', color: 'b' },
    { square: 'd4', type: 'p', color: 'w' },
    { square: 'f4', type: 'n', color: 'w' },
    { square: 'c3', type: 'b', color: 'w' },
  ];
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];
  return (
    <div className="chess-preview" aria-hidden="true">
      {ranks.map((rank, row) =>
        files.map((file, column) => {
          const square = `${file}${rank}`;
          const piece = pieces.find((item) => item.square === square);
          const dark = (row + column) % 2 === 1;
          return (
            <span
              key={square}
              className={`chess-preview-square${dark ? ' chess-preview-square--dark' : ''}`}
            >
              {piece ? <ChessPiece type={piece.type} color={piece.color} /> : null}
            </span>
          );
        }),
      )}
    </div>
  );
}
