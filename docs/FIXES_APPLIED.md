# What was changed after the review

One line per finding in `docs/REVIEW.md`. `REVIEW.md` itself was not edited, and no app
code was written — these are all document edits.

## BLOCKING

- **B1 — APPLIED.** `docs/TASKS.md` T6d: the `abhi 180` test now asks for a **15**-minute
  window, not 10, with a note that this is the same 15 minutes the fraud reply speaks.
- **B2 — APPLIED.** `docs/INTENTS.md` §3c gained the additive rule: a 1–99 number word
  after a resolved `sau`/`hazaar` is added to it, so `ek sau assi` = 180 and
  `do sau pachaas` = 250. Repeated in `docs/ARCHITECTURE.md` §2 (`normalize.ts`, step 3)
  and in `docs/TASKS.md` T6b, which now also asserts that only **one** number survives.
- **B3 — APPLIED, using the Devanagari keyword map** (the option the task chose, since
  Chrome `hi-IN` returns Devanagari). New `docs/INTENTS.md` §3b-pre: a word-boundary map
  for the number words used in the tests (`एक`, `सौ`, `अस्सी`, `साठ`, …), `अभी`, `आज`,
  `कल` and `रुपये`, applied right after the digit map, with unmapped words left alone.
  Cross-referenced in `docs/ARCHITECTURE.md` §2 (step 1b), `docs/TASKS.md` T6a and T6d
  (new tests for `साठ रुपये` → 60 and `अभी` → window), and `AGENTS.md` §12. Tests #10 and
  #22 and PRD US-03 stay in Devanagari.
- **B4 — APPLIED.** `docs/INTENTS.md` §4: `SYSTEM_CONTROL.REPEAT` is now disqualified by
  `aakhiri`, `pichla` and `last` as well as `payment`, `aaya`, `credit`, `paisa`, and the
  `REPLAY_LAST` paragraph reads the same list from the other side. Test #41 now routes to
  `REPLAY_LAST`; #52 still routes to `REPEAT`.
