export function BattleshipPreview() {
  const cells = Array.from({ length: 64 }, (_, index) => index);
  const ships = new Set([9, 10, 11, 18, 27, 36, 28, 44]);
  const sunk = new Set([27, 36]);
  return (
    <div className="game-preview bs-preview" aria-hidden="true">
      <div className="bs-preview-grid">
        {cells.map((cell) => (
          <span
            key={cell}
            className={`bs-preview-cell${ships.has(cell) ? ' is-ship' : ''}${
              sunk.has(cell) ? ' is-sunk' : ''
            }`}
          />
        ))}
      </div>
    </div>
  );
}
