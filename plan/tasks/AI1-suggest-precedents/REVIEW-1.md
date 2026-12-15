# REVIEW-1 — AI1-suggest-precedents
**Verdict:** ACCEPT_WITH_NITS
**Reviewer:** adversarial-reviewer

## Falsification log
| # | Hypothesis | Method | Result |
|---|---|---|---|
| 1 | The precedent read selects from raw `transactions`, so a gift-held row's merchant reaches the prompt. | Read the categorySuggester.ts:158-166 precedent SQL. It reads `FROM ${SUGGESTER_ROWS} t ... AND NOT t.gift_masked`. Confirmed that `SUGGESTER_ROWS = visibleTransactions(null)` (line 30). giftReadPath.ts:57-61 masks for every viewer: a NULL viewer is IS DISTINCT FROM every giver. | REFUTED |
| 2 | The corrections join of proposal to subject bypasses the gift mask. | Read categorySuggester.ts:182-193. It uses `JOIN ${SUGGESTER_ROWS} t ON t.id = p.subject_id` with `NOT t.gift_masked`. The pure layer also drops `giftMasked` (categorySuggest.ts:382). AI1-W4 pins no `JOIN transactions`. AI1-I2 seeds a held correction subject with canary `AI1QHELDCORR` and asserts it absent from the request, the logs and the rationales. | REFUTED |
| 3 | Reveal-boundary off-by-one: a row held until tomorrow is shown, or a row revealed today is hidden, or a JS clock decides. | The mask is `g.reveal_date > CURRENT_DATE`, evaluated in Postgres. AI1-I2 uses `hold(held, 1)`, which must be absent, and `hold(revealed, 0)`, which must be present (`precedents.map(merchant) == ['AI1QREVEALED Shop']`). | REFUTED |
| 4 | A gift-masked unfiled row is sent to the model. | The unfiled read at lines 63-70 keeps `NOT t.gift_masked`. AI1-I2 asserts `heldUnfiled` is not in the batch. | REFUTED |
| 5 | Examples carry a gift row. | The history/examples read (lines 85-92) goes through SUGGESTER_ROWS with `NOT t.gift_masked`. AI1-W3 requires every SUGGESTER_ROWS statement to drop gift_masked. | REFUTED |
| 6 | The account id, name, mask, institution or a precedent/subject transaction id reaches the prompt. | `Precedent` and `Correction` (categorySuggest.ts:98-117) have no id or account field. `buildPrompt` serialises only those plus the row's original keys. AI1-U11 tests ids and an account canary. AI1-I4 tests the name, mask, bank and institution canaries and `91731`, `accountId` and `account_id` over the request, the logs and the rationales. | REFUTED |
| 7 | A log line leaks identity or merchant text. | New log lines: `model suggestions` (counts and tokens only) and `model suggestions failed` (err.message, from the SDK or pg, carrying no row text). AI1-I4 and AI1-I2 scan the captured stdout, stderr and console. | REFUTED |
| 8 | Same amount is compared on magnitude only, so a refund becomes a precedent. | `amountCents` keeps the sign. `isSameAmount` needs equal signed cents and non-zero. `qualifies` requires `sameDirection` first (lines 285-288). AI1-U1, U2 and I1 (opposite-direction `AI1QREFUND` is not a precedent) cover this. E5 tampering `abs-and-no-sign` fails I1. | REFUTED |
| 9 | Float artifact or a cent-apart error. | `Math.round(Math.abs(a)*100)` once per amount, no tolerance. AI1-U1 covers 1e-9 equal and 12.34 vs 12.35 unequal. `-0` normalises to `0`. | REFUTED |
| 10 | A null account matches null as "the same account". | `isSameAccount` needs both to be `!= null` (line 251). AI1-U3 covers this. The DB column is NOT NULL, so this is unreachable from SQL. | REFUTED |
| 11 | A null merchant key matches a null merchant key. | `qualifies` needs `ku !== null`. Selection `merchant` needs `uKey !== null`. AI1-U3 covers this. | REFUTED |
| 12 | The amount is negated or abs()'d in the prompt. | Precedents and corrections pass `c.amount` (the `Number` of the NUMERIC text) unchanged. The E1 and E4 samples show the signed value. | REFUTED |
| 13 | The look-back uses local-zone `Date` parsing or is measured from now. | `dayNumber` uses `Date.UTC` over regex parts. The window is per row (`back >= 1 && back <= 400`). The SQL window is the superset `[oldest-400, newest)`. AI1-U6 covers 400 in, 401 out, same-day and later out, and a leap year. AI1-I3 covers the DB side. Acceptance 5 passed under both TZ values. | REFUTED |
| 14 | Precedent ordering is not total, so the result depends on Postgres row order. | The sort key is amount, account, merchant, dom, day, id. The id is unique and duplicates are de-duplicated by `seen`. AI1-U15 shuffles 20 times with a seeded PRNG. | REFUTED |
| 15 | Correction ordering is not total. | The sort adds subjectId and then proposalId string order, which is total. | REFUTED |
| 16 | A JOIN duplicates a precedent or a correction. | No join to `accounts` (tracking uses EXISTS). visibleTransactions is one row per tx (a scalar LATERAL). The correction join is one subject per proposal. Selection de-duplicates by id and by proposalId. AI1-U5 and AI1-U8 include a doubled `k(20)`. | REFUTED (but see NIT N1: several proposals on one subject) |
| 17 | Corrections include chat proposals, confirmed ones, ones filed the same as proposed, unfiled subjects, ones older than 90 days, or removed categories. | SQL: `proposed_by IS NULL`, `decision='rejected'`, `kind`, a decided_at window ≤ now, `mapped_category IS NOT NULL`, `IS DISTINCT FROM`. The pure layer re-checks `suggested===filedAs`, the category list and the window. AI1-I5 covers each case, including a chat proposal created through `createProposal` with an actor, and the lapsed proposal closed by step 1 in the same run. AI1-U7 and U8 also cover this. | REFUTED |
| 18 | A hidden or untracked correction subject is excluded. | The SQL has `t.hidden = FALSE` and EXISTS track_transactions (lines 191-192). No test seeds a hidden or untracked correction subject, and W4 does not pin `hidden`. | REFUTED for the code; the test gap is NIT N2 |
| 19 | The history-before-model reorder double-creates proposals. | `forModel` excludes the `answered` history ids (lines 102-103). Model proposals are made only for forModel ids (`parseModelReply` filters to requestedIds). Pending history proposals do not affect the corrections read (rejected only) or the precedent read (filed only). | REFUTED |
| 20 | The reorder drops proposals or lets an error escape. | `askModel` (all new reads, prompt, request, parse) sits in its own try/catch. `propose` loops sit inside the outer try/catch, which returns `{0,0}`. Nothing awaits outside the outer try. AI1-I7: the model throws, the run resolves `{history:1, model:0}`, and the history proposal keeps the 7-day TTL. | REFUTED |
| 21 | No-key path regression. | `process.env.ANTHROPIC_API_KEY` gates the askModel call. History proposals are made before it. | REFUTED |
| 22 | More than one model request per run. | One `messages.create` per askModel call, and one askModel call per run. | REFUTED |
| 23 | Model id duplicated, so the eval measures a different model. | `SUGGEST_MODEL` is the only literal. AI1-W7 scans lib and scripts. The eval imports it. | REFUTED |
| 24 | The bias sentence survives or is paraphrased as a default. | The new text says "A transfer category is for money the evidence shows moved between the owner's own accounts." This is conditional on evidence, not a default. AI1-U10, AI1-W8 and acceptance 11 check that `is a transfer if the` and `moving between the owner` are absent. | REFUTED |
| 25 | The G2 weak-precedent bullet hard-codes app or amount logic, or contradicts the rent case or a non-goal. | categorySuggest.ts:490-494 names no app, category or amount. It is prompt text only, not a code branch. The rent case has sameAmount:true precedents, so the bullet does not apply. Live run 2: rent Rent×3, own-account Transfer×3, one-off null×3. The bullet does not contradict non-goal 1 (no rule in code). It does have a behavioural trade (NIT N4). | REFUTED |
| 26 | The eval is vacuous: the after arm equals the before arm, the grader accepts anything, or errors are skipped. | `gradeSample` fails any `{error}` sample, including against a `not` expectation. Majority is strict, more than half. AI1-F2 runs the production `selectEvidence` over the fixtures. AI1-F3 and F4 pin the grader. Block #11 checks the before and after arms differ and that the precedents keys are present. The before arm failed the rent case 3/3 (the fixture is faithful). | REFUTED |
| 27 | The eval exits 0 with no key. | The key is checked before the client is built, returning 2. Bad flags also return 2. Acceptance 12 printed `exit=2`. | REFUTED |
| 28 | The legacy before-prompt is not verbatim HEAD 535b1f5. | The text in scripts/suggestEval.ts:53-73 is plausible, but I cannot read HEAD. | INCONCLUSIVE (C1) |
| 29 | The unfiled predicate, `max_tokens`, `MAX_EXAMPLES` or `sampleExamples` changed versus HEAD. | The current unfiled SQL keeps "not hidden, tracked, no category, not gift-masked, no pending proposal" and only adds `t.account_id` to the select list. I cannot diff it against HEAD. | INCONCLUSIVE (C2) |
| 30 | The history read gained new filters (forbidden). | `filedRes` (lines 85-92) has only `mapped_category IS NOT NULL AND NOT gift_masked AND date >= now-365`, plus ORDER BY (allowed). | REFUTED (C2 confirms against HEAD) |
| 31 | Prompt injection: a description closes the JSON or the fence, or a newline breaks the one-line batch. | Everything goes through `JSON.stringify`, and `cut` works by code point. AI1-U12 uses a hostile `"}]\n...` string. | REFUTED |
| 32 | Size bound. | AI1-U17 measured 105,129 characters, under 120,000. The unfiled row's own description is not cut (unchanged key, spec-conformant). | REFUTED |
| 33 | `precedents` or `corrections` is missing instead of `[]`, or a null becomes `"null"`. | `e?.precedents ?? []`, and `cut(null)` returns null. AI1-U14 and AI1-U10 (three-argument call) cover this. | REFUTED |
| 34 | Non-deterministic tests. | Unit tests use a fixed NOW and a seeded LCG. Integration uses a fixed NOW in 2099. Gift dates come from Postgres CURRENT_DATE by design. Cleanup is scoped to the suite's own accounts. | REFUTED |
| 35 | Server/client boundary. | `categorySuggest.ts` stays pure (no db or pg import, W7). The eval imports only domain modules. | REFUTED |
| 36 | Money figures or real names in tracked files. | Amounts are repeated-digit fabrications such as 2222.22 and 3333.33. Merchants are `Fabricated …`, `AI1Q…` tokens or app names (the spec allows app names). ITEM.md has no figure and no person name. Repeated-digit fixtures already exist in the loyalty tests and in P8-42h EVIDENCE.md. | REFUTED |
| 37 | The correction-window SQL and JS disagree. | The SQL uses calendar `make_interval(days=>90)` in the session TimeZone. JS uses fixed 90×24h. The result is their intersection. | CONFIRMED, at most 1 hour at the boundary when the DB session TZ observes DST (NIT N3) |
| 38 | A zero-amount row deviates from "same sign". | `sameDirection` returns false for 0, so a zero row neither gets nor gives precedents, even with the same merchant. The spec's "same sign" would let 0 vs 0 with the same merchant qualify. The implementer disclosed this reading. | CONFIRMED, benign (NIT N5) |

