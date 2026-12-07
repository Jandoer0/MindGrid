import { useEffect, useRef } from 'react';
import { playHit, playShot, playSink } from '../../../app/sound';
import type { Shot } from '../engine/types';

/** Итог выстрела слышен отдельно от самого выстрела, а не сливается с ним. */
const RESULT_DELAY_MS = 90;

function announce(shot: Shot | undefined, side: 'own' | 'enemy'): void {
  if (!shot) return;
  playShot(side);
  if (shot.outcome === 'miss') return;
  const result = shot.outcome === 'sunk' ? playSink : playHit;
  window.setTimeout(result, RESULT_DELAY_MS);
}

/**
 * Озвучивает новые выстрелы обеих сторон: сам выстрел, попадание и потопление.
 * Сравнение с прошлым рендером не даёт звучать одним и тем же ходам повторно.
 */
export function useBattleSounds(
  yourShots: readonly Shot[],
  incomingShots: readonly Shot[],
): void {
  const previous = useRef({ your: yourShots, incoming: incomingShots });

  useEffect(() => {
    const before = previous.current;
    previous.current = { your: yourShots, incoming: incomingShots };
    if (yourShots.length > before.your.length) {
      announce(yourShots[yourShots.length - 1], 'own');
    }
    if (incomingShots.length > before.incoming.length) {
      announce(incomingShots[incomingShots.length - 1], 'enemy');
    }
  }, [yourShots, incomingShots]);
}
