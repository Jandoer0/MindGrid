/**
 * Очки морского боя. Победа важнее точности, но и потопленные корабли
 * в проигранной партии дают вклад в общий зачёт.
 */
export function battleshipScore(params: {
  readonly won: boolean;
  readonly sunkShips: number;
  readonly shots: number;
}): number {
  const base = params.won ? 400 : 80;
  const extraShots = Math.max(0, params.shots - 40) * 2;
  return Math.max(0, base + params.sunkShips * 25 - extraShots);
}
