import type { GenerateParams } from '../core/types';

export interface WorkerGenerateRequest {
  readonly id: number;
  readonly kind: 'generate';
  readonly puzzleType: string;
  readonly params: GenerateParams;
}

export interface WorkerHintRequest {
  readonly id: number;
  readonly kind: 'hint';
  readonly puzzleType: string;
  readonly definition: unknown;
  readonly state: unknown;
}

export type WorkerRequest = WorkerGenerateRequest | WorkerHintRequest;

export type WorkerResponse =
  | { readonly id: number; readonly ok: true; readonly result: unknown }
  | { readonly id: number; readonly ok: false; readonly error: string };
