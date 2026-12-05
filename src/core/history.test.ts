import { describe, expect, it } from 'vitest';
import {
  HISTORY_LIMIT,
  canRedo,
  canUndo,
  createHistory,
  currentState,
  pushHistory,
  redoHistory,
  undoHistory,
} from './history';

describe('история', () => {
  it('двигается назад и вперёд', () => {
    let history = createHistory(0);
    history = pushHistory(history, 1);
    history = pushHistory(history, 2);
    expect(currentState(history)).toBe(2);
    expect(canUndo(history)).toBe(true);
    expect(canRedo(history)).toBe(false);

    history = undoHistory(history);
    expect(currentState(history)).toBe(1);
    expect(canRedo(history)).toBe(true);

    history = redoHistory(history);
    expect(currentState(history)).toBe(2);
  });

  it('не выходит за границы', () => {
    const history = createHistory(0);
    expect(canUndo(history)).toBe(false);
    expect(canRedo(history)).toBe(false);
    expect(undoHistory(history)).toBe(history);
    expect(redoHistory(history)).toBe(history);
  });

  it('обрезает будущее при новом ходе', () => {
    let history = createHistory(0);
    history = pushHistory(history, 1);
    history = pushHistory(history, 2);
    history = undoHistory(history);
    history = pushHistory(history, 3);
    expect(history.entries).toEqual([0, 1, 3]);
    expect(history.index).toBe(2);
  });

  it('ограничивает глубину и сохраняет актуальное состояние', () => {
    let history = createHistory(0);
    for (let value = 1; value <= HISTORY_LIMIT + 20; value += 1) {
      history = pushHistory(history, value);
    }
    expect(history.entries).toHaveLength(HISTORY_LIMIT);
    expect(currentState(history)).toBe(HISTORY_LIMIT + 20);
    expect(history.index).toBe(HISTORY_LIMIT - 1);
  });
});
