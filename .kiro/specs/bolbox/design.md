# BolBox — Design

Implements `requirements.md`. The module list, event type, state table, seed and parser rules
come from `docs/ARCHITECTURE.md` and `docs/INTENTS.md`; this file does not repeat them. It
records (a) the contracts the two lanes must agree on and (b) every place the build departs
from the docs (§11).

---

## 1. Shape of the system

One browser tab, no server. Two inputs (payments, speech), one ledger (Dexie), one audio queue,
one screen. The flow diagram in `ARCHITECTURE` §1 stands unchanged.

```
simulatorAdapter ─▶ voiceStateMachine.handlePaymentEvent ─▶ ledgerDb.addEvent ─▶ announceQueue
mic / chips / text ─▶ voiceStateMachine.handleTranscript ─▶ parse ─▶ resolve ─▶ reply ─▶ announceQueue
announceQueue ─▶ chime.ts + ttsEngine.ts          (hooks tell the state machine when to gate the mic)
ledgerDb ─▶ subscribe() ─▶ CounterMirror / LedgerList re-read
```

The state machine is the only module that owns the mic, the queue, `muted` and the current
state. Nothing else makes a sound.

## 2. Dependencies and files

**Runtime:** `react`, `react-dom`, `dexie`.
**Dev:** `typescript`, `vite`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`,
`tailwindcss@3` (pinned to v3.4 so `tailwind.config.js` exists as the layout expects),
`postcss`, `autoprefixer`, `vitest`, `fake-indexeddb`.

Nothing else. No `jsdom`: no test needs a DOM (the state machine, queue and parser take fakes;
Dexie runs on `fake-indexeddb/auto`).

**Files added to the AGENTS §10 layout** (needed to build, no new source folders):
`src/index.css` (Tailwind directives), `src/vite-env.d.ts`, `tsconfig.app.json` /
`tsconfig.node.json` (Vite template), `postcss.config.js`, `vitest.setup.ts` (root, one line:
`import 'fake-indexeddb/auto'`), `.gitignore`, and `.kiro/specs/bolbox/` (this spec).
`vite.config.ts` carries the Vitest block (`test: { setupFiles: ['./vitest.setup.ts'] }`).

## 3. `src/types.ts` (T0, then frozen)

Everything in `ARCHITECTURE` §3 plus the T0 list, plus these, which T0 omitted and both lanes
need:

```ts
export type Lang = 'hi' | 'en';
export type ControlAction = 'MUTE' | 'UNMUTE' | 'REPEAT' | 'LANG_EN' | 'LANG_HI';
export type Intent = 'VERIFY_AMOUNT' | 'VERIFY_PAYER' | 'REPLAY_LAST' | 'GET_SUMMARY'
  | 'SYSTEM_CONTROL' | 'IGNORED_NO_TRIGGER' | 'OUT_OF_SCOPE';
export type VoiceState = 'BOOT_LOCKED' | 'IDLE_LISTENING' | 'ANNOUNCING_PAYMENT'
  | 'RESOLVING_LEDGER' | 'SPEAKING_RESPONSE' | 'COOLDOWN_GUARD' | 'MUTED' | 'FALLBACK_TEXT_ONLY';
export type TimeWindow = { fromMs: number; toMs: number };

export interface QueryLog {
  query_id: string; timestamp_ist: number; raw_transcript: string; intent: Intent;
  slots_json: string; matched_event_ids: string[]; reply_text: string; turnaround_ms: number;
}
export interface Preferences {
  id: 1; shop_name: string; language_mode: Lang; speech_rate: number;
  muted: boolean; cooldown_ms: number;
}

export type ResolvedResult =            // ARCHITECTURE §2, one optional field added
  | { kind: 'AMOUNT_FOUND'; rows: PaymentEvent[] }
  | { kind: 'AMOUNT_NOT_FOUND'; paise: number; window: TimeWindow }
  | { kind: 'PAYER_FOUND'; rows: PaymentEvent[] }
  | { kind: 'PAYER_NOT_FOUND'; name: string }
  | { kind: 'LAST'; row?: PaymentEvent }
  | { kind: 'SUMMARY'; count: number; paise: number; psp?: PspApp; period: Period }
  | { kind: 'CONTROL_DONE'; action: ControlAction }
  | { kind: 'NEED_CLARIFY'; reason: string }
  | { kind: 'OUT_OF_SCOPE'; moneyMoving?: boolean };