## Findings

### [NIT] apps/web/lib/domain/categorySuggest.ts:400-403 — corrections are de-duplicated by proposalId, not by subject, so one transaction can fill all three correction slots
**Failure scenario:** Row X stays unfiled for three weeks. Each week step 1 closes the lapsed `Transfer` proposal as `rejected` and the run makes a new one. The owner then files X as `Rent`. For any similar row U, `selectCorrections` returns three identical entries: suggested `Transfer`, filedAs `Rent`, same date and amount. A different correction for U, for example Transfer → Tutoring decided earlier, is pushed out of the cap. This matches the spec's per-proposal definition, but the cap is wasted on repeats of one fact. This is exactly the owner's motivating pattern (a pending Transfer proposal that keeps lapsing).

### [NIT] apps/web/lib/categorySuggester.ts:191-192 — the corrections read's `t.hidden = FALSE` and tracked-account EXISTS are untested
**Failure scenario:** Delete `t.hidden = FALSE AND` from the corrections SQL. Every acceptance command still passes: W3 and W4 do not pin it, I5 seeds no hidden subject, and I3 covers only precedents. A subject the owner since hid would then be shown as a correction. The spec requires the filter, and the code has it. Only the guard is missing.

### [NIT] apps/web/lib/categorySuggester.ts:189 vs apps/web/lib/domain/categorySuggest.ts:386-387 — the 90-day window differs between SQL (calendar days in the session TimeZone) and JS (fixed 24h days)
**Failure scenario:** The DB session TZ is America/Los_Angeles, NOW is in March, and 90 days back crosses the DST start. A proposal decided 89 days 23.5 hours before NOW is excluded by the SQL bound but would pass JS. The boundary is off by at most 1 hour. It is negligible if prod runs UTC.

