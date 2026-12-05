/** История состояний: снимки, а не обратимые ходы — модуль сам решает, что хранить. */
export interface History<State> {
  readonly entries: readonly State[];
  readonly index: number;
}

export const HISTORY_LIMIT = 300;

export function createHistory<State>(initial: State): History<State> {
  return { entries: [initial], index: 0 };
}

export function pushHistory<State>(history: History<State>, next: State): History<State> {
  const kept = history.entries.slice(0, history.index + 1);
  kept.push(next);
  if (kept.length > HISTORY_LIMIT) {
    const overflow = kept.length - HISTORY_LIMIT;
    return { entries: kept.slice(overflow), index: kept.length - overflow - 1 };
  }
  return { entries: kept, index: kept.length - 1 };
}

export function undoHistory<State>(history: History<State>): History<State> {
  return history.index > 0 ? { ...history, index: history.index - 1 } : history;
}

export function redoHistory<State>(history: History<State>): History<State> {
  return history.index < history.entries.length - 1
    ? { ...history, index: history.index + 1 }
    : history;
}

export function currentState<State>(history: History<State>): State {
  const state = history.entries[history.index];
  if (state === undefined) {
    throw new Error(`История повреждена: нет состояния по индексу ${history.index}`);
  }
  return state;
}

export function canUndo(history: History<unknown>): boolean {
  return history.index > 0;
}

export function canRedo(history: History<unknown>): boolean {
  return history.index < history.entries.length - 1;
}

export function replaceCurrent<State>(
  history: History<State>,
  next: State,
): History<State> {
  const entries = history.entries.slice(0, history.index + 1);
  entries[history.index] = next;
  return { entries, index: history.index };
}
