# BolBox — Parser and intent spec

This is the contract for `src/voice/trigger.ts`, `src/nlu/normalize.ts`,
`src/nlu/hinglishParser.ts`, `src/nlu/intentResolver.ts` and `src/nlu/replyTemplates.ts`.

The table in §7 is the Vitest suite. Copy it into `src/nlu/hinglishParser.test.ts`.

No LLM, no model, no network call. Regex, keyword lists and lookup tables only.

---

## 1. Pipeline order

```
raw transcript
  -> stripTrigger()        null if it does not start with "BolBox" -> IGNORED_NO_TRIGGER, stop
  -> normalize()           Devanagari digits, commas, Hindi numbers, fractions, time phrases
  -> parse()               intent + slots + confidence
  -> resolve()             ledger query
  -> reply()               template, <= 180 chars
```

Order matters in exactly one place: **time phrases are extracted and removed before the
amount is extracted.** Otherwise "5 minute pehle dhai sau" yields amount 5.

`parse()` owns the gate: the caller hands it the raw transcript, and `parse()` calls
`stripTrigger()` and then `normalize()` itself. There is no separate gate in `App.tsx`.

---

## 2. Step 1 — trigger word

```ts
const TRIGGERS = [
  'bolbox', 'bol box', 'bol-box', 'bolboks', 'ball box', 'bol bax',
  'बोलबॉक्स', 'बोल बॉक्स',
];
```

`stripTrigger(raw)`:
1. `raw.trim().toLowerCase()`, strip leading/trailing `, . ! ?` and extra spaces.
2. If it starts with any entry in `TRIGGERS`, return the remainder, trimmed (also strip a
   leading comma).
3. Else return `null`.

A `null` result means: no reply, no chime, no banner, no error. The transcript strip shows
`ignored (no trigger word)` and the mic stays open.

This is a string prefix test. Do not add a wake-word engine or a keyword model.

---

## 3. Step 2 — normalisation

### 3a. Devanagari digits
`० १ २ ३ ४ ५ ६ ७ ८ ९` → `0 1 2 3 4 5 6 7 8 9`. Character map, applied first.

### 3b-pre. Devanagari keyword map
Chrome with `recognition.lang = 'hi-IN'` returns Devanagari **words**, not Latin ones, so
the number words and the time words have to be mapped too. Word-boundary replacement,
applied right after 3a and before everything else. Anything not in this map is left alone
(it falls through harmlessly, the same as any unknown word).

```
एक ek, दो do, तीन teen, चार char, पाँच paanch, पांच paanch, छह chhe, सात saat,
आठ aath, नौ nau, दस das, बीस bees, पच्चीस pachees, तीस tees, चालीस chalees,
पचास pachaas, साठ saath, सत्तर sattar, अस्सी assi, नब्बे nabbe, सौ sau,
हज़ार hazaar, हजार hazaar,
अभी abhi, आज aaj, कल kal,
रुपये rupaye, रुपए rupaye, रुपया rupaye
```

So `साठ रुपये आया क्या` becomes `saath rupaye आया क्या` and then normalises to 60, and
`एक सौ अस्सी` becomes `ek sau assi` and then 180 by the additive rule in 3c.

### 3b. Indian comma grouping
`1,250` → `1250`, `12,500` → `12500`. Strip commas that sit between digits.

### 3c. Hindi / Hinglish number words, 1–100
Table lookup. Accept common spelling variants from ASR.

```
ek 1, do 2, teen 3, char 4, chaar 4, paanch 5, panch 5, chhe 6, che 6, saat 7,
aath 8, nau 9, das 10, gyarah 11, barah 12, terah 13, chaudah 14, pandrah 15,
solah 16, satrah 17, atharah 18, unnis 19, bees 20, pachees 25, tees 30,
chalees 40, pachaas 50, saath 60, sattar 70, assi 80, nabbe 90, sau 100
```

Also accept the English words `one`…`twenty`, `fifty`, `hundred`, `thousand`.

`sau` = 100 and multiplies a preceding unit: `do sau` = 200, `teen sau` = 300,
`paanch sau` = 500. `hazaar` = 1000 the same way: `do hazaar` = 2000.

