import { useState, type FormEvent } from 'react';
import type { SimulatorAdapter } from '../adapters/simulatorAdapter';
import type { PspApp, TxnStatus } from '../types';

export type SimulatorDrawerProps = {
  adapter: SimulatorAdapter;
  onReset: () => void;
};

// AGENTS.md §7, exact text.
const SIMULATOR_NOTE = 'Simulator only — needs bank/PSP webhook, post-hackathon.';
const APPS: PspApp[] = ['PhonePe', 'GPay', 'Paytm', 'BHIM'];
const STATUSES: TxnStatus[] = ['RECEIVED', 'PENDING', 'FAILED'];

const bigButton =
  'w-full min-h-12 rounded-lg px-4 py-3 text-left text-base font-semibold text-white shadow active:scale-[0.99]';
const field = 'w-full min-h-11 rounded border border-slate-300 px-3 py-2 text-base';

export default function SimulatorDrawer(props: SimulatorDrawerProps) {
  const { adapter, onReset } = props;
  const [open, setOpen] = useState(true);
  const [rupees, setRupees] = useState('');
  const [payer, setPayer] = useState('');
  const [app, setApp] = useState<PspApp>('GPay');
  const [status, setStatus] = useState<TxnStatus>('RECEIVED');
  const [formError, setFormError] = useState<string | null>(null);

  const submitCustom = (ev: FormEvent) => {
    ev.preventDefault();
    try {
      adapter.custom({ rupees: Number(rupees), payer_name: payer, psp_app: app, status });
      setFormError(null);
      setRupees('');
      setPayer('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <aside data-testid="t2-drawer" className="rounded-xl border border-slate-300 bg-slate-50 p-3 text-slate-900">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="w-full min-h-11 text-left text-lg font-bold"
      >
        {open ? '▾' : '▸'} Payment simulator
      </button>
      {open && (
        <div className="mt-3 flex flex-col gap-3">
          <button type="button" className={`${bigButton} bg-emerald-600`} onClick={() => adapter.standardCredit()}>
            Standard credit · ₹180 GPay, Suresh Kumar
          </button>
          <button type="button" className={`${bigButton} bg-sky-600`} onClick={() => adapter.rush()}>
            3-payment rush · ₹45, ₹275, ₹95
          </button>
          <button type="button" className={`${bigButton} bg-rose-600`} onClick={() => adapter.fakeScreenshot()}>
            Fake screenshot · ₹500 (writes nothing)
          </button>
          <div>
            <button type="button" className={`${bigButton} bg-amber-600`} onClick={() => adapter.pending()}>
              Pending · ₹450 PhonePe
            </button>
            <p className="mt-1 text-sm text-amber-800">{SIMULATOR_NOTE}</p>
          </div>

          <form onSubmit={submitCustom} className="flex flex-col gap-2 rounded-lg border border-slate-300 p-3">
            <p className="font-semibold">Custom payment</p>
            <label className="flex flex-col gap-1 text-sm">
              Amount (₹)
              <input
                className={field}
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                required
                value={rupees}
                onChange={(e) => setRupees(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Payer name
              <input className={field} type="text" required value={payer} onChange={(e) => setPayer(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              App
              <select className={field} value={app} onChange={(e) => setApp(e.target.value as PspApp)}>
                {APPS.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Status
              <select className={field} value={status} onChange={(e) => setStatus(e.target.value as TxnStatus)}>
                {STATUSES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {status !== 'RECEIVED' && <p className="text-sm text-amber-800">{SIMULATOR_NOTE}</p>}
            {formError && (
              <p role="alert" className="text-sm text-rose-700">
                {formError}
              </p>
            )}
            <button type="submit" className={`${bigButton} bg-slate-700`}>
              Add custom payment
            </button>
          </form>

          <button type="button" className={`${bigButton} bg-slate-900`} onClick={onReset}>
            Reset Demo Shift
          </button>
        </div>
      )}
    </aside>
  );
}
