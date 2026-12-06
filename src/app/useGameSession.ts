import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  canRedo,
  canUndo,
  currentState,
  pushHistory,
  redoHistory,
  undoHistory,
  type History,
} from '../core/history';
import {
  PuzzleHintTimeoutError,
  type MoveOutcome,
  type PuzzleOutcome,
  type PuzzleRuntime,
} from '../core/types';
import {
  SESSION_STORAGE_VERSION,
  saveSession,
  type StoredSession,
} from '../storage/sessions';
import { requestHint as requestHintInWorker } from '../workers/dispatcher';
import { useActiveTimer } from './useActiveTimer';

export interface LoadedSession {
  readonly id: string;
  readonly puzzleType: string;
  readonly difficulty: StoredSession['difficulty'];
  readonly seed: number | null;
  readonly startedAt: number;
  readonly elapsedMs: number;
  readonly status: PuzzleOutcome;
  readonly resultRecorded?: boolean;
  readonly definition: unknown;
  readonly history: History<unknown>;
}

interface SessionState {
  readonly history: History<unknown>;
  readonly status: PuzzleOutcome;
  readonly message: string | null;
  readonly hint: unknown | null;
  readonly justFinished: boolean;
  readonly resultRecorded: boolean;
}

type Action =
  | { readonly type: 'move'; readonly move: unknown }
  | { readonly type: 'undo' }
  | { readonly type: 'redo' }
  | { readonly type: 'reset' }
  | { readonly type: 'hint'; readonly hint: unknown | null }
  | { readonly type: 'invalid'; readonly message: string }
  | { readonly type: 'dismiss' }
  | { readonly type: 'acknowledge-finish' }
  | { readonly type: 'result-recorded' };

function createReducer(runtime: PuzzleRuntime, initialState: unknown) {
  return function reducer(state: SessionState, action: Action): SessionState {
    switch (action.type) {
      case 'move': {
        if (state.status !== 'playing') return state;
        let outcome: MoveOutcome<unknown>;
        try {
          outcome = runtime.applyMove(currentState(state.history), action.move);
        } catch {
          return { ...state, message: 'Не удалось применить ход' };
        }
        if (!outcome.ok) {
          return { ...state, message: 'Такой ход невозможен' };
        }
        let nextStatus: PuzzleOutcome = 'playing';
        try {
          nextStatus = runtime.outcome(outcome.state);
        } catch {
          nextStatus = 'playing';
        }
        return {
          history: pushHistory(state.history, outcome.state),
          status: nextStatus,
          message: null,
          hint: null,
          justFinished: nextStatus !== 'playing',
          resultRecorded: false,
        };
      }
      case 'undo':
        if (state.status !== 'playing' || !canUndo(state.history)) return state;
        return {
          ...state,
          history: undoHistory(state.history),
          hint: null,
          message: null,
        };
      case 'redo':
        if (state.status !== 'playing' || !canRedo(state.history)) return state;
        return {
          ...state,
          history: redoHistory(state.history),
          hint: null,
          message: null,
        };
      case 'reset':
        if (state.status !== 'playing') return state;
        return {
          ...state,
          history: pushHistory(state.history, initialState),
          hint: null,
          message: null,
        };
      case 'hint':
        return { ...state, hint: action.hint, message: action.hint ? null : state.message };
      case 'invalid':
        return { ...state, message: action.message };
      case 'dismiss':
        return { ...state, message: null };
      case 'acknowledge-finish':
        return state.justFinished ? { ...state, justFinished: false } : state;
      case 'result-recorded':
        return state.resultRecorded ? state : { ...state, resultRecorded: true };
      default:
        return state;
    }
  };
}

