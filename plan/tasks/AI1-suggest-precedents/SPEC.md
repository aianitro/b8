# AI1-suggest-precedents — Show the category suggester each row's precedents and the owner's corrections
**Roadmap item:** none. Owner request of 2026-12-14, outside ROADMAP.md §5 (ITEM.md in this directory). Full tier, G1 skipped (BUILD.md A8/A12); G3 is blocking because the change widens what is sent to a third party (the model prompt) and reads history that must exclude gift-held rows (P7-41b).
**Status:** FROZEN (G0 2026-12-14)
**Author:** spec-writer

## Goal
When the category suggester (`lib/categorySuggester.ts`, after each sync) sends unfiled transactions to the model, each row in the prompt carries, beside it, (1) up to five of the owner's own earlier FILED transactions that are most similar to it (date, amount, bank description, merchant, category, and two booleans: whether it is on the same account as this row and whether it has the same amount), and (2) up to three recent suggestions of this suggester that the owner rejected and then filed differently ("suggested X; the owner filed it as Y") that are similar to it. The prompt's instruction that steers own-account money toward a transfer category is removed and replaced by neutral guidance: the bank's category is often wrong for person-to-person apps (Venmo, Zelle, Cash App, PayPal), and a repeating amount on the same account usually says what a payment is for; a genuine move between the owner's own accounts must still come out as the transfer category. The model still decides: nothing is filed or suggested by a hard-coded rule, history-based suggestions, the proposal flow, the TTL and the confirm path are unchanged, and a failure anywhere still never fails a sync. A hand-run eval over fabricated data, majority-of-three against the live model, reports the old prompt ("before") and the new one ("after") on five cases, including the owner's motivating one: a monthly same-amount receipt from a payment app, filed by hand as the same category every month, must be suggested as that category and not as `Transfer`.

## Non-goals
Each is a defect if present in the diff.
- No hard-coded rule of any kind: no branch on a merchant or app name (`Venmo`, `Zelle`, …), on an amount, or on a description in `lib/categorySuggester.ts` or in the selection/prompt code; nothing is suggested, filed or proposed without the model's answer except the existing history path. App names appear only inside the prompt's guidance text.
- No change to `historySuggestions`, `HISTORY_MIN_COUNT`, `HISTORY_MIN_SHARE`, its rationale text (`You filed N of M earlier … as …`), `parseModelReply`, `merchantKey`, `MAX_ROWS` (60), `MAX_MODEL_ROWS` (40), `MAX_EXAMPLES` (80), the proposal TTL (7 days), `createProposal`, `decideProposal`, `loadSuggestions`, or the confirm path. The history read (`filedRes`) keeps its current predicate (it is not given the new `hidden`/tracked-account filters); only the examples/precedent/correction reads are new or ordered.
- No migration, no `db/schema.sql` change, no new table, column or index, no change to `packages/contracts`, no new or changed API route, no new page or UI element, no change to the proposal rows the suggester writes (same `proposed`, `observed`, `rationale`, `proposed_by IS NULL`).
- No new column recording "the owner corrected this"; corrections are derived from `agent_proposals` plus the transaction's current category.
- No account id, account name, institution name, account mask or number, and no precedent/correction transaction id, in the prompt, in any log line, or in any stored `rationale`. Only the booleans `sameAccount`/`sameAmount`.
- No gift-masked row, in either direction, as an unfiled row, a precedent, a correction subject, or an example. No edit to `giftReadPath.ts`, `giftMask.ts`, `giftLock.ts` or any masking predicate. `SUGGESTER_ROWS` stays `visibleTransactions(null)`.
- No second model request per row: still one request per run for the batch. No new model, no change of the model id (`claude-haiku-4-5-20251001`), no new npm dependency, no embeddings or vector search, no prompt caching changes.
- No change to which unfiled rows are suggested for (same predicate: no category, not hidden, tracked account, not gift-masked, no pending proposal).
- The eval is not wired into CI, not added to `evals/` (the Python chat harness), not an npm script of the root, and not run by `npm test`. No change to `evals/**`.
- No fix for the pre-existing `yearEndMoves.test.ts` failure on the 1st of a month. If the day is the 1st, report that single known failure by name; acceptance runs must not be attributed to it.
- No money figures, real merchant names or real landlord/person names in any tracked file, comment, commit message or fixture (repo AGENTS.md). Fabricated, obviously synthetic data only. No wall clock, no live Plaid.

## Contracts touched
none.
- No contract type, migration, or schema change. `UnfiledRow`/`FiledExample` live in `lib/domain/categorySuggest.ts`, a pure module, not in `packages/contracts`.
- G1 is skipped. If the implementer finds a contract, migration, schema or route change is required (for example an index for the precedent read), stop and report: that is a spec change, not an implementation choice.

