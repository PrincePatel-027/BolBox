# BolBox — Architecture

One browser tab. No server. Everything in the page and in IndexedDB.

Names in this file are the names in the code. If you rename something here, rename it in
`AGENTS.md` and `docs/INTENTS.md` too.

---

## 1. The whole flow in one picture

```
  Simulator drawer                         Mic (Chrome)          Chips / text box
        |                                       |                       |
        v                                       v                       v
  PaymentEventAdapter                      recognition.ts         (same entry point)
        |                                       |                       |
        v                                       +-----------+-----------+
   ledgerDb (Dexie)                                         |
        |                                                   v
        |                                             trigger.ts
        |                                    (starts with "BolBox"? else drop)
        |                                                   |
        v                                                   v
  announceQueue  <----- priority ------>          normalize.ts -> hinglishParser.ts
        |                                                   |
        |                                                   v
        |                                           intentResolver.ts
        |                                                   |
        |                                           reads ledgerDb
        |                                                   |
        |                                                   v
        |                                           replyTemplates.ts
        |                                                   |
        +---------------------+-----------------------------+
                              v
                      chime.ts + ttsEngine.ts
                              |
                       voiceStateMachine.ts gates the mic around all audio
                              |
                              v
                   CounterMirror.tsx (ledger, banner, state pill)
```

Two inputs (payments, speech). One ledger. One audio queue. One screen.

---

## 2. Modules

### `adapters/PaymentEventAdapter.ts`
The seam between "where payments come from" and everything else. An adapter is anything
that can call back with a `PaymentEvent`.

```ts
export interface PaymentEventAdapter {
  start(onEvent: (e: PaymentEvent) => void): void;
  stop(): void;
  readonly sourceTrust: SourceTrust;
}
```

This build ships one implementation, `simulatorAdapter.ts`. The point of the interface is
that an Android notification bridge or a webhook socket later becomes a second
implementation and **nothing downstream changes**.

### `adapters/simulatorAdapter.ts`
Emits events on button clicks from the drawer. Five scenarios plus a custom form; see §6.

### `data/ledgerDb.ts`
Dexie wrapper around IndexedDB. Owns the schema and every query. No component touches
Dexie directly.

```ts
addEvent(e: PaymentEvent): Promise<'inserted' | 'duplicate'>  // idempotent on event_id
findByAmount(paise: number, from: number, to: number): Promise<PaymentEvent[]>
findByPayer(name: string): Promise<PaymentEvent[]>             // loose match, see §4
lastReceived(): Promise<PaymentEvent | undefined>
summary(from: number, to: number, psp?: PspApp): Promise<{ count: number; paise: number }>
allRows(limit: number): Promise<PaymentEvent[]>
resetToSeed(): Promise<void>
```

`summary()` counts **only** `status === 'RECEIVED'`. Pending and failed rows never enter a
total.

### `data/seedKirana.ts`
Builds the demo rows at boot, timestamped relative to `Date.now()` so "2 minute pehle"
always makes sense. See §7.

### `audio/chime.ts`
Two tones built from Web Audio oscillators, no files:
- `playConfirmChime()` — short two-note rise, for a received payment.
- `playCautionChime()` — low single tone, for a not-received or warning reply.

### `audio/ttsEngine.ts`
- Resolves `speechSynthesis.getVoices()` through a `voiceschanged` promise with a 1500 ms
  timeout, because Chrome returns `[]` on first call.
- Picks any `hi-IN` voice (preferring `localService: true` if one is there), then any
  `en-IN`, then the default. **Never requires a local voice** — on desktop Chrome the Hindi
  voice is usually Google's network voice, and a local-only filter falls through to US
  English.
- `speak(text, lang)` caps text at **180 characters** (cut at the last sentence boundary
  under the cap) and resolves on `onend`.