export const COOLDOWN_MS = 350;
export const MAX_REPLY_CHARS = 180;
```

`ParseResult` and `NormalizeResult` stay in `src/nlu/` (Prince's lane), as `ARCHITECTURE` §2 has them.

## 4. Module contracts

### 4.1 `data/ledgerDb.ts` (J)

`ARCHITECTURE` §2 functions, unchanged, plus the ones T8/T10/T15 cannot work without:

```ts
istDayBounds(nowMs: number): { start: number; end: number }   // fixed +05:30
addEvent, findByAmount, findByPayer, lastReceived, summary, allRows, resetToSeed   // as documented
markAnnounced(event_id: string, at: number): Promise<void>
logQuery(q: QueryLog): Promise<void>
getPrefs(): Promise<Preferences>;  setPrefs(p: Partial<Preferences>): Promise<void>
payerNames(): Promise<string[]>            // distinct payer_name, for knownPayers
seedIfEmpty(nowMs?: number): Promise<void>
subscribe(cb: () => void): () => void      // fired after addEvent / markAnnounced / resetToSeed
```

Dexie `version(1)`: `transactions: 'event_id, timestamp_ist, amount_paise, psp_app, status'`,
`query_logs: 'query_id, timestamp_ist'`, `preferences: 'id'`.

- `findByAmount` returns every status; the resolver decides what to say.
- `summary` counts only `RECEIVED`; integer paise addition only.
- `lastReceived` returns the newest `RECEIVED` row.
- `findByPayer` implements the 4-step match of `ARCHITECTURE` §4 (the P1 steps 3–4 may be left
  out if cut; step 2 exact-token is the floor). Levenshtein is inline.

### 4.2 `data/seedKirana.ts` (J)

`buildSeed(nowMs): PaymentEvent[]` returns the 18 pinned rows of `ARCHITECTURE` §7, with:

- query rows and fillers at `now − offset`, exactly as pinned;
- each filler clamped to `max(now − offset, istDayBounds(now).start + 60_000)` (00:01 IST);
- yesterday rows at `istDayBounds(now).start − 24h + 11h20m` and `… + 16h45m`;
- `status: 'RECEIVED'`, `source_trust: 'SIMULATED'`, masked VPA on every row, `announced_at: null`.

Guaranteed counts (16 today / 2 yesterday, Priya newest) whenever the clock is between about
00:40 and 23:59 IST. Tests freeze the clock at 14:00 IST with `vi.setSystemTime`.

### 4.3 `adapters/` (J)

`PaymentEventAdapter` exactly as `ARCHITECTURE` §2. `simulatorAdapter` adds one method per
scenario: `standardCredit()`, `rush()` (three events spaced about 2.5 s apart via `setTimeout`),
`fakeScreenshot()` (sets a flag read through `onScreenshot(cb)`; emits no event), `pending()`
(P1), `custom(form)` (P1). `event_id` is `crypto.randomUUID()`.

### 4.4 `audio/` (J)

- `chime.ts`: `unlockAudio()`, `playConfirmChime()`, `playCautionChime()`; one lazy
  `AudioContext`; both chimes resolve when the tone ends.
- `ttsEngine.ts`: `loadVoices()`, `speak(text, lang)`, `cancel()`, `setRate()`. Voice choice,
  180-char cut, `2000 + 90 × length` ms watchdog and no-throw behaviour as in R18.
- `announceQueue.ts` — **the cross-lane contract (D9)**:

```ts
export type QueueItem = {
  kind: 'payment' | 'reply';
  text: string;
  lang: Lang;
  chime?: 'confirm' | 'caution' | null;
  paise?: number;                 // payments only, used for coalescing
  eventId?: string;               // payments only
  onDone?: () => void;            // runs after this item ends (used by MUTE)
};
export interface QueueHooks {
  onItemStart(item: QueueItem): void;   // state machine: recognizer.abort(), set state
  onItemEnd(item: QueueItem): void;     // state machine: markAnnounced, run onDone
  onIdle(): void;                       // state machine: start the COOLDOWN_MS timer
}
export interface Speaker { play(item: QueueItem): Promise<void> }   // default: chime then speak
export function createAnnounceQueue(opts: { speaker?: Speaker; hooks: QueueHooks }): {
  enqueue(item: QueueItem): void; isBusy(): boolean; onIdle(cb: () => void): void; clear(): void;
};
```

The queue knows nothing of the ledger, parser or recogniser. Ordering: payment items go ahead of
queued (not playing) reply items; a playing item is never preempted.

**Coalescing rule.** Payments are timestamped on enqueue. When a payment is enqueued and the
count of payments enqueued within the trailing 6 s (including it) is **four or more**, every
payment still waiting (not yet started) from that window is merged into one item
`Aur {n} payment aaye — kul {total} rupaye.` (`{n}` and `{total}` summed from the merged items'
`paise`). A fifth payment adds to that waiting item. The item already playing is never merged.
Result: five payments inside 6 s → two spoken items. Exactly three → three items.

### 4.5 `voice/` (Prince)

- `trigger.ts`: `TRIGGERS`, `stripTrigger(raw): string | null` per `INTENTS` §2.
- `recognition.ts`: wrapper per `ARCHITECTURE` §2 and R13. API:
  `isSupported()`, `micLikelyBlocked()` (true when `'brave' in navigator`), `lang`, `start()`,
  `abort()`, `isRunning()`, and callbacks `onInterim`, `onFinal`, `onEnd`, `onError(code)`.
  Backoff on `no-speech`; `network` / `service-not-allowed` / `not-allowed` → `onError`, and the
  state machine falls back to text-only after two consecutive `network` errors, or at once on
  `service-not-allowed`. Only results from `event.resultIndex` onward are read.
- `voiceStateMachine.ts`: §5.

### 4.6 `nlu/` (Prince)

- `normalize.ts`: `normalize(text): NormalizeResult` in the order of `INTENTS` §3. Windows use
  `Date.now()` and a fixed +05:30 offset (tests use fake timers).
- `hinglishParser.ts`: `parse(raw, opts?: { knownPayers?: string[] }): ParseResult` (D8). The
  state machine fetches `ledgerDb.payerNames()` and passes it; `parse` stays synchronous and pure.
  Rule order is `INTENTS` §4 with the money-moving rule first. `SYSTEM_CONTROL.UNMUTE` for `bolo`
  fires only when the stripped sentence **is** `bolo` (after punctuation), so `phir se bolo`
  and `last payment dobara bolo` are not unmutes.
- `intentResolver.ts`: `resolve(parsed, now): Promise<ResolvedResult>`. The only module that
  calls `ledgerDb` for a query. Rules:
  - `VERIFY_AMOUNT` with no `paise` or `confidence < 0.7` → `NEED_CLARIFY`.
  - `findByAmount(paise, window)`; zero rows → `AMOUNT_NOT_FOUND`; otherwise rows newest first.
    If any row is `RECEIVED`, the `RECEIVED` rows are the result; if none are, the newest
    non-`RECEIVED` row is returned with its stored status untouched.
  - `GET_SUMMARY` bounds: `today_ist` = `[dayStart, now]`; `yesterday_ist` = `[dayStart − 24h,
    dayStart)`; `last_hour` = `[now − 1h, now]`.
  - `OUT_OF_SCOPE` carries `moneyMoving: true` for a refund/transfer ask.
  - `logQuery` is called by the state machine (it owns `turnaround_ms`), not here.
- `replyTemplates.ts`: `reply(result, lang): string`. Both maps in §6. Cuts to ≤ 180 chars at the
  last sentence boundary. `AMOUNT_NOT_FOUND` wording is selected from `window` by the rule in R4.3.

### 4.7 `components/` (J)

Props-driven; they read data from `ledgerDb`, never from payment state in React state.

- `CounterMirror` — `{ voiceState, transcript, muted, lang, highlightIds, banner, onToggleMute,
  onToggleLang, children }`. Layout: top strip, middle pill + transcript, bottom ledger; on
  desktop the ledger is left and the simulator drawer right.
- `LedgerList` — re-reads `allRows(100)` on `ledgerDb.subscribe`; rows newest first; pulse for
  `highlightIds` for about 2 s; simulator label for non-`RECEIVED` rows.
- `StatePill` — plain-word state, `aria-live="polite"`.
- `AlertBanner` — `{ result }`; red for `AMOUNT_NOT_FOUND`, amber for a `PENDING` match;
  `aria-live="assertive"`; 8 s auto-dismiss or on next result.
- `SimulatorDrawer`, `FakeScreenshotModal`, `QuickSpeak` — per `TASKS` T2, T13, T14.

### 4.8 `App.tsx` (shared, T15 only)

Boot in `BOOT_LOCKED` with one "Start Counter Shift" button. The click handler, in order:
`unlockAudio()`, `loadVoices()`, near-zero-volume one-word warm-up `speak`, `seedIfEmpty()`,
`requestWakeLock()` (R17, try/catch, re-request on `visibilitychange`), start the adapter with
`onEvent → machine.handlePaymentEvent`, `machine.start()`. Wires the machine's
`onResult(result, replyText)` to the banner and highlight, and `machine.handleTranscript` to
the chips and text box. Adds nothing else.

## 5. Voice state machine

Base table: `ARCHITECTURE` §5. The deltas below close its gaps.

**Wiring.** The machine builds the queue with hooks:

| Hook | Action |
|---|---|
| `onItemStart(item)` | `recognizer.abort()`; clear the cooldown timer; state = `ANNOUNCING_PAYMENT` for a payment, `SPEAKING_RESPONSE` for a reply |
| `onItemEnd(item)` | payment → `ledger.markAnnounced`; run `item.onDone` |
| `onIdle()` | state = `COOLDOWN_GUARD`; after `COOLDOWN_MS`, `recognizer.start()` and state = `MUTED` if muted, `IDLE_LISTENING` if not, `FALLBACK_TEXT_ONLY` if recognition is unsupported |

While `muted`, the machine does not enqueue chimes or speech at all, so the queue needs no mute
notion. The two exceptions are the MUTE confirmation (enqueued while still unmuted, with
`onDone` setting `muted = true`) and the UNMUTE `Theek hai.` (enqueued after `muted` is cleared).

**`handleTranscript(raw, source: 'mic' | 'chip' | 'text')`**

1. `BOOT_LOCKED` → ignore.
2. `parse(raw, { knownPayers })`. `IGNORED_NO_TRIGGER` → strip shows `ignored (no trigger word)`,
   no sound, no state change. The recogniser's own `onEnd` handler brings the mic back.
3. Muted → if intent is `SYSTEM_CONTROL` with `UNMUTE`: clear `muted`, enqueue `Theek hai.`;
   otherwise show it in the strip and stop (R8.3). No keyword matching in the machine.
4. Otherwise: if state is `IDLE_LISTENING` or `FALLBACK_TEXT_ONLY`, state = `RESOLVING_LEDGER`.
   (A chip typed during an announcement leaves the state alone and just queues the reply behind
   it.) `resolve` → `reply` → enqueue as `reply`. `AMOUNT_NOT_FOUND` carries `chime: 'caution'`.
   `REPEAT` re-enqueues the stored last reply; `LANG_*` calls `setPrefs`, sets `recognizer.lang`
   and the template language.
5. Call `onResult(result, text)`, `ledger.logQuery({... turnaround_ms})`, store the reply for
   `REPEAT`.

**`handlePaymentEvent(e)`**

| Current state | Behaviour |
|---|---|
| `BOOT_LOCKED` | ignored (adapter not started) |
| `IDLE_LISTENING`, `COOLDOWN_GUARD`, `RESOLVING_LEDGER`, `SPEAKING_RESPONSE`, `ANNOUNCING_PAYMENT`, `FALLBACK_TEXT_ONLY` | `addEvent`; if `'inserted'`, enqueue a `payment` item (chime `confirm`). `COOLDOWN_GUARD` cancels the pending mic restart; the queue's `onItemStart` handles the rest |
| `MUTED` | `addEvent` only; no enqueue, no state change, `announced_at` stays `null` |

**Mic restart.** `recognizer.onEnd` / `no-speech` in `IDLE_LISTENING` or `MUTED`, with
`isRunning() === false`, restarts after a short backoff. Never in `COOLDOWN_GUARD` or while a
queue item is playing (the cooldown timer owns the restart there).

**Out of the machine (D5):** spacebar / mic-tap barge-in and the unread badge are not built.

## 6. Reply templates

`hi` map: `docs/INTENTS.md` §5, unchanged, **except** these (D6, D18). All render ≤ 180 chars.

| Result | `hi` |
|---|---|
| `SUMMARY`, `today_ist` | `Aaj {count} payment mein {total} rupaye aaye hain.` · with app: `Aaj {psp} par {count} payment mein {total} rupaye aaye hain.` · zero: `Aaj abhi tak koi payment nahi aaya.` |
| `SUMMARY`, `yesterday_ist` | `Kal {count} payment mein {total} rupaye aaye the.` · with app: `Kal {psp} par {count} payment mein {total} rupaye aaye the.` · zero: `Kal koi payment nahi aaya.` |
| `SUMMARY`, `last_hour` | `Pichle ek ghante mein {count} payment mein {total} rupaye aaye.` · with app: `Pichle ek ghante mein {psp} par {count} payment mein {total} rupaye aaye.` · zero: `Pichle ek ghante mein koi payment nahi aaya.` |
| `PAYER_FOUND`, one payer | `Haan, {payer} se {mins} minute pehle {amt} rupaye {psp} par aaye.` (newest row) |
| `PAYER_FOUND`, 2+ payers | `{n} naam mile. {mins1} minute pehle {payer1} se {amt1} rupaye, {mins2} minute pehle {payer2} se {amt2} rupaye.` |

`en` map (new, P1 with language switching; `hi` is the default so P0 does not depend on it):

| Result | `en` |
|---|---|
| `AMOUNT_FOUND`, one row | `Yes, {payer} paid {amt} rupees on {psp}, {mins} minutes ago. UTR {utr4}.` |
| `AMOUNT_FOUND`, 2+ rows | `{n} payments of {amt} rupees. {mins1} minutes ago from {payer1}, {mins2} minutes ago from {payer2}.` |
| `AMOUNT_FOUND`, `PENDING` | `{amt} rupees is PENDING, not credited. Hold the goods. (Simulator only — needs bank/PSP webhook, post-hackathon.)` |
| `AMOUNT_FOUND`, `FAILED` | `{amt} rupees FAILED, not credited. Hold the goods. (Simulator only — needs bank/PSP webhook, post-hackathon.)` |
| `AMOUNT_NOT_FOUND`, trailing | `Warning! No payment of {amt} rupees in the last {mins} minutes. Check your UPI app.` |
| `AMOUNT_NOT_FOUND`, day | `Warning! No payment of {amt} rupees {today|yesterday}. Check your UPI app.` |
| `AMOUNT_NOT_FOUND`, offset | `Warning! No payment of {amt} rupees in that time window. Check your UPI app.` |
| `PAYER_FOUND`, one payer | `Yes, {payer} paid {amt} rupees on {psp}, {mins} minutes ago.` |
| `PAYER_FOUND`, 2+ payers | `{n} names matched. {mins1} minutes ago {payer1}, {amt1} rupees; {mins2} minutes ago {payer2}, {amt2} rupees.` |
| `PAYER_NOT_FOUND` | `No payment from {name} in the ledger.` |
| `LAST` / empty | `Last payment: {amt} rupees from {payer} on {psp}, {mins} minutes ago.` / `No payment yet.` |
| `SUMMARY` | `Today, {count} payments, {total} rupees received.` · `Yesterday, …` · `In the last hour, …` · app: `Today on {psp}, …` · zero: `No payment yet today.` |
| `CONTROL_DONE` | UNMUTE/REPEAT `Okay.` · MUTE `BolBox muted. Say BolBox bolo to unmute.` · LANG_EN `Switched to Indian English.` · LANG_HI `Hindi mein baat karunga.` |
| `NEED_CLARIFY` | `How many rupees? Please say it again.` |
| `OUT_OF_SCOPE` | `That is not in the ledger. I can only tell you about UPI payments received.` · money-moving: `I cannot send or refund money. I can only check payments.` |
| announce | `{amt} rupees received — {psp}, {payer}.` · coalesced `{n} more payments — {total} rupees in all.` |

The word "around" is banned in every map (R4.4, R19.4), so the offset-window `en` line says
"in that time window".

## 7. Key sequences

**Payment.** `simulatorAdapter` → `machine.handlePaymentEvent` → `addEvent` (`'inserted'`) →
`ledgerDb.subscribe` fires, ledger repaints → `queue.enqueue` → `onItemStart`
(`recognizer.abort()`) → chime → `speak` → `onItemEnd` (`markAnnounced`) → `onIdle` →
`COOLDOWN_MS` → `recognizer.start()`.

**Fraud query.** mic final `"BolBox, abhi 500 rupaye aaya kya"` → `parse` (`VERIFY_AMOUNT`,
50000, 15 min) → `resolve` → `AMOUNT_NOT_FOUND` → `reply` (trailing template) → enqueue with
`chime: 'caution'` → `onResult` → banner shows → spoken → mic restarts after cooldown.

## 8. Error handling

| Failure | Handling |
|---|---|
| `speechSynthesis` missing or `onend` dropped | `speak()` resolves (immediately, or via watchdog); queue and mic keep moving |
| `recognizer.start()` throws `InvalidStateError` | prevented by `isRunning`; any throw is caught and logged to the strip |
| Mic denied / `service-not-allowed` / two `network` errors | `FALLBACK_TEXT_ONLY`, chips expanded with the note |
| IndexedDB write fails | status line in the strip; no spoken guess |
| Parse confidence < 0.7 | `NEED_CLARIFY` reply |
| Wake lock unsupported or rejected | ignored |
| Template longer than 180 chars | cut at last sentence boundary under the cap |

No error path ever produces a number.

## 9. Testing

All with Vitest, Node environment, `fake-indexeddb/auto`, `vi.useFakeTimers` and
`vi.setSystemTime`. Fakes: `FakeRecognizer`, `FakeSpeaker` (controllable promise), `FakeLedger`
where a real Dexie is not needed.

| File | Covers |
|---|---|
| `data/ledgerDb.test.ts` | duplicate rejected; `summary` excludes PENDING/FAILED (#61); 23:58 IST day bounds; `findByPayer('sures')`; seed = 18 rows, 16 today = ₹2,045, 2 yesterday, Priya newest, at a frozen 14:00 IST |
| `audio/announceQueue.test.ts` | three payments = three items in order; reply after payment; five in 6 s = two items; watchdog-only speaker still advances |
| `voice/trigger.test.ts` | #1–#11 |
| `voice/voiceStateMachine.test.ts` | untriggered transcript leaves state and restarts mic; voice MUTE reaches `MUTED` with recogniser running; `bolo` unmutes; never-firing `onend` still reaches `COOLDOWN_GUARD`; payment while `MUTED` is inserted silently; chip during announcement queues behind it |
| `nlu/normalize.test.ts` | digits, Devanagari words, commas, additive, fractions, time windows, `5 minute pehle dhai sau` → 250 |
| `nlu/hinglishParser.test.ts` | every §7 row (intent + slots in T7b; reply shape added in T9) |
| `nlu/intentResolver.test.ts` | not-found result; PENDING match keeps status; summary invariant #61; determinism #62 |
| `nlu/replyTemplates.test.ts` | ≤ 180 (#59); no PENDING/FAILED without note (#60); the three not-found variants; the period-correct summary lines |

Out-loud and browser checks live in T16.

## 10. Hand-off points between lanes

| Needed by | Needs | From | Must be ready by |
|---|---|---|---|
| T8 (Prince) | `ledgerDb` incl. `payerNames`, `logQuery` signatures | J, T1 | before T8 starts |
| T10 (Prince) | `QueueItem`, `QueueHooks`, `createAnnounceQueue`, `speak` watchdog | J, T3–T4 | before T10 starts |
| T15 (both) | Prince T10 and J T14 | — | together |

The `QueueItem` / `QueueHooks` types in §4.4 are fixed by this document. J implements them in
T4 and Prince consumes them in T10. If either side wants to change them, say so out loud first.

## 11. Deviations register

Approved by the user on 29 Nov 2026 unless marked *resolved in design*.

| # | Doc says | Build does |
|---|---|---|
| D1 | `AGENTS` §2 "install nothing else"; T0 "no other dependency" | The dependency list in §2, including `fake-indexeddb` and Tailwind v3.4 with `postcss` and `autoprefixer`. |
| D2 | `AGENTS` §10 "create exactly this" | Adds the files in §2. No new source folders. |
| D3 | not present | Screen Wake Lock in T15 (R17). |
| D4 | `ARCHITECTURE` §7 clamps fillers to 08:15 IST; yesterday offsets unpinned | Clamp to 00:01 IST; yesterday rows pinned at 11:20 / 16:45 IST; tests freeze at 14:00 IST. |
| D5 | `ARCHITECTURE` §5 spacebar / mic-tap barge-in, unread badge | Not built. `cancel()` stays for mute only. |
| D6 | `INTENTS` §5 `Aaj …` for every summary | Period-matched wording (§6). Rows #46, #47 reply shapes change accordingly. |
| D7 | T1 "export exactly the §2 functions" | §4.1 adds `markAnnounced`, `logQuery`, `getPrefs`, `setPrefs`, `payerNames`, `seedIfEmpty`, `subscribe`, `istDayBounds`. |
| D8 | `parse(raw: string)` | `parse(raw, opts?)` with optional `knownPayers`. |
| D9 | T4 interface `enqueue/isBusy/onIdle/clear` | Adds `QueueItem`, `QueueHooks`, `Speaker`, `createAnnounceQueue` (§4.4). |
| D10 | T0 type list | Adds `Lang`, `QueryLog`, `Preferences`, `moneyMoving?` on `OUT_OF_SCOPE`. |
| D11 | `ARCHITECTURE` §8 "six" test files; `AGENTS` "seven" | Eight: adds `nlu/intentResolver.test.ts`. |
| D12 | `AGENTS` §12: "speak a query while an announcement is playing" | The mic is off during announcements by design; run this check with a chip or the text box. |
| D13 | `INTENTS` §3c word table | Adds spelling variants (R3.5). Number-word coverage stays the listed subset; digits are what Chrome mostly returns. |
| D14 | `ARCHITECTURE` §5 mute cancels speech; #49 expects a spoken reply | Speak the confirmation, then mute. Unmute is decided by the `UNMUTE` intent, not a keyword scan. *resolved in design* |
| D15 | payment arriving in `MUTED` / `COOLDOWN_GUARD` / `FALLBACK_TEXT_ONLY` undefined | §5 table. *resolved in design* |
| D16 | `isSupported()` false in Brave | The constructor exists in Brave; detection is `'brave' in navigator` plus the `network` error fallback (R11). *resolved in design* |
| D17 | README "Nothing is uploaded anywhere" | Replaced (R20) in T17. |
| D18 | no template for a multi-payer `PAYER_FOUND` | §6. *resolved in design* |
| D19 | `docs/` read-only | Unchanged. All fixes live here, not in `docs/`. |
| D20 | `AGENTS` §10: one append-only `src/dev/Harness.tsx` that every task edits | `Harness.tsx` only renders `HarnessData.tsx`, `HarnessAudio.tsx`, `HarnessNlu.tsx`, `HarnessUi.tsx` and `HarnessVoice.tsx` (all in `src/dev/`, no new folder). Each task appends its section to its area's file, so the two lanes never edit the same harness file. Approved by the user on 30 Nov 2026. |
| D21 | `AGENTS` §2 deploy target: Vercel static build | wrangler.jsonc added for Cloudflare Workers deploy (static assets from dist, previews block); deploy target is Cloudflare, not Vercel. |

## 12. Risks

| Risk | Mitigation |
|---|---|
| "BolBox" is an invented word and ASR may not hear it | Mic smoke section in the harness at T10; trigger list already includes the common drifts. Add variants to `TRIGGERS` and `AGENTS` §6 together if a real one shows up. |
| Romanised Hinglish spoken by a `hi-IN` voice may sound odd | Listen in the T3 harness at hour 1–2; rate adjustable via `setRate`. |
| T6 (150 min) and T10 (75 min) overrun | Checkpoints in `tasks.md`. |
| Echo over Bluetooth | `COOLDOWN_MS` to 500 (one constant). |
| Chrome Android continuous mode quirks | Phone check at T17 on the HTTPS link; fall back to chips if it misbehaves. |
