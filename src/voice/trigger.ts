// Identical to AGENTS.md §6 and docs/INTENTS.md §2.
export const TRIGGERS = [
  'bolbox', 'bol box', 'bol-box', 'bolboks', 'ball box', 'bol bax',
  'बोलबॉक्स', 'बोल बॉक्स',
];

export function stripTrigger(raw: string): string | null {
  const text = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^[,.!?\s]+|[,.!?\s]+$/g, '');
  for (const t of TRIGGERS) {
    if (!text.startsWith(t)) continue;
    const next = text.charAt(t.length);
    if (next && /[\p{L}\p{N}\p{M}]/u.test(next)) continue;
    return text.slice(t.length).replace(/^[,\s]+/, '').trim();
  }
  return null;
}
