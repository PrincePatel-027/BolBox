# Kiro spec vs the reviewed pack — check before you run tasks.md

Reviewer: wrote none of the files under review and changed none of them. This file is the
only output. No code was run, because no code exists yet.

Read in full: `.kiro/specs/bolbox/requirements.md`, `design.md`, `tasks.md`, `AGENTS.md`,
`docs/REVIEW.md`, `docs/FIXES_APPLIED.md`, `docs/TASKS.md`, `docs/ARCHITECTURE.md` §3–§7.
`docs/INTENTS.md` §5 and §7 and `docs/PRD.md` §3 were checked by targeted search for the
rows and stories each finding names.

Severity, same meaning as `REVIEW.md`: **BLOCKING** = a developer following the spec builds
something wrong or non-working, or a listed check cannot pass as written. **SHOULD FIX** =
costs time or demo reliability. **NIT** = tidy-up.

**Headline: no BLOCKING finding.** All ten B-fixes are in the spec, all five hard rules hold,
and no P0 item was dropped. Everything below is time and sequencing.

---

## 1. The hard rules

| Rule | Where it lands in Kiro's spec | Verdict |
|---|---|---|
| Zero API keys, no backend | `requirements.md` H1, R12.1, R12.4; `design.md` §2 (deps are `react`, `react-dom`, `dexie` + dev tools only) | **Held** |
| No LLM in payment status or totals | H2, R14.1, R7.1, R7.4; `design.md` §4.6 (parser → `ledgerDb` → template, nothing else) | **Held** |
| Act only on transcripts starting with "BolBox" | H3, R9.1–R9.6; `tasks.md` T5; `parse()` owns the gate (R9.3) | **Held** |
| Voice read-only | H4, R14.2 — money-moving ask is matched **before every other rule** and returns `OUT_OF_SCOPE` even with an amount | **Held** |
| No claim of seeing FAILED payments in production; simulator rows labelled | H5, R15.1–R15.5; the `FAILED` template carries the note (R15.2); T16 step 10 greps for it | **Held** |

Two things in this area are *better* than the pack and are listed in §5.

One wording check worth knowing about rather than fixing: R20 (new) says Chrome's speech
recognition and its network Hindi voice are handled by the browser's speech service, so audio
and spoken text may leave the device. That is true and it does not break the no-backend rule —
BolBox itself still ships no server and no key.

---

## 2. The ten BLOCKING fixes, B1–B10

All ten are present. Each row gives the requirement id to check against if a developer later
argues with the test.

| Fix | Present as | State |
|---|---|---|
| **B1** 15-minute `abhi` window | `requirements.md` **R3.2**; `tasks.md` **T6d** ("`abhi 180` → 15-min window"); R4.2 speaks "Pichle 15 minute" | ✅ |
| **B2** additive Hindi numbers | **R3.4** (`ek sau assi` = 180 **as one number**, `do sau pachaas` = 250); `tasks.md` T6b asserts exactly one number survives | ✅ |
| **B3** Devanagari word map | **R3.4** (keyword map, `INTENTS` §3b-pre) and **R3.6** (`साठ रुपये` = 6000 paise, `एक सौ अस्सी` = 18000); T6a and T6d (`अभी 180`) | ✅ |
| **B4** `REPEAT` not swallowing #41 | **R8.4** (disqualified by `payment, aaya, credit, paisa, aakhiri, pichla, last`) and **R6.1**; T7a, T7b | ✅ |
| **B5** no-amount/no-keyword case | **R14.4** (`VERIFY_AMOUNT`, `confidence: 0.4` → `NEED_CLARIFY`); T7b names #58 | ✅ |
| **B6** positional payer names | **R5.1** — "detected **positionally** … Capitalisation SHALL NOT be used", function-word list and numbers skipped; `design.md` §4.6 | ✅ |
| **B7** three `AMOUNT_NOT_FOUND` wordings | **R4.3** (trailing only when `window.toMs` is now and span ≤ 60 min; `{day}` for `aaj`/`kal`; `us waqt ke aas paas` otherwise); T9 asserts all three against #25, #30, #31 | ✅ |
| **B8** mute keeps the mic running | **R8.2**, **R8.3**, **R13.3**; `design.md` §5 (`MUTED` restarts the recogniser; unmute decided by the `UNMUTE` intent) | ✅ |
| **B9** continuous + restart after `onend` + `isRunning` | **R13.4**, **R13.5**, **R13.6**; `tasks.md` T10 lists all three as mandatory and tests the untriggered-transcript restart | ✅ |
| **B10** `speak()` watchdog | **R18.3** (`2000 + 90 × text.length`, `cancel()`, resolve); T3 builds it, T4 and T10 each test that the queue and the state machine still advance when `onend` never fires | ✅ |

