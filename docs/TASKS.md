# BolBox — build tasks

21 tasks (T7 and T11 are each split in two), about 19.75 hours of work across two people.
It does **not** split evenly down the middle: **Prince 11.5 h, J 10.75 h**, which is
540 min + 495 min in the two lanes plus 150 min of joint work (T15, T16, T18) that both
people attend.

Each task is one prompt to paste into the AI coding tool. Do them in order within your own
lane. Run the "done when" check before moving on — do not stack two unverified tasks.

**Before the first prompt of a session, paste this:**

> Read AGENTS.md, docs/ARCHITECTURE.md and docs/INTENTS.md in this repo first. Follow
> AGENTS.md exactly; if my prompt conflicts with it, tell me instead of building it.

## Lanes and file ownership

Nobody edits a file in the other person's lane. This is the whole merge-conflict plan.

| | Prince | J |
|---|---|---|
| Owns | `src/types.ts`, `src/main.tsx`, `src/voice/**`, `src/nlu/**`, config files | `src/data/**`, `src/adapters/**`, `src/audio/**`, `src/components/**`, `README.md`, `.env.example` |
| Shared | `src/App.tsx` — stubbed in T0, filled only in T15, by both together. `src/dev/Harness.tsx` — append-only, each task adds its own section and nobody edits another section. | |

`src/audio/**` is **J's**, with T3 and T4. The audio chain has no dependency on the
`nlu` chain, and Prince's chain (T5 → T6 → T7a → T7b → T8 → T9 → T10) is strictly serial,
so putting the audio tasks in the idle lane is what gets the day down to 11.5 h / 10.75 h.

`src/types.ts` is written in T0 and then **frozen**. If it has to change, say so out loud
before changing it; both lanes import from it.

## Order and parallelism

```
T0  Prince   scaffold + types            <- blocks everything, do it first
     |
     +-- Prince lane:  T5 -> T6 -> T7a -> T7b -> T8 -> T9 -> T10
     |                                           ^           ^
     |                                       needs T1    needs T4
     |                                           |           |
     +-- J lane:       T1 -> T3 -> T4 -> T2 -> T11a -> T11b -> T12 -> T13 -> T14 -> T17
                        |     |
                        +-----+--> T1 first, then the audio pair: Prince is blocked
                                   at T8 until T1 lands, and at T10 until T4 lands
T15 both   wire App.tsx            <- needs T10 and T14 done
T16 both   full verification pass
T18 both   demo rehearsal + recording
```

**J: do T1 before anything else, then T3 and T4, then T2.** Both of Prince's cross-lane
dependencies (T1 for T8, T4 for T10) are then finished inside J's first three hours, while
Prince is still on T5/T6.

| Task | Who | Time | Needs |
|---|---|---|---|
| T0 Scaffold and types | Prince | 45m | — |
| T1 Ledger DB | J | 60m | T0 |
| T3 Chimes and TTS | J | 60m | T0 |
| T4 Announce queue | J | 60m | T3 |
| T2 Adapter + simulator drawer | J | 45m | T1 |
| T5 Trigger word | Prince | 45m | T0 |
| T6 Normaliser | Prince | 150m | T0 |
| T7a Parser — intent rules | Prince | 60m | T5, T6 |
| T7b Parser — the §7 table | Prince | 60m | T7a |
| T8 Intent resolver | Prince | 60m | T1, T7b |
| T9 Reply templates | Prince | 45m | T8 |
| T10 Recognition + state machine | Prince | 75m | T4, T9 |
| T11a Counter mirror shell | J | 45m | T1 |
| T11b Ledger row + state pill | J | 45m | T11a |
| T12 Alert banner | J | 45m | T11b |
| T13 Fake screenshot modal | J | 60m | T11a |
| T14 Quick-Speak | J | 45m | T11a |
| T15 Wire it together | both | 45m | T10, T14 |
| T16 Verification pass | both | 60m | T15 |
| T17 README + deploy | J | 30m | T16 |
| T18 Demo rehearsal | both | 45m | T17 |

Lane totals: **Prince 540 min (9 h)** = T0, T5, T6, T7a, T7b, T8, T9, T10.
**J 495 min (8.25 h)** = T1, T3, T4, T2, T11a, T11b, T12, T13, T14, T17.
Joint 150 min (2.5 h) = T15, T16, T18, counted once in the 19.75 h total and attended by
both. So **Prince 11.5 h, J 10.75 h, 1,185 min of work in total.**

---

## T0 — Scaffold and the shared types (Prince, 45m)

