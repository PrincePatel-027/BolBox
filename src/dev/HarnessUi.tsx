// J's lane: component sections (T11a-T14). Append-only.
// Sample rows are typed by hand from ARCHITECTURE §7, because the real ledger (T1) may not
// be merged yet. They are NOT the real ledger.
import { useState, type ReactNode } from 'react';
import CounterMirror, { type LedgerSource } from '../components/CounterMirror';
import FakeScreenshotModal from '../components/FakeScreenshotModal';
import QuickSpeak from '../components/QuickSpeak';
import type { Lang, PaymentEvent, PspApp, ResolvedResult, TxnStatus, VoiceState } from '../types';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const IST_OFFSET = 330 * MIN;

function istDayBounds(nowMs: number): { start: number; end: number } {
  const start = Math.floor((nowMs + IST_OFFSET) / DAY) * DAY - IST_OFFSET;
  return { start, end: start + DAY - 1 };
}

type SeedRow = [rupees: number, psp: PspApp, payer: string, minutes: number, utr: string];

const QUERY_ROWS: SeedRow[] = [
  [180, 'GPay', 'Suresh Kumar', 2, '431215670411'],
  [150, 'PhonePe', 'Ramesh Gupta', 7, '431215672289'],
  [150, 'GPay', 'Meena Devi', 11, '431215673377'],
  [250, 'PhonePe', 'Anita Verma', 6, '431215674812'],
  [120, 'Paytm', 'Priya Nair', 1, '431215675903'],
  [60, 'BHIM', 'Imran Shaikh', 12, '431215676140'],
];

const FILLER_ROWS: SeedRow[] = [
  [40, 'GPay', 'Shabana Qureshi', 40, '431215680017'],
  [110, 'PhonePe', 'Deepak Yadav', 55, '431215680128'],
  [30, 'Paytm', 'Lakshmi Iyer', 70, '431215680239'],
  [160, 'GPay', 'Harpreet Kaur', 95, '431215680345'],
  [220, 'PhonePe', 'Mohd Irfan', 130, '431215680456'],
  [75, 'BHIM', 'Sunita Bisht', 165, '431215680567'],
  [140, 'GPay', 'Vikas Chauhan', 200, '431215680678'],
  [80, 'Paytm', 'Reena Das', 240, '431215680789'],
  [260, 'PhonePe', 'Gopal Mehta', 300, '431215680890'],
  [20, 'GPay', 'Farida Begum', 360, '431215680901'],
];

// minutes after yesterday's IST midnight
const YESTERDAY_ROWS: SeedRow[] = [
  [90, 'PhonePe', 'Kavita Rao', 11 * 60 + 20, '430915671021'],
  [310, 'GPay', 'Arun Pillai', 16 * 60 + 45, '430915672064'],
];

function maskVpa(payer: string): string {
  return `${payer.split(' ')[0].toLowerCase().slice(0, 5)}***@okaxis`;
}

let sampleSeq = 0;

function sampleRow(rupees: number, psp: PspApp, payer: string, ts: number, utr: string | null,
  status: TxnStatus = 'RECEIVED'): PaymentEvent {
  sampleSeq += 1;
  return {
    event_id: `sample-${sampleSeq}`,
    utr,
    amount_paise: rupees * 100,
    payer_name: payer,
    payer_vpa_masked: maskVpa(payer),
    psp_app: psp,
    status,
    source_trust: 'SIMULATED',
    timestamp_ist: ts,
    announced_at: null,
  };
}

function buildSampleRows(now: number): PaymentEvent[] {
  const { start } = istDayBounds(now);
  return [
    ...QUERY_ROWS.map(([r, p, n, m, u]) => sampleRow(r, p, n, now - m * MIN, u)),
    ...FILLER_ROWS.map(([r, p, n, m, u]) => sampleRow(r, p, n, Math.max(now - m * MIN, start + MIN), u)),
    ...YESTERDAY_ROWS.map(([r, p, n, m, u]) => sampleRow(r, p, n, start - DAY + m * MIN, u)),
  ];
}

type SampleLedger = {
  source: LedgerSource;
  rows(): PaymentEvent[];
  add(e: PaymentEvent): void;
  reset(): void;
};

