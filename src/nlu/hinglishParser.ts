import type { Intent } from '../types';
import type { NormalizeResult } from './normalize';

export type ParseResult = {
  intent: Intent;
  slots: Record<string, unknown>;
  confidence: number;
  normalized: NormalizeResult;
  normalizedText: string;
};

export function parse(raw: string, opts?: { knownPayers?: string[] }): ParseResult {
  throw new Error('TODO T7a');
}