> Create a Vite + React 19 + TypeScript project in this folder, with Tailwind CSS, Dexie
> and Vitest installed. Do not add any other dependency.
>
> Then write `src/types.ts` with exactly the types in `docs/ARCHITECTURE.md` §3:
> `PspApp`, `TxnStatus`, `SourceTrust`, `PaymentEvent`. Also add the union types the docs
> name: `Intent` (`VERIFY_AMOUNT | VERIFY_PAYER | REPLAY_LAST | GET_SUMMARY |
> SYSTEM_CONTROL | IGNORED_NO_TRIGGER | OUT_OF_SCOPE`), `VoiceState` (the 8 states in
> §5), `ControlAction`, `TimeWindow` (`{ fromMs: number; toMs: number }`), `Period`, and
> the `ResolvedResult` union from §2.
>
> Add `export const COOLDOWN_MS = 350;` and `export const MAX_REPLY_CHARS = 180;` to
> `src/types.ts`.
>
> Write a placeholder `src/App.tsx` that renders the text "BolBox" and nothing else, and
> `src/main.tsx` that mounts it. Create the empty folders `src/audio`, `src/voice`,
> `src/nlu`, `src/data`, `src/adapters`, `src/components` each with a `.gitkeep`.
>
> Also create `src/dev/Harness.tsx`: a component rendering the heading "BolBox dev harness"
> and nothing else yet, plus a comment saying each task appends its own section and nobody
> edits another task's section. In `src/main.tsx`, mount `Harness` instead of `App` when
> `new URLSearchParams(location.search).has('dev')`. This is how a task gets a browser
> check before `App.tsx` exists in T15.
>
> No `.env` file. Nothing may read `import.meta.env`.

**Done when:** `npm install && npm run dev` serves a page showing "BolBox" with a clean
console, and `npx vitest run` exits cleanly with no tests found.

---

## T1 — Ledger DB and seed (J, 60m) — do this first, Prince is blocked at T8 until it lands

> Write `src/data/ledgerDb.ts`: a Dexie database named `bolbox` with three stores —
> `transactions` (primary key `event_id`, indexes on `timestamp_ist`, `amount_paise`,
> `psp_app`, `status`), `query_logs`, `preferences`. Fields exactly as in
> `docs/ARCHITECTURE.md` §3. Import types from `src/types.ts`; do not redeclare them.
>
> Export exactly the functions listed in `docs/ARCHITECTURE.md` §2 under `ledgerDb.ts`.
> Rules:
> - `addEvent` returns `'duplicate'` and writes nothing if `event_id` already exists.
> - `summary` counts only rows with `status === 'RECEIVED'`.
> - `summary` adds `amount_paise` as integers. No floats anywhere.
> - Day boundaries use a fixed +05:30 offset, not the browser timezone. Put that in one
>   helper, `istDayBounds(nowMs)`.
> - `findByPayer` implements the 4-step loose match in `docs/ARCHITECTURE.md` §4. No new
>   dependency — write the Levenshtein function inline.
>
> Then write `src/data/seedKirana.ts` producing the rows in `docs/ARCHITECTURE.md` §7,
> timestamped relative to `Date.now()`. Use the **exact** amounts, payers, apps, offsets
> and UTRs pinned in the two tables there — including the ten filler rows, which are all
> older than 35 minutes and clamped to 08:15 IST if an offset would fall before it. The
> `docs/INTENTS.md` §7 tests assert against those values, so an invented filler row breaks
> them. Important: **no PENDING or FAILED row in the seed, and no ₹500 row anywhere.** Give
> every row a masked VPA.
>
> Add `src/data/ledgerDb.test.ts` covering: duplicate `event_id` rejected; `summary`
> excludes a PENDING row; `summary` at a mocked clock of 23:58 IST still returns today's
> rows; `findByPayer('sures')` matches "Suresh Kumar"; and the seed produces 18 rows —
> 16 today totalling ₹2,045, 2 yesterday — with Priya Nair's ₹120 row the newest.

**Done when:** `npx vitest run` passes those five tests.

---

## T2 — Payment adapter and simulator drawer (J, 45m)

> Write `src/adapters/PaymentEventAdapter.ts` with the interface in
> `docs/ARCHITECTURE.md` §2, and `src/adapters/simulatorAdapter.ts` implementing it. The
> simulator exposes one method per scenario in `docs/ARCHITECTURE.md` §6 and emits events
> with `source_trust: 'SIMULATED'` and a fresh uuid `event_id`.
>
> Scenario 3 (fake screenshot) must **not** emit an event at all — it only raises a flag
> the UI reads to open the modal. Nothing is written to the ledger.
>
> Scenario 4 (pending) emits one ₹450 PENDING row. Anywhere it is offered in the UI, print
> the exact line: "Simulator only — needs bank/PSP webhook, post-hackathon."
>
> Then write `src/components/SimulatorDrawer.tsx`: a collapsible drawer, one big button per
> scenario, plus a custom form (amount in rupees, payer name, app dropdown with the four
> apps, status dropdown) and a "Reset Demo Shift" button. Tailwind only. Buttons are large
> enough to hit on a phone.
>
> Then add a section to `src/dev/Harness.tsx` that renders `SimulatorDrawer` wired to the
> real `simulatorAdapter` and `ledgerDb`, so this task can be checked at `?dev=1` without
> `App.tsx`.

