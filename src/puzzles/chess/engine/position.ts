import { Chess } from 'chess.js';
import { PuzzleDataError } from '../../../core/types';
import type { ChessColor, ChessEndReason, ChessStatus, PromotionPiece } from './types';

export interface ParsedUci {
  readonly from: string;
  readonly to: string;
  readonly promotion?: PromotionPiece;
}

const UCI_PATTERN = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/;

export function parseUci(value: unknown): ParsedUci {
  if (typeof value !== 'string') throw new PuzzleDataError('Ход должен быть строкой UCI');
  const match = UCI_PATTERN.exec(value);
  if (!match) throw new PuzzleDataError(`Неверная запись хода: ${value}`);
  const [, from, to, promotion] = match;
  if (!from || !to) throw new PuzzleDataError(`Неверная запись хода: ${value}`);
  const move: ParsedUci = promotion
    ? { from, to, promotion: promotion as PromotionPiece }
    : { from, to };
  return move;
}

export function toUci(move: { from: string; to: string; promotion?: string }): string {
  return `${move.from}${move.to}${move.promotion ?? ''}`;
}

export function isPromotion(value: unknown): value is PromotionPiece {
  return value === 'q' || value === 'r' || value === 'b' || value === 'n';
}

/** Позиция после последовательности ходов; нелегальный ход — ошибка данных. */
export function positionAfter(moves: readonly string[]): Chess {
  const game = new Chess();
  for (const uci of moves) {
    const parsed = parseUci(uci);
    try {
      game.move(parsed);
    } catch {
      throw new PuzzleDataError(`Нелегальный ход в партии: ${uci}`);
    }
  }
  return game;
}

export function evaluateStatus(
  game: Chess,
  playerColor: ChessColor,
): { readonly status: ChessStatus; readonly endedBy: ChessEndReason | null } {
  if (game.isCheckmate()) {
    // Мат получает сторона, чья очередь хода.
    const mated = game.turn();
    return {
      status: mated === playerColor ? 'lost' : 'won',
      endedBy: 'mate',
    };
  }
  if (game.isStalemate()) return { status: 'draw', endedBy: 'stalemate' };
  if (game.isInsufficientMaterial()) return { status: 'draw', endedBy: 'insufficient' };
  if (game.isThreefoldRepetition()) return { status: 'draw', endedBy: 'repetition' };
  if (game.isDrawByFiftyMoves()) return { status: 'draw', endedBy: 'fifty-move' };
  if (game.isDraw()) return { status: 'draw', endedBy: 'fifty-move' };
  return { status: 'playing', endedBy: null };
}

/** Сторона, которая ходит в текущей позиции. */
export function sideToMove(moves: readonly string[]): ChessColor {
  return moves.length % 2 === 0 ? 'w' : 'b';
}
