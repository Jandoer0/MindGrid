import { describe, expect, it } from 'vitest';
import { createRegistry } from './registry';
import { createHistory, currentState, pushHistory, undoHistory } from './history';
import type { GameViewProps, MoveOutcome, PuzzleEngine, PuzzleRuntime } from './types';

interface CounterDefinition {
  readonly target: number;
}

interface CounterState {
  readonly target: number;
  readonly value: number;
}

type CounterMove = { readonly type: 'add'; readonly amount: number };
interface CounterHint {
  readonly amount: number;
}

const counterEngine: PuzzleEngine<CounterDefinition, CounterState, CounterMove, CounterHint> = {
  parseDefinition: (value) => {
    if (typeof value !== 'object' || value === null) throw new Error('bad definition');
    const target = (value as Record<string, unknown>)['target'];
    if (typeof target !== 'number' || target < 1) throw new Error('bad target');
    return { target };
  },
  createInitialState: (definition) => ({ target: definition.target, value: 0 }),
  parseState: (definition, value) => {
    if (typeof value !== 'object' || value === null) throw new Error('bad state');
    const raw = (value as Record<string, unknown>)['value'];
    if (typeof raw !== 'number') throw new Error('bad value');
    return { target: definition.target, value: raw };
  },
  applyMove: (state, move): MoveOutcome<CounterState> => {
    if (move.type !== 'add' || move.amount < 1) return { ok: false, reason: 'bad-move' };
    if (state.value + move.amount > state.target) return { ok: false, reason: 'overflow' };
    return { ok: true, state: { ...state, value: state.value + move.amount } };
  },
  isSolved: (state) => state.value === state.target,
  outcome: (state) => (state.value === state.target ? 'won' : 'playing'),
  serializeState: (state) => ({ value: state.value }),
  getHint: (state) => (state.value < state.target ? { amount: 1 } : null),
  matchesDefinition: (state, definition) => state.target === definition.target,
};

function CounterView(_props: GameViewProps) {
  return null;
}

const counterRuntime: PuzzleRuntime = {
  meta: {
    puzzleType: 'counter',
    formatVersion: 1,
    title: 'Счётчик',
    description: 'Тестовый модуль с другим состоянием',
    difficulties: ['easy'],
  },
  parseDefinition: (value) => counterEngine.parseDefinition(value),
  createInitialState: (definition) =>
    counterEngine.createInitialState(counterEngine.parseDefinition(definition)),
  parseState: (definition, value) =>
    counterEngine.parseState(counterEngine.parseDefinition(definition), value),
  applyMove: (state, move) => {
    if (typeof move !== 'object' || move === null) return { ok: false, reason: 'bad-move' };
    const raw = move as Record<string, unknown>;
    if (raw['type'] !== 'add' || typeof raw['amount'] !== 'number') {
      return { ok: false, reason: 'bad-move' };
    }
    const parsedState = counterEngine.parseState(
      { target: (state as CounterState).target },
      state,
    );
    return counterEngine.applyMove(parsedState, { type: 'add', amount: raw['amount'] });
  },
  isSolved: (state) => counterEngine.isSolved(state as CounterState),
  outcome: (state) => counterEngine.outcome(state as CounterState),
  serializeState: (state) => counterEngine.serializeState(state as CounterState),
  getHint: (state) => counterEngine.getHint(state as CounterState),
  matchesDefinition: (state, definition) =>
    counterEngine.matchesDefinition(
      state as CounterState,
      counterEngine.parseDefinition(definition),
    ),
  generate: () => ({ definition: { target: 5 } }),
  GameView: CounterView,
};

describe('реестр головоломок', () => {
  it('регистрирует модуль с другим типом состояния и хода', () => {
    const registry = createRegistry([counterRuntime]);
    const runtime = registry.require('counter');
    const definition = runtime.parseDefinition({ target: 5 });
    const initial = runtime.createInitialState(definition);
    const outcome = runtime.applyMove(initial, { type: 'add', amount: 5 });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(runtime.isSolved(outcome.state)).toBe(true);
  });

  it('запрещает повторную регистрацию типа', () => {
    expect(() => createRegistry([counterRuntime, counterRuntime])).toThrow();
  });

  it('не находит неизвестный тип', () => {
    const registry = createRegistry([counterRuntime]);
    expect(registry.get('shikaku')).toBeUndefined();
    expect(() => registry.require('shikaku')).toThrow();
  });

  it('работает с общей историей для нестандартного состояния', () => {
    const definition = counterRuntime.parseDefinition({ target: 5 });
    let state = counterRuntime.createInitialState(definition);
    let history = createHistory(state);
    const outcome = counterRuntime.applyMove(state, { type: 'add', amount: 3 });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    state = outcome.state;
    history = pushHistory(history, state);
    expect(counterRuntime.isSolved(currentState(history))).toBe(false);
    history = undoHistory(history);
    expect(currentState(history)).toEqual(counterRuntime.createInitialState(definition));
  });
});
