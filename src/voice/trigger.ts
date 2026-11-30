// Identical to AGENTS.md §6 and docs/INTENTS.md §2.
export const TRIGGERS = [
  'bolbox', 'bol box', 'bol-box', 'bolboks', 'ball box', 'bol bax',
  'बोलबॉक्स', 'बोल बॉक्स',
];

export function stripTrigger(raw: string): string | null {
  throw new Error('TODO T5');
}