**Done when:** at `?dev=1`, clicking "Standard credit" in the drawer adds a ₹180 GPay row
to IndexedDB (check in DevTools → Application → IndexedDB), clicking it twice adds one row
per click with distinct ids, and clicking "Fake screenshot" adds nothing.

---

## T3 — Chimes and the TTS engine (J, 60m)

> Write `src/audio/chime.ts` exporting `playConfirmChime()` and `playCautionChime()`, both
> built from Web Audio oscillators. No audio files, no fetch. Confirm is a short two-note
> rise, caution is one low tone. Both resolve when the tone has finished. Share one lazily
> created `AudioContext` and export `unlockAudio()` that resumes it (needed because
> browsers block audio until a user gesture).
>
> Write `src/audio/ttsEngine.ts`:
> - `loadVoices()` — wraps `speechSynthesis.getVoices()` in a promise that also listens for
>   `voiceschanged`, with a 1500 ms fallback timeout. Chrome returns `[]` on the first call.
> - picks any `hi-IN` voice, preferring one with `localService: true` if it is there, then
>   any `en-IN`, then the first available. **Do not require a local voice** — on desktop
>   Chrome the Hindi voice is normally Google's network voice, and a local-only filter ends
>   up reading Hinglish in a US English voice.
> - `speak(text, lang)` — truncates to `MAX_REPLY_CHARS` at the last sentence boundary
>   under the cap, speaks, resolves on `onend`, and rejects on `onerror`.
> - **A watchdog on `speak()`**: race the `onend` promise against a timeout of
>   `2000 + 90 * text.length` ms. On timeout, call `speechSynthesis.cancel()` and resolve
>   normally. Chrome drops `onend` (backgrounded tab, a `cancel()` landing mid-utterance, a
>   network voice that fails to load), and without this one miss freezes the audio queue
>   and the mic for the rest of the demo.
> - `cancel()`, `setRate(rate)`.
> - Never throws if `speechSynthesis` is missing; resolve immediately instead.
>
> Add a section to `src/dev/Harness.tsx` with buttons for both chimes, a Hindi line, a
> 400-character line, and one that speaks with `onend` suppressed so the watchdog path can
> be seen. Do **not** put a temporary button in `App.tsx` — that file is reserved for T15.

**Done when:** at `?dev=1` in Chrome both chimes play, a Hindi line speaks, a 400-character
string is spoken (not silently dropped) because it was cut to 180, and the suppressed-`onend`
button still resolves within its watchdog window.

---

## T4 — The announce queue (J, 60m)

> Write `src/audio/announceQueue.ts`. One FIFO queue with two priorities, `'payment'` and
> `'reply'`, behaving exactly as `docs/ARCHITECTURE.md` §2 describes:
> - nothing plays while something else is playing;
> - a payment queued during a reply waits for the reply to finish, then plays next;
> - a reply never starts while a payment is announcing;
> - more than three payments inside 6 seconds (so four or more): speak the first, then one
>   coalesced line from the announcement templates in `docs/INTENTS.md` §5. Exactly three
>   payments are **below** the threshold and are announced as three separate lines — that
>   is the 3-payment rush the demo depends on.
>
> The queue calls `chime.ts` then `ttsEngine.speak()`. It exposes `enqueue(item)`,
> `isBusy()`, `onIdle(cb)` and `clear()`. It must not know anything about the ledger or the
> parser.
>
> Add `src/audio/announceQueue.test.ts` with a fake speaker (a function returning a promise
> you control) asserting: three enqueued payments play in arrival order as three separate
> items; a reply enqueued during a payment plays after it; five payments in 6 seconds
> produce two spoken items; and a speaker whose promise only resolves via the watchdog still
> advances the queue.

**Done when:** those four tests pass. The 3-payment rush spoken out loud in a browser is
T16 step 3, not this task — it needs J's T2 drawer and the T15 wiring.

---

## T5 — The trigger word (Prince, 45m)