function createSampleLedger(): SampleLedger {
  let rows = buildSampleRows(Date.now());
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());
  const source: LedgerSource = {
    async allRows(limit) {
      return [...rows].sort((a, b) => b.timestamp_ist - a.timestamp_ist).slice(0, limit);
    },
    async summary(from, to, psp) {
      const hit = rows.filter((r) => r.status === 'RECEIVED' && r.timestamp_ist >= from
        && r.timestamp_ist <= to && (!psp || r.psp_app === psp));
      return { count: hit.length, paise: hit.reduce((s, r) => s + r.amount_paise, 0) };
    },
    istDayBounds,
    subscribe(cb) {
      listeners.add(cb);
      return () => { listeners.delete(cb); };
    },
  };
  return {
    source,
    rows: () => rows,
    add(e) { rows = [...rows, e]; notify(); },
    reset() { rows = buildSampleRows(Date.now()); notify(); },
  };
}

function HarnessSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="my-6 border-t-4 border-slate-300 pt-2">
      <h3 className="px-4 text-sm font-bold uppercase tracking-wide text-slate-500">{title}</h3>
      {children}
    </section>
  );
}

// ---- T11a: CounterMirror shell ----
function SectionCounterMirror({ sample }: { sample: SampleLedger }) {
  const [muted, setMuted] = useState(false);
  const [lang, setLang] = useState<Lang>('hi');
  return (
    <HarnessSection title="T11a CounterMirror: sample rows, expect 16 payment aaj, ₹2,045">
      <CounterMirror
        voiceState="IDLE_LISTENING"
        transcript=""
        muted={muted}
        lang={lang}
        highlightIds={[]}
        banner={null}
        onToggleMute={() => setMuted((m) => !m)}
        onToggleLang={() => setLang((l) => (l === 'hi' ? 'en' : 'hi'))}
        source={sample.source}
      >
        <div className="rounded-xl border border-dashed border-slate-400 p-4 text-sm text-slate-600">
          Simulator drawer slot (T2)
        </div>
      </CounterMirror>
    </HarnessSection>
  );
}

const btn = 'min-h-12 rounded-lg bg-slate-800 px-3 text-sm font-semibold text-white';

// ---- T11b: LedgerList + StatePill ----
const VOICE_STATES: VoiceState[] = ['BOOT_LOCKED', 'IDLE_LISTENING', 'ANNOUNCING_PAYMENT',
  'RESOLVING_LEDGER', 'SPEAKING_RESPONSE', 'COOLDOWN_GUARD', 'MUTED', 'FALLBACK_TEXT_ONLY'];

function SectionLedgerAndPill({ sample }: { sample: SampleLedger }) {
  const [voiceState, setVoiceState] = useState<VoiceState>('IDLE_LISTENING');
  const [transcript, setTranscript] = useState('BolBox, abhi 180 aaya kya?');
  const [highlightIds, setHighlightIds] = useState<string[]>([]);
  const addSimulated = (status: TxnStatus) =>
    sample.add(sampleRow(450, 'PhonePe', 'Test Customer', Date.now(), null, status));
  return (
    <HarnessSection title="T11b LedgerList + StatePill: expect Aaj · 16, Pehle · 2, Suresh UTR 0411">
      <div className="flex flex-wrap items-center gap-2 px-4 py-2">
        <select
          className="min-h-12 rounded-lg border border-slate-400 px-2"
          value={voiceState}
          onChange={(e) => setVoiceState(e.target.value as VoiceState)}
        >
          {VOICE_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <input
          className="min-h-12 min-w-0 flex-1 rounded-lg border border-slate-400 px-2"
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          aria-label="Transcript"
        />
        <button type="button" className={btn} onClick={() => setTranscript('ignored (no trigger word)')}>Ignored line</button>
        <button
          type="button"
          className={btn}
          onClick={() => setHighlightIds(sample.rows().filter((r) => r.payer_name === 'Suresh Kumar').map((r) => r.event_id))}
        >
          Highlight Suresh
        </button>
        <button type="button" className={btn} onClick={() => addSimulated('PENDING')}>Add ₹450 PENDING</button>
        <button type="button" className={btn} onClick={() => addSimulated('FAILED')}>Add ₹450 FAILED</button>
        <button type="button" className={btn} onClick={() => sample.reset()}>Reset sample rows</button>
      </div>
      <CounterMirror
        voiceState={voiceState}
        transcript={transcript}
        muted={voiceState === 'MUTED'}
        lang="hi"
        highlightIds={highlightIds}
        banner={null}
        onToggleMute={() => {}}
        onToggleLang={() => {}}
        source={sample.source}
      />
    </HarnessSection>
  );
}

// ---- T12: AlertBanner ----
function SectionAlertBanner({ sample }: { sample: SampleLedger }) {
  const [banner, setBanner] = useState<ResolvedResult | null>(null);
  const now = () => Date.now();
  return (
    <HarnessSection title="T12 AlertBanner: green AAYA (RECEIVED only), red not-found, amber PENDING with the note; overlays the newest line, clears after 8 s or next click">
      <div className="flex flex-wrap gap-2 px-4 py-2">
        <button
          type="button"
          className={btn}
          onClick={() => setBanner({ kind: 'AMOUNT_NOT_FOUND', paise: 50000, window: { fromMs: now() - 15 * MIN, toMs: now() } })}
        >
          ₹500 not found (last 15 min)
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => setBanner({ kind: 'AMOUNT_FOUND', rows: [sampleRow(450, 'PhonePe', 'Test Customer', now(), null, 'PENDING')] })}
        >
          ₹450 PENDING match
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => setBanner({ kind: 'AMOUNT_FOUND', rows: sample.rows().filter((r) => r.payer_name === 'Suresh Kumar') })}
        >
          ₹180 RECEIVED match (AAYA)
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => setBanner({ kind: 'SUMMARY', count: 16, paise: 204500, period: 'today_ist' })}
        >
          Next result (summary, no banner)
        </button>
      </div>
      <CounterMirror
        voiceState="SPEAKING_RESPONSE"
        transcript="BolBox, abhi 500 rupaye aaya kya?"
        muted={false}
        lang="hi"
        highlightIds={[]}
        banner={banner}
        onToggleMute={() => {}}
        onToggleLang={() => {}}
        source={sample.source}
      />
    </HarnessSection>
  );
}

