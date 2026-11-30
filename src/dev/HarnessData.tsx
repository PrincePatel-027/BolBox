// J's lane: data + adapters sections (T1, T2). Append-only.
import { useEffect, useState } from 'react';
import type { PaymentEvent } from '../types';
import { allRows, istDayBounds, seedIfEmpty, subscribe, summary } from '../data/ledgerDb';

function rupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN')}`;
}

// T1: the seeded ledger, read straight from IndexedDB.
function LedgerSection() {
  const [rows, setRows] = useState<PaymentEvent[]>([]);
  const [today, setToday] = useState<{ count: number; paise: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const { start, end } = istDayBounds(Date.now());
        const [r, s] = await Promise.all([allRows(100), summary(start, end)]);
        if (alive) {
          setRows(r);
          setToday(s);
        }
      } catch (err) {
        if (alive) setError(String(err));
      }
    };
    const off = subscribe(load);
    seedIfEmpty().then(load, (err) => alive && setError(String(err)));
    return () => {
      alive = false;
      off();
    };
  }, []);

  return (
    <section data-testid="t1-ledger">
      <h3>T1 ledger</h3>
      {error && <p role="alert">Ledger error: {error}</p>}
      <p>
        Rows: <span data-testid="t1-count">{rows.length}</span> · Today (RECEIVED):{' '}
        <span data-testid="t1-today">{today ? `${today.count} payments, ${rupees(today.paise)}` : '…'}</span>
      </p>
      <ol>
        {rows.map((r) => (
          <li key={r.event_id}>
            {new Date(r.timestamp_ist).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} · {rupees(r.amount_paise)} ·{' '}
            {r.psp_app} · {r.payer_name} · {r.status} · UTR {r.utr ?? '—'}
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function HarnessData() {
  return (
    <section>
      <h2>Data</h2>
      <LedgerSection />
    </section>
  );
}
