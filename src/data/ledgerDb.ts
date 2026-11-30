import Dexie, { type Table } from 'dexie';
import type { PaymentEvent, Preferences, PspApp, QueryLog } from '../types';
import { COOLDOWN_MS } from '../types';
import { buildSeed } from './seedKirana';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const IST_OFFSET = 330 * MIN; // fixed +05:30, never the browser timezone

class BolBoxDb extends Dexie {
  transactions!: Table<PaymentEvent, string>;
  query_logs!: Table<QueryLog, string>;
  preferences!: Table<Preferences, number>;

  constructor() {
    super('bolbox');
    this.version(1).stores({
      transactions: 'event_id, timestamp_ist, amount_paise, psp_app, status',
      query_logs: 'query_id, timestamp_ist',
      preferences: 'id',
    });
  }
}

const db = new BolBoxDb();

const listeners = new Set<() => void>();
function notify(): void {
  for (const cb of [...listeners]) {
    try {
      cb();
    } catch (err) {
      console.error('ledgerDb subscriber failed', err);
    }
  }
}

const DEFAULT_PREFS: Preferences = {
  id: 1,
  shop_name: 'Kirana Store',
  language_mode: 'hi',
  speech_rate: 1,
  muted: false,
  cooldown_ms: COOLDOWN_MS,
};

/** IST calendar day containing nowMs. Both ends inclusive: end = next midnight - 1 ms. */
export function istDayBounds(nowMs: number): { start: number; end: number } {
  const start = Math.floor((nowMs + IST_OFFSET) / DAY) * DAY - IST_OFFSET;
  return { start, end: start + DAY - 1 };
}

export async function addEvent(e: PaymentEvent): Promise<'inserted' | 'duplicate'> {
  const result = await db.transaction('rw', db.transactions, async () => {
    if (await db.transactions.get(e.event_id)) return 'duplicate' as const;
    await db.transactions.add(e);
    return 'inserted' as const;
  });
  if (result === 'inserted') notify();
  return result;
}

/** Every status, newest first, timestamp in [from, to]. */
export async function findByAmount(paise: number, from: number, to: number): Promise<PaymentEvent[]> {
  const rows = await db.transactions
    .where('amount_paise')
    .equals(paise)
    .filter((r) => r.timestamp_ist >= from && r.timestamp_ist <= to)
    .toArray();
  return rows.sort((a, b) => b.timestamp_ist - a.timestamp_ist);
}

const HONORIFICS = new Set(['ji', 'bhai', 'bhaiya', 'madam', 'sir']);

function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t && !HONORIFICS.has(t));
}

function levenshtein(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** ARCHITECTURE §4: exact token, else 4+ char prefix, else Levenshtein <= 2. Newest first. */
export async function findByPayer(name: string): Promise<PaymentEvent[]> {
  const query = tokens(name);
  if (query.length === 0) return [];
  const rows = await db.transactions.toArray();
  const tokenSets = rows.map((r) => tokens(r.payer_name));
  const pick = (hit: (q: string, t: string) => boolean) =>
    rows.filter((_, i) => query.some((q) => tokenSets[i].some((t) => hit(q, t))));

  let found = pick((q, t) => q === t);
  if (found.length === 0) found = pick((q, t) => q.length >= 4 && t.startsWith(q));
  // shortcut: fuzzy step only for query tokens of 4+ chars; at 3 chars a distance of 2
  // matches almost any short surname ("das" ~ "rao"). Revisit if real ASR drift needs it.
  if (found.length === 0) found = pick((q, t) => q.length >= 4 && levenshtein(q, t) <= 2);
  return found.sort((a, b) => b.timestamp_ist - a.timestamp_ist);
}

export async function lastReceived(): Promise<PaymentEvent | undefined> {
  return db.transactions
    .orderBy('timestamp_ist')
    .reverse()
    .filter((r) => r.status === 'RECEIVED')
    .first();
}

/** Only RECEIVED rows, integer paise, timestamp in [from, to]. */
export async function summary(from: number, to: number, psp?: PspApp): Promise<{ count: number; paise: number }> {
  const rows = await db.transactions
    .where('timestamp_ist')
    .between(from, to, true, true)
    .filter((r) => r.status === 'RECEIVED' && (psp === undefined || r.psp_app === psp))
    .toArray();
  let paise = 0;
  for (const r of rows) paise += r.amount_paise;
  return { count: rows.length, paise };
}

/** Newest first. */
export async function allRows(limit: number): Promise<PaymentEvent[]> {
  return db.transactions.orderBy('timestamp_ist').reverse().limit(limit).toArray();
}

/** Clears the ledger and query logs, then re-seeds at the current clock. Preferences stay. */
export async function resetToSeed(): Promise<void> {
  await db.transaction('rw', db.transactions, db.query_logs, async () => {
    await db.transactions.clear();
    await db.query_logs.clear();
    await db.transactions.bulkAdd(buildSeed(Date.now()));
  });
  notify();
}

export async function markAnnounced(event_id: string, at: number): Promise<void> {
  const changed = await db.transactions.update(event_id, { announced_at: at });
  if (changed) notify();
}

export async function logQuery(q: QueryLog): Promise<void> {
  await db.query_logs.put(q);
}

export async function getPrefs(): Promise<Preferences> {
  return (await db.preferences.get(1)) ?? { ...DEFAULT_PREFS };
}

export async function setPrefs(p: Partial<Preferences>): Promise<void> {
  const current = await getPrefs();
  await db.preferences.put({ ...current, ...p, id: 1 });
}

/** Distinct payer_name values, for the parser's knownPayers. */
export async function payerNames(): Promise<string[]> {
  const rows = await db.transactions.toArray();
  return [...new Set(rows.map((r) => r.payer_name))];
}

export async function seedIfEmpty(nowMs: number = Date.now()): Promise<void> {
  const inserted = await db.transaction('rw', db.transactions, async () => {
    if ((await db.transactions.count()) > 0) return false;
    await db.transactions.bulkAdd(buildSeed(nowMs));
    return true;
  });
  if (inserted) notify();
}

/** Fires after addEvent (inserted), markAnnounced, resetToSeed and a seeding seedIfEmpty. */
export function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
