import { describe, expect, it } from 'vitest';
import { findWorkerModule } from './workerModules';
import { shikakuEngine } from './shikaku/engine';
import { battleshipEngine, generateBattleship } from './battleship/engine';

describe('модули воркера', () => {
  it('находят подсказку Shikaku по сериализованному состоянию', () => {
    const module = findWorkerModule('shikaku');
    if (!module) throw new Error('модуль Shikaku не найден');
    const generated = module.generate({ difficulty: 'easy', seed: 5 }) as {
      definition: unknown;
    };
    const parsed = shikakuEngine.parseDefinition(generated.definition);
    const state = shikakuEngine.createInitialState(parsed);

    const hint = module.hint(generated.definition, shikakuEngine.serializeState(state));
    expect(hint).not.toBeNull();
  });

  it('находят подсказку морского боя по состоянию партии', () => {
    const module = findWorkerModule('battleship');
    if (!module) throw new Error('модуль морского боя не найден');
    const definition = battleshipEngine.parseDefinition(
      generateBattleship({ difficulty: 'easy', seed: 3 }).definition,
    );
    const initial = battleshipEngine.createInitialState(definition);
    const placed = battleshipEngine.applyMove(initial, {
      type: 'place',
      ships: definition.enemyFleet.map((ship) => ({ ...ship, id: ship.id })),
    });
    if (!placed.ok) throw new Error('расстановка не принята');

    const hint = module.hint(definition, placed.state);
    expect(hint).not.toBeNull();
  });
});
