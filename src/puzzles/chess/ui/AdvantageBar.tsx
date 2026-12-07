import type { ChessColor } from '../engine/types';
import { playerShare } from './material';

interface AdvantageBarProps {
  /** Материальный перевес: плюс — у белых, минус — у чёрных. */
  readonly balance: number;
  /** За кого играет пользователь. */
  readonly yourColor: ChessColor;
  /** С какой стороны он смотрит на доску: его сторона — внизу и слева. */
  readonly orientation: ChessColor;
}

/**
 * Шкала перевеса глазами игрока: слева его доля, справа доля соперника.
 * Цвета означают принадлежность (акцент — вы, «опасность» — соперник),
 * поэтому для обоих участников партии шкала читается одинаково.
 */
export function AdvantageBar({ balance, yourColor, orientation }: AdvantageBarProps) {
  const yourPart = playerShare(balance, yourColor);
  const percent = Math.round(yourPart * 1000) / 10;
  const mine = <span className="chess-advantage-mine" style={{ width: `${percent}%` }} />;
  const theirs = (
    <span className="chess-advantage-theirs" style={{ width: `${100 - percent}%` }} />
  );
  return (
    <div
      className="chess-advantage"
      role="img"
      aria-label={`Перевес по материалу: ${(yourColor === 'w' ? balance : -balance) > 0 ? '+' : ''}${yourColor === 'w' ? balance : -balance}`}
    >
      {orientation === yourColor ? mine : theirs}
      {orientation === yourColor ? theirs : mine}
      <span className="chess-advantage-mark" aria-hidden="true" />
    </div>
  );
}