export function useGameSession(session: LoadedSession, runtime: PuzzleRuntime) {
  const initialState = useMemo(
    () => session.history.entries[session.history.index] ?? session.history.entries[0],
    [session],
  );
  // Сохранённый исход авторитетен; для ещё идущих партий исход проверяется
  // заново, чтобы старые сохранения без статуса не теряли завершение.
  const loadedOutcome = useMemo<PuzzleOutcome>(() => {
    if (session.status !== 'playing') return session.status;
    try {
      return runtime.outcome(initialState);
    } catch {
      return 'playing';
    }
  }, [runtime, session.status, initialState]);
  const initialStatus: PuzzleOutcome = loadedOutcome;
  const reducer = useMemo(
    () => createReducer(runtime, initialState),
    [runtime, initialState],
  );
  const [state, dispatch] = useReducer(reducer, {
    history: session.history,
    status: initialStatus,
    message: null,
    hint: null,
    justFinished: false,
    resultRecorded: session.resultRecorded === true,
  });

  const timer = useActiveTimer(session.elapsedMs, state.status === 'playing');
  const timerRef = useRef(timer);
  timerRef.current = timer;
  const stateRef = useRef(state);
  stateRef.current = state;

  const buildStored = useCallback((): StoredSession => {
    const latest = stateRef.current;
    return {
      id: session.id,
      puzzleType: session.puzzleType,
      puzzleFormatVersion: runtime.meta.formatVersion,
      storageVersion: SESSION_STORAGE_VERSION,
      difficulty: session.difficulty,
      definition: session.definition,
      seed: session.seed,
      state: runtime.serializeState(currentState(latest.history)),
      history: latest.history.entries.map((entry) => runtime.serializeState(entry)),
      historyIndex: latest.history.index,
      startedAt: session.startedAt,
      elapsedMs: timerRef.current.getElapsed(),
      status: latest.status,
      ...(latest.resultRecorded ? { resultRecorded: true } : {}),
      updatedAt: Date.now(),
    };
  }, [runtime, session]);

  const flush = useCallback(() => {
    saveSession(buildStored()).catch(() => {
      dispatch({
        type: 'invalid',
        message: 'Не удалось сохранить прогресс. Перезагрузите приложение.',
      });
    });
  }, [buildStored]);

  // Сохраняем сразу после хода: отложенная запись терялась, если игрок
  // перезагружал страницу раньше срабатывания таймера.
  useEffect(() => {
    flush();
  }, [state.history, state.status, flush]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    const onPageHide = () => flush();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
      flush();
    };
  }, [flush]);

  const applyMove = useCallback((move: unknown) => dispatch({ type: 'move', move }), []);
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);
  const reset = useCallback(() => dispatch({ type: 'reset' }), []);
  const dismissMessage = useCallback(() => dispatch({ type: 'dismiss' }), []);
  const acknowledgeFinish = useCallback(() => dispatch({ type: 'acknowledge-finish' }), []);
  const markResultRecorded = useCallback(() => dispatch({ type: 'result-recorded' }), []);

  const hintPendingRef = useRef(false);
  const [hintPending, setHintPending] = useState(false);

  // Поиск подсказки идёт в воркере: на сложном поле он блокировал бы анимацию
  // и обработку жестов.
  const requestHint = useCallback(() => {
    if (stateRef.current.status !== 'playing' || hintPendingRef.current) return;
    const current = currentState(stateRef.current.history);
    hintPendingRef.current = true;
    setHintPending(true);
    requestHintInWorker(
      session.puzzleType,
      session.definition,
      runtime.serializeState(current),
      () => runtime.getHint(current),
    )
      .then((hint) => {
        dispatch({ type: 'hint', hint: hint ?? null });
        if (!hint) {
          dispatch({
            type: 'invalid',
            message: 'Подсказка не нашлась: возможно, разбиение зашло в тупик. Отмените ход.',
          });
        }
      })
      .catch((error: unknown) => {
        dispatch({ type: 'hint', hint: null });
        dispatch({
          type: 'invalid',
          message:
            error instanceof PuzzleHintTimeoutError
              ? 'Подсказка считается слишком долго. Попробуйте ещё раз.'
              : 'Подсказка считается слишком долго. Попробуйте ещё раз.',
        });
      })
      .finally(() => {
        hintPendingRef.current = false;
        setHintPending(false);
      });
  }, [runtime, session.puzzleType, session.definition]);

  const invalidMove = useCallback(
    (message: string) => dispatch({ type: 'invalid', message }),
    [],
  );

  return {
    runtime,
    definition: session.definition,
    current: currentState(state.history),
    history: state.history,
    status: state.status,
    message: state.message,
    hint: state.hint,
    justFinished: state.justFinished,
    resultRecorded: state.resultRecorded,
    hintPending,
    elapsedMs: timer.elapsedMs,
    getElapsedMs: timer.getElapsed,
    canUndo: state.status === 'playing' && canUndo(state.history),
    canRedo: state.status === 'playing' && canRedo(state.history),
    applyMove,
    undo,
    redo,
    reset,
    requestHint,
    invalidMove,
    dismissMessage,
    acknowledgeFinish,
    markResultRecorded,
  };
}

export type GameSessionController = ReturnType<typeof useGameSession>;
