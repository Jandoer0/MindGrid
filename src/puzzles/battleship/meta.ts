import type { PuzzleMeta } from '../../core/types';

export const battleshipMeta: PuzzleMeta = {
  puzzleType: 'battleship',
  formatVersion: 1,
  title: 'Морской бой',
  description:
    'Классическая дуэль на поле 10×10: расставьте свой флот и потопите корабли противника раньше, чем он потопит ваши.',
  difficulties: ['easy', 'medium', 'hard'],
  tagline: 'Дуэль · два поля 10×10',
  online: true,
  fillHeight: true,
  overlayInBoard: true,
  rules: [
    'Расставьте десять кораблей: один на четыре клетки, два на три, три на два и четыре на одну.',
    'Корабли не должны касаться друг друга даже углами.',
    'Попадание оставляет ход, промах передаёт его сопернику.',
    'Побеждает тот, кто первым потопит весь флот противника.',
  ],
  tools: { hint: false, undo: false, redo: false, reset: false },
  hintLine: null,
  winTitle: 'Флот противника уничтожен',
  winSubtitle: 'Все десять кораблей на дне.',
  lossTitle: 'Флот потоплен',
  lossSubtitle: 'В этот раз противник оказался точнее.',
};
