/** Превью каталога: позиция из партии, нарисованная теми же токенами. */
export function ChessPreview() {
  const pieces: { square: string; glyph: string; color: 'w' | 'b' }[] = [
    { square: 'c7', glyph: '♟', color: 'b' },
    { square: 'e6', glyph: '♞', color: 'b' },
    { square: 'g7', glyph: '♜', color: 'b' },
    { square: 'd5', glyph: '♟', color: 'b' },
    { square: 'd4', glyph: '♟', color: 'w' },
    { square: 'f4', glyph: '♞', color: 'w' },
    { square: 'c3', glyph: '♝', color: 'w' },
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
              {piece ? (
                <span className={`chess-piece chess-piece--${piece.color}`}>{piece.glyph}</span>
              ) : null}
            </span>
          );
        }),
      )}
    </div>
  );
}