> Write `src/voice/trigger.ts` exporting `TRIGGERS` and
> `stripTrigger(raw: string): string | null`, exactly as `docs/INTENTS.md` §2 specifies.
> Plain string work only — no regex engine tricks needed and definitely no wake-word
> library.
>
> Add `src/voice/trigger.test.ts` covering every row in `docs/INTENTS.md` §7 tables
> "Trigger-word negatives" (#1–#6) and "Trigger-word positives" (#7–#11): the six negatives
> return `null`, and the five positives return the sentence with the trigger removed.

**Done when:** all 11 tests pass. Especially #5 — a trigger word in the middle of the
sentence must still return `null`.

---

## T6 — The normaliser (Prince, 150m)

This is the longest task. Build it in the four sub-steps below, running the tests after
each. Do not try to get it all in one prompt.

> **T6a.** Write `src/nlu/normalize.ts` with the Devanagari digit map (`०-९` → `0-9`), the
> Devanagari **keyword** map from `docs/INTENTS.md` §3b-pre (number words, `अभी`, `आज`,
> `कल`, `रुपये` → their Latin forms, word-boundary replacement, unknown words left alone)
> and Indian comma stripping (`1,250` → `1250`). Export the `NormalizeResult` type and
> `normalize(text)` returning `{ text, numbers, timeWindow: null }` for now. Add
> `src/nlu/normalize.test.ts` with cases `"१८०"` → 180, `"1,250"` → 1250,
> `"साठ रुपये"` → text contains `saath rupaye`, and `"अभी"` → text contains `abhi`.

> **T6b.** Add the Hindi/Hinglish number word table for 1–100 from `docs/INTENTS.md` §3c,
> plus `sau` and `hazaar` as multipliers of a preceding unit, **plus the additive rule**: a
> 1–99 number word or digit following a resolved `sau`/`hazaar` is added to it, producing
> one number and not two. Implement the `saath` vs `sau` disambiguation rule stated there.
> Add tests: `ek sau assi` → 180 (and exactly one number in `numbers`), `do sau pachaas` →
> 250, `do sau` → 200, `saath` → 60, `साठ रुपये` → 60, `एक सौ अस्सी` → 180,
> `do hazaar` → 2000.

> **T6c.** Add the fraction words from `docs/INTENTS.md` §3d with the spelling variants.
> Add tests for every row of that table: `sava sau` 125, `dedh sau` 150, `dhai sau` 250,
> `saadhe teen sau` 350, `paune do sau` 175, `paune hazaar` 750, `dhai hazaar` 2500.

> **T6d.** Add time-phrase extraction from `docs/INTENTS.md` §3e. Each matched phrase sets
> `timeWindow` and is **deleted from the text before any amount is extracted**. Windows are
> computed in Asia/Kolkata from a fixed +05:30 offset. Add tests: `5 minute pehle dhai sau`
> gives amount 250 and a window around now−5m; `abhi 180` gives 180 and a **15-minute**
> window (the same 15 minutes the fraud reply speaks — do not use 10);
> `do ghante pehle 180` gives 180 and a window around now−2h; `अभी 180` does the same as
> `abhi 180`; `aaj` and `kal` give the right IST day bounds including at a mocked
> 23:58 IST.

**Done when:** every normaliser test passes, and the amount from
`"5 minute pehle dhai sau bheja tha"` is 250 and not 5. That one case is the whole point of
this task.

---

## T7a — The parser, intent rules (Prince, 60m)

> Write `src/nlu/hinglishParser.ts` exporting the `ParseResult` type and
> `parse(raw: string): ParseResult`. `parse()` owns the trigger gate: it calls
> `stripTrigger` first (returning intent `IGNORED_NO_TRIGGER` on `null`), then `normalize`,
> and keeps the `NormalizeResult` on `ParseResult`. No other module checks the trigger word.
>
> Then apply the intent rules from `docs/INTENTS.md` §4 **in the stated order** — first
> match wins — including the three rules that are easy to miss:
> - a money-moving ask (`refund`, `wapas bhej`, `transfer`, `bhej do`, …) is matched
>   **before everything else** and is always `OUT_OF_SCOPE`, even when it carries an amount;
> - `SYSTEM_CONTROL.REPEAT` does **not** fire when the sentence carries a payment or
>   last-payment word (`payment`, `aaya`, `credit`, `paisa`, `aakhiri`, `pichla`, `last`) —
>   those sentences are `REPLAY_LAST`;
> - names are found **positionally** (the token before `ne`/`ka`/`ki`/`ko`/`se`, skipping
>   numbers and the function-word list in §4) or from `KNOWN_PAYERS`, never from
>   capitalisation, which the pipeline has already lowercased;
> - a transcript that passes the gate but yields no amount, no name and no keyword is
>   `VERIFY_AMOUNT` with `confidence: 0.4`, the last rule in §4.
>
> Implement the confidence rule from §4 and return `NEED_CLARIFY` handling to the caller by
> reporting `confidence < 0.7`. Keyword lists and regex only.
>
> Add `src/nlu/hinglishParser.test.ts` with about ten rules-level cases of your own, one per
> bullet above.

**Done when:** those cases pass, and `parse('abhi 180 aaya kya')` with no trigger word
returns `IGNORED_NO_TRIGGER`.

---

## T7b — The parser, the §7 table (Prince, 60m)

> Extend `src/nlu/hinglishParser.test.ts` with **every row** of the table in
> `docs/INTENTS.md` §7. Assert the **intent and the slots only** — the reply templates do
> not exist until T9, which adds the reply-shape assertions for rows #7–#48. Put the
> ledger-dependent rows against a fixed fixture, not against the live seed.
>
> Fix the parser where a row fails. Do not edit the table to match the parser.

**Done when:** every row of the §7 table passes on intent and slots. Pay attention to #36
(an amount plus "kis naam se" is `VERIFY_AMOUNT` with `focus: 'payer'`, not
`VERIFY_PAYER`), #41 (`aakhiri wala phir se bolo` is `REPLAY_LAST`, not
`SYSTEM_CONTROL.REPEAT`), #55/#56 (a refund or transfer request is `OUT_OF_SCOPE`, never an
action) and #58 (`kya` alone is the 0.4-confidence fallback).

