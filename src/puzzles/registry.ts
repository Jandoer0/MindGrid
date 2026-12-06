import { createRegistry } from '../core/registry';
import { shikakuRuntime } from './shikaku/module';
import { battleshipRuntime } from './battleship/module';

export const registry = createRegistry([shikakuRuntime, battleshipRuntime]);

export type { PuzzleRegistry } from '../core/registry';
