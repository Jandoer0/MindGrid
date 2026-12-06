import type { PuzzleMeta } from '../../core/types';

export const shikakuMeta: PuzzleMeta = {
  puzzleType: 'shikaku',
  formatVersion: 1,
  title: 'Shikaku',
  description:
    'Разделите поле на прямоугольники. В каждом — ровно одно число, а площадь равна этому числу.',
  difficulties: ['easy', 'medium', 'hard'],
  tagline: 'Логика · заполнение поля',
  rules: [
    'Ведите пальцем или мышью по клеткам — прямоугольник появится сразу.',
    'Коснитесь готового прямоугольника, чтобы удалить его.',
    'Число внутри должно быть единственным, а площадь — равной ему.',
  ],
};
