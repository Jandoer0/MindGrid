import { createRegistry } from '../core/registry';
import { shikakuRuntime } from './shikaku/module';

export const registry = createRegistry([shikakuRuntime]);

export type { PuzzleRegistry } from '../core/registry';
