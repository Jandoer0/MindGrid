import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { PuzzleDataError } from '../../../core/types';
import { chessEngine } from './index';
import { evaluateStatus } from './position';
import type { ChessDefinition, ChessState } from './types';

const definition: ChessDefinition = { difficulty: 'hard', playerColor: 'w' };

function stateWith(moves: readonly string[], overrides: Partial<ChessState> = {}): ChessState {
  return {
    moves,
    playerColor: 'w',
    difficulty: 'hard',
    status: 'playing',
    endedBy: null,
    engineThinking: false,
    ...overrides,
  };
}

function apply(state: ChessState, move: Parameters<typeof chessEngine.applyMove>[1]) {
  const result = chessEngine.applyMove(state, move);
  if (!result.ok) throw new Error(`Ход отклонён: ${result.reason}`);
  return result.state;
}

describe('шахматы: определение и состояние', () => {
  it('читает определение и отвергает мусор', () => {
    expect(chessEngine.parseDefinition({ difficulty: 'expert', playerColor: 'b' })).toEqual({
      difficulty: 'expert',
      playerColor: 'b',
    });
    expect(() => chessEngine.parseDefinition({ difficulty: 'insane', playerColor: 'w' })).toThrow(
      PuzzleDataError,
    );
    expect(() => chessEngine.parseDefinition({ difficulty: 'easy', playerColor: 'x' })).toThrow(
      PuzzleDataError,
    );
  });

  it('создаёт начальную позицию для выбранного цвета', () => {
    const state = chessEngine.createInitialState({ difficulty: 'easy', playerColor: 'b' });
    expect(state).toEqual({
      moves: [],
      playerColor: 'b',
      difficulty: 'easy',
      status: 'playing',
      endedBy: null,
      engineThinking: false,
    });
  });

  it('восстанавливает состояние и отвергает нелегальную последовательность', () => {
    const stored = chessEngine.serializeState(stateWith(['e2e4', 'e7e5']));
    const parsed = chessEngine.parseState(definition, stored);
    expect(parsed.moves).toEqual(['e2e4', 'e7e5']);
    expect(parsed.status).toBe('playing');
    expect(() => chessEngine.parseState(definition, stateWith(['e2e4', 'e2e4']))).toThrow(
      PuzzleDataError,
    );
  });

  it('сверяет состояние с определением партии', () => {
    const state = stateWith([]);
    expect(chessEngine.matchesDefinition(state, definition)).toBe(true);
    expect(
      chessEngine.matchesDefinition(state, { difficulty: 'hard', playerColor: 'b' }),
    ).toBe(false);
    expect(
      chessEngine.matchesDefinition(state, { difficulty: 'easy', playerColor: 'w' }),
    ).toBe(false);
  });
});

