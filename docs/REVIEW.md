# BolBox pack — review

Reviewer: did not write any of these files and changed none of them. This file is the only
output.

Reviewed, in full: `AGENTS.md`, `README.md`, `.env.example`, `docs/PRD.md`,
`docs/ARCHITECTURE.md`, `docs/INTENTS.md`, `docs/TASKS.md`. Source document
`bolbox_extract.txt` was used only to check the market figures section.

Method: read each file end to end, then cross-checked every shared constant (intent names,
event field names, state names, the 350 ms cooldown, the 180-character cap, the 15-minute
`abhi` window, folder paths, lane ownership) across all seven files, walked all 62 rows of
the `docs/INTENTS.md` §7 table against the parser rules in §4 and the seeded ledger in
`docs/ARCHITECTURE.md` §7, and recomputed the task totals in `docs/TASKS.md`.

Severity: **BLOCKING** = a vibe coder following the pack produces a wrong or non-working
app, or a listed test cannot pass as written. **SHOULD FIX** = costs time or demo
reliability but the build survives. **NIT** = tidy-up.

Nothing was run. No code exists yet, so every finding is a document finding.

---

## BLOCKING (10)

### B1 — `abhi` is a 10-minute window in one place and 15 minutes everywhere else
`docs/TASKS.md:228` (T6d test list): "`abhi 180` gives 180 and a 10-minute window".
`docs/INTENTS.md:95` and `:103` say 15 minutes, test #25 (`INTENTS.md:316`) asserts the exact
string "Pichle 15 minute mein 500 rupaye…", and `README.md` and `docs/PRD.md` §1 quote the
same sentence. A coder who builds T6d to its own test breaks the headline fraud reply.
**Fix:** change `10-minute` to `15-minute` in T6d.

### B2 — `ek sau assi` → 180 has no rule that produces it
`docs/INTENTS.md:70` defines `sau` only as a multiplier of a *preceding* unit (`do sau` =
200). Nothing defines additive composition, so `ek sau assi` normalises to the two numbers
100 and 80; §3f then takes the first one and the amount is ₹100. Test #12
(`INTENTS.md:250`) expects 18000 paise, T6b (`TASKS.md:218`) asks for the same test, and
PRD US-03 repeats it in Devanagari.
**Fix:** add to §3c: after `sau`/`hazaar` is resolved, a following 1–99 number word is
added to it (`ek sau assi` = 180, `do sau pachaas` = 250).

### B3 — Devanagari *number words* and time words are never normalised, but three tests use them
§3a only maps the digits `०-९`. Test #22 (`INTENTS.md:260`) is `BolBox, साठ रुपये आया क्या`
expecting 6000 paise — `साठ` is a word, so no amount is extracted at all. PRD US-03
acceptance uses `एक सौ अस्सी`, and test #10 uses `अभी` as a time phrase while §3e lists only
the Latin `abhi`.
**Fix:** either add a Devanagari→Latin keyword map for the number words, `abhi`, `aaj`,
`kal` and `rupaye` that are actually used, or rewrite #22 and US-03 in Latin script and keep
Devanagari to digits only (cheaper, and ASR with `lang = 'hi-IN'` returns Devanagari, so the
map is the safer choice).

### B4 — Test #41 routes to the wrong intent under the pack's own priority order
`docs/INTENTS.md:299`, #41 `BolBox, aakhiri wala phir se bolo` expects `REPLAY_LAST`.
`SYSTEM_CONTROL` is checked first (§4) and claims `phir se bolo` when there is "no payment
word"; the payment-word list is `payment, aaya, credit, paisa`, and "aakhiri wala" contains
none of them. So the parser returns `SYSTEM_CONTROL.REPEAT` and T7's "whole §7 table passes"
(`TASKS.md:252`) cannot be met.
**Fix:** add `aakhiri`, `pichla`, `last` to the words that disqualify `SYSTEM_CONTROL.REPEAT`.