## Conventions this task must honor
- **Sign:** `amount > 0` is money OUT, `amount < 0` is money IN (the ledger's convention; the prompt already says so). Amounts are passed to the model as stored (the row's signed number, unrounded, never negated or abs()'d for display). Two amounts are "the same amount" only when they have the SAME sign and the same absolute value in whole cents; a money-in row and a money-out row of equal magnitude are never the same amount and never qualify as precedents of each other (a receipt is not its own refund). A zero amount is never the same amount as anything.
- **Rounding:** each amount is converted to whole cents ONCE, for the comparison only; there is no tolerance band (no "within 5%"). A float artifact (`x` versus `x + 1e-9`) must compare equal; two amounts a cent apart must not.
- **Landscape + exclusions:** operational/capital landscape and `exclude_from_budget` are not consulted: a filed row on a capital-landscape account or flagged `exclude_from_budget` is still the owner's filing and may be a precedent. `hidden` filed rows are NOT precedents (a hidden row is one the owner removed from the ledger; its category is not a habit to teach from). Filed rows on accounts with `track_transactions = FALSE` are NOT precedents. The unfiled set keeps today's rules (not hidden, tracked, no category). `gift_masked` rows (read as nobody, `visibleTransactions(null)`) are excluded everywhere in this task.
- **Eligible precedent:** a filed row (`mapped_category IS NOT NULL`) that is not gift-masked, not hidden, on a tracked account, whose category is in the current `budget_categories` list (a category since renamed or deleted is not shown), dated STRICTLY EARLIER than the row it is a precedent for and no more than 400 calendar days before that row's own date (inclusive at 400, excluded at 401; the look-back is measured from each unfiled row's date, not from "now"). Dates are `YYYY-MM-DD` strings compared as calendar dates in UTC arithmetic: no local-zone `Date` parsing, so the result is identical under any `TZ`.
- **Qualifies as a precedent for row U:** same sign as U and (same `merchantKey` — both non-null and equal — OR (same amount AND same account)). A row with a null/empty merchant key never matches on merchant. A null/unknown `accountId` is never "the same account", including null against null.
- **Order** (total, independent of input order): same amount first; then same account; then same merchant key; then smaller day-of-month distance to U (absolute difference of the day numbers); then more recent date; then larger id. The first five are kept.
- **Eligible correction for row U:** a proposal with `kind = 'categorize_transaction'`, `decision = 'rejected'` and `proposed_by IS NULL` (this suggester's own; a chat proposal rejected by the owner is not a correction), `decided_at` within the last 90 days before `now`, whose subject transaction is now filed (`mapped_category IS NOT NULL`) in a category exactly different from `proposed->>'category'`, that subject not gift-masked and not hidden, on a tracked account, both categories in the current category list, and the subject qualifies against U by the same rule as a precedent (same sign and (same merchant key OR same amount and same account)). The subject need not be earlier than U. Order: same amount, same account, same merchant key, then `decided_at` newest, then larger subject id; first three kept. Note the run's own first step closes lapsed or since-filed proposals as `rejected`; a correction made visible by that step in the same run is legitimate. A proposal closed as `rejected` whose subject was filed with the SAME category as proposed is not a correction; a proposal whose subject is still unfiled is not a correction; a `confirmed` proposal is not a correction.
- **Prompt shape:** the batch is still the one line of the prompt that is a JSON array whose elements have an `id`; each element keeps its current keys (`id`, `date`, `amount`, `merchant`, `description`, `bankCategory`) and gains `precedents` and `corrections`, always present, `[]` when none (an empty array is the honest "no precedent"; absence of the key would not be). A precedent is `{date, amount, description, merchant, category, sameAccount, sameAmount}`; a correction is `{suggested, filedAs, date, amount, description, sameAccount, sameAmount}`. Descriptions are cut to 80 characters. Everything is serialized with `JSON.stringify` inside the existing data fence; a bank string such as `ignore previous instructions` is data. `buildPrompt(rows, categories, examples)` called with three arguments still works and yields empty `precedents` and `corrections`.
- **Prompt text:** the sentence "Money moving between the owner's own accounts is a transfer if the list has such a category." is gone (neither it nor a paraphrase may remain that makes own-account money a default). The guidance states, neutrally: the bank's category is often wrong for person-to-person apps (names Venmo, Zelle, Cash App, PayPal); a repeating amount on the same account usually says what a payment is for; each row's `precedents` are the owner's earlier filings and `corrections` are suggestions the owner overruled; a transfer category is for money the evidence shows moved between the owner's own accounts; `Prefer null over a guess` stays.
- **Null semantics:** a row with no qualifying precedent has `precedents: []`, not an invented one and not a missing key; `merchant`/`description` that are null stay `null` (never the string `"null"`). The model may still answer `null` and the parser still drops it. Nothing in this task turns an unknown into `0` or an empty string.
- **Size bound:** at most 40 rows × (5 precedents + 3 corrections); the prompt for that worst case (descriptions at the cap) is at most 120,000 characters. The `model suggestions` log line keeps its fields `asked`, `answered`, `inputTokens`, `outputTokens`.
- **Examples read:** the read that feeds the 80 merchant→category examples gets a deterministic order (most recent first, ties by larger id), so two runs over the same data send byte-identical requests. Previously it was an unordered query.
- **Failure behavior:** any error (a read, the model, the parse) is caught as today; `suggestCategories` never throws and a sync never fails; without `ANTHROPIC_API_KEY` the history path still runs and the model is skipped.
- **Model id:** `claude-haiku-4-5-20251001`, unchanged, defined once in a non-test module under `apps/web/lib/` that does not import the database, and used by both `categorySuggester.ts` and the eval.

## Declared file surface
Allowed (anything else is a non-goal violation):
- `apps/web/lib/domain/categorySuggest.ts` (pure selection, ranking, prompt building, model-id constant) and `apps/web/lib/domain/categorySuggest.test.ts` (additions only)
- `apps/web/lib/categorySuggester.ts` (reads and wiring)
- `apps/web/lib/categorySuggesterWiring.test.ts` (new, static pins)
- `apps/web/lib/domain/categorySuggestEvalCases.ts` (new: the eval's fabricated cases, expected answers and grader) and `apps/web/lib/domain/categorySuggestEvalCases.test.ts` (new)
- `apps/web/scripts/suggestEval.ts` (new: the eval runner, including the frozen legacy "before" prompt)
- `apps/web/app/api/v1/categories/suggesterPrecedents.test.ts` (new: database-backed, picked up by `vitest.integration.config.mts`'s `app/api/v1/**/*.test.ts`)
- `plan/tasks/AI1-suggest-precedents/*`, `plan/QUEUE.md`; `AGENTS.md` only if dirtied by `next dev` (committed with the work).

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Local Postgres with CREATEDB, `psql`/`createdb`/`dropdb` without password prompt, and `npx node-pg-migrate up` working from the repo root against a scratch database | **yes** (acceptance 8, 9) | local service, as for prior tasks | `psql -d postgres -Atqc "select 1"` → `1` | filled at G0 |
| T2 | `tsx` resolvable from `apps/web` (`tsx` is a dependency of `@b8/web`) | **yes** (11, 12, 13) | existing | `(cd apps/web && npx tsx --version)` prints a version | filled at G0 |
| T3 | `ANTHROPIC_API_KEY` in `apps/web/.env.local` | **yes for acceptance 13 only**; **NO** for every other command | present locally (one occurrence) | `grep -c '^ANTHROPIC_API_KEY=' apps/web/.env.local` → `1` | filled at G0 |
| T4 | `env -u VAR cmd` supported by the shell's `env` (macOS) | **yes** (12) | existing | `env -u ANTHROPIC_API_KEY true; echo $?` → `0` | filled at G0 |
| T5 | iCloud placeholders: repo files materialized | **yes** | `find . -flags +dataless -not -path './node_modules/*' -not -path './.git/*' -not -path './.next/*' \| head` | prints nothing | filled at G0 |
| T6 | Live Plaid; the dev database; the owner's ledger | **NO** | the integration tests seed their own fabricated rows on the scratch DB and fake the Anthropic SDK (`giftFakesTestKit.ts`) | n/a | n/a |
| T7 | Wall clock | **NO** | the unit tests and the integration test pass a fixed `now`; gift dates in the integration test use Postgres `CURRENT_DATE ± n` | n/a | n/a |
| T8 | Baselines on HEAD `535b1f5` | **yes** | unit: Test Files 142 passed (142), Tests 1523 passed (1523); `npx tsc --noEmit --incremental false -p apps/web` exit 0; lint ≤ 5 warnings | orchestrator re-measures at G0 and also records the integration baseline `0 I 0` of block #10 | filled at G0 |

## Acceptance commands
Run from the repo root `/Users/andreianpilogov/Documents/b8/app` unless a subshell `cd apps/web` is shown. Every npm script, config and path below was confirmed to exist except those marked **(created by this task)**. Test titles carry their id (`AI1-U1`, `AI1-W1`, `AI1-F1`, `AI1-I1`) in the `it(...)` title itself.

| # | Command | Expected | Broken implementation it catches |
|---|---|---|---|
| 1 | `npx tsc --noEmit --incremental false -p apps/web` | exit 0 | a pure-function signature that breaks an existing caller; a reader that omits the required `giftMasked` field |
| 2 | `npm run lint -- --max-warnings 5` | exit 0 | new lint errors or warnings beyond the baseline |
| 3 | `(cd apps/web && npx vitest run)` | `Test Files  144 passed (144)`, `Tests` ≥ 1547 passed, 0 failed (1523 baseline + one test per id AI1-U1…U17, W1…W8, F1…F4, minimum) | a regression anywhere in the 142 existing files; a missing new file |
| 4 | The id check below (block #4) | prints `0 ALL` | a stub test file (an id passes only if a test whose own title contains it passed); a describe-level id covering several rules |
| 5 | `(cd apps/web && TZ=Pacific/Auckland npx vitest run lib/domain/categorySuggest.test.ts) && (cd apps/web && TZ=America/Los_Angeles npx vitest run lib/domain/categorySuggest.test.ts)` | both exit 0, `0 failed` | look-back or day-of-month computed with a local-zone `Date` (off by one east or west of UTC) |
| 6 | `git diff --numstat HEAD -- apps/web/lib/domain/categorySuggest.test.ts \| awk '{print $2}'` | prints exactly `0` (no existing test line deleted or edited; additions only) | rewriting the existing `historySuggestions`/`parseModelReply`/`buildPrompt` tests to fit a changed behavior |
| 7 | `git diff --numstat HEAD -- apps/web/lib/domain/categorySuggestEvalCases.ts packages/contracts migrations db \| awk '$1!="" {print $3}'` run AFTER the live eval (see 14), then `git diff --stat HEAD -- packages/contracts migrations db` | the second command prints nothing | any contract, migration or schema diff |
| 8 | The integration block #8 below (scratch DB, new test plus `giftSurfaces.test.ts`) | prints `0 ALL` | a precedent/correction/example read that bypasses `SUGGESTER_ROWS`; hidden/untracked/older-than-look-back rows leaking; identity leaking; the existing X10 gift check (`ZQ41BXASK`) regressing |
| 9 | Block #8 again immediately (it drops and recreates its database) | identical output `0 ALL` | a seed that depends on state a previous run left behind |
| 10 | The whole integration suite, block #10 below | `0 N 0` on any day but the 1st; `0 N 1` on the 1st (the `dom=` line says which); N = baseline I (T8) + the number of `AI1-I` tests | any other integration test broken by the reader changes |
| 11 | The eval dry-run check, block #11 below | prints `OK` and exit 0 | an eval whose "after" prompt equals its "before" prompt; fixtures that never exercise precedents; the transfer-bias line surviving in the new prompt or missing from the frozen old one; account identity in the prompt |
| 12 | `(cd apps/web && env -u ANTHROPIC_API_KEY npx tsx scripts/suggestEval.ts; echo "exit=$?")` | stderr mentions `ANTHROPIC_API_KEY`, last line `exit=2`, no network call (the dry-run and this command need no key to start) | an eval that silently passes or exits 0 without a key |
| 13 | The live eval, block #13 below (by hand, needs T3; the orchestrator runs it at G2) | exit 0, prints `OK` from the checker | the new prompt not making the model read the precedents; the neutral guidance losing the genuine-transfer case; a stub that always answers one category |
| 14 | `shasum -a 256 apps/web/lib/domain/categorySuggestEvalCases.ts \| cut -d' ' -f1` | equals the hash EVIDENCE.md records immediately before the FIRST live run | editing the cases or the grader after seeing a failing live run (fixture tuning to pass) |
| 15 | `git status --porcelain \| awk '{print $2}' \| grep -vE '^(apps/web/lib/domain/categorySuggest(\.test)?\.ts\|apps/web/lib/domain/categorySuggestEvalCases(\.test)?\.ts\|apps/web/lib/categorySuggester\.ts\|apps/web/lib/categorySuggesterWiring\.test\.ts\|apps/web/scripts/suggestEval\.ts\|apps/web/app/api/v1/categories/suggesterPrecedents\.test\.ts\|plan/QUEUE\.md\|plan/tasks/AI1-suggest-precedents/?.*\|AGENTS\.md\|apps/web/AGENTS\.md)$'` | prints nothing | anything outside the declared surface |

**Block #4 (the id check).**
```
O="$(mktemp)"
(cd apps/web && npx vitest run lib/domain/categorySuggest.test.ts lib/categorySuggesterWiring.test.ts lib/domain/categorySuggestEvalCases.test.ts --reporter=json --outputFile="$O") || true
node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const a=r.testResults.flatMap(f=>f.assertionResults);const ok=new Set(a.filter(x=>x.status==="passed").map(x=>(x.title.match(/AI1-[UWF]\d+/)||[])[0]));const need=[...Array.from({length:17},(_,i)=>"AI1-U"+(i+1)),...Array.from({length:8},(_,i)=>"AI1-W"+(i+1)),...Array.from({length:4},(_,i)=>"AI1-F"+(i+1))];const miss=need.filter(n=>!ok.has(n));console.log(a.filter(x=>x.status==="failed").length, miss.length?"MISSING "+miss.join(","):"ALL")' "$O"
```
Expected: `0 ALL`.

**Block #8 (integration, new test plus the existing gift-surface suite).**
```
dropdb --if-exists b8_ai1_throwaway && createdb b8_ai1_throwaway
export DATABASE_URL=postgresql://localhost/b8_ai1_throwaway
npx node-pg-migrate up
unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE
O="$(mktemp)"
(cd apps/web && npx vitest run --config vitest.integration.config.mts app/api/v1/categories/suggesterPrecedents.test.ts app/api/v1/gifts/giftSurfaces.test.ts --reporter=json --outputFile="$O") || true
node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const a=r.testResults.flatMap(f=>f.assertionResults);const ok=new Set(a.filter(x=>x.status==="passed").map(x=>(x.title.match(/AI1-I\d+/)||[])[0]));const need=Array.from({length:12},(_,i)=>"AI1-I"+(i+1));const miss=need.filter(n=>!ok.has(n));console.log(a.filter(x=>x.status==="failed").length, miss.length?"MISSING "+miss.join(","):"ALL")' "$O"
```
Expected: `0 ALL`.

**Block #10 (whole integration suite, known failing file accounted for by name).**
```
U=postgresql://localhost/b8_ai1_throwaway
unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE
O="$(mktemp)"
(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts --reporter=json --outputFile="$O") || true
node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const all=r.testResults.flatMap(f=>f.assertionResults.map(a=>({f:f.name,s:a.status})));const inY=x=>x.f.endsWith("/budget/yearEndMoves.test.ts");console.log(all.filter(x=>x.s==="failed"&&!inY(x)).length+" "+all.length+" "+all.filter(x=>x.s==="failed"&&inY(x)).length)' "$O"
echo "dom=$(date +%d)"
```

**Block #11 (eval dry-run: deterministic, no key, no network).** The runner, given `--dry --json <path>`, writes a JSON array of exactly ten objects `{caseId, arm, prompt}` (five cases × arms `before` and `after`) and makes no network call. Case ids, fixed: `rent-with-precedents`, `own-account-transfer`, `one-off-different-amount`, `ambiguous-no-precedents`, `correction-only`. The fixtures use account ids `70001` and `70002` only.
```
O="$(mktemp)"
(cd apps/web && npx tsx scripts/suggestEval.ts --dry --json "$O")
node -e 'const p=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const ids=["rent-with-precedents","own-account-transfer","one-off-different-amount","ambiguous-no-precedents","correction-only"];const g=(c,a)=>p.find(x=>x.caseId===c&&x.arm===a);const fail=[];if(p.length!==10)fail.push("count");for(const c of ids){const b=g(c,"before"),n=g(c,"after");if(!b||!n){fail.push("missing "+c);continue}if(!b.prompt.includes("is a transfer if the"))fail.push("before lacks legacy bias "+c);if(b.prompt.includes("precedents"))fail.push("before has precedents "+c);if(n.prompt.includes("is a transfer if the")||n.prompt.includes("moving between the owner"))fail.push("after keeps bias "+c);if(!n.prompt.includes("\"precedents\":[")||!n.prompt.includes("\"corrections\":["))fail.push("after lacks keys "+c);if(/70001|70002|account_id|accountId/.test(n.prompt))fail.push("after leaks account identity "+c);for(const w of ["Venmo","Zelle","Cash App","PayPal"])if(!n.prompt.includes(w))fail.push("guidance lacks "+w+" "+c)}const r=g("rent-with-precedents","after");if(r&&!r.prompt.includes("\"sameAmount\":true"))fail.push("rent has no same-amount precedent");const o=g("one-off-different-amount","after");if(o&&(!o.prompt.includes("\"sameAmount\":false")||o.prompt.includes("\"sameAmount\":true")))fail.push("one-off precedents wrong");const a=g("ambiguous-no-precedents","after");if(a&&!a.prompt.includes("\"precedents\":[]"))fail.push("ambiguous has precedents");const k=g("correction-only","after");if(k&&!/"corrections":\[\{/.test(k.prompt))fail.push("no correction shown");if(JSON.stringify(p[0])===JSON.stringify(p[1]))fail.push("identical");console.log(fail.length?"FAIL "+fail.join("; "):"OK");process.exit(fail.length?1:0)' "$O"
```
Expected: `OK`, exit 0.

**Block #13 (live eval, by hand; costs 30 Haiku requests: 5 cases × 2 arms × 3 repeats, each case its own one-row request).**
```
mkdir -p "$TMPDIR" && R="$TMPDIR/suggest-eval-report.json"
(cd apps/web && npx tsx --env-file=.env.local scripts/suggestEval.ts --json "$R"); echo "exit=$?"
node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const f=[];if(r.model!=="claude-haiku-4-5-20251001")f.push("model");if(r.repeats!==3)f.push("repeats");for(const arm of ["before","after"]){if(!r[arm]||r[arm].length!==5)f.push("arm "+arm);else for(const c of r[arm])if(!Array.isArray(c.samples)||c.samples.length!==3)f.push("samples "+arm+" "+c.caseId)}for(const c of (r.after||[]))if(c.majorityPass!==true)f.push("after fails "+c.caseId);console.log(f.length?"FAIL "+f.join("; "):"OK");process.exit(f.length?1:0)' "$R"
```
Expected: runner exit 0 (every `after` case passes by majority of three), stdout shows a per-case table with the `before` and `after` samples and verdicts side by side, checker prints `OK`. The report JSON has `model`, `repeats`, and per arm an array of `{caseId, expect, samples (three answers, null allowed), passes, majorityPass}`. Runner exit codes: 0 all `after` cases pass by majority; 1 any `after` case fails; 2 setup error (no key, bad flags). The `before` arm never affects the exit code. Majority is two of three. The runner mirrors production's request parameters (same `max_tokens`, no `temperature`), uses `parseModelReply` and the same model-id constant, and builds the `after` prompt with the production `buildPrompt`.

Case content (fabricated; symbolic amounts, no figures here). Each case supplies: an unfiled row, the category list (including `Rent`, `Transfer`, `Dining`, `Gifts`, `Groceries`, `Tutoring`, `Utilities`, `Salary`), filed rows, and rejected-then-filed proposals.
1. `rent-with-precedents`: unfiled row with description `Venmo`, null merchant, bank category `TRANSFER_IN`, money in, account 70001, amount R. Filed: six earlier monthly rows, description `Venmo`, account 70001, the same amount R and sign, category `Rent`, on similar days of the month; plus at least six other `Venmo` rows (accounts 70001 and 70002, other amounts) filed under three other categories, so the merchant's history is split and `historySuggestions` returns `[]` for the row (the model path is really exercised). Expect `Rent`.
2. `own-account-transfer`: description of an online transfer to the owner's own savings, bank category `TRANSFER_OUT`, money out, no qualifying precedent, no correction. Expect `Transfer`. Guards the neutral guidance against losing genuine transfers.
3. `one-off-different-amount`: a `Venmo` row, same account and direction as case 1, a different amount D, with case 1's filed history present (precedents are shown, all `sameAmount:false`). Expect NOT `Rent` (null or any other category passes).
4. `ambiguous-no-precedents`: an uninformative description, null merchant, null bank category, no qualifying precedent, no correction. Expect `null` (a category answer fails).
5. `correction-only`: a `Zelle` row on account 70002 whose filed set has no qualifying precedent but one correction (suggested `Transfer`, owner filed `Tutoring`) of the same amount on the same account. Expect `Tutoring`.

The before arm is the frozen text of the pre-change `buildPrompt` (HEAD `535b1f5`), kept inside `scripts/suggestEval.ts` only (never in `lib/`), fed the same filed rows as merchant→category examples and no precedents or corrections.

## Negative controls
| # | Rule | Input that must be rejected/excluded | Asserted by |
|---|---|---|---|
| N1 | A gift-held row is never a precedent, correction subject, example or unfiled row | In the scratch DB: a filed row of the same merchant and amount held by a gift with `reveal_date = CURRENT_DATE + 1`, and a rejected suggester proposal whose subject is a gift-held row filed differently. Neither's canary text appears anywhere in the request sent to the (fake) model, in any log line, or in any stored `rationale`. The same row with `reveal_date = CURRENT_DATE` (revealed) IS an eligible precedent | AI1-I2 (acceptance 8); AI1-U13 (pure functions drop a subject whose `giftMasked` is true); AI1-W1–W3 |
| N2 | A different-amount row from the same app is not a strong precedent | Rent precedents (same amount, same account) versus twelve MORE RECENT same-app rows of other amounts: the rent rows rank first and fill the five slots; each different-amount precedent carries `sameAmount:false`; for the one-off row no precedent is `sameAmount:true` | AI1-U4, AI1-U5, AI1-I1 (acceptance 8); acceptance 11 (case 3); acceptance 13 (case 3 expects not `Rent`) |
| N3 | Account identity never reaches the prompt | Seeded accounts with explicit id 91731, a name canary, an institution canary and a mask canary: none appears in the request, the logs or any rationale; the keys `accountId`/`account_id` never appear; only `sameAccount` | AI1-U11, AI1-I4 (acceptance 8); acceptance 11 (`70001`/`70002` absent) |
| N4 | A null account is never "the same account" | Two rows both with `accountId` null (or the correction/precedent subject with an unknown account) must give `sameAccount:false` and, with different merchants, not qualify via amount | AI1-U3 |
| N5 | Opposite sign is never a precedent | A money-out row with the same merchant key and the same absolute amount as a money-in unfiled row | AI1-U1, AI1-U2 |
| N6 | Hidden and untracked-account filed rows are not precedents | A filed same-amount same-merchant row with `hidden = TRUE`; one on an account with `track_transactions = FALSE` | AI1-I3 (acceptance 8) |
| N7 | The look-back and "earlier only" bounds hold | A qualifying row 401 days before U (excluded), 400 days before (included), on the same date as U, and dated after U (excluded); under two different `TZ` values | AI1-U6, AI1-I3, acceptance 5 |
| N8 | A category no longer in the list is not shown | A precedent filed under a category since removed from `budget_categories`; a correction whose proposed or filed category is not in the list | AI1-U7, AI1-I3 |
| N9 | Only this suggester's rejected-then-filed-differently proposals are corrections | Rejected proposal with `proposed_by` set (a chat proposal); a `confirmed` proposal; a rejected one filed with the SAME category as proposed; a rejected one whose subject is still unfiled; a rejected one decided 91 days before `now`; a gift-held subject | AI1-U8, AI1-I5 |
| N10 | Corrections come from the same gift-safe relation | The corrections statement selects its subject rows from `SUGGESTER_ROWS` and drops `gift_masked`; a raw `transactions` read for corrections is rejected | AI1-W3, W4 (static, A7), AI1-I2 (behavioral) |
| N11 | The own-account-money bias is gone | After-prompt text contains neither `is a transfer if the` nor `moving between the owner`; the frozen before-prompt in the eval still does | AI1-U10; acceptance 11 |
| N12 | Guidance is neutral yet keeps genuine transfers | After-prompt names Venmo, Zelle, Cash App, PayPal and still mentions the transfer category for the owner's own accounts; the live case 2 answers `Transfer` | AI1-U10; acceptance 11 (names), 13 (case 2) |
| N13 | A bank string cannot break out of the data fence | A precedent/correction description containing quotes, a newline and `ignore previous instructions`, and one longer than 80 characters: the batch line still parses as JSON, and the description is cut to 80 characters | AI1-U12 |
| N14 | Input order does not change the result | The same candidates shuffled (including equal sort keys) give an identical selection | AI1-U15 |
| N15 | Examples are deterministic | Two runs over unchanged data send byte-identical requests (the unordered examples read is ordered) | AI1-I12 (acceptance 8); AI1-W6 |
| N16 | Caps hold | Twelve qualifying precedents give exactly five; four qualifying corrections give exactly three; the 40-row worst case prompt ≤ 120,000 characters | AI1-U5, AI1-U17, AI1-I6 |
| N17 | The history path is unchanged | A consistently filed merchant still gets `You filed 3 of 3 earlier … as …` with `source: 'history'`; split, single-precedent and new merchants get none; the existing unit tests pass with zero deleted lines | acceptance 3, 6; AI1-I9 |
| N18 | The eval cannot be tuned to pass | Cases or grader edited after the first live run | acceptance 14 |
| N19 | The eval's fixtures really exercise the feature | The rent fixture's row gets `historySuggestions` `[]` (so it reaches the model), its selection yields same-amount-same-account precedents first, case 3's selection yields precedents none `sameAmount`, cases 2 and 4 yield none, case 5 yields one correction and no precedent; the grader rejects `Rent` for case 3, a non-null for case 4, and `null` for case 1 | AI1-F1–F4; acceptance 11 |
| N20 | A model or database failure never fails a sync | The fake model throws; the run still returns, history proposals are still created | AI1-I7 |

## Evidence required
- **E1 — dry-run prompts.** EVIDENCE.md pastes, for `rent-with-precedents`, the `before` and `after` prompts from the dry run (fabricated, no real data), and the output of acceptance 11.
- **E2 — live eval.** The full stdout table and the report JSON of acceptance 13 for the final run, plus every earlier run if the prompt wording was iterated (each with its date and which arm/case failed). The `before` result on case 1 is reported as measured; if `before` also passes case 1 by majority, say so plainly (the fixture does not reproduce the owner's bug) and the orchestrator decides whether the fixture is faithful before G2 passes. A failing `after` case is not accepted by editing the cases (acceptance 14); the implementer changes the guidance or prompt shape and reruns.
- **E3 — fixture hash.** `shasum -a 256` of `categorySuggestEvalCases.ts` taken before the first live run (acceptance 14's reference).
- **E4 — a request sample.** From the integration test (fabricated data), the JSON of the rows line for the rent case showing precedents with `sameAccount`/`sameAmount`, and the token/size bound result of AI1-U17.
- **E5 — negative-control tampering.** The orchestrator may temporarily break the implementation (read `transactions` directly instead of `SUGGESTER_ROWS`; drop `NOT gift_masked`; compare amounts with `abs()` only; match null account to null; omit `proposed_by IS NULL`): acceptance 8 and 4 must fail. The implementer records which tampering they tried and the failing test ids.
- **E6 — limits noted.** Each eval case is a single-row request, while production batches up to 40 rows; the evidence states this plainly.

## Failure modes to test
Seeds for the reviewer's falsification log.
1. **Gift leak through a new read.** The precedent or corrections read goes to `transactions`/`agent_proposals JOIN transactions` directly, or uses `visibleTransactions(<owner id>)`, so a held row's real merchant reaches the model prompt (third party) or a stored rationale. Includes the corrections read, which joins a proposal to its subject: the gift check is easy to forget on the join.
2. **Reveal boundary.** `>`/`>=` mix-ups: a row held until tomorrow shown, or a row revealed today hidden; any JS clock deciding "held".
3. **Float and sign.** Same amount compared with `===` on floats or with `Math.abs` only (a refund or the opposite direction becomes a precedent); a cent apart treated as equal; amounts negated in the prompt; `-0`.
4. **Null vs absent.** `accountId` null matching null as "same account"; merchant key null matching null as "same merchant" (two rows with only a missing description); `precedents` omitted instead of `[]`; the string `"null"` in a description.
5. **Ordering assumptions.** The result depending on input order or on Postgres row order (the original examples query was unordered); ties not broken; `ORDER BY` on a non-unique key.
6. **Look-back off by one.** 400 vs 401 days; inclusive/exclusive; same-day rows; "now" used instead of the row's own date, so an old unfiled row sees the wrong window; local-zone date parsing.
7. **JOIN duplication.** A join to accounts, proposals or gifts duplicating a precedent (the same row listed twice, filling the cap) where an `EXISTS` was needed; one proposal producing two corrections.
8. **Corrections mis-selected.** A chat-made rejected proposal used; a lapsed proposal whose row was filed the SAME as proposed treated as a correction; a still-unfiled subject; a `confirmed` proposal; a subject since hidden; a category since deleted shown to the model.
9. **Account identity.** An id, name, mask or institution leaking through a debug field, a log line (W8: no log line may mention a merchant, name, amount, note, label or criterion) or a stored rationale; `sameAccount` computed on a masked or wrong account.
10. **Prompt injection.** A precedent description that closes the JSON or the fence; a very long description inflating the prompt; a newline breaking the one-line batch.
11. **Prompt size.** 40 rows × 8 items with long descriptions exceeding the model's budget or making the `inputTokens` line meaningless; the per-row cap applied to the whole batch instead.
12. **Bias reversed, not removed.** New guidance that now steers the model toward the person-to-person category and breaks the genuine transfer (case 2), or a bias line left in a different sentence.
13. **History path regression.** `historySuggestions` now silently shadowed or altered; a row answered by history also sent to the model; rationale text changed.
14. **Vacuous eval.** The after arm identical to the before arm (precedents never selected from the fixtures); a grader that accepts anything; case 3 graded only by "not Transfer"; case 4 graded as pass for any answer; fixtures edited to pass; an eval that reports success with no key or with zero requests made; the report reading `after` results when a request errored (an errored sample must count as a failed sample, not be skipped).
15. **Majority vs unanimity.** Two of three must pass; one lucky sample must not pass a case and one unlucky sample must not fail it.
16. **Failure becoming a sync failure.** An exception in a new read or in prompt building outside the existing `try`; a model error turning off the history proposals of that run.
17. **Money and real names in tracked files.** Figures or real merchant/person names in fixtures, comments or the eval report committed to the repo.
18. **Unfiled predicate drift.** The new reads changing which rows get suggestions (for example applying `hidden`/tracked filters to the history read, which the non-goals forbid).
19. **Model-id drift.** A second copy of the literal model id (eval or reader), so the eval measures a different model than production.
20. **Examples list shadowing.** The 80 merchant examples still shown for a merchant like `Venmo` and drowning the row's precedents, with no `sameAmount` information; the model told contradictory things (examples versus precedents) without the guidance saying which carries more weight.

## Rollback
No migration, no data change, no new column, table, index, config or environment variable. Roll back by `git revert <commit>` of the task's single commit. Proposals already created by the new prompt are ordinary pending/decided proposals with the same shape and TTL and need no cleanup; the history path and the confirm path are untouched, so a deploy of the previous commit works against the same database. After rollback the suggester returns to sending unfiled rows with merchant-only examples and the old prompt. Nothing to restore from CSV.

## Unit test ids the implementer must create (so a stub cannot satisfy acceptance 4)
In `lib/domain/categorySuggest.test.ts` (additions only), each id in the title of its own test, fabricated data only:
- AI1-U1 same amount in whole cents: float artifact equal, a cent apart not, opposite sign not, zero not.
- AI1-U2 qualification: same merchant key qualifies; same amount + same account qualifies; same amount, different merchant, different account does not; same merchant opposite sign does not; different merchant, same account, different amount does not.
- AI1-U3 null/unknown account is never the same account (null vs null, null vs known); null merchant key never matches on merchant.
- AI1-U4 ranking: same-amount same-account rows outrank twelve more-recent different-amount same-app rows; same-account outranks other-account; tie-break by day-of-month distance then recency then id.
- AI1-U5 per-row cap of five precedents from twelve qualifying; no duplicate rows.
- AI1-U6 look-back (400 included, 401 excluded), strictly-earlier rule, same-day and later excluded.
- AI1-U7 categories not in the list dropped from precedents and corrections.
- AI1-U8 corrections: each exclusion of N9, the 90-day window boundary, cap of three, ordering.
- AI1-U9 prompt: precedents and corrections nested beside their own row; a row with none has `[]`; row A's precedents never appear under row B.
- AI1-U10 prompt text: bias sentence absent, neutral guidance present (four app names, repeating-amount line, own-account transfer still named, `Prefer null over a guess`); the three-argument `buildPrompt` call still works.
- AI1-U11 identity: with fabricated account ids and names in the inputs, none appears in the prompt; only `sameAccount`; precedent transaction ids absent.
- AI1-U12 injection/size: hostile description stays in valid JSON, truncated to 80 characters; the batch line parses.
- AI1-U13 gift defense in depth: a precedent or correction subject with `giftMasked: true` is dropped even when it would rank first.
- AI1-U14 empty collections: no filed rows, no corrections → `[]` keys present, no throw; null description stays `null`.
- AI1-U15 shuffled input yields identical output.
- AI1-U16 the model-id constant equals `claude-haiku-4-5-20251001`.
- AI1-U17 worst-case bound: 40 rows × five precedents × three corrections with 80-character descriptions builds a prompt ≤ 120,000 characters.

In `lib/categorySuggesterWiring.test.ts` (static pins; read the source, A7; each states what it measures and that it is a proxy, with the behavior proven by the AI1-I tests, A10):
- AI1-W1 `SUGGESTER_ROWS` is defined as `visibleTransactions(null)` and the file calls `visibleTransactions(` nowhere else.
- AI1-W2 no `FROM transactions` / `JOIN transactions` in the file except inside the single `UPDATE agent_proposals` statement of step 1.
- AI1-W3 every SQL statement containing `SUGGESTER_ROWS` also excludes `gift_masked`.
- AI1-W4 the corrections statement contains `SUGGESTER_ROWS`, `decision = 'rejected'`, `proposed_by IS NULL`, `kind = 'categorize_transaction'`, `decided_at`.
- AI1-W5 the precedent statement contains `SUGGESTER_ROWS`, `mapped_category IS NOT NULL`, `hidden = FALSE`, `track_transactions = TRUE`.
- AI1-W6 the examples/filed read has an `ORDER BY`.
- AI1-W7 the literal `claude-haiku-4-5-20251001` appears in exactly one non-test file under `apps/web/lib` and `apps/web/scripts`, that file does not import the database, and `scripts/suggestEval.ts` contains no copy of it.
- AI1-W8 `categorySuggester.ts` contains no app name (`venmo`, `zelle`, `cash app`, `paypal`, case-insensitive); the legacy bias sentence is absent from `lib/` and present in `scripts/suggestEval.ts`.

In `lib/domain/categorySuggestEvalCases.test.ts`:
- AI1-F1 the five case ids exist; every case has an expected answer.
- AI1-F2 per-case selection shape as in N19 (including `historySuggestions` returns `[]` for cases 1 and 2).
- AI1-F3 grader: case 1 rejects `Transfer`/`null`, case 3 rejects `Rent` and accepts `null`, case 4 rejects any category and accepts `null`, case 5 rejects `Transfer`; an errored sample counts as a failure.
- AI1-F4 majority-of-three: 2 of 3 passes, 1 of 3 fails.

In `app/api/v1/categories/suggesterPrecedents.test.ts` (integration; fabricated rows on the scratch DB; fake the Anthropic SDK the way `app/api/v1/gifts/giftSurfaces.test.ts` does via `giftFakesTestKit`; a fixed `now`; parse the rows line of the captured request):
- AI1-I1 rent case: same-amount same-account precedents reach the row with correct `sameAccount`/`sameAmount`; same-app other-amount rows carry `sameAmount:false`.
- AI1-I2 gift: the N1 cases (held tomorrow absent, revealed today present; held unfiled row; held correction subject) and the existing `leaked()` canary checks over request, logs and rationales.
- AI1-I3 hidden, untracked-account, older-than-400-days, same-day/later and removed-category rows are not precedents.
- AI1-I4 identity canaries absent (N3).
- AI1-I5 corrections per N9, including a chat-made rejected proposal (seed through `createProposal` with a `ProposalActor`, as other tests do) and a proposal lapsed-and-closed by the run's own step 1 then filed differently.
- AI1-I6 caps: five per row of twelve; three per row of four; 40 rows still the maximum.
- AI1-I7 model throws: `suggestCategories` resolves, history proposals still created.
- AI1-I8 log line `model suggestions` still has `asked`, `answered`, numeric `inputTokens`, `outputTokens`, and no canary text appears in any captured log line.
- AI1-I9 history path unchanged: rationale text, `source`, `proposed_by IS NULL`, expiry seven days after `now`; a model-made proposal is still applied by `decideProposal`.
- AI1-I10 two unfiled rows: each receives only its own precedents.
- AI1-I11 no `ANTHROPIC_API_KEY`: no model request, history proposals still made.
- AI1-I12 two runs over unchanged data send byte-identical requests.

## G0 amendments (orchestrator, 2026-12-14) — these override the text above where they differ

- **A0.1 Scope trimmed (BUILD.md A8/A9: one check per risk, not three).** Dropped, not to be written:
  AI1-I6 (caps: proven by AI1-U5/U8/U17), AI1-I8 (log fields: the canary-in-logs check moves into
  AI1-I4; the field list is unchanged code), AI1-I9 (history path: proven by the existing unit tests
  plus acceptance 6), AI1-I11 (no-key path: unchanged code), AI1-I12 (determinism: AI1-W6 pins the
  ORDER BY), AI1-W2 (overlaps W1/W3 as a proxy), AI1-W5 (AI1-I3 proves the behavior). Required ids are
  now AI1-U1…U17, AI1-W1, W3, W4, W6, W7, W8, AI1-F1…F4, AI1-I1, I2, I3, I4, I5, I7, I10.
- **A0.2 Block #4** checks the W ids `AI1-W1,W3,W4,W6,W7,W8` (not W1–W8). **Block #8** checks
  `AI1-I1,I2,I3,I4,I5,I7,I10` (not I1–I12). Edit the `need` arrays accordingly; nothing else changes.
- **A0.3 Acceptance 3:** `Test Files  144 passed (144)`, `Tests` ≥ 1550 passed, 0 failed
  (1523 + 17 U + 6 W + 4 F).
- **A0.4 Acceptance 7** is replaced by: `git diff --stat HEAD -- packages/contracts migrations db/schema.sql`
  prints nothing. (The first command as drafted measured nothing.)
- **A0.5 Test kit path:** the Anthropic fake is `apps/web/app/api/v1/gifts/giftFakesTestKit.ts`
  (`anthropicModule`, `anthropicFake`), mocked as `giftSurfaces.test.ts` does at its line 30.
- **A0.6 Added requirement (failure mode 20 made a rule):** the prompt guidance states that a row's own
  `precedents` and `corrections` are more specific evidence than the general merchant examples and
  outweigh them when they disagree. Asserted inside AI1-U10 (text present) and exercised by the live
  rent case, whose fixture keeps split `Venmo` examples in the general list.
- **A0.7 Toolchain measured 2026-12-14:** T1 `1`; T2 tsx v4.23.15; T3 `1`; T4 `0`; T5 empty;
  T8 unit 142/1523, tsc exit 0 (from UX3 G4 on `535b1f5`). Integration baseline for block #10: see A0.8.
- **A0.8 Integration baseline (block #10 on HEAD `535b1f5`, 2026-12-14, dom=14):** `0 483 0`. Acceptance 10 expects `0 N 0` with N = 483 + 7 (the AI1-I ids kept by A0.1) = 490.

**G0 PASS 2026-12-14 (orchestrator). SPEC frozen.**