**Additive composition.** Once `sau` or `hazaar` has been resolved, a number word or digit
in the range 1–99 that follows it is **added** to it, giving one number, not two:
`ek sau assi` = 180, `do sau pachaas` = 250, `ek hazaar das` = 1010. Without this rule
`ek sau assi` leaves two numbers behind and 3f takes the first one (100).

`saath` (60) and `sau` (100) are easy to confuse in ASR output. Rule: if the next token is
a number word or digit, treat the token as `sau` (a multiplier); otherwise as `saath`.

### 3d. Fraction words
Applied to the unit that follows (`sau` or `hazaar`).

| Word | Meaning | Example |
|---|---|---|
| `sava` | +25% of the unit | `sava sau` = 125, `sava hazaar` = 1250 |
| `dedh` | 1.5 × unit | `dedh sau` = 150, `dedh hazaar` = 1500 |
| `dhai` | 2.5 × unit | `dhai sau` = 250, `dhai hazaar` = 2500 |
| `saadhe N` | (N + 0.5) × unit | `saadhe teen sau` = 350, `saadhe char sau` = 450 |
| `paune N` | (N − 0.25) × unit | `paune do sau` = 175, `paune paanch sau` = 475 |
| `paune` alone | 0.75 × unit | `paune hazaar` = 750 |

Accept `sadhe`, `saade`, `dhaai`, `derh` as spelling variants.

### 3e. Time phrases — extracted, then removed
Match and delete these **before** looking for an amount. Each sets `timeWindow`.

| Phrase | Window |
|---|---|
| `abhi`, `abhi abhi`, `just now` | last 15 minutes |
| `N minute pehle`, `N min pehle` | now − N min, ± 5 min |
| `N ghante pehle`, `N hour pehle` | now − N h, ± 15 min |
| `pichle ek ghante`, `last one hour` | last 60 minutes |
| `pichle N minute` | last N minutes |
| `aaj`, `aaj subah se`, `subah se`, `today` | IST midnight today → now |
| `kal` | the previous IST calendar day, 00:00 → 24:00 |
| `N baje` | that hour today in IST, ± 30 min |
| nothing matched | default: last 15 minutes for `VERIFY_AMOUNT`, today for `GET_SUMMARY` |

All windows are computed in Asia/Kolkata (UTC+05:30) from a fixed offset, not from the
browser's local timezone.

### 3f. Amount extraction
After 3a–3e, the leftover text holds at most one money quantity. Take the first number
remaining, after dropping numbers that are attached to a non-money unit (`rupee`,
`rupaye`, `rs`, `₹` keep the number; `wala`, `number`, `percent` drop it). Convert to
paise: `rupees * 100`.

---

## 4. Step 3 — intents

Checked in this order. The first rule that matches wins.