### B5 — Test #58 contradicts the `OUT_OF_SCOPE` rule
`docs/INTENTS.md:331`, #58 `BolBox, kya` expects `VERIFY_AMOUNT` with confidence < 0.7 so the
resolver answers `NEED_CLARIFY`. §4 defines `VERIFY_AMOUNT` as "an amount is present" and
`OUT_OF_SCOPE` as "an amount or name is absent and so is every keyword above" — which is
exactly this utterance. Two different replies, and the test fails either way one is built.
**Fix:** in §4, add a rule above `OUT_OF_SCOPE`: a transcript that passed the trigger gate
but yields no amount, name or keyword returns `VERIFY_AMOUNT` with confidence 0.4 (ask once).

### B6 — Payer names are detected from capitalisation that `stripTrigger` has already destroyed
`docs/INTENTS.md:142`: "A name is anything left over that is capitalised in the raw
transcript or appears in the `KNOWN_PAYERS` list". But §2 step 1 lowercases the whole string
and `parse(raw: string)` (`ARCHITECTURE.md:156`) never receives the original casing. Test #37
(`Rohit ne bheja kya`) is the one row that needs the capitalisation path, because Rohit is
deliberately not in the ledger — so no name is found, and the parser returns `OUT_OF_SCOPE`
instead of `VERIFY_PAYER` / `PAYER_NOT_FOUND`.
**Fix:** drop the capitalisation rule and detect a name positionally — the leftover token
immediately before `ne`, `ka`, `ki`, `ko`, `se` is the name — so the rule works on lowercase
ASR output as well.

### B7 — The not-found reply can state something false about the ledger
`docs/INTENTS.md:179`: `Savdhaan! Pichle {mins} minute mein {amt} rupaye ka koi payment nahi
aaya.` That sentence means "in the last N minutes", which is only true for trailing windows.
For an offset window it lies: test #30 (`do ghante pehle 180 aaya tha kya`, window now−2h
±15m) renders "no ₹180 payment in the last 120 minutes" while a ₹180 row sits in the ledger
2 minutes old. This breaks the pack's own no-guessing rule in the one reply the pitch leads
on.
**Fix:** add a second `AMOUNT_NOT_FOUND` template for offset windows — `{amt} rupaye ka koi
payment us waqt ke aas paas nahi aaya.` — and use the "Pichle {mins} minute" wording only
when `window.toMs` is now.

### B8 — Unmuting by voice is a P0 acceptance that no state in the machine can reach
`ARCHITECTURE.md:285` mutes by stopping recognition, and `:296` leaves `MUTED` only on
"unmute (button or chip)". So `AGENTS.md:61` ("allowed system controls by voice: mute,
unmute…"), PRD US-08 ("'BolBox, bolo' unmutes") and test #50 are unreachable — and worse,
the mute reply itself (`INTENTS.md:187`) speaks "Phir bolne ke liye bolo BolBox bolo", an
instruction the app cannot honour.
**Fix:** make mute suppress *output only* and keep recognition running in `MUTED`
(`MUTED` + trigger + unmute keyword → `IDLE_LISTENING`); the mic is already gated around
audio, so nothing else changes.

### B9 — Hands-free listening stops after the first sentence in Chrome
`ARCHITECTURE.md:120` and T10 (`TASKS.md:310`) specify `interimResults: true` and a `lang`,
but never `continuous`. Chrome's default is `continuous = false`: recognition ends after the
first final result and after a few seconds of silence, and `onend` fires. The state machine
(§5) only ever restarts the mic from `COOLDOWN_GUARD` after *audio*, so after a transcript
that was ignored for having no trigger word — the normal case at a shop counter — the mic
never comes back and the demo is dead until a reload.
**Fix:** set `continuous = true`, and add one transition to §5: `IDLE_LISTENING` +
`recognition.onend` / `no-speech` → restart immediately (guarded by a single `isRunning`
flag, because `start()` on a running instance throws `InvalidStateError`).

### B10 — Every state exit depends on `onend`, with no watchdog
`ttsEngine.speak()` "resolves on `onend`, rejects on `onerror`" (`TASKS.md`, T3), the queue
advances on that promise, and §5 leaves `ANNOUNCING_PAYMENT` and `SPEAKING_RESPONSE` only on
`onend`. Chrome's `speechSynthesis` is known to drop `onend` (backgrounded tab, a
`cancel()` landing mid-utterance, a network voice that fails to load) and then fires nothing
at all. One miss freezes the queue, the mic never reopens, and the only recovery is a
refresh — mid-demo.
**Fix:** race the `onend` promise against a timeout of `2000 + 90 × text.length` ms that
calls `speechSynthesis.cancel()` and resolves, so the queue and the state machine always
move on.

