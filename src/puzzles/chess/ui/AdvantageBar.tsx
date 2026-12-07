import type { ChessColor } from '../engine/types';
import { whiteShare } from './material';

interface AdvantageBarProps {
  /** Материальный перевес: плюс — белые, минус — чёрные. */
  readonly balance: number;
  /** С какой стороны рисовать белых: при перевёрнутой доске шкала зеркалится. */
  readonly orientation: ChessColor;
}

/** Двухцветная шкала перевеса: белая часть — белые, тёмная — чёрные. */
export function AdvantageBar({ balance, orientation }: AdvantageBarProps) {
  const share = whiteShare(balance);
  const percent = Math.round(share * 1000) / 10;
  const white = <span className="chess-advantage-white" style={{ width: `${percent}%` }} />;
  const black = <span className="chess-advantage-black" style={{ width: `${100 - percent}%` }} />;
  return (
    <div
      className="chess-advantage"
      role="img"
      aria-label={`Перевес по материалу: ${balance > 0 ? '+' : ''}${balance}`}
    >
      {orientation === 'w' ? white : black}
      {orientation === 'w' ? black : white}
      <span className="chess-advantage-mark" aria-hidden="true" />
    </div>
  );
}
