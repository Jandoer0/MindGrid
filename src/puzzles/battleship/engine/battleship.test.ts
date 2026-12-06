import { describe, expect, it } from 'vitest';
import { chooseAiShot } from './ai';
import { battleshipEngine, generateBattleship } from './index';
import {
  BOARD_SIZE,
  SHIP_SIZES,
  createRng,
  excludedCells,
  isFleetDestroyed,
  randomFleet,
  resolveShot,
  shipCells,
  validateFleet,
} from './rules';
import type { BattleshipState, Ship, Shot } from './types';

function flatFleet(): Ship[] {
  return [
    { id: 's4', x: 0, y: 0, size: 4, horizontal: true },
    { id: 's3a', x: 0, y: 2, size: 3, horizontal: true },
    { id: 's3b', x: 0, y: 4, size: 3, horizontal: true },
    { id: 's2a', x: 0, y: 6, size: 2, horizontal: true },
    { id: 's2b', x: 3, y: 6, size: 2, horizontal: true },
    { id: 's2c', x: 6, y: 6, size: 2, horizontal: true },
    { id: 's1a', x: 0, y: 8, size: 1, horizontal: true },
    { id: 's1b', x: 2, y: 8, size: 1, horizontal: true },
    { id: 's1c', x: 4, y: 8, size: 1, horizontal: true },
    { id: 's1d', x: 6, y: 8, size: 1, horizontal: true },
  ];
}

describe('расстановка флота', () => {
  it('генерирует допустимый флот и повторяет его по seed', () => {
    const first = randomFleet(createRng(1000));
    const second = randomFleet(createRng(1000));
    expect(first).toEqual(second);
    expect(validateFleet(first)).toBeNull();
    expect(first.map((ship) => ship.size).sort()).toEqual([...SHIP_SIZES].sort());
  });

  it('отклоняет пересечения, касания и выход за границы', () => {
    const fleet = flatFleet();
    expect(validateFleet(fleet)).toBeNull();
    expect(
      validateFleet(fleet.map((ship) => (ship.id === 's3a' ? { ...ship, y: 0 } : ship))),
    ).toMatch(/пересекаются/u);
    expect(
      validateFleet(fleet.map((ship) => (ship.id === 's1a' ? { ...ship, x: 3, y: 3 } : ship))),
    ).toMatch(/касаются/u);
    expect(
      validateFleet(fleet.map((ship) => (ship.id === 's4' ? { ...ship, x: 8 } : ship))),
    ).toMatch(/границы/u);
  });
});

describe('выстрелы', () => {
  it('различает промах, попадание и потопление', () => {
    const fleet = flatFleet();
    expect(resolveShot(fleet, [], 9, 9)).toEqual({ outcome: 'miss', cells: [] });
    expect(resolveShot(fleet, [], 0, 0).outcome).toBe('hit');

    const shots: Shot[] = [
      { x: 0, y: 8, outcome: 'hit' },
    ];
    const sunk = resolveShot(fleet, shots, 0, 8);
    expect(sunk.outcome).toBe('sunk');
    expect(sunk.cells).toEqual([[0, 8]]);

    const all = fleet.flatMap((ship) => shipCells(ship)).map(([x, y]) => ({ x, y, outcome: 'hit' as const }));
    expect(isFleetDestroyed(fleet, all)).toBe(true);
  });
});