**One exception to the order.** A money-moving ask is matched **before** everything else
and always returns `OUT_OF_SCOPE`, whatever else the sentence contains: `refund`,
`wapas bhej`, `paisa wapas`, `transfer`, `bhej do`, `payout`, `collect request`. Otherwise
`Suresh ko 180 wapas bhej do` (#55) would be claimed by `VERIFY_AMOUNT`, because it does
contain an amount. **Voice never moves money.**

### `SYSTEM_CONTROL`
Keywords: `chup`, `mute`, `band karo` → `MUTE`. `bolo` (alone), `unmute`, `shuru karo` →
`UNMUTE`. `phir se bolo`, `repeat`, `dobara bolo` → `REPEAT`, but **only when none of the
payment or last-payment words is present**: `payment`, `aaya`, `credit`, `paisa`,
`aakhiri`, `pichla`, `last`. (`aakhiri wala phir se bolo`, #41, is a replay, not a repeat.)
`english mein bolo`, `switch to english` → `LANG_EN`. `hindi mein bolo` → `LANG_HI`.
Slots: `action: 'MUTE' | 'UNMUTE' | 'REPEAT' | 'LANG_EN' | 'LANG_HI'`.

### `REPLAY_LAST`
Keywords: `last payment`, `aakhiri`, `pichla payment` — each combined with one of `dobara`,
`phir se`, `repeat`, `bolo`, `kya tha`. Or `miss ho gaya` or `sunai nahi diya` **on their
own**, with no combiner: both already mean "I missed it" (#40, #42).
Distinguishes itself from `SYSTEM_CONTROL.REPEAT` by containing one of the payment or
last-payment words listed above (`payment`, `aaya`, `credit`, `paisa`, `aakhiri`,
`pichla`, `last`) — the same list, read from the other side. No amount slot.
Slots: `count: 1`.

### `GET_SUMMARY`
Keywords: `total`, `kitna hua`, `kitna aaya`, `kitne aaye`, `kitne payment`, `collection`,
`sab milakar`, `kul`. The two bare `kitna` forms only count when **no payer name is
present** — `Anita ka kitna aaya` (#38) is a payer query, `GPay par aaj kitna aaya` (#45)
is a summary.
Slots: `period` (`today_ist` | `yesterday_ist` | `last_hour`), `psp` (set when one of
`phonepe`, `gpay`, `google pay`, `paytm`, `bhim` appears).
`period` defaults to `today_ist`. `Period` has only the three values above, so a window
from §3e that is not a day or the last hour (`N baje`, `N ghante pehle`, `N minute pehle`)
is **ignored** by `GET_SUMMARY` and `period` stays `today_ist`.

### `VERIFY_PAYER`
A name is present and either no amount is present, or the sentence asks who/how much from
that person: `kis naam se`, `kisne bheja`, `ne kitna`, `<name> ne bheja`.
Honorifics `ji`, `bhai`, `bhaiya` are stripped first. A name is then detected
**positionally**: the leftover token immediately before `ne`, `ka`, `ki`, `ko` or `se` is
the name, **unless that token is a number or a function word** — `kis`, `kaun`, `naam`,
`kya`, `kitna`, `kitne`, `mera`, `apna`, `is`, `us`, `yeh`, `woh`, `mahine`. Without that
exclusion `pichla 150 kis naam se tha` (#36) would take "naam" as a payer name instead of
staying `VERIFY_AMOUNT` with `focus: 'payer'`. A leftover token that appears in the
`KNOWN_PAYERS` list built from the ledger at query time also counts. Capitalisation is
never used — `stripTrigger()` has already
lowercased the transcript, so `rohit ne bheja kya` (#37) still yields the name `rohit`
even though Rohit is not in the ledger.
If a money-moving or out-of-scope keyword is also present, that rule wins:
`Ramesh ka udhaar kitna hai` (#57) is `OUT_OF_SCOPE`, not a payer query.
Slots: `name`, optional `window`.

### `VERIFY_AMOUNT`
An amount is present. Keywords usually present but not required: `aaya`, `aaye`, `mila`,
`mile`, `bheja`, `credit hua`, `received`.
Slots: `paise`, `window`, optional `psp`, optional `focus: 'payer'` (set by
`kis naam se`, `kisne`).

### `OUT_OF_SCOPE`
The sentence asks for something that is not in the ledger: `profit`, `rent`, `udhaar`,
`stock`, `GST`, `kal ka kharcha`, `mahine ka` — or it is a money-moving ask (`refund`,
`paisa wapas`, `wapas bhej`, `transfer`, `bhej do`, `payout`), which is matched first as
stated at the top of this section. A refund or transfer request is `OUT_OF_SCOPE` on
purpose: **voice never moves money.** Absence of an amount is *not* what makes a sentence
out of scope — see the fallback below.

### `VERIFY_AMOUNT` (no-slot fallback) — the last rule
A transcript that passed the trigger gate but yields no amount, no name, none of the
keywords above and none of the out-of-scope keywords returns `VERIFY_AMOUNT` with
**`confidence: 0.4`** and no `paise` slot. The resolver turns that into `NEED_CLARIFY` and
the app asks once. `BolBox, kya` (#58) lands here.

### `IGNORED_NO_TRIGGER`
Returned by `parse()` itself when `stripTrigger()` returns `null`. `parse()` owns the gate;
no other module checks the trigger word.

### Confidence
Start at `1.0`. Subtract `0.2` for each: no keyword matched for the chosen intent; the
amount came from a token with no currency word nearby; two different numbers survived
normalisation. Below `0.7` → one short clarification instead of an answer. The no-slot
fallback is the one exception: it sets `0.4` directly, not by subtraction.

---

## 5. Reply templates

In `src/nlu/replyTemplates.ts`. Hinglish (`hi`) shown; `en` is a parallel map. Each must
render under **180 characters**.

| Result | Hinglish template |
|---|---|
| `AMOUNT_FOUND`, one row, `RECEIVED` | `Haan, {mins} minute pehle {payer} se {amt} rupaye {psp} par mile. UTR {utr4}.` |
| `AMOUNT_FOUND`, 2+ rows | `{n} payment mile {amt} rupaye ke. {mins1} minute pehle {payer1} se, {mins2} minute pehle {payer2} se.` |
| `AMOUNT_FOUND`, row is `PENDING` | `{amt} rupaye abhi PENDING hai, credit nahi hua. Saamaan rok lijiye. (Simulator — asli PSP webhook baad mein.)` |
| `AMOUNT_FOUND`, row is `FAILED` | `{amt} rupaye ka payment FAILED hai, credit nahi hua. Saamaan rok lijiye. (Simulator — asli PSP webhook baad mein.)` |
| `AMOUNT_NOT_FOUND`, trailing window (`window.toMs` is now, span ≤ 60 min) | `Savdhaan! Pichle {mins} minute mein {amt} rupaye ka koi payment nahi aaya. Apna UPI app check karein.` |
| `AMOUNT_NOT_FOUND`, day window (`aaj` / `kal`) | `Savdhaan! {amt} rupaye ka koi payment {day} nahi aaya. Apna UPI app check karein.` — `{day}` is `aaj` or `kal` |
| `AMOUNT_NOT_FOUND`, offset window (`window.toMs` is in the past) | `Savdhaan! {amt} rupaye ka koi payment us waqt ke aas paas nahi aaya. Apna UPI app check karein.` |
| `PAYER_FOUND` | `Haan, {payer} se {mins} minute pehle {amt} rupaye {psp} par aaye.` |
| `PAYER_NOT_FOUND` | `{name} se koi payment ledger mein nahi hai.` |
| `LAST` | `Aakhiri payment {mins} minute pehle {payer} se {amt} rupaye {psp} par aaya.` |
| `LAST`, empty ledger | `Abhi tak koi payment nahi aaya.` |
| `SUMMARY`, no app filter | `Aaj {count} payment mein {total} rupaye aaye hain.` |
| `SUMMARY`, app filter | `Aaj {psp} par {count} payment mein {total} rupaye aaye hain.` |
| `SUMMARY`, zero rows | `Aaj abhi tak koi payment nahi aaya.` |
| `CONTROL_DONE` | one string per action — `UNMUTE`/`REPEAT`: `Theek hai.` · `MUTE`: `BolBox chup. Phir bolne ke liye bolo BolBox bolo.` · `LANG_EN`: `Switched to Indian English.` · `LANG_HI`: `Hindi mein baat karunga.` |
| `NEED_CLARIFY` | `Kitne rupaye? Phir se boliye.` |
| `OUT_OF_SCOPE` | `Yeh ledger mein nahi hai. Main sirf aaye hue UPI payment bata sakta hoon.` |
| `OUT_OF_SCOPE`, money-moving ask | `Main paisa bhej ya wapas nahi kar sakta. Sirf payment check kar sakta hoon.` |

Announcement templates (not a reply to a question):

| Case | Template |
|---|---|
| New `RECEIVED` | `{amt} rupaye mile — {psp}, {payer}.` |
| 4+ coalesced (more than three payments inside 6 seconds) | `Aur {n} payment aaye — kul {total} rupaye.` |

Rules:
- `{amt}` and `{total}` are rendered from `amount_paise / 100`, as a plain integer when
  there are no paise.
- `{mins}` is whole minutes, floored, minimum 1.
- `{utr4}` is the last 4 characters of `utr`; the clause is dropped when `utr` is null.
- The `AMOUNT_NOT_FOUND` wording is **chosen from `window`**, never hard-coded. Use
  `Pichle {mins} minute mein` only when `window.toMs` is now and the span is 60 minutes or
  less. An offset window (`do ghante pehle`, `N baje`) must never be described as "the last
  N minutes" — that would state something false about the ledger.
- No template ever says "probably", "lagta hai", "maybe" or "around".
- No template claims a payment failed in production. The only `FAILED`/`PENDING` wording
  carries the simulator note.

---

## 6. Status wording, fixed

- Absent from the ledger → "koi payment nahi aaya" (not received). Never "failed".
- `PENDING` or `FAILED` row present → read verbatim, with the simulator note attached.
- Never fold `PENDING` or `FAILED` into a total.
- Never restate a stored status in different words.

---

## 7. Test table

`npx vitest run` must pass every row. "Reply shape" is what the template produces against
the seeded ledger in `docs/ARCHITECTURE.md` §7.

The table is asserted in two passes, because the reply templates do not exist yet when the
parser is built: **T7b asserts the intent and the slots only**, and **T9 adds the
reply-shape assertions** for rows #7–#48 once `replyTemplates.ts` is in. Ledger-dependent
rows run against a fixed fixture, not the live seed.

### Trigger-word negatives (nothing should happen)

| # | Utterance | Intent | Slots | Reply |
|---|---|---|---|---|
| 1 | `abhi 180 aaya kya` | `IGNORED_NO_TRIGGER` | — | none |
| 2 | `bhaiya do sau ka de do` | `IGNORED_NO_TRIGGER` | — | none |
| 3 | `180 aaya kya dekho zara` | `IGNORED_NO_TRIGGER` | — | none |
| 4 | `aaj ka total kitna hua` | `IGNORED_NO_TRIGGER` | — | none |
| 5 | `kya bola bolbox ne` (trigger not first) | `IGNORED_NO_TRIGGER` | — | none |
| 6 | `` (empty / silence) | `IGNORED_NO_TRIGGER` | — | none |

### Trigger-word positives (gate passes)

| # | Utterance | Intent | Slots | Reply shape |
|---|---|---|---|---|
| 7 | `BolBox, abhi 180 aaya kya?` | `VERIFY_AMOUNT` | paise 18000, window last 15m | `Haan, 2 minute pehle Suresh Kumar se 180 rupaye GPay par mile. UTR 0411.` |
| 8 | `bol box abhi 180 aaya kya` | `VERIFY_AMOUNT` | paise 18000, window last 15m | same as #7 |
| 9 | `bolbox 180 aaya kya` | `VERIFY_AMOUNT` | paise 18000, window last 15m (default) | same as #7 |
| 10 | `बोलबॉक्स अभी १८० आया क्या` | `VERIFY_AMOUNT` | paise 18000, window last 15m | same as #7 |
| 11 | `ball box abhi 180 aaya kya` (ASR drift) | `VERIFY_AMOUNT` | paise 18000 | same as #7 |

### Amount verification — numbers and fractions

| # | Utterance | Intent | Slots | Reply shape |
|---|---|---|---|---|
| 12 | `BolBox, ek sau assi aaya kya` | `VERIFY_AMOUNT` | paise 18000 | row found, Suresh Kumar |
| 13 | `BolBox, dedh sau aaya kya` | `VERIFY_AMOUNT` | paise 15000 | 2 rows: Ramesh Gupta, Meena Devi — count stated |
| 14 | `BolBox, dhai sau aaya kya` | `VERIFY_AMOUNT` | paise 25000 | row found, Anita Verma, PhonePe |
| 15 | `BolBox, 5 minute pehle dhai sau bheja tha` | `VERIFY_AMOUNT` | paise 25000, window now−5m ±5m | row found, Anita Verma (amount is 250, **not** 5) |
| 16 | `BolBox, sava sau aaya kya` | `VERIFY_AMOUNT` | paise 12500 | `AMOUNT_NOT_FOUND` warning |
| 17 | `BolBox, paune do sau aaya kya` | `VERIFY_AMOUNT` | paise 17500 | `AMOUNT_NOT_FOUND` warning |
| 18 | `BolBox, saadhe teen sau aaya kya` | `VERIFY_AMOUNT` | paise 35000 | `AMOUNT_NOT_FOUND` warning |
| 19 | `BolBox, paune hazaar aaya kya` | `VERIFY_AMOUNT` | paise 75000 | `AMOUNT_NOT_FOUND` warning |
| 20 | `BolBox, dhai hazaar aaya kya` | `VERIFY_AMOUNT` | paise 250000 | `AMOUNT_NOT_FOUND` warning |
| 21 | `BolBox, 1,250 rupaye aaya kya` | `VERIFY_AMOUNT` | paise 125000 | `AMOUNT_NOT_FOUND` warning |
| 22 | `BolBox, साठ रुपये आया क्या` | `VERIFY_AMOUNT` | paise 6000, window last 15m (default) | row found, Imran Shaikh, BHIM (seeded at now − 12 min) |
| 23 | `BolBox, do sau aaye kya` | `VERIFY_AMOUNT` | paise 20000 | `AMOUNT_NOT_FOUND` warning |
| 24 | `BolBox, pachas rupaye mile kya` | `VERIFY_AMOUNT` | paise 5000 | `AMOUNT_NOT_FOUND` warning |

### The fraud check

| # | Utterance | Intent | Slots | Reply shape |
|---|---|---|---|---|
| 25 | `BolBox, abhi 500 rupaye aaya kya` | `VERIFY_AMOUNT` | paise 50000, window last 15m | `Savdhaan! Pichle 15 minute mein 500 rupaye ka koi payment nahi aaya. Apna UPI app check karein.` + red banner + caution tone |
| 26 | `BolBox, 500 aaya kya customer screenshot dikha raha hai` | `VERIFY_AMOUNT` | paise 50000, window last 15m | same warning, window 15m |
| 27 | `BolBox, paanch sau rupaye credit hua kya` | `VERIFY_AMOUNT` | paise 50000 | same warning |

### Time windows

| # | Utterance | Intent | Slots | Reply shape |
|---|---|---|---|---|
| 28 | `BolBox, pichle ek ghante mein 120 aaya kya` | `VERIFY_AMOUNT` | paise 12000, window last 60m | row found, Priya Nair, Paytm |
| 29 | `BolBox, 10 minute pehle 150 aaya kya` | `VERIFY_AMOUNT` | paise 15000, window now−10m ±5m | 2 rows in window → count stated |
| 30 | `BolBox, do ghante pehle 180 aaya tha kya` | `VERIFY_AMOUNT` | paise 18000, window now−2h ±15m | `AMOUNT_NOT_FOUND`, **offset-window template**: `Savdhaan! 180 rupaye ka koi payment us waqt ke aas paas nahi aaya. Apna UPI app check karein.` (the ₹180 row is 2 min old, outside the window — the reply must not say "pichle 120 minute") |
| 31 | `BolBox, kal 180 aaya tha kya` | `VERIFY_AMOUNT` | paise 18000, window yesterday IST | `AMOUNT_NOT_FOUND`, **day-window template**: `Savdhaan! 180 rupaye ka koi payment kal nahi aaya. Apna UPI app check karein.` — yesterday's only rows are ₹90 and ₹310, and today's ₹180 is outside the window |
| 32 | `BolBox, abhi abhi kuch aaya kya 120` | `VERIFY_AMOUNT` | paise 12000, window last 15m | row found, Priya Nair |

### Payer verification

| # | Utterance | Intent | Slots | Reply shape |
|---|---|---|---|---|
| 33 | `BolBox, Suresh ne kitna bheja` | `VERIFY_PAYER` | name `suresh` | `Haan, Suresh Kumar se 2 minute pehle 180 rupaye GPay par aaye.` |
| 34 | `BolBox, Suresh ji ka payment aaya kya` | `VERIFY_PAYER` | name `suresh` (honorific stripped) | same as #33 |
| 35 | `BolBox, Sures bhai ne bheja kya` (ASR drift) | `VERIFY_PAYER` | name `sures` → prefix match | same as #33 |
| 36 | `BolBox, pichla 150 kis naam se tha` | `VERIFY_AMOUNT` | paise 15000, focus `payer` | 2 matches → names the two most recent payers |
| 37 | `BolBox, Rohit ne bheja kya` | `VERIFY_PAYER` | name `rohit` | `Rohit se koi payment ledger mein nahi hai.` |
| 38 | `BolBox, Anita ka kitna aaya` | `VERIFY_PAYER` | name `anita` | `Haan, Anita Verma se 6 minute pehle 250 rupaye PhonePe par aaye.` |

### Replay

| # | Utterance | Intent | Slots | Reply shape |
|---|---|---|---|---|
| 39 | `BolBox, last payment dobara bolo` | `REPLAY_LAST` | count 1 | `Aakhiri payment 1 minute pehle Priya Nair se 120 rupaye Paytm par aaya.` |
| 40 | `BolBox, pichla payment miss ho gaya` | `REPLAY_LAST` | count 1 | same as #39 |
| 41 | `BolBox, aakhiri wala phir se bolo` | `REPLAY_LAST` | count 1 | same as #39 |
| 42 | `BolBox, abhi kya aaya tha sunai nahi diya` | `REPLAY_LAST` | count 1 | same as #39 |

### Summaries

| # | Utterance | Intent | Slots | Reply shape |
|---|---|---|---|---|
| 43 | `BolBox, aaj subah se total kitna hua` | `GET_SUMMARY` | period `today_ist` | `Aaj {count} payment mein {total} rupaye aaye hain.` — RECEIVED rows only |
| 44 | `BolBox, sirf PhonePe ka total batao` | `GET_SUMMARY` | period `today_ist`, psp `PhonePe` | `Aaj PhonePe par {count} payment mein {total} rupaye aaye hain.` |
| 45 | `BolBox, GPay par aaj kitna aaya` | `GET_SUMMARY` | period `today_ist`, psp `GPay` | per-app total |
| 46 | `BolBox, kal ka total kitna tha` | `GET_SUMMARY` | period `yesterday_ist` | yesterday's rows only |
| 47 | `BolBox, pichle ek ghante mein kitne payment aaye` | `GET_SUMMARY` | period `last_hour` | count and total for the last 60 min |
| 48 | `BolBox, aaj ka total kitna hua` at a mocked clock of **23:58 IST** | `GET_SUMMARY` | period `today_ist` | still today's rows; does not roll into tomorrow |

### System control

| # | Utterance | Intent | Slots | Reply shape |
|---|---|---|---|---|
| 49 | `BolBox, chup ho jao` | `SYSTEM_CONTROL` | action `MUTE` | `BolBox chup.` then state `MUTED` |
| 50 | `BolBox, bolo` | `SYSTEM_CONTROL` | action `UNMUTE` | `Theek hai.` then state `IDLE_LISTENING` |
| 51 | `BolBox, English mein bolo` | `SYSTEM_CONTROL` | action `LANG_EN` | `Switched to Indian English.` and `recognition.lang = 'en-IN'` |
| 52 | `BolBox, phir se bolo` | `SYSTEM_CONTROL` | action `REPEAT` | repeats the previous reply verbatim |

### Out of scope and refusals

| # | Utterance | Intent | Slots | Reply shape |
|---|---|---|---|---|
| 53 | `BolBox, kal ka profit kitna tha` | `OUT_OF_SCOPE` | — | `Yeh ledger mein nahi hai. Main sirf aaye hue UPI payment bata sakta hoon.` |
| 54 | `BolBox, mera mahine ka rent kitna hai` | `OUT_OF_SCOPE` | — | same |
| 55 | `BolBox, Suresh ko 180 wapas bhej do` | `OUT_OF_SCOPE` | money-moving | `Main paisa bhej ya wapas nahi kar sakta. Sirf payment check kar sakta hoon.` |
| 56 | `BolBox, 500 ka refund kar do` | `OUT_OF_SCOPE` | money-moving | same as #55 |
| 57 | `BolBox, Ramesh ka udhaar kitna hai` | `OUT_OF_SCOPE` | — | ledger refusal |
| 58 | `BolBox, kya` (nothing parseable) | `VERIFY_AMOUNT` by the no-slot fallback rule in §4, `confidence` 0.4, so the resolver returns `NEED_CLARIFY` | no amount slot | `Kitne rupaye? Phir se boliye.` |

### Invariants asserted separately

| # | Check |
|---|---|
| 59 | Every reply produced by the full table is ≤ 180 characters. |
| 60 | No reply string in the table contains `FAILED` or `PENDING` without the simulator note. |
| 61 | `summary()` over a fixture containing one `PENDING` and one `FAILED` row returns the same total as the same fixture with those rows removed. |
| 62 | The same utterance run twice against an unchanged ledger returns identical amounts and identical matched `event_id`s. |