- **Watchdog.** Chrome drops `onend` often enough to matter (backgrounded tab, a `cancel()`
  landing mid-utterance, a network voice that fails to load), and one miss would freeze the
  queue and the mic for the rest of the demo. So `speak()` races `onend` against a timeout
  of `2000 + 90 × text.length` ms; on timeout it calls `speechSynthesis.cancel()` and
  resolves normally, so the queue and the state machine always move on.
- `cancel()` for barge-in and mute.

### `audio/announceQueue.ts`
One FIFO queue for everything audible. Two priorities:
- `payment` — a new credit. Jumps ahead of a queued reply.
- `reply` — an answer to a query.

A payment arriving **during** a reply does not cut it off; it is queued next. A reply never
starts while a payment is announcing. Nothing plays concurrently.

If **more than three** payments land within 6 seconds (so four or more), the queue speaks
the first and then one batch line for the rest, while the ledger still shows every row.
Example: five payments arrive in 6 seconds — the first is announced normally, then "aur 4
payment aaye — kul 705 rupaye". The 3-payment rush in §6 is **below** this threshold on
purpose: all three are announced as separate lines, which is what US-02 and the demo
script require.

### `voice/recognition.ts`
Thin wrapper over `SpeechRecognition` / `webkitSpeechRecognition`.
- `isSupported()` — false in Brave, Firefox Android and anywhere the constructor is missing.
  Drives `FALLBACK_TEXT_ONLY`.
- `lang` is `hi-IN` by default, `en-IN` after a language switch.
- `continuous: true` and `interimResults: true`. `continuous` is **not** optional: Chrome's
  default is `false`, which ends the session after the first final result, and hands-free
  listening at a counter needs many sentences in a row. Only final results are parsed.
- One `isRunning` flag guards `start()`, because calling `start()` on a live instance
  throws `InvalidStateError`.
- `onend` and `no-speech` restart recognition (see §5) so the mic comes back after a
  transcript that was dropped for having no trigger word — the normal case at a shop
  counter.
- `abort()` is called by the state machine before any audio.
- Restarts with a small backoff on `no-speech`, and stops retrying after repeated `network`
  errors (falling back to chips with a visible note).

### `voice/trigger.ts`
The gate. One exported function.

```ts
export function stripTrigger(raw: string): string | null
```

Lowercase, trim, strip leading punctuation, then test the first token(s) against the
variant list in `AGENTS.md` §6. Returns the rest of the sentence, or `null` if the trigger
word is missing. Plain string work — no wake-word engine, no model, no library.

### `nlu/normalize.ts`
Turns a messy transcript into something the parser can read. In this order:
1. Devanagari digits `०-९` → `0-9`.
1b. The Devanagari **keyword** map in `docs/INTENTS.md` §3b-pre — number words (`साठ`,
   `सौ`, `अस्सी`, …), `अभी`, `आज`, `कल`, `रुपये`. Chrome with `lang = 'hi-IN'` returns
   Devanagari words, not Latin ones, so without this map a Devanagari sentence yields no
   amount at all.
2. Indian comma grouping: `1,250` → `1250`.
3. Hindi and Hinglish number words 1–100 (`ek`, `do`, … `sattar`, `assi`, `nabbe`, `sau`)
   and `hazaar`, including the additive rule: a 1–99 word after a resolved `sau`/`hazaar`
   is added to it, so `ek sau assi` = 180 and `do sau pachaas` = 250.
4. Fraction forms: `sava` (+25%), `dedh` (1.5), `dhai` (2.5), `paune` (−25%), `saadhe`
   (+0.5). So `dedh sau` = 150, `dhai sau` = 250, `sava sau` = 125, `paune do sau` = 175,
   `saadhe teen sau` = 350.
5. **Time phrases are tagged and removed before the amount is extracted** — `5 minute`,
   `2 ghante`, `10 baje`, `abhi`, `aaj`, `subah se`, `kal`. This is the step that stops
   "5 minute pehle dhai sau" from being read as amount 5.

Exports:

```ts
export type NormalizeResult = {
  text: string;                      // trigger stripped, numbers and time phrases resolved
  numbers: number[];
  timeWindow: TimeWindow | null;
};
export function normalize(text: string): NormalizeResult
```

### `nlu/hinglishParser.ts`
Transcript (already stripped of the trigger word and normalised) → intent + slots.
Keyword and regex rules only, in a fixed priority order. No model, no LLM.

```ts
export type ParseResult = {
  intent: Intent;
  slots: Record<string, unknown>;
  confidence: number;
  normalized: NormalizeResult;       // what normalize() computed, carried through
  normalizedText: string;            // === normalized.text, kept for the transcript strip
};
export function parse(raw: string): ParseResult
```

`parse()` takes the **raw** transcript and calls `stripTrigger()` and then `normalize()`
itself, returning `IGNORED_NO_TRIGGER` when the gate rejects it. Keeping
`NormalizeResult` on `ParseResult` is what stops the resolver from recomputing the numbers
and the time window.

Intents: `VERIFY_AMOUNT`, `VERIFY_PAYER`, `REPLAY_LAST`, `GET_SUMMARY`, `SYSTEM_CONTROL`,
plus `IGNORED_NO_TRIGGER` and `OUT_OF_SCOPE`. Full rules and the test table are in
`docs/INTENTS.md`.

### `nlu/intentResolver.ts`
Intent + slots → a `ResolvedResult`. This is the only place that turns a question into a
ledger query.

```ts
type ResolvedResult =
  | { kind: 'AMOUNT_FOUND'; rows: PaymentEvent[] }
  | { kind: 'AMOUNT_NOT_FOUND'; paise: number; window: TimeWindow }
  | { kind: 'PAYER_FOUND'; rows: PaymentEvent[] }
  | { kind: 'PAYER_NOT_FOUND'; name: string }
  | { kind: 'LAST'; row?: PaymentEvent }
  | { kind: 'SUMMARY'; count: number; paise: number; psp?: PspApp; period: Period }
  | { kind: 'CONTROL_DONE'; action: ControlAction }
  | { kind: 'NEED_CLARIFY'; reason: string }
  | { kind: 'OUT_OF_SCOPE' };
```

Rules it enforces:
- Totals use `amount_paise` integers only.
- Day boundaries are Asia/Kolkata (UTC+05:30), computed from the offset, not from the
  machine's local timezone.
- `AMOUNT_NOT_FOUND` is a real result, not an error. It is what the fraud check returns.
- A `PENDING` or `FAILED` row that matches is returned as a row with its status intact and
  never folded into a total.

### `nlu/replyTemplates.ts`
`ResolvedResult` → the spoken string. The only file with user-facing sentences in it. Two
language maps, `hi` (Hinglish in Latin script) and `en`. Every template is written to stay
under 180 characters once filled.

### `voice/voiceStateMachine.ts`
Owns the mic, the queue and the current state. Everything that makes noise goes through it,
so the gate can never be bypassed. Table in §5.

### Components
- `CounterMirror.tsx` — the page. Top strip (today's total and count, app chips, language,
  mute), middle (state pill + live transcript), bottom (ledger).
- `LedgerList.tsx` — newest first, amount in large tabular numerals, app badge, status
  badge, relative time, last 4 of the UTR. Pulses rows returned by the last query. A
  `PENDING`/`FAILED` row carries the text "simulator only — needs bank/PSP webhook".
- `StatePill.tsx` — current state in plain words, plus `aria-live="polite"`.
- `AlertBanner.tsx` — full-width red **NOT RECEIVED — DO NOT RELEASE GOODS** on
  `AMOUNT_NOT_FOUND`, `aria-live="assertive"`. Auto-dismiss after 8 s or on the next query.
