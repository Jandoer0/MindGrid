import type { PuzzleMeta } from '../../core/types';

export const chessMeta: PuzzleMeta = {
  puzzleType: 'chess',
  formatVersion: 1,
  title: 'Шахматы',
  description: 'Партия с компьютером или с другим игроком по ссылке.',
  tagline: 'Классическая партия по очереди',
  difficulties: ['easy', 'medium', 'hard', 'advanced', 'expert'],
  difficultyLabels: {
    easy: 'Новичок',
    medium: 'Любитель',
    hard: 'Средний',
    advanced: 'Продвинутый',
    expert: 'Эксперт',
  },
  tools: { hint: false, undo: false, redo: false, reset: false },
  hintLine: null,
  colorChoice: true,
  online: true,
  fillHeight: true,
  winTitle: 'Партия выиграна',
  winSubtitle: 'Соперник получил мат или сдался.',
  lossTitle: 'Партия проиграна',
  lossSubtitle: 'Можно взять реванш на другом уровне.',
  drawTitle: 'Ничья',
  drawSubtitle: 'Ни одна сторона не победила.',
};