Three B-fixes are carried further than the pack carried them, which is good and should stay:
B8 gains the rule that `UNMUTE` fires **only when the stripped sentence is exactly `bolo`**
(`design.md` §4.6), so `last payment dobara bolo` and `phir se bolo` cannot unmute — the pack's
keyword scan would have unmuted on both. B10's watchdog is asserted in two more places than
the pack asked for. B9 keeps the backoff and adds the mic smoke section (R18.7).

---

## 3. Scope

### Added, not in the pack's P0

| Addition | Where | Cost | Keep? |
|---|---|---|---|
| Screen Wake Lock | R17, D3, T15, T16 step 11 | ~5 min of code, but it adds a phone check (see finding F2) | Keep the code, move the check |
| `en` reply map, 14 rows authored | `design.md` §6, T9 | Real work inside a 45-min task. `INTENTS` §5 only said "`en` is a parallel map" — it was never written | Keep, but mark it P1 (F1) |
| `nlu/intentResolver.test.ts` (8th test file) | D11, T8 | ~15 min inside T8 | Keep |
| Number-word spelling variants (`pachas`, `derh`, `sadhe`, …) | R3.5, T6b/T6c | inside T6, the pack's longest task | Keep |
| 8 extra `ledgerDb` exports (`subscribe`, `payerNames`, `getPrefs`/`setPrefs`, `logQuery`, `markAnnounced`, `seedIfEmpty`, `istDayBounds`) | D7, §4.1, T1 | T1 is 60 min and Prince is blocked behind it (F5) | Keep `subscribe`, `payerNames`, `markAnnounced`, `seedIfEmpty`, `istDayBounds`; make the other two optional |
| R20 privacy wording | T17 | ~5 min of README text | Keep |
| Time-checkpoint table | end of `tasks.md` | free | Keep, re-anchor it (F4) |

### Dropped from the pack

Checked one by one. Nothing P0 is missing.

- Simulator scenarios — all five are in **R16.2**, with 4 (pending row) and 5 (custom form)
  marked P1. That matches the pack: `ARCHITECTURE` §6 calls scenario 4 "optional" and the cut
  list has the custom form at item 6. ✅
- Rush amounts **₹45 / ₹275 / ₹95** — R2.1 and R16.2. ✅
- Pinned seed rows and UTRs — R16.3 ("the 18 pinned rows of `ARCHITECTURE` §7", 16 today,
  ₹2,045, Priya newest, no ₹500, no PENDING/FAILED); T1 and T11b assert Suresh Kumar's UTR
  last-4 `0411`. ✅ Recomputed: 6 query rows ₹910 + 10 fillers ₹1,135 = **₹2,045 over 16 rows**.
- Quick-Speak chips + text box fallback — R11.1–R11.5, T14, six verbatim labels. ✅
- Ledger mirror UI — R10.1–R10.7, T11a, T11b, T12. ✅
- "Start Counter Shift" with the warm-up utterance — **R18.5**, `design.md` §4.8, T15. ✅
- Spacebar / mic-tap barge-in and the unread badge — **deliberately dropped** (D5). Checked
  `docs/PRD.md`: neither appears in any user story, so no P0 story loses anything. Agreed drop.

---

## 4. tasks.md as a build plan

**Dependency order: correct.** T0 first; Prince `T5 → T6 → T7a → T7b → T8 → T9 → T10`;
J `T1 → T3 → T4 → T2 → T11a → T11b → T12 → T13 → T14 → T17`. Both cross-lane dependencies
land in time: Prince reaches T8 at lane-hour 6 and T1 lands at J's hour 1; Prince reaches T10
at hour 7.5 and T4 lands at J's hour 3. T12 after T11b and T13/T14 after T11a are respected.

**Task size: fine except one.** The longest is T6 at 150 min and it is split into T6a–T6d with
tests after each. T10 (75 min) is recognition + the whole state machine + a harness section +
four tests — the one to split if the lane slips (see F7).

**Every task has a test.** All 21 have a "Test / done when" line, and the ones that cannot be
checked in their own lane say which T16 step covers them. T17 and T18 have real exit checks.

**Two people can split it.** The only shared files are `src/App.tsx` (T15, one machine, both
together) and `src/dev/Harness.tsx` (append-only). The `Harness.tsx` convention is the one
place where parallel commits will collide in git — not a plan error, so see F8 for the
one-line mitigation.