---

## SHOULD FIX (14)

### S1 — Coalescing threshold is stated two ways, and the example uses the rush's own total
`ARCHITECTURE.md:112` says "more than three payments within 6 seconds" (so 4+) and then
illustrates it with "aur 3 payment aaye — 415 rupaye", which is exactly the 3-payment rush
(₹45 + ₹250 + ₹120 = ₹415) that `AGENTS.md:203`, PRD US-02 and `README.md` all require to
announce as three separate lines. `INTENTS.md:197` labels the same template "3+ coalesced".
**Fix:** keep the 4+ threshold, relabel the `INTENTS.md` row "4+ coalesced", and change the
`ARCHITECTURE.md` example to a 5-payment one that is not the rush.

### S2 — The 3-payment rush amounts collide with seeded rows
`ARCHITECTURE.md:309`: the rush injects ₹250 GPay and ₹120 Paytm. The seed (§7) already has
₹250 PhonePe (Anita Verma) and ₹120 Paytm (Priya Nair). After a judge clicks the rush,
"dhai sau aaya kya" returns two rows instead of one and `REPLAY_LAST` returns the rush row,
not Priya's — i.e. the demo script's own order breaks the replies the script quotes.
**Fix:** change the rush to ₹45, ₹275, ₹95.

### S3 — Ten seeded rows are unspecified, and eight tests depend on them not existing
`ARCHITECTURE.md:330`: "10 more RECEIVED rows spread from today 08:15 IST to now". Tests
#16–#21, #23 and #24 all assert `AMOUNT_NOT_FOUND` for ₹125, ₹175, ₹350, ₹750, ₹2500,
₹1250, ₹200 and ₹50 inside the default 15-minute window, and #39 assumes Priya's −1 min row
is the newest. Any filler row that lands near "now" or on one of those amounts flips the
result. (T7 tells the parser tests to use a fixture, which protects `vitest` but not the
live demo or T16 steps 5–7.)
**Fix:** pin the 10 filler rows in §7: all older than 35 minutes, amounts drawn from a
stated list that excludes those eight.

