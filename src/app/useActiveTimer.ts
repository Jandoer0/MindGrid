import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Активное игровое время: останавливается при завершении партии и когда
 * вкладка скрыта, чтобы таймер не рос в фоне.
 */
export function useActiveTimer(initialMs: number, enabled: boolean) {
  const [elapsedMs, setElapsedMs] = useState(initialMs);
  const accumulatedRef = useRef(initialMs);
  const startedAtRef = useRef<number | null>(null);
  const [visible, setVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
  );

  useEffect(() => {
    const onChange = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  useEffect(() => {
    if (!enabled || !visible) {
      if (startedAtRef.current !== null) {
        accumulatedRef.current += Date.now() - startedAtRef.current;
        startedAtRef.current = null;
        setElapsedMs(accumulatedRef.current);
      }
      return;
    }
    startedAtRef.current = Date.now();
    const tick = () => {
      if (startedAtRef.current !== null) {
        setElapsedMs(accumulatedRef.current + Date.now() - startedAtRef.current);
      }
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => {
      window.clearInterval(interval);
      if (startedAtRef.current !== null) {
        accumulatedRef.current += Date.now() - startedAtRef.current;
        startedAtRef.current = null;
        setElapsedMs(accumulatedRef.current);
      }
    };
  }, [enabled, visible]);

  const getElapsed = useCallback(
    () =>
      accumulatedRef.current +
      (startedAtRef.current !== null ? Date.now() - startedAtRef.current : 0),
    [],
  );

  return { elapsedMs, getElapsed };
}
