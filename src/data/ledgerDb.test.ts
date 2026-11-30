import { describe, it } from 'vitest';

describe('ledgerDb (T1, clock frozen at 14:00 IST)', () => {
  it.todo('addEvent rejects a duplicate event_id');
  it.todo('summary excludes a PENDING row (#61)');
  it.todo('summary at 23:58 IST still returns today');
  it.todo("findByPayer('sures') matches Suresh Kumar");
  it.todo('seed has 18 rows: 16 today totalling 2045 rupees, 2 yesterday');
  it.todo('seed: Priya Nair is the newest row');
  it.todo('seed: no 500 rupee row and no PENDING/FAILED row');
  it.todo('subscribe callback fires after addEvent');
  it.todo('a filler clamps to 00:01 IST at a 06:00 IST clock without going into the future');
});
