import type { Difficulty } from '../../../core/types';

export type ChessColor = 'w' | 'b';

export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export type ChessEndReason =
  | 'mate'
  | 'stalemate'
  | 'repetition'
  | 'fifty-move'
  | 'insufficient'
  | 'resign';

export type ChessStatus = 'playing' | 'won' | 'lost' | 'draw';

/** Определение партии: уровень сложности соперника и цвет игрока. */
export interface ChessDefinition {
  readonly difficulty: Difficulty;
  readonly playerColor: ChessColor;
}

export interface ChessState {
  /** Ходы в UCI по порядку; первым идёт ход белых. */
  readonly moves: readonly string[];
  readonly playerColor: ChessColor;
  readonly difficulty: Difficulty;
  readonly status: ChessStatus;
  readonly endedBy: ChessEndReason | null;
  /** Ход движка запрошен, ответ ещё не получен. */
  readonly engineThinking: boolean;
}

export type ChessMove =
  | {
      readonly type: 'move';
      readonly from: string;
      readonly to: string;
      readonly promotion?: PromotionPiece;
    }
  /** Ход, который прислал серверный движок (UCI, например e2e4 или e7e8q). */
  | { readonly type: 'engine-move'; readonly uci: string }
  | { readonly type: 'resign' };