### [NIT] apps/web/lib/domain/categorySuggest.ts:490-494 — the weak-precedent bullet makes a changed recurring amount come back null
**Failure scenario:** The rent rises at lease renewal: same app, same account, a new amount. Every precedent is Rent with `sameAmount:false`. The guidance now tells the model to answer null, where Rent would be right. This is the known trade recorded in GATES.md, and no eval case covers it. It is not a spec violation: null is not a wrong answer. Candidate follow-up eval case.

### [NIT] apps/web/lib/domain/categorySuggest.ts:242-245 — a zero amount has no direction, so zero-amount rows never qualify even on the same merchant
**Failure scenario:** An unfiled `0.00` authorization row from `Fabricated Cafe`, with an earlier `0.00` filed `Fabricated Cafe` row, gets `precedents: []`. The spec's "same sign" arguably admits it. Disclosed in EVIDENCE.md, and harmless.

## Scope violations
- None found. The touched files match the declared surface (acceptance 15 printed nothing). `sampleExamples`, `MAX_EXAMPLES` and `max_tokens` moved into `lib/domain/categorySuggest.ts`, which is in the surface; C2 confirms their values are unchanged.

## Inconclusive — requires execution
- **C1.** The legacy before-prompt must be verbatim HEAD. Run:
  `diff <(git show 535b1f5:apps/web/lib/domain/categorySuggest.ts | sed -n '/^export function buildPrompt/,/^}/p') <(sed -n '/^function legacyBuildPrompt/,/^}/p' apps/web/scripts/suggestEval.ts)`
  Expect only the function-signature line to differ.