**Hours: understated.** `tasks.md` carries the pack's 1,185 min / 19.75 h unchanged while the
spec adds the `en` map, an eighth test file, the spelling variants, the wake lock, 8 ledger
exports, R20's README text, an 11th T16 step and several "Plus:" tests. Realistically about
**21–21.5 h**, i.e. roughly 12.5 h for Prince and 11 h for J. Against a deadline under 24 hours
away that is still feasible, with no slack for sleep and none for a bad estimate.

---

### Findings, each with the exact edit

**F1 — SHOULD FIX — `tasks.md` header + T9: hours are stated as unchanged when the spec added work.**
Add to the `tasks.md` header, after the first sentence:

> The spec adds work the pack's estimates do not carry: the `en` template map (§6), the eighth
> test file, the R3.5 spelling variants, the wake lock, R20's README text and T16 step 11.
> Budget **about 21.5 h, Prince 12.5 h and J 11 h**, not 19.75 h.

And in T9, change the first checkbox to:

> - [ ] `replyTemplates.ts`: `reply(result, lang)`; the `hi` map from `design.md` §6 — **the `en`
>   map is P1 and is cut item 3; author it only if T9 is reached on schedule**.

**F2 — SHOULD FIX — `tasks.md` T16 step 11 cannot run at T16.** The wake-lock check needs a
phone, and R18.6 says phone checks use the Vercel link, which does not exist until T17. Delete
step 11 from T16 and add to T17:

> - [ ] On the live link on a phone: start a shift and confirm the screen does not sleep (R17).
>   If the API is missing the app must simply continue.

**F3 — SHOULD FIX — `tasks.md` T0 will be refused by the coding agent as written.** `AGENTS.md`
§2 says "Install nothing else unless a task in `docs/TASKS.md` names the package", and
`AGENTS.md` wins over any prompt, so an agent told to install `fake-indexeddb`, `postcss` and
`autoprefixer` is instructed to stop and say so. The approval exists (D1) but is in `design.md`,
not in front of the agent. Add to T0, as the first line of the task:

> The user approved deviation **D1** on 29 Nov 2026: `fake-indexeddb`, `postcss`, `autoprefixer`
> and the `tailwindcss@3.4` pin are allowed in addition to the `AGENTS.md` §2 stack. No other
> package.

**F4 — SHOULD FIX — `tasks.md` time checkpoints are not anchored to the deadline.** The table
says "The user has not stated how many working hours remain", but `requirements.md` line 3
states the deadline. Replace that sentence with:

> Deadline **Mon 30 Nov 2026, 23:59 IST**. Write the real T0 start time here: ______. The hour
> column is hours from that time. About 21.5 h of work across two people in parallel needs
> roughly 12.5 h of wall clock, so anything past hour 13 on one lane means applying the cut
> list, not working longer.

**F5 — SHOULD FIX — `tasks.md` T1 is overloaded, and Prince is blocked behind it.** 60 min for
the Dexie schema, 15 exported functions, a 4-step loose match with an inline Levenshtein, the
18-row pinned seed with the clamp, and seven tests. `getPrefs`/`setPrefs` and `logQuery` are
not required by any requirement (the pack's cut list drops `query_logs` at item 5, and no
requirement asks for persisted preferences). Add to T1:

> `logQuery`, `getPrefs` and `setPrefs` are **cut item 5**: if T1 runs over 60 minutes, make
> preferences a plain in-memory object and let `logQuery` be a no-op. Everything else in §4.1
> is needed by T8 or T15.

