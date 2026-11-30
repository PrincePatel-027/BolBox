import { MAX_REPLY_CHARS, type Lang, type PaymentEvent, type ResolvedResult, type TimeWindow } from '../types';
import { istDayBounds } from '../data/ledgerDb';

// Every spoken string in BolBox lives in this file (AGENTS §8). hi = docs/INTENTS.md §5 with the
// design.md §6 changes; en = design.md §6. Amounts are filled from ledger values only.

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
// A trailing window ends "now"; the resolver runs a moment after parse() fixed the window.
const NOW_TOLERANCE_MS = 5_000;

/** amount_paise / 100, a plain integer when there are no paise. */
function amt(paise: number): string {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

/** Whole minutes since the row, floored, minimum 1. */
function mins(row: PaymentEvent): number {
  return Math.max(1, Math.floor((Date.now() - row.timestamp_ist) / MIN));
}

/** The UTR clause is dropped when utr is null (R19.3). */
function utrClause(row: PaymentEvent): string {
  return row.utr ? ` UTR ${row.utr.slice(-4)}.` : '';
}

function capitalise(name: string): string {
  return name.replace(/(^|\s)(\p{L})/gu, (_m, sp: string, c: string) => sp + c.toUpperCase());
}

/** Newest row of each of the most recent distinct payers, newest first. */
function byPayer(rows: PaymentEvent[]): PaymentEvent[] {
  const seen = new Map<string, PaymentEvent>();
  for (const r of [...rows].sort((a, b) => b.timestamp_ist - a.timestamp_ist)) {
    if (!seen.has(r.payer_name)) seen.set(r.payer_name, r);
  }
  return [...seen.values()];
}

/** R4.3: the not-found wording is chosen from the window, never hard-coded. */
function windowKind(w: TimeWindow): { kind: 'trailing'; mins: number } | { kind: 'day'; day: 'today' | 'yesterday' } | { kind: 'offset' } {
  const now = Date.now();
  const span = w.toMs - w.fromMs;
  const endsNow = Math.abs(w.toMs - now) <= NOW_TOLERANCE_MS;
  if (endsNow && span <= 60 * MIN) return { kind: 'trailing', mins: Math.max(1, Math.round(span / MIN)) };
  const dayStart = istDayBounds(now).start;
  if (endsNow && w.fromMs === dayStart) return { kind: 'day', day: 'today' };
  if (w.fromMs === dayStart - DAY && w.toMs === dayStart - 1) return { kind: 'day', day: 'yesterday' };
  return { kind: 'offset' };
}

/** AGENTS §8: cut at the last sentence boundary under the cap. */
function cap(text: string): string {
  if (text.length <= MAX_REPLY_CHARS) return text;
  const head = text.slice(0, MAX_REPLY_CHARS);
  let cut = -1;
  for (const m of head.matchAll(/[.!?\u0964](?=\s|$)/g)) cut = (m.index ?? -1) + 1;
  if (cut > 0) return head.slice(0, cut).trim();
  const space = head.lastIndexOf(' ');
  return (space > 0 ? head.slice(0, space) : head).trim();
}

const HI_NOTE = '(Simulator — asli PSP webhook baad mein.)';
const EN_NOTE = '(Simulator only — needs bank/PSP webhook, post-hackathon.)';

function hi(result: ResolvedResult): string {
  switch (result.kind) {
    case 'AMOUNT_FOUND': {
      const [r, r2] = result.rows;
      if (r.status === 'PENDING') return `${amt(r.amount_paise)} rupaye abhi PENDING hai, credit nahi hua. Saamaan rok lijiye. ${HI_NOTE}`;
      if (r.status === 'FAILED') return `${amt(r.amount_paise)} rupaye ka payment FAILED hai, credit nahi hua. Saamaan rok lijiye. ${HI_NOTE}`;
      if (!r2) return `Haan, ${mins(r)} minute pehle ${r.payer_name} se ${amt(r.amount_paise)} rupaye ${r.psp_app} par mile.${utrClause(r)}`;
      return `${result.rows.length} payment mile ${amt(r.amount_paise)} rupaye ke. ${mins(r)} minute pehle ${r.payer_name} se, ${mins(r2)} minute pehle ${r2.payer_name} se.`;
    }
    case 'AMOUNT_NOT_FOUND': {
      const w = windowKind(result.window);
      const a = amt(result.paise);
      if (w.kind === 'trailing') return `Savdhaan! Pichle ${w.mins} minute mein ${a} rupaye ka koi payment nahi aaya. Apna UPI app check karein.`;
      if (w.kind === 'day') return `Savdhaan! ${a} rupaye ka koi payment ${w.day === 'today' ? 'aaj' : 'kal'} nahi aaya. Apna UPI app check karein.`;
      return `Savdhaan! ${a} rupaye ka koi payment us waqt ke aas paas nahi aaya. Apna UPI app check karein.`;
    }
    case 'PAYER_FOUND': {
      const [p1, p2] = byPayer(result.rows);
      if (!p2) return `Haan, ${p1.payer_name} se ${mins(p1)} minute pehle ${amt(p1.amount_paise)} rupaye ${p1.psp_app} par aaye.`;
      const n = byPayer(result.rows).length;
      return `${n} naam mile. ${mins(p1)} minute pehle ${p1.payer_name} se ${amt(p1.amount_paise)} rupaye, ${mins(p2)} minute pehle ${p2.payer_name} se ${amt(p2.amount_paise)} rupaye.`;
    }
    case 'PAYER_NOT_FOUND':
      return `${capitalise(result.name)} se koi payment ledger mein nahi hai.`;
    case 'LAST': {
      const r = result.row;
      if (!r) return 'Abhi tak koi payment nahi aaya.';
      return `Aakhiri payment ${mins(r)} minute pehle ${r.payer_name} se ${amt(r.amount_paise)} rupaye ${r.psp_app} par aaya.`;
    }
    case 'SUMMARY': {
      const { count, paise, psp, period } = result;
      const t = amt(paise);
      if (period === 'yesterday_ist') {
        if (count === 0) return 'Kal koi payment nahi aaya.';
        return psp ? `Kal ${psp} par ${count} payment mein ${t} rupaye aaye the.` : `Kal ${count} payment mein ${t} rupaye aaye the.`;
      }
      if (period === 'last_hour') {
        if (count === 0) return 'Pichle ek ghante mein koi payment nahi aaya.';
        return psp
          ? `Pichle ek ghante mein ${psp} par ${count} payment mein ${t} rupaye aaye.`
          : `Pichle ek ghante mein ${count} payment mein ${t} rupaye aaye.`;
      }
      if (count === 0) return 'Aaj abhi tak koi payment nahi aaya.';
      return psp ? `Aaj ${psp} par ${count} payment mein ${t} rupaye aaye hain.` : `Aaj ${count} payment mein ${t} rupaye aaye hain.`;
    }
    case 'CONTROL_DONE':
      if (result.action === 'MUTE') return 'BolBox chup. Phir bolne ke liye bolo BolBox bolo.';
      if (result.action === 'LANG_EN') return 'Switched to Indian English.';
      if (result.action === 'LANG_HI') return 'Hindi mein baat karunga.';
      return 'Theek hai.';
    case 'NEED_CLARIFY':
      return 'Kitne rupaye? Phir se boliye.';
    case 'OUT_OF_SCOPE':
      return result.moneyMoving
        ? 'Main paisa bhej ya wapas nahi kar sakta. Sirf payment check kar sakta hoon.'
        : 'Yeh ledger mein nahi hai. Main sirf aaye hue UPI payment bata sakta hoon.';
  }
}

function en(result: ResolvedResult): string {
  switch (result.kind) {
    case 'AMOUNT_FOUND': {
      const [r, r2] = result.rows;
      if (r.status === 'PENDING') return `${amt(r.amount_paise)} rupees is PENDING, not credited. Hold the goods. ${EN_NOTE}`;
      if (r.status === 'FAILED') return `${amt(r.amount_paise)} rupees FAILED, not credited. Hold the goods. ${EN_NOTE}`;
      if (!r2) return `Yes, ${r.payer_name} paid ${amt(r.amount_paise)} rupees on ${r.psp_app}, ${mins(r)} minutes ago.${utrClause(r)}`;
      return `${result.rows.length} payments of ${amt(r.amount_paise)} rupees. ${mins(r)} minutes ago from ${r.payer_name}, ${mins(r2)} minutes ago from ${r2.payer_name}.`;
    }
    case 'AMOUNT_NOT_FOUND': {
      const w = windowKind(result.window);
      const a = amt(result.paise);
      if (w.kind === 'trailing') return `Warning! No payment of ${a} rupees in the last ${w.mins} minutes. Check your UPI app.`;
      if (w.kind === 'day') return `Warning! No payment of ${a} rupees ${w.day}. Check your UPI app.`;
      return `Warning! No payment of ${a} rupees in that time window. Check your UPI app.`;
    }
    case 'PAYER_FOUND': {
      const payers = byPayer(result.rows);
      const [p1, p2] = payers;
      if (!p2) return `Yes, ${p1.payer_name} paid ${amt(p1.amount_paise)} rupees on ${p1.psp_app}, ${mins(p1)} minutes ago.`;
      return `${payers.length} names matched. ${mins(p1)} minutes ago ${p1.payer_name}, ${amt(p1.amount_paise)} rupees; ${mins(p2)} minutes ago ${p2.payer_name}, ${amt(p2.amount_paise)} rupees.`;
    }
    case 'PAYER_NOT_FOUND':
      return `No payment from ${capitalise(result.name)} in the ledger.`;
    case 'LAST': {
      const r = result.row;
      if (!r) return 'No payment yet.';
      return `Last payment: ${amt(r.amount_paise)} rupees from ${r.payer_name} on ${r.psp_app}, ${mins(r)} minutes ago.`;
    }
    case 'SUMMARY': {
      const { count, paise, psp, period } = result;
      const when = period === 'yesterday_ist' ? 'Yesterday' : period === 'last_hour' ? 'In the last hour' : 'Today';
      if (count === 0) {
        return period === 'yesterday_ist' ? 'No payment yesterday.' : period === 'last_hour' ? 'No payment in the last hour.' : 'No payment yet today.';
      }
      return `${when}${psp ? ` on ${psp}` : ''}, ${count} payments, ${amt(paise)} rupees received.`;
    }
    case 'CONTROL_DONE':
      if (result.action === 'MUTE') return 'BolBox muted. Say BolBox bolo to unmute.';
      if (result.action === 'LANG_EN') return 'Switched to Indian English.';
      if (result.action === 'LANG_HI') return 'Hindi mein baat karunga.';
      return 'Okay.';
    case 'NEED_CLARIFY':
      return 'How many rupees? Please say it again.';
    case 'OUT_OF_SCOPE':
      return result.moneyMoving
        ? 'I cannot send or refund money. I can only check payments.'
        : 'That is not in the ledger. I can only tell you about UPI payments received.';
  }
}

export function reply(result: ResolvedResult, lang: Lang): string {
  return cap(lang === 'en' ? en(result) : hi(result));
}

/**
 * Payment announcement, amount first (AGENTS §8). The coalesced line lives in announceQueue.
 * A simulator PENDING/FAILED row is never announced as received, and always carries the note.
 */
export function announce(e: PaymentEvent, lang: Lang): string {
  const a = amt(e.amount_paise);
  if (e.status !== 'RECEIVED') {
    return cap(lang === 'en'
      ? `${a} rupees ${e.status} — ${e.psp_app}, ${e.payer_name}. Not credited. ${EN_NOTE}`
      : `${a} rupaye ${e.status} — ${e.psp_app}, ${e.payer_name}. Credit nahi hua. ${HI_NOTE}`);
  }
  return cap(lang === 'en'
    ? `${a} rupees received — ${e.psp_app}, ${e.payer_name}.`
    : `${a} rupaye mile — ${e.psp_app}, ${e.payer_name}.`);
}
