const PREVIEW_RECTS = [
  { x: 0, y: 0, w: 2, h: 2, value: 4 },
  { x: 2, y: 0, w: 3, h: 2, value: 6 },
  { x: 0, y: 2, w: 1, h: 3, value: 3 },
  { x: 1, y: 2, w: 2, h: 2, value: 4 },
  { x: 3, y: 2, w: 2, h: 3, value: 6 },
  { x: 1, y: 4, w: 2, h: 1, value: 2 },
];

export function ShikakuPreview() {
  return (
    <div className="game-preview" aria-hidden="true">
      <div className="game-preview-grid">
        {Array.from({ length: 25 }, (_, index) => (
          <span key={index} />
        ))}
      </div>
      {PREVIEW_RECTS.map((rect, index) => (
        <span
          key={index}
          className={`game-preview-rect game-preview-rect--c${index % 8}`}
          style={{
            left: `calc(${(rect.x / 5) * 100}% + 2px)`,
            top: `calc(${(rect.y / 5) * 100}% + 2px)`,
            width: `calc(${(rect.w / 5) * 100}% - 4px)`,
            height: `calc(${(rect.h / 5) * 100}% - 4px)`,
          }}
        >
          <span>{rect.value}</span>
        </span>
      ))}
    </div>
  );
}