---

## T8 — The intent resolver (Prince, 60m)

> Write `src/nlu/intentResolver.ts` exporting
> `resolve(parsed: ParseResult, now: number): Promise<ResolvedResult>`. It is the only
> place that turns a parsed query into a `ledgerDb` call. Return the `ResolvedResult` union
> from `docs/ARCHITECTURE.md` §2.
>
> Enforce, in code:
> - totals come from `amount_paise` integers and exclude `PENDING` and `FAILED`;
> - `AMOUNT_NOT_FOUND` is a normal successful result, not an error — it carries the amount
>   and the window so the reply can state them;
> - a matching `PENDING` or `FAILED` row is returned with its stored status untouched;
> - more than one match returns the rows sorted newest first;
> - no branch anywhere may invent, estimate or round a number.
>
> Write every resolved query to the `query_logs` store with `turnaround_ms`.
>
> Add tests: an amount with no match returns `AMOUNT_NOT_FOUND`; a PENDING match returns
> the row with `status: 'PENDING'`; a summary over a fixture with one PENDING and one
> FAILED row equals the same fixture without them (invariant #61 in `docs/INTENTS.md`);
> the same query twice returns identical `event_id`s (invariant #62).

**Done when:** those tests pass.

---

## T9 — Reply templates (Prince, 45m)

> Write `src/nlu/replyTemplates.ts` exporting
> `reply(result: ResolvedResult, lang: 'hi' | 'en'): string`. Use exactly the templates in
> `docs/INTENTS.md` §5, both language maps, including the announcement templates.
>
> Rules to enforce in code, not just by eye:
> - `{amt}` and `{total}` render from `amount_paise / 100`;
> - `{mins}` is floored whole minutes, minimum 1;
> - the `UTR {utr4}` clause is dropped when `utr` is null;
> - any `PENDING`/`FAILED` wording carries the simulator note, **including the `FAILED`
>   template** — a judge can inject a FAILED row through the custom form in T2;
> - `CONTROL_DONE` has a string for all five actions, `LANG_HI` included;
> - the `AMOUNT_NOT_FOUND` wording is **picked from the window**, never hard-coded: the
>   `Pichle {mins} minute mein` form only when `window.toMs` is now and the span is ≤ 60
>   minutes, the `{day}` form for `aaj`/`kal`, and the `us waqt ke aas paas` form for an
>   offset window. Saying "pichle 120 minute" for a `do ghante pehle` question would state
>   something false about the ledger;
> - the returned string is never longer than `MAX_REPLY_CHARS`.
>
> Add `src/nlu/replyTemplates.test.ts` asserting: every template rendered with realistic
> values is ≤ 180 characters (invariant #59); no rendered string contains "PENDING" or
> "FAILED" without the simulator note (invariant #60); the trailing-window not-found reply
> reads exactly
> `Savdhaan! Pichle 15 minute mein 500 rupaye ka koi payment nahi aaya. Apna UPI app check karein.`;
> and the three `AMOUNT_NOT_FOUND` variants are each chosen for the right window.
>
> Then extend `src/nlu/hinglishParser.test.ts` with the **reply-shape** assertions for rows
> #7–#48 of `docs/INTENTS.md` §7, which T7b deliberately left out.

**Done when:** those tests pass, and the §7 table is now asserted on reply shape as well as
intent and slots.

---

## T10 — Recognition and the state machine (Prince, 75m)

> Write `src/voice/recognition.ts` as described in `docs/ARCHITECTURE.md` §2: constructor
> lookup across `SpeechRecognition` and `webkitSpeechRecognition`, `isSupported()`,
> settable `lang` (`hi-IN` default), **`continuous: true`** and `interimResults: true`,
> callbacks for interim and final results, `start()`, `abort()`, backoff on `no-speech`,
> and giving up on repeated `network` errors.
>
> Two things Chrome forces here, both mandatory:
> - `continuous` defaults to `false`, which ends the session after the first final result.
>   Without `continuous: true` plus the restart transition below, the mic dies after one
>   sentence and the demo needs a reload.
> - `start()` on a live instance throws `InvalidStateError`, so guard every start with a
>   single `isRunning` flag.
>
> Then write `src/voice/voiceStateMachine.ts` implementing the table in
> `docs/ARCHITECTURE.md` §5 exactly. It owns the mic and drives `announceQueue`. Expose
> `start()` (the "Start Counter Shift" action), `handleTranscript(text)` — which the mic,
> the chips and the text box all call — `handlePaymentEvent(e)`, `getState()` and
> `onStateChange(cb)`.
>
> Three transitions that are easy to leave out:
> - `IDLE_LISTENING` + `onend` / `no-speech` → restart recognition immediately. This is the
>   path that brings the mic back after a transcript dropped for having no trigger word,
>   which at a shop counter is the normal case.
> - **Mute suppresses output only.** In `MUTED` recognition keeps running (and keeps
>   restarting), so "BolBox, bolo" can unmute by voice — US-08 and test #50 are unreachable
>   otherwise.
> - `COOLDOWN_GUARD` restarts the mic while muted too; only an unsupported recogniser
>   leaves the mic off.
>
> The invariant to get right: the mic is off whenever anything is playing, plus
> `COOLDOWN_MS` after. Call `recognition.abort()` before every chime and utterance.
>
> Add `src/voice/voiceStateMachine.test.ts` with a fake recogniser and a fake speaker
> asserting: a transcript with no trigger word leaves the state at `IDLE_LISTENING` and
> restarts the recogniser; a voice mute command reaches `MUTED` with the recogniser still
> running; `BolBox, bolo` from `MUTED` returns to `IDLE_LISTENING`; and a speaker whose
> `onend` never fires still reaches `COOLDOWN_GUARD` through the T3 watchdog.

**Done when:** those four tests pass. The out-loud checks — 10 consecutive payments at 80%
volume with zero self-triggered queries, and a sentence without "BolBox" producing no reply
— are **T16 step 3 and step 4**, because they need J's simulator and the T15 wiring.

---

## T11a — The counter mirror shell (J, 45m)

> Write `src/components/CounterMirror.tsx`, matching `docs/ARCHITECTURE.md` §2 "Components"
> and PRD story US-10.
>
> Layout: top strip (today's total and count, the four app chips, language toggle, mute
> toggle), middle (a slot for the state pill and the live transcript line), bottom (a slot
> for the ledger). Render the two slots with simple placeholders for now; T11b fills them.
>
> Constraints: no chat bubbles. Readable at arm's length — rupee numerals at least 24px,
> contrast at least 4.5:1. Works at 360px wide and at 1280px (on desktop put the ledger
> left and leave room for the simulator drawer right). Take all data from `ledgerDb`; hold
> no payment state in component state.
>
> Add a `src/dev/Harness.tsx` section that renders `CounterMirror` against the seeded
> ledger.

**Done when:** at `?dev=1` and 360px wide every element is reachable without horizontal
scrolling, the top strip reads today's count 16 and total ₹2,045 from the seed, and nothing
in the UI looks like a chat.

---

## T11b — Ledger row and state pill (J, 45m)

> Write `src/components/LedgerList.tsx` and `src/components/StatePill.tsx` and mount them in
> the two `CounterMirror` slots.
>
> Ledger row: amount in large bold tabular numerals, app badge, status badge, relative time
> ("2 minute pehle"), last 4 of the UTR, newest first. A row returned by the last query
> pulses for about 2 seconds. A `PENDING` or `FAILED` row shows the line "Simulator only —
> needs bank/PSP webhook, post-hackathon."
>
> State pill: the current state in plain words (Listening / Announcing / Thinking /
> Speaking / Cooldown / Muted), plus the live transcript line, with `aria-live="polite"`.

**Done when:** at `?dev=1` the ledger shows the 18 seeded rows (16 today, 2 yesterday) with
Suresh Kumar's row reading `0411` as its UTR last 4, and the state pill reads a state passed
in as a prop.

---

## T12 — The alert banner (J, 45m)

> Write `src/components/AlertBanner.tsx`: a full-width high-contrast red banner reading
> **NOT RECEIVED — DO NOT RELEASE GOODS** with the amount and the window under it. Shown
> when the last result was `AMOUNT_NOT_FOUND`. An amber variant for a `PENDING` match,
> carrying the simulator note. `aria-live="assertive"`. Auto-dismiss after 8 seconds or on
> the next query. Mount it in `CounterMirror`, driven by a prop — the resolver that produces
> a real `AMOUNT_NOT_FOUND` is in the other lane and is wired in T15.
>
> Add a `src/dev/Harness.tsx` section with two buttons that feed it a hand-built
> `AMOUNT_NOT_FOUND` result and a hand-built `PENDING` result.

**Done when:** at `?dev=1` the hand-built `AMOUNT_NOT_FOUND` shows the red banner with the
amount and window under it, the `PENDING` one shows the amber variant with the simulator
note, and both clear after 8 seconds or on the next click. The live ₹500 voice query is
T16 step 5.

---

## T13 — The fake-screenshot modal (J, 60m)

> Write `src/components/FakeScreenshotModal.tsx`: a full-screen overlay that looks like a
> customer's UPI app showing "₹500 Paid Successfully", with a green tick, a fake timestamp
> and a fake transaction id. Make it look convincingly like a payment app's success screen,
> because that is the point of the demo — but put a small muted tag reading "demo spoof
> screen" in a corner so nobody mistakes it for part of BolBox.
>
> It writes nothing to IndexedDB. It is opened by simulator scenario 3 and closed by a tap
> anywhere. While it is open, the voice pipeline keeps working, so the merchant can ask
> about the ₹500 with the fake screen still up — so do not trap focus and do not block
> pointer events outside the overlay's own close handler.
>
> Add a `src/dev/Harness.tsx` section with a button that opens it.

**Done when:** at `?dev=1` it opens over the counter mirror, closes on a tap, carries the
"demo spoof screen" tag, and IndexedDB has the same row count before and after (no ₹500 row
appears). The spoken ₹500 query over the open modal is T16 step 5.

---

## T14 — Quick-Speak chips and text box (J, 45m)

> Write `src/components/QuickSpeak.tsx`: a collapsible strip with six chips and one text
> input. Both call the `handleTranscript(text)` prop — the same one the mic calls. Do not
> add a second code path.
>
> The six chip labels, verbatim (each includes the trigger word on purpose):
> 1. `BolBox, abhi 180 aaya kya?`
> 2. `BolBox, abhi 500 rupaye aaya kya?`
> 3. `BolBox, 5 minute pehle dhai sau bheja tha`
> 4. `BolBox, last payment dobara bolo`
> 5. `BolBox, aaj subah se total kitna hua?`
> 6. `BolBox, sirf PhonePe ka total batao`
>
> When `recognition.isSupported()` is false, expand this strip by default and show a small
> non-blocking note: "Mic needs Chrome. Brave and Firefox block speech recognition — use
> these instead." No modal, no blocked screen.
>
> Add a `src/dev/Harness.tsx` section that renders it with a spy `handleTranscript` prop
> that prints what it received.

**Done when:** at `?dev=1` each of the six chips and the text box call `handleTranscript`
with the exact label text, trigger word included, and opening `?dev=1` in Brave shows the
note with no uncaught console error. Chips producing the right **spoken** reply is T16
step 8 — the parser and templates are in the other lane.

---

## T15 — Wire it together (both, 45m)

Do this one sitting together, on one machine. It is the only task that touches `App.tsx`.

> Fill in `src/App.tsx`: boot in `BOOT_LOCKED` with a single large "Start Counter Shift"
> button. On click, call `unlockAudio()`, `loadVoices()`, **speak a one-word warm-up
> utterance at near-zero volume right there inside the click handler** (Chrome on Android
> needs the first `speechSynthesis.speak()` to happen in a user gesture, and T17 ends with a
> phone check in Chrome), seed the ledger if empty, start
> the `simulatorAdapter`, and start the `voiceStateMachine`. Render `CounterMirror`,
> `SimulatorDrawer`, `QuickSpeak`, `AlertBanner` and `FakeScreenshotModal`.
>
> Route the state machine's transcript handler to the mic, the chips and the text input.
> Route `simulatorAdapter` events into `voiceStateMachine.handlePaymentEvent`. Route
> resolved results into the banner and the ledger highlight.
>
> Add nothing new here — this task only connects what already exists.

**Done when:** from a hard refresh: click Start, hear the 3-payment rush announce in order,
ask a chip query and hear the right reply, and trigger the fake screenshot and get the red
banner. All in one unbroken run.

---

## T16 — Verification pass (both, 60m)

Run these once, in order, and write down what fails. Do not loop — fix what broke, then run
the failing item again only.

Several tasks deliberately left their browser check here, because they could not run it in
their own lane: T4 (the rush out loud), T10 (the echo and trigger tests), T12 and T13 (the
live ₹500 query), T14 (chips producing spoken replies).

1. `npx vitest run` — every test from T1, T3, T4, T5, T6, T7a, T7b, T8, T9, T10 passes.
2. Clean clone check: clone into a fresh folder with no `.env`, run
   `npm install && npm run dev`, confirm it boots in under 30 seconds with a clean console.
3. Echo test in Chrome at 80% volume: 10 consecutive payments, zero self-triggered queries.
   Then the 3-payment rush: all three announce as three separate lines, in arrival order
   (T4's and T10's out-loud check). If any echo is heard, raise `COOLDOWN_MS` to 500.
4. Trigger-word test out loud: say three counter-style sentences without "BolBox" and
   confirm nothing happens — **then say one with it and confirm it still answers**, which
   is also the check that the mic restarted after the ignored sentences.
5. Fraud test: fake-screenshot scenario, ask about ₹500, confirm the caution tone, the red
   banner and the spoken warning (T12's and T13's out-loud check).
6. Hinglish test out loud: "BolBox, 6 minute pehle dhai sau aaya tha kya?" → amount 250.
7. Totals test: ask for today's total, add a PENDING row from the simulator, ask again, and
   confirm the total did not change.
8. Mic-less test: switch the mic off, run all six chips and confirm each one speaks the
   right reply (T14's out-loud check). Then "BolBox, chup ho jao" followed by
   "BolBox, bolo" — the second one must unmute by voice, which only works if the mic stayed
   alive while muted.
9. Brave test: open the app in Brave, confirm it boots clean and the chips work.
10. Grep for honesty: search the whole repo for `FAILED` and `PENDING` and confirm every
    user-facing occurrence carries the simulator note.

---

## T17 — README and deploy (J, 30m)

> Fill in the "Built with Wispr Flow" section of `README.md` with what the two of you
> actually did — which prompts were dictated, roughly what share of the code came from
> dictated prompts, and anything Wispr Flow got wrong with Hinglish terms. Keep it honest
> and short.
>
> Confirm the quickstart in `README.md` matches the real commands. Confirm `.env.example`
> still says no keys are needed.
>
> Then deploy to Vercel as a static Vite build and put the HTTPS link in the README, under
> the "use Chrome" note. Check the live link in Chrome on a phone once.

**Done when:** the live HTTPS link loads on a phone in Chrome, the mic prompt appears, and
one chip query speaks aloud.

---

## T18 — Demo rehearsal and recording (both, 45m)

> Run the three-minute script in `docs/PRD.md` §5 end to end twice before recording. Time
> it. Record in Chrome at 1080p capturing both system audio and the mic.
>
> Keep hands visibly off the keyboard during the voice segment. Lead with the
> fake-screenshot catch, as the script does. Do not say any market figure from
> `docs/PRD.md` §7 unless it has been verified first.

**Done when:** the recording is under 3:00, the fraud catch is audible and visible, and no
unverified number is spoken.

---

## If you run out of time

Cut in this order. The first four items must survive — they are the demo.

**Keep no matter what:** payment announcements with the queue (T3, T4), the trigger word
(T5), `VERIFY_AMOUNT` including the not-found fraud path (T6, T7a, T7b, T8, T9), the ledger
mirror with the red banner (T11a, T11b, T12).

Cut, in this order. Items 2–4 are the three sub-bullets marked **P1** in `docs/PRD.md` §3,
so cutting one is not cutting a P0 story:
1. Simulator scenario 4, the pending/failed row — it is optional and it is the one that
   needs the most explaining.
2. `GET_SUMMARY` per-app filtering (keep the plain today total) — PRD US-07, P1.
3. `SYSTEM_CONTROL` language switching (keep mute, unmute and repeat) — PRD US-08, P1.
4. `VERIFY_PAYER` loose name matching (keep exact-token matching only) — PRD US-05, P1.
5. The `query_logs` store and the telemetry line.
6. The custom payment form in the drawer (keep the fixed scenarios).