### S4 — Test #7 asserts `UTR 0411` but no UTR is pinned anywhere
`INTENTS.md:240` expects "… UTR 0411."; T1 (`TASKS.md:109`) only asks for "a plausible
12-character UTR" per row.
**Fix:** pin the seed UTRs in `ARCHITECTURE.md` §7 (Suresh Kumar's ending `0411`), or assert
the last-4 as a pattern.

### S5 — No reply template exists for a `FAILED` row, but the UI can create one
`INTENTS.md` §5 covers `PENDING` only; §6 says a `PENDING` **or `FAILED`** row is "read
verbatim". Simulator scenario 5 (the custom form, T2) has a status dropdown, so a judge can
inject a `FAILED` row and the app has no sentence for it. Invariant #60 then has nothing to
assert against.
**Fix:** add a `FAILED` template carrying the same simulator note, or restrict the custom
form's dropdown to `RECEIVED`/`PENDING`.

### S6 — Who owns the trigger check: `parse()` or its caller
`INTENTS.md:160` says `IGNORED_NO_TRIGGER` "never reaches the parser", `INTENTS.md` §1 puts
`stripTrigger()` before `normalize()`, while T7 (`TASKS.md`) tells the coder that `parse()`
calls `stripTrigger` first and returns `IGNORED_NO_TRIGGER` itself. The two files are owned
by the same lane, but `App.tsx` (shared, T15) wires `handleTranscript` to one of them.
**Fix:** state once that `parse()` owns the gate and returns `IGNORED_NO_TRIGGER`; delete
the "never reaches the parser" sentence.

### S7 — `normalize()` and `parse()` signatures do not compose
`ARCHITECTURE.md` §2 exports `normalize(text): { text, numbers, timeWindow }` and
`parse(raw: string): ParseResult`, so the `numbers` and `timeWindow` that normalisation
computed cannot reach the parser except by being recomputed.
**Fix:** declare `parse(raw: string): ParseResult` as calling `normalize` internally and
keeping its `NormalizeResult` on `ParseResult`.

### S8 — Seven "done when" checks cannot be run when the task is done
Each of these needs a file from the other lane, or `App.tsx`, which is stubbed until T15:
T2 (click a drawer button — nothing renders the drawer yet), T4 (`TASKS.md:185`, "clicking
the 3-payment rush in the browser" needs J's T2 plus wiring), T10 (10 payments through the
simulator), T12 (a ₹500 query needs T8/T9 from the other lane), T13 (same), T14 ("every chip
produces the right spoken reply" needs T9 and T10). T3's check (`TASKS.md:161`) requires a
temporary button *in `App.tsx`*, the one file the ownership rule reserves for T15.
**Fix:** make each of these done-when a unit test or a scratch harness in the task's own lane
(`src/dev/Harness.tsx`, mounted by `main.tsx` behind `?dev=1`), and move the browser
assertions into T16, which already lists them.

### S9 — T7's done-when is "the whole §7 table passes", but half the table asserts replies
`TASKS.md:252`. Rows #7–#48 state reply shapes that only exist after T8 (resolver) and T9
(templates), which come later in the same lane.
**Fix:** T7 asserts intent + slots only; T9 adds the reply-shape assertions for the same rows.

### S10 — T8 depends on the other lane and the diagram does not show it
`TASKS.md:50`: T8 needs T1 (J's ledger). The parallelism diagram draws the Prince lane as
independent of the J lane. If J slips on T1, Prince stalls at T8 with T0, T3–T7 done.
**Fix:** draw the T1 → T8 arrow, and tell J to finish T1 before T2.

### S11 — The work is not 10 hours each; it is about 13.5 and 8.75
The 19.75 h total is arithmetically right (1,185 min). But the lanes split
660 min = **11 h** (Prince: T0, T3–T10) against 375 min = **6.25 h** (J: T1, T2, T11–T14,
T17), plus 150 min of joint work (T15, T16, T18) that both attend. That is **13.5 h for
Prince and 8.75 h for J**, and Prince's chain is strictly serial (T5→T6→T7→T8→T9→T10). In a
24-hour window that is one person working 13.5 hours with zero estimate slippage, and T6+T7
(4.5 h for a Hindi numeral normaliser, fraction forms, IST windows and a 62-row table) is
the least reliable estimate in the pack.
**Fix:** move T3 and T4 (audio, 2 h, no dependency on the nlu chain) into J's lane — J is
idle for about 5 h — bringing it to 11.5 h / 10.75 h. `AGENTS.md` §10 ownership and the lane
table need the same edit.

### S12 — T7 is too big for one pasted prompt
T7 is 120 min and asks for the parser *and* a 62-row test table in one prompt; T6 (150 min)
was correctly split into T6a–T6d, T7 was not. T11 (90 min) is also three components plus
responsive and a11y constraints in one prompt.
**Fix:** split T7 into T7a (intent rules, §4 order) and T7b (the §7 table), and T11 into
T11a (`CounterMirror` + top strip) and T11b (`LedgerList` row + `StatePill`).

### S13 — "A local `hi-IN` voice" is the wrong first choice on desktop Chrome
`ARCHITECTURE.md:99` and `TASKS.md:155`. On Windows and macOS Chrome the Hindi voice is
usually Google's *network* voice (`localService: false`); a strict local-only filter falls
through to `en-IN`, which is frequently absent too, and the app ends up reading Hinglish in
a US English voice.
**Fix:** pick any `hi-IN` voice (prefer local if present), then any `en-IN`, then the
default — never require `localService`.

### S14 — Nothing speaks inside the "Start Counter Shift" gesture
T15 calls `unlockAudio()` and `loadVoices()` on the click. Chrome on Android also needs the
first `speechSynthesis.speak()` to happen inside a user gesture, and T17 ends with a phone
check in Chrome.
**Fix:** in T15, speak a one-word warm-up utterance at near-zero volume inside the click
handler.

---

## NIT (9)

- **N1** `INTENTS.md:187`: `CONTROL_DONE` gives three strings for five actions — nothing for
  `LANG_HI`. Add "Hindi mein baat karunga.".
- **N2** `INTENTS.md:135`: `Period` has three values, but §3e can produce windows (`N baje`,
  `N ghante pehle`) that a summary question could carry. Either map them onto `last_hour` or
  say summaries ignore non-day windows.
- **N3** `ARCHITECTURE.md:175` uses `Period` and T0 (`TASKS.md:73`) asks for it, but §3 never
  defines its members. Add it to §3 next to `TxnStatus`.
- **N4** `ARCHITECTURE.md` §3 names only the two secondary stores; T1 names the main one
  `transactions`. Name it in §3 too.
- **N5** `TASKS.md` "If you run out of time" cuts per-app summaries, language switching and
  loose name matching — all of which sit inside P0 stories US-05, US-07 and US-08, under a
  PRD line saying "All of these ship in this build". Mark those sub-bullets P1 in the PRD.
- **N6** PRD US-01: "plays a chime within 300 ms" is not checkable by eye. Restate as "the
  chime starts before the spoken line" or read it off `turnaround_ms` in `query_logs`.
- **N7** `README.md` "Three things make it different" lists zero hardware, one ledger and no
  AI near the money — the fake-screenshot check, which every other file leads with, is not in
  the list. Make it the first item.
- **N8** `AGENTS.md` §9 / `COOLDOWN_MS = 350`: fine for a phone speaker, marginal over
  Bluetooth, where `onend` can precede the last audio. Note that the constant moves to 500 if
  any echo is heard in T16 step 3.
- **N9** `.env.example` offers commented `VITE_SARVAM_API_KEY` / `VITE_GROQ_API_KEY` for
  cloud speech. Correct and commented out, but add one line saying a cloud ASR would only
  ever produce the *transcript* — the parser still decides every number — so it cannot be
  read as a future LLM in the money path.

---

## The three mandatory rules

**Rule 1 — the pitch leads on the fake-screenshot check and multi-app on the phone you own.
Held.** PRD §5 marks the 0:40–1:10 segment "the fraud catch (lead with this)", PRD §6 lists
the fake screenshot first and multi-app-on-your-own-phone second, `ARCHITECTURE.md` §6 says
"scenario 3 is the one the pitch leads on", and T18 repeats it. Only weakness is N7, the
README's differentiator list.

**Rule 2 — act only on transcripts starting with "BolBox". Held.** The `TRIGGERS` list in
`AGENTS.md` §6 and `INTENTS.md` §2 is identical, character for character, in both order and
content. The gate is a prefix test with no wake-word engine anywhere. All six Quick-Speak
chip labels in T14 start with "BolBox", chips and the text box call the same
`handleTranscript`, test #5 covers a mid-sentence trigger, and PRD US-09 and the demo script
both show the gate. Residual risks are mechanical, not rule breaks: B9 (the mic stops after
an ignored transcript) and B3 (`बोलबॉक्स` passes the gate but the Devanagari sentence behind
it does not normalise).

**Rule 3 — no claim that BolBox sees FAILED payments in production. Held.** `AGENTS.md` §7,
`README.md` "What it does not claim", PRD §4 and PRD §6's fourth objection all state the
limit, and the production claim is consistently "not in your ledger = not received". The
simulator's pending row carries "Simulator only — needs bank/PSP webhook, post-hackathon" in
`ARCHITECTURE.md` §6, T2, T11, T12 and the `PENDING` reply template, and T16 step 10 greps
for it. One gap, S5: a `FAILED` row is reachable through the custom form and has no spoken
template, so the label is enforced on screen but not in audio.

## LLM near money, and voice moving money

Clean. No LLM, model, embedding or generative call appears in any path in any of the seven
files; `AGENTS.md` §4, PRD §6 and `README.md` all state the parser → ledger → template chain,
and T8 forbids any branch that invents, estimates or rounds. `summary()` is `RECEIVED`-only
in `ARCHITECTURE.md` §2, T1 and T8, with invariant #61 asserting it. Money is integer paise
throughout. No voice path moves money: refunds and transfers are `OUT_OF_SCOPE` by rule (§4)
and by test (#55, #56), and the exclusion is restated in `AGENTS.md` §5, PRD §4 and the
README. The two amount-editing surfaces (the custom form, "Reset Demo Shift") are buttons,
not voice. B7 is the one place where the money wording can be wrong, and it is a template
bug, not a model.

## Market figures

`docs/PRD.md` §7 marks all nine figures "verify before using", and the two figures quoted
inline in §6 sit inside a parenthetical that carries the same mark. Three factual claims
elsewhere are unmarked: "30–60 UPI payments a day" (`PRD.md:49`, a persona assumption),
"Piper WASM 30–60 MB per voice" (`PRD.md:207`) and "ToneTag's ships through partner banks"
(§6). None of them is a headline number; mark them as assumptions or drop them from anything
said on camera. T18's "do not say any market figure unless verified" is the right backstop
and is already in the pack.

## Chrome reality check, summarised

Covered correctly: the `Start Counter Shift` gesture for autoplay and `AudioContext`
(`unlockAudio()`), `getVoices()` returning `[]` on first call with a `voiceschanged` promise
and a 1500 ms timeout, `recognition.abort()` before every chime and utterance, the 350 ms
cooldown, HTTPS for the mic, and the Brave/Firefox fallback to chips.

Not covered, and all of it is Chrome behaviour rather than opinion: `continuous` is never set
so the session ends after one result (B9), there is no restart path after an ignored
transcript (B9), `start()` on a live instance throws `InvalidStateError` so a single
`isRunning` guard is needed (B9), a missed `speechSynthesis` `onend` deadlocks the queue
(B10), the hi-IN voice on desktop is usually a network voice (S13), and Chrome on Android
wants the first `speak()` inside the user gesture (S14).

## Does the plan fit ~16–20 hours for two people

Total effort, yes: 1,185 minutes = 19.75 h, and the per-task estimates are mostly honest. The
*distribution* does not fit — 13.5 h on one person against 8.75 h on the other, on a serial
chain (S11) — and two estimates are optimistic for vibe coders pasting prompts: T6+T7 at
4.5 h for the normaliser, fractions, IST windows and 62 assertions, and T10 at 75 min for
recognition plus the full state machine once B9 and B10 are built in. With S11's rebalance
and T7 split, 11.5 h / 10.75 h is reachable inside 24 hours. Without it, the realistic cut
point is the one the pack already names, and its first four "keep no matter what" items are
the right ones.

---

## Verdict

**READY AFTER 10 BLOCKING FIXES.**

1. B1 — `abhi` window says 10 minutes in `TASKS.md` T6d; make it 15.
2. B2 — add the additive rule so `ek sau assi` = 180.
3. B3 — handle Devanagari number/time words, or move tests #22 and US-03 to Latin.
4. B4 — stop `SYSTEM_CONTROL.REPEAT` from swallowing test #41.
5. B5 — define the no-amount/no-keyword case so test #58 and §4 agree.
6. B6 — detect payer names positionally, not by capitalisation the pipeline has dropped.
7. B7 — second `AMOUNT_NOT_FOUND` template for offset windows, so the app cannot state a
   false "nothing in the last N minutes".
8. B8 — keep the mic alive in `MUTED` so voice unmute (US-08, #50) exists.
9. B9 — `continuous = true` plus a restart transition, or the mic dies after one sentence.
10. B10 — a `speak()` watchdog, or one missed `onend` freezes the demo.

All ten are edits to these documents, not new design: B1, B3, B4, B5 and B7 are one or two
lines each; B2, B6, B8, B9 and B10 each add a rule or a transition to a file that already has
the surrounding structure. Doing them before T0 costs well under an hour and removes work
that would otherwise surface as failing tests inside T6, T7 and T10, where there is no slack.

The pack is otherwise unusually consistent: the three mandatory rules all hold, no LLM
appears anywhere near the money, intent names, event field names, state names, folder paths
and the 350 ms / 180-character constants agree across all seven files, and lane ownership has
exactly one breach (T3's temporary button in `App.tsx`, S8).