describe('шахматы: ходы', () => {
  it('принимает ход игрока и ход движка по очереди', () => {
    const afterPlayer = apply(stateWith([]), { type: 'move', from: 'e2', to: 'e4' });
    expect(afterPlayer.moves).toEqual(['e2e4']);
    const afterEngine = apply(afterPlayer, { type: 'engine-move', uci: 'e7e5' });
    expect(afterEngine.moves).toEqual(['e2e4', 'e7e5']);
  });

  it('не даёт сходить дважды подряд и в чужой ход', () => {
    const afterPlayer = apply(stateWith([]), { type: 'move', from: 'e2', to: 'e4' });
    expect(chessEngine.applyMove(afterPlayer, { type: 'move', from: 'd2', to: 'd4' })).toEqual({
      ok: false,
      reason: 'Сейчас ход соперника',
    });
    expect(chessEngine.applyMove(stateWith([]), { type: 'engine-move', uci: 'e7e5' })).toEqual({
      ok: false,
      reason: 'Сейчас ход игрока',
    });
  });

  it('отклоняет нелегальный ход и ход во время раздумий движка', () => {
    expect(chessEngine.applyMove(stateWith([]), { type: 'move', from: 'e2', to: 'e5' })).toEqual({
      ok: false,
      reason: 'Такой ход невозможен',
    });
    expect(
      chessEngine.applyMove(stateWith([], { engineThinking: true }), {
        type: 'move',
        from: 'e2',
        to: 'e4',
      }),
    ).toEqual({ ok: false, reason: 'Движок ещё думает' });
  });

  it('поддерживает рокировку, взятие на проходе и превращение', () => {
    const castled = apply(
      stateWith(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6']),
      { type: 'move', from: 'e1', to: 'g1' },
    );
    expect(castled.moves.at(-1)).toBe('e1g1');

    const enPassant = apply(
      stateWith(['e2e4', 'a7a6', 'e4e5', 'd7d5']),
      { type: 'move', from: 'e5', to: 'd6' },
    );
    expect(enPassant.moves.at(-1)).toBe('e5d6');

    const promoted = apply(
      stateWith(['a2a4', 'b7b5', 'a4b5', 'a7a6', 'b5a6', 'g8f6', 'a6a7', 'f6g8']),
      { type: 'move', from: 'a7', to: 'b8', promotion: 'q' },
    );
    expect(promoted.moves.at(-1)).toBe('a7b8q');
    expect(promoted.status).toBe('playing');
  });
});

describe('шахматы: исходы', () => {
  it('мат определяется по стороне, которая получает мат', () => {
    const game = new Chess();
    for (const uci of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) game.move(uci);
    expect(game.isCheckmate()).toBe(true);
    expect(evaluateStatus(game, 'w')).toEqual({ status: 'lost', endedBy: 'mate' });
    expect(evaluateStatus(game, 'b')).toEqual({ status: 'won', endedBy: 'mate' });
  });

  it('мат в сохранённой партии пересчитывается при загрузке', () => {
    const state = stateWith(['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    const lost = chessEngine.parseState(definition, state);
    expect(lost.status).toBe('lost');
    expect(lost.endedBy).toBe('mate');
    expect(chessEngine.outcome(lost)).toBe('lost');

    const won = chessEngine.parseState({ difficulty: 'hard', playerColor: 'b' }, state);
    expect(won.status).toBe('won');
    expect(chessEngine.isSolved(won)).toBe(true);
  });

  it('пат — ничья', () => {
    const game = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(evaluateStatus(game, 'w')).toEqual({ status: 'draw', endedBy: 'stalemate' });
  });

  it('недостаточно материала и правило 50 ходов — ничья', () => {
    expect(evaluateStatus(new Chess('8/8/8/4k3/8/8/4K3/8 w - - 0 1'), 'w')).toEqual({
      status: 'draw',
      endedBy: 'insufficient',
    });
    expect(evaluateStatus(new Chess('8/8/8/8/8/8/4k3/R3K3 w - - 100 80'), 'w')).toEqual({
      status: 'draw',
      endedBy: 'fifty-move',
    });
  });

  it('троекратное повторение — ничья', () => {
    const game = new Chess();
    for (const uci of ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']) {
      game.move(uci);
    }
    expect(evaluateStatus(game, 'w')).toEqual({ status: 'draw', endedBy: 'repetition' });
  });

  it('сдача сразу завершает партию поражением', () => {
    const afterPlayer = apply(stateWith(['e2e4']), { type: 'resign' });
    expect(afterPlayer.status).toBe('lost');
    expect(afterPlayer.endedBy).toBe('resign');
    expect(chessEngine.outcome(afterPlayer)).toBe('lost');
    expect(chessEngine.applyMove(afterPlayer, { type: 'move', from: 'a2', to: 'a3' })).toEqual({
      ok: false,
      reason: 'Партия уже закончена',
    });
  });

  it('сдача сохраняется при восстановлении состояния', () => {
    const resigned = apply(stateWith(['e2e4']), { type: 'resign' });
    const parsed = chessEngine.parseState(definition, chessEngine.serializeState(resigned));
    expect(parsed.status).toBe('lost');
    expect(parsed.endedBy).toBe('resign');
  });

  it('без подсказок движок их не выдумывает', () => {
    expect(chessEngine.getHint(stateWith([]))).toBeNull();
  });
});
