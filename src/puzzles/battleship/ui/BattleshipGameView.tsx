import { useEffect, useMemo } from 'react';
import type { GameViewProps } from '../../../core/types';
import { battleshipEngine } from '../engine';
import type { BattleshipHint, BattleshipState } from '../engine/types';
import { Board } from './Board';
import { FleetPlacer } from './FleetPlacer';

function readState(definition: unknown, state: unknown): BattleshipState | null {
  try {
    return battleshipEngine.parseState(battleshipEngine.parseDefinition(definition), state);
  } catch {
    return null;
  }
}

export function BattleshipGameView({
  definition,
  state,
  hint,
  disabled,
  onMove,
  onNewGame,
}: GameViewProps) {
  const parsed = useMemo(() => readState(definition, state), [definition, state]);
  const enemyShots = parsed?.enemyShots.length ?? 0;
  const enemyTurn = parsed?.phase === 'battle' && parsed.turn === 'enemy';

  useEffect(() => {
    if (!enemyTurn) return undefined;
    const timer = window.setTimeout(() => onMove({ type: 'enemy-shot' }), 620);
    return () => window.clearTimeout(timer);
  }, [enemyTurn, enemyShots, onMove]);

  if (!parsed) {
    return (
      <p className="notice notice--error" role="alert">
        Не удалось прочитать партию морского боя.
      </p>
    );
  }

  if (parsed.phase === 'placing') {
    return (
      <FleetPlacer
        label="Соперник уже расставил свои корабли."
        onReady={(ships) => onMove({ type: 'place', ships })}
      />
    );
  }

  const yourTurn = parsed.phase === 'battle' && parsed.turn === 'player' && !disabled;
  const sunkByYou = parsed.playerShots.filter((shot) => shot.outcome === 'sunk').length;
  const lostShips = parsed.enemyShots.filter((shot) => shot.outcome === 'sunk').length;
  const hintCell = (hint as BattleshipHint | null) ?? null;
  const lost = parsed.phase === 'finished' && parsed.winner === 'enemy';

  return (
    <div className="bs-battle">
      <div className="bs-field">
        <div className="bs-field-head">
          <h2>Поле противника</h2>
          <span>
            Потоплено {sunkByYou} из 10
          </span>
        </div>
        <Board
          label="Поле противника"
          shots={parsed.playerShots}
          hint={yourTurn ? hintCell : null}
          onCell={(x, y) => onMove({ type: 'shot', x, y })}
          disabled={!yourTurn}
        />
      </div>

      <div className="bs-field bs-field--own">
        <div className="bs-field-head">
          <h2>Ваш флот</h2>
          <span>Потеряно {lostShips} из 10</span>
        </div>
        <Board
          label="Ваше поле"
          ships={parsed.playerFleet}
          shots={parsed.enemyShots}
          showShips
          variant="own"
        />
      </div>

      <p className="bs-status" aria-live="polite">
        {parsed.phase === 'finished'
          ? parsed.winner === 'player'
            ? 'Флот противника уничтожен.'
            : 'Ваш флот уничтожен.'
          : yourTurn
            ? 'Ваш ход: выберите клетку на поле противника.'
            : 'Соперник целится…'}
      </p>

      {lost ? (
        <div className="bs-defeat" role="dialog" aria-modal="true" aria-label="Партия проиграна">
          <div className="win-card">
            <h2>Флот потоплен</h2>
            <p className="win-subtitle">В этот раз противник оказался точнее.</p>
            {onNewGame ? (
              <div className="win-actions">
                <button type="button" className="button button--primary" onClick={onNewGame}>
                  Ещё партия
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