**F6 — NIT — `tasks.md` T11a / T1: the live "16 rows, ₹2,045" check is clock-dependent.** With
the 00:01 IST clamp (R16.4) the counts hold from about 00:40 IST, but Imran Shaikh's `now − 12
min` query row falls into yesterday if the app is booted before roughly 00:13 IST, which on
this deadline is a real possibility. Add to T11a's done-when:

> If you run this before 00:40 IST the live count can read 15 and ₹1,985, because a query row
> crosses the IST midnight boundary. The unit tests at a frozen 14:00 IST are the authority.

**F7 — NIT — `tasks.md` T10 is the one task to split if the lane slips.** Add under T10:

> If T10 runs past 45 minutes, stop and split: **T10a** `recognition.ts` + the mic smoke
> section, **T10b** `voiceStateMachine.ts` + the four tests. Do not stack them unverified.

**F8 — NIT — `tasks.md` rules block: name the `Harness.tsx` merge rule.** Add to "Rules for
every task":

> Append your harness section at the **end** of `src/dev/Harness.tsx`, never in the middle, and
> pull before you commit. It is the only file both lanes touch before T15.

**F9 — NIT — `requirements.md` R5.5 / `design.md` §6: `focus: 'payer'` is parsed and never
used.** The slot is asserted in T7b (#36) but no requirement or template reads it; the
multi-row `AMOUNT_FOUND` template already names the two most recent payers, which is what #36
expects. Harmless, so either leave it or add to R5.5:

> `focus` is recorded on the parse result for the tests; no reply template branches on it.

---

## 5. Better than our pack — keep these

Listed because the next person to read both sets of documents should not "correct" them back.

1. **The 00:01 IST filler clamp (R16.4, D4) fixes a real bug.** `ARCHITECTURE` §7 clamps
   fillers to 08:15 IST, which puts seed rows **in the future** for any demo before 08:15 — and
   this team is working overnight. The 00:01 clamp, the pinned yesterday timestamps (R16.5) and
   the frozen 14:00 IST test clock are all improvements.
2. **The `announceQueue` cross-lane contract (`design.md` §4.4).** `QueueItem`, `QueueHooks`,
   `Speaker`, `createAnnounceQueue`, and a coalescing rule stated precisely enough to be
   testable. The pack left the T4/T10 boundary as prose, which is the most likely place for two
   developers in two lanes to build mismatching halves. Checked the arithmetic: five payments
   inside 6 s yield exactly two spoken items with `Aur 4 payment aaye`, and exactly three stay
   three lines.
3. **D12 — the announcement-then-query check moves to a chip.** `AGENTS.md` §12 asks a human to
   "speak a query while an announcement is playing", which the half-duplex gate makes impossible
   by design. The pack shipped an uncheckable manual check; the spec caught it.
4. **`UNMUTE` only when the sentence is exactly `bolo`.** Prevents `last payment dobara bolo`
   from muting the app mid-demo. The pack's keyword scan would have.
5. **D14 — speak the mute confirmation, then mute.** Resolves `ARCHITECTURE` §5 calling
   `speechSynthesis.cancel()` against test #49 expecting a spoken `BolBox chup.`
6. **D15 / R1.5 — behaviour defined for a payment arriving while `MUTED`, in `COOLDOWN_GUARD`
   and in `FALLBACK_TEXT_ONLY`.** The pack's state table left all three undefined.
7. **D16 — Brave detection by `'brave' in navigator` plus the `network` error fallback.** The
   pack relied on `isSupported()`, which is `true` in Brave because the constructor exists.
8. **R20 — the privacy wording.** The README's "nothing is uploaded anywhere" was not true with
   Chrome's speech service and a network Hindi voice. Being accurate here protects the pitch.
9. **R18.7 / T10 mic smoke section.** Checks that Chrome's ASR can actually hear an invented
   word on day one, instead of discovering it at T16.
10. **The traceability table** at the end of `requirements.md` and the per-task **Refs** lines.
    Both make "is this still covered after a cut?" answerable in seconds.
11. **Eight test files including `nlu/intentResolver.test.ts` (D11).** The resolver is where the
    no-guessing rule lives; it deserved its own suite.
12. **Period-matched summary wording and the multi-payer `PAYER_FOUND` template (D6, D18).**
    Checked `INTENTS` §7: rows #46 and #47 pin no exact string, so this contradicts no test —
    it fills a gap rather than deviating.

---

## Verdict

**RUN AFTER 5 EDITS.** Most important first:

1. **F3** — put the D1 package approval in T0, or the first coding session stops on the
   `AGENTS.md` conflict instead of scaffolding.
2. **F1** — correct the stated hours to about 21.5 h and mark the `en` map P1, so the first cut
   is a decision and not a surprise.
3. **F2** — move the wake-lock phone check from T16 step 11 to T17; it cannot run before the
   deploy.
4. **F5** — mark `logQuery` and the preferences accessors optional in T1, because Prince is
   blocked at T8 until T1 lands.
5. **F4** — anchor the checkpoint table to the real deadline and the real start time.

All five are text edits to `.kiro/specs/bolbox/tasks.md` (plus one line in T0). None changes the
design, none touches the ten B-fixes, and together they cost well under fifteen minutes. F6–F9
are optional.

Nothing here is a reason to rewrite the spec. It is a faithful, more complete rendering of the
reviewed pack: the hard rules hold, B1–B10 are all present, no P0 item was dropped, and in a
dozen places it is more precise than the documents it came from.

---

*Not checked, and the risk of each:* no code was run, so every finding is a document finding —
the arithmetic I recomputed is the seed total (₹2,045 / 16 rows), the lane minute totals
(540 / 495 / 150) and the coalescing counts, nothing else. `docs/PRD.md` and `docs/INTENTS.md`
were read by targeted search rather than end to end, so a contradiction in a part of those two
files that no finding above names could have been missed. Whether Chrome's ASR actually returns
a usable "BolBox" is untestable on paper and remains the build's largest open risk
(`design.md` §12 names it too).