- `SimulatorDrawer.tsx` — scenario buttons and the custom payment form.
- `FakeScreenshotModal.tsx` — a fake customer-side "₹500 paid" success screen, over the
  app, that writes nothing to the ledger. Carries a small "demo spoof" tag so nobody
  mistakes it for a BolBox screen.
- `QuickSpeak.tsx` — six chips, each labelled starting with "BolBox", plus one text input.
  Both call the same `handleTranscript()` the mic calls.

No chat bubbles. The ledger is the conversation record.

---

## 3. The event type

`src/types.ts`. Written first, then frozen — both developers import from it.

```ts
export type PspApp     = 'PhonePe' | 'GPay' | 'Paytm' | 'BHIM';
export type TxnStatus  = 'RECEIVED' | 'PENDING' | 'FAILED';
export type SourceTrust = 'SIMULATED' | 'APP_NOTIFICATION' | 'VERIFIED_WEBHOOK';
export type Period     = 'today_ist' | 'yesterday_ist' | 'last_hour';

export interface PaymentEvent {
  event_id:         string;            // primary key, dedupe key
  utr:              string | null;     // 12-char ref; null when there is no credit
  amount_paise:     number;            // integer paise. 18000 = ₹180.00
  payer_name:       string;            // "Suresh Kumar"
  payer_vpa_masked: string;            // "suresh***@okhdfcbank"
  psp_app:          PspApp;
  status:           TxnStatus;         // stored verbatim, never recomputed
  source_trust:     SourceTrust;       // 'SIMULATED' everywhere in this build
  timestamp_ist:    number;            // epoch ms
  announced_at:     number | null;     // epoch ms when TTS finished, else null
}
```

| Field | Why it exists |
|---|---|
| `event_id` | Idempotency. A duplicate click or a retried webhook must not insert or announce twice. |
| `utr` | The bank's reference. Spoken as its last 4 digits so the merchant can cross-check in their app. `null` when nothing was credited. |
| `amount_paise` | Integer money. Rupee floats would drift on totals. |
| `payer_name` | Spoken in the reply and searched by `VERIFY_PAYER`. |
| `payer_vpa_masked` | Shown on screen without exposing a full VPA. |
| `psp_app` | The multi-app claim. Drives per-app summaries and app chips. |
| `status` | Passed through verbatim. Nothing in the app rewrites it. |
| `source_trust` | Honesty on screen: simulated now, notification or signed webhook later. |
| `timestamp_ist` | Relative time ("2 minute pehle") and IST day boundaries. |
| `announced_at` | Lets `REPLAY_LAST` and the unread badge know what was actually heard. |

Three Dexie stores. The main one is **`transactions`** — primary key `event_id`, indexes on
`timestamp_ist`, `amount_paise`, `psp_app`, `status`, rows of type `PaymentEvent`. Then:
- `query_logs` — `query_id`, `timestamp_ist`, `raw_transcript`, `intent`, `slots_json`,
  `matched_event_ids`, `reply_text`, `turnaround_ms`. Powers the telemetry line and makes
  the demo auditable.
- `preferences` — `shop_name`, `language_mode` (`hi` | `en`), `speech_rate`, `muted`,
  `cooldown_ms` (350).

---

## 4. Payer name matching

`VERIFY_PAYER` must survive ASR spelling drift. The parser hands over a name it found
**positionally** (the token before `ne`/`ka`/`ki`/`ko`/`se`, see `docs/INTENTS.md` §4) —
never by capitalisation, which the lowercasing in the pipeline has already destroyed. Then
in `ledgerDb.findByPayer()`:

1. Lowercase both sides, drop honorifics: `ji`, `bhai`, `bhaiya`, `madam`, `sir`.
2. Exact match on any whitespace-separated token of `payer_name` → hit.
3. Else prefix match of 4+ characters (`sures` → `suresh`) → hit.
4. Else Levenshtein distance ≤ 2 on any token (`mohammed` / `mohd`) → hit.
5. More than one person matches → the reply names the two most recent.

No phonetic library. Steps 1–4 are about 30 lines.

