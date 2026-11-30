import type { TimeWindow } from '../types';

export type NormalizeResult = {
  text: string;
  numbers: number[];
  timeWindow: TimeWindow | null;
};

export function normalize(text: string): NormalizeResult {
  throw new Error('TODO T6');
}
