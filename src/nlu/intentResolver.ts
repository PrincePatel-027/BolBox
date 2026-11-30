import type { ControlAction, Period, PspApp, ResolvedResult, TimeWindow } from '../types';
import type { ParseResult } from './hinglishParser';
import { findByAmount, findByPayer, istDayBounds, lastReceived, summary } from '../data/ledgerDb';

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

/** design.md §4.6 GET_SUMMARY bounds, both ends inclusive (ledgerDb.summary is inclusive). */
function periodBounds(period: Period, now: number): { from: number; to: number } {
  const dayStart = istDayBounds(now).start;
  if (period === 'yesterday_ist') return { from: dayStart - DAY, to: dayStart - 1 };
  if (period === 'last_hour') return { from: now - HOUR, to: now };
  return { from: dayStart, to: now };
}

/** The only module that queries the ledger for a spoken question (design.md §4.6). */
export async function resolve(parsed: ParseResult, now: number): Promise<ResolvedResult> {
  const s = parsed.slots;
  switch (parsed.intent) {
    case 'VERIFY_AMOUNT': {
      const paise = s.paise as number | undefined;
      const window = s.window as TimeWindow | undefined;
      if (paise === undefined || !window || parsed.confidence < 0.7) {
        return { kind: 'NEED_CLARIFY', reason: paise === undefined ? 'no amount' : 'low confidence' };
      }
      let rows = await findByAmount(paise, window.fromMs, window.toMs);
      const psp = s.psp as PspApp | undefined;
      if (psp) rows = rows.filter((r) => r.psp_app === psp);
      if (rows.length === 0) return { kind: 'AMOUNT_NOT_FOUND', paise, window };
      const received = rows.filter((r) => r.status === 'RECEIVED');
      // No RECEIVED row: return the newest other row with its stored status untouched.
      return { kind: 'AMOUNT_FOUND', rows: received.length ? received : [rows[0]] };
    }
    case 'VERIFY_PAYER': {
      const name = String(s.name ?? '');
      const window = s.window as TimeWindow | undefined;
      // shortcut: PAYER_FOUND templates say "aaye", so only RECEIVED rows count here; a PENDING
      // row from that payer is still answered by an amount query, with the simulator note.
      const rows = (await findByPayer(name)).filter(
        (r) => r.status === 'RECEIVED' && (!window || (r.timestamp_ist >= window.fromMs && r.timestamp_ist <= window.toMs)),
      );
      return rows.length ? { kind: 'PAYER_FOUND', rows } : { kind: 'PAYER_NOT_FOUND', name };
    }
    case 'REPLAY_LAST': {
      const row = await lastReceived();
      return row ? { kind: 'LAST', row } : { kind: 'LAST' };
    }
    case 'GET_SUMMARY': {
      const period = (s.period as Period | undefined) ?? 'today_ist';
      const psp = s.psp as PspApp | undefined;
      const { from, to } = periodBounds(period, now);
      const { count, paise } = await summary(from, to, psp);
      return psp ? { kind: 'SUMMARY', count, paise, psp, period } : { kind: 'SUMMARY', count, paise, period };
    }
    case 'SYSTEM_CONTROL':
      return { kind: 'CONTROL_DONE', action: s.action as ControlAction };
    case 'OUT_OF_SCOPE':
      return s.moneyMoving ? { kind: 'OUT_OF_SCOPE', moneyMoving: true } : { kind: 'OUT_OF_SCOPE' };
    default:
      // IGNORED_NO_TRIGGER never reaches the resolver; answer nothing ledger-shaped if it does.
      return { kind: 'OUT_OF_SCOPE' };
  }
}
