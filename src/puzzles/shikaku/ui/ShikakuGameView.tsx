import { useCallback, useMemo, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import {
  checkPlacement,
  normalizeRect,
  type ShikakuDefinition,
  type ShikakuHint,
  type ShikakuRect,
  type ShikakuState,
  type ShikakuMoveReason,
} from '../engine';
import type { GameViewProps } from '../../../core/types';
import { playPlace, playRemove } from '../../../app/sound';
import { parseDefinition, parseStateWithDefinition } from '../engine/rules';
import { pickRectColor, rectColorKey } from './palette';

const REASON_TEXT: Record<ShikakuMoveReason, string> = {
  'invalid-rect': 'Выделение не распознано',
  'out-of-bounds': 'Прямоугольник выходит за границы поля',
  overlap: 'Прямоугольники не должны пересекаться',
  'no-clue': 'В прямоугольнике должно быть число',
  'multiple-clues': 'В прямоугольнике должно быть ровно одно число',
  'wrong-area': 'Площадь не совпадает с числом',
  'not-found': 'Прямоугольник уже удалён',
  'invalid-move': 'Некорректный ход',
};

interface DragState {
  pointerId: number;
  anchorX: number;
  anchorY: number;
  currentX: number;
  currentY: number;
  moved: boolean;
}

interface Preview {
  rect: ShikakuRect;
  valid: boolean;
}

function styleForRect(rect: ShikakuRect, width: number, height: number) {
  return {
    left: `calc(${(rect.x / width) * 100}% + 3px)`,
    top: `calc(${(rect.y / height) * 100}% + 3px)`,
    width: `calc(${(rect.width / width) * 100}% - 6px)`,
    height: `calc(${(rect.height / height) * 100}% - 6px)`,
  };
}

export function ShikakuGameView({
  definition: rawDefinition,
  state: rawState,
  hint: rawHint,
  disabled,
  onMove,
  onInvalidMove,
}: GameViewProps) {
  let definition: ShikakuDefinition | null = null;
  let state: ShikakuState | null = null;
  let hint: ShikakuHint | null = null;
  try {
    definition = parseDefinition(rawDefinition);
    state = parseStateWithDefinition(rawState);
    if (rawHint) {
      const candidate = rawHint as ShikakuHint;
      if (candidate.rect && candidate.clue) hint = candidate;
    }
  } catch {
    return (
      <div className="board-error" role="alert">
        Не удалось прочитать данные головоломки.
      </div>
    );
  }

  return (
    <ShikakuBoard
      definition={definition}
      state={state}
      hint={hint}
      disabled={disabled}
      onMove={onMove}
      onInvalidMove={onInvalidMove}
    />
  );
}

interface BoardProps {
  definition: ShikakuDefinition;
  state: ShikakuState;
  hint: ShikakuHint | null;
  disabled: boolean;
  onMove: (move: unknown) => void;
  onInvalidMove?: (message: string) => void;
}

function ShikakuBoard({
  definition,
  state,
  hint,
  disabled,
  onMove,
  onInvalidMove,
}: BoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  // Цвет фиксируется за геометрией площади: отмена хода и перерисовка
  // возвращают её тем же цветом, а удаление не перекрашивает соседей.
  const rectColorsRef = useRef(new Map<string, number>());
  const { width, height } = definition;

  const rectColors = useMemo(() => {
    const assigned = rectColorsRef.current;
    for (const rect of state.rects) {
      const key = rectColorKey(rect);
      if (!assigned.has(key)) assigned.set(key, pickRectColor(rect, state.rects, assigned));
    }
    return assigned;
  }, [state.rects]);

  const cellFromEvent = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const board = boardRef.current;
      if (!board) return null;
      const bounds = board.getBoundingClientRect();
      if (bounds.width === 0 || bounds.height === 0) return null;
      const x = Math.floor(((clientX - bounds.left) / bounds.width) * width);
      const y = Math.floor(((clientY - bounds.top) / bounds.height) * height);
      return {
        x: Math.max(0, Math.min(width - 1, x)),
        y: Math.max(0, Math.min(height - 1, y)),
      };
    },
    [width, height],
  );

  const rectForDrag = useCallback(
    (drag: DragState): ShikakuRect =>
      normalizeRect(
        { x: drag.anchorX, y: drag.anchorY, width: 1, height: 1 },
        { x: drag.currentX, y: drag.currentY, width: 1, height: 1 },
      ),
    [],
  );

  const updatePreview = useCallback(
    (drag: DragState) => {
      const rect = rectForDrag(drag);
      setPreview({ rect, valid: checkPlacement(state, rect) === null });
    },
    [rectForDrag, state],
  );

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || dragRef.current) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const cell = cellFromEvent(event.clientX, event.clientY);
    if (!cell) return;
    event.preventDefault();
    boardRef.current?.setPointerCapture(event.pointerId);
    const drag: DragState = {
      pointerId: event.pointerId,
      anchorX: cell.x,
      anchorY: cell.y,
      currentX: cell.x,
      currentY: cell.y,
      moved: false,
    };
    dragRef.current = drag;
    updatePreview(drag);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const cell = cellFromEvent(event.clientX, event.clientY);
    if (!cell) return;
    if (cell.x !== drag.currentX || cell.y !== drag.currentY) {
      drag.currentX = cell.x;
      drag.currentY = cell.y;
      drag.moved = true;
      updatePreview(drag);
    }
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setPreview(null);
    if (boardRef.current?.hasPointerCapture(event.pointerId)) {
      boardRef.current.releasePointerCapture(event.pointerId);
    }
    if (disabled) return;

    if (!drag.moved) {
      const existing = state.rects.find(
        (rect) =>
          drag.anchorX >= rect.x &&
          drag.anchorX < rect.x + rect.width &&
          drag.anchorY >= rect.y &&
          drag.anchorY < rect.y + rect.height,
      );
      if (existing) {
        playRemove();
        onMove({ type: 'remove', rect: existing });
        return;
      }
      const single = { x: drag.anchorX, y: drag.anchorY, width: 1, height: 1 };
      const reason = checkPlacement(state, single);
      if (reason) {
        onInvalidMove?.(REASON_TEXT[reason]);
        return;
      }
      onMove({ type: 'add', rect: single });
      playPlace();
      return;
    }

    const rect = rectForDrag(drag);
    const reason = checkPlacement(state, rect);
    if (reason) {
      onInvalidMove?.(REASON_TEXT[reason]);
      return;
    }
    onMove({ type: 'add', rect });
    playPlace();
  };

  const cancelDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setPreview(null);
  };

  const cells = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      cells.push(<div className="shikaku-cell" key={`${x}:${y}`} />);
    }
  }

  return (
    <div
      ref={boardRef}
      className={`shikaku-board${disabled ? ' is-disabled' : ''}`}
      style={
        {
          aspectRatio: `${width} / ${height}`,
          '--cols': width,
          '--rows': height,
          fontSize: `${Math.max(10, Math.min(22, 120 / width))}px`,
        } as CSSProperties
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={cancelDrag}
      onLostPointerCapture={cancelDrag}
      onContextMenu={(event) => event.preventDefault()}
      role="application"
      aria-label={`Поле Shikaku ${width} на ${height}. Выделяйте прямоугольники перетаскиванием, касание прямоугольника удаляет его.`}
    >
      <div className="shikaku-grid" aria-hidden="true">
        {cells}
      </div>
      <div className="shikaku-rects" aria-hidden="true">
        {state.rects.map((rect, index) => (
          <div
            key={`${rect.x}:${rect.y}:${rect.width}:${rect.height}:${index}`}
            className={`shikaku-rect shikaku-rect--c${rectColors.get(rectColorKey(rect)) ?? 0}`}
            style={styleForRect(rect, width, height)}
          />
        ))}
      </div>
      <div className="shikaku-grid shikaku-clue-layer" aria-hidden="true">
        {cells.map((_, index) => {
          const x = index % width;
          const y = Math.floor(index / width);
          const clue = definition.clues.find((item) => item.x === x && item.y === y);
          return (
            <div className="shikaku-cell" key={`clue:${x}:${y}`}>
              {clue ? <span className="shikaku-clue">{clue.value}</span> : null}
            </div>
          );
        })}
      </div>
      {hint ? (
        <div
          className="shikaku-hint"
          style={styleForRect(hint.rect, width, height)}
          aria-hidden="true"
        />
      ) : null}
      {preview ? (
        <div
          className={`shikaku-preview${preview.valid ? ' is-valid' : ' is-invalid'}`}
          style={styleForRect(preview.rect, width, height)}
          aria-hidden="true"
        />
      ) : null}
    </div>
  );
}