// ---- T13: FakeScreenshotModal ----
function SectionFakeScreenshot({ sample }: { sample: SampleLedger }) {
  const [open, setOpen] = useState(false);
  const [before, setBefore] = useState<number | null>(null);
  return (
    <HarnessSection title="T13 FakeScreenshotModal: opens over the page, tap closes, row count unchanged">
      <div className="flex flex-wrap items-center gap-3 px-4 py-2">
        <button
          type="button"
          className={btn}
          onClick={() => { setBefore(sample.rows().length); setOpen(true); }}
        >
          Open fake screenshot
        </button>
        <span className="text-sm text-slate-700">
          Sample rows before: {before ?? 'none'} · now: {sample.rows().length}
          {' '}(sample ledger; the IndexedDB check needs T1)
        </span>
      </div>
      <FakeScreenshotModal open={open} onClose={() => setOpen(false)} />
    </HarnessSection>
  );
}

// ---- T14: QuickSpeak ----
// Harness-only detection; the real check is recognition.ts (T10), wired in T15.
function harnessMicUnavailable(): boolean {
  const w = window as unknown as Record<string, unknown>;
  return 'brave' in navigator || !('SpeechRecognition' in w || 'webkitSpeechRecognition' in w);
}

function SectionQuickSpeak() {
  const [detected] = useState(harnessMicUnavailable);
  const [forced, setForced] = useState(false);
  const [received, setReceived] = useState<string[]>([]);
  return (
    <HarnessSection title="T14 QuickSpeak: each chip and the text box pass their exact text to the spy">
      <div className="flex flex-wrap items-center gap-3 px-4 py-2">
        <span className="text-sm text-slate-700">Mic unavailable detected: {String(detected)}</span>
        <button type="button" className={btn} onClick={() => setForced((f) => !f)}>
          {forced ? 'Stop forcing mic-unavailable' : 'Force mic-unavailable'}
        </button>
      </div>
      <div className="px-4">
        <QuickSpeak
          micUnavailable={detected || forced}
          handleTranscript={(t) => setReceived((r) => [t, ...r].slice(0, 10))}
        />
        <ol className="mt-2 text-sm text-slate-800">
          {received.map((t, i) => <li key={`${i}-${t}`}>handleTranscript("{t}")</li>)}
        </ol>
      </div>
    </HarnessSection>
  );
}

export default function HarnessUi() {
  const [sample] = useState(createSampleLedger);
  return (
    <section>
      <h2>UI</h2>
      <SectionCounterMirror sample={sample} />
      <SectionLedgerAndPill sample={sample} />
      <SectionAlertBanner sample={sample} />
      <SectionFakeScreenshot sample={sample} />
      <SectionQuickSpeak />
    </section>
  );
}
