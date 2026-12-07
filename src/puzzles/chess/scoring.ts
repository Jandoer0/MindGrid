import type { Difficulty } from '../../core/types';
import type { ChessState } from './engine/types';

/** База очков за победу; ничья и поражение дают часть, чтобы партия была в зачёте. */
const WIN_SCORE: Record<Difficulty, number> = {
  easy: 200,
  medium: 350,
  hard: 550,
  advanced: 800,
  expert: 1200,
};

export function chessScore(state: ChessState): number {
  const base = WIN_SCORE[state.difficulty];
  if (state.status === 'won') return base;
  if (state.status === 'draw') return Math.round(base * 0.4);
  if (state.status === 'lost') return Math.round(base * 0.1);
  return 0;
}
