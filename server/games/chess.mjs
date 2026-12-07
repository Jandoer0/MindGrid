import { Chess } from 'chess.js';
import { HttpError } from '../http.mjs';

export function otherSeat(seat) {
  return seat === 'a' ? 'b' : 'a';
}

function colorOf(state, seat) {
  return state.colors[seat];
}

function replay(moves) {
  const game = new Chess();
  for (const uci of moves) {
    try {
      game.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci.slice(4, 5) : undefined,
      });
    } catch {
      // Сохранённая партия проверяется на входе; сюда попасть не должны.
      throw new HttpError(500, 'Повреждённая партия матча', 'corrupt-match');
    }
  }
  return game;
}

function resultOf(game) {
  if (game.isCheckmate()) return game.turn() === 'w' ? '0-1' : '1-0';
  if (
    game.isStalemate() ||
    game.isInsufficientMaterial() ||
    game.isThreefoldRepetition() ||
    game.isDraw()
  ) {
    return '1/2-1/2';
  }
  return null;
}

export function createState(a, b) {
  // Цвета распределяются случайно, как договорились для сетевой игры.
  const aIsWhite = Math.random() < 0.5;
  return {
    players: {
      a: { token: a.token, nick: a.nick },
      b: { token: b.token, nick: b.nick },
    },
    colors: { a: aIsWhite ? 'w' : 'b', b: aIsWhite ? 'b' : 'w' },
    moves: [],
    drawOffer: null,
    result: null,
    endedBy: null,
    startedAt: Date.now(),
  };
}

export function view(match, seat) {
  const opponent = otherSeat(seat);
  const state = match.state;
  const game = replay(state.moves);
  const yourColor = colorOf(state, seat);
  const yourTurn = match.status === 'playing' && game.turn() === yourColor;
  const drawOffer = state.drawOffer && state.drawOffer !== seat ? 'incoming' : null;
  return {
    id: match.id,
    game: match.game,
    status: match.status,
    version: match.version,
    you: seat,
    youNick: state.players[seat].nick,
    opponentNick: state.players[opponent].nick,
    yourColor,
    yourTurn,
    moves: state.moves,
    yourDrawOffer: state.drawOffer === seat,
    incomingDrawOffer: drawOffer === 'incoming',
    result: state.result,
    endedBy: state.endedBy,
    youWon: state.result === (yourColor === 'w' ? '1-0' : '0-1'),
    drew: state.result === '1/2-1/2',
    cancelled: false,
  };
}

function finish(match, result, endedBy) {
  match.status = 'finished';
  match.state.result = result;
  match.state.endedBy = endedBy;
  match.state.drawOffer = null;
}

function move(match, seat, payload) {
  if (match.status !== 'playing') throw new HttpError(409, 'Матч ещё не идёт', 'not-playing');
  const game = replay(match.state.moves);
  if (game.turn() !== colorOf(match.state, seat)) {
    throw new HttpError(409, 'Сейчас ход соперника', 'not-your-turn');
  }
  const uci = typeof payload?.uci === 'string' ? payload.uci : '';
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
    throw new HttpError(400, 'Неверная запись хода', 'bad-move');
  }
  let applied;
  try {
    applied = game.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci.slice(4, 5) : undefined,
    });
  } catch {
    throw new HttpError(409, 'Такой ход невозможен', 'illegal-move');
  }
  match.state.moves.push(`${applied.from}${applied.to}${applied.promotion ?? ''}`);
  match.state.drawOffer = null;
  const result = resultOf(game);
  if (result) finish(match, result, 'board');
}

function draw(match, seat, payload) {
  if (match.status !== 'playing') throw new HttpError(409, 'Матч ещё не идёт', 'not-playing');
  const action = payload?.action;
  if (action === 'offer') {
    if (match.state.drawOffer === seat) return;
    match.state.drawOffer = seat;
    return;
  }
  if (action === 'accept') {
    if (!match.state.drawOffer || match.state.drawOffer === seat) {
      throw new HttpError(409, 'Нет предложения ничьей', 'no-draw-offer');
    }
    finish(match, '1/2-1/2', 'agreement');
    return;
  }
  if (action === 'decline') {
    if (match.state.drawOffer === seat) {
      throw new HttpError(409, 'Вы сами предложили ничью', 'own-draw-offer');
    }
    match.state.drawOffer = null;
    return;
  }
  throw new HttpError(400, 'Неизвестное действие', 'bad-action');
}

export const chessGame = {
  game: 'chess',
  createState,
  view,
  expire: () => false,
  startStatus: 'playing',
  actions: {
    move,
    draw,
  },
  leave(match, seat) {
    if (match.status === 'finished') return { deleteMatch: false };
    finish(match, colorOf(match.state, seat) === 'w' ? '0-1' : '1-0', 'resign');
    return { deleteMatch: false };
  },
};