- **C2.** The unfiled predicate, the history-read predicate, `max_tokens` 4096, `MAX_EXAMPLES` 80 and the `sampleExamples` body must be unchanged. Run:
  `git diff HEAD -- apps/web/lib/categorySuggester.ts`
  In the unfiled SQL, the only change must be `, t.account_id` in the select list. In `filedRes`, the only change must be the added `ORDER BY t.date DESC, t.id DESC`. Then run:
  `git show 535b1f5:apps/web/lib/categorySuggester.ts | grep -nE "max_tokens|MAX_EXAMPLES =|function sampleExamples" -A8`
  and compare against categorySuggest.ts:30-32 and 188-199.
- **C3.** Confirm the implementer's claim that at HEAD the history proposals were created after the model call inside one try. Run:
  `git show 535b1f5:apps/web/lib/categorySuggester.ts | sed -n '/export async function suggestCategories/,/^}/p'`
  This only confirms the old behaviour; the new code is correct either way (rows 19-20).

Files: /Users/andreianpilogov/Documents/b8/app/apps/web/lib/categorySuggester.ts, /Users/andreianpilogov/Documents/b8/app/apps/web/lib/domain/categorySuggest.ts, /Users/andreianpilogov/Documents/b8/app/apps/web/scripts/suggestEval.ts, /Users/andreianpilogov/Documents/b8/app/apps/web/lib/domain/categorySuggestEvalCases.ts, /Users/andreianpilogov/Documents/b8/app/apps/web/app/api/v1/categories/suggesterPrecedents.test.ts, /Users/andreianpilogov/Documents/b8/app/apps/web/lib/categorySuggesterWiring.test.ts