describe('зона вокруг потопленного корабля', () => {
  it('окружает корабль свободными клетками, не трогая попадания', () => {
    const shots: Shot[] = [
      { x: 4, y: 4, outcome: 'sunk', cells: [[4, 4]] },
      { x: 0, y: 0, outcome: 'miss' },
    ];
    const cells = excludedCells(shots);
    expect(cells).toHaveLength(8);
    expect(cells).not.toContainEqual([0, 0]);
    expect(cells).toContainEqual([3, 3]);
    expect(cells).toContainEqual([5, 5]);
  });

  it('не добавляет клетки за границей поля', () => {
    const shots: Shot[] = [{ x: 0, y: 0, outcome: 'sunk', cells: [[0, 0]] }];
    const cells = excludedCells(shots);
    expect(cells).toHaveLength(3);
    expect(cells.every(([x, y]) => x >= 0 && y >= 0)).toBe(true);
  });

  it('кайма двух кораблей не дублируется', () => {
    const shots: Shot[] = [
      { x: 0, y: 0, outcome: 'sunk', cells: [[0, 0]] },
      { x: 2, y: 0, outcome: 'sunk', cells: [[2, 0]] },
    ];
    const cells = excludedCells(shots);
    const keys = cells.map(([x, y]) => `${x}:${y}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('компьютер', () => {
  it('не стреляет дважды и добивает раненый корабль', () => {
    const fleet = flatFleet();
    const shots: Shot[] = [];
    for (let step = 0; step < 100; step += 1) {
      const cell = chooseAiShot(shots, 'hard', createRng(step + 1));
      expect(cell).not.toBeNull();
      const [x, y] = cell as [number, number];
      expect(shots.some((shot) => shot.x === x && shot.y === y)).toBe(false);
      const result = resolveShot(fleet, shots, x, y);
      shots.push({ x, y, outcome: result.outcome, ...(result.cells.length ? { cells: result.cells } : {}) });
    }
    expect(isFleetDestroyed(fleet, shots)).toBe(true);
    expect(shots.length).toBeLessThanOrEqual(100);

    const wounded: Shot[] = [{ x: 0, y: 0, outcome: 'hit' }];
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const cell = chooseAiShot(wounded, 'medium', createRng(attempt + 3));
      expect(cell).not.toBeNull();
      const [x, y] = cell as [number, number];
      expect(Math.abs(x - 0) + Math.abs(y - 0)).toBe(1);
    }
  });

  it('не стреляет в ореол потопленного корабля, пока есть свободные клетки', () => {
    // Однопалубный корабль в (4,4) потоплен: клетки вокруг него заведомо пусты.
    const sunk: Shot = {
      x: 4,
      y: 4,
      outcome: 'sunk',
      cells: [[4, 4]],
    };
    const halo = new Set<string>();
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) halo.add(`${4 + dx}:${4 + dy}`);
    }
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const cell = chooseAiShot([sunk], 'hard', createRng(attempt + 1));
      expect(cell).not.toBeNull();
      const [x, y] = cell as [number, number];
      expect(halo.has(`${x}:${y}`)).toBe(false);
    }
  });

  it('возвращает null, когда стрелять некуда', () => {
    const shots: Shot[] = [];
    for (let y = 0; y < BOARD_SIZE; y += 1) {
      for (let x = 0; x < BOARD_SIZE; x += 1) shots.push({ x, y, outcome: 'miss' });
    }
    expect(chooseAiShot(shots, 'hard', createRng(1))).toBeNull();
  });
});

describe('движок партии', () => {
  const generated = generateBattleship({ difficulty: 'medium', seed: 77 });
  const definition = battleshipEngine.parseDefinition(generated.definition);

  it('восстанавливает состояние без потерь', () => {
    const initial = battleshipEngine.createInitialState(definition);
    expect(initial.phase).toBe('placing');
    const parsed = battleshipEngine.parseState(definition, battleshipEngine.serializeState(initial));
    expect(parsed).toEqual(initial);
  });

  it('не принимает неверную расстановку', () => {
    const initial = battleshipEngine.createInitialState(definition);
    const outcome = battleshipEngine.applyMove(initial, { type: 'place', ships: [] });
    expect(outcome.ok).toBe(false);
  });

  it('идёт до победы игрока', () => {
    let state = battleshipEngine.createInitialState(definition);
    const placed = battleshipEngine.applyMove(state, { type: 'place', ships: flatFleet() });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    state = placed.state;

    const targets = definition.enemyFleet.flatMap(shipCells);
    for (const [x, y] of targets) {
      let current: BattleshipState = state;
      if (current.turn !== 'player') {
        const enemy = battleshipEngine.applyMove(current, { type: 'enemy-shot' });
        expect(enemy.ok).toBe(true);
        if (!enemy.ok) return;
        current = enemy.state;
        if (current.phase === 'finished') break;
      }
      const player = battleshipEngine.applyMove(current, { type: 'shot', x, y });
      expect(player.ok).toBe(true);
      if (!player.ok) return;
      state = player.state;
      if (state.phase === 'finished') break;
    }
    expect(state.phase).toBe('finished');
    expect(state.winner).toBe('player');
    expect(battleshipEngine.isSolved(state)).toBe(true);
    expect(battleshipEngine.outcome(state)).toBe('won');
  });

  it('различает поражение и незавершённую партию', () => {
    const initial = battleshipEngine.createInitialState(definition);
    expect(battleshipEngine.outcome(initial)).toBe('playing');
    const lost = { ...initial, phase: 'finished' as const, winner: 'enemy' as const };
    expect(battleshipEngine.outcome(lost)).toBe('lost');
    expect(battleshipEngine.isSolved(lost)).toBe(false);
  });

  it('не принимает выстрел вне поля', () => {
    const state = battleshipEngine.createInitialState(definition);
    const placed = battleshipEngine.applyMove(state, { type: 'place', ships: flatFleet() });
    if (!placed.ok) throw new Error('расстановка не принята');
    for (const [x, y] of [
      [-1, 0],
      [0, -1],
      [10, 0],
      [0, 10],
      [1.5, 2],
    ] as const) {
      const shot = battleshipEngine.applyMove(placed.state, { type: 'shot', x, y });
      expect(shot.ok).toBe(false);
    }
    const outside = battleshipEngine.applyMove(placed.state, {
      type: 'shot',
      x: 0,
      y: 0,
    });
    expect(outside.ok).toBe(true);
  });

  it('попадание оставляет ход, промах передаёт его', () => {
    const initial = battleshipEngine.createInitialState(definition);
    const placed = battleshipEngine.applyMove(initial, { type: 'place', ships: flatFleet() });
    if (!placed.ok) throw new Error('расстановка не принята');
    const target = definition.enemyFleet.flatMap(shipCells);
    const [hitX, hitY] = target[0]!;
    const hit = battleshipEngine.applyMove(placed.state, { type: 'shot', x: hitX, y: hitY });
    if (!hit.ok) throw new Error('выстрел не принят');
    expect(hit.state.turn).toBe('player');

    const free = target.find(() => true);
    expect(free).toBeDefined();
    const missCell = [...Array(100).keys()]
      .map((index) => [index % 10, Math.floor(index / 10)] as const)
      .find(
        ([x, y]) =>
          !target.some(([tx, ty]) => tx === x && ty === y) &&
          !(x === hitX && y === hitY),
      );
    expect(missCell).toBeDefined();
    const miss = battleshipEngine.applyMove(hit.state, {
      type: 'shot',
      x: missCell![0],
      y: missCell![1],
    });
    if (!miss.ok) throw new Error('выстрел не принят');
    expect(miss.state.turn).toBe('enemy');

    // Не свой ход и повторный выстрел отклоняются.
    expect(
      battleshipEngine.applyMove(miss.state, { type: 'shot', x: hitX, y: hitY }).ok,
    ).toBe(false);
    const back = battleshipEngine.applyMove(miss.state, { type: 'enemy-shot' });
    if (!back.ok) throw new Error('ход компьютера не принят');
    expect(
      battleshipEngine.applyMove(back.state, { type: 'shot', x: hitX, y: hitY }).ok,
    ).toBe(false);
  });

  it('не принимает повреждённое состояние', () => {
    const state = battleshipEngine.createInitialState(definition);
    const placed = battleshipEngine.applyMove(state, { type: 'place', ships: flatFleet() });
    if (!placed.ok) throw new Error('расстановка не принята');
    const valid = placed.state;
    expect(() =>
      battleshipEngine.parseState(definition, { ...valid, winner: 'player' }),
    ).toThrow();
    expect(() =>
      battleshipEngine.parseState(definition, { ...valid, phase: 'finished', winner: null }),
    ).toThrow();
    expect(() =>
      battleshipEngine.parseState(definition, {
        ...valid,
        playerShots: [{ x: 0, y: 0, outcome: 'sunk', cells: [[0, 0]] }],
        phase: 'finished',
        winner: 'player',
      }),
    ).not.toThrow();
    expect(() =>
      battleshipEngine.parseState(definition, {
        ...valid,
        playerShots: [{ x: 0, y: 0, outcome: 'sunk', cells: [[0, 0], [5, 5]] }],
      }),
    ).toThrow();
  });

  it('подсказывает свободную клетку в свой ход', () => {
    const state = battleshipEngine.createInitialState(definition);
    expect(battleshipEngine.getHint(state)).toBeNull();
    const placed = battleshipEngine.applyMove(state, { type: 'place', ships: flatFleet() });
    if (!placed.ok) throw new Error('расстановка не принята');
    const hint = battleshipEngine.getHint(placed.state);
    expect(hint).not.toBeNull();
    expect(hint?.x).toBeGreaterThanOrEqual(0);
    expect(hint?.y).toBeGreaterThanOrEqual(0);
  });
});
