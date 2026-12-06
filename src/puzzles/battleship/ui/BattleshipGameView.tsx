import { useEffect, useMemo } from 'react';
import type { GameViewProps } from '../../../core/types';
import { battleshipEngine } from '../engine';
import type { BattleshipHint, BattleshipState } from '../engine/types';
import { Icon } from '../../../components/Icons';
import { Board } from './Board';
import { BattleArena, remainingEnemyShips, remainingOwnShips } from './BattleArena';
import { BattleScore } from './BattleScore';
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
  onHint,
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
  const hintCell = (hint as BattleshipHint | null) ?? null;
  const status =
    parsed.phase === 'finished'
      ? parsed.winner === 'player'
        ? 'Победа'
        : 'Поражение'
      : yourTurn
        ? 'Ваш ход'
        : 'Ход противника';

  return (
    <div className="bs-battle">
      <div className="bs-top">
        <BattleScore
          enemy={remainingEnemyShips(parsed.playerShots)}
          own={remainingOwnShips(parsed.enemyShots)}
        />
        <p className="bs-status" aria-live="polite" data-turn={yourTurn ? 'you' : 'enemy'}>
          {status}
        </p>
      </div>

      <BattleArena
        label="Поле противника"
        yourShots={parsed.playerShots}
        incomingShots={parsed.enemyShots}
        hint={yourTurn ? hintCell : null}
        onCell={(x, y) => onMove({ type: 'shot', x, y })}
        disabled={!yourTurn}
      />

      <div className="bs-bottom">
        <div className="bs-own">
          <p className="bs-label">Ваш флот</p>
          <Board
            label="Ваше поле"
            ships={parsed.playerFleet}
            shots={parsed.enemyShots}
            showShips
            variant="own"
          />
        </div>

        {onHint ? (
          <button
            type="button"
            className="bs-hint"
            onClick={onHint}
            disabled={!yourTurn}
          >
            <Icon name="hint" size={18} />
            <span>Подсказка</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