---

## 5. Voice state machine

| State | Trigger | Guard | Action | Next |
|---|---|---|---|---|
| `BOOT_LOCKED` | click "Start Counter Shift" | — | unlock AudioContext, load voices, **speak a one-word warm-up utterance at near-zero volume inside the click handler** (Chrome on Android needs the first `speak()` to be in a user gesture), seed ledger if empty, ask for mic | `IDLE_LISTENING`, or `FALLBACK_TEXT_ONLY` if recognition unsupported or mic denied |
| `IDLE_LISTENING` | `PaymentEvent` arrives | `event_id` not already stored | insert row, `recognition.abort()`, enqueue chime + announcement | `ANNOUNCING_PAYMENT` |
| `IDLE_LISTENING` | final transcript | starts with a trigger variant | show transcript, parse | `RESOLVING_LEDGER` |
| `IDLE_LISTENING` | final transcript | no trigger variant | mark "ignored (no trigger word)" in the strip, nothing else | `IDLE_LISTENING` |
| `IDLE_LISTENING` | voice mute command | — | set `muted`, `speechSynthesis.cancel()`, **keep recognition running** (mute suppresses output only) | `MUTED` |
| `IDLE_LISTENING` | `recognition.onend` or `no-speech` | `isRunning === false`, recognition supported | `recognition.start()` immediately, with the small backoff | `IDLE_LISTENING` |
| `ANNOUNCING_PAYMENT` | `onend` | queue empty | start 350 ms timer | `COOLDOWN_GUARD` |
| `ANNOUNCING_PAYMENT` | `onend` | queue not empty | speak the next queued item | `ANNOUNCING_PAYMENT` |
| `ANNOUNCING_PAYMENT` | spacebar / mic tap | explicit user interrupt | `speechSynthesis.cancel()`, keep an unread badge | `COOLDOWN_GUARD` |
| `RESOLVING_LEDGER` | parse returns a supported intent | `confidence >= 0.7` | query ledger, pulse matched rows, render reply text | `SPEAKING_RESPONSE` |
| `RESOLVING_LEDGER` | parse is unsure or out of scope | `confidence < 0.7` or `OUT_OF_SCOPE` | one short clarification or an honest "that is not in the ledger" — never a made-up number | `SPEAKING_RESPONSE` |
| `RESOLVING_LEDGER` | a payment arrived mid-resolve | — | insert the row, queue its announcement after the reply | `SPEAKING_RESPONSE` |
| `SPEAKING_RESPONSE` | `onend` | queue empty | start 350 ms timer | `COOLDOWN_GUARD` |
| `SPEAKING_RESPONSE` | `onend` | a payment is queued | speak the payment next | `ANNOUNCING_PAYMENT` |
| `COOLDOWN_GUARD` | 350 ms elapsed | not muted, recognition supported | `recognition.start()` with backoff | `IDLE_LISTENING` |
| `COOLDOWN_GUARD` | 350 ms elapsed | muted | `recognition.start()` as usual — the mic stays on while muted, only output is suppressed | `MUTED` |
| `COOLDOWN_GUARD` | 350 ms elapsed | recognition unsupported | stay silent, mic off | `FALLBACK_TEXT_ONLY` |
| `MUTED` | final transcript | starts with a trigger variant **and** carries an unmute keyword (`bolo`, `unmute`, `shuru karo`) | clear `muted`, speak `Theek hai.` | `IDLE_LISTENING` |
| `MUTED` | final transcript | trigger present, any other intent | show it in the transcript strip, answer nothing, play nothing | `MUTED` |
| `MUTED` | `recognition.onend` or `no-speech` | `isRunning === false` | `recognition.start()` — the mic must stay alive, or voice unmute is unreachable | `MUTED` |
| `MUTED` | unmute (button or chip) | — | clear `muted` | `IDLE_LISTENING` |
| `FALLBACK_TEXT_ONLY` | chip click or text submit | — | run the identical parse → resolve → speak path | `RESOLVING_LEDGER` |

