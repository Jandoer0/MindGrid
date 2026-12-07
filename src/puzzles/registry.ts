import { createRegistry } from '../core/registry';
import { shikakuRuntime } from './shikaku/module';
import { battleshipRuntime } from './battleship/module';
import { chessRuntime } from './chess/module';

export const registry = createRegistry([shikakuRuntime, battleshipRuntime, chessRuntime]);

export type { PuzzleRegistry } from '../core/registry';