- **B5 — APPLIED.** `docs/INTENTS.md` §4: `OUT_OF_SCOPE` no longer claims "an amount or
  name is absent" — it is keyword-driven only. A new last rule returns `VERIFY_AMOUNT`
  with `confidence: 0.4` for a transcript that passes the gate but yields no amount, name
  or keyword, so #58 and §4 now agree. Two consequences of making the order consistent:
  a money-moving ask is matched **before** everything else (otherwise `VERIFY_AMOUNT`
  claims #55), and `VERIFY_PAYER` yields to an out-of-scope keyword (otherwise it claims
  #57). Mirrored in `docs/TASKS.md` T7a.
- **B6 — APPLIED.** `docs/INTENTS.md` §4 `VERIFY_PAYER`: the capitalisation rule is gone.
  A name is the leftover token immediately before `ne`/`ka`/`ki`/`ko`/`se`, skipping
  numbers and a function-word list, or a token in `KNOWN_PAYERS`. Noted in
  `docs/ARCHITECTURE.md` §4 and `docs/TASKS.md` T7a. #37 (`Rohit`, not in the ledger) now
  works on lowercase ASR output.
- **B7 — APPLIED.** `docs/INTENTS.md` §5 now has **three** `AMOUNT_NOT_FOUND` templates —
  trailing window (`Pichle {mins} minute mein`, only when `window.toMs` is now and the
  span is ≤ 60 min), day window (`{day}` = `aaj`/`kal`), and offset window
  (`us waqt ke aas paas`) — plus a rule saying the wording is chosen from `window` and
  never hard-coded. Rows #30 and #31 now quote the template they expect. `docs/TASKS.md`
  T9 asserts all three.
- **B8 — APPLIED.** Mute now suppresses **output only**. `docs/ARCHITECTURE.md` §5: the
  mute transition keeps recognition running; `MUTED` gained rows for a trigger + unmute
  keyword (→ `IDLE_LISTENING`), for any other transcript while muted, and for restarting
  the recogniser; `COOLDOWN_GUARD` restarts the mic while muted and only leaves it off
  when recognition is unsupported. Also in `AGENTS.md` §9, `docs/TASKS.md` T10 and PRD
  US-08. Voice unmute (#50) is reachable, so the mute reply's own instruction is honest.
- **B9 — APPLIED.** `continuous: true` added in `docs/ARCHITECTURE.md` §2
  (`recognition.ts`) with the `isRunning` guard against `InvalidStateError`, plus a new §5
  transition: `IDLE_LISTENING` + `onend`/`no-speech` → restart immediately (and the same
  in `MUTED`). Spelled out in `docs/TASKS.md` T10 as mandatory, with the "say one *with*
  the trigger word afterwards" check added to T16 step 4 and `AGENTS.md` §12.
- **B10 — APPLIED.** `speak()` watchdog: `docs/ARCHITECTURE.md` §2 (`ttsEngine.ts`) and
  `docs/TASKS.md` T3 now race `onend` against `2000 + 90 × text.length` ms, calling
  `speechSynthesis.cancel()` and resolving on timeout. T4 and T10 each gained a test that
  the queue and the state machine still advance when `onend` never fires, and `AGENTS.md`
  §9 mentions the watchdog in the cooldown rule.

## SHOULD FIX

- **S1 — APPLIED.** Threshold kept at 4+. `docs/ARCHITECTURE.md` §2 now illustrates it
  with a five-payment example and says the 3-payment rush is deliberately below the
  threshold; `docs/INTENTS.md` §5 relabels the row "4+ coalesced"; `docs/TASKS.md` T4
  repeats it.
- **S2 — APPLIED.** The rush is now ₹45, ₹275, ₹95 (`docs/ARCHITECTURE.md` §6, PRD US-02).
  One knock-on the review did not list: the demo script's replay line quoted ₹120, which
  after a rush replays the rush's own last row, so PRD §5 now says it replays the ₹95
  Paytm credit.
- **S3 — APPLIED.** `docs/ARCHITECTURE.md` §7 pins all ten filler rows in a table — amount,
  app, payer, offset — all older than 35 minutes, from a closed amount list (20, 30, 40,
  75, 80, 110, 140, 160, 220, 260) that excludes every amount a §7 test expects to be
  absent and every amount a single-row test matches, with a clamp to 08:15 IST for an
  early-morning demo. Today is 16 rows totalling ₹2,045 on a clean boot, asserted in
  `docs/TASKS.md` T1 and T11a.
- **S4 — APPLIED.** `docs/ARCHITECTURE.md` §7 pins a UTR for each of the six query rows and
  both yesterday rows — Suresh Kumar's is `431215670411`, so test #7's `UTR 0411` holds —
  and tells T1 that filler UTRs must not collide on their last 4. `docs/TASKS.md` T1 and
  T11b updated.
- **S5 — APPLIED.** `docs/INTENTS.md` §5 gained a `FAILED` template carrying the same
  simulator note, and `docs/TASKS.md` T9 requires it. The custom form's status dropdown is
  unchanged.
- **S6 — APPLIED.** "Never reaches the parser" is deleted. `docs/INTENTS.md` §1 and the
  `IGNORED_NO_TRIGGER` entry both state that `parse()` owns the gate; `docs/TASKS.md` T7a
  says the same.
- **S7 — APPLIED.** `docs/ARCHITECTURE.md` §2 now declares `NormalizeResult` and
  `ParseResult` explicitly, with `parse()` calling `normalize()` internally and carrying
  the `NormalizeResult` on `ParseResult`, so nothing is recomputed downstream.
- **S8 — APPLIED.** New `src/dev/Harness.tsx`, mounted by `main.tsx` at `?dev=1`,
  append-only with one section per task (added to `AGENTS.md` §10, `docs/ARCHITECTURE.md`
  §8, and created in T0). T2, T3, T11a, T11b, T12, T13 and T14 now check themselves in
  their own lane; T4 and T10 became unit tests; the browser assertions moved into T16,
  which now names which task each step covers. T3's temporary button in `App.tsx` is gone,
  so the ownership rule has no breach left.
- **S9 — APPLIED.** `docs/INTENTS.md` §7 intro and `docs/TASKS.md`: T7b asserts intent and
  slots only, T9 adds the reply-shape assertions for rows #7–#48.
- **S10 — APPLIED.** `docs/TASKS.md` parallelism diagram now draws T1 → T8 and T4 → T10,
  and J's order is T1 first, then T3 and T4, then T2 — so both of Prince's cross-lane
  dependencies land inside J's first three hours.
- **S11 — APPLIED.** T3 and T4 moved into J's lane and `src/audio/**` with them, in the
  `docs/TASKS.md` lane table, the diagram, the task table and the new ownership section in
  `AGENTS.md` §10. New hours are at the bottom of this file.
- **S12 — APPLIED.** T7 split into T7a (intent rules, 60m) and T7b (the §7 table, 60m);
  T11 split into T11a (counter mirror shell, 45m) and T11b (ledger row + state pill, 45m).
  Totals unchanged. The cut list and T16 step 1 now use the new ids.
- **S13 — APPLIED.** `docs/ARCHITECTURE.md` §2 and `docs/TASKS.md` T3: pick any `hi-IN`
  voice (preferring a local one if present), then any `en-IN`, then the default. Never
  require `localService`.
- **S14 — APPLIED.** `docs/TASKS.md` T15 and `docs/ARCHITECTURE.md` §5 (`BOOT_LOCKED`):
  speak a one-word warm-up utterance at near-zero volume inside the "Start Counter Shift"
  click handler, for Chrome on Android.

## NIT

- **N1 — APPLIED.** `docs/INTENTS.md` §5 `CONTROL_DONE` now lists one string per action,
  with `Hindi mein baat karunga.` for `LANG_HI`.
- **N2 — APPLIED.** `docs/INTENTS.md` §4 `GET_SUMMARY`: a window that is not a day or the
  last hour is ignored and `period` stays `today_ist`.
- **N3 — APPLIED.** `Period` is declared in `docs/ARCHITECTURE.md` §3 next to `TxnStatus`.
- **N4 — APPLIED.** `docs/ARCHITECTURE.md` §3 now names the main store `transactions` with
  its key and indexes.
- **N5 — APPLIED.** PRD §3: the three sub-bullets (per-app totals in US-07, language
  switching in US-08, loose name matching in US-05) are marked **(P1)**, the "all of these
  ship" line says so, and the `docs/TASKS.md` cut list points back at them.
- **N6 — APPLIED.** PRD US-01: "within 300 ms" replaced by "the chime starts before the
  spoken line", with `turnaround_ms` in `query_logs` as the number if one is needed.
- **N7 — APPLIED.** `README.md`: the fake-screenshot check is now the first differentiator,
  ahead of zero hardware and one ledger.
- **N8 — APPLIED.** `AGENTS.md` §9 notes that `COOLDOWN_MS` goes to 500 if any echo is
  heard in T16 step 3, and T16 step 3 says the same.
- **N9 — APPLIED.** `.env.example` says a cloud ASR would only ever produce the transcript;
  the parser still extracts every number, so it cannot be read as an LLM in the money path.

## Three extra rule gaps found while re-checking the §7 table

These were not in the review. The task asked that every test row follow from the rules as
now written, and three rows did not, so the **rules** were changed, never the rows.

- **#36** `pichla 150 kis naam se tha` — the new positional name rule would have taken
  "naam" as the payer name. `docs/INTENTS.md` §4 now skips numbers and a function-word
  list when looking before `ne`/`ka`/`ki`/`ko`/`se`.
- **#42** `abhi kya aaya tha sunai nahi diya` — `REPLAY_LAST` required a combiner word that
  this sentence does not contain. `miss ho gaya` and `sunai nahi diya` now stand on their
  own.
- **#45** `GPay par aaj kitna aaya` — no `GET_SUMMARY` keyword matched. `kitna aaya`,
  `kitne payment` were added, guarded by "only when no payer name is present" so #38
  stays a payer query.

## Cross-file check after the edits

Re-read all seven files once. Intent names, event field names, the eight state names, the
15-minute `abhi` window, `COOLDOWN_MS = 350`, the 180-character cap, the `TRIGGERS` list,
folder paths, lane ownership and the task totals agree across `AGENTS.md`, `README.md`,
`.env.example`, `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/INTENTS.md` and
`docs/TASKS.md`. The three mandatory rules are intact: the pitch still leads on the
fake-screenshot check and multi-app on the phone you own (and the README now leads on it
too), only transcripts starting with "BolBox" are acted on, and nothing claims BolBox sees
FAILED payments in production — the new `FAILED` template is simulator-labelled like the
`PENDING` one.

## New hours

21 tasks, 1,185 minutes = 19.75 h of work, unchanged in total and redistributed.

| Lane | Tasks | Minutes | Hours |
|---|---|---|---|
| Prince | T0, T5, T6, T7a, T7b, T8, T9, T10 | 540 | 9.0 |
| J | T1, T3, T4, T2, T11a, T11b, T12, T13, T14, T17 | 495 | 8.25 |
| Joint (both attend) | T15, T16, T18 | 150 | 2.5 |

**Per person: Prince 11.5 h, J 10.75 h** (own lane + the 150 joint minutes), against 13.5 h
and 8.75 h before the rebalance.

## Not applied

The review's "Market figures" section also asks for three unmarked claims to be labelled as
assumptions — "30–60 UPI payments a day" (PRD §2), "Piper WASM 30–60 MB per voice" (PRD §4)
and "ToneTag's ships through partner banks" (PRD §6). These carry no B/S/N number, so they
were left alone and are still unmarked. T18's "do not say any market figure unless verified"
covers them on camera.