One invariant: **the mic is off whenever anything is playing, plus 350 ms after.**
`COOLDOWN_MS = 350` lives in one constant.

`MUTED` is a *silence* state, not a deaf state: nothing plays, so there is nothing for the
mic to hear itself say, and recognition keeps running so "BolBox, bolo" can bring the voice
back (US-08, test #50).

---

## 6. Simulator scenarios

| # | Scenario | What it does |
|---|---|---|
| 1 | Standard credit | One ₹180 GPay `RECEIVED` from Suresh Kumar, now. |
| 2 | 3-payment rush | ₹45 PhonePe, ₹275 GPay, ₹95 Paytm over ~5 seconds. Tests queue and echo gate. None of the three amounts exists in the seed, so a judge can click the rush and every reply the demo script quotes still matches exactly one row. |
| 3 | Fake screenshot | Opens `FakeScreenshotModal` showing a customer-side ₹500 success screen. **Writes nothing to the ledger.** This is the fraud demo. |
| 4 | Pending / failed *(labelled)* | Inserts a ₹450 `PENDING` row. Every surface shows "Simulator only — needs bank/PSP webhook, post-hackathon." Optional; the demo works without it. |
| 5 | Custom payment | Form: amount in rupees, payer name, app, status. Injects one event. |
| — | Reset Demo Shift | Clears the stores and re-seeds. |

Scenario 3 is the one the pitch leads on.

---

## 7. Seeded ledger

Built relative to `Date.now()` at boot, so relative-time queries always work. Every row is
pinned — amount, payer, app, offset and UTR — because the `docs/INTENTS.md` §7 table
asserts against this seed and a free-floating filler row would flip a dozen results.

**The six query rows** (all `RECEIVED`, `source_trust: 'SIMULATED'`):

| Amount | App | Payer | Offset | UTR | Why it is here |
|---|---|---|---|---|---|
| ₹180 | GPay | Suresh Kumar | now − 2 min | `431215670411` | the headline "abhi 180 aaya kya"; last 4 = `0411`, asserted by test #7 |
| ₹150 | PhonePe | Ramesh Gupta | now − 7 min | `431215672289` | two rows at one amount, so "dedh sau" disambiguates |
| ₹150 | GPay | Meena Devi | now − 11 min | `431215673377` | the second of that pair |
| ₹250 | PhonePe | Anita Verma | now − 6 min | `431215674812` | the "dhai sau" query |
| ₹120 | Paytm | Priya Nair | now − 1 min | `431215675903` | the replay target, and the newest row in the seed |
| ₹60 | BHIM | Imran Shaikh | now − 12 min | `431215676140` | fourth app present, inside the default 15-minute window so "saath rupaye aaya kya" finds it |

**The 10 filler rows**, so today's total is a real number. All `RECEIVED`, all **older than
35 minutes**, and no amount that any §7 test expects to be absent:

| Amount | App | Payer | Offset |
|---|---|---|---|
| ₹40 | GPay | Shabana Qureshi | now − 40 min |
| ₹110 | PhonePe | Deepak Yadav | now − 55 min |
| ₹30 | Paytm | Lakshmi Iyer | now − 70 min |
| ₹160 | GPay | Harpreet Kaur | now − 95 min |
| ₹220 | PhonePe | Mohd Irfan | now − 2 h 10 min |
| ₹75 | BHIM | Sunita Bisht | now − 2 h 45 min |
| ₹140 | GPay | Vikas Chauhan | now − 3 h 20 min |
| ₹80 | Paytm | Reena Das | now − 4 h |
| ₹260 | PhonePe | Gopal Mehta | now − 5 h |
| ₹20 | GPay | Farida Begum | now − 6 h |

Rules for the fillers, all three of which the §7 table depends on:
- **The amounts are a closed list**: 20, 30, 40, 75, 80, 110, 140, 160, 220, 260. None of
  them is 50, 120, 125, 175, 200, 350, 500, 750, 1250 or 2500 — the amounts tests #16–#21,
  #23, #24 and #25 assert as *not found* — and none is 150, 180 or 250 either, so the
  single-row matches stay single.
- **All are older than 35 minutes**, so none lands in a default 15-minute window and Priya
  Nair's − 1 min row stays the newest (test #39).
- If an offset would fall before **08:15 IST** on an early-morning demo, clamp that row to
  08:15 IST. It stays a today row, so the count below never changes.
- Filler UTRs are any plausible 12 characters whose last 4 are not `0411`, `2289`, `3377`,
  `4812`, `5903` or `6140`.

Filler total ₹1,135 + query rows ₹910 = **today's total ₹2,045 over 16 rows**, on a clean
boot before any simulator click.

**2 rows dated yesterday**, to prove the IST day boundary: ₹90 PhonePe, Kavita Rao, UTR
`430915671021`, and ₹310 GPay, Arun Pillai, UTR `430915672064`. Neither is ₹180, so "kal
180 aaya tha kya" correctly finds nothing.

**18 rows on a clean boot: 16 today, 2 yesterday.**
- **Zero ₹500 rows in the last 30 minutes** — in fact none anywhere in the seed — so the
  fake-screenshot check catches it with no setup.

No `PENDING` or `FAILED` row in the seed. Those only exist if a judge clicks scenario 4.

---

## 8. Folder structure

```
BolBox/
  AGENTS.md
  README.md
  .env.example
  index.html
  package.json
  tsconfig.json
  vite.config.ts
  tailwind.config.js
  docs/
    PRD.md
    ARCHITECTURE.md
    INTENTS.md
    TASKS.md
  src/
    main.tsx
    App.tsx
    types.ts
    adapters/
      PaymentEventAdapter.ts
      simulatorAdapter.ts
    data/
      ledgerDb.ts
      seedKirana.ts
    audio/
      chime.ts
      ttsEngine.ts
      announceQueue.ts
    voice/
      recognition.ts
      trigger.ts
      voiceStateMachine.ts
    nlu/
      normalize.ts
      hinglishParser.ts
      intentResolver.ts
      replyTemplates.ts
      hinglishParser.test.ts
    dev/
      Harness.tsx
    components/
      CounterMirror.tsx
      LedgerList.tsx
      StatePill.tsx
      AlertBanner.tsx
      SimulatorDrawer.tsx
      FakeScreenshotModal.tsx
      QuickSpeak.tsx
```

`src/dev/Harness.tsx` is the scratch harness. `main.tsx` mounts it instead of `App.tsx`
when the URL carries `?dev=1`, so a task can be checked in a browser before `App.tsx`
exists. It is append-only: each task adds its own section and nobody edits another
section. Nothing in `src/` imports it.

Test files sit next to the module they test. `docs/TASKS.md` asks for six:
`data/ledgerDb.test.ts`, `audio/announceQueue.test.ts`, `voice/trigger.test.ts`,
`nlu/normalize.test.ts`, `nlu/hinglishParser.test.ts`, `nlu/replyTemplates.test.ts`.

---

## 9. Where the real feed plugs in later

Nothing in `data/`, `nlu/`, `audio/`, `voice/` or `components/` knows where an event came
from. Adding a real source is a new file in `adapters/`:

- **Android notification listener** → a native wrapper posts the parsed notification into
  the page; adapter sets `source_trust: 'APP_NOTIFICATION'`. Covers all four apps on day
  one. Tagged lower trust on screen.
- **PSP / acquirer webhook** → a small relay pushes signed events over a socket; adapter
  sets `source_trust: 'VERIFIED_WEBHOOK'` and real `utr` values. This is also the only path
  that makes genuine `PENDING` and `FAILED` states visible — which is exactly why this
  build does not claim them.
